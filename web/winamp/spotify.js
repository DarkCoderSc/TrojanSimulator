import {spotifyClientId} from './config.js';

const redirect = new URL('/winamp/', location.origin).href;
const scopes = 'streaming user-read-email user-read-private user-modify-playback-state playlist-read-private';
// Tab-scoped, separate from the desktop's save/export and the OAuth popup.
const sessionKey = 'winamp.spotify.v1.' + spotifyClientId;
let generation = 0;

class AuthorizationError extends Error {
  constructor() { super('Your session has expired. Connect again to continue.'); }
}

export function isAuthorizationError(error) {
  return error instanceof AuthorizationError;
}

function clearStoredSession() {
  try { sessionStorage.removeItem(sessionKey); } catch { /* Storage may be disabled. */ }
}

export function forgetSession() {
  generation++;
  clearStoredSession();
}

function saveSession(tokens) {
  try { sessionStorage.setItem(sessionKey, JSON.stringify(tokens)); }
  catch { clearStoredSession(); } // Continue in memory if persistence is unavailable.
}

function validToken(value) {
  return typeof value === 'string' && value.length <= 16384 && /^\S+$/.test(value);
}

export function restoreSession(signal) {
  let tokens;
  try {
    const raw = sessionStorage.getItem(sessionKey);
    if (!raw) return null;
    if (raw.length <= 65536) tokens = JSON.parse(raw);
  } catch { /* Unavailable storage or an incomplete record. */ }
  if (!validToken(tokens?.access) || !(tokens.refresh === null || validToken(tokens.refresh))
      || !Number.isSafeInteger(tokens.expires) || tokens.expires <= 0
      || tokens.expires > Date.now() + 86400000 || (!tokens.refresh && tokens.expires <= Date.now() + 60000)) {
    clearStoredSession();
    return null;
  }
  return tokenProvider(tokens, signal);
}

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

// Only the one-time authorization result crosses windows. The widget keeps
// the verifier and exchanges the code itself, even if the opener was severed.
function loginChannel(state) {
  return new BroadcastChannel('winamp-login-' + state);
}

export function finishAuthorization() {
  const query = new URLSearchParams(location.search);
  if (window !== window.top || (!query.has('code') && !query.has('error'))) return false;
  history.replaceState(null, '', redirect);
  const state = query.get('state');
  if (state && /^[A-Za-z0-9_-]{43}$/.test(state)) {
    const channel = loginChannel(state);
    channel.postMessage({state, code: query.get('code'), error: query.get('error')});
    channel.close();
  }
  document.body.textContent = 'Return to Winamp to continue. You can close this window.';
  window.close();
  return true;
}

async function requestCode(state, verifier, signal, onPopupClosed) {
  // Open synchronously while the click still grants popup permission.
  const popup = window.open('about:blank', '_blank', 'popup,width=500,height=680');
  if (!popup) throw new Error('Allow pop-ups to log in, then try again.');
  popup.opener = null;
  let channel, timer, poll, cancel;
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    signal.throwIfAborted();
    const params = new URLSearchParams({
      client_id: spotifyClientId, response_type: 'code', redirect_uri: redirect,
      scope: scopes, state, code_challenge_method: 'S256', code_challenge: base64url(new Uint8Array(digest)),
    });
    channel = loginChannel(state);
    return await new Promise((resolve, reject) => {
      channel.onmessage = ({data}) => {
        if (data?.state !== state) return;
        if (!data.code || data.error) reject(new Error('Permission was declined. Log in to try again.'));
        else resolve(data.code);
      };
      cancel = () => reject(signal.reason);
      signal.addEventListener('abort', cancel, {once: true});
      timer = setTimeout(() => reject(new Error('Sign-in timed out. Please try again.')), 600000);
      poll = setInterval(() => {
        // A provider can sever the window handle via COOP while sign-in is
        // still underway. Keep listening until cancellation, retry or expiry.
        if (popup.closed) {
          clearInterval(poll);
          onPopupClosed();
        }
      }, 500);
      popup.location.replace('https://accounts.spotify.com/authorize?' + params);
    });
  } finally {
    clearTimeout(timer);
    clearInterval(poll);
    if (cancel) signal.removeEventListener('abort', cancel);
    channel?.close();
    popup.close();
  }
}

async function exchange(fields, signal) {
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST', body: new URLSearchParams({client_id: spotifyClientId, ...fields}),
    credentials: 'omit', signal,
  });
  const data = await response.json().catch(() => null);
  signal.throwIfAborted();
  if (data?.error === 'invalid_grant' || response.status === 401) throw new AuthorizationError();
  if (!response.ok || !validToken(data?.access_token) || !Number.isSafeInteger(data.expires_in)
      || data.expires_in <= 0 || data.expires_in > 86400
      || (data.refresh_token != null && !validToken(data.refresh_token))) {
    throw new Error('Unable to verify your session. Please try again.');
  }
  return {
    access: data.access_token,
    refresh: data.refresh_token ?? fields.refresh_token ?? null,
    expires: Date.now() + data.expires_in * 1000,
  };
}

