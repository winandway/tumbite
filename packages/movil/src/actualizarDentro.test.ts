import { describe, expect, it, vi } from 'vitest';
import {
  type EstadoPlay,
  type PlayDescarga,
  debeRelanzar,
  mostrarTarjeta,
  pedirDescarga,
  porcentaje,
  reiniciarSiPuede,
  vuelveATocarla,
} from './actualizarDentro';
import { alRevisarActualizacion, fijarCierreAbierto, hayCierreAbierto } from './versionesVistas';

/** C-ACTUALIZAR-COMO-LOS-GRANDES: la descarga dentro de la app y cuándo se puede reiniciar. */
const estado = (e: Partial<EstadoPlay> = {}): EstadoPlay => ({
  descarga: 'ninguna',
  bajados: 0,
  total: 0,
  ...e,
});
const play = (p: Partial<PlayDescarga> = {}): PlayDescarga => ({
  estado: async () => estado(),
  flexible: async () => 'aceptada',
  completar: async () => true,
  ...p,
});

describe('C-ACTUALIZAR-COMO-LOS-GRANDES · el botón de la tarjeta', () => {
  it('descarga dentro de la app y no saca al conductor a la tienda', async () => {
    const tienda = vi.fn();
    const flexible = vi.fn(async () => 'aceptada' as const);
    expect(await pedirDescarga(play({ flexible }), tienda)).toBe('descargando');
    expect(flexible).toHaveBeenCalledOnce();
    expect(tienda).not.toHaveBeenCalled();
  });
  it('si Play no la ofrece, falla, o no hay módulo (iPhone), abre la tienda', async () => {
    const casos: (PlayDescarga | null)[] = [
      null,
      play({ flexible: async () => 'no-disponible' }),
      play({
        flexible: async () => {
          throw new Error('Play no contesta');
        },
      }),
    ];
    for (const p of casos) {
      const tienda = vi.fn();
      expect(await pedirDescarga(p, tienda)).toBe('tienda');
      expect(tienda).toHaveBeenCalledOnce();
    }
  });
  it('si el conductor la cancela, no se abre nada ni se insiste', async () => {
    const tienda = vi.fn();
    expect(await pedirDescarga(play({ flexible: async () => 'cancelada' }), tienda)).toBe(
      'cancelada',
    );
    expect(tienda).not.toHaveBeenCalled();
  });
});

