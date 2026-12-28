// The colours the reader chose in a viewer's settings hold for the start page and the list too. A plain script before
// the style sheet, so that the page is never drawn in the other colours first; the key and the event are the viewer's.
function appear() {
  let chosen = null;
  try {
    chosen = localStorage.getItem('sectile.appearance');
  } catch {
    // No storage: the colours of the device.
  }
  document.documentElement.style.colorScheme = chosen === 'light' || chosen === 'dark' ? chosen : '';
}
appear();
addEventListener('sectile-settings', appear);
