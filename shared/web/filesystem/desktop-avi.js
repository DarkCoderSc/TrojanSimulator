// One silent, fixed-rate MJPEG stream in a classic RIFF AVI. The byte limit is
// shared with the simulated XP and Windows 98 file transfer paths.
export const DESKTOP_AVI_MAX_BYTES = 65536;
const movieStart = 224;
const padded = size => size + size % 2;
const bounded = (value, max) => Number.isInteger(value) && value >= 1 && value <= max;

export function desktopAviSize(frames) {
  // Each sample has an eight-byte chunk header, word padding and an index entry.
  return frames.reduce((size, frame) => size + 8 + padded(frame.length) + 16, movieStart + 8);
}

function jpegMatches(bytes, width, height) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 16 || bytes[0] !== 255 || bytes[1] !== 216 ||
      bytes.at(-2) !== 255 || bytes.at(-1) !== 217) return false;
  const word = i => bytes[i] * 256 + bytes[i + 1];
  let matched = false;
  for (let i = 2; i + 4 < bytes.length;) {
    if (bytes[i++] !== 255) return false;
    while (bytes[i] === 255) i++;
    const marker = bytes[i++], length = word(i);
    if (length < 2 || i + length > bytes.length - 2) return false;
    if (marker === 0xda) return matched; // Start of the compressed scan.
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      if (matched || length < 11 || bytes[i + 2] !== 8 || word(i + 3) !== height || word(i + 5) !== width) return false;
      matched = true;
    }
    i += length;
  }
  return false;
}

export function encodeDesktopAvi({width, height, durationMs, frames}) {
  if (!bounded(width, 2048) || !bounded(height, 2048) || !bounded(durationMs, 10000) ||
      !Array.isArray(frames) || !bounded(frames.length, 120)) throw Error('Invalid video dimensions or timing.');
  const size = desktopAviSize(frames);
  if (size > DESKTOP_AVI_MAX_BYTES) throw Error('The video exceeds the 64 KiB transfer limit.');
  if (!frames.every(frame => jpegMatches(frame, width, height))) throw Error('Invalid JPEG video frame.');
  const bytes = new Uint8Array(size), view = new DataView(bytes.buffer);
  const tag = (offset, name) => { for (let i = 0; i < 4; i++) bytes[offset + i] = name.charCodeAt(i); };
  const u32 = (offset, value) => view.setUint32(offset, value, true);
  const u16 = (offset, value) => view.setUint16(offset, value, true);
  const chunk = (offset, name, length) => { tag(offset, name); u32(offset + 4, length); };
  const largest = Math.max(...frames.map(frame => frame.length));
  const count = frames.length, indexStart = size - 8 - count * 16;

  chunk(0, 'RIFF', size - 8); tag(8, 'AVI ');
  chunk(12, 'LIST', 192); tag(20, 'hdrl');
  chunk(24, 'avih', 56);
  u32(32, Math.round(durationMs * 1000 / count)); // microseconds per frame
  u32(36, Math.ceil(size * 1000 / durationMs));
  u32(44, 0x10); // AVIF_HASINDEX
  u32(48, count); u32(56, 1); u32(60, largest);
  u32(64, width); u32(68, height);

  chunk(88, 'LIST', 116); tag(96, 'strl');
  chunk(100, 'strh', 56); tag(108, 'vids'); tag(112, 'MJPG');
  u32(128, durationMs); u32(132, count * 1000); // dwScale / dwRate
  u32(140, count); u32(144, largest); u32(148, 0xffffffff);
  u16(160, width); u16(162, height);
  chunk(164, 'strf', 40); u32(172, 40);
  u32(176, width); u32(180, height); u16(184, 1); u16(186, 24);
  tag(188, 'MJPG'); u32(192, width * height * 3);

  chunk(212, 'LIST', indexStart - 220); tag(220, 'movi');
  chunk(indexStart, 'idx1', count * 16);
  let position = movieStart;
  frames.forEach((frame, i) => {
    chunk(position, '00dc', frame.length);
    bytes.set(frame, position + 8);
    const entry = indexStart + 8 + i * 16;
    tag(entry, '00dc'); u32(entry + 4, 0x10); // Each JPEG is a key frame.
    u32(entry + 8, position - 220); u32(entry + 12, frame.length);
    position += 8 + padded(frame.length);
  });
  return bytes;
}

export function decodeDesktopAvi(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < movieStart + 8 || bytes.length > DESKTOP_AVI_MAX_BYTES) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u32 = offset => view.getUint32(offset, true);
  const count = u32(48);
  if (!bounded(count, 120)) return null;
  const frames = [];
  let position = movieStart;
  for (let i = 0; i < count; i++) {
    if (position + 8 > bytes.length) return null;
    const length = u32(position + 4), start = position + 8;
    if (start + padded(length) > bytes.length) return null;
    frames.push(bytes.subarray(start, start + length));
    position = start + padded(length);
  }
  if (position + 8 + count * 16 !== bytes.length) return null;
  const video = {width:u32(64), height:u32(68), durationMs:u32(128), frames};
  // Accept the recorder's exact header, sample layout, timing and index.
  try {
    const canonical = encodeDesktopAvi(video);
    return canonical.every((byte, i) => byte === bytes[i]) ? video : null;
  } catch { return null; }
}
