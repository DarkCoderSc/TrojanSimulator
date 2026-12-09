// Only launch IDs and null separators enter the per-project checkpoint.
// Labels, icons and callbacks always come from the current simulated desktop.
export const MAX_DOCK_ITEMS = 256;

export function readDockOrder(saved) {
  if (!Array.isArray(saved)) return undefined;
  return saved.slice(0, MAX_DOCK_ITEMS).filter(id =>
    id === null || (typeof id === 'string' && id.length > 0 && id.length <= 1024));
}

export function dockCatalog(desktop, programs) {
  const entries = new Map(desktop);
  const otherPrograms = [];
  function visit(program) {
    if (program.children) {
      program.children.forEach(visit);
    } else if (!entries.has(program.id)) {
      entries.set(program.id, program);
      otherPrograms.push(program);
    }
  }
  programs.forEach(visit);
  return {entries, otherPrograms};
}

export function dockShortcut(program) {
  return {id:program.id, label:program.name, icon:program.icon};
}

export function dockItems(order, catalog) {
  const items = [];
  for (const id of order) {
    if (id === null) items.push(null);
    else if (catalog.entries.has(id)) items.push(dockShortcut(catalog.entries.get(id)));
  }
  return items;
}

export function sameDockItems(left, right) {
  return left.length === right.length && left.every((item, index) => {
    const other = right[index];
    return item?.id === other?.id && item?.label === other?.label && item?.icon === other?.icon;
  });
}
