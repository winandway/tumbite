import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-UBICACION-RESPONDE (30 dic 2026) — todos los países, app Divoox. Quien toca «Usar mi ubicación»
 * siempre recibe respuesta. Las pantallas piden la ubicación a mano por `useUbicacionAMano` (avisa y
 * abre los ajustes) o por una pieza que ya lo dice.
 */
const leer = (f: string) => readFileSync(join(__dirname, f), 'utf8');
/** Ya contestan por su cuenta, o el que las llama contesta. */
const CON_SU_AVISO = new Map([
  ['useUbicacionAMano.tsx', 'la pieza'],
  ['ubicacion.ts', 'la función y el detector de ciudad: el selector de lugar dice que no se pudo'],
  ['PuntoExacto.tsx', 'dice sinPermiso o sinSenal y abre los ajustes'],
  ['PuntoExacto.web.tsx', 'dice sinPermiso'],
  ['centroMapa.ts', 'ElegirEnMapa dice por qué y abre los ajustes'],
  ['inicio/ElegirDireccion.tsx', 'abre el mapa para marcar el punto a mano'],
]);

describe('C-UBICACION-RESPONDE', () => {
  it('ninguna pantalla pide la ubicación a mano en silencio', () => {
    const mudas = readdirSync(__dirname, { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.'))
      .map((f) => relative(__dirname, join(__dirname, f)))
      .filter((f) => !CON_SU_AVISO.has(f))
      .flatMap((f) =>
        leer(f)
          .split('\n')
          // El respaldo contra regalos inventados manda la ubicación con el pago: no es un botón.
          .filter((l) => l.includes('miUbicacion({ aMano: true })') && !l.includes('conQuienPide'))
          .map((l) => `${f}: ${l.trim()}`),
      );
    expect(mudas).toEqual([]);
  });

  it('pedir un viaje y cambiar la dirección de un pedido muestran el aviso', () => {
    for (const f of ['viajes/PedirMoto.tsx', 'app/order/[id].tsx']) {
      expect(leer(f)).toContain('useUbicacionAMano(idioma)');
      expect(leer(f)).toContain('.aviso}');
    }
  });

  it('al volver de los ajustes con el permiso dado, el aviso se quita', () => {
    const p = leer('useUbicacionAMano.tsx');
    expect(p).toContain("AppState.addEventListener('change'");
    expect(p).toMatch(/x === 'concedido'\) setEstado\(''\)/);
  });

  it('la pieza distingue sin permiso de sin señal y ofrece los ajustes', () => {
    const p = leer('useUbicacionAMano.tsx');
    expect(p).toContain("permiso === 'concedido' ? 'sinSenal'");
    expect(p).toMatch(/estado === 'bloqueado' && Platform\.OS !== 'web' \? <BotonAjustes/);
  });
});
