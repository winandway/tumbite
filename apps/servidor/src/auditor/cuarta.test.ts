import { describe, expect, it, vi } from 'vitest';
import { AHORA, escenario } from '../pruebas/auditor';
import { medirEnSeco, totalesEnSeco } from './enSeco';
import type * as Estados from './estados';
import { asuntosDe, resumenAuditor } from './lecturas';
import { aSql } from './reglas';
import { elegirMuestra, escribirMuestra } from './muestra';
import { reclamaDe } from './temas';

/**
 * C-CAMILA-AUDITOR (26 dic 2026) — todos los países. Lo que el revisor devolvió por cuarta vez: sin respuesta
 * no hay plazo, un asunto que falla no tumba la vuelta, de quién depende lo dice el registro, el reclamo de
 * saldo es una lista en positivo, lo atendido tarde y las fechas de historia. Todo es inventado.
 */
const falla = vi.hoisted(() => ({ tema: '' }));
vi.mock('./estados', async (original) => {
  const real = await original<typeof Estados>();
  return {
    ...real,
    decidirEstado: (d: Parameters<typeof real.decidirEstado>[0]) => {
      if (falla.tema && d.asunto.temas.includes(falla.tema)) throw new Error('fallo inventado');
      return real.decidirEstado(d);
    },
  };
});

const NO_CONECTA = 'No me puedo conectar';
const RECARGA = 'No me aparece mi recarga';
/** Trae un solo tema: «no me aparece» da también «Fallo de la app», y con ese no se confirma. */
const NO_CAE = 'No me cae la recarga';
const LICENCIA = 'No me han aprobado la licencia';
const TODOS = { sql: '', valores: [] };
type Escenario = Awaited<ReturnType<typeof escenario>>;
const nuevo = (e: Escenario) => e.persona({ rol: 'repartidor' });
const conductor = async (e: Escenario, texto: string, horas = 100) => {
  const p = await nuevo(e);
  return { ...p, asunto: await e.pregunta(p, texto, horas) };
};

describe('C-CAMILA-AUDITOR · sin respuesta no hay plazo', () => {
  it('con un pedido o un papel esperando al equipo, «Pendiente»; si no, «Sin evidencia suficiente»', async () => {
    const e = await escenario();
    const sinContestar = async (texto: string) => {
      const p = await nuevo(e);
      return { ...p, asunto: await e.dice(p, 'persona', texto, 100) };
    };
    const recarga = await sinContestar(RECARGA);
    await e.recarga(recarga.cuenta, 101, null, 'pendiente');
    const licencia = await sinContestar(LICENCIA);
    await e.documento(licencia.cuenta, 'pendiente', 150, null);
    const insiste = await conductor(e, RECARGA);
    await e.recarga(insiste.cuenta, 101, null, 'pendiente');
    await e.dice(insiste, 'persona', RECARGA, 98);
    const sinPedido = await sinContestar(RECARGA);
    const rechazada = await sinContestar(RECARGA);
    await e.recarga(rechazada.cuenta, 103, 101, 'rechazada');
    const conecta = await sinContestar(NO_CONECTA);
    await e.conexion(conecta.cuenta, 101, 'rechazado');
    expect(await e.vuelta()).toMatchObject({ avanzo: true });
    // Al primer reclamo sí le contestaron, y su plazo venció: volver a escribir no lo corre.
    expect(await e.asunto(insiste.asunto)).toMatchObject({
      estado: 'fallido',
      razon: 'sigue_sin_atender',
      depende: 'equipo',
    });
    for (const { asunto } of [recarga, licencia])
      expect(await e.asunto(asunto)).toMatchObject({
        estado: 'pendiente',
        razon: 'falta_aprobacion',
      });
    for (const { asunto } of [sinPedido, rechazada, conecta])
      expect(await e.asunto(asunto)).toMatchObject({
        estado: 'sin_evidencia',
        razon: 'sin_respuesta',
      });
    // Sin cambios, la vuelta siguiente no escribe nada.
    expect(await e.vuelta()).toMatchObject({ leidos: 0, cambiados: 0 });
  });
});

