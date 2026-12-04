import nodemailer from 'nodemailer';
async function deliver(email: string, subject: string, text: string) {
  if (!process.env.SMTP_HOST) throw new Error('Configure SMTP_HOST to send account emails.');
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 1025),
    secure: process.env.SMTP_SECURE === 'true',
    ...(process.env.SMTP_USER
      ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } }
      : {}),
  });
  await transport.sendMail({ from: process.env.SMTP_FROM, to: email, subject, text });
}

export async function sendVerificationCode(email: string, name: string, code: string) {
  await deliver(
    email,
    'Your SprintOS verification code',
    `Hi ${name},\n\nYour verification code is ${code}.\n\nEnter this code on SprintOS to verify your email. It expires in 10 minutes. Do not share it with anyone.`,
  );
}

export async function sendLink(email: string, name: string, token: string, kind: 'reset') {
  await deliver(
    email,
    'Reset your SprintOS password',
    `Hi ${name},\n\n${process.env.APP_URL}/${kind}?token=${token}\n\nThis link expires in 30 minutes.`,
  );
}
