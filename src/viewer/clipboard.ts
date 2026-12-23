/** Copies text where the Clipboard API is missing or refuses, through a selected text field in `container`. */
export function legacyCopy(text: string, container: Element | ShadowRoot): boolean {
  const area = document.createElement('textarea');
  area.value = text;
  area.style.position = 'fixed';
  area.style.opacity = '0';
  container.append(area);
  area.select();
  let done = false;
  try {
    done = document.execCommand('copy');
  } catch {
    done = false;
  }
  area.remove();
  return done;
}
