import { describe, expect, test } from "vitest";
import { invoiceEmailHtml, invoiceEmailText } from "./invoice-email";

const input = { fromName: "Acme & Co", message: "Hi <Pat>,\n\nLine one\nline two", number: 126, totalCents: 90000, dueDate: "2026-12-21", url: "https://example.com/i/abc" };

describe("invoice email", () => {
  test("HTML escapes the message and shows the invoice details and link", () => {
    const html = invoiceEmailHtml(input);
    expect(html).toContain("Hi &lt;Pat&gt;,");
    expect(html).not.toContain("<Pat>");
    expect(html).toContain("Acme &amp; Co");
    expect(html).toContain("Line one<br>line two");
    expect(html).toContain("$900.00");
    expect(html).toContain("0000126");
    expect(html).toContain("December 21, 2026");
    expect(html).toContain('href="https://example.com/i/abc"');
  });

  test("plain text ends with the link", () => {
    expect(invoiceEmailText(input)).toMatch(/View invoice 0000126: https:\/\/example\.com\/i\/abc$/);
  });
});
