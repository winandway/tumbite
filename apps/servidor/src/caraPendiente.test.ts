import { afterEach, describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { compararCarasPendientes } from './caraPendiente';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { abrirCaracas } from './pruebas/motoVe';
import { ROBOT_ID } from './robotIdentidad';
import { TAREAS_RELOJ } from './rutas/operacion';
import { ponerAlDiaIdentidad, revisarPendientesConIa } from './rutas/verificacionConductor';
import {
  INSTRUCCION_CARAS,
  type PedidoIa,
  type RespuestaIa,
  SISTEMA_CARAS,
  caraPorRehacer,
  colorDeCaras,
  usarModeloVerificacion,
} from './verificacionIa';

/**
 * C-CARA-PENDIENTE (13 dic 2026, fallo real en producción) — todos los países. 75 conductores con la
 * cédula ya leída en verde esperaron a una persona porque la comparación de su cara había quedado «sin
 * hacer» y nada la rehacía. Ahora se rehace sola (al releer sus fotos y en el reloj) y, con todo claro,
 * la aprobación automática los aprueba sin que nadie toque nada.
 */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const respuesta = (o: unknown): RespuestaIa => ({
  texto: JSON.stringify(o),
  entrada: 1300,
  salida: 150,
});
afterEach(() => usarModeloVerificacion(null));

async function escenario(env: Record<string, string> = {}) {
  const llamadas = { caras: 0, fotos: 0 };
  const pedidosCaras: PedidoIa[] = [];
  let caras: unknown = { resultado: 'misma', confianza: 95 };
  usarModeloVerificacion(async (_env, p) => {
    if (p.texto.includes('misma persona')) {
      llamadas.caras++;
      pedidosCaras.push(p);
      if (caras === null) throw new Error('el lector no contesta');
      return respuesta(caras);
    }
    llamadas.fotos++;
    return respuesta({
      clase: 'identidad_frente',
      legible: true,
      vencido: 'no',
      confianza: 95,
      numero: 'V-00000001',
    });
  });
  const m = mundo(
    { DEEPSEEK_API_KEY: 'llave-de-mentira-para-pruebas-000000', ...env },
    { host: 'staging.tumbite.com' },
  );
  const entorno = { DB: m.DB, ...m.extra } as unknown as Env;
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  expect((await abrirCaracas({ m, admin, cliente })).estado).toBe(201);
  expect(
    (
      await m.llamar(
        'PUT',
        '/datos/admin/robot-identidad',
        { activo: true, topeHora: 20, muestraDia: 5 },
        admin.token,
      )
    ).estado,
  ).toBe(200);
  /**
   * Un conductor como los 75: identidad enviada, sus dos fotos ya leídas en verde y la comparación de
   * la cara guardada «sin hacer» hace `horas`.
   */
  const conductor = async (
    nombre: string,
    o: { horas?: number; soloPersona?: boolean; sinComparacion?: boolean } = {},
  ) => {
    const r = await m.cuenta('repartidor', nombre);
    expect(
      (await m.llamar('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id }, r.token)).estado,
    ).toBe(200);
    await m.DB.prepare("UPDATE usuarios SET fecha_nacimiento = '1990-01-01' WHERE id = ?")
      .bind(r.id)
      .run();
    await m.DB.prepare(
      `INSERT INTO kyc (usuario_id, estado, doc_frente, selfie, enviado_en)
       VALUES (?, 'pendiente', ?, ?, datetime('now', '-3 hours'))
       ON CONFLICT(usuario_id) DO UPDATE SET estado = 'pendiente', doc_frente = excluded.doc_frente,
         selfie = excluded.selfie, enviado_en = excluded.enviado_en`,
    )
      .bind(r.id, `kyc/${r.id}/doc`, `kyc/${r.id}/cara`)
      .run();
    for (const [paso, clave] of [
      ['doc_frente', `kyc/${r.id}/doc`],
      ['cara', `kyc/${r.id}/cara`],
    ] as const) {
      await (m.extra.BUCKET as R2Bucket).put(clave, JPEG);
      await m.DB.prepare(
        `INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, ia_color, ia_clase, ia_confianza, ia_json)
         VALUES (?, ?, ?, ?, 'VE', 'verde', ?, 95, ?)`,
      )
        .bind(
          crypto.randomUUID(),
          r.id,
          paso,
          clave,
          paso === 'cara' ? 'cara' : 'identidad_frente',
          JSON.stringify({
            clase: paso === 'cara' ? 'cara' : 'identidad_frente',
            legible: true,
            vencido: 'no',
            numero:
              paso === 'cara' ? '' : `V-${r.id.replace(/\D/g, '').slice(0, 8).padEnd(8, '7')}`,
            confianza: 95,
          }),
        )
        .run();
    }
    if (!o.sinComparacion)
      await m.DB.prepare(
        `INSERT INTO verificacion_caras (conductor_id, resultado, confianza, color, comparado_en)
         VALUES (?, 'sin_ia', NULL, 'sin_ia', datetime('now', ?))`,
      )
        .bind(r.id, `-${o.horas ?? 3} hours`)
        .run();
    if (o.soloPersona)
      await m.DB.prepare(
        "INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version) VALUES (?, 0, 'aviso/android/perfil')",
      )
        .bind(r.id)
        .run();
    return r;
  };
  const kyc = (id: string) =>
    m.DB.prepare('SELECT estado, revisado_por AS por FROM kyc WHERE usuario_id = ?')
      .bind(id)
      .first<{ estado: string; por: string | null }>();
  const cara = (id: string) =>
    m.DB.prepare('SELECT resultado, color FROM verificacion_caras WHERE conductor_id = ?')
      .bind(id)
      .first<{ resultado: string; color: string }>();
  /** Como quedaron las de producción del 12 al 15 dic: «dudoso 55» con la instrucción vieja (0). */
  const dudosoViejo = (id: string, horas = 3) =>
    m.DB.prepare(
      `UPDATE verificacion_caras SET resultado = 'dudoso', confianza = 55, color = 'amarillo', instruccion = 0,
         comparado_en = datetime('now', ?) WHERE conductor_id = ?`,
    )
      .bind(`-${horas} hours`, id)
      .run();
  const vuelta = () => compararCarasPendientes(entorno, m.DB, ponerAlDiaIdentidad);
  return {
    m,
    entorno,
    llamadas,
    pedidosCaras,
    dudosoViejo,
    conductor,
    kyc,
    cara,
    vuelta,
    contestar: (o: unknown) => {
      caras = o;
    },
  };
}

describe('C-CARA-PENDIENTE: la comparación de la cara que faltó se rehace sola', () => {
  it('el reloj la rehace y, con todo claro, la identidad queda aprobada sin que nadie toque nada', async () => {
    const e = await escenario();
    const a = await e.conductor('Cara Sin Comparar');
    expect(await e.vuelta()).toEqual({ conductores: 1, comparadas: 1, aprobadas: 1 });
    expect(await e.cara(a.id)).toEqual({ resultado: 'misma', color: 'verde' });
    expect(await e.kyc(a.id)).toEqual({ estado: 'aprobado', por: ROBOT_ID });
    expect(e.llamadas.caras).toBe(1);
    // Ya no queda nadie: una lectura y ninguna llamada más.
    expect(await e.vuelta()).toEqual({ conductores: 0, comparadas: 0, aprobadas: 0 });
    expect(e.llamadas.caras).toBe(1);
  });

  it('también la hace si nunca se guardó una comparación', async () => {
    const e = await escenario();
    const a = await e.conductor('Sin Fila', { sinComparacion: true });
    expect((await e.vuelta()).aprobadas).toBe(1);
    expect((await e.kyc(a.id))?.estado).toBe('aprobado');
  });

  it('un conductor por vuelta, primero el que más lleva esperando', async () => {
    const e = await escenario();
    const a = await e.conductor('Llegó Primero');
    const b = await e.conductor('Espera Más');
    await e.m.DB.prepare(
      "UPDATE kyc SET enviado_en = datetime('now', '-9 hours') WHERE usuario_id = ?",
    )
      .bind(b.id)
      .run();
    expect((await e.vuelta()).conductores).toBe(1);
    expect((await e.kyc(b.id))?.estado).toBe('aprobado');
    expect((await e.kyc(a.id))?.estado).toBe('pendiente');
    expect((await e.vuelta()).aprobadas).toBe(1);
    expect((await e.kyc(a.id))?.estado).toBe('aprobado');
  });

  it('si el lector falla no insiste en cada vuelta: vuelve a esa persona después de una hora', async () => {
    const e = await escenario();
    const a = await e.conductor('Lector Caído');
    e.contestar(null);
    expect(await e.vuelta()).toEqual({ conductores: 1, comparadas: 1, aprobadas: 0 });
    expect((await e.cara(a.id))?.resultado).toBe('sin_ia');
    expect((await e.kyc(a.id))?.estado).toBe('pendiente');
    const antes = e.llamadas.caras;
    expect((await e.vuelta()).conductores).toBe(0);
    expect(e.llamadas.caras).toBe(antes);
    // Pasada la hora, lo intenta otra vez y esta vez sale.
    await e.m.DB.prepare(
      "UPDATE verificacion_caras SET comparado_en = datetime('now', '-2 hours') WHERE conductor_id = ?",
    )
      .bind(a.id)
      .run();
    e.contestar({ resultado: 'misma', confianza: 95 });
    expect((await e.vuelta()).aprobadas).toBe(1);
  });

  it('una cara que no coincide queda para una persona: se compara, no se aprueba', async () => {
    const e = await escenario();
    const a = await e.conductor('Cara Dudosa');
    e.contestar({ resultado: 'dudoso', confianza: 40 });
    expect(await e.vuelta()).toEqual({ conductores: 1, comparadas: 1, aprobadas: 0 });
    expect((await e.cara(a.id))?.resultado).toBe('dudoso');
    expect((await e.kyc(a.id))?.estado).toBe('pendiente');
    // Ya tiene su comparación: no se vuelve a gastar en ella.
    expect((await e.vuelta()).conductores).toBe(0);
  });

  it('nunca a quien eligió revisión solo por una persona', async () => {
    const e = await escenario();
    const a = await e.conductor('Prefiere Persona', { soloPersona: true });
    expect((await e.vuelta()).conductores).toBe(0);
    expect(e.llamadas.caras).toBe(0);
    expect((await e.kyc(a.id))?.estado).toBe('pendiente');
  });

  it('nunca al conductor de iPhone que todavía no dio su «sí» (C-IPHONE-ESPERA-EL-SI)', async () => {
    const e = await escenario();
    const a = await e.conductor('De iPhone');
    await e.m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, app) VALUES (?, ?, 'ios', 'repartidor')",
    )
      .bind(`aparato-${a.id}`, a.id)
      .run();
    expect((await e.vuelta()).conductores).toBe(0);
    expect(e.llamadas.caras).toBe(0);
  });

  it('con el tope de gasto del día lleno no compara ni aprueba, y no insiste', async () => {
    const e = await escenario({ TOPE_VERIFICACION_IA_CENTAVOS: '0' });
    const a = await e.conductor('Tope Lleno');
    expect(await e.vuelta()).toEqual({ conductores: 1, comparadas: 1, aprobadas: 0 });
    expect(e.llamadas.caras).toBe(0);
    expect((await e.kyc(a.id))?.estado).toBe('pendiente');
    expect((await e.vuelta()).conductores).toBe(0);
  });

  it('al releer las fotos atrasadas de alguien, su cara se compara y se aprueba en el momento', async () => {
    const e = await escenario();
    const a = await e.conductor('Foto Atrasada');
    // Como quedaron los 75: la foto de la cédula sin lectura y la comparación sin hacer.
    await e.m.DB.prepare(
      "UPDATE verificacion_fotos SET ia_color = 'sin_ia', ia_clase = '', ia_confianza = NULL, ia_json = '', ia_motivo = 'aviso_anterior' WHERE conductor_id = ? AND paso = 'doc_frente'",
    )
      .bind(a.id)
      .run();
    expect(await revisarPendientesConIa(e.entorno, e.m.DB, { id: a.id })).toBeGreaterThan(0);
    expect(await e.cara(a.id)).toEqual({ resultado: 'misma', color: 'verde' });
    expect(await e.kyc(a.id)).toEqual({ estado: 'aprobado', por: ROBOT_ID });
  });

  it('va en el reloj como trabajo de fondo (llama a la IA: nunca delante de las tareas de cada minuto)', () => {
    const t = TAREAS_RELOJ.find((x) => x.nombre === 'cara_pendiente');
    expect(t?.fondo).toBe(true);
    expect(t?.cada).toBeUndefined();
  });
});

describe('C-CARA-INSTRUCCION: el «dudoso» de la instrucción vieja se rehace solo, una vez', () => {
  it('la instrucción no manda dudar por una foto del documento pequeña o vieja (la cédula venezolana siempre lo es)', () => {
    expect(SISTEMA_CARAS).not.toMatch(/muy pequeña, vieja o borrosa/);
    expect(SISTEMA_CARAS).toMatch(/NO es motivo de duda/);
    expect(SISTEMA_CARAS).toMatch(/rasgos que no cambian con los años/);
    // La regla de oro sigue igual: verde solo con «misma» y 80 o más; «dudoso» nunca es verde.
    expect(SISTEMA_CARAS).toMatch(/Ante una duda real, «dudoso»/);
    expect(colorDeCaras('misma', 79)).toBe('amarillo');
    expect(colorDeCaras('dudoso', 99)).toBe('amarillo');
    expect(INSTRUCCION_CARAS).toBeGreaterThanOrEqual(1);
  });

  it('qué se rehace: lo que falta, lo sin lectura y el «dudoso» viejo; nunca «misma», «distinta» ni el «dudoso» de hoy', () => {
    expect(caraPorRehacer(null, null)).toBe(true);
    expect(caraPorRehacer('sin_ia', 0)).toBe(true);
    expect(caraPorRehacer('dudoso', 0)).toBe(true);
    expect(caraPorRehacer('dudoso', INSTRUCCION_CARAS)).toBe(false);
    expect(caraPorRehacer('misma', 0)).toBe(false);
    expect(caraPorRehacer('distinta', 0)).toBe(false);
  });

  it('el reloj rehace el «dudoso 55» viejo con la instrucción de hoy y, si sale clara, la aprueba sola', async () => {
    const e = await escenario();
    const a = await e.conductor('Cedula Con Foto Vieja');
    await e.dudosoViejo(a.id);
    expect(await e.vuelta()).toEqual({ conductores: 1, comparadas: 1, aprobadas: 1 });
    expect(e.pedidosCaras[0]?.sistema).toContain(SISTEMA_CARAS);
    const f = await e.m.DB.prepare(
      'SELECT resultado, instruccion FROM verificacion_caras WHERE conductor_id = ?',
    )
      .bind(a.id)
      .first<{ resultado: string; instruccion: number }>();
    expect(f).toEqual({ resultado: 'misma', instruccion: INSTRUCCION_CARAS });
    expect(await e.kyc(a.id)).toEqual({ estado: 'aprobado', por: ROBOT_ID });
  });

  it('si con la instrucción de hoy sigue «dudoso», queda para una persona y no se vuelve a gastar en ella', async () => {
    const e = await escenario();
    const a = await e.conductor('Sigue Dudoso');
    await e.dudosoViejo(a.id);
    e.contestar({ resultado: 'dudoso', confianza: 50 });
    expect(await e.vuelta()).toEqual({ conductores: 1, comparadas: 1, aprobadas: 0 });
    expect((await e.kyc(a.id))?.estado).toBe('pendiente');
    // Aunque pase la hora, ya tiene su comparación de hoy: nadie la vuelve a pedir.
    await e.m.DB.prepare(
      "UPDATE verificacion_caras SET comparado_en = datetime('now', '-5 hours') WHERE conductor_id = ?",
    )
      .bind(a.id)
      .run();
    expect((await e.vuelta()).conductores).toBe(0);
    expect(e.llamadas.caras).toBe(1);
  });

  it('respeta la hora de espera, la revisión por persona y no toca identidades ya decididas', async () => {
    const e = await escenario();
    const reciente = await e.conductor('Dudoso Reciente');
    await e.dudosoViejo(reciente.id, 0);
    const persona = await e.conductor('Prefiere Persona Dudoso', { soloPersona: true });
    await e.dudosoViejo(persona.id);
    const decidido = await e.conductor('Ya Aprobado A Mano');
    await e.dudosoViejo(decidido.id);
    await e.m.DB.prepare("UPDATE kyc SET estado = 'aprobado' WHERE usuario_id = ?")
      .bind(decidido.id)
      .run();
    expect((await e.vuelta()).conductores).toBe(0);
    expect(e.llamadas.caras).toBe(0);
  });

  it('la aprobación automática al releer también rehace el «dudoso» viejo (ponerAlDiaIdentidad)', async () => {
    const e = await escenario();
    const a = await e.conductor('Al Dia Directo');
    await e.dudosoViejo(a.id, 0);
    expect(await ponerAlDiaIdentidad(e.entorno, e.m.DB, a.id)).toEqual({
      comparada: true,
      aprobada: true,
    });
  });

  it('una «distinta» nunca se rehace sola (la decide una persona)', async () => {
    const e = await escenario();
    const a = await e.conductor('Cara Distinta');
    await e.m.DB.prepare(
      "UPDATE verificacion_caras SET resultado = 'distinta', confianza = 90, color = 'rojo', instruccion = 0 WHERE conductor_id = ?",
    )
      .bind(a.id)
      .run();
    expect((await e.vuelta()).conductores).toBe(0);
    expect(await ponerAlDiaIdentidad(e.entorno, e.m.DB, a.id)).toEqual({
      comparada: false,
      aprobada: false,
    });
  });
});
