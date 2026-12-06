import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { crearApi } from '@tumbite/compartido';
import { llaveViva } from './llaveViva';

/**
 * C-TOQUE-CON-LLAVE-VIVA (6 dic 2026) — todos los países. En la vista previa de fase-camioneta el
 * recorrido de Comida se colgó 15 minutos: el corazón de favoritos se tocó mientras la sesión cargaba,
 * el toque se guardó (C-TOQUE-MIENTRAS-CARGA) y al hacerse usó la API de antes de la sesión. El PUT
 * salió SIN llave (las lecturas del mismo instante sí la llevaban) y el servidor dijo 401.
 */
function apiQueAnota(token: () => string | null) {
  const llaves: (string | null)[] = [];
  const api = crearApi({
    base: 'https://ejemplo.invalid',
    token,
    fetch: async (_u, init) => {
      const h = (init?.headers ?? {}) as Record<string, string>;
      llaves.push(h.authorization ?? null);
      return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  return { api, llaves };
}

describe('C-TOQUE-CON-LLAVE-VIVA · una acción guardada manda la llave de ahora', () => {
  it('la API creada ANTES de llegar la sesión manda la llave que llegó después', async () => {
    const llave = llaveViva();
    // La API de cuando la sesión todavía cargaba (lo que guardó el toque pendiente).
    const { api, llaves } = apiQueAnota(llave.leer);
    llave.poner('llave-de-la-sesion');
    await api.pedir('PUT', '/datos/favoritos/r1');
    expect(llaves).toEqual(['Bearer llave-de-la-sesion']);
    // Al cerrar sesión, la misma API deja de mandarla.
    llave.poner(null);
    await api.pedir('GET', '/datos/favoritos');
    expect(llaves.at(-1)).toBeNull();
  });

  it('la sesión de las apps crea sus API con la llave viva (no con la llave fija del momento)', () => {
    const s = readFileSync(join(import.meta.dirname, 'sesion.tsx'), 'utf8');
    expect(s).toContain('const llave = useMemo(() => llaveViva(), []);');
    expect(s).toContain('llave.poner(token);');
    expect(s).toContain('token: llave.leer,');
    expect(s).not.toContain('token: () => token,');
  });
});
