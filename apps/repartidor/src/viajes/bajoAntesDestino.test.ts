import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEXTOS_VIAJE } from './textos';

/**
 * C-VIAJE-DESTINO-TOLERANTE en Driver (6 dic 2026, decisión de Gerencia) — todos los países. Lejos
 * del destino, «Terminar» daba un error y el conductor quedaba trabado (mala señal o pasajero que se
 * bajó antes). Ahora la app manda «preguntar», y si el servidor responde con el campo
 * «confirmar_fuera_destino» abre la pregunta; con el sí, termina con «confirmado». En ROJO antes del
 * cambio: no existían ni el campo, ni la hoja, ni los textos.
 */
describe('C-VIAJE-DESTINO-TOLERANTE · terminar lejos del destino pregunta, no da error', () => {
  const v = readFileSync(join(import.meta.dirname, 'ViajeActivo.tsx'), 'utf8');
  it('el viaje se termina pidiendo la pregunta, y el envío sigue con su PIN', () => {
    expect(v).toMatch(/esEnvio \? \{ pinEntrega \} : \{ fueraDestino: 'preguntar' \}/);
  });
  it('el campo del servidor abre la hoja en vez de mostrar un error', () => {
    expect(v).toMatch(
      /x\.campo === 'confirmar_fuera_destino'[\s\S]{0,80}setPreguntaBajoAntes\(true\)/,
    );
    expect(v).toMatch(/testID="hoja-bajo-antes"/);
  });
  it('con el sí (deslizando) termina confirmado; con el no, solo cierra la hoja', () => {
    expect(v).toMatch(/<Deslizador[\s\S]{0,120}testID="bajo-antes-si"/);
    const si = v.slice(v.indexOf('testID="bajo-antes-si"'), v.indexOf('testID="bajo-antes-no"'));
    expect(si).toMatch(/paso\('terminar', \{ fueraDestino: 'confirmado' \}, 'terminado'\)/);
    const no = v.slice(v.indexOf('testID="bajo-antes-no"'), v.indexOf('</HojaDriver>'));
    expect(no).not.toMatch(/paso\(/);
  });
  it('los textos existen en español y en inglés y dicen que el precio no cambia', () => {
    expect(TEXTOS_VIAJE.es.activo.bajoAntes.titulo).toBe('¿El pasajero se bajó antes del destino?');
    expect(TEXTOS_VIAJE.es.activo.bajoAntes.texto).toMatch(/precio no cambia/);
    expect(TEXTOS_VIAJE.en.activo.bajoAntes.texto).toMatch(/fare doesn’t change/);
  });
});
