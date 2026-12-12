import {
  selectedPlaylist, loadPlaylist, spotifyTrack, playlistLink, setupPlaylistSettings, watchPlaylistSelection,
} from './playlist.js';
import {
  authorize, finishAuthorization, forgetSession, restoreSession, isAuthorizationError,
  loadPlayer, playQueue, changeMode,
} from './spotify.js';
import {createDisplay} from './display.js';
import {deckLayout, dragPanel, fitUtility} from './layout.js';
import {writePreference} from '/shared/preferences.js';

const byId = id => document.getElementById(id);
const skin = byId('skin'), widget = document.querySelector('.widget'), main = document.querySelector('main');
const connect = byId('connect'), play = byId('play'), stop = byId('stop'), pause = byId('pause');
const seek = byId('seek'), volume = byId('volume'), balance = byId('balance');
const list = byId('tracks'), selector = byId('playlists');
const login = byId('login'), cancel = byId('cancel-login'), welcome = byId('login-status').textContent;
const embedded = window !== window.parent;
const pressed = id => byId(id).getAttribute('aria-pressed') === 'true';
const setPressed = (id, value) => byId(id).setAttribute('aria-pressed', String(value));
let playlist = {...selectedPlaylist(), tracks: [], partial: true}, index = 0, session;
let playing = false, started = false, seeking = false, remaining = false;
let position = 0, stamp = 0, tick, clearNotice;
let visible = true;
let available;
const playlistPanel = byId('playlist');
let display;

function post(type, data) {
  if (embedded) window.parent.postMessage({type: 'winamp:' + type, ...data}, location.origin);
}

const layout = deckLayout();
const player = byId('player'), playlistShade = playlistPanel.querySelector('.panel-shade');
const miniVolume = byId('mini-volume');
const credits = byId('credits'), aboutRect = {};
const stack = [playlistPanel, player];
let panelScale;

function raise(panel) {
  const index = stack.indexOf(panel);
  if (index >= 0) stack.splice(index, 1);
  stack.push(panel);
  stack.forEach((node, i) => { node.style.zIndex = i; });
}

function frontPanel() {
  return stack.findLast(node => !node.hidden);
}

function paintPanels() {
  if (embedded && !available) return;
  const rects = [];
  function place(panel, rect) {
    panel.style.left = rect.x + 'px';
    panel.style.top = rect.y + 'px';
    rects.push(rect);
  }
  place(player, layout.player);
  if (!playlistPanel.hidden) place(playlistPanel, layout.list);
  if (!credits.hidden) {
    const area = available || {width:innerWidth, height:innerHeight};
    const zoom = fitUtility(aboutRect, area, panelScale, credits.offsetHeight, rects);
    credits.style.transform = 'scale(' + zoom + ')';
    place(credits, aboutRect);
  }
  const dialog = document.querySelector('#privacy-dialog[open]');
  if (dialog) {
    // Keep popups reachable even when both panels are shaded or far apart.
    const {width, height} = dialog.getBoundingClientRect();
    const target = layout.player;
    const center = (start, size, extent, limit) => Math.round(Math.max(0, Math.min(start + (size - extent) / 2, limit - extent)));
    const x = center(target.x, target.width, width, innerWidth);
    const y = center(target.y, target.height, height, innerHeight);
    dialog.style.left = x + 'px';
    dialog.style.top = y + 'px';
    rects.push({x,y,width,height});
  }
  post('layout', {rects, shaded:pressed('shade')});
}

function fit() {
  if (embedded && !available) return;
  const playerHeight = pressed('shade') ? 14 : 116;
  const listHeight = playlistPanel.hidden ? 0 : playlistPanel.classList.contains('compact') ? 14 : 150;
  const scale = layout.fit(available || {width:innerWidth, height:innerHeight}, playerHeight, listHeight);
  panelScale = scale;
  skin.style.imageRendering = Number.isInteger(scale * window.devicePixelRatio) ? 'pixelated' : 'auto';
  player.style.transform = 'scale(' + scale + ')';
  playlistPanel.style.transform = player.style.transform;
  paintPanels();
}

function shade(value) {
  setPressed('shade', value);
  skin.classList.toggle('shaded', value);
  display.setShaded(value);
  closeMenu();
  fit();
}

