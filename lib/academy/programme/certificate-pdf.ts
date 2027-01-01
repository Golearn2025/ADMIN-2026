import { readFileSync } from "fs";
import { join } from "path";
import PDFDocument from "pdfkit";
import { CERTIFICATE_WORDING as W, formatDate, SAMPLE_MARK, type IssuedCertificate } from "./certificates";

const GOLD = "#a8843f";
const INK = "#2b2a28";
const MUTED = "#6f6a61";

/** Standard PDF fonts cover Western European characters only. */
const printable = (s: string) => Array.from(s).map((ch) => (/[\u0000-ÿ–—‘’“”]/.test(ch) ? ch : ch.normalize("NFD").replace(/[^\u0000-ÿ]/g, "") || "?")).join("");

export function buildCertificatePdf(c: IssuedCertificate): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 0, info: { Title: `${W.heading} ${c.reference}`, Author: "Vantage Lane Academy" } });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  const { width, height } = doc.page;
  const line = (text: string, y: number, font: string, size: number, color = INK, spacing = 0) => {
    const value = printable(text);
    doc.font(font).fontSize(size);
    while (size > 12 && doc.widthOfString(value, { characterSpacing: spacing }) > width - 180) doc.fontSize(--size);
    doc.fillColor(color).text(value, 90, y, { width: width - 180, align: "center", characterSpacing: spacing });
  };

  doc.rect(0, 0, width, height).fill("#fbf8f1");
  doc.lineWidth(1.4).strokeColor(GOLD).rect(24, 24, width - 48, height - 48).stroke();
  doc.lineWidth(0.5).rect(31, 31, width - 62, height - 62).stroke();

  if (c.sample) {
    doc.save().rotate(-24, { origin: [width / 2, height / 2] }).font("Helvetica-Bold").fontSize(58).fillColor("#9a3b2e").fillOpacity(0.13);
    doc.text(SAMPLE_MARK, 0, height / 2 - 30, { width, align: "center", lineBreak: false });
    doc.restore();
  }

  const logo = readFileSync(join(process.cwd(), "public/academy/brand/vantage-lane-monogram.png"));
  doc.image(logo, width / 2 - 15, 54, { height: 50 });
  line(W.academy, 118, "Times-Roman", 13, GOLD, 3.5);
  line(W.heading, 146, "Times-Roman", 32, INK, 2.5);
  doc.lineWidth(0.8).moveTo(width / 2 - 50, 192).lineTo(width / 2 + 50, 192).stroke();
  line(W.intro, 210, "Times-Italic", 15, MUTED);
  line(c.learnerName, 236, "Times-Italic", 38);
  doc.lineWidth(0.5).moveTo(width / 2 - 170, 284).lineTo(width / 2 + 170, 284).stroke();
  line(W.completed, 298, "Times-Roman", 15, MUTED);
  line(c.programmeTitle, 322, "Times-Bold", 21);
  doc.font("Times-Roman").fontSize(14).fillColor(MUTED).text(W.closing, 170, 356, { width: width - 340, align: "center", lineGap: 3 });

  const facts: Array<[string, string]> = [
    ["Reference", c.reference],
    ["Version", c.programmeVersion],
    ["Completed", formatDate(c.completedAt)],
    ["Issued", formatDate(c.issuedAt)],
    ...(c.expiresAt ? ([["Valid until", formatDate(c.expiresAt)]] as Array<[string, string]>) : []),
  ];
  facts.forEach(([label, value], i) => {
    const x = 80 + (i % 3) * 130;
    const y = 430 + Math.floor(i / 3) * 36;
    doc.font("Helvetica").fontSize(7.5).fillColor(GOLD).text(label.toUpperCase(), x, y, { width: 125, characterSpacing: 1 });
    doc.font("Times-Roman").fontSize(12).fillColor(INK).text(printable(value), x, y + 12, { width: 125 });
  });
  doc.lineWidth(0.6).strokeColor(INK).moveTo(width - 300, 470).lineTo(width - 80, 470).stroke();
  doc.font("Times-Roman").fontSize(11).fillColor(MUTED).text(printable(c.signatoryTitle), width - 300, 478, { width: 220, align: "center" });

  if (c.sample) line(SAMPLE_MARK, 516, "Helvetica-Bold", 11, "#9a3b2e", 2);
  line(W.disclaimer, 538, "Helvetica", 8, MUTED);
  doc.end();
  return done;
}
