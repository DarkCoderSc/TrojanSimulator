// The virtual disk enforces the binary transfer limit. Stop inflating as
// soon as the output cannot fit and never hand a partial buffer to the disk.
const limit = 65536;
const oversized = 'The virtual file exceeds 65536 bytes.';

export async function transformFile(bytes, decompress, signal) {
  const codec = decompress ? globalThis.DecompressionStream : globalThis.CompressionStream;
  if (!codec) throw Error('File compression is unavailable in this browser.');
  let offset = 0;
  const source = new ReadableStream({
    pull(controller) {
      if (offset >= bytes.length) { controller.close(); return; }
      const chunk = bytes.subarray(offset, offset + 512);
      offset += chunk.length;
      controller.enqueue(chunk);
    }
  });
  const reader = source.pipeThrough(new codec('deflate'), {signal}).getReader();
  const output = new Uint8Array(limit);
  let length = 0, finished = false;
  try {
    while (true) {
      signal.throwIfAborted();
      let next;
      try { next = await reader.read(); }
      catch { throw Error(decompress ? 'Invalid compressed data.' : 'Unable to compress file.'); }
      if (next.done) { finished = true; break; }
      if (next.value.length > limit - length) throw Error(oversized);
      output.set(next.value, length);
      length += next.value.length;
    }
  } finally {
    if (!finished) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  return output.slice(0, length);
}

function openingError(role, path, missing) {
  const reason = missing ? '2:No such file or directory' : '13:Permission denied';
  return "Error " + reason + " opening " + role + " file '" + path + "'";
}

function missingOutputParent(disk, output) {
  const split = Math.max(output.lastIndexOf('\\'), output.lastIndexOf('/'));
  if (split < 0) return false;
  try { return disk.stat(output.slice(0, split + 1))?.kind !== 'directory'; } catch { return true; }
}

function existingOutput(disk, path) {
  const entry = disk.stat(path);
  if (!entry) return null;
  if (entry.kind !== 'file' || entry.size > limit || entry.immutable || entry.readOnly || entry.locked ||
      entry.executable || entry.programId || entry.image || entry.recordingId || entry.shortcutTarget || entry.sourceUrl) {
    throw Error('Output file is unavailable.');
  }
  return disk.read(path);
}

export function createFileCompression(transform = transformFile) {
  let active;
  function cancel(owner) {
    if (!active || (owner && active.owner !== owner)) return;
    active.abort.abort();
    active = null;
  }
  function run({decompress, disk, owner, input, output, changed, reply}) {
    if (!input || !output) return ['Missing data'];
    let source, bytes, path, before;
    try { source = disk.stat(input); } catch { /* Missing drive or invalid path. */ }
    if (!source) return [openingError('input', input, true)];
    if (source.size > limit) return [oversized];
    try { bytes = disk.read(source.path); } catch { return [openingError('input', input, false)]; }
    try {
      path = disk.destination(output);
      if (path.toLowerCase() === source.path.toLowerCase()) return [openingError('output', output, false)];
      before = existingOutput(disk, path);
    } catch {
      // The server also names the input when opening the destination fails.
      return [openingError('input', input, missingOutputParent(disk, output))];
    }
    if (active) return ['Another file compression operation is in progress.'];
    const job = {owner, abort: new AbortController()};
    active = job;
    async function complete() {
      let result;
      try {
        const data = await transform(bytes, decompress, job.abort.signal);
        if (job.abort.signal.aborted) return;
        try {
          const current = existingOutput(disk, path);
          if ((before === null) !== (current === null) || (before && (
            before.length !== current.length || before.some((byte, i) => byte !== current[i])
          ))) throw Error('The output changed.');
          disk.write(path, data);
        } catch { throw Error(openingError('output', output, missingOutputParent(disk, output))); }
        changed();
        result = "'" + input + (decompress ? "' decompressed to '" : "' compressed to '") + output + "'";
      } catch (error) {
        result = error.message || 'The virtual file operation failed.';
      } finally {
        if (active === job) active = null;
      }
      if (!job.abort.signal.aborted) reply?.([result]);
    }
    void complete();
    return null;
  }
  return {run, cancel};
}
