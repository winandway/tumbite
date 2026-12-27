import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CAPACIDADES_AVISOS,
  canalParaAparato,
  capacidadesDeCanales,
  canalesExtra,
  etiquetaLlamada,
  SEGUNDOS_SONIDO_LLAMADA,
} from './avisosCanal';

/**
 * C-CANALES-AVISOS (24 nov 2026) — todos los países. Cada aviso urgente o de dinero tiene su canal y
 * su sonido; el teléfono que no los declaró (las apps ya publicadas) sigue recibiendo como siempre.
 */
const app = (nombre: string) =>
  JSON.parse(readFileSync(new URL(`../../../apps/${nombre}/app.json`, import.meta.url), 'utf8'))
    .expo.extra as Record<string, unknown>;
const IMP = { max: 5, normal: 3 };

describe('C-CANALES-AVISOS · qué canal y qué sonido le toca a cada teléfono', () => {
  it('con la capacidad: el canal propio y su sonido', () => {
    expect(canalParaAparato({ canal: 'panico' }, ['canal-panico'])).toEqual({
      channelId: 'panico',
      sound: 'panico.wav',
    });
    expect(
      canalParaAparato({ canal: 'pedido_nuevo', sonido: 'alarma.wav' }, ['canal-pedido-nuevo']),
    ).toEqual({ channelId: 'pedido_nuevo', sound: 'pedido_nuevo_largo.wav' });
  });

  it('sin la capacidad (app ya publicada): el canal de siempre y su sonido de siempre', () => {
    expect(canalParaAparato({ canal: 'panico' }, [])).toEqual({
      channelId: 'pedidos',
      sound: 'default',
    });
    expect(canalParaAparato({ canal: 'pedido_nuevo', sonido: 'alarma.wav' }, [])).toEqual({
      channelId: 'pedidos',
      sound: 'alarma.wav',
    });
  });

  it('en Restaurants nuevo, lo común va por «avisos» con el tono normal (no suena a alarma)', () => {
    const caps = ['canal-avisos', 'canal-pedido-nuevo'];
    expect(canalParaAparato({}, caps)).toEqual({ channelId: 'avisos', sound: 'default' });
    expect(canalParaAparato({ canal: 'pedido_nuevo', sonido: 'alarma.wav' }, caps).channelId).toBe(
      'pedido_nuevo',
    );
  });

  it('el servidor entiende todas las capacidades que declaran las apps', () => {
    for (const nombre of ['cliente', 'repartidor', 'restaurante'])
      for (const c of capacidadesDeCanales(app(nombre), 'android', IMP).capacidades)
        expect(CAPACIDADES_AVISOS).toContain(c);
  });
});

describe('C-CANALES-AVISOS · los canales de cada app', () => {
  it('clientes: llegó tu conductor, dinero, pánico y llamadas', () => {
    expect(canalesExtra(app('cliente'), IMP).map((c) => c.id)).toEqual([
      'panico',
      'dinero',
      'llego',
      'llamada',
      'llamada_perdida',
    ]);
  });
  it('Driver: pánico, dinero y llamadas', () => {
    expect(canalesExtra(app('repartidor'), IMP).map((c) => c.id)).toEqual([
      'panico',
      'dinero',
      'llamada',
      'llamada_perdida',
    ]);
  });
  it('Restaurants: pedido nuevo (largo), pánico, dinero y lo común aparte, con importancia normal', () => {
    const c = canalesExtra(app('restaurante'), IMP);
    expect(c.map((x) => x.id)).toEqual(['pedido_nuevo', 'panico', 'dinero', 'avisos']);
    expect(c.find((x) => x.id === 'avisos')?.importance).toBe(3);
    expect(c.find((x) => x.id === 'pedido_nuevo')?.sound).toBe('pedido_nuevo_largo.wav');
    expect(c.find((x) => x.id === 'panico')?.bypassDnd).toBe(true);
  });
  it('Restaurants en iPhone no declara nada: queda exactamente como Apple lo revisa', () => {
    expect(capacidadesDeCanales(app('restaurante'), 'ios', IMP)).toEqual({
      crear: [],
      capacidades: [],
    });
    expect(capacidadesDeCanales(app('cliente'), 'ios', IMP).capacidades).toContain('canal-llego');
    expect(capacidadesDeCanales(app('cliente'), 'ios', IMP).crear).toEqual([]);
  });
});

describe('C-LLAMADA-SUENA · el canal de las llamadas', () => {
  const segundos = (nombre: string, archivo: string) => {
    const b = readFileSync(
      new URL(`../../../apps/${nombre}/assets/sonidos/${archivo}`, import.meta.url),
    );
    return (b.length - 44) / b.readUInt32LE(28);
  };

  it('Divoox y Driver: timbre propio casi todo lo que espera quien llama, sin saltarse el silencio', () => {
    for (const nombre of ['cliente', 'repartidor']) {
      const canales = canalesExtra(app(nombre), IMP);
      const c = canales.find((x) => x.id === 'llamada')!;
      expect(c).toMatchObject({ sound: 'llamada_larga.wav', importance: 5, enableVibrate: true });
      expect(c.bypassDnd).toBeUndefined();
      expect(segundos(nombre, c.sound!)).toBeCloseTo(SEGUNDOS_SONIDO_LLAMADA, 1);
      // Vibra lo mismo que suena.
      expect(c.vibrationPattern!.reduce((a, b) => a + b) / 1000).toBeCloseTo(41.6, 1);
      // iPhone: el sonido va en el aviso, y con 30 s o más pondría el tono normal.
      expect(canalParaAparato({ canal: 'llamada' }, ['canal-llamada'])).toEqual({
        channelId: 'llamada',
        sound: 'llamada.wav',
      });
      expect(segundos(nombre, 'llamada.wav')).toBeLessThan(30);
      expect(segundos(nombre, 'llamada.wav')).toBeGreaterThan(25);
      // El que la reemplaza va callado y sin saltar arriba.
      const p = canales.find((x) => x.id === 'llamada_perdida')!;
      expect(p).toMatchObject({ sound: null, importance: 3 });
      expect(p.enableVibrate).toBeUndefined();
    }
  });

  it('la app vieja recibe la llamada como siempre; Merchant no trae el canal', () => {
    expect(canalParaAparato({ canal: 'llamada' }, ['canal-panico'])).toEqual({
      channelId: 'pedidos',
      sound: 'default',
    });
    expect(canalesExtra(app('restaurante'), IMP).some((c) => c.id.startsWith('llamada'))).toBe(
      false,
    );
    expect(etiquetaLlamada('L1')).toBe('llamada-L1');
  });
});
