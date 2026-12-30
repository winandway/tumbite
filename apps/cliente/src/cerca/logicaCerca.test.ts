import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  type Cerca,
  type CotizacionViaje,
  MS_CERCA_ELIGIENDO,
  MS_CERCA_PORTADA,
} from '@tumbite/compartido';
import {
  aPagar,
  claveTrayecto,
  formaDePagoVigente,
  mientrasLlega,
  otroQueSiHay,
  servicioParaIr,
} from './logicaCerca';
import { MS_PRECIO_GUARDADO, guardarPrecio, precioGuardado } from './useOtroPrecio';
import { marcasDelMapa } from './mapaCercaTipos';

/** C-CERCA-ANTES-DE-PEDIR en la app del cliente: qué se elige solo, qué no, y lo que nunca se hace. */
const con = (moto: number, carro: number, abierto = true): Cerca => ({
  moto: { abierto: true, cuantos: moto, minutos: moto ? 2 : null, puntos: [] },
  carro: { abierto, cuantos: carro, minutos: carro ? 5 : null, puntos: [] },
});

describe('C-CERCA-ANTES-DE-PEDIR: el servicio no cambia solo', () => {
  it('si su moto se ocupa, se queda en Moto y se le ofrece «Ver carro» aparte', () => {
    expect(otroQueSiHay({ servicio: 'moto', datos: con(0, 1), precio: null })).toBe('carro');
    expect(otroQueSiHay({ servicio: 'carro', datos: con(3, 0), precio: null })).toBe('moto');
    expect(otroQueSiHay({ servicio: 'moto', datos: con(1, 1), precio: null })).toBeNull();
    expect(otroQueSiHay({ servicio: 'moto', datos: con(0, 0), precio: null })).toBeNull();
    expect(otroQueSiHay({ servicio: 'moto', datos: con(0, 1, false), precio: null })).toBeNull();
    // Ese servicio no hace este trayecto: no se ofrece.
    expect(otroQueSiHay({ servicio: 'moto', datos: con(0, 1), precio: 'no' })).toBeNull();
    expect(otroQueSiHay({ servicio: 'moto', datos: null, precio: null })).toBeNull();
  });
  it('en Pedir viaje, solo un toque cambia de servicio (nunca una respuesta que llega)', () => {
    const f = readFileSync(join(import.meta.dirname, '../viajes/PedirMoto.tsx'), 'utf8');
    const llamadas = f.split('\n').filter((l) => /probarOtroServicio\(/.test(l));
    expect(llamadas.length).toBeGreaterThanOrEqual(4);
    // La declaración y los toques: `alElegir`, `alProbarOtro`, `alAbrir` y nada más.
    for (const l of llamadas) expect(l).toMatch(/async function|al(Elegir|ProbarOtro|Abrir)=\{\(/);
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
  it('el precio de ida y vuelta no se confunde con el de solo ida', () => {
    const t = { recogida: '1,2', destino: '3,4', paradas: '[]' };
    expect(claveTrayecto({ ...t, idaVuelta: true })).not.toBe(
      claveTrayecto({ ...t, idaVuelta: false }),
    );
    // La fila del otro servicio se cotiza con la misma ida y vuelta que el elegido.
    const f = readFileSync(join(import.meta.dirname, '../viajes/PedirMoto.tsx'), 'utf8');
    const otro = f.slice(f.indexOf('useOtroPrecio({'), f.indexOf('const precioDelElegido'));
    expect(otro).toMatch(/conVuelta \? \{ idaVuelta: true \}/);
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
    expect(f).toMatch(/useSondeo\(preguntar, cadaMs,.*enfocada && despierta/);
    expect(f).toContain('useFocusEffect');
    expect(f).toContain("AppState.addEventListener('change'");
  });
  it('la portada pregunta cada 60 s; «Elige cómo ir», cada 20 s', () => {
    expect([MS_CERCA_PORTADA, MS_CERCA_ELIGIENDO]).toEqual([60_000, 20_000]);
    for (const f of ['../Inicio.tsx', '../soloViajes/InicioViajes.tsx'])
      expect(leer(f)).toMatch(/useCerca\(punto, \{ cadaMs: MS_CERCA_PORTADA \}\)/);
    expect(leer('../viajes/PedirMoto.tsx')).toMatch(
      /cadaMs: destinoFijado \? MS_CERCA_ELIGIENDO : MS_CERCA_PORTADA/,
    );
  });
  it('apagado no parpadea: hasta saber que está encendido no hay mapa ni otro encabezado', () => {
    // Nunca ha salido en este teléfono: la pantalla de siempre.
    expect(mientrasLlega({ antes: null, encendidoLaUltimaVez: false })).toBe('no');
    // La última vez sí: se guarda el lugar, vacío (sin mapa).
    expect(mientrasLlega({ antes: null, encendidoLaUltimaVez: true })).toBe('cargando');
    // Ya respondió apagado: de siempre, aunque otra vez estuviera encendido.
    expect(mientrasLlega({ antes: 'apagado', encendidoLaUltimaVez: true })).toBe('no');
    // Ya respondió encendido en esta sesión y movió la recogida: el mapa se queda.
    expect(mientrasLlega({ antes: 'encendido', encendidoLaUltimaVez: true })).toBe('moviendo');
    expect(leer('CercaInicio.tsx')).toMatch(/cerca\.estado === 'cargando'/);
    expect(leer('../viajes/PedirMoto.tsx')).toContain('testID="cerca-lugar"');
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
