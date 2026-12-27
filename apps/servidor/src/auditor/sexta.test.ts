import { describe, expect, it, vi } from 'vitest';
import type { Env } from '../env';
import { AHORA, escenario } from '../pruebas/auditor';
import { TAREAS_RELOJ } from '../rutas/operacion';
import type * as Asuntos from './asuntos';
import { medirEnSeco, totalesEnSeco } from './enSeco';
import { asuntosDe, resumenAuditor } from './lecturas';
import { elegirMuestra, escribirMuestra } from './muestra';
import { aSql } from './reglas';

/**
 * C-CAMILA-AUDITOR (26 dic 2026) — todos los países. La sexta vuelta: el papel reemplazado conserva su
 * historia y un «Fallido» no se borra; un error de una persona se cuenta y no tumba la vuelta; «no», «aún» y
 * «todavía» sueltos no son queja; las cortesías no son asuntos; «ya lo cargué» quita el «sigue igual»; y la
 * evidencia dice qué papel falta. Todo es inventado.
 */
const falla = vi.hoisted(() => ({ persona: '' }));
vi.mock('./asuntos', async (original) => {
  const real = await original<typeof Asuntos>();
  return {
    ...real,
    armarAsuntos: (...x: Parameters<typeof real.armarAsuntos>) => {
      if (falla.persona && x[0].some((m) => m.persona_id === falla.persona))
        throw new Error('fallo inventado');
      return real.armarAsuntos(...x);
    },
  };
});

const NO_CONECTA = 'No me puedo conectar';
const LICENCIA = 'No me han aprobado la licencia';
const RECHAZADA = 'Me rechazaron la licencia';
const TODOS = { sql: '', valores: [] };
type Escenario = Awaited<ReturnType<typeof escenario>>;
const nuevo = (e: Escenario) => e.persona({ rol: 'repartidor' });
const conductor = async (e: Escenario, texto: string, horas = 200) => {
  const p = await nuevo(e);
  return { ...p, asunto: await e.pregunta(p, texto, horas) };
};
const enSeco = async (e: Escenario, id: string, horas = 0) =>
  (await medirEnSeco(e.DB, { ahora: AHORA - horas * 3_600_000 })).asuntos.find((a) => a.id === id);
const evidenciaDe = async (e: Escenario, id: string) =>
  JSON.parse((await e.asunto(id))?.evidencia ?? '[]') as {
    uso: string;
    clase: string;
    en: string;
    tipo?: string;
  }[];