function compactPlaylist() {
  const compact = playlistPanel.classList.toggle('compact');
  playlistShade.setAttribute('aria-pressed', String(compact));
  fit();
  if (!compact) scrollToTrack();
}

function togglePlaylist(open = playlistPanel.hidden) {
  playlistPanel.hidden = !open;
  setPressed('toggle-pl', open);
  fit();
  if (open) scrollToTrack();
}

// Each caption uses the same TITLEBAR artwork, hit areas and actions.
function caption(panel, toggleShade, close) {
  const bar = panel.querySelector('header') || document.createElement('header');
  bar.prepend(byId('caption-controls').content.cloneNode(true));
  if (panel === player) {
    for (const button of bar.querySelectorAll('.menu, .window-buttons button')) button.id = button.className;
  } else {
    panel.prepend(bar);
    const closeButton = bar.querySelector('.close');
    closeButton.title = 'Close ' + panel.getAttribute('aria-label');
    closeButton.setAttribute('aria-label', closeButton.title);
  }
  bar.querySelector('.menu').onclick = toggleMenu;
  bar.querySelector('.minimize').onclick = () => embedded ? post('minimize') : toggleShade();
  bar.querySelector('.shade').onclick = bar.querySelector('.caption').ondblclick = toggleShade;
  bar.querySelector('.close').onclick = close;
}

function setupAbout() {
  const body = credits.querySelector('.utility-body');
  function collapse(value) {
    body.hidden = value;
    credits.querySelector('.shade').setAttribute('aria-pressed', String(value));
    paintPanels();
  }
  caption(credits, () => collapse(!body.hidden), () => {
    const focused = credits.contains(document.activeElement);
    credits.hidden = true;
    paintPanels();
    if (focused) frontPanel().focus({preventScroll:true});
  });
  byId('about').onclick = byId('bolt').onclick = () => {
    credits.hidden = false;
    collapse(false);
    credits.focus({preventScroll:true});
  };
  dragPanel(credits, aboutRect, (x, y) => {
    Object.assign(aboutRect, {x,y});
    paintPanels();
  });
}

function setupPanels() {
  caption(player, () => shade(!pressed('shade')), () => byId('exit').click());
  const sizes = new ResizeObserver(paintPanels);
  sizes.observe(byId('privacy-dialog'));
  setupAbout();
  sizes.observe(credits);
  for (const panel of skin.children) {
    panel.tabIndex = -1;
    panel.addEventListener('pointerdown', () => raise(panel), true);
    panel.addEventListener('focusin', () => raise(panel));
  }
  for (const panel of [player, playlistPanel]) {
    const isList = panel === playlistPanel;
    dragPanel(panel, isList ? layout.list : layout.player, (x, y) => {
      layout.move(isList, x, y);
      paintPanels();
    });
  }
  playlistPanel.querySelector('h2').ondblclick = event => {
    if (!event.target.closest('button')) compactPlaylist();
  };
  playlistShade.onclick = compactPlaylist;
}

function setupSkins() {
  const key = 'trojan-simulator-winamp-skin-v1';
  const choices = [...byId('skin-menu').children];
  function select(value) {
    const choice = choices.find(button => button.dataset.skin === value) || choices[0];
    const id = choice.dataset.skin;
    document.documentElement.dataset.skin = id;
    for (const button of choices) button.setAttribute('aria-checked', String(button === choice));
    byId('skin-name').textContent = choice.textContent;
    byId('classified-credits').hidden = id !== 'classified';
    display.setSkin(id);
  }
  let saved;
  try { saved = localStorage.getItem(key); } catch { /* Use the default when storage is disabled. */ }
  select(saved);
  for (const button of choices) {
    button.onclick = () => {
      select(button.dataset.skin);
      try { writePreference(key, button.dataset.skin); } catch { /* Keep this selection for the open player. */ }
    };
  }
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) select(event.newValue);
  });
}

let menuTrigger, popup;
function closeMenu(returnFocus = true) {
  if (!popup) return;
  const trigger = menuTrigger, restore = popup.contains(document.activeElement);
  trigger.setAttribute('aria-expanded', 'false');
  popup.hidden = true;
  popup = menuTrigger = null;
  if (returnFocus && restore) trigger.focus({preventScroll:true});
}

