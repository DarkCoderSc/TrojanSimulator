import {captureFormat} from './bo-frame.js';

// Device zero records the simulated desktop. BOCLIENT's AVI field starts with
// the required duration; its optional device format differs from capframe.
export function aviSettings(input) {
  const [duration, ...fields] = input.split(',');
  const seconds = Number.parseInt(duration, 10) | 0;
  return seconds ? {seconds, ...captureFormat(fields, 320, 240)} : null;
}

function canvasOf(doc, width, height) {
  const canvas = doc.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d', {alpha: false});
  if (!ctx) throw Error('The simulated video device is unavailable.');
  return {canvas, ctx};
}

function delay(ms, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const abort = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
    signal.addEventListener('abort', abort, {once: true});
  });
}

function resizeFrame(source, width, height) {
  const {canvas, ctx} = canvasOf(source.ownerDocument, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  return canvas;
}

function sampleColors(canvas, bits) {
  if (bits >= 24) return;
  const ctx = canvas.getContext('2d');
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const levels = bits === 16 ? [31, 31, 31] : [7, 7, 3];
  for (let i = 0; i < image.data.length; i += 4) {
    for (let c = 0; c < 3; c++) image.data[i + c] = Math.round(image.data[i + c] * levels[c] / 255) * 255 / levels[c];
  }
  ctx.putImageData(image, 0, 0);
}

async function jpeg(canvas, quality) {
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
  if (blob?.type !== 'image/jpeg') throw Error('Unable to encode the simulated video.');
  return new Uint8Array(await blob.arrayBuffer());
}

export async function recordDesktopAvi(settings, {source, signal, codec}) {
  const {seconds, width, height, bits} = settings;
  const scale = Math.min(1, 320 / width, 240 / height);
  const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
  const durationMs = seconds * 1000, count = Math.max(2, seconds);
  const samples = new Array(count);
  let pending = null, failure = null;
  const started = performance.now();
  // Only one snapshot is rendered at a time. A slow renderer holds the most
  // recent completed frame across missed time slots, as a capture driver would.
  for (let i = 0; i < count; i++) {
    if (i) await delay(Math.max(0, started + i * durationMs / count - performance.now()), signal);
    signal.throwIfAborted();
    if (failure) throw failure;
    if (performance.now() - started >= durationMs) break;
    if (pending) continue;
    pending = Promise.resolve().then(source).then(canvas => {
      signal.throwIfAborted();
      samples[i] = resizeFrame(canvas, w, h);
      sampleColors(samples[i], bits);
    }).catch(error => { failure = error; }).finally(() => { pending = null; });
  }
  await delay(Math.max(0, started + durationMs - performance.now()), signal);
  if (pending) await pending;
  signal.throwIfAborted();
  if (failure) throw failure;
  let previous = samples.find(Boolean);
  if (!previous) throw Error('Unable to capture video.');
  for (let i = 0; i < samples.length; i++) samples[i] = previous = samples[i] || previous;
  // Retain a common size for the whole clip. Keep the requested preview size
  // when possible, then reduce JPEG quality or scale to fit the virtual file.
  for (const [factor, quality] of [[1, .7], [1, .3], [.5, .45], [.25, .3]]) {
    const outputWidth = Math.max(1, Math.round(w * factor)), outputHeight = Math.max(1, Math.round(h * factor));
    const frames = [], encoded = new Map();
    for (const canvas of samples) {
      signal.throwIfAborted();
      if (!encoded.has(canvas)) {
        const image = factor === 1 ? canvas : resizeFrame(canvas, outputWidth, outputHeight);
        encoded.set(canvas, await jpeg(image, quality));
      }
      frames.push(encoded.get(canvas));
      if (codec.desktopAviSize(frames) > codec.DESKTOP_AVI_MAX_BYTES) break;
    }
    signal.throwIfAborted();
    if (frames.length === count && codec.desktopAviSize(frames) <= codec.DESKTOP_AVI_MAX_BYTES) {
      return codec.encodeDesktopAvi({width: outputWidth, height: outputHeight, durationMs, frames});
    }
  }
  throw Error('The simulated video exceeds 65536 bytes.');
}
