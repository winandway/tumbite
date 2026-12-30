import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Cerca, CotizacionViaje } from '@tumbite/compartido';
import { aPagar, formaDePagoVigente, pasarAlOtro, servicioParaIr } from './logicaCerca';
import { MS_PRECIO_GUARDADO, guardarPrecio, precioGuardado } from './useOtroPrecio';
import { marcasDelMapa } from './mapaCercaTipos';

/** C-CERCA-ANTES-DE-PEDIR en la app del cliente: qué se elige solo, qué no, y lo que nunca se hace. */
const con = (moto: number, carro: number, abierto = true): Cerca => ({
  moto: { abierto: true, cuantos: moto, minutos: moto ? 2 : null, puntos: [] },
  carro: { abierto, cuantos: carro, minutos: carro ? 5 : null, puntos: [] },
});
const base = {
  servicio: 'moto' as const,
  precioDelOtro: true,
  elegido: false,
  conConductor: false,
};

describe('C-CERCA-ANTES-DE-PEDIR: cuándo queda elegido el otro servicio', () => {
  it('solo si del pedido no hay nadie, del otro sí, y ya se sabe su precio', () => {
    expect(pasarAlOtro({ ...base, datos: con(0, 1) })).toBe('carro');
    expect(pasarAlOtro({ ...base, servicio: 'carro', datos: con(3, 0) })).toBe('moto');
    expect(pasarAlOtro({ ...base, datos: con(1, 1) })).toBeNull();
    expect(pasarAlOtro({ ...base, datos: con(0, 0) })).toBeNull();
    expect(pasarAlOtro({ ...base, datos: con(0, 1, false) })).toBeNull();
    expect(pasarAlOtro({ ...base, datos: con(0, 1), precioDelOtro: false })).toBeNull();
    expect(pasarAlOtro({ ...base, datos: null })).toBeNull();
  });
  it('nunca le cambia lo que la persona eligió a mano ni su conductor', () => {
    expect(pasarAlOtro({ ...base, datos: con(0, 1), elegido: true })).toBeNull();
    expect(pasarAlOtro({ ...base, datos: con(0, 1), conConductor: true })).toBeNull();
  });
  it('«¿A dónde vas?» abre lo que tiene libres; sin datos, lo primero de la ciudad', () => {
    expect(servicioParaIr(con(2, 1), ['moto', 'carro'])).toBe('moto');
    expect(servicioParaIr(con(0, 1), ['moto', 'carro'])).toBe('carro');
    expect(servicioParaIr(con(0, 0), ['moto', 'carro'])).toBe('moto');
    expect(servicioParaIr(null, ['carro'])).toBe('carro');
  });
});

describe('C-CERCA-ANTES-DE-PEDIR: el precio y la forma de pago son los de la cotización', () => {
  const cot = (x: Partial<CotizacionViaje>) =>
    ({ total: 320, moneda: 'USD', metodosPago: ['efectivo', 'tarjeta'], ...x }) as CotizacionViaje;
  it('sin regalo se paga el total; la forma elegida se nombra en su idioma', () => {
    expect(aPagar(cot({}), 'efectivo')).toBe(320);
    expect(formaDePagoVigente(cot({}), { metodo: 'efectivo', usarSaldo: false }, 'es')).toBe(
      'Efectivo',
    );
    expect(formaDePagoVigente(cot({}), { metodo: 'efectivo', usarSaldo: false }, 'en')).toBe(
      'Cash',
    );
  });
  it('un precio guardado caduca y no se mezcla entre servicios ni trayectos', () => {
    const c = cot({ total: 150 });
    guardarPrecio('moto', 'a>b', c, 1000);
    expect(precioGuardado('moto', 'a>b', 1000)?.cotizacion).toBe(c);
    expect(precioGuardado('carro', 'a>b', 1000)).toBeNull();
    expect(precioGuardado('moto', 'a>c', 1000)).toBeNull();
    expect(precioGuardado('moto', 'a>b', 1001 + MS_PRECIO_GUARDADO)).toBeNull();
  });
});

describe('C-CERCA-ANTES-DE-PEDIR: candado del código', () => {
  const leer = (f: string) => readFileSync(join(import.meta.dirname, f), 'utf8');
  it('pregunta solo con la pantalla a la vista y la app abierta', () => {
    const f = leer('useCerca.ts');
    expect(f).toMatch(/useSondeo\(preguntar, MS_ENTRE_CONSULTAS_CERCA,.*enfocada && despierta/);
    expect(f).toContain('useFocusEffect');
    expect(f).toContain("AppState.addEventListener('change'");
  });
  it('nunca pide la ubicación ni abre una pantalla de permiso', () => {
    for (const f of ['useCerca.ts', 'CercaInicio.tsx', 'CabeceraCerca.tsx', 'ElegirComoIr.tsx'])
      expect(leer(f)).not.toMatch(/requestForeground|requestPermission|expo-location|Alert\.alert/);
  });
  it('los dibujos del mapa se nombran por su lugar en la lista, no por conductor', () => {
    const p = { lat: 1, lng: 2 };
    expect(
      marcasDelMapa({ yo: p, destino: p, motos: [p, p], carros: [p] }).map((m) => m.id),
    ).toEqual(['carro-0', 'moto-0', 'moto-1', 'yo', 'destino']);
  });
  it('las dos portadas (Android y web, y la de iPhone) muestran el bloque', () => {
    expect(leer('../Inicio.tsx')).toContain('<CercaInicio');
    expect(leer('../soloViajes/InicioViajes.tsx')).toContain('<CercaInicio');
  });
});
