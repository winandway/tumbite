import { describe, expect, it } from 'vitest';
import { AHORA, escenario } from '../pruebas/auditor';
import { medirEnSeco } from './enSeco';
import { medir, POR_TANDA } from './medir';
import { tresNumeros } from './numeros';
import { DIA, DIAS_REPASO, esEstado, ms } from './reglas';

/**
 * C-CAMILA-AUDITOR (26 dic 2026) — todos los países. La prueba de conjunto: cientos de conversaciones
 * inventadas, con una semilla fija, que combinan con y sin respuesta, cada tema, cada estado de sus registros,
 * fechas en el borde y mensajes vacíos. Medirlas nunca lanza, siempre da uno de los siete estados, los tres
 * números suman, y da lo mismo medir cada hora que al final.
 */
type Escenario = Awaited<ReturnType<typeof escenario>>;
const SEGUNDO = 1 / 3600;

function azarDe(semilla: number) {
  let x = semilla;
  const azar = () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 2 ** 32;
  };
  return {
    pasa: (cuanto: number) => azar() < cuanto,
    elegir: <T>(xs: readonly T[]): T => xs.at(Math.floor(azar() * xs.length)) as T,
  };
}

/** Los tres reclamos que se pueden comprobar salen más veces que lo demás. */
const TEXTOS = [
  ...Array<string>(4).fill('No me puedo conectar'),
  ...Array<string>(2).fill('No me cae la recarga'),
  ...Array<string>(2).fill('No me aparece mi recarga'),
  ...Array<string>(4).fill('No me han aprobado la licencia'),
  'Me rechazaron un documento',
  'No me cae la recarga y no me puedo conectar',
  '¿Están en mi ciudad?',
  'Hola',
  '(audio)',
  '',
];
const DESPUES = [
  'perdón, esa recarga no la hice yo',
  null,
  null,
  null,
  null,
  'gracias',
  'sigue igual',
  'ya pude',
  '(audio)',
  '',
  'Hola',
];
/** Horas desde la respuesta: antes de ella, en el mismo segundo y en los bordes de los tres plazos. */
const BORDES = [
  -3,
  -0.5,
  0,
  SEGUNDO,
  ...[24, 48, 72].flatMap((h) => [h - SEGUNDO, h, h + SEGUNDO]),
  130,
];

async function conversacion(
  e: Escenario,
  { pasa, elegir }: ReturnType<typeof azarDe>,
  horas: number,
) {
  const p = await e.persona(pasa(0.9) ? { rol: 'repartidor' } : {});
  const texto = elegir(TEXTOS);
  const responde = elegir(['nadie', 'camila', 'equipo', 'insiste'] as const);
  await e.dice(p, 'persona', texto, horas);
  if (responde !== 'nadie')
    await e.dice(
      p,
      responde === 'equipo' ? 'equipo' : 'camila',
      elegir(['Te explico cómo se hace.', '']),
      horas - 1,
      responde === 'equipo' ? { autorId: 'equipo-1' } : {},
    );
  if (responde === 'insiste') await e.dice(p, 'persona', texto, horas - 2);
  const despues = elegir(DESPUES);
  if (despues !== null) await e.dice(p, 'persona', despues, horas - 3);
  if (!p.cuenta) return p.id;
  const alBorde = () => horas - 1 - elegir(BORDES);
  const antes = () => horas + elegir([0, SEGUNDO, 1, 40]);
  if (pasa(0.6)) await e.conexion(p.cuenta, antes(), 'rechazado', elegir([1, 3]));
  if (pasa(0.6)) await e.conexion(p.cuenta, alBorde());
  if (pasa(0.2)) await e.conexion(p.cuenta, alBorde(), 'rechazado');
  for (let i = elegir([0, 1, 1, 1, 2]); i > 0; i--) {
    const estado = elegir(['pendiente', 'aprobada', 'rechazada'] as const);
    // Se atiende después de pedirse, aunque sea en el mismo segundo.
    const pedida = elegir([antes(), antes(), horas - 0.5]);
    const atendida = estado === 'pendiente' ? null : Math.min(pedida, alBorde());
    await e.recarga(p.cuenta, pedida, atendida, estado);
  }
  const papel = elegir(['ninguno', 'pendiente', 'rechazado', 'aprobado', 'noConsta'] as const);
  const subido = elegir([antes(), antes(), horas - 5]);
  const decidido = Math.min(subido, alBorde());
  if (papel === 'pendiente') await e.documento(p.cuenta, 'pendiente', subido, null);
  if (papel === 'rechazado') await e.rechazarPapel(p.cuenta, subido, decidido);
  if (papel === 'aprobado' || papel === 'noConsta')
    await e.aprobarLicencia(p.cuenta, subido, [
      { horas: decidido, antes: papel === 'aprobado' ? 'pendiente' : null },
    ]);
  if (pasa(0.1)) await e.caso(p, horas - 1, null);
  if (pasa(0.05)) await e.bloqueo(p.cuenta, horas, null);
  return p.id;
}

