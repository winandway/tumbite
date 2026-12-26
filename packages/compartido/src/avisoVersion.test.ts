import { describe, expect, it } from 'vitest';
import {
  TEXTOS_AVISO_VERSION,
  decidirAviso,
  horaDelCorte,
  modoObligatorio,
  situacionSegunSesion,
  trabajoEnCursoSegunSesion,
  versionMayor,
  versionMenor,
} from './avisoVersion';

/** C-AVISO-ACTUALIZAR: qué aviso de versión le toca a cada instalación. */
describe('C-AVISO-ACTUALIZAR · decidir el aviso', () => {
  const tienda = { android: 'https://play.google.com/x', ios: 'https://apps.apple.com/x' };
  const v = { ultima: '0.1.60', minima: '0.1.50', tienda };

  it('compara por números, no por texto, y no avisa por un número dañado', () => {
    expect(versionMenor('0.1.9', '0.1.10')).toBe(true);
    expect(versionMenor('0.2.0', '0.1.99')).toBe(false);
    expect(versionMenor('0.1.60', '0.1.60')).toBe(false);
    expect(versionMenor('basura', '0.1.60')).toBe(false);
    expect(versionMayor('0.1.9', '0.1.10')).toBe('0.1.10');
    expect(versionMayor(null, '0.1.10')).toBe('0.1.10');
  });

  it('por debajo de la mínima, el aviso que no se cierra, aunque ya cerró el de esa versión', () => {
    expect(
      decidirAviso({ instalada: '0.1.47', versiones: v, cerrada: '0.1.60', plataforma: 'android' }),
    ).toEqual({ tipo: 'obligatorio', version: '0.1.60' });
  });

  it('por debajo de la última, el aviso que se cierra, una vez por versión', () => {
    expect(decidirAviso({ instalada: '0.1.55', versiones: v, plataforma: 'ios' })).toEqual({
      tipo: 'nueva',
      version: '0.1.60',
    });
    expect(
      decidirAviso({ instalada: '0.1.55', versiones: v, cerrada: '0.1.60', plataforma: 'ios' }),
    ).toBeNull();
    expect(
      decidirAviso({ instalada: '0.1.55', versiones: v, cerrada: '0.1.58', plataforma: 'ios' }),
    ).toEqual({ tipo: 'nueva', version: '0.1.60' });
  });

  it('al día o sin datos del servidor, nada; en la web, nunca', () => {
    expect(decidirAviso({ instalada: '0.1.60', versiones: v, plataforma: 'android' })).toBeNull();
    expect(
      decidirAviso({ instalada: '0.1.10', versiones: null, plataforma: 'android' }),
    ).toBeNull();
    expect(decidirAviso({ instalada: '0.1.10', versiones: v, plataforma: 'web' })).toBeNull();
  });

  it('el instalador directo de Android pide pasarse a Google Play (y la mínima manda primero)', () => {
    expect(
      decidirAviso({ instalada: '0.1.60', versiones: v, canal: 'apk', plataforma: 'android' }),
    ).toEqual({ tipo: 'pasarse-a-play' });
    expect(
      decidirAviso({ instalada: '0.1.40', versiones: v, canal: 'apk', plataforma: 'android' }),
    ).toEqual({ tipo: 'obligatorio', version: '0.1.60' });
    expect(
      decidirAviso({ instalada: '0.1.60', versiones: v, canal: 'apk', plataforma: 'ios' }),
    ).toBeNull();
  });

  it('sin ficha en la tienda de ese teléfono no se avisa (el iPhone mientras Apple no apruebe)', () => {
    const sinIos = { ...v, tienda: { ...tienda, ios: null } };
    expect(decidirAviso({ instalada: '0.1.40', versiones: sinIos, plataforma: 'ios' })).toBeNull();
    expect(decidirAviso({ instalada: '0.1.40', versiones: sinIos, plataforma: 'android' })).toEqual(
      {
        tipo: 'obligatorio',
        version: '0.1.60',
      },
    );
  });

  it('los textos dicen lo mismo en los dos idiomas', () => {
    expect(TEXTOS_AVISO_VERSION.es.aviso('Divoox Driver')).toBe(
      'Hay una versión nueva de Divoox Driver. Actualiza para recibir lo último.',
    );
    expect(Object.keys(TEXTOS_AVISO_VERSION.en).sort()).toEqual(
      Object.keys(TEXTOS_AVISO_VERSION.es).sort(),
    );
  });
});

