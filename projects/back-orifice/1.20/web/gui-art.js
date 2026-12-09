// The two mask pairs for the wordmark and speech illustration are drawn separately.
const backgrounds = [134, 133, 135, 136, 137, 138, 142, 146, 147, 148, 152, 153, 151, 149, 150];
const period = 65_000;

export function createGuiArtwork({art, changed, page = window, now = Date.now, random = Math.random}) {
  let surface = null;
  let id = null;
  let pingId = null;
  let timer = null;
  let deadline = 0;
  let remaining = period;
  let suspended = false;
  let cached = false;

  function choose(candidates) {
    return candidates[Math.floor(random() * candidates.length)];
  }

  function paint(node, resource) {
    const filename = resource === 148 ? 'gui-background.png' : `bitmap-${resource}.png`;
    node.style.backgroundImage = `url("${art(filename)}")`;
  }

  function startTimer() {
    if (!surface || suspended || cached || timer !== null) return;
    deadline = now() + remaining;
    timer = page.setTimeout(() => {
      timer = null;
      id = choose(backgrounds);
      paint(surface, id);
      remaining = period;
      startTimer();
      changed();
    }, remaining);
  }

  function stopTimer() {
    if (timer === null) return;
    page.clearTimeout(timer);
    timer = null;
    remaining = Math.min(period, Math.max(0, deadline - now()));
  }

  function onPageHide(event) {
    if (event.persisted) {
      cached = true;
      stopTimer();
    }
  }

  function onPageShow(event) {
    if (event.persisted) {
      cached = false;
      startTimer();
    }
  }

  return {
    open(node, restored = false) {
      if (surface) return;
      surface = node;
      if (!restored || id === null) {
        id = choose(backgrounds.filter(candidate => candidate !== id));
        remaining = period;
      }
      paint(surface, id);
      page.addEventListener('pagehide', onPageHide);
      page.addEventListener('pageshow', onPageShow);
      startTimer();
    },
    openPing(node, restored = false) {
      if (!restored || pingId === null) pingId = choose(backgrounds.filter(candidate => candidate !== pingId));
      paint(node, pingId);
    },
    close() {
      stopTimer();
      page.removeEventListener('pagehide', onPageHide);
      page.removeEventListener('pageshow', onPageShow);
      surface = null;
      cached = false;
    },
    suspend() { suspended = true; stopTimer(); },
    resume() { suspended = false; startTimer(); },
    snapshot() {
      if (id === null) return undefined;
      const saved = pingId === null ? {id} : {id, pingId};
      if (!surface) return saved;
      // An active window's deadline stays stable across the desktop's periodic checkpoints.
      return timer === null ? {...saved, remaining} : {...saved, deadline};
    },
    restore(saved) {
      id = backgrounds.includes(saved?.id) ? saved.id : null;
      pingId = backgrounds.includes(saved?.pingId) ? saved.pingId : null;
      const delay = Number.isFinite(saved?.deadline) ? saved.deadline - now() : saved?.remaining;
      remaining = Number.isFinite(delay) ? Math.min(period, Math.max(0, delay)) : period;
    }
  };
}