describe('C-CAMILA-AUDITOR · volver a subir un papel no borra un «Fallido»', () => {
  it('sin revisar a las 80 horas y subido otra vez a las 90: a las 100 sigue «Fallido», del equipo', async () => {
    const e = await escenario();
    const p = await conductor(e, LICENCIA);
    await e.subirPapel(p.cuenta, 250);
    const igual = { estado: 'fallido', razon: 'sigue_sin_atender', depende: 'equipo' };
    await e.vuelta({ horas: 119 });
    expect(await e.asunto(p.asunto)).toMatchObject(igual);
    const otraVez = await e.subirPapel(p.cuenta, 109);
    await e.vuelta({ horas: 99 });
    expect(await e.asunto(p.asunto)).toMatchObject(igual);
    expect(await enSeco(e, p.asunto, 99)).toMatchObject(igual);
    // Y hoy, aunque el nuevo lo aprueben después.
    await e.decidirPapel(otraVez, 95, 'aprobado');
    await e.vuelta();
    expect(await e.asunto(p.asunto)).toMatchObject(igual);
    expect(await enSeco(e, p.asunto)).toMatchObject(igual);
  });

  it('rechazado y sin subir en el plazo; después lo sube y se lo aprueban: sigue «Fallido», de la persona', async () => {
    const e = await escenario();
    const p = await conductor(e, RECHAZADA);
    await e.decidirPapel(await e.subirPapel(p.cuenta, 250), 210, 'rechazado');
    const igual = { estado: 'fallido', razon: 'sigue_rechazado', depende: 'persona' };
    await e.vuelta({ horas: 119 });
    expect(await e.asunto(p.asunto)).toMatchObject(igual);
    await e.decidirPapel(await e.subirPapel(p.cuenta, 109), 105, 'aprobado');
    for (const horas of [99, 0]) {
      await e.vuelta({ horas });
      expect(await e.asunto(p.asunto), String(horas)).toMatchObject(igual);
      expect(await enSeco(e, p.asunto, horas), String(horas)).toMatchObject(igual);
    }
    expect(await e.historial(p.asunto)).toHaveLength(1);
  });

  it('rechazado, vuelto a subir y aprobado dentro del plazo: cumple antes y después, y confirma', async () => {
    const e = await escenario();
    const camino = async (vehiculo: boolean, tipo: string, texto: string) => {
      const p = await conductor(e, texto);
      const op = { tipo, vehiculoId: vehiculo ? await e.vehiculo(p.cuenta) : '' };
      await e.decidirPapel(await e.subirPapel(p.cuenta, 250, op), 210, 'rechazado');
      await e.decidirPapel(await e.subirPapel(p.cuenta, 180, op), 150, 'aprobado');
      return p.asunto;
    };
    const propio = await camino(false, 'licencia_moto', RECHAZADA);
    const delVehiculo = await camino(true, 'seguro', 'Me rechazaron el seguro');
    // Con otro papel suyo sin aprobar, las otras condiciones siguen igual de estrictas.
    const conOtro = await conductor(e, RECHAZADA);
    await e.decidirPapel(await e.subirPapel(conOtro.cuenta, 250), 210, 'rechazado');
    await e.decidirPapel(await e.subirPapel(conOtro.cuenta, 180), 150, 'aprobado');
    await e.subirPapel(conOtro.cuenta, 300, { tipo: 'antecedentes_penales' });
    // El rechazo fue después de reclamar: antes del reclamo no constaba.
    const despues = await conductor(e, RECHAZADA);
    await e.decidirPapel(await e.subirPapel(despues.cuenta, 199.6), 199.4, 'rechazado');
    await e.decidirPapel(await e.subirPapel(despues.cuenta, 180), 150, 'aprobado');
    await e.vuelta();
    for (const id of [propio, delVehiculo]) {
      expect(await e.asunto(id)).toMatchObject({ estado: 'resuelto_confirmado' });
      expect(await enSeco(e, id)).toMatchObject({ estado: 'resuelto_confirmado' });
    }
    expect(await e.asunto(conOtro.asunto)).toMatchObject({ estado: 'parcial' });
    expect((await e.asunto(despues.asunto))?.estado).not.toMatch(/^resuelto_/);
  });

  it('dos subidas seguidas son una sola historia: una rechazada, una sin revisar y la que aprobaron', async () => {
    const e = await escenario();
    const p = await conductor(e, RECHAZADA);
    await e.decidirPapel(await e.subirPapel(p.cuenta, 250), 210, 'rechazado');
    await e.subirPapel(p.cuenta, 180);
    await e.decidirPapel(await e.subirPapel(p.cuenta, 179), 150, 'aprobado');
    const espera = await conductor(e, LICENCIA);
    await e.subirPapel(espera.cuenta, 260);
    await e.subirPapel(espera.cuenta, 250);
    await e.vuelta();
    expect(await e.asunto(p.asunto)).toMatchObject({ estado: 'resuelto_confirmado' });
    expect(await e.asunto(espera.asunto)).toMatchObject({
      estado: 'fallido',
      razon: 'sigue_sin_atender',
      depende: 'equipo',
    });
  });

  it('sin bitácora vale la fecha con su motivo; si no consta cómo estaba, ni acusa ni confirma', async () => {
    const e = await escenario();
    const con = async (motivo: string) => {
      const p = await conductor(e, RECHAZADA);
      const papel = await e.subirPapel(p.cuenta, 250);
      await e.decidirPapel(papel, 210, 'rechazado', { motivo, anota: false });
      return p;
    };
    const conMotivo = await con('No se lee');
    await e.subirPapel(conMotivo.cuenta, 109);
    const sinMotivo = await con('');
    await e.subirPapel(sinMotivo.cuenta, 109);
    await e.vuelta();
    expect(await e.asunto(conMotivo.asunto)).toMatchObject({
      estado: 'fallido',
      razon: 'sigue_rechazado',
      depende: 'persona',
    });
    expect(await e.asunto(sinMotivo.asunto)).toMatchObject({ estado: 'sin_evidencia' });
  });
});

