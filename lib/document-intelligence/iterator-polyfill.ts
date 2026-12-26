export function ensureIterator() {
  if ("Iterator" in globalThis) return;
  const iterator = function Iterator() {};
  iterator.prototype = Object.getPrototypeOf(Object.getPrototypeOf([][Symbol.iterator]()));
  Object.assign(globalThis, { Iterator: iterator });
}

ensureIterator();
