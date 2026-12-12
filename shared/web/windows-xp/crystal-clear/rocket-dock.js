import {shellIconImage} from '../shell-icon.js';
import {el} from '../../dom.js';
import {desktopSubmenuPosition, openDesktopMenu} from '../../desktop-menu.js';
import {MAX_DOCK_ITEMS} from './rocket-dock-layout.js';

const radius = 2.25;
function magnification(distance) {
  return Math.abs(distance) < radius ? (1 + Math.cos(Math.PI * distance / radius)) / 2 : 0;
}

function menuRow(label, action, icon) {
  return el('button', {type:'button', role:'menuitem', onclick:action}, icon && shellIconImage(icon), el('span', {text:label}));
}

export function createCrystalClearDock({items, getOtherPrograms, onChange, onReset, onLaunch, onLimit}) {
  const shelf = el('div', {class:'crystal-dock-shelf', role:'toolbar', 'aria-label':'RocketDock', tabIndex:-1});
  const node = el('div', {class:'crystal-dock'}, shelf);
  const doc = node.ownerDocument, view = doc.defaultView;
  const listeners = new AbortController(), {signal} = listeners;
  const fadingGhosts = new Set();
  let entries = items.slice(), slots = [], visible = 0, capacity = Infinity;
  let selected, lastX, lastTime, settleTimer, pressed, external = false;
  let hoverFrame = 0, pendingHover, cellShare = 0, expansion = 0;
  let menu, externalMenu, overflowTimer, suppressClick = false;
  const enabled = () => node.isConnected && !node.closest('[inert], [hidden]');

  function render() {
    visible = entries.length <= capacity ? entries.length : capacity - 1;
    slots = entries.slice(0, visible).map((entry, index) => {
      if (!entry) return el('span', {class:'crystal-dock-divider', role:'separator',
        'aria-label':'Separator', 'aria-orientation':'vertical', 'data-slot':index});
      return dockButton(entry.label, shellIconImage(entry.icon), {'data-dock-id':entry.id, 'data-slot':index});
    });
    if (visible < entries.length) {
      slots.push(dockButton('More items', el('span', {class:'crystal-dock-more-icon', 'aria-hidden':'true'},
        el('i'), el('i'), el('i')), {'data-overflow':'', 'aria-haspopup':'menu', 'aria-expanded':'false'}));
    }
    const first = slots.find(slot => slot.matches('button'));
    if (first) first.tabIndex = 0;
    shelf.tabIndex = first ? -1 : 0;
    shelf.style.setProperty('--dock-slots', Math.max(1, slots.length));
    shelf.replaceChildren(...slots);
    cellShare = 1 / (slots.length + 0.65);
    markWideShelf();
  }

  function markWideShelf() {
    const width = node.clientWidth;
    node.toggleAttribute('data-wide', width > 0 && slots.length * 42 + 26 >= width / 2);
  }

  function dockButton(label, artwork, attrs) {
    return el('button', {class:'crystal-dock-item', type:'button', tabIndex:-1, 'aria-label':label, ...attrs},
      artwork, el('span', {class:'crystal-dock-label', text:label, 'aria-hidden':'true'}));
  }

  function setItems(next) {
    reset();
    entries = next.slice();
    render();
  }

  function commit(next) {
    if (!enabled() || next.length > MAX_DOCK_ITEMS) return;
    setItems(next);
    onChange(entries.slice());
  }

  function insert(index, added) {
    if (added.length && added.length + entries.length <= MAX_DOCK_ITEMS) {
      const next = entries.slice();
      next.splice(index, 0, ...added);
      commit(next);
    }
  }

  function move(from, gap) {
    if (gap === from || gap === from + 1) return;
    const next = entries.slice();
    const [item] = next.splice(from, 1);
    next.splice(gap > from ? gap - 1 : gap, 0, item);
    commit(next);
  }

  // Reserve room for the expanding lens. Overflow before the remaining icons
  // would need to shrink below a legible 36 logical pixels.
  const observer = new ResizeObserver(records => {
    for (const record of records) {
      if (record.target === shelf) {
        // Use the untransformed flex cells, in the same units as the shelf.
        const width = record.borderBoxSize?.[0]?.inlineSize;
        if (width && slots.length) {
          cellShare = record.contentRect.width / slots.length / width;
          if (expansion) setGlassWidth(expansion);
        }
      } else resizeDock(record);
    }
  });
  function resizeDock(record) {
    const width = record.contentRect.width;
    if (!width) return;
    markWideShelf();
    const next = Math.max(2, Math.floor((width - 2 * Math.min(13, width * .02) - 6) / 36 - 2.4));
    if (next === capacity) return;
    const previousVisible = visible;
    capacity = next;
    if ((entries.length <= capacity ? entries.length : capacity - 1) !== previousVisible) {
      reset();
      render();
    }
  }
  render();
  observer.observe(node);
  observer.observe(shelf);

  function setGlassWidth(extraCells) {
    expansion = extraCells;
    shelf.style.setProperty('--dock-glass-scale', (1 + extraCells * cellShare).toFixed(5));
  }

  function lens(position, pointed, tilt = 0) {
    if (pressed?.ghost || external) pointed = null;
    if (selected !== pointed) {
      selected?.removeAttribute('data-pointed');
      pointed?.setAttribute('data-pointed', '');
      selected = pointed;
    }
    // Keep the flex row at its resting size. Distribute the extra icon widths
    // about the centre, so transformed hit targets meet edge to edge.
    const weights = slots.map((_, index) => magnification(index - position));
    const extra = weights.reduce((sum, weight) => sum + weight, 0);
    let shift = -extra / 2;
    if (!expansion) shelf.setAttribute('data-lens', '');
    setGlassWidth(extra);
    slots.forEach((slot, index) => {
      const weight = weights[index];
      slot.style.transform = `translateX(${((shift + weight / 2) * 100).toFixed(2)}%) scale(${(1 + weight).toFixed(4)})`;
      shift += weight;
      if (weight) slot.style.setProperty('--dock-inverse', (1 / (1 + weight)).toFixed(5));
      else slot.style.removeProperty('--dock-inverse');
      if (weight && tilt) slot.style.setProperty('--dock-angle', (weight * tilt).toFixed(2) + 'deg');
      else slot.style.removeProperty('--dock-angle');
    });
  }

  function cancelHover() {
    if (hoverFrame) view.cancelAnimationFrame(hoverFrame);
    hoverFrame = 0;
    pendingHover = null;
  }

  function clearLens() {
    cancelHover();
    view.clearTimeout(settleTimer);
    selected?.removeAttribute('data-pointed');
    selected = null;
    lastX = null;
    pressed?.ghost?.style.removeProperty('--dock-angle');
    if (!expansion) return;
    expansion = 0;
    shelf.removeAttribute('data-lens');
    shelf.style.removeProperty('--dock-glass-scale');
    for (const slot of slots) {
      slot.style.removeProperty('transform');
      slot.style.removeProperty('--dock-inverse');
      slot.style.removeProperty('--dock-angle');
    }
  }

  function clearDropMark() {
    shelf.querySelector('[data-drop]')?.removeAttribute('data-drop');
    menu?.querySelector('[data-drop]')?.removeAttribute('data-drop');
    shelf.removeAttribute('data-drop');
  }

  function reset() {
    cancelPress();
    cancelExternalDrag();
    menu?.dismiss();
    clearLens();
  }

  function inspect(point, hit = doc.elementFromPoint(point.clientX, point.clientY)) {
    // Desktop resolution and desktop zoom are both included by these bounds.
    // elementFromPoint also prevents a covered dock from accepting drops.
    let row = hit?.closest('[data-hidden-slot]');
    if (!row && menu?.contains(hit) && menu.menuAnchor?.hasAttribute('data-overflow')) {
      const rows = [...menu.querySelectorAll('[data-hidden-slot]')];
      row = rows.find(row => point.clientY <= row.getBoundingClientRect().bottom) || rows.at(-1);
    }
    if (row && menu?.contains(row)) {
      const rect = row.getBoundingClientRect(), after = point.clientY >= rect.top + rect.height / 2;
      return {mark:row, after, gap:Number(row.dataset.hiddenSlot) + Number(after)};
    }
    if (!shelf.contains(hit)) return null;
    const slot = hit.closest('[data-slot], [data-overflow]');
    const flip = node.closest('.desktop-flip-surface')?.style.transform;
    const mirrored = Boolean(flip && new DOMMatrixReadOnly(flip).a < 0);
    if (!slot) {
      const rect = shelf.getBoundingClientRect();
      const atEnd = (point.clientX >= rect.left + rect.width / 2) !== Boolean(mirrored);
      return {mark:atEnd ? slots.at(-1) : slots[0], after:atEnd, gap:atEnd ? visible : 0};
    }
    const index = slots.indexOf(slot), rect = slot.getBoundingClientRect();
    const fraction = Math.max(-.5, Math.min(.5, (point.clientX - rect.left) / rect.width - .5));
    const offset = mirrored ? -fraction : fraction, more = slot.hasAttribute('data-overflow');
    return {mark:slot, after:!more && offset >= 0, gap:more ? visible : index + Number(offset >= 0),
      position:index + offset, more, mirrored};
  }

  function pointLens(target, point) {
    if (target?.position == null) { clearLens(); return; }
    const now = point.timeStamp ?? view.performance.now();
    const speed = lastX == null ? 0 : (point.clientX - lastX) / Math.max(12, now - lastTime);
    const tilt = Math.max(-7, Math.min(7, 4 * speed)) * (target.mirrored ? -1 : 1);
    lastX = point.clientX;
    lastTime = now;
    lens(target.position, target.mark.matches('button') ? target.mark : null, tilt);
    pressed?.ghost?.style.setProperty('--dock-angle', tilt.toFixed(2) + 'deg');
    view.clearTimeout(settleTimer);
    if (tilt) settleTimer = view.setTimeout(() => {
      for (const slot of slots) slot.style.removeProperty('--dock-angle');
      pressed?.ghost?.style.removeProperty('--dock-angle');
    }, 75);
  }

  function showMenu(anchor, rows, options = {}) {
    cancelHover();
    menu = openDesktopMenu(anchor, rows, 'tray-menu crystal-dock-menu', {...options, onDismiss:() => {
      menu = null;
      externalMenu = null;
      options.onDismiss?.();
    }});
    return menu;
  }

  function openOverflow() {
    const button = slots.at(-1);
    if (!enabled() || !button?.hasAttribute('data-overflow')) return;
    const rows = entries.slice(visible).map((entry, index) => {
      const row = entry ? menuRow(entry.label, () => { if (enabled()) onLaunch(entry.id); }, entry.icon)
        : el('hr', {role:'separator', 'aria-label':'Separator'});
      row.dataset.hiddenSlot = String(visible + index);
      return row;
    });
    const popup = showMenu(button, rows, {positionAnchor:shelf, align:'end'});
    if (!popup) return;
    if (external) externalMenu = popup;
    popup.addEventListener('pointerdown', startPress);
    popup.addEventListener('contextmenu', context);
    popup.addEventListener('click', blockDraggedClick, true);
  }

  function context(event) {
    if (!enabled()) return;
    event.preventDefault();
    event.stopPropagation();
    const aimed = Number.isFinite(event.clientX) && Number.isFinite(event.clientY) ? inspect(event) : null;
    const keyboardSlot = event.target.closest('[data-slot], [data-hidden-slot]');
    const index = aimed?.gap ?? Number(keyboardSlot?.dataset.slot ?? keyboardSlot?.dataset.hiddenSlot ?? visible);
    const rect = (keyboardSlot || shelf).getBoundingClientRect();
    const point = event.clientX || event.clientY ? {x:event.clientX, y:event.clientY} : {x:rect.left, y:rect.bottom};
    cancelPress();
    cancelExternalDrag();
    const programs = getOtherPrograms();
    const addSeparator = menuRow('Add separator', () => insert(index, [null]));
    const addProgram = menuRow('Add other programs', e => openPrograms(e.detail === 0));
    const resetDock = menuRow('Reset', () => commit(onReset()));
    const list = el('div', {id:'rocket-dock-programs', class:'crystal-dock-submenu', role:'menu',
      'aria-label':'Add other programs', hidden:true},
      ...programs.map(entry => menuRow(entry.label, () => insert(index, [entry]), entry.icon)));
    addSeparator.disabled = entries.length >= MAX_DOCK_ITEMS;
    addProgram.disabled = !programs.length || addSeparator.disabled;
    addProgram.classList.add('crystal-dock-branch');
    addProgram.dataset.keepOpen = 'true';
    addProgram.setAttribute('aria-haspopup', 'menu');
    addProgram.setAttribute('aria-controls', list.id);
    addProgram.setAttribute('aria-expanded', 'false');
    let closeTimer;
    const stopClosing = () => view.clearTimeout(closeTimer);
    const popup = showMenu(shelf, [addSeparator, addProgram, el('hr'), resetDock, list], {point, onDismiss:stopClosing});

    function openPrograms(keyboard) {
      stopClosing();
      if (!enabled() || addProgram.disabled) return;
      list.hidden = false;
      addProgram.setAttribute('aria-expanded', 'true');
      const {scale,bounds} = popup.menuGeometry;
      const rect = popup.getBoundingClientRect();
      const row = addProgram.getBoundingClientRect();
      const sideRoom = Math.max(bounds.right - rect.right, rect.left - bounds.left) - 4;
      const below = bounds.bottom - rect.bottom - 4, above = rect.top - bounds.top - 4;
      // When both sides are too narrow for a legible list, unfold vertically.
      const vertical = sideRoom < 125 * scale;
      const availableWidth = vertical ? bounds.right - bounds.left - 8 : sideRoom;
      const availableHeight = vertical ? Math.max(below, above) : bounds.bottom - bounds.top - 8;
      list.style.maxWidth = Math.max(40, availableWidth / scale) + 'px';
      list.style.maxHeight = Math.max(40, availableHeight / scale) + 'px';
      const top = vertical ? (below >= above ? rect.bottom : rect.top - list.offsetHeight * scale) : row.top;
      const position = desktopSubmenuPosition(popup.menuGeometry, {left:rect.left, right:rect.right, top},
        list.offsetWidth, list.offsetHeight, bounds.bottom, {left:rect.left, top:rect.top, borderLeft:popup.clientLeft, borderTop:popup.clientTop});
      list.style.left = position.left + 'px';
      list.style.top = position.top + 'px';
      if (keyboard) {
        popup.dataset.navigation = 'keyboard';
        list.firstElementChild.focus();
      }
    }

    function closePrograms() {
      stopClosing();
      list.hidden = true;
      addProgram.setAttribute('aria-expanded', 'false');
    }
    addProgram.addEventListener('pointerenter', () => openPrograms(false));
    list.addEventListener('pointerenter', stopClosing);
    for (const sibling of [addSeparator, resetDock]) {
      sibling.addEventListener('pointerenter', () => {
        stopClosing();
        if (!list.hidden) closeTimer = view.setTimeout(closePrograms, 300);
      });
      sibling.addEventListener('focus', () => { if (popup.dataset.navigation === 'keyboard') closePrograms(); });
    }
    popup.handleMenuKey = e => {
      if (e.key === 'ArrowRight' && doc.activeElement === addProgram && !addProgram.disabled) {
        openPrograms(true);
        return true;
      }
      if ((e.key === 'ArrowLeft' || e.key === 'Escape') && !list.hidden) {
        closePrograms();
        popup.dataset.navigation = 'keyboard';
        addProgram.focus({preventScroll:true});
        return true;
      }
      return false;
    };
  }

  function preview(point) {
    const target = inspect(point);
    clearDropMark();
    pointLens(target, point);
    if (target) {
      (target.mark || shelf).dataset.drop = target.after ? 'after' : 'before';
    }
    if (target?.more && menu?.menuAnchor !== target.mark) {
      if (!overflowTimer) overflowTimer = view.setTimeout(() => {
        overflowTimer = 0;
        openOverflow();
      }, 350);
    } else {
      view.clearTimeout(overflowTimer);
      overflowTimer = 0;
    }
    return target;
  }

  function externalDrag(point, added) {
    if (!enabled() || !added.length || entries.length + added.length > MAX_DOCK_ITEMS) {
      cancelExternalDrag();
      return false;
    }
    cancelHover();
    external = true;
    return Boolean(preview(point));
  }

  function externalDrop(point, added) {
    const target = enabled() && inspect(point);
    cancelExternalDrag();
    if (!target || !added.length) return false;
    if (entries.length + added.length <= MAX_DOCK_ITEMS) insert(target.gap, added);
    else onLimit?.();
    return true;
  }

  function cancelExternalDrag() {
    view.clearTimeout(overflowTimer);
    overflowTimer = 0;
    clearDropMark();
    if (external) clearLens();
    external = false;
    externalMenu?.dismiss();
  }

  function cancelPress() {
    if (!pressed) return;
    const {pointerId, capture, ghost, source, events} = pressed;
    pressed = null;
    events.abort();
    if (capture.hasPointerCapture(pointerId)) capture.releasePointerCapture(pointerId);
    ghost?.remove();
    source.removeAttribute('data-dragged');
    clearDropMark();
    clearLens();
    view.clearTimeout(overflowTimer);
    overflowTimer = 0;
  }

  function startPress(event) {
    const source = event.target.closest('[data-slot], [data-hidden-slot]');
    if (!enabled() || !source || event.button !== 0 || !event.isPrimary) return;
    cancelHover();
    cancelPress();
    suppressClick = false;
    const from = Number(source.dataset.slot ?? source.dataset.hiddenSlot);
    // Capture on the shelf once the drag actually starts. Hidden menu rows may
    // disappear during a drag, but the shelf persists until commit or cancel.
    const events = new AbortController(), opts = {capture:true, signal:events.signal};
    pressed = {source, from, pointerId:event.pointerId, x:event.clientX, y:event.clientY, capture:shelf, events};
    doc.addEventListener('pointermove', drag, opts);
    doc.addEventListener('pointerup', release, opts);
    doc.addEventListener('pointercancel', e => {
      if (e.pointerId === pressed?.pointerId) cancelPress();
    }, opts);
  }

  function drag(event) {
    if (!pressed || event.pointerId !== pressed.pointerId) return;
    if (!(event.buttons & 1)) { cancelPress(); return; }
    if (!enabled()) { reset(); return; }
    const p = pressed;
    if (!p.ghost) {
      if (Math.hypot(event.clientX - p.x, event.clientY - p.y) < 5) return;
      p.capture.setPointerCapture(event.pointerId);
      suppressClick = true;
      const entry = entries[p.from];
      p.ghost = el('div', {class:'crystal-dock-ghost', 'aria-hidden':'true'},
        entry ? shellIconImage(entry.icon) : el('span', {class:'crystal-dock-ghost-divider'}));
      const surface = node.closest('.desktop-flip-surface');
      const transform = surface && view.getComputedStyle(surface).transform;
      if (transform && transform !== 'none') p.orientation = new DOMMatrixReadOnly(transform);
      p.source.setAttribute('data-dragged', '');
      // The shelf stays behind windows. Its dragged shortcut paints above
      // them in the same simulated coordinate system and never intercepts hits.
      node.parentElement.append(p.ghost);
    }
    event.preventDefault();
    const stage = node.parentElement;
    const bounds = stage.getBoundingClientRect(), scale = bounds.width / stage.offsetWidth || 1;
    const x = (p.orientation?.a < 0 ? bounds.right - event.clientX : event.clientX - bounds.left) / scale;
    const y = (p.orientation?.d < 0 ? bounds.bottom - event.clientY : event.clientY - bounds.top) / scale;
    p.ghost.style.left = x + 'px';
    p.ghost.style.top = y + 'px';
    preview(event);
  }

  function release(event) {
    if (!pressed || event.pointerId !== pressed.pointerId) return;
    const {from, ghost} = pressed;
    if (!ghost || !enabled()) { cancelPress(); return; }
    const target = inspect(event);
    if (!target) {
      // Detach the visual from the gesture; deletion is already committed
      // while the image under the pointer fades away.
      pressed.ghost = null;
      fadingGhosts.add(ghost);
      ghost.classList.add('vanish');
      ghost.addEventListener('animationend', () => { fadingGhosts.delete(ghost); ghost.remove(); }, {once:true});
    }
    cancelPress();
    menu?.dismiss();
    if (target) move(from, target.gap);
    else commit(entries.filter((_, index) => index !== from));
  }

  function blockDraggedClick(event) {
    if (event.detail && suppressClick) {
      event.preventDefault();
      event.stopImmediatePropagation();
      suppressClick = false;
    }
  }

  shelf.addEventListener('contextmenu', context, {signal});
  shelf.addEventListener('pointerdown', e => { suppressClick = false; startPress(e); }, {signal});
  function queueHover(event) {
    if (pressed || external || menu || !event.isPrimary || event.pointerType === 'touch') return;
    pendingHover = event;
    if (hoverFrame) return;
    hoverFrame = view.requestAnimationFrame(() => {
      hoverFrame = 0;
      const point = pendingHover;
      pendingHover = null;
      // An ordinary pointer event already carries the browser's hit test.
      // Captured drags and final drops still hit-test their actual coordinates.
      if (enabled()) pointLens(inspect(point, point.target), point);
    });
  }
  shelf.addEventListener('pointermove', queueHover, {signal});
  shelf.addEventListener('pointerover', queueHover, {signal});
  shelf.addEventListener('pointerleave', () => {
    if (pressed || external) return;
    clearLens();
    const focused = shelf.querySelector('button:focus-visible');
    if (focused && !menu) lens(slots.indexOf(focused), focused);
  }, {signal});
  shelf.addEventListener('click', blockDraggedClick, {signal, capture:true});
  shelf.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button || !enabled()) return;
    if (button.hasAttribute('data-overflow')) openOverflow();
    else onLaunch(button.dataset.dockId);
  }, {signal});
  shelf.addEventListener('focusin', e => {
    const button = e.target.closest('button');
    if (!button) return;
    for (const slot of slots) if (slot.matches('button')) slot.tabIndex = slot === button ? 0 : -1;
    if (button.matches(':focus-visible') && !pressed) {
      cancelHover();
      lens(slots.indexOf(button), button);
    }
  }, {signal});
  shelf.addEventListener('focusout', e => {
    if (!pressed && !shelf.contains(e.relatedTarget)) clearLens();
  }, {signal});
  shelf.addEventListener('keydown', e => {
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { context(e); return; }
    const buttons = slots.filter(slot => slot.matches('button')), index = buttons.indexOf(e.target);
    if (index < 0) return;
    let next;
    switch (e.key) {
      case 'ArrowRight': next = (index + 1) % buttons.length; break;
      case 'ArrowLeft': next = (index + buttons.length - 1) % buttons.length; break;
      case 'Home': next = 0; break;
      case 'End': next = buttons.length - 1; break;
      case 'Escape': e.preventDefault(); reset(); return;
      default: return;
    }
    e.preventDefault();
    buttons[next].focus({preventScroll:true});
  }, {signal});
  doc.addEventListener('keydown', e => {
    if (e.key === 'Escape' && pressed) {
      e.preventDefault();
      e.stopImmediatePropagation();
      reset();
    }
  }, {signal, capture:true});
  view.addEventListener('blur', reset, {signal});
  return {node, setItems, reset, externalDrag, externalDrop, cancelExternalDrag, dispose() {
    reset();
    listeners.abort();
    observer.disconnect();
    for (const ghost of fadingGhosts) ghost.remove();
    fadingGhosts.clear();
    node.remove();
  }};
}
