// The fictional Video for Windows device produces a fixed color-bar test card.
const colors = [0xffffff, 0xffff00, 0x00ffff, 0x00ff00, 0xff00ff, 0xff0000, 0x0000ff, 0x000000];
const depths = [8, 16, 24, 32];
const maxBytes = 4 * 1024 * 1024;
const maxDimension = 4096;
const strideFor = (width, bits) => 4 * Math.ceil(width * bits / 32);
const offsetFor = bits => 54 + (bits === 8 ? colors.length * 4 : 0);

export function bitmapSize(format) {
  const {width, height, bits} = format || {};
  if (![width, height].every(n => Number.isInteger(n) && n > 0 && n <= maxDimension) || !depths.includes(bits)) return 0;
  const size = offsetFor(bits) + height * strideFor(width, bits);
  return size <= maxBytes ? size : 0;
}

export function bitmapBytes(format) {
  const size = bitmapSize(format);
  if (!size) throw Error('Invalid capture format');
  const {width, height, bits} = format;
  const stride = strideFor(width, bits), pixelOffset = offsetFor(bits);
  const bytes = new Uint8Array(size);
  const header = new DataView(bytes.buffer);
  bytes.set([0x42, 0x4d]);
  header.setUint32(2, bytes.length, true);
  header.setUint32(10, pixelOffset, true);
  header.setUint32(14, 40, true); // BITMAPINFOHEADER
  header.setInt32(18, width, true);
  header.setInt32(22, height, true);
  header.setUint16(26, 1, true);
  header.setUint16(28, bits, true);
  header.setUint32(34, stride * height, true);
  if (bits === 8) {
    header.setUint32(46, colors.length, true);
    colors.forEach((color, i) => header.setUint32(54 + i * 4, color, true));
  }
  for (let x = 0; x < width; x++) {
    const index = Math.floor(x * colors.length / width);
    const color = colors[index], p = pixelOffset + x * (bits / 8);
    if (bits === 8) bytes[p] = index;
    else if (bits === 16) {
      const rgb555 = ((color >> 9) & 0x7c00) | ((color >> 6) & 0x03e0) | ((color >> 3) & 0x001f);
      header.setUint16(p, rgb555, true);
    } else {
      bytes[p] = color & 255;
      bytes[p + 1] = (color >> 8) & 255;
      bytes[p + 2] = (color >> 16) & 255;
    }
  }
  const row = bytes.subarray(pixelOffset, pixelOffset + stride);
  for (let y = 1; y < height; y++) bytes.set(row, pixelOffset + y * stride);
  return bytes;
}
