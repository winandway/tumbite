import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-FILA-PERFIL-CABE (30 nov 2026, orden de Richard por Gerencia) — todos los países. En «Mis datos y
 * vehículo» de Divoox Driver, un renglón con detalle largo («Clientes fijos») sacaba su flecha fuera
 * de la tarjeta a 375 px: la columna del texto no tenía tope de ancho. Ahora el texto se parte en
 * renglones y la flecha queda siempre adentro.
 */
describe('C-FILA-PERFIL-CABE · el renglón del perfil nunca saca su flecha', () => {
  const s = readFileSync(join(import.meta.dirname, 'Inicio.tsx'), 'utf8');
  const inicio = s.indexOf('const fila = (nombre: string, alTocar');
  const fila = s.slice(inicio, s.indexOf('</Pressable>', inicio));
  it('la columna del texto se encoge y la flecha no', () => {
    expect(inicio).toBeGreaterThan(0);
    expect(fila).toMatch(/<View style=\{\{ flex: 1, minWidth: 0, paddingRight: 8 \}\}>/);
    expect(fila).toMatch(/flexShrink: 0/);
  });
});

/**
 * C-ENLACE-MI-EQUIPO: «Mi equipo» abierto por el enlace directo o por el aviso «alguien entró con tu
 * código» queda bajo la pestaña Cuenta (la barra la marca y «‹» vuelve a Cuenta), igual que si se
 * llegó tocando.
 */
describe('C-ENLACE-MI-EQUIPO · «Mi equipo» por enlace o aviso queda bajo Cuenta', () => {
  const s = readFileSync(join(import.meta.dirname, 'Inicio.tsx'), 'utf8');
  it('las dos entradas marcan la pestaña Cuenta', () => {
    expect(s).toMatch(
      /pantallaDeEnlaceDriver\(enlaceEntrante\) === 'miEquipo'\) \{\s*setUltimaPestana\('cuenta'\);\s*setVista\('miEquipo'\);/,
    );
    expect(s).toMatch(
      /d\.tipo === 'equipo_nuevo' \|\| d\.tipo === 'linea_solicitud'\) \{\s*setUltimaPestana\('cuenta'\);\s*setVista\('miEquipo'\);/,
    );
  });
});
