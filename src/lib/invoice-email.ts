import { formatInvoiceNumber } from "@/lib/time";

// The email a client gets for an invoice. Pure, so the send dialog previews exactly what the server sends.
export type InvoiceEmailInput = {
  fromName: string;
  message: string;
  number: number;
  totalCents: number;
  dueDate: string; // YYYY-MM-DD
  url: string;
};

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format;
const longDate = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" }).format;

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// Plain-text version, for mail apps that don't show HTML. The link always goes last, so editing the message can't drop it.
export function invoiceEmailText({ message, number, url }: InvoiceEmailInput) {
  return `${message}\n\nView invoice ${formatInvoiceNumber(number)}: ${url}`;
}

// Tables and inline styles only: that's what email apps (Gmail, Outlook) reliably render.
export function invoiceEmailHtml({ fromName, message, number, totalCents, dueDate, url }: InvoiceEmailInput) {
  const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
  const paragraphs = message
    .trim()
    .split(/\n\s*\n/)
    .filter(Boolean)
    .map((p) => `<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:#27272a;">${escape(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
  const row = (label: string, value: string) =>
    `<tr><td style="padding:4px 0;font-size:14px;color:#71717a;">${label}</td><td align="right" style="padding:4px 0;font-size:14px;color:#18181b;">${value}</td></tr>`;

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:${font};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;">
<tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;">
    <tr><td style="padding:28px 32px 0;font-size:16px;font-weight:600;color:#18181b;">${escape(fromName)}</td></tr>
    <tr><td style="padding:24px 32px 8px;">${paragraphs}</td></tr>
    <tr><td style="padding:0 32px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fafafa;border:1px solid #e4e4e7;border-radius:8px;">
        <tr><td style="padding:20px 20px 12px;">
          <div style="font-size:13px;color:#71717a;">Amount due</div>
          <div style="font-size:30px;font-weight:600;color:#18181b;padding-top:4px;">${money(totalCents / 100)}</div>
        </td></tr>
        <tr><td style="padding:0 20px 16px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            ${row("Invoice", formatInvoiceNumber(number))}
            ${row("Due", longDate(new Date(`${dueDate}T00:00:00Z`)))}
          </table>
        </td></tr>
      </table>
    </td></tr>
    <tr><td align="center" style="padding:28px 32px;">
      <a href="${escape(url)}" style="display:inline-block;background:#18181b;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 28px;border-radius:8px;">View invoice</a>
    </td></tr>
    <tr><td style="padding:0 32px 28px;font-size:12px;line-height:18px;color:#a1a1aa;">
      Button not working? Open this link:<br><a href="${escape(url)}" style="color:#71717a;word-break:break-all;">${escape(url)}</a>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
}