describe('C-ACTUALIZAR-COMO-LOS-GRANDES · el reinicio para instalar', () => {
  const lista = () => {
    const completar = vi.fn(async () => true);
    return {
      completar,
      p: play({ estado: async () => estado({ descarga: 'descargada' }), completar }),
    };
  };
  it('nunca con un viaje, un pedido o una oferta sonando, ni con un toque', async () => {
    const { p, completar } = lista();
    const s = async () => ({ trabajando: true, conectado: true });
    expect(await reiniciarSiPuede(p, s, 'toque')).toBe('ocupado');
    expect(completar).not.toHaveBeenCalled();
  });
  it('sin saber cómo está (sin red), tampoco', async () => {
    const { p, completar } = lista();
    const s = async () => {
      throw new Error('sin red');
    };
    expect(await reiniciarSiPuede(p, s, 'toque')).toBe('sin-saber');
    expect(completar).not.toHaveBeenCalled();
  });
  it('conectado y esperando: solo si él lo toca; sola, únicamente desconectado', async () => {
    const { p, completar } = lista();
    const conectado = async () => ({ trabajando: false, conectado: true });
    expect(await reiniciarSiPuede(p, conectado, 'sola')).toBe('ocupado');
    expect(completar).not.toHaveBeenCalled();
    expect(await reiniciarSiPuede(p, conectado, 'toque')).toBe('reiniciando');
    const fuera = async () => ({ trabajando: false, conectado: false });
    expect(await reiniciarSiPuede(p, fuera, 'sola')).toBe('reiniciando');
    expect(completar).toHaveBeenCalledTimes(2);
  });
  it('recién terminó un viaje: sola no se reinicia (puede estar cobrando); si él lo toca, sí', async () => {
    const { p, completar } = lista();
    const s = async () => ({ trabajando: false, conectado: false, recienTermino: true });
    expect(await reiniciarSiPuede(p, s, 'sola')).toBe('ocupado');
    expect(completar).not.toHaveBeenCalled();
    expect(await reiniciarSiPuede(p, s, 'toque')).toBe('reiniciando');
  });
  it('con el cobro abierto en pantalla no se reinicia ni tocándolo, diga lo que diga el servidor', async () => {
    const { p, completar } = lista();
    const libre = async () => ({ trabajando: false, conectado: false });
    fijarCierreAbierto('viaje', true);
    expect(await reiniciarSiPuede(p, libre, 'toque')).toBe('ocupado');
    // Y si se abre mientras el servidor contesta, tampoco.
    fijarCierreAbierto('viaje', false);
    const seAbre = async () => {
      fijarCierreAbierto('ruta', true);
      return libre();
    };
    expect(await reiniciarSiPuede(p, seAbre, 'toque')).toBe('ocupado');
    expect(completar).not.toHaveBeenCalled();
    fijarCierreAbierto('ruta', false);
    expect(await reiniciarSiPuede(p, libre, 'toque')).toBe('reiniciando');
  });
  it('al cerrar el cobro se vuelve a mirar en el momento; repetir el mismo estado no molesta', () => {
    const mirar = vi.fn();
    const soltar = alRevisarActualizacion(mirar);
    fijarCierreAbierto('viaje', true);
    fijarCierreAbierto('viaje', true);
    expect(hayCierreAbierto()).toBe(true);
    expect(mirar).not.toHaveBeenCalled();
    fijarCierreAbierto('viaje', false);
    fijarCierreAbierto('viaje', false);
    expect(hayCierreAbierto()).toBe(false);
    expect(mirar).toHaveBeenCalledTimes(1);
    soltar();
  });
  it('sin la descarga completa no se reinicia nada', async () => {
    const completar = vi.fn(async () => true);
    const p = play({ estado: async () => estado({ descarga: 'descargando' }), completar });
    const s = async () => ({ trabajando: false, conectado: false });
    expect(await reiniciarSiPuede(p, s, 'toque')).toBe('sin-descarga');
    expect(completar).not.toHaveBeenCalled();
  });
});

describe('C-ACTUALIZAR-COMO-LOS-GRANDES · sin bucles', () => {
  it('la pantalla de Play se abre sola una vez; al volver, solo si quedó a medias y pasó un minuto', () => {
    expect(debeRelanzar({ ultimaVez: null, ahora: 0, aMedias: false })).toBe(true);
    expect(debeRelanzar({ ultimaVez: 0, ahora: 600_000, aMedias: false })).toBe(false);
    expect(debeRelanzar({ ultimaVez: 0, ahora: 30_000, aMedias: true })).toBe(false);
    expect(debeRelanzar({ ultimaVez: 0, ahora: 60_000, aMedias: true })).toBe(true);
  });
  it('la tarjeta cerrada vuelve al abrir la app otra vez, no por mirar un mensaje', () => {
    expect(vuelveATocarla(0, 5 * 60_000)).toBe(false);
    expect(vuelveATocarla(0, 30 * 60_000)).toBe(true);
    expect(vuelveATocarla(null, 30 * 60_000)).toBe(false);
  });
});

describe('C-ACTUALIZAR-COMO-LOS-GRANDES · cuándo se ve la tarjeta', () => {
  const base = { hayNueva: true, ocupado: false, cerrada: false, descargada: false };
  it('mientras haya versión nueva; nunca encima de un viaje o una oferta', () => {
    expect(mostrarTarjeta(base)).toBe(true);
    expect(mostrarTarjeta({ ...base, hayNueva: false })).toBe(false);
    expect(mostrarTarjeta({ ...base, ocupado: true, descargada: true })).toBe(false);
  });
  it('cerrada se esconde, pero vuelve cuando ya está descargada', () => {
    expect(mostrarTarjeta({ ...base, cerrada: true })).toBe(false);
    expect(mostrarTarjeta({ ...base, cerrada: true, descargada: true })).toBe(true);
  });
  it('el porcentaje no se inventa si Play todavía no dice el tamaño', () => {
    expect(porcentaje(estado())).toBeNull();
    expect(porcentaje(estado({ bajados: 41, total: 100 }))).toBe(41);
    expect(porcentaje(estado({ bajados: 200, total: 100 }))).toBe(100);
  });
});
