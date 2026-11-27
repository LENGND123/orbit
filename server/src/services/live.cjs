const { Server } = require('socket.io');
const { verify } = require('./tokens.cjs');
const { projectAccess } = require('../middleware/board.cjs');
const { User } = require('../models/auth.cjs');

const room = (projectId) => `project:${projectId}`;
let io;
exports.publish = (projectId, kind, task) =>
  io?.to(room(projectId)).emit('board:change', { kind, task });

exports.connectLive = (server) => {
  const origin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
  io = new Server(server, {
    cors: { origin, credentials: true },
    allowRequest: (request, callback) =>
      callback(null, !request.headers.origin || request.headers.origin === origin),
    maxHttpBufferSize: 4096,
  });
  io.use(async (socket, next) => {
    try {
      const id = verify(socket.handshake.auth.access, 'access');
      const { project } = await projectAccess(socket.handshake.auth.projectId, id);
      const user = await User.findById(id).select('name');
      if (!user) throw new Error('Account missing');
      socket.data = { projectId: project.id, user: { id, name: user.name } };
      next();
    } catch {
      next(new Error('Board access could not be confirmed.'));
    }
  });
  async function presence(channel) {
    const clients = await io.in(channel).fetchSockets();
    const users = new Map(clients.map((socket) => [socket.data.user.id, socket.data.user]));
    io.to(channel).emit('board:presence', [...users.values()]);
  }
  io.on('connection', async (socket) => {
    const channel = room(socket.data.projectId);
    await socket.join(channel);
    await presence(channel);
    let lastCursor = 0;
    socket.on('board:cursor', (point) => {
      const now = Date.now();
      if (
        now - lastCursor < 50 ||
        !point ||
        ![point.x, point.y].every((value) => Number.isFinite(value) && value >= 0 && value <= 1)
      )
        return;
      lastCursor = now;
      socket.to(channel).volatile.emit('board:cursor', {
        socketId: socket.id,
        user: socket.data.user,
        x: point.x,
        y: point.y,
      });
    });
    socket.on('disconnect', () => {
      socket.to(channel).emit('board:cursor-left', socket.id);
      void presence(channel);
    });
  });
  return io;
};
