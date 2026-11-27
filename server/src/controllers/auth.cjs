const bcrypt = require('bcrypt');
const { randomBytes } = require('node:crypto');
const nodemailer = require('nodemailer');
const { User, Session } = require('../models/auth.cjs');
const { hash, sign, verify, sessionAge } = require('../services/tokens.cjs');
const { problem, reply } = require('../middleware/http.cjs');

const cookie = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/api/v1/auth',
};
const profile = (user) => ({ id: user.id, name: user.name, email: user.email });
async function issue(user, res, status) {
  const refresh = sign(user.id, 'refresh', '7d');
  await Session.create({
    user: user.id,
    hash: hash(refresh),
    expires: new Date(Date.now() + sessionAge),
  });
  res.cookie('orbit_refresh', refresh, { ...cookie, maxAge: sessionAge });
  return reply(res, { user: profile(user), access: sign(user.id, 'access', '15m') }, status);
}

exports.register = async (req, res) => {
  const { name, email, password } = req.input;
  const user = await User.create({ name, email, password: await bcrypt.hash(password, 12) });
  return issue(user, res, 201);
};
exports.login = async (req, res) => {
  const { email, password } = req.input;
  const user = await User.findOne({ email }).select('+password');
  if (!user || !(await bcrypt.compare(password, user.password)))
    throw problem(401, 'Check your email and password.');
  return issue(user, res);
};
exports.refresh = async (req, res) => {
  const token = req.cookies.orbit_refresh;
  let id;
  try {
    id = verify(token, 'refresh');
  } catch {
    throw problem(401, 'Your session expired.');
  }
  const session = await Session.findOneAndDelete({
    hash: hash(token),
    user: id,
    expires: { $gt: new Date() },
  });
  if (!session) throw problem(401, 'Your session expired.');
  const user = await User.findById(id);
  if (!user) throw problem(401, 'Your session expired.');
  return issue(user, res);
};
exports.logout = async (req, res) => {
  if (req.cookies.orbit_refresh) await Session.deleteOne({ hash: hash(req.cookies.orbit_refresh) });
  res.clearCookie('orbit_refresh', cookie);
  return reply(res, null);
};
exports.me = async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw problem(401, 'Sign in to continue.');
  return reply(res, profile(user));
};
exports.forgot = async (req, res) => {
  if (!process.env.SMTP_URL || !process.env.MAIL_FROM)
    throw problem(503, 'Password reset email is unavailable.');
  const token = randomBytes(32).toString('hex');
  const user = await User.findOneAndUpdate(
    { email: req.input.email },
    {
      resetHash: hash(token),
      resetUntil: new Date(Date.now() + 30 * 60000),
    },
  );
  if (user) {
    const link = new URL('/reset', process.env.CLIENT_ORIGIN || 'http://localhost:5173');
    link.searchParams.set('token', token);
    await nodemailer
      .createTransport(process.env.SMTP_URL)
      .sendMail({
        from: process.env.MAIL_FROM,
        to: user.email,
        subject: 'Reset your Orbit password',
        text: `Set a new password within 30 minutes: ${link}`,
      })
      .catch(() => console.error('Orbit could not send a password reset email.'));
  }
  return reply(res, null);
};
exports.reset = async (req, res) => {
  const { token, password } = req.input;
  const user = await User.findOneAndUpdate(
    {
      resetHash: hash(token),
      resetUntil: { $gt: new Date() },
    },
    {
      $set: { password: await bcrypt.hash(password, 12) },
      $unset: { resetHash: 1, resetUntil: 1 },
    },
  );
  if (!user) throw problem(400, 'This reset link has expired.');
  await Session.deleteMany({ user: user.id });
  return reply(res, null);
};
