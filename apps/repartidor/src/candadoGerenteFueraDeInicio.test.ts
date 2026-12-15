import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-GERENTE-FUERA-DE-INICIO y C-INICIO-MAPA-PROTAGONISTA (14 dic 2026, diseño elegido por Richard:
 * «Ese me gusta más, de hecho, está más llamativo»; como Uber Driver, DiDi Conductor y Bolt Driver).
 * El Inicio de Driver ya no dibuja al Gerente de Zona (su nombre salía todo el día en una tarjeta que se
 * robaba la pantalla): vive en Cuenta › «Tu Gerente de Zona». El mapa va de borde a borde; arriba la
 * racha, la píldora azul de hoy con su ojo y las preferencias; sobre el mapa el escudo, «Grupo» y la
 * ubicación; abajo una hoja corta (estado, meta del día y el deslizador) que se sube con la rayita.
 */
const leer = (r: string) => readFileSync(join(__dirname, r), 'utf8');
const inicio = leer('Inicio.tsx');
const cuenta = leer('rediseno/CuentaDriver.tsx');
const kit = readFileSync(join(__dirname, '../../../packages/movil/src/driverKit.tsx'), 'utf8');
const panel = leer('servicios/PanelServicios.tsx');

describe('C-GERENTE-FUERA-DE-INICIO', () => {
  it('el Inicio no dibuja la tarjeta ni la ficha del Gerente', () => {
    expect(inicio).not.toMatch(/TarjetaGerenteInicio|GerenteBreve/);
    expect(leer('grandes/TuGerente.tsx')).not.toMatch(/export function TarjetaGerenteInicio/);
  });
  it('Cuenta tiene la fila «Tu Gerente de Zona» con su hoja', () => {
    expect(cuenta).toContain('testID="cuenta-tu-gerente"');
    expect(cuenta).toContain('testID="hoja-tu-gerente"');
    expect(cuenta).toContain('<GerenteBreve');
    expect(inicio).toMatch(/miGerente=\{miGerente\}/);
  });
});

describe('C-INICIO-MAPA-PROTAGONISTA', () => {
  it('arriba: la racha, la píldora azul de hoy con su ojo y las preferencias', () => {
    const arriba = inicio.slice(inicio.indexOf('testID="inicio-arriba"'));
    const iRacha = arriba.indexOf('<ChipRachaDriver');
    const iHoy = arriba.indexOf('<PildoraHoyDriver');
    const iPref = arriba.indexOf('testID="boton-modo-destino"');
    expect(iRacha).toBeGreaterThan(0);
    expect(iHoy).toBeGreaterThan(iRacha);
    expect(iPref).toBeGreaterThan(iHoy);
    expect(kit).toMatch(/azul: '#1d3c5a'/);
    expect(kit).toContain("'eye-off-outline' : 'eye-outline'");
  });
  it('sobre el mapa: el escudo, «Grupo» y la ubicación', () => {
    const sobre = inicio.slice(inicio.indexOf('testID="inicio-sobre-mapa"'));
    const iEscudo = sobre.indexOf('testID="escudo-seguridad"');
    const iGrupo = sobre.indexOf('<BotonGrupoDriver');
    const iUbic = sobre.indexOf('testID="inicio-centrar-mapa"');
    expect(iEscudo).toBeGreaterThan(0);
    expect(iGrupo).toBeGreaterThan(iEscudo);
    expect(iUbic).toBeGreaterThan(iGrupo);
    // La ubicación vuelve a centrar el mapa en el conductor.
    expect(inicio).toMatch(/key=\{`mapa-\$\{centrarMapa\}`\}/);
  });
  it('abajo, una hoja corta: el estado, la meta del día y el deslizador', () => {
    const corta = panel.slice(panel.indexOf('testID="inicio-hoja-corta"'));
    const fin = corta.indexOf('{resumen}');
    const bloque = corta.slice(0, fin);
    expect(bloque).toContain('<TarjetaEstado');
    expect(bloque).toContain('{meta}');
    expect(bloque).toContain('testID="conectarme"');
    expect(bloque).toContain('testID="desconectarme"');
    expect(bloque.indexOf('{meta}')).toBeLessThan(bloque.indexOf('testID="conectarme"'));
    // La hoja se pliega justo debajo del deslizador (medido), y se sube con la rayita.
    const hoja = inicio.slice(inicio.indexOf('testID="hoja-inicio"'));
    expect(hoja.slice(0, 600)).toMatch(/altoPlegado=/);
    expect(hoja.slice(0, 600)).toContain('corteHoja');
    expect(kit).toMatch(/maxHeight: plegada \? altoPlegado : altoMaximo/);
    expect(kit).toContain('PanResponder.create');
  });
  it('conectado: el deslizador verde vivo, letras negras en negrita y el brillo que lo recorre', () => {
    const d = readFileSync(join(__dirname, '../../../packages/movil/src/Deslizador.tsx'), 'utf8');
    expect(d).toMatch(/verde: '#22c55e'/);
    const encendido = d.slice(d.indexOf("props.tono === 'encendido' || props.tono === 'apagado'"));
    expect(encendido).toContain("fontWeight: encendido ? '700' : '600'");
    expect(encendido).toContain("color: encendido ? '#000000'");
    expect(encendido).toContain('-brillo');
    expect(panel).toMatch(/tono="encendido"/);
  });
  it('la racha sale del servidor y la meta la pone el conductor', () => {
    expect(inicio).toContain("'x-desfase'");
    // La dirección del estado no cambia (las pruebas y las apps viejas la interceptan tal cual).
    expect(inicio).not.toMatch(/repartidor\/estado\?desfase/);
    expect(leer('piezas/MetaDelDia.tsx')).toContain('divoox.meta-dia.');
  });
});