function openMenu(trigger) {
  closeMenu();
  if (pressed('shade')) shade(false);
  menuTrigger = trigger;
  popup = byId(trigger.getAttribute('aria-controls'));
  if (popup.id === 'options') byId('disconnect').textContent = session || hasSavedLogin() ? 'Disconnect' : 'Log in…';
  trigger.setAttribute('aria-expanded', 'true');
  popup.hidden = false;
  (popup.querySelector('[aria-checked=true]') || popup.firstElementChild).focus({preventScroll:true});
}

function toggleMenu(event) {
  if (menuTrigger === event.currentTarget) closeMenu();
  else openMenu(event.currentTarget);
}

function setupMenus() {
  byId('skins').onclick = toggleMenu;
  document.addEventListener('contextmenu', event => {
    if (document.querySelector('dialog[open]')) return;
    event.preventDefault();
    openMenu(byId('menu'));
  });
  document.addEventListener('pointerdown', event => {
    if (popup && !menuTrigger.contains(event.target) && !popup.contains(event.target)) closeMenu(false);
  }, true);
  document.addEventListener('click', event => {
    if (popup?.contains(event.target)) closeMenu();
  });
  window.addEventListener('blur', () => closeMenu(false));
  window.addEventListener('keydown', event => {
    if (!popup) return;
    if (event.key === 'Tab') return closeMenu();
    const items = [...popup.children];
    const index = items.indexOf(document.activeElement);
    const next = {ArrowDown:index + 1, ArrowUp:index - 1, Home:0, End:items.length - 1}[event.key];
    if (typeof next !== 'number') return;
    event.preventDefault();
    items[(next + items.length) % items.length].focus({preventScroll:true});
  });
}

// On a desktop the owning shell hosts Settings above the player iframe.
// A directly opened player uses that same controller in its own document.
let settings;
async function openSettings(event) {
  const trigger = event.currentTarget === byId('settings') ? byId('menu') : event.currentTarget;
  closeMenu();
  if (embedded) return post('settings');
  if (!settings) {
    const {createSettingsButton} = await import('/shared/host-settings.js');
    settings ??= createSettingsButton(document.body);
  }
  settings.openPlayer(trigger);
}

function message(text, error = false) {
  const notice = byId(login.hidden ? 'status' : 'login-status');
  notice.textContent = text;
  notice.classList.toggle('error', error);
  clearTimeout(clearNotice);
  if (notice.id === 'status' && error) clearNotice = setTimeout(() => {
    notice.classList.remove('error');
  }, 4000);
}