describe('C-CAMILA-AUDITOR · el error de una persona se cuenta y la vuelta sigue', () => {
  it('al armar sus asuntos: los demás se miden, el suyo se ve y se vuelve a mirar', async () => {
    const e = await escenario();
    const roto = await conductor(e, NO_CONECTA);
    const bien = await conductor(e, NO_CONECTA);
    falla.persona = roto.id;
    try {
      expect(await e.vuelta()).toMatchObject({ avanzo: true, errores: 1 });
    } finally {
      falla.persona = '';
    }
    expect(await e.asunto(bien.asunto)).toMatchObject({ razon: 'sin_antes' });
    expect(await e.asunto(roto.asunto)).toMatchObject({
      estado: 'sin_evidencia',
      razon: 'no_se_pudo_medir',
    });
    expect(await e.vuelta()).toMatchObject({ leidos: 0, errores: 0, cambiados: 1 });
    expect(await e.asunto(roto.asunto)).toMatchObject({ razon: 'sin_antes' });
  });

  it('un «Fallido» guardado no se pierde porque un día no se pudo leer', async () => {
    const e = await escenario();
    const p = await conductor(e, NO_CONECTA, 100);
    await e.dice(p, 'persona', 'Sigue igual', 98);
    await e.vuelta({ horas: 40 });
    expect(await e.asunto(p.asunto)).toMatchObject({ estado: 'fallido' });
    await e.pregunta(p, '¿Están en mi ciudad?', 10);
    falla.persona = p.id;
    try {
      expect(await e.vuelta()).toMatchObject({ avanzo: true, errores: 1 });
    } finally {
      falla.persona = '';
    }
    expect(await e.asunto(p.asunto)).toMatchObject({ estado: 'fallido', razon: 'dice_que_sigue' });
    expect(await e.vuelta()).toMatchObject({ errores: 0 });
    expect(await e.asunto(p.asunto)).toMatchObject({ estado: 'fallido', razon: 'dice_que_sigue' });
  });

  it('al leer sus registros: la tanda no se cae, y la tarea de cada hora queda con error y cuántos', async () => {
    const ahora = Date.now();
    const e = await escenario(ahora);
    const roto = await conductor(e, LICENCIA);
    const papel = await e.subirPapel(roto.cuenta, 250);
    await e.q(
      "INSERT INTO auditoria_admin (actor_id, accion, objeto, despues_json) VALUES (?, 'conductor.documento', ?, 'rota')",
      roto.cuenta,
      `conductor:${roto.cuenta}:${papel.id}`,
    );
    const bien = await conductor(e, LICENCIA);
    await e.subirPapel(bien.cuenta, 250);
    const tarea = TAREAS_RELOJ.find((t) => t.nombre === 'auditor_camila');
    await expect(tarea?.correr({ DB: e.DB } as unknown as Env, e.DB)).rejects.toThrow(
      /1 sin medir por un error/,
    );
    // Lo de los demás quedó guardado antes de avisar.
    expect(await e.asunto(bien.asunto)).toMatchObject({ estado: 'fallido' });
    expect(await e.asunto(roto.asunto)).toMatchObject({ razon: 'no_se_pudo_medir' });
  });
});

/** Escribe, Camila contesta, y sigue la conversación: [quién, qué], una hora entre uno y otro. */
type Linea = ['persona' | 'camila' | 'equipo', string];
async function charla(e: Escenario, lineas: readonly Linea[], horas = 200) {
  const p = await nuevo(e);
  const ids: string[] = [];
  for (const [i, [autor, texto]] of lineas.entries())
    ids.push(
      await e.dice(p, autor, texto, horas - i, autor === 'equipo' ? { autorId: 'equipo-1' } : {}),
    );
  return { ...p, asunto: ids[0] ?? '' };
}
const AVISO = '¿Te llegó el aviso a tu correo?';
const FUNCIONO = '¿Te funcionó?';

