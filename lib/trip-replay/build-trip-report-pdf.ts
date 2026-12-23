import PDFDocument from "pdfkit";
import { formatUkStamp } from "./format";
import type { TripReplayPin, TripReplayTrip } from "./types";

type ReportInput = {
  trip: TripReplayTrip;
  pins: TripReplayPin[];
  customerName: string;
  mapImage: Buffer | null;
};

function addFooter(doc: PDFKit.PDFDocument, page: number) {
  const bottom = doc.page.margins.bottom;
  const y = doc.y;
  doc.page.margins.bottom = 0;
  doc.fontSize(8).fillColor("#6B7280").text(`Vantage Lane  ·  Trip report  ·  Page ${page}`, 48, doc.page.height - 32, {
    align: "left",
    lineBreak: false,
    width: doc.page.width - 96,
  });
  doc.page.margins.bottom = bottom;
  doc.y = y;
}

function ensureTrailSpace(doc: PDFKit.PDFDocument) {
  if (doc.y <= doc.page.height - 78) return;
  addFooter(doc, doc.bufferedPageRange().count);
  doc.addPage();
}

export async function buildTripReportPdf(input: ReportInput): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margin: 48 });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk) => chunks.push(chunk as Buffer));

  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  doc.fillColor("#111827").fontSize(11).text("VANTAGE LANE", { continued: false });
  doc.moveDown(0.2);
  doc.fontSize(20).fillColor("#111827").text("Trip report");
  doc.fontSize(10).fillColor("#6B7280").text("Dispute and operations record  ·  times in UK");
  doc.moveDown();

  doc.fontSize(12).fillColor("#111827").text(input.trip.reference);
  doc.fontSize(10).fillColor("#374151");
  doc.text(`Customer: ${input.customerName || "—"}`);
  doc.text(`Driver: ${input.trip.driver_name || "—"}`);
  doc.text(`Vehicle: ${input.trip.plate_number || "—"}`);
  doc.text(`Status: ${input.trip.booking_status} / ${input.trip.trip_status}`);
  doc.text(`Scheduled: ${formatUkStamp(input.trip.scheduled_at)}`);
  doc.text(`Pickup: ${input.trip.pickup_address || "—"}`);
  doc.text(`Drop-off: ${input.trip.dropoff_address || "—"}`);
  doc.moveDown(0.6);
  doc.text(`Started: ${formatUkStamp(input.trip.started_at)}`);
  doc.text(`Arrived: ${formatUkStamp(input.trip.arrived_at_pickup)}`);
  doc.text(`Onboard: ${formatUkStamp(input.trip.passenger_onboard_at)}`);
  doc.text(`Completed: ${formatUkStamp(input.trip.completed_at)}`);
  doc.text(`Pins recorded: ${input.pins.length}`);

  if (input.mapImage) {
    doc.moveDown();
    doc.image(input.mapImage, { fit: [500, 260], align: "center" });
    doc.moveDown(0.3);
    doc.fontSize(8).fillColor("#6B7280").text("A pickup  ·  B drop-off  ·  gold line GPS trail");
  }

  addFooter(doc, 1);
  doc.addPage();
  doc.fontSize(14).fillColor("#111827").text("GPS trail");
  doc.moveDown(0.4);
  doc.fontSize(9).fillColor("#374151");

  input.pins.forEach((pin, index) => {
    ensureTrailSpace(doc);
    const street = pin.place_label || "Street unavailable";
    doc.text(
      `${index + 1}. ${formatUkStamp(pin.recorded_at)}  ·  ${street}  ·  ${pin.trip_status || pin.source}`
    );
    doc.fillColor("#6B7280").text(`    ${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}`);
    doc.fillColor("#374151");
  });

  addFooter(doc, doc.bufferedPageRange().count);
  doc.end();
  return done;
}