function clock(ms) {
  const seconds = Math.floor(ms / 1000);
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

function showPosition(value) {
  seek.value = value;
  const current = seek.valueAsNumber, end = Number(seek.max);
  const time = clock(remaining ? end - current : current);
  seek.setAttribute('aria-valuetext', clock(current) + ' of ' + clock(end));
  byId('elapsed').setAttribute('aria-label', time + (remaining ? ' remaining' : ' elapsed'));
  byId('mini-time').textContent = (remaining ? '-' : '') + time.padStart(5, '0');
  display.clock(time, remaining);
}

function currentPosition() {
  return Math.min(Number(seek.max), position + (playing ? performance.now() - stamp : 0));
}

function playback(active, at, running) {
  started = active;
  position = at;
  stamp = performance.now();
  playing = running;
  clearInterval(tick);
  if (!seeking) showPosition(at);
  if (playing) tick = setInterval(() => {
    if (!seeking) showPosition(currentPosition());
  }, 250);
  skin.classList.toggle('playing', playing);
  skin.classList.toggle('paused', active && !playing);
  byId('mini-pause').disabled = byId('mini-stop').disabled = !started;
  byId('list-pause').disabled = byId('list-stop').disabled = !started;
  stop.disabled = pause.disabled = seek.disabled = !started;
  display.state(started, playing);
}

function scrollToTrack() {
  if (!playlistPanel.hidden && !playlistPanel.classList.contains('compact')) list.children[index]?.scrollIntoView({block: 'nearest'});
}

function trackName(track) {
  const number = track.position == null ? '' : (track.position + 1) + '. ';
  return number + (track.artist ? track.artist + ' - ' : '') + track.title;
}

function selectTrack(next, at = 0) {
  index = next;
  const track = playlist.tracks[index];
  const title = byId('title');
  const label = track ? trackName(track) + ' (' + clock(track.duration) + ')' : playlist.name;
  title.title = label;
  title.setAttribute('aria-label', label);
  title.href = track ? 'https://open.spotify.com/track/' + track.id : playlistLink(playlist.id);
  byId('compact-track').setAttribute('aria-label', label);
  byId('compact-track').title = label;
  display.track(label);
  list.querySelector('[aria-current]')?.removeAttribute('aria-current');
  list.children[index]?.firstElementChild.setAttribute('aria-current', 'true');
  scrollToTrack();
  seek.max = track?.duration || 0;
  byId('duration').textContent = clock(Number(seek.max));
  seeking = false;
  playback(false, at, false);
}

function selectPlaylist(next, trackIndex = 0, at = 0) {
  playlist = next;
  selector.textContent = playlist.name;
  selector.title = 'Change playlist · ' + playlist.name;
  const total = playlist.tracks.reduce((ms, track) => ms + track.duration, 0);
  const count = playlist.tracks.length;
  byId('summary').textContent = playlist.partial
    ? (count ? (playlist.tracks[0].position == null ? 'Current track' : count + ' shown') : 'Spotify playlist')
    : count + (count === 1 ? ' track' : ' tracks') + ' · ' + clock(total);
  list.dataset.hint = !playlist.partial ? 'No playable tracks in this playlist.'
    : session?.accessToken ? 'Press Play to see the current track.' : 'Log in to play this playlist.';
  list.replaceChildren(...playlist.tracks.map((track, i) => {
    const row = document.createElement('li'), button = document.createElement('button');
    const time = document.createElement('time'), name = document.createElement('span');
    time.textContent = clock(track.duration);
    name.className = 'track-name';
    name.textContent = trackName(track);
    button.append(name, time);
    button.addEventListener('click', () => start(i));
    row.append(button);
    return row;
  }));
  selectTrack(trackIndex, at);
}

const checkpointKey = 'winamp.playback.v1';
function savePosition() {
  if (!session?.deviceId) return;
  const track = playlist.tracks[index];
  const data = {playlist: playlist.id, id: track?.id, at: currentPosition(), volume: volume.valueAsNumber};
  // Keep the last SDK track for playlists that only expose metadata on reload.
  if (track && track.position == null) data.current = track;
  try { sessionStorage.setItem(checkpointKey, JSON.stringify(data)); } catch {}
}

function restorePosition(next) {
  let data;
  try { data = JSON.parse(sessionStorage.getItem(checkpointKey)); } catch {}
  if (Number.isFinite(data?.volume)) volume.value = data.volume;
  if (data?.playlist !== next.id || !data.id) return selectPlaylist(next);
  let i = next.tracks.findIndex(item => item.id === data.id);
  if (i < 0 && next.partial && data.current?.id === data.id) {
    const current = spotifyTrack({id: data.id, name: data.current.title, duration_ms: data.current.duration,
      artists: [{name: data.current.artist}], album: {name: data.current.album, id: data.current.albumId}});
    if (current) i = next.tracks.push(current) - 1;
  }
  if (i < 0) return selectPlaylist(next);
  const at = Number.isFinite(data.at) && data.at >= 0 && data.at < next.tracks[i].duration - 500 ? data.at : 0;
  selectPlaylist(next, i, at);
}

async function preparePlaylist(owner, restore) {
  const selection = playlist;
  const request = owner.lookup = new AbortController();
  const signal = AbortSignal.any([owner.controller.signal, request.signal, AbortSignal.timeout(10000)]);
  let next;
  try {
    next = await loadPlaylist(selection, owner.accessToken, signal);
  } catch (error) {
    if (session !== owner || request.signal.aborted) return;
    if (isAuthorizationError(error)) throw error;
    // A temporary metadata failure must not block context playback.
    next = {...selection, tracks: [], partial: true};
  }
  if (session !== owner || playlist !== selection || request.signal.aborted) return;
  owner.prepared = true;
  if (restore) restorePosition(next);
  else selectPlaylist(next);
}

function changePlaylist(selection) {
  if (selection.id === playlist.id) return;
  const resume = playing || session?.resumeAfterChange;
  try { sessionStorage.removeItem(checkpointKey); } catch {}
  selectPlaylist({...selection, tracks: [], partial: true});
  if (!session) return;
  session.lookup?.abort();
  session.prepared = false;
  if (!session.deviceId) return;
  session.resumeAfterChange = resume;
  session.stopped = true;
  command(async owner => {
    if (selection.id !== playlist.id) return;
    if (resume) await owner.player.pause();
    if (session !== owner || selection.id !== playlist.id) return;
    await preparePlaylist(owner, false);
    if (owner === session && playlist.id === selection.id && owner.resumeAfterChange) start(0);
  });
}

function hasSavedLogin() {
  return Boolean(restoreSession(new AbortController().signal));
}

function endSession() {
  const owner = session;
  session = null;
  owner?.controller.abort();
  clearTimeout(owner?.readyTimer);
  owner?.player?.disconnect();
  playback(false, 0, false);
  setPressed('repeat', false);
}

function showLogin(text = welcome, error = false) {
  shade(false);
  main.inert = true;
  login.hidden = false;
  connect.disabled = false;
  connect.textContent = hasSavedLogin() ? 'Reconnect' : 'Log in with Spotify';
  cancel.textContent = 'View player';
  message(text, error);
}

function disconnect(text, error = false) {
  forgetSession();
  try { sessionStorage.removeItem(checkpointKey); } catch {}
  endSession();
  selectPlaylist({...selectedPlaylist(), tracks: [], partial: true});
  showLogin(text, error);
}

function connectionFailed(error) {
  if (isAuthorizationError(error)) return disconnect(error.message, true);
  endSession();
  showLogin(error.message || 'Unable to connect. Try again.', true);
}

function syncState(state) {
  if (session.stopped) return;
  if (state?.context?.uri && state.context.uri !== 'spotify:playlist:' + playlist.id) return;
  const track = state?.track_window?.current_track;
  if (!track) {
    if (started) playback(false, 0, false);
    return;
  }
  const matches = item => item.id === track.id || item.id === track.linked_from?.id;
  let next = playlist.tracks[index] && matches(playlist.tracks[index]) ? index : playlist.tracks.findIndex(matches);
  if (next < 0 && playlist.partial) {
    const current = spotifyTrack({...track, duration_ms: state.duration || track.duration_ms});
    if (current) {
      const tracks = playlist.tracks.filter(item => item.position != null);
      next = tracks.push(current) - 1;
      selectPlaylist({...playlist, tracks}, next);
    }
  }
  if (next < 0) {
    playback(false, 0, false);
    message('Choose a track to return to this playlist.', true);
    return;
  }
  if (next !== index) selectTrack(next);
  if (Number.isInteger(state.repeat_mode)) setPressed('repeat', state.repeat_mode !== 0);
  seek.max = state.duration || playlist.tracks[index].duration;
  byId('duration').textContent = clock(Number(seek.max));
  playback(true, state.position, !state.paused);
  syncShuffle(state.shuffle);
  message(state.paused ? 'Paused' : 'Playing');
}

function command(operation) {
  const owner = session;
  if (!owner?.deviceId) return;
  owner.queue = owner.queue.then(async () => {
    if (owner !== session) return;
    await operation(owner);
  }).catch(error => {
    if (owner !== session) return;
    if (isAuthorizationError(error)) connectionFailed(error);
    else message(error.message || 'Could not complete this action.', true);
  });
}

function start(next, at = 0) {
  selectTrack(next, at);
  if (!session?.deviceId) return showLogin();
  session.resumeAfterChange = false;
  const {id, tracks} = playlist, track = tracks[next];
  if (!track && !playlist.partial) return message('No playable tracks in this playlist.', true);
  session.stopped = false;
  const offset = track && track.position == null ? {uri: 'spotify:track:' + track.id} : {position: track?.position ?? 0};
  message('Starting playback…');
  command(owner => {
    if (id !== playlist.id) return;
    owner.shuffleOnStart = true;
    owner.pendingShuffle = null;
    return playQueue(owner.deviceId, id, owner.accessToken, owner.controller.signal, offset, at);
  });
}

async function connectPlayer(restoreOnly = false) {
  if (session) endSession();
  const controller = new AbortController();
  const saved = restoreSession(controller.signal);
  if (restoreOnly && !saved) return showLogin();
  const owner = {controller, queue: Promise.resolve()};
  session = owner;
  cancel.textContent = 'Cancel';
  connect.disabled = true;
  connect.textContent = saved ? 'Reconnecting…' : 'Waiting for login…';
  message(saved ? 'Restoring your session…' : 'Finish signing in in the Spotify window.');
  try {
    const accessToken = saved || await authorize(controller.signal, () => {
      if (session !== owner) return;
      connect.disabled = false;
      connect.textContent = 'Reopen login';
      message('Finish signing in or reopen the login window if you closed it.');
    });
    if (session !== owner) return;
    connect.disabled = true;
    connect.textContent = 'Connecting…';
    message('Connecting to Spotify…');
    owner.accessToken = accessToken;
    await accessToken();
    if (session !== owner) return;
    const [Player] = await Promise.all([loadPlayer(), preparePlaylist(owner, restoreOnly)]);
    if (session !== owner) return;
    drawVolume();
    const player = owner.player = new Player({
      name: 'Winamp', volume: volume.valueAsNumber / 100,
      getOAuthToken: callback => accessToken().then(token => {
        if (owner === session) callback(token);
      }).catch(error => {
        if (owner === session) connectionFailed(error);
      }),
    });
    const listen = (event, handler) => player.addListener(event, data => {
      if (session === owner) handler(data);
    });
    listen('ready', async ({device_id}) => {
      clearTimeout(owner.readyTimer);
      // Settings may have changed the selection while the SDK was starting.
      try {
        while (session === owner && !owner.prepared) await preparePlaylist(owner, false);
      }
      catch (error) { if (owner === session) connectionFailed(error); return; }
      if (session !== owner) return;
      if (owner.deviceId === device_id) return;
      owner.deviceId = device_id;
      login.hidden = true;
      main.inert = false;
      if (restoreOnly) display.flash('Press play to resume');
      else start(index, position);
    });
    listen('player_state_changed', syncState);
    listen('not_ready', () => connectionFailed(new Error('Connection lost. Please reconnect.')));
    listen('initialization_error', () => connectionFailed(new Error('Playback requires protected media support.')));
    listen('authentication_error', () => disconnect('Please log in again to continue.', true));
    listen('account_error', () => disconnect('Spotify Premium is required to stream music.', true));
    listen('playback_error', () => message('Could not play this track. Try another track.', true));
    listen('autoplay_failed', () => {
      playback(started, currentPosition(), false);
      message('Press Play to allow audio.', true);
    });
    owner.readyTimer = setTimeout(() => {
      if (session === owner) connectionFailed(new Error('Connection timed out. Please try again.'));
    }, 20000);
    if (!await player.connect() && session === owner) connectionFailed(new Error('Unable to connect. Try again.'));
  } catch (error) {
    if (session === owner) connectionFailed(error);
  }
}

function drawVolume() {
  const value = volume.valueAsNumber;
  miniVolume.value = value;
  miniVolume.title = volume.title = 'Volume: ' + value + '%';
  volume.style.setProperty('--row', Math.round(value * 27 / 100));
}

function activatePlayer() {
  const owner = session;
  owner?.player?.activateElement().catch(() => {
    if (owner === session) message('Press Play to allow audio.', true);
  });
}

function sendShuffle() {
  const request = session.pendingShuffle = {on: pressed('shuffle'), sent: false};
  command(async owner => {
    if (owner.stopped || owner.pendingShuffle !== request) return;
    request.sent = true;
    try {
      await changeMode(owner.deviceId, 'shuffle', request.on, owner.accessToken, owner.controller.signal);
      if (session === owner && owner.pendingShuffle === request) owner.deviceShuffle = request.on;
    } catch (error) {
      if (session === owner && owner.pendingShuffle === request && !owner.stopped) {
        owner.pendingShuffle = null;
        setPressed('shuffle', owner.deviceShuffle ?? false);
      }
      throw error;
    }
  });
}

function syncShuffle(active) {
  // Wait for this device to start the playlist before sending a mode change.
  // The SDK may still report the old mode while Spotify applies the request.
  if (session.shuffleOnStart === undefined) return;
  if (session.shuffleOnStart) {
    session.shuffleOnStart = false;
    session.deviceShuffle = active;
    if (active !== pressed('shuffle')) sendShuffle();
  } else if (typeof active === 'boolean') {
    const pending = session.pendingShuffle;
    if (pending && (!pending.sent || pending.on !== active)) return;
    session.pendingShuffle = null;
    session.deviceShuffle = active;
    setPressed('shuffle', active);
  }
}

function toggleShuffle() {
  const on = !pressed('shuffle');
  setPressed('shuffle', on);
  display.flash(on ? 'Shuffle on' : 'Shuffle off');
  if (started && session?.deviceId) sendShuffle();
}

function toggleRepeat() {
  if (!session?.deviceId) return showLogin();
  if (!started) return display.flash('Press play first');
  command(async owner => {
    const on = !pressed('repeat');
    await changeMode(owner.deviceId, 'repeat', on, owner.accessToken, owner.controller.signal);
    if (session === owner) {
      setPressed('repeat', on);
      display.flash(on ? 'Repeat on' : 'Repeat off');
    }
  });
}

function leave() {
  savePosition();
  endSession();
  display.hide(true);
}

function initialize() {
  // The transport strip on PLEDIT forwards to the same player commands.
  const miniTransport = playlistPanel.querySelector('.mini-transport');
  for (const id of ['previous', 'play', 'pause', 'stop', 'next', 'open']) {
    const control = byId(id), button = document.createElement('button');
    button.id = 'list-' + id;
    button.title = control.title;
    button.setAttribute('aria-label', control.getAttribute('aria-label'));
    button.onclick = () => control.click();
    miniTransport.append(button);
  }
  display = createDisplay({
    aboutFrame: byId('about-frame'),
    playlistFooter: byId('playlist-footer'),
    digits: byId('digits'),
    miniSpectrum: byId('mini-spectrum'), compactTrack: byId('compact-track'),
    bitrate: byId('bitrate'), sampleRate: byId('sample-rate'),
    spectrum: byId('spectrum'), ticker: byId('ticker'), balance,
  });
  setupPanels();
  setupSkins();
  document.body.classList.toggle('embedded', embedded);
  setupMenus();
  watchPlaylistSelection(changePlaylist);
  byId('settings').onclick = selector.onclick = openSettings;
  selectPlaylist(playlist);
  drawVolume();
  connect.onclick = () => connectPlayer();
  cancel.onclick = () => {
    if (session) {
      endSession();
      showLogin();
    } else {
      login.hidden = true;
      main.inert = false;
    }
  };
  byId('disconnect').onclick = () => disconnect();
  play.onclick = () => {
    activatePlayer();
    if (!started) return start(index, position);
    command(({player}) => playing ? player.seek(0) : player.resume());
  };
  pause.onclick = () => {
    activatePlayer();
    command(({player}) => playing ? player.pause() : player.resume());
  };
  stop.onclick = () => command(async owner => {
    await owner.player.pause();
    if (session !== owner) return;
    await owner.player.seek(0);
    if (session === owner) {
      owner.stopped = true;
      playback(false, 0, false);
      message('Stopped');
    }
  });
  for (const [id, delta] of [['previous', -1], ['next', 1]]) {
    byId(id).onclick = () => {
      activatePlayer();
      if (started && (playlist.partial || pressed('shuffle'))) {
        command(({player}) => delta > 0 ? player.nextTrack() : player.previousTrack());
      } else if (playlist.tracks.length) start((index + delta + playlist.tracks.length) % playlist.tracks.length);
      else start(0);
    };
  }
  seek.oninput = () => {
    seeking = true;
    showPosition(seek.valueAsNumber);
  };
  seek.onchange = () => {
    const at = seek.valueAsNumber;
    seeking = false;
    command(({player}) => player.seek(at));
  };
  seek.onpointercancel = () => { seeking = false; showPosition(currentPosition()); };
  volume.oninput = () => {
    drawVolume();
    display.flash(volume.title);
  };
  volume.onchange = () => command(({player}) => player.setVolume(volume.valueAsNumber / 100));
  balance.oninput = () => {
    const value = balance.valueAsNumber;
    balance.style.setProperty('--row', Math.round(Math.abs(value) * 27 / 100));
    display.flash(value ? 'Visual balance: ' + Math.abs(value) + '% ' + (value < 0 ? 'left' : 'right') : 'Visual balance: center');
  };
  balance.ondblclick = () => { balance.value = 0; balance.oninput(); };
  byId('elapsed').onclick = () => { remaining = !remaining; showPosition(currentPosition()); };
  byId('visual').onclick = () => { byId('visual').title = display.cycle() + ' · simulated'; };
  byId('shuffle').onclick = toggleShuffle;
  byId('repeat').onclick = toggleRepeat;
  miniVolume.oninput = () => { volume.value = miniVolume.value; volume.oninput(); };
  miniVolume.onchange = volume.onchange;
  playlistPanel.querySelector('.list-options').onclick = openSettings;
  playlistPanel.querySelector('.list-up').onclick = () => { list.scrollTop -= list.firstElementChild?.offsetHeight || 0; };
  playlistPanel.querySelector('.list-down').onclick = () => { list.scrollTop += list.firstElementChild?.offsetHeight || 0; };
  playlistPanel.querySelector('.panel-close').onclick = () => togglePlaylist(false);
  byId('menu-pl').onclick = byId('toggle-pl').onclick = () => togglePlaylist();
  byId('open').onclick = () => {
    togglePlaylist(true);
    if (playlistPanel.classList.contains('compact')) compactPlaylist();
    selector.focus();
  };
  byId('mini-play').onclick = () => { if (playing) pause.click(); else play.click(); };
  for (const id of ['previous', 'pause', 'stop', 'next', 'open']) {
    byId('mini-' + id).onclick = () => byId(id).click();
  }
  byId('exit').onclick = () => {
    if (embedded) post('close');
    else { leave(); location.replace('/'); }
  };
  byId('privacy').onclick = () => byId('privacy-dialog').showModal();
  byId('close-privacy').onclick = () => byId('privacy-dialog').close();
  for (const type of ['selectstart', 'dragstart']) {
    widget.addEventListener(type, event => event.preventDefault());
  }
  window.addEventListener('keydown', event => {
    if (document.querySelector('dialog[open]')) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      return;
    }
    if (event.key === 'Escape') {
      if (popup) closeMenu();
      else if (frontPanel() === credits) credits.querySelector('.close').click();
      else if (!login.hidden) cancel.click();
      else if (pressed('shade')) shade(false);
      return;
    }
    if (popup || event.ctrlKey || event.metaKey || event.target.matches('input,select') || !login.hidden) return;
    const keys = event.altKey ? {e:'toggle-pl'} :
      {z:'previous', x:'play', c:'pause', v:'stop', b:'next', s:'shuffle', r:'repeat', l:'open'};
    // macOS Option can turn E into a dead key.
    const id = keys[event.key.toLowerCase()] ?? (event.altKey && keys[event.code.replace(/^Key/, '').toLowerCase()]);
    if (typeof id === 'string') { event.preventDefault(); byId(id).click(); }
  });

  if (embedded) {
    // A minimized frame can still belong to a visible browser tab.
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      display.hide(!visible);
    });
    visibility.observe(widget);
    const focusWidget = () => post('focus');
    window.addEventListener('pointerdown', focusWidget, true);
    window.addEventListener('focusin', focusWidget);
    window.addEventListener('message', event => {
      if (event.origin !== location.origin || event.source !== window.parent) return;
      const data = event.data;
      if (data?.type === 'winamp:active' || data?.type === 'winamp:available') {
        if (data.active === false) closeMenu(false);
        skin.classList.toggle('inactive', data.active === false);
        display.setAboutActive(data.active !== false);
      }
      if (data?.type === 'winamp:available' && data.width > 0 && data.height > 0) {
        available = data;
        if (Number.isFinite(data.x) && Number.isFinite(data.y)) {
          layout.player.x = data.x;
          layout.player.y = data.y;
        }
        fit();
      }
      if (data?.type === 'winamp:shade') shade(!pressed('shade'));
      if (data?.type === 'winamp:dispose') leave();
      if (data?.type === 'winamp:suspend') {
        if (session?.deviceId) {
          session.resumeAfterChange = false;
          command(({player}) => player.pause());
        }
        else { endSession(); showLogin(); }
      }
    });
  } else {
    window.addEventListener('resize', fit);
  }
  window.addEventListener('pagehide', leave);
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      display.hide(false);
      changePlaylist(selectedPlaylist());
      connectPlayer(true);
    }
  });
  fit();
  connectPlayer(true);
}

if (!finishAuthorization()) {
  if (location.hash === '#settings') setupPlaylistSettings();
  else initialize();
}
