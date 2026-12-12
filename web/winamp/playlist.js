import {defaultPlaylist} from './config.js';
import {getPlaylist, restoreSession} from './spotify.js';
import {currentStorageGeneration} from '/shared/preferences.js';

const preference = 'trojan-simulator-winamp-playlist-v1';
const spotifyId = /^[a-zA-Z0-9]{22}$/;
export const playlistLink = id => 'https://open.spotify.com/playlist/' + id;

export function playlistId(value) {
  const text = value.trim();
  if (spotifyId.test(text)) return text;
  const uri = /^spotify:playlist:([a-zA-Z0-9]{22})$/.exec(text);
  if (uri) return uri[1];
  // Never send the supplied URL, tracking parameters or fragment to a server.
  const link = /^https:\/\/open\.spotify\.com\/(?:intl-[a-zA-Z-]+\/)?playlist\/([a-zA-Z0-9]{22})\/?(?:[?#][^\s]*)?$/.exec(text);
  return link?.[1] ?? null;
}

function nameOf(value) {
  return typeof value === 'string' ? value.trim().slice(0, 200) : '';
}

export function selectedPlaylist() {
  try {
    const data = JSON.parse(localStorage.getItem(preference));
    if (typeof data?.id === 'string' && spotifyId.test(data.id) && nameOf(data.name)) {
      return {id: data.id, name: nameOf(data.name)};
    }
  } catch { /* Missing or blocked preferences use the built-in playlist. */ }
  return defaultPlaylist;
}

export function spotifyTrack(track, position) {
  if (!track || track.is_local || track.is_playable === false || !spotifyId.test(track.id)
      || (track.type && track.type !== 'track') || !nameOf(track.name)) return null;
  return {
    id: track.id, position, title: nameOf(track.name),
    duration: Number.isFinite(track.duration_ms) ? Math.max(0, track.duration_ms) : 0,
    artist: track.artists?.map(artist => nameOf(artist.name)).filter(Boolean).join(', ') || '',
    album: nameOf(track.album?.name), albumId: spotifyId.test(track.album?.id) ? track.album.id : undefined,
  };
}

// A playlist may be playable even when Spotify only exposes its metadata.
// Keep source positions for skipped items and never follow a remote paging URL.
export async function loadPlaylist(selection, accessToken, signal) {
  const {id} = selection;
  const response = await getPlaylist(id, accessToken, signal);
  if (!response.ok) return {...selection, tracks: [], partial: true};
  const data = await response.json();
  const result = {id, name: nameOf(data.name) || selection.name, tracks: [], partial: true};
  const key = data.items ? 'items' : 'tracks';
  let page = data[key], offset = 0;
  while (Array.isArray(page?.items)) {
    for (const entry of page.items) {
      const track = spotifyTrack(entry?.item ?? entry?.track, offset++);
      if (track) result.tracks.push(track);
    }
    if (!page.next) {
      result.partial = page.total > offset;
      break;
    }
    // Bound the drawer and network work for large playlists. The player
    // always streams the full Spotify context, including tracks beyond it.
    if (!page.items.length || offset >= 500) break;
    const more = await getPlaylist(id, accessToken, signal, key, offset);
    if (!more.ok) break;
    page = await more.json();
  }
  return result;
}

export async function verifyPlaylist(id, signal, token) {
  // Public lookup also works before the first login. Only read JSON metadata.
  let response;
  try {
    response = await fetch('https://open.spotify.com/oembed?url=' + encodeURIComponent(playlistLink(id)),
      {signal, credentials: 'omit', redirect: 'error'});
  } catch (error) {
    // Missing public embeds may lack CORS headers. A browser then hides the
    // HTTP status, but the listener may still have access to a private list.
    signal.throwIfAborted();
    if (!(error instanceof TypeError)) throw error;
  }
  if (response?.ok) {
    const data = await response.json();
    const name = nameOf(data.title);
    if (name && (!data.iframe_url || data.iframe_url.split('?')[0] === 'https://open.spotify.com/embed/playlist/' + id)) {
      return {id, name};
    }
  }
  if (!response || [403, 404].includes(response.status)) {
    const accessToken = token || restoreSession(signal);
    if (accessToken) {
      response = await getPlaylist(id, accessToken, signal);
      if (response.ok) {
        const data = await response.json();
        if (data.id === id && nameOf(data.name)) return {id, name: nameOf(data.name)};
      }
    }
    if (!response) throw new Error('Can’t verify this link. Check your connection or sign in for private playlists.');
    if ([403, 404].includes(response.status)) {
      throw new Error('Playlist not found or private. Check the link and your Spotify login.');
    }
  }
  throw new Error('Spotify could not verify this playlist. Please try again later.');
}

// The Player tab writes the preference. Each open Winamp instance receives
// the storage event, including when the default is restored by removing it.
export function watchPlaylistSelection(onChange) {
  window.addEventListener('storage', event => {
    if (event.key === preference || event.key === null) onChange(selectedPlaylist());
  });
}

export function setupPlaylistSettings() {
  const byId = id => document.getElementById(id);
  const panel = byId('playlist-settings'), input = byId('playlist-input');
  const save = byId('save-playlist'), reset = byId('default-playlist'), message = byId('playlist-message');
  const name = byId('playlist-name'), badge = byId('playlist-default');
  const scope = 'Used across all projects in this browser.';
  let pending, savedLink;
  function status(text, state = '') {
    message.textContent = text;
    message.className = state;
    input.setAttribute('aria-invalid', String(state === 'error'));
  }
  function cancel() {
    pending?.abort();
    pending = null;
    save.disabled = reset.disabled = false;
  }
  function show(selected, saved = false) {
    name.textContent = name.title = selected.name;
    reset.hidden = selected.id === defaultPlaylist.id;
    badge.hidden = !reset.hidden;
    save.hidden = true;
    input.value = savedLink = playlistLink(selected.id);
    input.setSelectionRange(0, 0);
    if (saved) status(reset.hidden ? 'Default playlist restored.' : 'Playlist saved for all projects.', 'saved');
    else status(scope);
  }
  async function submit(value) {
    cancel();
    const id = playlistId(value);
    if (!id) {
      status('Enter a Spotify playlist link, URI or 22-character ID.', 'error');
      input.focus();
      return;
    }
    save.disabled = reset.disabled = true;
    status('Checking playlist with Spotify…');
    const request = pending = new AbortController();
    const timeout = setTimeout(() => request.abort(), 12000);
    try {
      const selected = await verifyPlaylist(id, request.signal);
      request.signal.throwIfAborted();
      if (panel.hidden || pending !== request) return;
      if (!currentStorageGeneration()) {
        status('The simulator was reset. Reload before saving a playlist.', 'error');
        return;
      }
      try {
        if (id === defaultPlaylist.id) localStorage.removeItem(preference);
        else localStorage.setItem(preference, JSON.stringify(selected));
      } catch {
        status('Allow site storage in this browser to save a playlist.', 'error');
        return;
      }
      show(id === defaultPlaylist.id ? defaultPlaylist : selected, true);
    } catch (error) {
      if (pending !== request) return;
      const retry = 'Could not reach Spotify. Check your connection and try again.';
      status(error instanceof TypeError || error instanceof SyntaxError || request.signal.aborted ? retry : error.message, 'error');
    } finally {
      clearTimeout(timeout);
      if (pending === request) cancel();
    }
  }
  byId('playlist-form').onsubmit = event => {
    event.preventDefault();
    if (!save.hidden && !pending) submit(input.value);
  };
  reset.onclick = () => submit(defaultPlaylist.id);
  input.onfocus = () => { if (input.value === savedLink) input.select(); };
  input.oninput = () => {
    cancel();
    save.hidden = input.value === savedLink;
    status(save.hidden ? scope : 'Save to verify the playlist and use it across all projects.');
  };
  window.addEventListener('pagehide', cancel);
  watchPlaylistSelection(selected => { if (!pending) show(selected); });
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || window === window.parent) return;
    event.preventDefault();
    cancel();
    window.parent.postMessage({type: 'winamp:settings-done'}, location.origin);
  });
  document.documentElement.classList.add('settings-only');
  panel.hidden = false;
  show(selectedPlaylist());
}
