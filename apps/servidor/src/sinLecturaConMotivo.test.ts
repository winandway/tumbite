import { afterEach, describe, expect, it } from 'vitest';
import { VERSION_AVISO_IA } from './avisoIaVersion';
import { fichaKyc, motivoParaFicha } from './kycSimple';
import { mundo } from './pruebas/ayuda';
import {
  FalloIa,
  type LlamadaIa,
  type RespuestaIa,
  motivoDeFallo,
  usarModeloVerificacion,
} from './verificacionIa';

/**
 * C-SIN-LECTURA-CON-MOTIVO (12 dic 2026, Gerencia) — todos los países. El 12 dic, con la lectura de
 * DeepSeek ya en vivo, cinco fotos quedaron «sin lectura» y nada decía por qué: `ia_json` vacío. La
 * causa real fue el aviso: la app de Android publicada todavía muestra el texto anterior, y por
 * C-AVISO-QUE-SE-VIO esas fotos no salen hacia el proveedor. Desde hoy cada foto sin lectura guarda su
 * motivo y el canario los cuenta.
 * C-LECTURA-SIN-CASILLA (12 dic 2026, decisión de Richard): la casilla del aviso ya no frena la lectura;
 * el único motivo que queda por la persona es `sin_permiso` = eligió revisión solo por una persona.
 */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const BUENA: RespuestaIa = {
  texto: JSON.stringify({ clase: 'identidad_frente', legible: true, vencido: 'no', confianza: 95 }),
  entrada: 1300,
  salida: 150,
};
afterEach(() => usarModeloVerificacion(null));

async function escenario(modelo: LlamadaIa = async () => BUENA, env: Record<string, string> = {}) {
  const llamadas = { n: 0 };
  usarModeloVerificacion(async (e, p) => {
    llamadas.n++;
    return modelo(e, p);
  });
  const m = mundo(
    { DEEPSEEK_API_KEY: 'llave-de-mentira-para-pruebas-000000', ...env },
    { host: 'staging.tumbite.com' },
  );
  const c = await m.cuenta('repartidor', 'Conductor Ejemplo');
  /** `aviso` undefined = la app ya publicada, que no dice qué texto mostró. */
  const aceptar = (aviso?: string) =>
    m.llamar(
      'POST',
      '/datos/conductor/aviso-ia',
      { acepto: true, plataforma: 'android', ...(aviso ? { aviso } : {}) },
      c.token,
    );
  /** «Revisión solo por una persona», desde el interruptor del perfil. */
  const soloPersona = () =>
    m.llamar(
      'POST',
      '/datos/conductor/aviso-ia',
      { acepto: false, plataforma: 'android', desde: 'perfil' },
      c.token,
    );
  const subir = async () => {
    const r = await m.crudo('/datos/conductor/verificacion/foto/doc_frente?origen=camara', {
      method: 'POST',
      headers: { authorization: `Bearer ${c.token}`, 'content-type': 'image/jpeg' },
      body: JPEG,
    });
    expect(r.status).toBe(201);
  };
  const foto = async () =>
    (await m.DB.prepare(
      "SELECT ia_color AS color, ia_motivo AS motivo FROM verificacion_fotos WHERE conductor_id = ? AND estado = 'vigente'",
    )
      .bind(c.id)
      .first<{ color: string; motivo: string }>())!;
  return { m, c, llamadas, aceptar, soloPersona, subir, foto };
}

