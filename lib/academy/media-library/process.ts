import convert from "heic-convert";
import { isHeicMime } from "@/lib/document-intelligence/preview";
import { validateAcademyMediaDimensions } from "./validate";

export type ProcessedAcademyMedia = {
  original: Buffer;
  display: Buffer;
  thumb: Buffer;
  width: number;
  height: number;
  displayMime: "image/jpeg";
};

async function loadRaster(bytes: Buffer) {
  const { loadImage } = await import("@napi-rs/canvas");
  return loadImage(bytes);
}

async function resizeJpeg(bytes: Buffer, maxEdge: number, quality: number) {
  const { createCanvas, loadImage } = await import("@napi-rs/canvas");
  const image = await loadImage(bytes);
  const scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  // Transparent logos get an ivory backdrop in the JPEG derivatives.
  context.fillStyle = "#faf9f7";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  return {
    bytes: canvas.toBuffer("image/jpeg", quality),
    width: image.width,
    height: image.height,
  };
}

export async function processAcademyMedia(bytes: Buffer, mimeType: string): Promise<ProcessedAcademyMedia> {
  const original = Buffer.from(bytes);
  let raster: Buffer;
  let image: Awaited<ReturnType<typeof loadRaster>>;
  try {
    raster = isHeicMime(mimeType)
      ? Buffer.from(await convert({ buffer: bytes, format: "JPEG", quality: 0.92 }))
      : bytes;
    image = await loadRaster(raster);
  } catch {
    throw new Error("This image could not be read. Try another file.");
  }
  const dimensions = validateAcademyMediaDimensions(image.width, image.height);
  if (!dimensions.ok) {
    throw new Error(dimensions.error);
  }
  const display = await resizeJpeg(raster, 1600, 82);
  const thumb = await resizeJpeg(raster, 360, 72);
  return {
    original,
    display: display.bytes,
    thumb: thumb.bytes,
    width: image.width,
    height: image.height,
    displayMime: "image/jpeg",
  };
}
