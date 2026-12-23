type Point = { lat: number; lng: number };

function encodeSigned(value: number): string {
  let next = value < 0 ? ~(value << 1) : value << 1;
  let output = "";
  while (next >= 0x20) {
    output += String.fromCharCode((0x20 | (next & 0x1f)) + 63);
    next >>= 5;
  }
  output += String.fromCharCode(next + 63);
  return output;
}

export function encodePolyline(points: Point[], precision = 5): string {
  const factor = 10 ** precision;
  let lastLat = 0;
  let lastLng = 0;
  let output = "";

  for (const point of points) {
    const lat = Math.round(point.lat * factor);
    const lng = Math.round(point.lng * factor);
    output += encodeSigned(lat - lastLat);
    output += encodeSigned(lng - lastLng);
    lastLat = lat;
    lastLng = lng;
  }

  return output;
}
