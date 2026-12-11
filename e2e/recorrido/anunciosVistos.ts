import type { BrowserContext } from '@playwright/test';

/**
 * C-ANUNCIO-INTERNO (9 dic 2026): el anuncio interno del día (la ventana que sale al abrir Driver, la
 * app del cliente o la portada) taparía los botones que tocan los recorridos. En el arnés cuenta como
 * ya visto hoy (la marca `divoox:anuncio-interno:<id>` del celular o navegador), como la pregunta del
 * lugar. La prueba que lo mira de verdad (capturas de Docs) pone `globalThis.__anuncioInternoDeVerdad
 * = true` en su contexto.
 */
export async function anunciosVistos(c: BrowserContext) {
  await c.addInitScript(() => {
    const leer = Storage.prototype.getItem;
    Storage.prototype.getItem = function (this: Storage, k: string) {
      const v = leer.call(this, k);
      const deVerdad = (globalThis as { __anuncioInternoDeVerdad?: boolean })
        .__anuncioInternoDeVerdad;
      if (v === null && !deVerdad && k.startsWith('divoox:anuncio-interno:')) {
        const d = new Date();
        const dos = (n: number) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
      }
      return v;
    };
  });
}