describe('C-CAMILA-AUDITOR · «no», «aún» y «todavía» sueltos no son queja', () => {
  it('los cinco que se midieron mal: ninguno es la queja, y si hay una es la línea del problema', async () => {
    const e = await escenario();
    const charlas: [string, Linea[], number | null][] = [
      [
        'contesta si le llegó un aviso',
        [
          ['persona', '¿Cuándo abren en mi ciudad?'],
          ['camila', AVISO],
          ['persona', 'Aún no me ha llegado'],
          ['camila', 'Ya te lo mandé.'],
          ['persona', 'Listo, ya está disponible'],
        ],
        null,
      ],
      [
        'es una pregunta',
        [
          ['persona', '¿Qué necesito para trabajar?'],
          ['camila', 'Te explico los requisitos.'],
          ['persona', '¿Puedo seguir si aún no tengo el certificado?'],
        ],
        null,
      ],
      [
        'contesta a otra pregunta: el problema está en otra línea',
        [
          ['persona', NO_CONECTA],
          ['camila', 'Te explico cómo se hace.'],
          ['persona', 'Sigo sin poder conectarme'],
          ['camila', '¿Reiniciaste el teléfono?'],
          ['persona', 'No, todavía no'],
        ],
        2,
      ],
      [
        'habla de otras personas',
        [
          ['persona', '¿Mis compañeros ya pueden trabajar?'],
          ['camila', '¿Ya se registraron?'],
          ['persona', 'Aún no, están esperando'],
        ],
        null,
      ],
      [
        'una deducción: el reclamo está unas líneas antes',
        [
          ['persona', '¿Qué me falta?'],
          ['camila', 'Te explico cómo se revisa.'],
          ['persona', 'Mi carro sigue sin aprobar'],
          ['camila', 'El equipo revisa cada papel.'],
          ['persona', 'Entonces mi vehículo aún no ha sido aprobado'],
        ],
        2,
      ],
    ];
    const suyos: [string, string, number | null][] = [];
    for (const [cual, lineas, linea] of charlas)
      suyos.push([cual, (await charla(e, lineas)).asunto, linea]);
    await e.vuelta();
    for (const [cual, id, linea] of suyos) {
      const a = await e.asunto(id);
      const dichas = (await evidenciaDe(e, id)).filter(
        (x) => x.clase === 'palabras' && x.uso === 'contraria',
      );
      if (linea === null) {
        expect(a?.estado, cual).not.toBe('fallido');
        expect(dichas, cual).toEqual([]);
      } else {
        expect(a, cual).toMatchObject({ estado: 'fallido', razon: 'dice_que_sigue' });
        expect(
          dichas.map((x) => x.en),
          cual,
        ).toEqual([e.hace(200 - linea)]);
      }
    }
  });

  it('la misma palabra sí cuenta si le acaban de preguntar si se resolvió, y solo entonces', async () => {
    const e = await escenario();
    const con = async (pregunta: string, texto: string) =>
      (
        await charla(e, [
          ['persona', NO_CONECTA],
          ['camila', pregunta],
          ['persona', texto],
        ])
      ).asunto;
    const si: string[] = [];
    const no: string[] = [];
    for (const texto of ['No', 'Aún no', 'Todavía no', 'No, todavía nada']) {
      si.push(await con(FUNCIONO, texto));
      si.push(
        await con('Cierra y abre. ¿Te sirvió? Responde «Ya funciona» o «Sigue igual».', texto),
      );
      no.push(await con(AVISO, texto));
      no.push(await con('Te explico cómo se hace.', texto));
      // La última pregunta es otra.
      no.push(await con('¿Te funcionó? ¿Qué teléfono tienes?', texto));
    }
    si.push(await con('Did this help?', 'Not yet'));
    await e.vuelta();
    for (const id of si)
      expect(await e.asunto(id)).toMatchObject({ estado: 'fallido', razon: 'dice_que_sigue' });
    for (const id of no) expect(await e.asunto(id)).toMatchObject({ estado: 'sin_evidencia' });
  });

  it('«aún» o «todavía» con el problema nombrado sí es queja', async () => {
    const e = await escenario();
    const frases: [string, string][] = [
      [NO_CONECTA, 'Todavía no me puedo conectar'],
      ['No me cae la recarga', 'Aún no me cae la recarga'],
      ['No me han aprobado la licencia', 'Todavía no me han aprobado la licencia'],
      [NO_CONECTA, 'Sigue sin funcionar'],
      [NO_CONECTA, 'Still not working'],
    ];
    const ids: [string, string][] = [];
    for (const [antes, x] of frases)
      ids.push([
        x,
        (
          await charla(e, [
            ['persona', antes],
            ['camila', 'Te explico cómo se hace.'],
            ['persona', x],
          ])
        ).asunto,
      ]);
    await e.vuelta();
    for (const [x, id] of ids) expect(await e.asunto(id), x).toMatchObject({ estado: 'fallido' });
  });
});

