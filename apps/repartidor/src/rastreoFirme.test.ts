import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  VIEJAS_PARA_DESCONFIAR,
  esLecturaVieja,
  marcarRecibida,
  paraEnviarUbicacion,
  cuerpoUbicacion,
  LECTURA_VIEJA_MS,
} from '@tumbite/compartido';

/**
 * Auditoría del 25 dic 2026 (todos los países · Driver Android): cuatro caminos por los que la app,
 * por sí sola, dejaba al conductor «conectado» sin ubicación. Cada prueba estuvo en rojo antes.
 */
const fondo = readFileSync(join(__dirname, 'ubicacionFondo.ts'), 'utf8');
const sesion = readFileSync(join(__dirname, '../../../packages/movil/src/sesion.tsx'), 'utf8');
const trozo = (desde: string, hasta: string) => {
  const i = fondo.indexOf(desde);
  expect(i).toBeGreaterThan(-1);
  return fondo.slice(i, fondo.indexOf(hasta, i + desde.length));
};

describe('C-SESION-ILEGIBLE-NO-APAGA', () => {
  it('la sesión se lee distinguiendo «no hay» de «no se pudo leer»', () => {
    expect(sesion).toMatch(/export async function leerTokenConEstado\(\)/);
    expect(sesion).toMatch(/catch \{\s*return \{ token: null, ilegible: true \};/);
  });

  it('el envío no detiene el rastreo cuando el llavero no se pudo leer', () => {
    const envio = trozo('export async function enviarUbicacionConCola', 'const cabeceras');
    expect(envio).not.toContain('leerTokenGuardado()');
    const ilegible = envio.indexOf('if (ilegible)');
    const detener = envio.indexOf('detenerUbicacionFondo()');
    expect(ilegible).toBeGreaterThan(-1);
    expect(detener).toBeGreaterThan(ilegible);
    expect(envio.slice(ilegible, detener)).toContain('return fallo(cuerpo, pendientes);');
  });

  it('al arrancar, un llavero ilegible no deja el modo en «apagado» ni lo recuerda', () => {
    const modo = trozo('async function modoAlArrancar', 'TaskManager.defineTask');
    expect(modo).toMatch(
      /if \(sesion\.ilegible\) return modoGuardadoAlArrancar\(guardado, true\);\s*modoActual =/,
    );
  });
});

describe('C-ARRANQUE-NO-APAGA', () => {
  const inicio = trozo('async function iniciarInterno', '\n/**');
  it('justo antes de detener se vuelve a mirar que la app esté delante', () => {
    const mirar = inicio.lastIndexOf(
      "AppState.currentState !== 'active'",
      inicio.indexOf('stopLocationUpdatesAsync'),
    );
    const detener = inicio.indexOf('await Location.stopLocationUpdatesAsync(TAREA_UBICACION);');
    expect(mirar).toBeGreaterThan(-1);
    const entre = inicio.slice(mirar, detener);
    expect(entre).toContain('reintentarDelante(textos);');
    expect(entre).toContain('return true;');
    expect(entre).not.toContain('await ');
  });

  it('un solo arranque a la vez y, si falla detrás, se reintenta al volver', () => {
    const entrada = trozo('export function iniciarUbicacionFondo', 'const reintentarDelante');
    expect(entrada).toMatch(/if \(iniciando\) \{[^}]*return iniciando;\s*\}/);
    expect(entrada.indexOf('return iniciando;')).toBeLessThan(
      entrada.indexOf('iniciarInterno(textos, recuperacion)'),
    );
    expect(entrada).toMatch(
      /iniciando = iniciarInterno\(textos, recuperacion\)[\s\S]*\.finally\(terminarArranque\);/,
    );
    expect(fondo).toMatch(/function terminarArranque\(\) \{\s*iniciando = null;/);
    expect(inicio).toMatch(/catch \(e\) \{[\s\S]*reintentarDelante\(textos\);[\s\S]*return false;/);
  });
});

describe('C-LECTURA-VIEJA-NO-ES-ENVIO', () => {
  it('reconoce la respuesta «llegó vieja» del servidor', () => {
    expect(esLecturaVieja({ ok: true, lecturaVieja: true })).toBe(true);
    expect(esLecturaVieja({ ok: true })).toBe(false);
    expect(esLecturaVieja(null)).toBe(false);
  });

  it('con el reloj del teléfono adelantado, la lectura parece vieja; con la marca de recepción, no', () => {
    const ahora = 1_800_000_000_000;
    const lectura = {
      timestamp: ahora - 3 * 60_000, // la hora del GPS: el teléfono va tres minutos adelantado
      coords: { latitude: 8.3, longitude: -62.7, accuracy: 10 },
    };
    const normal = paraEnviarUbicacion(cuerpoUbicacion(marcarRecibida(lectura, ahora)), ahora);
    expect(normal.edadMs).toBeGreaterThan(LECTURA_VIEJA_MS);
    const corregida = paraEnviarUbicacion(
      cuerpoUbicacion(marcarRecibida(lectura, ahora, true)),
      ahora,
    );
    expect(corregida.edadMs).toBe(0);
  });

  it('una respuesta «vieja» no cuenta como envío y a la tercera se desconfía del reloj', () => {
    expect(VIEJAS_PARA_DESCONFIAR).toBe(3);
    const ok = trozo('} else if (r.ok) {', 'mandarFilaDePasos(token);');
    expect(ok).toMatch(
      /if \(esLecturaVieja\(datos\)\) viejasSeguidas \+= pedida && !pendientes \? 1 : 0;\s*else \{\s*viejasSeguidas = 0;\s*if \(guardado\) \{\s*ultimoEnvio = /,
    );
    expect(fondo).toContain('guardado: recibido && acuse?.guardado === true');
    expect(fondo).toContain('const datos: unknown = await r.json().catch(() => null);');
    expect(fondo).toMatch(/marcarRecibida\(l, Date\.now\(\), relojIncompatible\(\)\)/);
    // La tarea de fondo y la pantalla abierta usan la misma marca.
    expect(fondo).toContain('marcarLectura(fresca ?? ultima)');
    const pantalla = readFileSync(join(__dirname, 'Inicio.tsx'), 'utf8');
    expect(pantalla).not.toContain('marcarRecibida(');
    expect(pantalla).toContain('marcarLectura(');
  });
});

describe('C-COLA-NO-SE-TRANCA', () => {
  it('un lote rechazado por formato o tamaño se suelta', () => {
    const lote = trozo('async function enviarLote', 'export async function vaciarColaGps');
    expect(lote).toMatch(/r\.status === 400 \|\|\s*r\.status === 413\s*\) \{\s*lote\.soltar\(\);/);
  });
});
