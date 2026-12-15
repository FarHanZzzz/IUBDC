import nodemailer from "nodemailer";

export const OFFICIAL_GMAIL = "iubdcofficial@gmail.com";
export const senderGmail = process.env.GMAIL_USER || OFFICIAL_GMAIL;
export const mailConfigured = !!(senderGmail && process.env.GMAIL_APP_PASSWORD);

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
      user: senderGmail,
      pass: process.env.GMAIL_APP_PASSWORD,
    },
  });
  await transporter.sendMail({
    from: `"IUBDC Debate Studio" <${senderGmail}>`,
    to: to || senderGmail,
    ...(bcc?.length ? { bcc } : {}),
    subject,
    text,
  });
}