describe('C-CAMILA-AUDITOR · nada supone que siempre hay cuenta, mensaje, fecha o respuesta', () => {
  it('una base vacía, y personas sin cuenta, sin respuesta o con una fecha que no se entiende', async () => {
    const vacia = await escenario();
    expect(await vacia.vuelta()).toMatchObject({ leidos: 0, avanzo: true });
    const nada = await medirEnSeco(vacia.DB, { ahora: AHORA });
    expect(totalesEnSeco(nada)).toMatchObject({ total: 0, porTema: [] });
    expect(elegirMuestra(nada.asuntos, 20, 1).elegidos).toEqual([]);
    expect((await resumenAuditor(vacia.DB, TODOS, AHORA)).totales.asuntos).toBe(0);

    const e = await escenario();
    const sinCuenta = await e.persona();
    const suyo = await e.dice(sinCuenta, 'persona', RECARGA, 100);
    // El único mensaje de esta persona no tiene una fecha que se entienda.
    const rara = await nuevo(e);
    await e.dice(rara, 'persona', RECARGA, 100);
    await e.q("UPDATE camila_mensajes SET creado_en = 'sin fecha' WHERE persona_id = ?", rara.id);
    expect(await e.vuelta()).toMatchObject({ leidos: 2, avanzo: true });
    expect(await e.asunto(suyo)).toMatchObject({
      estado: 'sin_evidencia',
      razon: 'sin_respuesta',
      respuesta_en: null,
    });
    const seco = await medirEnSeco(e.DB, { ahora: AHORA });
    expect(seco.asuntos.map((a) => a.id)).toEqual([suyo]);
    const muestra = await escribirMuestra(e.DB, elegirMuestra(seco.asuntos, 20, 1), {
      semilla: 1,
      leidas: seco.leidas,
    });
    expect(muestra).toContain('Contestó: nadie');
    // La lista del panel, con una evidencia guardada que no se puede leer.
    await e.q("UPDATE auditor_asuntos SET evidencia = 'rota'");
    const l = await asuntosDe(e.DB, TODOS, { hasta: aSql(AHORA), estado: 'sin_evidencia' });
    expect(l.asuntos).toMatchObject([{ id: suyo, evidencia: [], respuesta_en: null }]);
  });

  it('una evidencia guardada que no se puede leer no tumba la vuelta', async () => {
    const e = await escenario();
    const p = await conductor(e, NO_CONECTA);
    await e.conexion(p.cuenta, 101, 'rechazado');
    await e.conexion(p.cuenta, 95);
    await e.vuelta({ horas: 60 });
    await e.q("UPDATE auditor_asuntos SET evidencia = 'rota', revisar_hasta = NULL");
    const vuelve = await e.pregunta(p, NO_CONECTA, 50);
    expect(await e.vuelta()).toMatchObject({ avanzo: true });
    expect(await e.asunto(vuelve)).not.toBeNull();
  });
});

describe('C-CAMILA-AUDITOR · un asunto que falla no tumba la vuelta, y se ve', () => {
  it('los demás se miden, el que falló se cuenta aparte y se vuelve a mirar', async () => {
    const e = await escenario();
    const bien = await conductor(e, NO_CONECTA);
    await e.conexion(bien.cuenta, 101, 'rechazado');
    await e.conexion(bien.cuenta, 95);
    const roto = await conductor(e, NO_CAE);
    await e.recarga(roto.cuenta, 101, 90, 'aprobada');
    falla.tema = 'saldo_recarga';
    try {
      expect(await e.vuelta()).toMatchObject({ avanzo: true, errores: 1 });
      expect(await e.asunto(bien.asunto)).toMatchObject({ estado: 'resuelto_confirmado' });
      expect(await e.asunto(roto.asunto)).toMatchObject({
        estado: 'sin_evidencia',
        razon: 'no_se_pudo_medir',
      });
      const r = await resumenAuditor(e.DB, TODOS, AHORA);
      expect(r.porques.find((x) => (x.clave as string) === 'error')).toMatchObject({ cuantos: 1 });
      const seco = totalesEnSeco(await medirEnSeco(e.DB, { ahora: AHORA }));
      expect(seco.porques.find((x) => (x.clave as string) === 'error')).toMatchObject({
        cuantos: 1,
      });
    } finally {
      falla.tema = '';
    }
    // Arreglado el fallo, la vuelta siguiente lo mide sin que la persona vuelva a escribir.
    expect(await e.vuelta()).toMatchObject({ errores: 0, cambiados: 1 });
    expect(await e.asunto(roto.asunto)).toMatchObject({ estado: 'resuelto_confirmado' });
  });
});

