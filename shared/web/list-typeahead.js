// Each list owns its search prefix, including across redraws of the same view.
export function createListTypeAhead() {
 let prefix = '';
 let lastKeyTime = -Infinity;

 function reset() {
  prefix = '';
  lastKeyTime = -Infinity;
 }

 function match(event, labels, selectedIndex) {
  const key = event.key;
  const altGraph = event.getModifierState?.('AltGraph');
  if (event.isComposing || event.metaKey || ((event.ctrlKey || event.altKey) && !altGraph) ||
      typeof key !== 'string' || [...key].length !== 1 || /[\u0000-\u001f\u007f]/u.test(key)) return null;

  const now = event.timeStamp;
  if (now - lastKeyTime > 1000 || now < lastKeyTime) reset();
  if (key === ' ' && !prefix) return null;
  const letter = key.normalize('NFC').toLowerCase();
  // A repeated initial cycles through names. Extending a prefix checks the
  // current row first, so typing "ex" can stay on an already selected Explorer.
  const cycle = !prefix || prefix === letter;
  prefix = cycle ? letter : prefix + letter;
  lastKeyTime = now;
  const start = selectedIndex < 0 ? 0 : selectedIndex + (cycle ? 1 : 0);
  for (let offset = 0; offset < labels.length; offset++) {
   const index = (start + offset) % labels.length;
   if (labels[index].normalize('NFC').toLowerCase().startsWith(prefix)) return index;
  }
  return -1;
 }

 return {match, reset};
}
