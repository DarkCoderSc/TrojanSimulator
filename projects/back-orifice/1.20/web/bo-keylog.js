// Fixed activity on the fictional target. Additional input comes only from the
// two Send buttons in the simulator's typing dialog.
const untitled = 'Untitled - Notepad', catalog = 'Tape catalog - Notepad', sample = 'Typing sample - Notepad';
const passages = [
  [untitled, 'Tape catalog[LEFT][RIGHT][RETURN]\r\n'],
  [untitled, 'Side B[LEFT][CLEAR]A[RIGHT][RETURN]\r\n'],
  [catalog, '[CONTROL][HOME]Cabinet four[UP][DOWN][RETURN]\r\n'],
  [catalog, '[NUM/][NUM*][NUM-][ESCAPE]\r\n']
];
export const typingKeys = Object.freeze(['RETURN','TAB','BACK','CLEAR','ESCAPE','LEFT','RIGHT','UP','DOWN','HOME','END','DELETE','SHIFT','CONTROL','NUM/','NUM*','NUM-','NUM+']);
export const typingTextLimit = 512;
const interval = 600, maxBytes = 65536;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', {fatal: true});
const controlChars = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/;
const binaryName = /\.(?:exe|com|dll|sys|bmp|avi|png|jpe?g|gif|ico|wav|mp3|zip|gz|bin)$/i;

export function createBoKeylog(disk, changed) {
  let job = null, timer = null, deadline = 0, remaining = interval, suspended = false;

  function append(caption, strokes) {
    if (!job?.path) return false;
    try {
      const file = disk.stat(job.path);
      if (job.next > 0 && !file) throw Error();
      if (file && (file.kind !== 'file' || file.immutable || file.readOnly || file.locked ||
          file.executable || file.programId || file.shortcutTarget || file.recordingId || file.sourceUrl ||
          file.image || file.bitmap || binaryName.test(file.name) || file.size > maxBytes)) throw Error();
      const old = file ? disk.read(job.path) : new Uint8Array();
      if (controlChars.test(decoder.decode(old))) throw Error();
      let header = '';
      if (job.caption !== caption) header = (old.length && old.at(-1) !== 10 ? '\r\n' : '') + '->["' + caption + '"]\r\n';
      const addition = encoder.encode(header + strokes);
      if (old.length + addition.length > maxBytes) return false;
      const text = new Uint8Array(old.length + addition.length);
      text.set(old); text.set(addition, old.length);
      disk.write(job.path, text);
      job.caption = caption;
      return true;
    } catch {
      // The original acknowledges a session even when the file cannot be opened.
      job.path = '';
      return false;
    }
  }

  function nextPassage() {
    if (!job || job.next >= passages.length) return;
    if (append(...passages[job.next])) job.next++;
    else job.path = '';
  }
  function schedule() {
    if (suspended || timer !== null || !job?.path || job.next >= passages.length) return;
    deadline = Date.now() + remaining;
    timer = setTimeout(() => {
      timer = null; remaining = interval;
      nextPassage(); schedule(); changed();
    }, remaining);
  }

  function reset() {
    clearTimeout(timer);
    timer = null; job = null; remaining = interval;
  }

  function createJob(path, next, caption) {
    job = {path, next, caption, id: Symbol('typing session')};
  }
  function send(id, kind, value) {
    if (job?.id !== id || !job?.path || suspended || typeof value !== 'string' || !value) return false;
    let strokes;
    if (kind === 'text' && value.length <= typingTextLimit && !controlChars.test(value)) {
      strokes = value.replace(/\r\n?|\n/g, '[RETURN]\r\n').replaceAll('\t', '[TAB]');
    } else if (kind === 'key' && typingKeys.includes(value)) {
      strokes = '[' + value + ']' + (value === 'RETURN' ? '\r\n' : '');
    } else return false;
    const wrote = append(sample, strokes);
    changed(); return wrote;
  }

  function begin(filename) {
    if (!filename) return ['Missing data'];
    if (job) return ['Logging in progres'];
    let path = '';
    try { path = disk.destination(filename); } catch { /* Start the session silently without a writable file. */ }
    createJob(path, 0, '');
    nextPassage(); schedule();
    return ['Logging keys '];
  }

  function end() {
    if (!job) return ['Logging not in progress'];
    reset();
    return ['Logging ended'];
  }

  function suspend() {
    suspended = true;
    if (timer !== null) {
      remaining = Math.min(interval, Math.max(0, deadline - Date.now()));
      clearTimeout(timer); timer = null;
    }
  }
  function resume() { suspended = false; schedule(); }
  function snapshot() {
    return job && {path: job.path, next: job.next, ...(job.caption === sample && {sampleCaption: true}),
      remaining: timer === null ? remaining : Math.min(interval, Math.max(0, deadline - Date.now()))};
  }
  function restore(saved) {
    reset();
    if (!saved || typeof saved.path !== 'string' || saved.path.length > 512 ||
        !Number.isInteger(saved.next) || saved.next < 0 || saved.next > passages.length) return;
    let path = '';
    try {
      if (saved.next > 0 && saved.path && disk.stat(saved.path)?.kind === 'file') path = disk.destination(saved.path);
    } catch { /* Keep the active state without reopening an unavailable destination. */ }
    createJob(path, saved.next, saved.sampleCaption === true ? sample : passages[saved.next - 1]?.[0] || '');
    remaining = Number.isFinite(saved.remaining) ? Math.min(interval, Math.max(0, saved.remaining)) : interval;
    schedule();
  }
  return {actions: {'Keylog begin': begin, 'Keylog end': end}, reset, suspend, resume, snapshot, restore,
    typingSession: () => job?.path ? job.id : null, send};
}
