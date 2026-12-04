import { SMTPServer } from 'smtp-server';
import { createServer } from 'node:http';
const messages = [];
const escape = (s) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const smtp = new SMTPServer({
  authOptional: true,
  disabledCommands: ['AUTH', 'STARTTLS'],
  size: 1024 * 1024,
  onData(stream, session, done) {
    let data = '';
    stream.on('data', (chunk) => {
      data += chunk.toString();
    });
    stream.on('end', () => {
      messages.unshift({
        date: new Date().toISOString(),
        to: session.envelope.rcptTo.map((r) => r.address).join(', '),
        raw: data.replace(/=\r?\n/g, '').replace(/=3D/g, '='),
      });
      messages.splice(100);
      done();
    });
  },
});
smtp.listen(1025, '127.0.0.1');
const web = createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  if (req.url === '/api/messages') {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(messages));
    return;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(
    `<!doctype html><html><head><title>SprintOS — Local email inbox</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:15px system-ui;background:#f7f7fb;color:#34313e;max-width:900px;margin:50px auto;padding:20px}h1{letter-spacing:-1px}p{color:#8e849b}article{border:1px solid #e8e3ef;background:white;padding:25px;margin:20px 0;border-radius:12px}small{color:#9d93ad}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:13px/1.8 monospace}a{color:#8875c8}header{display:flex;align-items:center;justify-content:space-between}header a{padding:10px 16px;background:white;border:1px solid #e8e3ef;border-radius:7px;text-decoration:none}</style></head><body><header><h1>SprintOS local inbox</h1><a href="/">Refresh inbox</a></header><p>Development mail stays on this computer. Nothing is sent to an external email provider.</p>${messages.length ? messages.map((m) => `<article><small>${escape(m.date)} · To: ${escape(m.to)}</small><pre>${escape(m.raw).replace(/http:\/\/(?:localhost|127\.0\.0\.1):5173\/(?:verify|reset)\?token=[a-f0-9]+/g, (url) => `<a href="${url}" target="_blank" rel="noreferrer">${url}</a>`)}</pre></article>`).join('') : '<article>Your verification and password recovery emails will appear here.</article>'}</body></html>`,
  );
});
web.listen(8025, '127.0.0.1', () =>
  console.log('Local mail inbox: http://localhost:8025 (SMTP: 127.0.0.1:1025)'),
);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    smtp.close();
    web.close();
  });
