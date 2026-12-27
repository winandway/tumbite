import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * C-EMERGENCIA-LLAMA-PRIMERO (27 dic 2026) — todos los países · Divoox y Driver. El aviso al equipo se
 * repite solo, un servidor que no contesta NUNCA cuenta como fallo, y nada dice «avisamos» sin que el
 * servidor lo confirme. Las pantallas de verdad, con el servidor y el GPS colgados, se prueban en
 * `apps/repartidor/src/emergenciaLlamaPrimero.test.ts` y `apps/cliente/src/viajes/…`.
 */
const abrir = vi.hoisted(() =>
  vi.fn<(url: string) => Promise<unknown>>(() => Promise.resolve(true)),
);
vi.mock('react-native', () => ({ Linking: { openURL: abrir } }));

const {
  abrirMarcador,
  avisarConReintento,
  conEdad,
  INTENTOS_AVISO,
  PAUSA_AVISO_MS,
  TOPE_AVISO_MS,
} = await import('./emergencia');

const colgado = () => new Promise<never>(() => undefined);
const sinRed = () => Promise.reject(new Error('sin red'));

describe('C-EMERGENCIA-LLAMA-PRIMERO: el aviso al equipo', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('el primer envío sale en el mismo instante, sin esperar un reloj', () => {
    const enviar = vi.fn(colgado);
    avisarConReintento(enviar, { llegar: vi.fn(), fallar: vi.fn() });
    expect(enviar).toHaveBeenCalledTimes(1);
  });

  it('con el servidor colgado repite y, al agotarse, dice que no se pudo una sola vez', async () => {
    const enviar = vi.fn(colgado);
    const al = { llegar: vi.fn(), fallar: vi.fn() };
    avisarConReintento(enviar, al);
    await vi.advanceTimersByTimeAsync(TOPE_AVISO_MS * INTENTOS_AVISO - 1);
    expect(enviar).toHaveBeenCalledTimes(INTENTOS_AVISO);
    expect(al.fallar).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(al.fallar).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(TOPE_AVISO_MS * 10);
    expect(enviar).toHaveBeenCalledTimes(INTENTOS_AVISO);
    expect(al.fallar).toHaveBeenCalledTimes(1);
    expect(al.llegar).not.toHaveBeenCalled();
  });

  it('sin señal (falla enseguida) lo dice en segundos, sin gastar el tope de cada intento', async () => {
    const enviar = vi.fn(sinRed);
    const al = { llegar: vi.fn(), fallar: vi.fn() };
    avisarConReintento(enviar, al);
    await vi.advanceTimersByTimeAsync(PAUSA_AVISO_MS * (INTENTOS_AVISO - 1));
    expect(enviar).toHaveBeenCalledTimes(INTENTOS_AVISO);
    expect(al.fallar).toHaveBeenCalledTimes(1);
  });

  it('si el segundo intento llega, confirma y no repite más', async () => {
    const enviar = vi
      .fn<() => Promise<string>>()
      .mockImplementationOnce(sinRed)
      .mockResolvedValue('caso');
    const al = { llegar: vi.fn(), fallar: vi.fn() };
    avisarConReintento(enviar, al);
    await vi.advanceTimersByTimeAsync(TOPE_AVISO_MS * 10);
    expect(al.llegar).toHaveBeenCalledExactlyOnceWith('caso');
    expect(al.fallar).not.toHaveBeenCalled();
    expect(enviar).toHaveBeenCalledTimes(2);
  });

  it('una respuesta que llega después de darse por perdida también confirma', async () => {
    let contestar: (v: string) => void = () => undefined;
    const enviar = vi
      .fn<() => Promise<string>>()
      .mockImplementationOnce(() => new Promise((ok) => (contestar = ok)))
      .mockImplementation(colgado);
    const al = { llegar: vi.fn(), fallar: vi.fn() };
    avisarConReintento(enviar, al);
    await vi.advanceTimersByTimeAsync(TOPE_AVISO_MS * INTENTOS_AVISO);
    expect(al.fallar).toHaveBeenCalledTimes(1);
    contestar('caso');
    await vi.advanceTimersByTimeAsync(0);
    expect(al.llegar).toHaveBeenCalledExactlyOnceWith('caso');
  });

  it('un toque nuevo para la cuenta del anterior', async () => {
    const enviar = vi.fn(colgado);
    const al = { llegar: vi.fn(), fallar: vi.fn() };
    avisarConReintento(enviar, al)();
    await vi.advanceTimersByTimeAsync(TOPE_AVISO_MS * 10);
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(al.fallar).not.toHaveBeenCalled();
  });

  it('la ubicación viaja con su edad; sin ubicación viaja un cuerpo vacío, nunca un invento', () => {
    const p = { coords: { latitude: 10.5, longitude: -66.9 }, timestamp: 1_000_000 };
    expect(conEdad(p, 1_125_400)).toEqual({ lat: 10.5, lng: -66.9, edadS: 125 });
    // Un reloj del GPS adelantado no da una edad negativa.
    expect(conEdad(p, 999_000)).toEqual({ lat: 10.5, lng: -66.9, edadS: 0 });
    expect(conEdad(null)).toEqual({});
  });

  it('el marcador que no se puede abrir no rompe el toque', async () => {
    abrir.mockImplementationOnce(() => Promise.reject(new Error('sin teléfono')));
    expect(() => abrirMarcador('123')).not.toThrow();
    expect(abrir).toHaveBeenCalledWith('tel:123');
    await vi.advanceTimersByTimeAsync(0);
  });
});

describe('C-EMERGENCIA-LLAMA-PRIMERO: ninguna pantalla vuelve a esperar para marcar', () => {
  const leer = (f: string) => readFileSync(join(import.meta.dirname, '../../..', f), 'utf8');
  it.each([
    'apps/repartidor/src/grandes/Seguridad.tsx',
    'apps/repartidor/src/grandes/Ayuda.tsx',
    'apps/repartidor/src/viajes/EmergenciaViaje.tsx',
    'apps/repartidor/src/viajes/ViajeActivo.tsx',
    'apps/cliente/src/viajes/EmergenciaViaje.tsx',
    'apps/cliente/src/viajes/Seguridad.tsx',
    'apps/cliente/src/viajes/ViajeEnCurso.tsx',
    'packages/movil/src/PreguntaPanico.tsx',
  ])('%s: marca con abrirMarcador, sin número fijo ni `tel:` propio', (f) => {
    const s = leer(f);
    expect(s).not.toMatch(/`?tel:|'911'|al 911/);
    expect(s).not.toMatch(/await abrirMarcador|\.then\([^)]*abrirMarcador/);
  });
  it('las pantallas del viaje usan la pieza y Driver recuerda el país sin señal', () => {
    expect(leer('apps/cliente/src/viajes/ViajeEnCurso.tsx')).toContain('<EmergenciaViaje');
    expect(leer('apps/repartidor/src/viajes/ViajeActivo.tsx')).toMatch(
      /<EmergenciaViaje[\s\S]*?pais=\{paisLlamada\}[\s\S]*?alCaso=\{setPanico\}/,
    );
    const inicio = leer('apps/repartidor/src/Inicio.tsx');
    expect(inicio).toContain('usePaisEmergencia(usuario?.id, paisDelCodigoZona(estado?.zonaId))');
    expect(inicio.match(/=\{paisEmergencia\}/g)).toHaveLength(3);
  });
});