describe('C-CAMILA-AUDITOR · en conexión, de quién depende lo dice la fila del rechazo', () => {
  it('por revisar, del equipo; versión vieja o papel sin subir, de la persona; lo demás, sin saber', async () => {
    const e = await escenario();
    const casos = [
      ['servicio_sin_aprobar:pendiente_aprobacion', 'equipo'],
      ['version_vieja:actualizar_app', 'persona'],
      ['documento_pendiente:documento', 'persona'],
      ['documento_pendiente:licencia', 'persona'],
      ['foto_vehiculo:foto_vehiculo', 'persona'],
      ['cara:cara', 'persona'],
      // La fila no dice si le falta subirlo a ella o revisarlo al equipo.
      ['documento_pendiente:requisitos_faltantes', 'sin_saber'],
      ['cuenta_sin_aprobar:kyc', 'sin_saber'],
      ['vehiculo_sin_aprobar:vehiculo_incompatible', 'sin_saber'],
      ['fallo_servidor:excepcion', 'sin_saber'],
      ['uno_que_no_existe', 'sin_saber'],
    ] as const;
    const ids: [string, string][] = [];
    for (const [porque, quien] of casos) {
      const p = await conductor(e, NO_CONECTA);
      await e.conexion(p.cuenta, 90, 'rechazado', 1, porque);
      ids.push([p.asunto, `${porque} ${quien}`]);
    }
    await e.vuelta();
    const salen: string[] = [];
    for (const [id, cual] of ids) {
      const a = await e.asunto(id);
      expect(a, cual).toMatchObject({ estado: 'fallido', razon: 'senal_contraria' });
      salen.push(`${cual.split(' ')[0] ?? ''} ${a?.depende ?? ''}`);
    }
    expect(salen).toEqual(ids.map(([, cual]) => cual));
    const { dependen } = await resumenAuditor(e.DB, TODOS, AHORA);
    expect(dependen.map((x) => x.clave)).toEqual(['equipo', 'persona', 'sin_saber']);
  });
});

describe('C-CAMILA-AUDITOR · saldo: el reclamo es que una recarga SUYA no llegó', () => {
  const vale = (x: string) => reclamaDe('saldo_recarga', x);

  it('la lista es en positivo: lo que no está en ella no vale', () => {
    for (const x of [
      'No me cae la recarga',
      RECARGA,
      'No veo mi recarga',
      'Aún no se refleja la recarga',
      'No me ha llegado la recarga que hice ayer',
      'La recarga no me ha llegado',
      'Hice la recarga y no me aparece',
      'Mi recarga sigue pendiente',
      'No me han aprobado la recarga',
      'Hice un pago móvil para el saldo y sigue pendiente',
      'My recharge has not arrived',
      "I can't see my top-up",
      'My recharge is still pending',
    ])
      expect(vale(x), x).toBe(true);
    for (const x of [
      // Niega haberla hecho.
      'Esa recarga no es mía y no me aparece en ningún lado',
      'No me aparece la recarga, yo no la hice',
      'Yo no pedí esa recarga, sigue pendiente',
      'No reconozco esa recarga que no me ha llegado',
      'I never made this recharge and my recharge is still pending',
      'I did not recharge',
      'I did not request it: my recharge has not arrived',
      'No hice ninguna recarga',
      // De otra persona.
      'No me aparece la recarga de mi hermano',
      // Un cobro o un descuento.
      'No me aparece la recarga y me cobraron comisión',
      'Me descontaron la recarga',
      'My recharge has not arrived and you charged me',
      // Habla de recargas, pero no dice que no llegó.
      'No sé cómo hacer una recarga',
      'La app no me deja recargar',
      '¿Cuánto es lo mínimo de la recarga? No entiendo',
      'Hice la recarga y no me ha llegado el bono',
      'No me ha llegado el pago móvil del pasajero',
    ])
      expect(vale(x), x).toBe(false);
  });

  it('pedida por esa cuenta antes del reclamo, sin aprobar en ese momento, y la única', async () => {
    const e = await escenario();
    const con = async (recargas: [pedida: number, atendida: number][]) => {
      const p = await conductor(e, NO_CAE);
      for (const [pedida, atendida] of recargas)
        await e.recarga(p.cuenta, pedida, atendida, 'aprobada');
      return p;
    };
    const buena = await con([
      // Una vieja, aprobada antes de escribir, no estorba.
      [150, 140],
      [101, 90],
    ]);
    const despuesDelReclamo = await con([[99.5, 90]]);
    const dos = await con([
      [102, 90],
      [101, 90],
    ]);
    const yaAprobada = await con([[102, 100.5]]);
    // Lo niega en otro mensaje, antes de la respuesta.
    const niega = await nuevo(e);
    const negada = await e.dice(niega, 'persona', RECARGA, 100);
    await e.dice(niega, 'persona', 'Esa recarga no es mía', 99.5);
    await e.dice(niega, 'camila', 'Te explico cómo se hace.', 99);
    await e.recarga(niega.cuenta, 101, 90, 'aprobada');
    await e.vuelta();
    expect(await e.asunto(buena.asunto)).toMatchObject({ estado: 'resuelto_confirmado' });
    expect(await e.asunto(despuesDelReclamo.asunto)).toMatchObject({
      estado: 'sin_evidencia',
      razon: 'sin_antes',
    });
    expect(await e.asunto(dos.asunto)).toMatchObject({
      estado: 'sin_evidencia',
      razon: 'otra_cosa',
    });
    expect(await e.asunto(yaAprobada.asunto)).toMatchObject({ estado: 'sin_evidencia' });
    expect(await e.asunto(negada)).toMatchObject({
      estado: 'sin_evidencia',
      razon: 'reclamo_no_claro',
    });
  });
});