describe('C-CAMILA-AUDITOR · después de la queja dice que ya pudo', () => {
  const EXPLICA: Linea = ['camila', 'Te explico cómo se hace.'];
  const NO_CARGA: Linea = ['persona', 'pero no me deja cargar el pago'];

  it('si nombra el problema o contesta a si se resolvió, «Parcialmente resuelto»; si no, sigue «Fallido»', async () => {
    const e = await escenario();
    const con = async (mas: Linea[]) =>
      (await charla(e, [['persona', '¿Cómo recargo?'], EXPLICA, NO_CARGA, EXPLICA, ...mas])).asunto;
    const parcial = [
      await con([['persona', 'ya lo cargué'], ['persona', '¿Cuánto cuesta un viaje?'], EXPLICA]),
      await con([['persona', 'Listo, ya lo cargué, gracias']]),
      await con([
        ['camila', FUNCIONO],
        ['persona', 'Sí, ya'],
      ]),
      await con([['persona', 'Ya pude']]),
    ];
    const sigue = [
      // Habla de otra cosa.
      await con([['persona', 'ya me conecté']]),
      await con([['persona', 'ya lo cargué pero no aparece']]),
      await con([['persona', '¿ya lo cargué?']]),
      await con([
        ['camila', AVISO],
        ['persona', 'Sí, ya'],
      ]),
      // Y si vuelve con lo mismo, otra vez no resuelto.
      await con([
        ['persona', 'ya lo cargué'],
        EXPLICA,
        ['persona', 'Otra vez no me deja cargarlo'],
      ]),
    ];
    await e.vuelta();
    for (const id of parcial)
      expect(await e.asunto(id)).toMatchObject({ estado: 'parcial', razon: 'dice_que_ya' });
    for (const [i, id] of sigue.entries())
      expect(await e.asunto(id), String(i)).toMatchObject({ estado: 'fallido' });
    const { numeros } = await resumenAuditor(e.DB, TODOS, AHORA - 100 * 3_600_000);
    expect(numeros.map((x) => x.cuantos)).toEqual([0, 5, 4]);
  });

  it('entre la queja y el «ya lo cargué» no queda guardado un «Fallido»', async () => {
    const e = await escenario();
    const p = await charla(e, [['persona', '¿Cómo recargo?'], EXPLICA, NO_CARGA, EXPLICA]);
    await e.vuelta({ horas: 196.5 });
    expect(await e.asunto(p.asunto)).toMatchObject({ estado: 'pendiente', razon: 'plazo_corre' });
    await e.dice(p, 'persona', 'ya lo cargué', 196);
    await e.vuelta();
    expect(await e.asunto(p.asunto)).toMatchObject({ estado: 'parcial', razon: 'dice_que_ya' });
    expect((await e.historial(p.asunto)).map((x) => x.estado)).toEqual(['pendiente', 'parcial']);
  });
});

