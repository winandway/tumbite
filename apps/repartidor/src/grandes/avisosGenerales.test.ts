import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-AVISOS-GENERALES (13 dic 2026) — todos los países. Los avisos que manda Divoox a los
 * conductores se ven en «Avisos» de Driver (iOS, Android y web): título, texto entero, foto y un botón
 * que abre su pantalla. Tocar el aviso en el celular abre «Avisos» con ese aviso abierto, y abrirlo
 * cuenta para «cuántos lo abrieron» del panel.
 */
const RAIZ = join(import.meta.dirname, '..', '..', '..', '..');
const leer = (r: string) => readFileSync(join(RAIZ, r), 'utf8');

describe('C-AVISOS-GENERALES · Driver', () => {
  const avisos = leer('apps/repartidor/src/grandes/Avisos.tsx');
  const inicio = leer('apps/repartidor/src/Inicio.tsx');

  it('la bandeja dibuja el aviso general y marca abierto al abrirlo', () => {
    expect(avisos).toMatch(/a\.tipo === 'aviso_general' && a\.general/);
    expect(avisos).toMatch(
      /\/datos\/repartidor\/avisos-generales\/\$\{encodeURIComponent\(id\)\}\/abierto/,
    );
    // Se marca al tocarlo y cuando llega abierto desde el celular, una sola vez.
    expect(avisos).toMatch(/if \(!esteAbierto\) marcarAbierto\(g\.id\)/);
    expect(avisos).toMatch(/if \(abrir\) marcarAbierto\(abrir\)/);
    expect(avisos).toMatch(/if \(yaMarcados\.current\.has\(id\)\) return;/);
    expect(avisos).toMatch(/destinoBotonAviso\(g\.boton\)/);
    expect(avisos).toMatch(/testID="aviso-general-boton"/);
    // Sigue marcando la campana como vista al abrir (C-CAMPANA-SE-VACIA).
    expect(avisos).toMatch(/marcarCampanaVista\(api, 'repartidor', r\.avisos\)/);
  });

  it('el toque en el celular abre «Avisos» con ese aviso y el botón lleva a su pantalla', () => {
    expect(inicio).toMatch(
      /d\.tipo === 'aviso_general' && typeof d\.avisoId === 'string'\) \{\s*setAvisoGeneralDelToque\(d\.avisoId\);\s*setVista\('avisos'\);/,
    );
    expect(inicio).toMatch(/abrir=\{avisoGeneralDelToque\}\s*alBoton=\{irDesdeAviso\}/);
    expect(inicio).toMatch(/destino === 'billetera'\) return verBilletera\(\)/);
    expect(inicio).toMatch(/destino === 'papeles'\) return abrirPapeles\('inicio'\)/);
  });
});
