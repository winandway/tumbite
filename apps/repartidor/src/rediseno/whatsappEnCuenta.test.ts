import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { piezasZonaYSoporte } from './piezasZonaYSoporte';

/**
 * C-WHATSAPP-EN-CUENTA (16 dic 2026, orden de Richard por Gerencia) — todos los países · Driver.
 * Sus palabras: «yo no quiero quitar nada… quiero quitar de la pantalla principal… eso se iba para
 * cuenta». Todo lo de WhatsApp (el grupo de la zona con su bienvenida, quien atiende al conductor y los
 * Agentes Divoox cerca) sale del inicio y vive en Cuenta, en el bloque «Tu zona y soporte». Nada se
 * quita: solo cambia de lugar. Las pantallas son de React Native y no se dibujan aquí: se comprueba su
 * código y la regla de qué se muestra.
 */
const leer = (...p: string[]) => readFileSync(join(import.meta.dirname, '..', ...p), 'utf8');
const inicio = leer('Inicio.tsx');
const cuenta = leer('rediseno', 'CuentaDriver.tsx');
const bloque = leer('rediseno', 'ZonaYSoporte.tsx');

/** El trozo de Inicio.tsx que arma lo de arriba del inicio (sin conectar). */
const arribaDelInicio = () => {
  const desde = inicio.indexOf('const arribaSinFranja');
  expect(desde).toBeGreaterThan(0);
  const trozo = inicio.slice(desde, inicio.indexOf('\n  );', desde) + 4);
  // Sin comentarios: lo que cuenta es lo que se pinta.
  return trozo.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/^\s*\/\/.*$/gm, '');
};

/** Las condiciones `visible={…}` de la bienvenida del grupo en Inicio.tsx. */
const visibleDeLaBienvenida = () => {
  const desde = inicio.indexOf('<BienvenidaGrupoZona');
  expect(desde).toBeGreaterThan(0);
  return inicio.slice(desde, inicio.indexOf('/>', desde));
};

describe('C-WHATSAPP-EN-CUENTA: la pantalla principal de Driver queda sin WhatsApp', () => {
  it('el inicio ya no muestra la tarjeta de quien atiende (con su WhatsApp)', () => {
    expect(arribaDelInicio()).not.toMatch(/TarjetaGerente/);
    expect(inicio).not.toMatch(/<TarjetaGerenteInicio\b/);
  });

  it('la bienvenida del grupo sale en Cuenta, nunca encima del inicio', () => {
    const b = visibleDeLaBienvenida();
    expect(b).toContain("vista === 'cuenta'");
    expect(b).not.toContain("vista === 'inicio'");
    // Una hoja a la vez sigue igual: ni con viaje, ni con oferta, ni con otra hoja abierta.
    for (const c of ['!viajeActivo', '!ofertaViaje', '!ofertaComida', '!hojaSinAvisos.abierta'])
      expect(b).toContain(c);
  });

  it('el inicio no abre WhatsApp por su cuenta', () => {
    expect(arribaDelInicio()).not.toMatch(/whatsapp/i);
  });
});

describe('C-WHATSAPP-EN-CUENTA: Cuenta reúne las tres piezas en «Tu zona y soporte»', () => {
  it('Cuenta pinta el bloque arriba, antes de los papeles y después de «Mi equipo» del Gerente', () => {
    const cuerpo = cuenta.slice(cuenta.indexOf('export function CuentaDriver'));
    const lugar = cuerpo.indexOf('{zonaYSoporte}');
    expect(lugar).toBeGreaterThan(cuerpo.indexOf('testID="cuenta-lista-gerente"'));
    expect(lugar).toBeLessThan(cuerpo.indexOf('testID="cuenta-lista-trabajo"'));
    expect(inicio).toMatch(/zonaYSoporte=\{\s*<ZonaYSoporteDriver\b/);
  });

  it('«Mi equipo e invitaciones» va justo debajo del bloque, junto a los datos del Gerente', () => {
    const cuerpo = cuenta.slice(cuenta.indexOf('export function CuentaDriver'));
    const bloque = cuerpo.indexOf('{zonaYSoporte}');
    const equipo = cuerpo.indexOf('testID="cuenta-lista-equipo"');
    expect(equipo).toBeGreaterThan(bloque);
    expect(equipo).toBeLessThan(cuerpo.indexOf('testID="cuenta-lista-trabajo"'));
    expect(cuerpo.match(/testID="cuenta-mi-equipo"/g)).toHaveLength(2);
  });

  it('el bloque tiene su título en español y en inglés', () => {
    expect(bloque).toContain("titulo: 'Tu zona y soporte'");
    expect(bloque).toContain("titulo: 'Your zone and support'");
    expect(bloque).toContain('testID="cuenta-zona-soporte"');
  });

  it('el grupo, quien atiende y los agentes, con los mismos botones de antes', () => {
    expect(bloque).toContain('testID="ir-grupo-zona"');
    expect(bloque).toContain('abrirGrupoZona(');
    expect(bloque).toContain('<TarjetaGerenteCuenta');
    expect(bloque).toContain('<ListaAgentesCerca');
  });

  it('nada se quita: la billetera sigue con sus agentes y Mi equipo con todo el contacto', () => {
    expect(inicio).toContain('<AgentesCerca api={api} idioma={idioma} />');
    expect(inicio).toMatch(/<TuGerente\b/);
  });
});

describe('C-WHATSAPP-EN-CUENTA: qué se muestra en el bloque', () => {
  const gerente = (esUsted = false, cargo: 'zona' | 'operaciones' = 'zona') => ({
    tipo: 'gerente' as const,
    gerente: { esUsted, cargo },
  });

  it('sin grupo, sin Gerente y sin agentes, el bloque no aparece (nunca vacío)', () => {
    const p = piezasZonaYSoporte({ grupoUrl: null, miGerente: null, agentes: 0 });
    expect(p).toEqual({ grupo: false, gerente: false, agentes: false, visible: false });
  });

  it('quien atiende se ve siempre en Cuenta, no solo los primeros días', () => {
    expect(piezasZonaYSoporte({ grupoUrl: null, miGerente: gerente(), agentes: 0 }).gerente).toBe(
      true,
    );
    // C-CONTACTO-DE-ATENCION: también cuando atiende el Gerente de operaciones.
    expect(
      piezasZonaYSoporte({ grupoUrl: null, miGerente: gerente(false, 'operaciones'), agentes: 0 })
        .gerente,
    ).toBe(true);
  });

  it('el propio Gerente no se ve a sí mismo, y Soporte no lleva tarjeta aquí', () => {
    expect(piezasZonaYSoporte({ grupoUrl: null, miGerente: gerente(true), agentes: 0 })).toEqual({
      grupo: false,
      gerente: false,
      agentes: false,
      visible: false,
    });
    expect(
      piezasZonaYSoporte({
        grupoUrl: null,
        miGerente: { tipo: 'soporte', gerente: null },
        agentes: 0,
      }).visible,
    ).toBe(false);
  });

  it('con grupo o con agentes, el bloque aparece con lo que haya', () => {
    expect(
      piezasZonaYSoporte({
        grupoUrl: 'https://chat.whatsapp.com/EJEMPLO',
        miGerente: null,
        agentes: 0,
      }),
    ).toEqual({ grupo: true, gerente: false, agentes: false, visible: true });
    expect(piezasZonaYSoporte({ grupoUrl: null, miGerente: null, agentes: 2 })).toEqual({
      grupo: false,
      gerente: false,
      agentes: true,
      visible: true,
    });
  });
});
