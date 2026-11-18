const log = (m) => { document.getElementById('log').textContent += m + '\n'; console.log(m); };
const u = (p) => new URL(p, import.meta.url).href;
const step = async (name, fn) => {
  try { log(`OK   ${name}: ${await fn()}`); } catch (e) { log(`FAIL ${name}: ${e && e.message || e}`); }
};
const workerPing = (url) => new Promise((resolve, reject) => {
  const w = new Worker(url, { type: 'module' });
  w.onmessage = (e) => resolve(e.data);
  w.onerror = (e) => reject(new Error('worker error event ' + (e.message || '')));
  w.postMessage('ping');
  setTimeout(() => reject(new Error('timeout')), 5000);
});
log('app.js loaded from ' + import.meta.url);
await step('import ./lib.mjs', async () => (await import('./lib.mjs')).hello());
await step('module worker ./worker.js', () => workerPing(u('./worker.js')));
await step('module worker ./worker2.mjs', () => workerPing(u('./worker2.mjs')));
await step('fetch range deck.pdf', async () => {
  const r = await fetch(u('./deck.pdf'), { headers: { Range: 'bytes=0-1023' } });
  return `${r.status} content-range=${r.headers.get('content-range')} len=${(await r.arrayBuffer()).byteLength}`;
});
await step('wasm instantiateStreaming', async () => {
  const m = await WebAssembly.compileStreaming(fetch(u('./wasm/qcms_bg.wasm')));
  return 'compiled, exports=' + WebAssembly.Module.exports(m).length;
});
await step('wasm via arrayBuffer', async () => {
  const m = await WebAssembly.compile(await (await fetch(u('./wasm/qcms_bg.wasm'))).arrayBuffer());
  return 'compiled, exports=' + WebAssembly.Module.exports(m).length;
});
await step('fetch json', async () => JSON.stringify(await (await fetch(u('./sub/data.json'))).json()));
await step('import ./build/pdf.mjs', async () => 'version ' + (await import('./build/pdf.mjs')).version);

const render = async (pdfjs, workerSrc, canvasId) => {
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
  const task = pdfjs.getDocument({
    url: u('./deck.pdf'), rangeChunkSize: 65536, disableAutoFetch: true, disableStream: true,
    cMapUrl: u('./cmaps/'), cMapPacked: true, standardFontDataUrl: u('./standard_fonts/'), wasmUrl: u('./wasm/'),
  });
  const doc = await task.promise;
  const page = await doc.getPage(doc.numPages - 5);
  const viewport = page.getViewport({ scale: 1 });
  const canvas = document.getElementById(canvasId);
  canvas.width = viewport.width; canvas.height = viewport.height;
  await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise;
  const text = (await page.getTextContent()).items.map((i) => i.str).join(' ').slice(0, 60);
  const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let nonblank = 0; for (let i = 0; i < px.length; i += 4) if (px[i + 3] && (px[i] < 250 || px[i + 1] < 250 || px[i + 2] < 250)) nonblank++;
  await task.destroy();
  return `pages=${doc.numPages} rendered ${canvas.width}x${canvas.height} nonblankpx=${nonblank} text="${text}"`;
};
await step('pdf.js all-.js build (build/pdf.js + build/pdf.worker.js)', async () =>
  render(await import('./build/pdf.js'), u('./build/pdf.worker.js'), 'c1'));
await step('pdf.js main .js + worker .mjs (build/pdf.worker.mjs)', async () =>
  render(await import('./build/pdf.js'), u('./build/pdf.worker.mjs'), 'c2'));
log('DONE');