export async function authorize(signal, onPopupClosed) {
  const attempt = generation;
  signal.throwIfAborted();
  if (!spotifyClientId) throw new Error('Spotify playback is awaiting setup by the app owner.');
  if (!window.isSecureContext || location.hostname === 'localhost') {
    throw new Error('Open the simulator over HTTPS or use 127.0.0.1 for local playback.');
  }
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(64)));
  const state = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const code = await requestCode(state, verifier, signal, onPopupClosed);
  signal.throwIfAborted();
  if (generation !== attempt) throw new AuthorizationError();
  const tokens = await exchange({
    code, grant_type: 'authorization_code', redirect_uri: redirect, code_verifier: verifier,
  }, signal);

  signal.throwIfAborted();
  if (generation !== attempt) throw new AuthorizationError();
  generation++;
  saveSession(tokens);
  return tokenProvider(tokens, signal);
}

// The SDK and queue changes share one refresh. A late response cannot reinstate
// a grant after Disconnect, widget disposal or a newer login.
function tokenProvider(tokens, signal) {
  const owner = generation;
  let refreshing;
  function checkOwner() {
    signal.throwIfAborted();
    if (owner !== generation) throw new AuthorizationError();
  }
  async function refresh() {
    try {
      if (!tokens.refresh) throw new AuthorizationError();
      const next = await exchange({grant_type: 'refresh_token', refresh_token: tokens.refresh}, signal);
      checkOwner();
      tokens = next;
      saveSession(tokens);
    } catch (error) {
      if (!signal.aborted && owner === generation && isAuthorizationError(error)) forgetSession();
      throw error;
    }
  }
  return async function accessToken(rejected) {
    checkOwner();
    if (rejected === tokens.access || Date.now() >= tokens.expires - 60000) {
      refreshing ??= refresh().finally(() => { refreshing = null; });
    }
    if (refreshing) await refreshing;
    checkOwner();
    return tokens.access;
  };
}

export function loadPlayer() {
  if (window.Spotify?.Player) return Promise.resolve(window.Spotify.Player);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      clearTimeout(timeout);
      script.remove();
      reject(new Error('The Spotify player could not load. Check your connection and try again.'));
    };
    const timeout = setTimeout(fail, 15000);
    window.onSpotifyWebPlaybackSDKReady = () => {
      clearTimeout(timeout);
      resolve(window.Spotify.Player);
    };
    script.onerror = fail;
    script.src = 'https://sdk.scdn.co/spotify-player.js';
    document.head.append(script);
  });
}

export function playQueue(deviceId, playlistId, accessToken, signal, offset = {position: 0}, position = 0) {
  return updatePlayer('play', {device_id: deviceId}, accessToken, signal, {
    context_uri: 'spotify:playlist:' + playlistId,
    offset, position_ms: Math.floor(position),
  });
}

export function changeMode(deviceId, mode, on, accessToken, signal) {
  if (mode !== 'shuffle' && mode !== 'repeat') throw new Error('Unknown playback mode.');
  const state = mode === 'shuffle' ? String(on) : on ? 'context' : 'off';
  return updatePlayer(mode, {device_id: deviceId, state}, accessToken, signal);
}

async function spotifyRequest(path, accessToken, signal, options) {
  const owner = generation;
  const start = token => fetch('https://api.spotify.com/v1/' + path, {
    ...options, credentials: 'omit', redirect: 'error', signal,
    headers: {Authorization: 'Bearer ' + token, ...options?.headers},
  });
  const token = await accessToken();
  signal.throwIfAborted();
  let response = await start(token);
  if (response.status === 401) response = await start(await accessToken(token));
  signal.throwIfAborted();
  if (response.status === 401) {
    if (owner === generation) forgetSession();
    throw new AuthorizationError();
  }
  return response;
}

export function getPlaylist(id, accessToken, signal, page, offset) {
  if (!/^[a-zA-Z0-9]{22}$/.test(id)) throw new Error('Invalid playlist ID.');
  const suffix = page ? '/' + (page === 'items' ? 'items' : 'tracks') + '?limit=50&offset=' + offset : '';
  return spotifyRequest('playlists/' + id + suffix, accessToken, signal);
}

async function updatePlayer(action, fields, accessToken, signal, data) {
  const response = await spotifyRequest('me/player/' + action + '?' + new URLSearchParams(fields), accessToken, signal, {
    method: 'PUT', headers: {'Content-Type': 'application/json'}, body: data && JSON.stringify(data),
  });
  if (response.ok) return;
  if (response.status === 403) throw new Error('This account needs Premium and access to the beta.');
  if (response.status === 404) throw new Error('The connection was lost. Reconnect and try again.');
  if (response.status === 429) throw new Error('The player is busy. Wait a moment before trying again.');
  throw new Error('Could not change playback. Try again or reconnect.');
}
