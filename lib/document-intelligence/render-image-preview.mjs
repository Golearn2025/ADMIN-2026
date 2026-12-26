import convert from "heic-convert";
import { createCanvas, loadImage } from "@napi-rs/canvas";

const maxEdge = Number(process.argv[2] || 1400);
const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const input = Buffer.concat(chunks);

function isHeic(bytes) {
  if (bytes.length < 12) return false;
  if (bytes.toString("ascii", 4, 8) !== "ftyp") return false;
  const brand = bytes.toString("ascii", 8, 12).toLowerCase();
  return ["heic", "heif", "mif1", "msf1", "heix"].includes(brand);
}

let source = input;
if (isHeic(input)) {
  source = Buffer.from(
    await convert({
      buffer: input,
      format: "JPEG",
      quality: 0.85,
    })
  );
}

const image = await loadImage(source);
const scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
const width = Math.max(1, Math.round(image.width * scale));
const height = Math.max(1, Math.round(image.height * scale));
const canvas = createCanvas(width, height);
const context = canvas.getContext("2d");
context.drawImage(image, 0, 0, width, height);
process.stdout.write(canvas.toBuffer("image/jpeg", maxEdge <= 160 ? 72 : 82));
