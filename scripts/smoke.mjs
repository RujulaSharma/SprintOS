import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { io } from 'socket.io-client';
import assert from 'node:assert/strict';
const root = new URL('../', import.meta.url);
const env = Object.fromEntries(
  fs
    .readFileSync(new URL('backend/.env', root), 'utf8')
    .split(/\r?\n/)
    .filter((s) => s.includes('='))
    .map((s) => {
      const i = s.indexOf('=');
      return [s.slice(0, i), s.slice(i + 1)];
    }),
);
process.env.DATABASE_URL = env.DATABASE_URL;
const db = new PrismaClient();
const base = 'http://127.0.0.1:4000/api';
const email = `smoke-${randomUUID()}@example.test`;
const password = randomUUID() + randomUUID();
let userId, organizationId, ownSocket, otherSocket;
const call = async (path, body, token, method = 'POST') => {
  const r = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await r.json();
  assert.ok(r.ok, `${method} ${path}: ${JSON.stringify(result)}`);
  return result.data;
};
try {
  await call('/auth/register', {
    email,
    password,
    name: 'SMTP Smoke Test',
    organization: 'Isolated smoke workspace',
  });
  const user = await db.user.findUniqueOrThrow({
    where: { email },
    include: { memberships: true },
  });
  userId = user.id;
  organizationId = user.memberships[0].organizationId;
  const inbox = await fetch('http://127.0.0.1:8025/api/messages').then((r) => r.json());
  const message = inbox.find((m) => m.to === email);
  assert.ok(message, 'Registration email arrived through actual SMTP');
  const code = message.raw.match(/verification code is (\d{6})/)?.[1];
  assert.ok(code, 'Six-digit verification code present');
  await call('/auth/verify', { email, code });
  const own = await call('/auth/login', { email, password });
  const other = await call('/auth/login', { email: env.SEED_EMAIL, password: env.SEED_PASSWORD });
  ownSocket = io('http://127.0.0.1:4000', {
    auth: { token: own.accessToken },
    transports: ['websocket'],
    reconnection: false,
  });
  otherSocket = io('http://127.0.0.1:4000', {
    auth: { token: other.accessToken },
    transports: ['websocket'],
    reconnection: false,
  });
  const connected = (socket) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('WebSocket connection timed out')), 10000);
      socket.once('connect', () => {
        clearTimeout(timer);
        resolve();
      });
      socket.once('connect_error', (e) => {
        clearTimeout(timer);
        reject(e);
      });
    });
  await Promise.all([connected(ownSocket), connected(otherSocket)]);
  let leaked = false;
  otherSocket.on('workspace:updated', () => {
    leaked = true;
  });
  const nextUpdate = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Realtime event missing')), 10000);
    ownSocket.once('workspace:updated', (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
  const project = await call(
    '/projects',
    { name: 'SMTP and realtime smoke', key: 'SMK' },
    own.accessToken,
  );
  const event = await nextUpdate;
  assert.equal(event.entityId, project.id);
  assert.equal(leaked, false, 'Other organization must not receive events');
  const task = await call(
    '/tasks',
    { title: 'Verify real database persistence', projectId: project.id, status: 'IN_PROGRESS' },
    own.accessToken,
  );
  const stored = await call('/tasks/' + task.id, null, own.accessToken, 'GET');
  assert.equal(stored.status, 'IN_PROGRESS');
  await call('/auth/forgot', { email });
  const recovery = (await fetch('http://127.0.0.1:8025/api/messages').then((r) => r.json())).find(
    (m) => m.to === email && m.raw.includes('/reset?token='),
  );
  assert.ok(recovery, 'Recovery email arrived through actual SMTP');
  const revoked = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Revoked WebSocket did not disconnect')), 5000);
    ownSocket.once('disconnect', () => {
      clearTimeout(timer);
      resolve();
    });
  });
  await call(
    '/workspace/password',
    { currentPassword: password, password: randomUUID() + randomUUID() },
    own.accessToken,
  );
  await revoked;
  assert.equal(otherSocket.connected, true, 'Other organization session remains connected');
  console.log(
    'PASS: actual SMTP registration and recovery, email verification, real WebSocket events, tenant room isolation, task persistence, and socket revocation.',
  );
} finally {
  ownSocket?.disconnect();
  otherSocket?.disconnect();
  if (organizationId) await db.organization.deleteMany({ where: { id: organizationId } });
  if (userId) await db.user.deleteMany({ where: { id: userId } });
  await db.$disconnect();
}
