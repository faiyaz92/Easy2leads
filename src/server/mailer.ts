import nodemailer from "nodemailer";

export const smtpConfigured = () => !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

export async function sendMail(m: { to: string; subject: string; text: string }) {
  const t = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await t.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: m.to,
    subject: m.subject,
    text: m.text,
    headers: { "List-Unsubscribe": `<mailto:${process.env.SMTP_USER}?subject=unsubscribe>` },
  });
}
