import EmbeddedPostgres from 'embedded-postgres';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const root = path.resolve(import.meta.dirname, '..');
const envFile = path.join(root, 'backend', '.env');
if (!fs.existsSync(envFile)) {
  const dbPassword = crypto.randomBytes(24).toString('hex');
  fs.writeFileSync(
    envFile,
    `DATABASE_URL=postgresql://taskflow:${dbPassword}@localhost:5433/taskflow?schema=public\nJWT_SECRET=${crypto.randomBytes(48).toString('hex')}\nPORT=4000\nAPP_URL=http://localhost:5173\nSMTP_HOST=localhost\nSMTP_PORT=1025\nSMTP_FROM=SprintOS <hello@taskflow.local>\nSEED_EMAIL=alex@taskflow.local\nSEED_PASSWORD=${crypto.randomBytes(12).toString('base64url')}\n`,
  );
  console.log('Created backend/.env with unique local credentials.');
}
const env = Object.fromEntries(
  fs
    .readFileSync(envFile, 'utf8')
    .split(/\r?\n/)
    .filter((s) => s.includes('='))
    .map((s) => {
      const i = s.indexOf('=');
      return [s.slice(0, i), s.slice(i + 1)];
    }),
);
const url = new URL(env.DATABASE_URL);
const databaseDir = path.join(root, '.local', 'postgres');
const pg = new EmbeddedPostgres({
  databaseDir,
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  port: Number(url.port),
  persistent: true,
  postgresFlags: ['-h', '127.0.0.1'],
  onLog: () => {},
  onError: (message) => {
    if (String(message).includes('FATAL')) console.error(message);
  },
});
if (!fs.existsSync(path.join(databaseDir, 'PG_VERSION'))) await pg.initialise();
await pg.start();
try {
  await pg.createDatabase(url.pathname.slice(1));
} catch (e) {
  if (!String(e).includes('already exists')) throw e;
}
console.log(`Local PostgreSQL is ready on 127.0.0.1:${url.port}. Credentials are in backend/.env.`);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, async () => {
    await pg.stop();
    process.exit(0);
  });
setInterval(() => {}, 60000);
