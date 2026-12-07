import nodemailer from "nodemailer";

type Email = { fromName: string; to: string; replyTo: string; subject: string; text: string; html: string };

// The address emails come from (the sender name changes per email).
export const fromAddress = process.env.EMAIL_FROM || "invoices@example.com";

// Sends one email (HTML, with a plain-text version) over SMTP. Needs SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS; EMAIL_FROM is optional.
// For now that's a Mailtrap sandbox inbox (sandbox.smtp.mailtrap.io), which catches every email so nothing reaches
// the client. Switching to a real provider is only a change of these env vars.
// Without SMTP_HOST, local dev prints the email to the terminal instead.
// `caughtBy` says where a test send ended up instead of the recipient's inbox.
export async function sendEmail(email: Email): Promise<{ error?: string; caughtBy?: string }> {
  const host = process.env.SMTP_HOST;
  if (!host) {
    if (process.env.NODE_ENV === "production") return { error: "Email isn't set up yet (SMTP_HOST and friends)" };
    console.log(`\n--- Email not sent (no SMTP_HOST) ---\nFrom: ${email.fromName}\nTo: ${email.to}\nReply-To: ${email.replyTo}\nSubject: ${email.subject}\n\n${email.text}\n---\n`);
    return { caughtBy: "the dev server's terminal" };
  }

  const transport = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT) || 587,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  try {
    await transport.sendMail({
      from: { name: email.fromName, address: fromAddress },
      to: email.to,
      replyTo: email.replyTo,
      subject: email.subject,
      text: email.text,
      html: email.html,
    });
  } catch (err) {
    console.error("SMTP refused the email:", err);
    return { error: "The email server refused the email. Try again, or check the server logs." };
  }
  return host.includes("sandbox.smtp.mailtrap.io") ? { caughtBy: "your Mailtrap test inbox" } : {};
}
