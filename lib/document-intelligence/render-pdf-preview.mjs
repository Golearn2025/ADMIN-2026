import { renderPageAsImage } from "unpdf";

function ensureIterator() {
  if ("Iterator" in globalThis) return;
  const iterator = function Iterator() {};
  iterator.prototype = Object.getPrototypeOf(Object.getPrototypeOf([][Symbol.iterator]()));
  Object.assign(globalThis, { Iterator: iterator });
}

ensureIterator();

const width = Number(process.argv[2] || 160);
const page = Math.max(1, Number(process.argv[3] || 1));
const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const bytes = Buffer.concat(chunks);

const image = await renderPageAsImage(Uint8Array.from(bytes), page, {
  canvasImport: () => import("@napi-rs/canvas"),
  width,
  format: "jpeg",
  quality: width <= 160 ? 0.72 : 0.82,
});

process.stdout.write(Buffer.from(image));
