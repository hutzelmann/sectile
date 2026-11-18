/**
 * Checks the `file` parameter of the standalone page. Only a plain PDF file name in the
 * same folder is allowed: no path, no scheme, no host.
 */
export type FileChoice =
  | { ok: true; file: string }
  | { ok: false; reason: string };

const PLAIN_NAME = /^[^/\\:?#%\u0000-\u001f]+\.pdf$/i;

export function chooseFile(param: string | null, fallback = 'deck.pdf'): FileChoice {
  if (param === null || param === '') return { ok: true, file: fallback };
  if (!PLAIN_NAME.test(param) || param.startsWith('.')) {
    return { ok: false, reason: 'This file name is not allowed. Only a PDF in the same folder can be shown.' };
  }
  return { ok: true, file: param };
}

/** Fragment for a deep link to a slide. */
export function labelToHash(label: string): string {
  return `#p=${encodeURIComponent(label).replace(/%3A/gi, ':')}`;
}

/** Page label from a URL fragment, or null when the fragment names no slide. */
export function hashToLabel(hash: string): string | null {
  const match = /^#?p=(.*)$/.exec(hash);
  if (!match || match[1] === '') return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}