describe('C-CAMILA-AUDITOR · un tramo de solo cortesías no es un asunto', () => {
  it('va fuera del total y con su conteo aparte: en la pantalla, en la lista y en seco', async () => {
    const e = await escenario();
    for (const x of [
      'Ok gracias',
      '👍',
      '🙏🙏',
      'Muchas gracias, bendiciones',
      'Thank you!',
      'Reacción · 👍',
    ])
      await conductor(e, x, 100);
    const suyos: string[] = [];
    for (const x of ['(audio)', '', 'ok, ¿y mi pago?', 'No', NO_CONECTA])
      suyos.push((await conductor(e, x, 100)).asunto);
    // Una cortesía dentro de un asunto no lo saca del total.
    const p = await conductor(e, NO_CONECTA, 100);
    await e.dice(p, 'persona', 'Ok gracias', 98);
    suyos.push(p.asunto);
    await e.vuelta();
    const r = await resumenAuditor(e.DB, TODOS, AHORA);
    expect(r.totales).toMatchObject({ asuntos: 6, sinAsunto: 6 });
    expect(r.numeros.reduce((t, x) => t + x.cuantos, 0)).toBe(6);
    expect(r.estados.reduce((t, x) => t + x.cuantos, 0)).toBe(6);
    const l = await asuntosDe(e.DB, TODOS, { hasta: aSql(AHORA), estado: 'sin_evidencia' });
    expect(l.asuntos.map((a) => a.id).sort()).toEqual([...suyos].sort());
    const seco = await medirEnSeco(e.DB, { ahora: AHORA });
    expect(seco).toMatchObject({ sinAsunto: 6 });
    expect(totalesEnSeco(seco).total).toBe(6);
    expect(await e.vuelta()).toMatchObject({ leidos: 0, cambiados: 0 });
  });
});

describe('C-CAMILA-AUDITOR · los dos reclamos que se escapaban', () => {
  it('el dinero prometido por la primera vez y las carreras que no entran: su tema, y reclamo reconocido', async () => {
    const e = await escenario();
    const casos = [
      ['No recibí el monto prometido por ser la primera vez', 'dinero_ganancias'],
      ['No me han dado el dinero que ofrecieron por la primera carrera', 'dinero_ganancias'],
      ['El mapa no carga y no me entran carreras', 'carreras_viajes'],
    ] as const;
    const ids: string[] = [];
    for (const [x] of casos) ids.push((await conductor(e, x)).asunto);
    const pregunta = (await conductor(e, '¿Cuánto es el bono?')).asunto;
    await e.vuelta();
    const seco = await medirEnSeco(e.DB, { ahora: AHORA });
    const de = (id: string) => seco.asuntos.find((a) => a.id === id);
    for (const [i, [x, tema]] of casos.entries()) {
      const a = de(ids[i] ?? '');
      expect(a, x).toMatchObject({ tema, estado: 'sin_evidencia', razon: 'tema_sin_senal' });
      // Se reconoce que reclama: no cae por eso, cae porque de ese tema no hay registro.
      expect(a?.cayo, x).toBe('antes');
    }
    expect(de(pregunta)?.cayo).toBe('reclamo');
  });
});

describe('C-CAMILA-AUDITOR · la evidencia dice cuál papel falta', () => {
  it('uno del conductor aprobado y el seguro del vehículo sin decidir: los dos con su tipo', async () => {
    const e = await escenario();
    const p = await conductor(e, 'No me han aprobado el seguro');
    await e.decidirPapel(await e.subirPapel(p.cuenta, 250), 150, 'aprobado');
    await e.subirPapel(p.cuenta, 250, { tipo: 'seguro', vehiculoId: await e.vehiculo(p.cuenta) });
    const licencia = await conductor(e, LICENCIA);
    await e.decidirPapel(await e.subirPapel(licencia.cuenta, 250), 150, 'aprobado');
    await e.subirPapel(licencia.cuenta, 250, {
      tipo: 'seguro',
      vehiculoId: await e.vehiculo(licencia.cuenta),
    });
    await e.vuelta();
    expect(await e.asunto(p.asunto)).toMatchObject({
      estado: 'fallido',
      razon: 'sigue_sin_atender',
    });
    expect(await e.asunto(licencia.asunto)).toMatchObject({
      estado: 'parcial',
      razon: 'queda_algo',
    });
    for (const id of [p.asunto, licencia.asunto]) {
      const ev = await evidenciaDe(e, id);
      expect(ev, id).toContainEqual(
        expect.objectContaining({ uso: 'paso', clase: 'documento_subido', tipo: 'seguro' }),
      );
      expect(ev, id).toContainEqual(
        expect.objectContaining({ clase: 'documento_aprobado', tipo: 'licencia_moto' }),
      );
    }
    const seco = await medirEnSeco(e.DB, { ahora: AHORA });
    const muestra = await escribirMuestra(e.DB, elegirMuestra(seco.asuntos, 20, 1), {
      semilla: 1,
      leidas: seco.leidas,
    });
    expect(muestra).toContain('paso documento_subido (seguro)');
  });
});