describe('C-ACTUALIZAR-OBLIGATORIO · la pantalla que no se cierra espera al viaje en curso', () => {
  it('con trabajo en curso (o sin saberlo todavía) no bloquea: avisa que actualice al terminar', () => {
    expect(modoObligatorio(true)).toBe('al-terminar');
    expect(modoObligatorio(null)).toBe('al-terminar');
    expect(modoObligatorio(false)).toBe('bloquear');
  });

  it('el aviso de «al terminar» está en los dos idiomas', () => {
    expect(TEXTOS_AVISO_VERSION.es.tituloAlTerminar('Divoox Driver')).toContain('al terminar');
    expect(TEXTOS_AVISO_VERSION.en.tituloAlTerminar('Divoox Driver')).toContain('after this');
  });
});

describe('C-VERSION-SOLA · trabajo en curso según la sesión (Divoox y Merchant)', () => {
  const servidor = async () => ({ enCurso: true });
  it('mientras la sesión carga no se sabe: falla y la pantalla no bloquea todavía', async () => {
    await expect(
      trabajoEnCursoSegunSesion({ cargando: true, conUsuario: false }, servidor),
    ).rejects.toThrow();
    expect(modoObligatorio(null)).toBe('al-terminar');
  });
  it('sin sesión no hay nada en curso', async () => {
    await expect(
      trabajoEnCursoSegunSesion({ cargando: false, conUsuario: false }, servidor),
    ).resolves.toBe(false);
  });
  it('con sesión dice lo que contesta el servidor', async () => {
    await expect(
      trabajoEnCursoSegunSesion({ cargando: false, conUsuario: true }, servidor),
    ).resolves.toBe(true);
  });
});

describe('C-ACTUALIZAR-COMO-LOS-GRANDES · la pantalla que no se cierra es solo de quien no trabaja', () => {
  const esperando = { trabajando: false, conectado: true };
  it('conectado esperando un viaje: tarjeta, nunca pantalla completa', () => {
    expect(modoObligatorio(esperando)).toBe('tarjeta');
  });
  it('con un viaje, un pedido o una oferta sonando: nada que bloquee, ni con la crítica', () => {
    expect(modoObligatorio({ trabajando: true, conectado: true })).toBe('al-terminar');
    expect(modoObligatorio({ trabajando: true, conectado: false }, true)).toBe('al-terminar');
  });
  it('desconectado y sin trabajo: ahí sí, la pantalla', () => {
    expect(modoObligatorio({ trabajando: false, conectado: false })).toBe('bloquear');
  });
  it('recién terminado (cobro y calificación): nada que bloquee, ni con la crítica', () => {
    const cobrando = { trabajando: false, conectado: false, recienTermino: true };
    expect(modoObligatorio(cobrando)).toBe('al-terminar');
    expect(modoObligatorio({ ...cobrando, conectado: true }, true)).toBe('al-terminar');
  });
  it('desconectado hace un rato: sigue en su turno, ve la tarjeta; con la crítica, la pantalla', () => {
    const vuelve = { trabajando: false, conectado: false, enTurno: true };
    expect(modoObligatorio(vuelve)).toBe('tarjeta');
    expect(modoObligatorio(vuelve, true)).toBe('bloquear');
  });
  it('la situación llega entera desde el servidor', async () => {
    const s = { trabajando: false, conectado: false, recienTermino: true, enTurno: true };
    const sesion = { cargando: false, conUsuario: true };
    await expect(situacionSegunSesion(sesion, async () => s)).resolves.toEqual(s);
  });
  it('la crítica alcanza también al conectado que no lleva nada', () => {
    expect(modoObligatorio(esperando, true)).toBe('bloquear');
  });
  it('la tarjeta dice desde qué hora será necesaria, en la hora del teléfono', () => {
    const local = new Date(2026, 11, 26, 15, 5);
    const desde = local.toISOString().slice(0, 19).replace('T', ' ');
    const antes = local.getTime() - 3_600_000;
    expect(horaDelCorte(desde, 'es', antes)).toBe('3:05 p. m.');
    expect(horaDelCorte(desde, 'en', antes)).toBe('3:05 PM');
    expect(horaDelCorte(desde, 'es', local.getTime() + 1)).toBeNull(); // el plazo ya pasó
    expect(horaDelCorte('basura', 'es', antes)).toBeNull();
    const media = new Date(2026, 11, 27, 0, 0);
    expect(horaDelCorte(media.toISOString(), 'en', antes)).toBe('12:00 AM');
  });
});
