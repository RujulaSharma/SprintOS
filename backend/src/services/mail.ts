import nodemailer from 'nodemailer';
export async function sendLink(
  email: string,
  name: string,
  token: string,
  kind: 'verify' | 'reset',
) {
  if (!process.env.SMTP_HOST) throw new Error('Configure SMTP_HOST to send account emails.');
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 1025),
    secure: process.env.SMTP_SECURE === 'true',
    ...(process.env.SMTP_USER
      ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } }
      : {}),
  });
  await transport.sendMail({
    from: process.env.SMTP_FROM,
    to: email,
    subject: kind === 'verify' ? 'Verify your TaskFlow account' : 'Reset your TaskFlow password',
    text: `Hi ${name},\n\n${process.env.APP_URL}/${kind}?token=${token}\n\nThis link expires in ${kind === 'verify' ? '24 hours' : '30 minutes'}.`,
  });
}
