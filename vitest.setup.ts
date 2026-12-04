import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
// C-BUSCADOR-INSTANTANEO: la memoria de búsquedas del superadmin no pasa de una prueba a otra.
import { olvidarTodasLasBusquedas } from './apps/panel/src/panel/memoriaBusqueda';
import { olvidarFotos } from './apps/panel/src/panel/fotosEnMemoria';

// C-FOTO-RAPIDA (4 dic 2026): las fotos de la verificación se piden con fetch y se reusan en memoria
// para no bajarlas dos veces. En las pruebas, esa descarga devuelve una imagen de mentira; cualquier
// otra dirección sigue usando el fetch de verdad.
const fetchDeVerdad = globalThis.fetch;
globalThis.fetch = ((entrada: RequestInfo | URL, init?: RequestInit) => {
  const url =
    typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
  if (url.includes('/datos/admin/kyc/') && url.includes('/foto/')) {
    return Promise.resolve(
      new Response(new Blob(['foto'], { type: 'image/jpeg' }), { status: 200 }),
    );
  }
  return fetchDeVerdad(entrada, init);
}) as typeof fetch;

afterEach(() => {
  cleanup();
  olvidarTodasLasBusquedas();
  olvidarFotos();
});
