const { ZodError } = require('zod');
const { verify } = require('../services/tokens.cjs');

exports.problem = (status, message) => Object.assign(new Error(message), { status });
exports.validate = (schema) => (req, res, next) => {
  req.input = schema.parse(req.body);
  next();
};
exports.auth = (req, res, next) => {
  try {
    req.userId = verify(req.get('authorization')?.match(/^Bearer (.+)$/i)?.[1], 'access');
  } catch {
    throw exports.problem(401, 'Sign in to continue.');
  }
  next();
};
exports.reply = (res, data, status = 200) => res.status(status).json({ data });
exports.errors = (error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status =
    error instanceof ZodError
      ? 400
      : error.code === 11000
        ? 409
        : error.code === 'LIMIT_FILE_SIZE'
          ? 413
          : error.name === 'MulterError'
            ? 400
            : error.status || 500;
  if (status === 500) console.error(error);
  const message =
    status === 500
      ? 'Orbit could not complete the request.'
      : error instanceof ZodError
        ? error.issues[0].message
        : error.code === 11000
          ? 'An account already uses that email.'
          : error.message;
  res.status(status).json({ error: { message } });
};
