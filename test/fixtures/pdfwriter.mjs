// Minimal PDF writer for test fixtures: pages with text, an outline, page labels,
// named destinations and link annotations. ASCII text only, Latin-1 in `draw`.

const esc = (s) => String(s).replace(/([\\()])/g, '\\$1');

/**
 * @typedef {{ rect: number[], page?: number, name?: string, uri?: string }} Link
 * @typedef {{ label?: string, bg?: number[], lines?: {text: string, size?: number, x?: number, y?: number}[],
 *             links?: Link[], name?: string, rects?: {rect: number[], color: number[]}[], size?: number[],
 *             draw?: string }} Page
 * @typedef {{ title: string, page?: number, name?: string, children?: Outline[] }} Outline
 * @param {{ size: number[], pages: Page[], outline?: Outline[], labels?: boolean, title?: string,
 *           meta?: { producer?: string, created?: string, id?: string, subject?: string, keywords?: string,
 *                   custom?: Record<string, string> } }} doc
 *   `meta` sets what a rebuild changes without touching a page: producer, creation date, document id;
 *   the Subject and Keywords of the Info dictionary; and `custom` entries of the Info dictionary,
 *   each a name and a string (ASCII), such as `SectileTags`.
 *   A page without a `size` of its own has the document's. `labels: false` writes no page labels.
 *   `draw` is page content as PDF operators, painted after the lines; its fonts are /F1 and /F2 (bold).
 * @returns {Buffer}
 */
export function writePdf(doc) {
  const objs = [];
  const reserve = () => objs.push(null);
  const set = (num, body) => { objs[num - 1] = body; };
  const add = (body) => objs.push(body);

  const catalog = reserve();
  const pagesRoot = reserve();
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const bold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  const pageNums = doc.pages.map(() => reserve());
  const destOf = (target) =>
    target.name !== undefined ? `(${esc(target.name)})` : `[${pageNums[target.page]} 0 R /Fit]`;

  doc.pages.forEach((page, i) => {
    const [r, g, b] = page.bg ?? [1, 1, 1];
    const [width, height] = page.size ?? doc.size;
    let stream = `${r} ${g} ${b} rg 0 0 ${width} ${height} re f\n`;
    // Filled rectangles (x, y, width, height), as a stand-in for a figure.
    for (const { rect, color } of page.rects ?? []) stream += `${color.join(' ')} rg ${rect.join(' ')} re f\n`;
    stream += '0 0 0 rg\n';
    let y = height - 40;
    for (const line of page.lines ?? []) {
      const size = line.size ?? 14;
      const ly = line.y ?? y;
      stream += `BT /F1 ${size} Tf ${line.x ?? 24} ${ly} Td (${esc(line.text)}) Tj ET\n`;
      y = ly - size * 1.5;
    }
    stream += page.draw ?? '';
    const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
    const annots = (page.links ?? []).map((link) => {
      const action = link.uri !== undefined
        ? `/A << /S /URI /URI (${esc(link.uri)}) >>`
        : `/Dest ${destOf(link)}`;
      return add(`<< /Type /Annot /Subtype /Link /Rect [${link.rect.join(' ')}] /Border [0 0 0] ${action} >>`);
    });
    set(pageNums[i],
      `<< /Type /Page /Parent ${pagesRoot} 0 R /MediaBox [0 0 ${width} ${height}] ` +
      `/Resources << /Font << /F1 ${font} 0 R /F2 ${bold} 0 R >> >> /Contents ${content} 0 R` +
      (annots.length ? ` /Annots [${annots.map((a) => `${a} 0 R`).join(' ')}]` : '') + ' >>');
  });

  set(pagesRoot, `<< /Type /Pages /Count ${doc.pages.length} /Kids [${pageNums.map((n) => `${n} 0 R`).join(' ')}] >>`);

  let catalogBody = `<< /Type /Catalog /Pages ${pagesRoot} 0 R`;

  // Outline
  if (doc.outline?.length) {
    const root = reserve();
    const build = (items, parent) => {
      const nums = items.map(() => reserve());
      let total = 0;
      items.forEach((item, i) => {
        let body = `<< /Title (${esc(item.title)}) /Parent ${parent} 0 R`;
        if (i > 0) body += ` /Prev ${nums[i - 1]} 0 R`;
        if (i < items.length - 1) body += ` /Next ${nums[i + 1]} 0 R`;
        if (item.page !== undefined || item.name !== undefined) body += ` /Dest ${destOf(item)}`;
        total += 1;
        if (item.children?.length) {
          const sub = build(item.children, nums[i]);
          body += ` /First ${sub.first} 0 R /Last ${sub.last} 0 R /Count ${sub.total}`;
          total += sub.total;
        }
        set(nums[i], body + ' >>');
      });
      return { first: nums[0], last: nums[nums.length - 1], total };
    };
    const top = build(doc.outline, root);
    set(root, `<< /Type /Outlines /First ${top.first} 0 R /Last ${top.last} 0 R /Count ${top.total} >>`);
    catalogBody += ` /Outlines ${root} 0 R /PageMode /UseOutlines`;
  }

  // Named destinations
  const named = doc.pages
    .map((page, i) => (page.name !== undefined ? [page.name, i] : null))
    .filter(Boolean)
    .sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (named.length) {
    const entries = named.map(([name, i]) => `(${esc(name)}) [${pageNums[i]} 0 R /Fit]`).join(' ');
    catalogBody += ` /Names << /Dests << /Names [${entries}] >> >>`;
  }

  // Page labels: one prefix-only range per page, as beamer writes them.
  if (doc.labels !== false && doc.pages.some((p) => p.label !== undefined)) {
    const nums = doc.pages.map((p, i) => `${i} << /P (${esc(p.label ?? String(i + 1))}) >>`).join(' ');
    catalogBody += ` /PageLabels << /Nums [${nums}] >>`;
  }

  set(catalog, catalogBody + ' >>');
  const meta = doc.meta ?? {};
  const info = doc.title !== undefined
    ? add(`<< /Title (${esc(doc.title)}) /Producer (${esc(meta.producer ?? 'sectile fixtures')})` +
      (meta.created ? ` /CreationDate (${esc(meta.created)})` : '') +
      (meta.subject ? ` /Subject (${esc(meta.subject)})` : '') +
      (meta.keywords ? ` /Keywords (${esc(meta.keywords)})` : '') +
      Object.entries(meta.custom ?? {}).map(([key, value]) => ` /${key} (${esc(value)})`).join('') + ' >>')
    : null;

  let out = '%PDF-1.5\n';
  const offsets = [];
  objs.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R` + (info ? ` /Info ${info} 0 R` : '') +
    (meta.id ? ` /ID [<${meta.id}> <${meta.id}>]` : '') + ' >>\n';
  out += `startxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
