import nodemailer from "nodemailer";

export const mailConfigured = !!(
  process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD
);

export async function sendGmail({
  to,
  bcc,
  subject,
  text,
}: {
  to?: string;
  bcc?: string[];
  subject: string;
  text: string;
}) {
  if (!mailConfigured)
    throw Error("Gmail sending is not configured on the server.");
  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD,
    },
  });
  await transporter.sendMail({
    from: `"IUBDC Debate Studio" <${process.env.GMAIL_USER}>`,
    ...(to ? { to } : {}),
    ...(bcc?.length ? { bcc } : {}),
    subject,
    text,
  });
}
