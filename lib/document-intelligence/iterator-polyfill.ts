import "./pdfjs-node-polyfill.mjs";

export function ensureIterator() {
  if ("Iterator" in globalThis) return;
  const iterator = function Iterator() {};
  (iterator as unknown as { prototype: object }).prototype = Object.getPrototypeOf(
    Object.getPrototypeOf([][Symbol.iterator]())
  );
  Object.assign(globalThis, { Iterator: iterator });
}

ensureIterator();
