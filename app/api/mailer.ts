import nodemailer from "nodemailer";

export const OFFICIAL_GMAIL = "iubdcofficial@gmail.com";
export const senderGmail = (process.env.GMAIL_USER || OFFICIAL_GMAIL).trim();
const normalizedPass = () =>
  (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
export const mailConfigured = !!(senderGmail && normalizedPass());
export const isMailConfigured = () => !!(senderGmail && normalizedPass());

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
  const user = (process.env.GMAIL_USER || OFFICIAL_GMAIL).trim();
  const pass = normalizedPass();
  if (!user || !pass)
    throw Error("Gmail sending is not configured on the server.");
  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
  });
  const list = bcc?.filter(Boolean) || [];
  const chunks: string[][] = [];
  for (let i = 0; i < list.length; i += 50) chunks.push(list.slice(i, i + 50));
  if (!chunks.length) chunks.push([]);

  try {
    for (const batch of chunks) {
      await transporter.sendMail({
        from: `"IUBDC Debate Studio" <${user}>`,
        replyTo: user,
        to: to || user,
        ...(batch.length ? { bcc: batch } : {}),
        subject,
        text,
      });
    }
  } catch (err: any) {
    if (err?.code === "EAUTH" || err?.responseCode === 535) {
      throw Error(
        `Gmail rejected GMAIL_APP_PASSWORD for ${user}. Generate a fresh App Password with 2-Step Verification enabled.`,
      );
    }
    throw err;
  }
}
