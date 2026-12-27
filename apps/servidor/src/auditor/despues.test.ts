import { describe, expect, it } from 'vitest';
import { AHORA, escenario } from '../pruebas/auditor';
import { resumenAuditor } from './lecturas';

/**
 * C-CAMILA-AUDITOR (26 dic 2026) — todos los países. Lo que el revisor devolvió por tercera vez y las
 * condiciones de Gerencia: después de que algo quedó bien solo un acuse de la lista cerrada lo deja en pie;
 * el registro tiene que ser el de lo que esa persona reclamó; y cada «no resuelto» dice de quién depende,
 * sin cargárselo a Camila por descarte. Todo es inventado.
 */
const NO_CONECTA = 'No me puedo conectar';
const RECARGA = 'No me cae la recarga';
const LICENCIA = 'No me han aprobado la licencia';
type Escenario = Awaited<ReturnType<typeof escenario>>;

/** Rechazado, contestado y conectado: cumple las seis hace 95 horas. Después escribe, o no. */
async function quedoBien(e: Escenario, despues: string | null, horas = 94, reclamo = NO_CONECTA) {
  const p = await e.persona({ rol: 'repartidor' });
  await e.conexion(p.cuenta, 201, 'rechazado');
  const asunto = await e.pregunta(p, reclamo, 200);
  await e.conexion(p.cuenta, 195);
  if (despues !== null) await e.dice(p, 'persona', despues, horas);
  return { ...p, asunto };
}

const ACUSES = [
  'gracias',
  'Ok',
  'Listo, gracias',
  '¡Ya pude, gracias!',
  'Muchas gracias.',
  'Thank you',
  'OK, thanks!',
  'It works now, thank you',
];
const EN_CONTRA = [
  'sigue igual',
  'No, todavía nada',
  'Otra vez no me deja',
  'Sigo sin poder conectarme y no me han pagado el bono',
  'No está bien',
  'Ya no',
  'Esto no',
  // El mismo tema, aunque no sea el principal.
  '¿El bono depende de estar conectado?',
  '¿La recarga llega si me conecto?',
  'Still the same',
  'Not yet',
  'It does not let me again',
  'This is not right',
  'About the bonus and going online, one question',
];
const NO_SE_RECONOCE = [
  '(audio)',
  'Hola',
  '¿ok?',
  'gracias, pero una pregunta',
  'ok, voy a ver',
  'Necesito ayuda',
  'Sale un error en la pantalla',
  'Se me cierra',
  'Hello',
  'Let me check',
];
const OTRO_TEMA = ['¿cuánto cuesta un viaje?', 'How much does a ride cost?'];

