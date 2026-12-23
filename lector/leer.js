/* global window, URL, location, document, setTimeout, clearTimeout */
// Se carga al adjuntar. El motor, el diccionario y la imagen permanecen en el dispositivo.
window.leerPagoLocal = async function (imagen) {
  const base = new URL('/lector/', location.origin).href;
  if (!window.Tesseract)
    await new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = base + 'tesseract.min.js';
      s.onload = ok;
      s.onerror = fail;
      document.head.appendChild(s);
    });
  let worker,
    timer,
    vencido = false;
  try {
    return await Promise.race([
      new Promise((_, fail) => {
        timer = setTimeout(() => {
          vencido = true;
          fail(new Error('timeout'));
        }, 18000);
      }),
      (async () => {
        worker = await window.Tesseract.createWorker('eng', 1, {
          workerPath: base + 'worker.min.js',
          workerBlobURL: false,
          corePath: base + 'tesseract-core-lstm.wasm.js',
          langPath: base.slice(0, -1),
          cacheMethod: 'none',
        });
        if (vencido) {
          await worker.terminate();
          return '';
        }
        await worker.setParameters({ tessedit_pageseg_mode: '6' });
        const r = await worker.recognize(imagen);
        return r.data.text.slice(0, 8000);
      })(),
    ]);
  } finally {
    clearTimeout(timer);
    if (worker) await worker.terminate();
  }
};
