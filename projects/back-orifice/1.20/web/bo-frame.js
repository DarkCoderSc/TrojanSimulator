// The display fields use decimal prefixes. Missing and zero dimensions take
// the server defaults. The historical bitmap field stores depth in 16 bits.
export function captureFormat(fields, defaultWidth, defaultHeight) {
  const number = index => Number.parseInt(fields[index], 10) | 0;
  return {device: number(0), width: number(1) || defaultWidth,
    height: number(2) || defaultHeight, bits: (number(3) || 16) & 0xffff};
}

export function createFrameCommands(writeBitmap, bitmapSize) {
  function capture(filename, format = '') {
    if (!filename) return ['Missing data'];
    const {device, width, height, bits} = captureFormat(format.split(','), 640, 480);
    if (device !== 0) return ['Unable to connect to driver #' + device + ' '];
    const frame = {width, height, bits};
    if (bitmapSize(frame)) {
      try { writeBitmap(filename, frame); }
      catch { /* The original issues its capture receipt even when the save fails. */ }
    }
    return ['Frame captured from dev#' + device + ' to ' + filename + ' (' + [width, height, bits].join('x') + ')'];
  }
  return {
    'MM List capture devices': () => ['Listing video input devices:', '0: Virtual Color Bar Camera 1.0', '1 devices listed.'],
    'MM Capture frame': capture
  };
}