/** Lo guardado por las vueltas es lo mismo que sale midiendo una vez al final. Devuelve lo guardado. */
async function igualQueEnSeco(e: Escenario) {
  const { results } = await e.DB.prepare(
    'SELECT id, estado, razon FROM auditor_asuntos ORDER BY id',
  ).all<{ id: string; estado: string; razon: string }>();
  const seco = await medirEnSeco(e.DB, { ahora: AHORA });
  expect(
    seco.asuntos
      .map((a) => ({
        id: a.id,
        estado: a.estado as string,
        razon: a.depende ? `${a.razon}:${a.depende}` : a.razon,
      }))
      .sort((a, b) => (a.id < b.id ? -1 : 1)),
  ).toEqual(results.filter((f) => f.razon !== 'solo_cortesia'));
  return results;
}

const PAPELES = [
  ['licencia_moto', 'la licencia', false],
  ['antecedentes_penales', 'los antecedentes', false],
  ['seguro', 'el seguro', true],
  ['foto_placa', 'la foto de la placa', true],
] as const;

/**
 * Una persona con su historia en orden: papeles suyos o de su vehículo que se rechazan con motivo, se vuelven a
 * subir y se aprueban o no; tickets y casos; y mensajes que dicen que sigue, que ya pudo o que volvió a pasar.
 */
async function vida(
  e: Escenario,
  { pasa, elegir }: ReturnType<typeof azarDe>,
  alas: (horas: number, pasa: () => Promise<unknown>) => void,
  /** Además, algunos vuelven a escribir cada veinte horas, con o sin respuesta. */
  insisten: boolean,
) {
  const p = await e.persona({ rol: 'repartidor' });
  const vehiculoId = await e.vehiculo(p.cuenta);
  const [tipo, nombre, delVehiculo] = elegir(PAPELES);
  const op = { tipo, vehiculoId: delVehiculo ? vehiculoId : '' };
  const deConexion = pasa(0.35);
  const reclama = deConexion
    ? 'No me puedo conectar'
    : elegir([`Me rechazaron ${nombre}`, `No me han aprobado ${nombre}`]);
  const horas = elegir([280, 230, 200]);
  if (deConexion) {
    alas(horas + 1, () => e.conexion(p.cuenta, horas + 1, 'rechazado'));
    const conecta = horas - elegir([10, 60]);
    if (pasa(0.7)) alas(conecta, () => e.conexion(p.cuenta, conecta));
  } else {
    let papel: Awaited<ReturnType<Escenario['subirPapel']>> | undefined;
    let en = horas + elegir([90, 30, 5]);
    // Sube, deciden o no, y vuelve a subir: antes del reclamo, a tiempo y después del plazo.
    for (let i = elegir([1, 2, 3, 4]); i > 0 && en > 1; i--) {
      const sube = en;
      alas(sube, async () => {
        papel = await e.subirPapel(p.cuenta, sube, op);
      });
      const decide = sube - elegir([3, 20, 85]);
      if (pasa(0.65) && decide > 1) {
        const como = elegir(['aprobado', 'rechazado', 'rechazado'] as const);
        const motivo = elegir(['No se lee', 'Está vencido']);
        alas(decide, async () => papel && e.decidirPapel(papel, decide, como, { motivo }));
      }
      en = decide - elegir([2, 30, 80]);
    }
  }
  const contesta = elegir(['camila', 'camila', 'equipo'] as const);
  const dice = (quien: 'persona' | 'camila' | 'equipo', texto: string, h: number) =>
    alas(h, () => e.dice(p, quien, texto, h, quien === 'equipo' ? { autorId: 'equipo-1' } : {}));
  dice('persona', reclama, horas);
  if (pasa(0.9)) dice(contesta, elegir(['Te explico cómo se hace.', '¿Te funcionó?']), horas - 1);
  const luego = elegir([null, null, 'Sigue igual', 'Todavía no', 'Ok gracias', 'Ya pude']);
  if (luego) dice('persona', luego, horas - 2);
  if (luego === 'Sigue igual' && pasa(0.5)) dice('persona', 'Ya pude', horas - 9);
  if (insisten && pasa(0.35))
    for (let h = horas - 20; h > horas - 170; h -= 20) {
      dice('persona', elegir(['Sigue igual', reclama, '¿Hola?', 'Ya pude', '¿Cuánto cobran?']), h);
      if (pasa(0.6)) dice(contesta, '¿Te funcionó?', h - 1);
    }
  // Vuelve otro día: con lo mismo, con una cortesía o con otra cosa.
  if (pasa(0.4)) {
    const vuelve = horas - elegir([100, 130]);
    dice('persona', elegir([reclama, 'Ok gracias', '¿Están en mi ciudad?', '👍']), vuelve);
    if (pasa(0.7)) dice(contesta, 'Te explico cómo se hace.', vuelve - 1);
  }
  if (pasa(0.1)) alas(horas - 3, () => e.ticketPorCorreo(`${p.cuenta}@ejemplo.com`, horas - 3));
  if (pasa(0.1)) alas(horas - 3, () => e.caso(p, horas - 3, null));
}