describe('C-SIN-LECTURA-CON-MOTIVO', () => {
  it('la casilla marcada con el aviso anterior ya no deja la foto sin lectura', async () => {
    const e = await escenario();
    await e.aceptar();
    await e.subir();
    expect(e.llamadas.n).toBeGreaterThanOrEqual(1);
    const f = await e.foto();
    expect(f.color).not.toBe('sin_ia');
    expect(f.motivo).toBe('');
  });

  it('quien eligió revisión solo por una persona queda sin lectura, con su motivo, sin llamar al proveedor', async () => {
    const e = await escenario();
    await e.soloPersona();
    await e.subir();
    expect(e.llamadas.n).toBe(0);
    expect(await e.foto()).toEqual({ color: 'sin_ia', motivo: 'sin_permiso' });
    // La ficha del panel lo dice (antes solo «sin lectura automática»).
    const cedula = (await fichaKyc(e.m.DB, e.c.id)).documentos.find((d) => d.clave === 'cedula');
    expect(cedula?.ia).toMatchObject({ color: 'sin_ia', motivo: 'sin_permiso' });
  });

  it('la ficha agrupa los motivos en lo que el equipo necesita leer', () => {
    expect(motivoParaFicha('aviso_anterior')).toBe('aviso_anterior');
    expect(motivoParaFicha('sin_permiso')).toBe('sin_permiso');
    expect(motivoParaFicha('tope_dia')).toBe('tope_dia');
    for (const m of ['tiempo', 'red', 'cortada', 'json', 'forma', 'proveedor_402', 'sin_llave'])
      expect(motivoParaFicha(m)).toBe('proveedor');
    for (const m of ['', 'a_mano', 'no_se_pide', 'sin_foto', null])
      expect(motivoParaFicha(m)).toBeNull();
  });

  it('quien no contestó el aviso también tiene su foto leída', async () => {
    const e = await escenario();
    await e.subir();
    expect(e.llamadas.n).toBeGreaterThanOrEqual(1);
    expect((await e.foto()).color).not.toBe('sin_ia');
  });

  it('con el permiso de hoy, la foto leída no lleva motivo', async () => {
    const e = await escenario();
    await e.aceptar(VERSION_AVISO_IA);
    await e.subir();
    expect(e.llamadas.n).toBeGreaterThanOrEqual(1);
    const f = await e.foto();
    expect(f.color).not.toBe('sin_ia');
    expect(f.motivo).toBe('');
  });

  const tiempo = Object.assign(new Error('se acabó el tiempo'), { name: 'TimeoutError' });
  const fallos: [string, LlamadaIa][] = [
    ['proveedor_429', async () => Promise.reject(new FalloIa('proveedor_429', 'DeepSeek 429'))],
    ['tiempo', async () => Promise.reject(tiempo)],
    ['red', async () => Promise.reject(new TypeError('fetch failed'))],
    ['cortada', async () => ({ ...BUENA, cortada: true })],
    ['json', async () => ({ ...BUENA, texto: 'esto no es JSON' })],
    ['forma', async () => ({ ...BUENA, texto: JSON.stringify({ clase: 'un_gato' }) })],
  ];
  it.each(fallos)('el fallo del proveedor queda escrito: %s', async (motivo, modelo) => {
    const e = await escenario(modelo);
    await e.aceptar(VERSION_AVISO_IA);
    await e.subir();
    expect(await e.foto()).toEqual({ color: 'sin_ia', motivo });
  });

  it('con el tope del día gastado queda «tope_dia» y sin llave «sin_llave», sin llamar', async () => {
    const tope = await escenario(undefined, { TOPE_VERIFICACION_IA_CENTAVOS: '0' });
    await tope.aceptar(VERSION_AVISO_IA);
    await tope.subir();
    expect(tope.llamadas.n).toBe(0);
    expect((await tope.foto()).motivo).toBe('tope_dia');
    const llave = await escenario(undefined, { DEEPSEEK_API_KEY: '' });
    await llave.aceptar(VERSION_AVISO_IA);
    await llave.subir();
    expect(llave.llamadas.n).toBe(0);
    expect((await llave.foto()).motivo).toBe('sin_llave');
  });

  it('la foto que quedó sin lectura por elegir a una persona se lee sola al volver a encender la revisión automática', async () => {
    const e = await escenario();
    await e.soloPersona();
    await e.subir();
    expect((await e.foto()).motivo).toBe('sin_permiso');
    await e.aceptar(VERSION_AVISO_IA);
    expect(e.llamadas.n).toBeGreaterThanOrEqual(1);
    const f = await e.foto();
    expect(f.color).not.toBe('sin_ia');
    expect(f.motivo).toBe('');
  });

  it('el canario cuenta las fotos del último día: las leídas y las sin lectura por motivo', async () => {
    const e = await escenario();
    await e.soloPersona();
    await e.subir();
    const otro = await e.m.cuenta('repartidor', 'Otro Ejemplo');
    await e.m.llamar(
      'POST',
      '/datos/conductor/aviso-ia',
      { acepto: true, plataforma: 'web', aviso: VERSION_AVISO_IA },
      otro.token,
    );
    const r = await e.m.crudo('/datos/conductor/verificacion/foto/doc_frente?origen=camara', {
      method: 'POST',
      headers: { authorization: `Bearer ${otro.token}`, 'content-type': 'image/jpeg' },
      body: JPEG,
    });
    expect(r.status).toBe(201);
    // Una foto de antes del arreglo (sin motivo guardado) se cuenta como «sin_dato».
    await e.m.DB.prepare(
      "INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, ia_color) VALUES ('vieja', ?, 'seguro', 'k', 'sin_ia')",
    )
      .bind(e.c.id)
      .run();
    const salud = await e.m.llamar('GET', '/datos/salud');
    expect(salud.datos.detalles.verificacion_ia).toEqual({
      leidas24h: 1,
      sinLectura24h: { sin_permiso: 1, sin_dato: 1 },
    });
  });

  it('motivoDeFallo traduce cada fallo a su código', () => {
    expect(motivoDeFallo(new FalloIa('proveedor_500', 'x'))).toBe('proveedor_500');
    expect(motivoDeFallo(tiempo)).toBe('tiempo');
    expect(motivoDeFallo(new SyntaxError('x'))).toBe('json');
    expect(motivoDeFallo('otra cosa')).toBe('red');
  });
});
