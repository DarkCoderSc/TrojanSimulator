// All panels share a playback document. Geometry is in desktop CSS pixels.
const limit = (n, max) => Math.round(Math.max(0, Math.min(n, max)));
const snap = 14;

function confine(rect, area) {
  rect.x = limit(rect.x, area.width - rect.width);
  rect.y = limit(rect.y, area.height - rect.height);
}

// Open alongside the deck. After the first placement, only the user's drag
// and the edges of the desktop move the About window.
export function fitUtility(rect, area, scale, height, occupied) {
  const zoom = Math.min(scale, area.width / 275, area.height / height);
  const w = rect.width = Math.round(275 * zoom);
  const h = rect.height = Math.round(height * zoom);
  if (rect.x == null) {
    const gap = 4;
    const free = ({x, y}) => x >= 0 && y >= 0 && x + w <= area.width && y + h <= area.height &&
      occupied.every(r => x + w <= r.x || r.x + r.width <= x || y + h <= r.y || r.y + r.height <= y);
    const options = occupied.flatMap(r => {
      const x = limit(r.x, area.width - w), y = limit(r.y, area.height - h);
      return [{x:r.x + r.width + gap, y}, {x:r.x - w - gap, y},
        {x, y:r.y + r.height + gap}, {x, y:r.y - h - gap}];
    });
    const offset = 20 * occupied.length;
    const origin = occupied[0] || {x:0, y:0};
    Object.assign(rect, options.find(free) || {x:origin.x + offset, y:origin.y + offset});
  }
  confine(rect, area);
  return zoom;
}

// Check facing edges, including approaches from above or either side.
export function magnet(player, list) {
  const x = list.x - player.x, y = list.y - player.y;
  const candidates = [];
  if (Math.abs(x) < player.width - snap) {
    candidates.push(['below', y - player.height, x], ['above', y + list.height, x]);
  }
  if (y < player.height - 4 && y > 4 - list.height) {
    candidates.push(['right', x - player.width, y], ['left', x + list.width, y]);
  }
  const [side, gap, offset] = candidates.sort((a,b) => Math.abs(a[1]) - Math.abs(b[1]))[0] || [];
  return Math.abs(gap) <= snap ? {side, offset: Math.abs(offset) <= snap ? 0 : offset} : null;
}

function relative(player, list, dock) {
  if (dock.side === 'below') return {x:dock.offset, y:player.height};
  if (dock.side === 'above') return {x:dock.offset, y:-list.height};
  if (dock.side === 'right') return {x:player.width, y:dock.offset};
  return {x:-list.width, y:dock.offset};
}

export function deckLayout() {
  const player = {}, list = {};
  let dock = {side:'below', offset:0}, area, showList;

  function arrange() {
    if (!showList || !dock) {
      confine(player, area);
      if (showList) confine(list, area);
      return;
    }
    const delta = relative(player, list, dock);
    const vertical = dock.side === 'above' || dock.side === 'below';
    // Keep an aligned pair together when the desktop shrinks.
    if (vertical && Math.abs(delta.x) + player.width > area.width) delta.x = 0;
    if (!vertical && (delta.y + list.height > area.height || player.height - delta.y > area.height ||
        delta.y >= player.height || delta.y <= -list.height)) delta.y = 0;
    const left = Math.min(0, delta.x), top = Math.min(0, delta.y);
    const group = {
      x:player.x + left, y:player.y + top,
      width:Math.max(player.width, delta.x + list.width) - left,
      height:Math.max(player.height, delta.y + list.height) - top,
    };
    confine(group, area);
    player.x = group.x - left;
    player.y = group.y - top;
    list.x = player.x + delta.x;
    list.y = player.y + delta.y;
  }

  function fit(bounds, playerHeight, listHeight) {
    area = bounds;
    showList = listHeight > 0;
    if (dock && (dock.side === 'left' || dock.side === 'right') && area.width < 550) {
      dock = {side:'below', offset:0};
    }
    const stacked = dock && (dock.side === 'below' || dock.side === 'above');
    const total = stacked ? playerHeight + listHeight : Math.max(playerHeight, listHeight);
    const maxWidth = dock && !stacked && showList ? Math.floor(area.width / 2) : area.width;
    let scale = Math.min(1.25, maxWidth / 275, area.height / total);
    if (stacked && Math.round(playerHeight * scale) + Math.round(listHeight * scale) > area.height) {
      scale = (area.height - 1) / total;
    }
    player.width = list.width = Math.round(275 * scale);
    player.height = Math.round(playerHeight * scale);
    list.height = Math.round(listHeight * scale);
    player.x ??= Math.round((area.width - player.width) / 2);
    player.y ??= Math.round((area.height - total * scale) / 2);
    arrange();
    return scale;
  }

  function move(isList, x, y) {
    const target = isList ? list : player;
    target.x = x;
    target.y = y;
    confine(target, area);
    if (showList && (isList || !dock)) {
      dock = magnet(player, list);
      if (dock) {
        const vertical = dock.side === 'below' || dock.side === 'above';
        if (vertical ? player.height + list.height > area.height : player.width + list.width > area.width) dock = null;
      }
      if (dock && !isList) {
        const delta = relative(player, list, dock);
        player.x = list.x - delta.x;
        player.y = list.y - delta.y;
      }
    }
    arrange();
  }
  return {player, list, fit, move};
}

// Pointer capture keeps motion continuous across panel boundaries and gaps.
export function dragPanel(node, rect, move) {
  node.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary || event.target.closest('button,input,select,a,label,.popup')) return;
    const tracks = event.target.closest('#tracks');
    if (tracks && event.offsetX >= tracks.clientWidth) return;
    const {pointerId,clientX,clientY} = event, {x,y} = rect;
    const listeners = new AbortController();
    const options = {signal:listeners.signal};
    event.target.setPointerCapture(pointerId);
    let moving = false;
    node.addEventListener('pointermove', e => {
      if (e.pointerId !== pointerId) return;
      const dx = e.clientX - clientX, dy = e.clientY - clientY;
      if (!moving && Math.max(Math.abs(dx),Math.abs(dy)) < 3) return;
      moving = true;
      move(x + dx, y + dy);
    }, options);
    node.addEventListener('lostpointercapture', e => {
      if (e.pointerId === pointerId) listeners.abort();
    }, options);
  });
}
