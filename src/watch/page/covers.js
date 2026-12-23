// The first pages shown on the list's cards: made once per build, one after the other.

const keyOf = (file) => `${file.name}@${file.time}`;

/**
 * Covers by name and build time. `renderCover` draws one; `made` is told of each PDF whose
 * cover is there now.
 */
export function coverStore(renderCover, made) {
  const covers = new Map();
  /** The cover of a PDF's build; while that is made, the one of the build before. */
  const coverOf = (file) => covers.get(keyOf(file))
    ?? [...covers].find(([key, value]) => value && key.startsWith(`${file.name}@`))?.[1] ?? null;
  let wanted = [];
  let drawing = false;
  const draw = async () => {
    if (drawing || !renderCover) return;
    drawing = true;
    try {
      for (;;) {
        const next = wanted.find((file) => !covers.has(keyOf(file)));
        if (!next) break;
        const key = keyOf(next);
        // Kept under the hash of the bytes: only a PDF that was built since is rendered.
        const cover = await renderCover(encodeURIComponent(next.name), 440, next.hash).catch(() => null);
        if (cover?.kept) cover.canvas.dataset.kept = 'true';
        covers.set(key, cover);
        for (const [old] of covers) if (old !== key && old.startsWith(`${next.name}@`)) covers.delete(old);
        made(next);
      }
    } finally {
      drawing = false;
    }
  };
  return {
    coverOf,
    /** The PDFs whose covers are to be there, in the order to make them. */
    want(files) {
      wanted = files;
      void draw();
    },
  };
}