describe('C-CAMILA-AUDITOR · después del hecho, solo un acuse cerrado lo deja en pie', () => {
  /** En el mismo asunto (194 horas atrás) y en uno nuevo, tres días después. */
  for (const [donde, horas] of [
    ['en el mismo asunto', 194],
    ['en un asunto nuevo', 120],
  ] as const) {
    const estados = async (frases: readonly string[]) => {
      const e = await escenario();
      const suyos: [string, string][] = [];
      for (const x of frases) suyos.push([x, (await quedoBien(e, x, horas)).asunto]);
      await e.vuelta();
      const salida: [string, string | undefined, string | undefined][] = [];
      for (const [x, id] of suyos) {
        const a = await e.asunto(id);
        salida.push([x, a?.estado, a?.razon]);
      }
      return salida;
    };

    it(`${donde}: un acuse entero o un tema claramente distinto la conservan`, async () => {
      const frases = [...ACUSES, ...OTRO_TEMA];
      expect(await estados(frases)).toEqual(
        frases.map((x) => [x, 'resuelto_confirmado', 'con_constancia']),
      );
    });

    it(`${donde}: «sigue», «otra vez», una negación o el mismo tema en cualquier parte la quitan`, async () => {
      const [estado, razon] =
        horas === 194 ? ['fallido', 'volvio_a_reclamar'] : ['reabierto', 'volvio_mismo_tema'];
      const salen = await estados(EN_CONTRA);
      expect(salen.map(([x, y]) => [x, y])).toEqual(EN_CONTRA.map((x) => [x, estado]));
      for (const [x, , r] of salen) expect([razon, 'dice_que_sigue'], x).toContain(r);
    });

    it(`${donde}: lo que no se reconoce, tampoco la deja: «Sin evidencia suficiente»`, async () => {
      expect(await estados(NO_SE_RECONOCE)).toEqual(
        NO_SE_RECONOCE.map((x) => [x, 'sin_evidencia', 'escribio_despues']),
      );
    });
  }

  it('ninguna frase de fuera de la lista pasa por acuse, aunque empiece o termine como uno', async () => {
    const e = await escenario();
    const colas = [
      'pero sigue',
      'y ahora',
      'a ver',
      'mañana reviso',
      'but',
      'la próxima',
      '?',
      'no',
    ];
    const ids: [string, string][] = [];
    for (const acuse of ['gracias', 'ok', 'listo gracias', 'ya pude', 'thanks'])
      for (const cola of colas)
        for (const x of [`${acuse} ${cola}`, `${cola} ${acuse}`])
          ids.push([x, (await quedoBien(e, x, 194)).asunto]);
    await e.vuelta();
    for (const [x, id] of ids) expect((await e.asunto(id))?.estado, x).not.toMatch(/^resuelto_/);
  });

  it('a los quince días ya no la toca, y lo dudoso sube a «Reabierto» si después dice que sigue', async () => {
    const e = await escenario();
    const p = await e.persona({ rol: 'repartidor' });
    await e.conexion(p.cuenta, 24 * 20 + 1, 'rechazado');
    const asunto = await e.pregunta(p, NO_CONECTA, 24 * 20);
    await e.conexion(p.cuenta, 24 * 20 - 5);
    await e.dice(p, 'persona', 'Sigue igual', 24 * 4);
    await e.vuelta();
    expect(await e.asunto(asunto)).toMatchObject({ estado: 'resuelto_confirmado' });
    const q = await quedoBien(e, 'Hola', 120);
    await e.vuelta();
    expect(await e.asunto(q.asunto)).toMatchObject({
      estado: 'sin_evidencia',
      razon: 'escribio_despues',
    });
    await e.dice(q, 'persona', 'Sigue igual', 60);
    await e.vuelta();
    expect(await e.asunto(q.asunto)).toMatchObject({ estado: 'reabierto' });
    expect(await e.vuelta()).toMatchObject({ leidos: 0, cambiados: 0 });
  });
});

describe('C-CAMILA-AUDITOR · el reclamo tiene que ser el que la fuente comprueba', () => {
  it('saldo: solo si nombra una recarga o un pago hecho para recargar', async () => {
    const e = await escenario();
    const con = async (texto: string) => {
      const p = await e.persona({ rol: 'repartidor' });
      const asunto = await e.pregunta(p, texto, 100);
      await e.recarga(p.cuenta, 101, 90, 'aprobada');
      return asunto;
    };
    const ajenos = [
      'Me descontaron dos veces la comisión, no estoy de acuerdo',
      'No me devuelven lo que me cobraron',
      'No veo mi saldo',
    ];
    const suyos = [
      RECARGA,
      'Hice un pago móvil para el saldo y sigue pendiente',
      'My recharge has not arrived',
    ];
    const ids: [string, string][] = [];
    for (const x of [...ajenos, ...suyos]) ids.push([x, await con(x)]);
    await e.vuelta();
    for (const [x, id] of ids)
      expect(await e.asunto(id), x).toMatchObject(
        ajenos.includes(x)
          ? { estado: 'sin_evidencia', razon: 'reclamo_no_claro' }
          : { estado: 'resuelto_confirmado' },
      );
  });

  it('conexión: solo si dice que no puede conectarse', async () => {
    const e = await escenario();
    const ids: [string, string][] = [];
    const ajenos = ['Se me desconecta sola, no sé qué pasa', 'No me aparece bien la ubicación'];
    const suyos = ['La app no me deja conectarme', "I can't connect", 'No puedo ponerme en línea'];
    for (const x of [...ajenos, ...suyos]) ids.push([x, (await quedoBien(e, null, 0, x)).asunto]);
    await e.vuelta();
    for (const [x, id] of ids) {
      const a = await e.asunto(id);
      if (ajenos.includes(x)) expect(a, x).toMatchObject({ estado: 'sin_evidencia' });
      // «No puedo» suma el tema «fallo de la app», que no tiene fuente: queda a medias, nunca en cero.
      else expect(['resuelto_confirmado', 'parcial'], x).toContain(a?.estado);
    }
    expect((await e.asunto(ids[2]?.[1] ?? ''))?.razon).toBe('un_tema_de_varios');
    expect((await e.asunto(ids[3]?.[1] ?? ''))?.estado).toBe('resuelto_confirmado');
  });
});

