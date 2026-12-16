import { describe, expect, it } from 'vitest';
import {
  type Pedir,
  RITMO_INICIAL,
  olvidarServidorViejo,
  ritmoDelServidor,
  tocaCarrilLento,
  traerVueltaRapida,
} from './sondeoRitmo';

describe('C-SONDEO-DEL-SERVIDOR · el ritmo de Driver', () => {
  it('respeta lo que manda el servidor, con topes', () => {
    expect(ritmoDelServidor(RITMO_INICIAL, {})).toBe(RITMO_INICIAL);
    expect(ritmoDelServidor(RITMO_INICIAL, { sondeoMs: 8000, sondeoLentoMs: 60000 })).toEqual({
      rapido: 8000,
      lento: 60000,
    });
    // Una oferta nunca espera más de 15 s; el lento nunca va más seguido que el rápido.
    expect(ritmoDelServidor(RITMO_INICIAL, { sondeoMs: 99999, sondeoLentoMs: 1000 })).toEqual({
      rapido: 15000,
      lento: 15000,
    });
    expect(ritmoDelServidor(RITMO_INICIAL, { sondeoMs: 100 }).rapido).toBe(3000);
  });

  it('el sondeo trae el carril lento solo cuando le toca; cualquier otra recarga, siempre', () => {
    expect(tocaCarrilLento(false, 1000, 30000)).toBe(false);
    expect(tocaCarrilLento(false, 30000, 30000)).toBe(true);
    expect(tocaCarrilLento(true, 1000, 30000)).toBe(true);
    expect(tocaCarrilLento(undefined, 1000, 30000)).toBe(true);
  });
});

describe('C-SONDEO-UNA-LLAMADA · llamadas por minuto de un conductor conectado y libre', () => {
  // Un minuto de Driver: el sondeo cada 5 s (carril rápido; con un servidor viejo, el panel de servicios
  // va aparte en cada vuelta) y el carril lento (ruta de Flex y billetera: 2 llamadas) cuando le toca.
  async function unMinuto(conRutaJunta: boolean) {
    olvidarServidorViejo();
    const llamadas: string[] = [];
    const pedir = (async (_m: 'GET', ruta: string) => {
      llamadas.push(ruta);
      if (ruta === '/datos/conductor/sondeo') {
        if (!conRutaJunta) throw Object.assign(new Error('no existe'), { estado: 404 });
        return {
          panel: { servicios: [] },
          estado: { conectado: true, activo: null },
          ofertas: { ofertas: [] },
          actual: { operacion: null },
          ofertasViaje: { ofertas: [] },
        };
      }
      if (ruta === '/datos/repartidor/estado') return { conectado: true, activo: null };
      if (ruta === '/datos/conductor/operaciones/actual') return { operacion: null };
      return { ofertas: [] };
    }) as Pedir;
    let lentoHasta = 0;
    for (let t = 0; t < 60_000; t += RITMO_INICIAL.rapido) {
      if (tocaCarrilLento(false, t, lentoHasta)) {
        llamadas.push('flex', 'billetera');
        lentoHasta = t + RITMO_INICIAL.lento;
      }
      const r = await traerVueltaRapida(pedir, () => false);
      if (!r.panel) llamadas.push('panel');
    }
    return llamadas.length;
  }

  it('baja de unas 72 llamadas por minuto (6 cada 5 s) a 16, unas 1,3 cada 5 s', async () => {
    expect(await unMinuto(true)).toBe(16);
  });

  it('con un servidor viejo (sin la ruta junta) sigue funcionando como antes', async () => {
    // 1 intento de la ruta junta + 12 vueltas de 5 llamadas (con el panel) + 2 del carril lento de 2.
    expect(await unMinuto(false)).toBe(1 + 12 * 5 + 4);
  });
});
