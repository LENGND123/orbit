const mongoose = require('mongoose');
const { createServer } = require('node:http');
const app = require('./app.cjs');
const { connectLive } = require('./services/live.cjs');

async function start() {
  if (!process.env.MONGODB_URI || (process.env.JWT_SECRET || '').length < 32) {
    throw new Error('Set MONGODB_URI and a JWT_SECRET of at least 32 characters.');
  }
  await mongoose.connect(process.env.MONGODB_URI);
  const server = createServer(app);
  connectLive(server);
  server.listen(process.env.PORT || 4000, () => console.log('Orbit API is ready.'));
}

start().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