describe('C-CAMILA-AUDITOR · lo que consta que sigue mal, pasado su plazo, y de quién depende', () => {
  const conductor = async (e: Escenario, texto: string, horas = 100) => {
    const p = await e.persona({ rol: 'repartidor' });
    return { ...p, asunto: await e.pregunta(p, texto, horas) };
  };

  it('la recarga que reclamó, pedida y sin atender: no resuelto, del equipo', async () => {
    const e = await escenario();
    const vencida = await conductor(e, RECARGA);
    await e.recarga(vencida.cuenta, 101, null, 'pendiente');
    // Su plazo son 24 horas desde la respuesta: a esta le queda.
    const aTiempo = await conductor(e, RECARGA, 20);
    await e.recarga(aTiempo.cuenta, 21, null, 'pendiente');
    await e.vuelta();
    expect(await e.asunto(vencida.asunto)).toMatchObject({
      estado: 'fallido',
      razon: 'sigue_sin_atender',
      depende: 'equipo',
    });
    expect(await e.asunto(aTiempo.asunto)).toMatchObject({
      estado: 'pendiente',
      razon: 'plazo_corre',
    });
  });

  it('con dos recargas esperando no se sabe cuál reclamó: no se puede saber', async () => {
    const e = await escenario();
    const p = await conductor(e, RECARGA);
    await e.recarga(p.cuenta, 103, null, 'pendiente');
    await e.recarga(p.cuenta, 101, null, 'pendiente');
    await e.vuelta();
    expect(await e.asunto(p.asunto)).toMatchObject({ estado: 'sin_evidencia', depende: '' });
  });

  it('el papel que nombró, rechazado y sin volver a subir: de la persona, no de Camila', async () => {
    const e = await escenario();
    const suyo = await conductor(e, 'Me rechazaron la licencia');
    await e.rechazarPapel(suyo.cuenta, 200, 110);
    const sinNombrar = await conductor(e, 'Me rechazaron un documento');
    await e.rechazarPapel(sinNombrar.cuenta, 200, 110);
    const otro = await conductor(e, 'Me rechazaron la licencia');
    await e.rechazarPapel(otro.cuenta, 200, 110, 'antecedentes_penales');
    const despues = await conductor(e, LICENCIA);
    await e.rechazarPapel(despues.cuenta, 200, 90);
    await e.vuelta();
    expect(await e.asunto(suyo.asunto)).toMatchObject({
      estado: 'fallido',
      razon: 'sigue_rechazado',
      depende: 'persona',
    });
    for (const { asunto } of [sinNombrar, otro])
      expect(await e.asunto(asunto)).toMatchObject({ estado: 'sin_evidencia', depende: '' });
    expect(await e.asunto(despues.asunto)).toMatchObject({ estado: 'fallido', depende: 'persona' });
  });

  it('el papel que volvió a subir y nadie revisó: del equipo, contado desde que lo subió', async () => {
    const e = await escenario();
    const p = await conductor(e, 'Me rechazaron la licencia', 200);
    // El rechazado queda reemplazado por el nuevo.
    await e.documento(p.cuenta, 'reemplazado', 300, 210);
    await e.documento(p.cuenta, 'pendiente', 140, null);
    await e.vuelta({ horas: 100 });
    expect(await e.asunto(p.asunto)).toMatchObject({
      estado: 'parcial',
      razon: 'falta_aprobacion',
    });
    // Setenta y dos horas después de subirlo, aunque el plazo de la respuesta ya había pasado.
    await e.vuelta({ horas: 60 });
    expect(await e.asunto(p.asunto)).toMatchObject({
      estado: 'fallido',
      razon: 'sigue_sin_atender',
      depende: 'equipo',
    });
  });

  it('conexión rechazada otra vez, o «sigue igual» sin nada que espere a otros: de Camila', async () => {
    const e = await escenario();
    const rechazo = await conductor(e, NO_CONECTA);
    await e.conexion(rechazo.cuenta, 101, 'rechazado');
    await e.conexion(rechazo.cuenta, 90, 'rechazado');
    const dice = await conductor(e, NO_CONECTA);
    await e.dice(dice, 'persona', 'Sigue igual', 98);
    const vuelve = await quedoBien(e, 'Sigue igual', 120);
    await e.vuelta();
    expect(await e.asunto(rechazo.asunto)).toMatchObject({
      estado: 'fallido',
      razon: 'senal_contraria',
      depende: 'camila',
    });
    expect(await e.asunto(dice.asunto)).toMatchObject({
      estado: 'fallido',
      razon: 'dice_que_sigue',
      depende: 'camila',
    });
    expect(await e.asunto(vuelve.asunto)).toMatchObject({ estado: 'reabierto', depende: 'camila' });
  });

  it('nunca Camila por descarte: lo que espera a otros es de otros, y lo que no consta, «sin saber»', async () => {
    const e = await escenario();
    const con = async (texto: string, p: { id: string; cuenta: string }) => {
      const asunto = await e.pregunta(p, texto, 100);
      await e.dice(p, 'persona', 'Sigue igual', 98);
      return asunto;
    };
    const nuevo = () => e.persona({ rol: 'repartidor' });
    const sinCuenta = await con(NO_CONECTA, await e.persona());
    const bloqueado = await nuevo();
    await e.bloqueo(bloqueado.cuenta, 300, null);
    const conBloqueo = await con(NO_CONECTA, bloqueado);
    const conElEquipo = await nuevo();
    const tambienElEquipo = await con(NO_CONECTA, conElEquipo);
    await e.dice(conElEquipo, 'equipo', 'Lo reviso.', 97, { autorId: 'equipo-1' });
    const espera = await nuevo();
    await e.recarga(espera.cuenta, 103, null, 'pendiente');
    await e.recarga(espera.cuenta, 101, null, 'pendiente');
    const conRecargas = await con(RECARGA, espera);
    const abierto = await nuevo();
    const conCaso = await con(NO_CONECTA, abierto);
    await e.caso(abierto, 97, null);
    const rechazada = await nuevo();
    const recargaRechazada = await con(RECARGA, rechazada);
    await e.recarga(rechazada.cuenta, 101, 90, 'rechazada');
    await e.vuelta();
    const quien = async (id: string) => (await e.asunto(id))?.depende;
    expect(await quien(sinCuenta)).toBe('sin_saber');
    expect(await quien(conBloqueo)).toBe('sin_saber');
    expect(await quien(tambienElEquipo)).toBe('sin_saber');
    expect(await quien(conRecargas)).toBe('equipo');
    expect(await quien(conCaso)).toBe('equipo');
    expect(await quien(recargaRechazada)).toBe('sin_saber');
  });

  it('la pantalla recibe esos desgloses y desde cuándo hay historia de cada fuente', async () => {
    const e = await escenario();
    const vencida = await conductor(e, RECARGA);
    await e.recarga(vencida.cuenta, 101, null, 'pendiente');
    const dice = await conductor(e, NO_CONECTA);
    await e.dice(dice, 'persona', 'Sigue igual', 98);
    await conductor(e, '¿Están en mi ciudad?');
    await conductor(e, NO_CONECTA);
    await e.vuelta();
    expect(await resumenAuditor(e.DB, { sql: '', valores: [] }, AHORA)).toMatchObject({
      constancia: [
        { clave: 'registro', cuantos: 1 },
        { clave: 'palabras', cuantos: 1 },
      ],
      dependen: [
        { clave: 'equipo', cuantos: 1 },
        { clave: 'persona', cuantos: 0 },
        { clave: 'camila', cuantos: 1 },
        { clave: 'sin_saber', cuantos: 0 },
      ],
      porques: [
        { clave: 'sin_fuente', cuantos: 1 },
        { clave: 'sin_antes', cuantos: 1 },
        { clave: 'plazo', cuantos: 0 },
        { clave: 'sin_cuenta', cuantos: 0 },
        { clave: 'otra', cuantos: 0 },
      ],
      bases: [
        {
          historia: [
            { tema: 'conectarse', desde: null },
            { tema: 'documentos_aprobacion', desde: null },
            { tema: 'saldo_recarga', desde: e.hace(101) },
          ],
        },
      ],
    });
  });
});
