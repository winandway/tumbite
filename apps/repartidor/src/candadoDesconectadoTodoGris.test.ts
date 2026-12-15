import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-DESCONECTADO-TODO-GRIS (14 dic 2026, diseño elegido por Richard). Desconectado, el Inicio de Driver
 * no tiene ni un verde: la píldora de hoy, la racha, «Grupo», el punto del estado, la meta, el deslizador
 * y el mapa (apagado, con un velo gris) pasan a gris. Así se ve de un vistazo que no está recibiendo
 * ofertas. La prueba en navegador (e2e/recorrido/inicioMapaProtagonista.spec.ts) mide los colores.
 */
const leer = (r: string) => readFileSync(join(__dirname, r), 'utf8');
const inicio = leer('Inicio.tsx');
const kit = readFileSync(join(__dirname, '../../../packages/movil/src/driverKit.tsx'), 'utf8');
const desl = readFileSync(join(__dirname, '../../../packages/movil/src/Deslizador.tsx'), 'utf8');
const panel = leer('servicios/PanelServicios.tsx');
const pieza = (nombre: string) =>
  kit.slice(kit.indexOf(`export function ${nombre}`)).slice(0, 4000);

describe('C-DESCONECTADO-TODO-GRIS', () => {
  it('el Inicio sabe cuándo está apagado y se lo pasa a cada pieza', () => {
    expect(inicio).toContain('const apagado = !estado?.conectado;');
    for (const p of ['<PildoraHoyDriver', '<BotonGrupoDriver', '<MetaDelDiaDriver'])
      expect(inicio.slice(inicio.indexOf(p)).slice(0, 1600), p).toContain('apagado={apagado}');
    expect(inicio).toMatch(/apagado=\{apagado \|\| racha === 0\}/);
  });
  it('el mapa apagado: velo gris y sin zonas ni ofertas verdes', () => {
    expect(inicio).toContain('testID="inicio-mapa-velo"');
    expect(inicio).toMatch(/zonasDemanda=\{apagado \? \[\] : zonasDemanda\}/);
    expect(kit).toMatch(/velo: 'rgba\(120,130,142,0\.38\)'/);
  });
  it('cada pieza pasa a gris apagada', () => {
    expect(pieza('PildoraHoyDriver')).toMatch(/apagado \? DI\.grisPildora : DI\.azul/);
    expect(pieza('PildoraHoyDriver')).toMatch(/apagado \? DI\.grisCifra : DI\.verdeClaro/);
    expect(pieza('ChipRachaDriver')).toMatch(/apagado \? DI\.gris : DI\.ambar/);
    expect(pieza('BotonGrupoDriver')).toMatch(/apagado \? DI\.gris : DI\.verde/);
    expect(pieza('MetaDelDiaDriver')).toMatch(/apagado \? DI\.grisTexto : DI\.verde/);
    expect(pieza('MetaDelDiaDriver')).toMatch(/apagado \? DI\.gris : DI\.verde/);
    expect(kit).toMatch(/backgroundColor: vivo \? DI\.verde : DI\.gris/);
  });
  it('el deslizador de conectarse es gris con su perilla de encender', () => {
    expect(panel).toMatch(/tono="apagado"/);
    expect(desl).toMatch(/gris: '#e3e7ec'/);
    expect(desl).toMatch(/encendido \? COLOR_CONEXION\.verde : COLOR_CONEXION\.gris/);
  });
});
