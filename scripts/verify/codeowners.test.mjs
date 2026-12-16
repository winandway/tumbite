// C-RIESGO-ALTO-CODEOWNERS (16 dic 2026): las rutas de riesgo alto (dinero, seguridad, flujos de GitHub,
// migraciones) tienen dueño en .github/CODEOWNERS y lo demás NO (entra por la cola sin esperar a nadie).
// Vista en ROJO: sin el archivo, ninguna ruta de dinero pedía la aprobación de Richard.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const ARCHIVO = `${RAIZ}.github/CODEOWNERS`;

/** Patrón de CODEOWNERS (estilo .gitignore, anclado con «/») a expresión regular. */
export function aRegex(patron) {
  let p = patron.replace(/^\//, '');
  const carpeta = p.endsWith('/');
  if (carpeta) p = p.slice(0, -1);
  const re = p
    .split('**/')
    .map((parte) =>
      parte
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '[^/]*')
        .replace(/\?/g, '[^/]'),
    )
    .join('(?:.*/)?');
  // eslint-disable-next-line security/detect-non-literal-regexp -- patrones fijos de .github/CODEOWNERS
  return new RegExp(`^${re}${carpeta ? '/.*' : '(?:/.*)?'}$`);
}

const reglas = () =>
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- archivo fijo del repositorio
  readFileSync(ARCHIVO, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const [patron, ...duenos] = l.split(/\s+/);
      return { re: aRegex(patron), duenos };
    });
const dueno = (ruta) => {
  let d = [];
  for (const r of reglas()) if (r.re.test(ruta)) d = r.duenos;
  return d;
};

describe('C-RIESGO-ALTO-CODEOWNERS', () => {
  it('existe y solo nombra a Richard', () => {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- archivo fijo del repositorio
    expect(existsSync(ARCHIVO)).toBe(true);
    for (const r of reglas()) expect(r.duenos).toEqual(['@winandway']);
  });
  it('las rutas de riesgo alto piden su aprobación', () => {
    for (const ruta of [
      '.github/workflows/publicar.yml',
      '.github/reglas/main-solo-verde.json',
      '.github/CODEOWNERS',
      'schema.sql',
      'apps/servidor/src/migraciones/fase1.ts',
      'apps/servidor/src/esquemaDinero.ts',
      'apps/servidor/src/stripe.ts',
      'apps/servidor/src/rutas/stripeAvisos.ts',
      'apps/servidor/src/retiros.ts',
      'apps/servidor/src/internacional/pagoComida.ts',
      'apps/servidor/src/finanzas/billetera.ts',
      'apps/servidor/src/rutas/saldoConductores.ts',
      'apps/servidor/src/saludComisionComercios.ts',
      'apps/servidor/src/conciliacion.ts',
      'apps/servidor/src/reembolsoStripe.ts',
      'packages/compartido/src/dinero.ts',
      'apps/servidor/src/sesion.ts',
      'apps/servidor/src/seguridad.ts',
      'apps/servidor/src/rutas/permisosGerente.ts',
      '.gitleaks.toml',
      'scripts/verify/prepush-ligero.mjs',
      'apps/servidor/wrangler.jsonc',
    ])
      expect(dueno(ruta), ruta).toEqual(['@winandway']);
  });
  it('lo de todos los días entra sin esperar a nadie', () => {
    for (const ruta of [
      'apps/panel/src/sitio/docs/guias.ts',
      'apps/repartidor/src/pantallas/Inicio.tsx',
      'apps/servidor/src/rutas/fotos.ts',
      'docs/candados/C-UNO.md',
      'CANDADOS.md',
      'apps/servidor/src/novedades/novedad-2026-12-16-algo.ts',
      'e2e/recorrido/docsLupaBuscador.spec.ts',
    ])
      expect(dueno(ruta), ruta).toEqual([]);
  });
});
