function textRows(content, encoding) {
  const rows = [], encoder = new TextEncoder();
  // The text reader translates CRLF, then reads up to 1023 bytes per row.
  const preview = content.slice(0, 16384).replace(/\r\n/g, '\n');
  let row = '', bytes = 0;
  function finish() {
    // The CRT consumes the entire physical row even when its displayed C string ends early.
    rows.push(row.split('\0', 1)[0].replace(/\r+$/, ''));
    row = ''; bytes = 0;
  }
  for (const ch of preview) {
    if (ch === '\x1a') break;
    const size = encoding === 'windows-1252' || ch.charCodeAt(0) < 128 ? 1 : encoder.encode(ch).length;
    if (bytes + size > 1023) finish();
    if (rows.length >= 256) break;
    if (ch === '\n') finish();
    else {
      row += ch;
      bytes += size;
      if (bytes === 1023) finish();
    }
  }
  if (bytes) finish();
  return rows;
}

// Format the bounded preview from a modeled disk, keeping the spelling sent by BOGUI.
export function boFileView(filename, lookup) {
  if (!filename) return ['Missing data'];
  const context = " opening file '" + filename + "'";
  let file;
  try { file = lookup(); } catch (error) {
    if (error?.code === 'ACCESS_DENIED') return ['Error 13:Permission denied' + context];
  }
  if (!file) return ['Error 2:No such file or directory' + context];
  if (file.kind !== 'file' || file.locked) return ['Error 13:Permission denied' + context];
  let content = file.content;
  if (typeof content === 'string' && file.byteString) {
    const bytes = Uint8Array.from(content.slice(0, 16384), ch => ch.charCodeAt(0));
    content = new TextDecoder('windows-1252').decode(bytes);
  }
  const rows = typeof content === 'string' ? textRows(content, file.byteString ? 'windows-1252' : file.encoding) : ['(No text preview)'];
  return ['Contents of ' + filename + ' (' + file.size + ' bytes):', ...rows, ' - End of file -'];
}
