export function createBoDialogs(wm, showMessageBox) {
  function showDialog(text = '', title = '') {
    if (!text || !title) return ['Missing data'];
    let id = 'bo-system-dialog';
    for (let serial = 2; wm.windows.has(id); serial++) id = 'bo-system-dialog-' + serial;
    showMessageBox(wm, {id, title, message: text, literalText: true, kind: '[none]', captionIcon: null});
    return ['Dialog box displayed.'];
  }

  function showLockup(onResume) {
    const window = showMessageBox(wm, {
      id: 'bo-lockup-exhibit', title: 'System lockup', message: 'The fictional machine is paused in this scene.', buttons: ['Resume'], taskbar: true, onClose: onResume
    });
    // The desktop resumes on close. A new desktop session starts responsive.
    window.sessionRecipe = undefined;
    return ['Locking up machine', "[Don't expect much to work after this!]"];
  }

  return {showDialog, showLockup};
}
