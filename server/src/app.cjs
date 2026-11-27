const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookies = require('cookie-parser');
const { sanitize } = require('express-mongo-sanitize');
const swagger = require('swagger-ui-express');
const { errors, problem, reply } = require('./middleware/http.cjs');
const auth = require('./routes/auth.cjs');
const board = require('./routes/board.cjs');
const collaboration = require('./routes/collaboration.cjs');
const ai = require('./routes/ai.cjs');
const openapi = require('./openapi.cjs');

const app = express();
const client = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
app.use(
  helmet(),
  cors({ origin: client, credentials: true }),
  express.json({ limit: '128kb' }),
  cookies(),
);
app.use((req, res, next) => {
  if (req.get('origin') && req.get('origin') !== client)
    throw problem(403, 'Request origin is not allowed.');
  if (req.body) sanitize(req.body);
  next();
});
app.get('/api/v1/health', (req, res) => reply(res, { status: 'ok' }));
app.get('/api/v1/openapi.json', (req, res) => res.json(openapi));
app.use(
  '/api/v1/docs',
  (req, res, next) => {
    res.set(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'",
    );
    next();
  },
  swagger.serve,
  swagger.setup(openapi),
);
app.use('/api/v1/auth', auth);
app.use('/api/v1', board);
app.use('/api/v1', collaboration);
app.use('/api/v1/ai', ai);
app.use((req, res, next) => next(problem(404, 'That endpoint could not be found.')));
app.use(errors);
module.exports = app;
