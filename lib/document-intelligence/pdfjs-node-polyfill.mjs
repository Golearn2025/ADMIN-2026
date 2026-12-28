function ensureIterator() {
  if ("Iterator" in globalThis) return;
  const iterator = function Iterator() {};
  iterator.prototype = Object.getPrototypeOf(Object.getPrototypeOf([][Symbol.iterator]()));
  Object.assign(globalThis, { Iterator: iterator });
}

function installTransfer(proto) {
  if (!proto) return;
  if (typeof proto.transferToFixedLength !== "function") {
    proto.transferToFixedLength = function transferToFixedLength(newLength) {
      const length = newLength ?? this.length ?? this.byteLength ?? 0;
      if (typeof this.subarray === "function" && typeof this.constructor === "function") {
        const next = new this.constructor(length);
        next.set(this.subarray(0, Math.min(this.length, length)));
        return next;
      }
      const source = this instanceof ArrayBuffer ? new Uint8Array(this) : new Uint8Array(this.buffer || this);
      const next = new ArrayBuffer(length);
      new Uint8Array(next).set(source.subarray(0, Math.min(source.length, length)));
      return next;
    };
  }
  if (typeof proto.transfer !== "function") {
    proto.transfer = function transfer(newLength) {
      return this.transferToFixedLength(newLength);
    };
  }
}

export function ensurePdfJsNodePolyfills() {
  ensureIterator();
  const typedArrays = [
    Uint8Array,
    Uint8ClampedArray,
    Int8Array,
    Uint16Array,
    Int16Array,
    Uint32Array,
    Int32Array,
    Float32Array,
    Float64Array,
    typeof BigUint64Array === "function" ? BigUint64Array : null,
    typeof BigInt64Array === "function" ? BigInt64Array : null,
  ];
  for (const ctor of typedArrays) {
    if (ctor) installTransfer(ctor.prototype);
  }
  installTransfer(ArrayBuffer.prototype);
}

ensurePdfJsNodePolyfills();
