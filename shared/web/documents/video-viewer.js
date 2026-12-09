import {el} from '../dom.js';
import {fileIcon} from '../windows-xp/file-icons.js';
import {decodeDesktopAvi, DESKTOP_AVI_MAX_BYTES} from '../filesystem/desktop-avi.js';

export function isDesktopVideo(file) {
  return /\.avi$/i.test(file.name) && file.byteString === true;
}

function frameImage(frame) {
  let binary = '';
  for (let i = 0; i < frame.length; i += 8192) binary += String.fromCharCode(...frame.subarray(i, i + 8192));
  return 'data:image/jpeg;base64,' + btoa(binary);
}

const clockText = ms => Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');

export function openDesktopVideo(wm, windowId, file) {
  const w = wm.open({id:windowId, title:file.name + ' - Media Player', className:'xp-dialog document-picture desktop-avi-player',
    processName:'mplayer2.exe', icon:fileIcon(file), resizable:true, maximize:true,
    width:Math.min(560, wm.stage.clientWidth - 24), height:Math.min(420, wm.stage.clientHeight - 24), minWidth:275, minHeight:175});
  const screen = el('div', {class:'document-picture-canvas desktop-avi-screen'});
  const video = typeof file.content === 'string' && file.content.length <= DESKTOP_AVI_MAX_BYTES ?
    decodeDesktopAvi(Uint8Array.from(file.content, c => c.charCodeAt(0))) : null;
  w.content.append(screen);
  if (!video) { screen.textContent = 'This video cannot be played.'; return w; }

  const image = el('img', {alt:file.name, draggable:false});
  const time = el('span', {class:'desktop-avi-time'});
  const status = el('span', {class:'desktop-avi-status', role:'status'});
  const toggle = el('button', {class:'xp-button', type:'button', onclick:togglePlayback});
  const {frames, durationMs} = video;
  const interval = durationMs / frames.length;
  let playing = false, position = 0, startedAt = 0, currentFrame = -1, timer;
  screen.append(image);
  w.content.append(el('div', {class:'desktop-avi-controls'}, toggle, status, time));

  function elapsed() {
    return Math.min(durationMs, playing ? performance.now() - startedAt : position);
  }
  function paint() {
    clearTimeout(timer);
    const now = elapsed(), index = Math.min(frames.length - 1, Math.floor(now / interval));
    if (index !== currentFrame) { currentFrame = index; image.src = frameImage(frames[index]); }
    if (playing && now >= durationMs) { playing = false; position = durationMs; wm.changed(); }
    toggle.textContent = playing ? 'Pause' : 'Play';
    toggle.setAttribute('aria-label', toggle.textContent);
    time.textContent = clockText(now) + ' / ' + clockText(durationMs);
    status.textContent = playing ? 'Playing' : now >= durationMs ? 'Ended' : now > 0 ? 'Paused' : 'Ready';
    if (playing) timer = setTimeout(paint, Math.max(1, Math.min(250, (index + 1) * interval - now)));
  }
  function togglePlayback() {
    position = elapsed();
    if (!playing) { if (position >= durationMs) position = 0; startedAt = performance.now() - position; }
    playing = !playing;
    paint(); wm.changed();
  }
  image.onerror = () => {
    clearTimeout(timer); playing = false; toggle.disabled = true;
    status.textContent = 'This video cannot be played.';
  };
  w.sessionCapture = () => ({position:elapsed(), playing});
  w.sessionRestore = saved => {
    if (toggle.disabled) return;
    position = Number.isFinite(saved?.position) ? Math.min(durationMs, Math.max(0, saved.position)) : 0;
    playing = saved?.playing === true && position < durationMs;
    startedAt = performance.now() - position;
    paint();
  };
  (w.disposers ??= []).push(() => { clearTimeout(timer); image.onerror = null; image.removeAttribute('src'); });
  paint();
  return w;
}
