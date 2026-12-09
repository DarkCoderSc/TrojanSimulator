// A named screenshot is a real 24-bit BMP on the bounded virtual disk.
// The standalone picture viewer can open it after a copy, rename or reload.
export function screenBitmap(canvas) {
  const limit = 65536, offset = 54;
  const stride = width => Math.ceil(width * 3 / 4) * 4;
  const scale = Math.min(1, Math.sqrt((limit - offset) / (stride(canvas.width) * canvas.height)));
  const width = Math.max(1, Math.floor(canvas.width * scale));
  const row = stride(width);
  const height = Math.min(Math.max(1, Math.floor(canvas.height * scale)), Math.floor((limit - offset) / row));
  let surface = canvas;
  if (width !== canvas.width || height !== canvas.height) {
    surface = canvas.ownerDocument.createElement('canvas');
    surface.width = width;
    surface.height = height;
    surface.getContext('2d').drawImage(canvas, 0, 0, width, height);
  }
  const pixels = surface.getContext('2d').getImageData(0, 0, width, height).data;
  const bytes = new Uint8Array(offset + row * height);
  const header = new DataView(bytes.buffer);
  bytes.set([0x42, 0x4d]);
  header.setUint32(2, bytes.length, true);
  header.setUint32(10, offset, true);
  header.setUint32(14, 40, true);
  header.setInt32(18, width, true);
  header.setInt32(22, -height, true); // Top-down rows, as returned by the canvas.
  header.setUint16(26, 1, true);
  header.setUint16(28, 24, true);
  header.setUint32(34, bytes.length - offset, true);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const src = 4 * (y * width + x), dest = offset + y * row + x * 3;
      bytes[dest] = pixels[src + 2];
      bytes[dest + 1] = pixels[src + 1];
      bytes[dest + 2] = pixels[src];
    }
  }
  return {bytes, width, height};
}
