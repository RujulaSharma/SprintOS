import { createServer } from 'http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { app } from './app';
import { db } from './lib/db';
import { secret } from './middleware/auth';
import { setRealtime } from './services/activity';
secret();
const server = createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.APP_URL || 'http://localhost:5173', credentials: true },
});
io.use(async (socket, next) => {
  try {
    const claims = jwt.verify(socket.handshake.auth.token, secret()) as jwt.JwtPayload;
    const member = await db.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId: claims.org, userId: claims.sub! } },
    });
    const session = await db.refreshToken.findFirst({
      where: { id: claims.sid, userId: claims.sub, expiresAt: { gt: new Date() } },
    });
    if (!member || !session) throw new Error();
    socket.data.org = claims.org;
    socket.data.exp = claims.exp;
    socket.data.sid = claims.sid;
    socket.data.userId = claims.sub;
    next();
  } catch {
    next(new Error('Unauthorized'));
  }
});
io.on('connection', (socket) => {
  socket.join(socket.data.org);
  socket.join('session:' + socket.data.sid);
  socket.join('user:' + socket.data.userId);
  const delay = Math.max(0, socket.data.exp * 1000 - Date.now());
  const timer = setTimeout(() => socket.disconnect(true), delay);
  socket.on('disconnect', () => clearTimeout(timer));
});
setRealtime(io);
server.listen(Number(process.env.PORT || 4000), process.env.HOST || '127.0.0.1', () =>
  console.log(`TaskFlow API: http://127.0.0.1:${process.env.PORT || 4000}`),
);
for (const signal of ['SIGTERM', 'SIGINT'])
  process.on(signal, () => {
    io.close();
    server.close(async () => {
      await db.$disconnect();
      process.exit(0);
    });
  });
