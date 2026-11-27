const { Router } = require('express');
const { rateLimit } = require('express-rate-limit');
const { z } = require('zod');
const actions = require('../controllers/auth.cjs');
const { auth, validate } = require('../middleware/http.cjs');

const router = Router();
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
const email = z
  .string()
  .trim()
  .email()
  .max(254)
  .transform((value) => value.toLowerCase());
const password = z
  .string()
  .min(10)
  .refine((value) => Buffer.byteLength(value) <= 72, 'Use at most 72 bytes.');
const limit = rateLimit({
  windowMs: 15 * 60000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { message: 'Too many attempts. Try again in 15 minutes.' } },
});
router.post(
  '/register',
  limit,
  validate(z.object({ email, password, name: z.string().trim().min(1).max(80) })),
  actions.register,
);
router.post('/login', limit, validate(z.object({ email, password })), actions.login);
router.post('/forgot', limit, validate(z.object({ email })), actions.forgot);
router.post(
  '/reset',
  limit,
  validate(z.object({ token: z.string().regex(/^[a-f0-9]{64}$/), password })),
  actions.reset,
);
router.post('/refresh', actions.refresh);
router.post('/logout', actions.logout);
router.get('/me', auth, actions.me);
module.exports = router;