describe('C-CAMILA-AUDITOR · atendido tarde', () => {
  it('es «No resuelto» y dice que se atendió tarde, igual por hora que al medir después', async () => {
    const e = await escenario();
    // Su plazo son 24 horas desde la respuesta (hace 99): se atiende hace 60.
    const recarga = await conductor(e, RECARGA);
    await e.recarga(recarga.cuenta, 101, 60, 'aprobada');
    const negada = await conductor(e, RECARGA);
    await e.recarga(negada.cuenta, 101, 60, 'rechazada');
    // Y 72 para un papel.
    const licencia = await conductor(e, LICENCIA);
    await e.aprobarLicencia(licencia.cuenta, 150, [{ horas: 10, antes: 'pendiente' }]);
    const suyos = [recarga, negada, licencia].map((x) => x.asunto);
    await e.vuelta({ horas: 90 });
    for (const id of suyos)
      expect(await e.asunto(id)).toMatchObject({
        estado: expect.not.stringMatching('fallido') as string,
      });
    await e.vuelta({ horas: 20 });
    expect(await e.asunto(licencia.asunto)).toMatchObject({
      estado: 'fallido',
      razon: 'sigue_sin_atender',
    });
    await e.vuelta();
    const seco = new Map(
      (await medirEnSeco(e.DB, { ahora: AHORA })).asuntos.map((a) => [a.id, a] as const),
    );
    for (const id of suyos) {
      const igual = { estado: 'fallido', razon: 'se_atendio_tarde', depende: 'equipo' };
      expect(await e.asunto(id), id).toMatchObject(igual);
      expect(seco.get(id), id).toMatchObject(igual);
    }
    // Y ya no se vuelve a mirar la recarga: no puede cambiar.
    expect((await e.asunto(recarga.asunto))?.revisar_hasta).toBeNull();
    const l = await asuntosDe(e.DB, TODOS, { hasta: aSql(AHORA), estado: 'fallido' });
    expect(l.asuntos.map((a) => a.id).sort()).toEqual([...suyos].sort());
  });

  it('justo en el último segundo del plazo todavía es a tiempo', async () => {
    const e = await escenario();
    const p = await conductor(e, NO_CAE);
    await e.recarga(p.cuenta, 101, 99 - 24, 'aprobada');
    const tarde = await conductor(e, RECARGA);
    await e.recarga(tarde.cuenta, 101, 99 - 24 - 1 / 3600, 'aprobada');
    await e.vuelta();
    expect(await e.asunto(p.asunto)).toMatchObject({ estado: 'resuelto_confirmado' });
    expect(await e.asunto(tarde.asunto)).toMatchObject({ razon: 'se_atendio_tarde' });
  });
});

describe('C-CAMILA-AUDITOR · desde cuándo hay historia', () => {
  it('es fija por tipo; la de los papeles del conductor la guarda la primera vuelta y no cambia', async () => {
    const e = await escenario();
    const historia = async () =>
      new Map(
        (await resumenAuditor(e.DB, TODOS, AHORA)).bases[0]?.historia.map((h) => [
          h.tema as string,
          h.desde,
        ]),
      );
    expect(await historia()).toEqual(
      new Map([
        ['conectarse', '2026-12-26 19:00:00'],
        ['papeles_vehiculo', '2026-10-15 17:00:00'],
        ['papeles_conductor', null],
        ['saldo_recarga', '2026-12-14 12:00:00'],
      ]),
    );
    await conductor(e, NO_CONECTA, 30);
    await e.vuelta({ horas: 5 });
    expect((await historia()).get('papeles_conductor')).toBe(e.hace(5));
    await conductor(e, NO_CONECTA, 4);
    await e.vuelta();
    expect((await historia()).get('papeles_conductor')).toBe(e.hace(5));
  });

  it('abrir la pestaña no lee la bitácora del equipo ni las tablas de origen', async () => {
    const e = await escenario();
    const vistas: string[] = [];
    const db = new Proxy(e.DB, {
      get(t, prop) {
        if (prop === 'prepare')
          return (sql: string) => {
            vistas.push(sql);
            return t.prepare(sql);
          };
        const v = Reflect.get(t, prop, t) as unknown;
        return typeof v === 'function' ? (v as (...x: unknown[]) => unknown).bind(t) : v;
      },
    });
    await resumenAuditor(db, TODOS, AHORA);
    expect(vistas.length).toBeGreaterThan(0);
    expect(
      vistas.filter((x) => /auditoria_admin|conexion_intentos|recargas_pago_movil/.test(x)),
    ).toEqual([]);
  });
});