/** La vida pasa entre vuelta y vuelta: lo guardado es lo mismo que sale en seco y un «Fallido» solo se reabre. */
async function conLaVidaPasando(semilla: number, insisten = false) {
  const e = await escenario();
  const azar = azarDe(semilla);
  const sucesos: { horas: number; pasa: () => Promise<unknown> }[] = [];
  for (let i = 0; i < 160; i++)
    await vida(e, azar, (horas, pasa) => sucesos.push({ horas, pasa }), insisten);
  for (let horas = 0; horas <= 300; horas += azar.elegir([5, 7, 11, 23]))
    sucesos.push({ horas, pasa: () => e.vuelta({ horas }) });
  sucesos.sort((a, b) => b.horas - a.horas);
  for (const { pasa } of sucesos) await pasa();
  await e.vuelta();
  const filas = await igualQueEnSeco(e);
  const { results } = await e.DB.prepare(
    "SELECT asunto_id, estado FROM auditor_historial WHERE antes = 'fallido' AND estado <> 'reabierto'",
  ).all();
  expect(results).toEqual([]);
  return filas;
}

describe('C-CAMILA-AUDITOR · prueba de conjunto', { timeout: 120_000 }, () => {
  it('cuatrocientas conversaciones: nunca lanza, siempre un estado de los siete y los números suman', async () => {
    const e = await escenario();
    const azar = azarDe(20261226);
    const personas: string[] = [];
    for (let i = 0; i < 400; i++)
      personas.push(await conversacion(e, azar, azar.elegir([200, 60, 10])));
    const filas: { estado: string; razon: string }[] = [];
    for (let i = 0; i < personas.length; i += POR_TANDA) {
      const estas = personas.slice(i, i + POR_TANDA);
      const m = await medir(e.DB, estas, {
        ahora: AHORA,
        limite: Number.MAX_SAFE_INTEGER,
        repaso: AHORA - DIAS_REPASO * DIA,
        guardados: [],
      });
      // Ninguno se quedó sin medir por un fallo: eso no lo puede tapar el «sin evidencia».
      expect((m as { errores?: number }).errores ?? 0).toBe(0);
      expect(new Set([...m.medidos.values()].map((x) => x.fila.persona_id))).toEqual(
        new Set(estas),
      );
      for (const { fila } of m.medidos.values()) {
        filas.push(fila);
        for (const en of [fila.inicio_en, fila.fin_en, fila.respuesta_en, fila.revisar_hasta])
          if (en !== null) expect(ms(en), `${fila.id} ${en}`).not.toBeNull();
      }
    }
    const contadas = filas.flatMap(({ estado, razon }) =>
      esEstado(estado) ? [{ estado, razon, n: 1 }] : [],
    );
    expect(contadas).toHaveLength(filas.length);
    const numeros = tresNumeros(contadas);
    expect(numeros.reduce((t, x) => t + x.cuantos, 0)).toBe(filas.length);
    // La mezcla llega a los tres: si no, no estaría probando nada.
    for (const { clave, cuantos } of numeros) expect(cuantos, clave).toBeGreaterThan(0);
  });

  it('medir cada tanto da lo mismo que medir una sola vez al final', async () => {
    const e = await escenario();
    const azar = azarDe(41);
    for (let i = 0; i < 80; i++) await conversacion(e, azar, 200);
    for (const horas of [196, 175, 174, 151, 150, 127, 126, 100, 60, 0]) await e.vuelta({ horas });
    expect(await igualQueEnSeco(e)).toHaveLength(80);
  });

  it('con la vida pasando entre vuelta y vuelta: mismo resultado, y un «Fallido» solo pasa a «Reabierto»', async () => {
    const filas = await conLaVidaPasando(6);
    // La mezcla llega a los siete estados y a cada razón de lo que sigue mal: si no, no probaría nada.
    expect(new Set(filas.map((f) => f.estado)).size).toBe(7);
    const razones = new Set(filas.map((f) => f.razon.split(':')[0]));
    for (const r of [
      'sigue_sin_atender',
      'sigue_rechazado',
      'se_atendio_tarde',
      'dice_que_sigue',
      'dice_que_ya',
      'volvio_mismo_tema',
      'ticket_abierto',
      'caso_abierto',
      'solo_cortesia',
    ])
      expect(razones, r).toContain(r);
  });

  it.each([8, 10, 14])(
    'y con gente que insiste cada veinte horas (semilla %i), también',
    async (n) => {
      const filas = await conLaVidaPasando(n, true);
      expect(filas.filter((f) => f.estado === 'fallido').length).toBeGreaterThan(50);
    },
  );
});
