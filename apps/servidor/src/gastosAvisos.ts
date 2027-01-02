import { correosEquipo, smsEquipo } from './avisosEquipo';
import { telefonosDelEquipo } from './avisoVerificacion';
import { enviarCorreo } from './correo';
import type { Env } from './env';
import { type Atencion, type Control, leerYGuardar } from './gastosControl';
import { notificar } from './notificaciones';

/**
 * C-GASTOS-AVISOS (1 ene 2027, Richard: cobros sorpresa) — todos los países. El reloj lee los gastos una
 * vez por hora y avisa al equipo UNA vez por evento: 50, 80 y 100 % del tope, tres días antes de un
 * cobro, un día que va por el doble de lo normal, un saldo prepago bajo y un pago rechazado.
 *
 * La marca es una fila de `contadores`. Saldo y pago se vuelven a armar cuando se arreglan; el tope
 * avisa una vez por nivel y mes. Solo avisa: nunca frena, paga ni recarga nada.
 */
export const PREFIJO_AVISO = 'gasto-aviso:';

const NOMBRES = new Map([
  ['meta_ads', 'Anuncios de Meta'],
  ['whatsapp', 'WhatsApp de Meta'],
  ['google_cloud', 'Google Cloud'],
  ['cloudflare', 'Cloudflare'],
  ['fal', 'fal'],
  ['deepseek', 'Inteligencia artificial de Camila'],
  ['elevenlabs', 'ElevenLabs'],
  ['expo', 'Expo'],
  ['smsmasivo', 'SMS Masivo'],
  ['twilio', 'Twilio'],
]);
const nombreDe = (a: Atencion) => a.nombre ?? NOMBRES.get(a.id) ?? a.id;
const f = (n: number | null | undefined) =>
  n == null ? 'monto sin confirmar' : `$${n.toFixed(2)}`;

/** La marca de cada evento y el valor que guarda (en el tope, el nivel). */
export function marcaDe(a: Atencion, mes: string): { clave: string; n: number } {
  const resto =
    a.tipo === 'tope'
      ? `${a.id}:${mes}`
      : a.tipo === 'cobro' || a.tipo === 'doble'
        ? `${a.id}:${a.fecha}`
        : a.id;
  return { clave: `${PREFIJO_AVISO}${a.tipo}:${resto}`, n: a.nivel ?? 1 };
}

export function textoDe(a: Atencion): string {
  const n = nombreDe(a);
  const con = a.tarjeta
    ? a.tarjeta === 'PayPal'
      ? ' Se paga con PayPal.'
      : ` Se paga con la tarjeta terminada en ${a.tarjeta}.`
    : '';
  switch (a.tipo) {
    case 'rechazado':
      return `${n}: el pago no pasó (${f(a.usd)}).${con}`;
    case 'tope':
      return `${n}: llegó al ${a.nivel} % de su tope del mes. Van ${f(a.usd)} de ${f(a.contraUsd)}.`;
    case 'saldo':
      return `${n}: quedan ${f(a.usd)} de saldo (avisa desde ${f(a.contraUsd)}).`;
    case 'doble':
      return `${n}: hoy van ${f(a.usd)}; un día normal son ${f(a.contraUsd)}.`;
    case 'cobro':
      return `${n}: se cobra el ${a.fecha} (${f(a.usd)}).${con}`;
  }
}

/** Lo que no puede esperar al correo: también va por SMS. */
const urgente = (a: Atencion) =>
  a.tipo === 'rechazado' || a.tipo === 'saldo' || (a.tipo === 'tope' && a.nivel === 100);

/**
 * Avisos por mensaje de texto al día, como mucho: cada uno va a TODO el equipo que recibe lo de dinero
 * (así lo dice «Límites que nos pusimos»). El correo sale siempre.
 */
export const TOPE_SMS_GASTOS_DIA = 3;
export const claveSmsGastos = () => `gastos-sms:${new Date().toISOString().slice(0, 10)}`;
async function cabeSms(db: D1Database): Promise<boolean> {
  const r = await db
    .prepare(
      `INSERT INTO contadores (clave, n) VALUES (?1, 1)
       ON CONFLICT(clave) DO UPDATE SET n = n + 1 WHERE n < ?2`,
    )
    .bind(claveSmsGastos(), TOPE_SMS_GASTOS_DIA)
    .run();
  return Number(r.meta?.changes ?? 0) > 0;
}

/** Al aparato de quien encendió «Avisarme también fuera del panel» Y además recibe los avisos de dinero. */
async function avisarAparatos(
  env: Env,
  db: D1Database,
  destinos: readonly string[],
  cuerpo: string,
): Promise<void> {
  const ids = await telefonosDelEquipo(db);
  if (!ids.length || !destinos.length) return;
  const { results } = await db
    .prepare(
      `SELECT u.id FROM json_each(?1) j CROSS JOIN usuarios u ON u.correo = j.value
        WHERE u.id IN (SELECT value FROM json_each(?2))`,
    )
    .bind(JSON.stringify(destinos), JSON.stringify(ids))
    .all<{ id: string }>();
  for (const { id } of results)
    await notificar(env, db, { id, app: 'repartidor' }, (i) => ({
      titulo: i === 'en' ? 'Divoox costs' : 'Gastos de Divoox',
      cuerpo,
      datos: { tipo: 'gastos', id: 'gastos' },
    }));
}

/** Lo que `smsEquipo` manda en un aviso; lo que pase de ahí lo corta. */
const LARGO_SMS = 300;
/** Lo urgente que cabe entero en un mensaje: lo que no cabe no se da por avisado. */
function paraElSms(nuevos: readonly Atencion[]): { texto: string; van: Atencion[] } {
  const van: Atencion[] = [];
  let texto = 'Divoox, gastos.';
  for (const a of nuevos.filter(urgente)) {
    const con = `${texto} ${textoDe(a)}`;
    if (con.length > LARGO_SMS) break;
    texto = con;
    van.push(a);
  }
  return { texto, van };
}

/** Devuelve los avisos que de verdad le llegaron a alguien. */
async function enviar(
  env: Env,
  db: D1Database,
  nuevos: readonly Atencion[],
): Promise<readonly Atencion[]> {
  const primero = textoDe(nuevos[0]!);
  const asunto =
    nuevos.length === 1
      ? `Gastos: ${primero}`
      : `Gastos: ${nuevos.length} avisos, empezando por ${nombreDe(nuevos[0]!)}`;
  const texto = `${nuevos.map((a) => `• ${textoDe(a)}`).join('\n')}

El detalle está en el panel, en «Gastos». Cada aviso sale una sola vez. Divoox no paga ni frena nada por su cuenta.`;
  const destinos = await correosEquipo(env, 'dinero');
  if (!destinos.length) console.error('gastos: nadie del equipo recibe los avisos de dinero');
  const sms = paraElSms(nuevos);
  const [correos, mensajes] = await Promise.all([
    Promise.allSettled(
      destinos.map((para) =>
        enviarCorreo(env, { de: 'avisos', para, asunto, texto, prioridad: 'indispensable' }),
      ),
    ),
    sms.van.length && (await cabeSms(db))
      ? smsEquipo(env, 'dinero', sms.texto).catch((e: unknown) => {
          console.error('gastos: el SMS del aviso falló', e);
          return 0;
        })
      : 0,
  ]);
  // Es un extra: si falla o nadie lo encendió, el correo ya salió.
  await avisarAparatos(
    env,
    db,
    destinos,
    nuevos.length === 1 ? primero : `${nuevos.length} avisos. ${primero}`,
  ).catch((e: unknown) => console.error('gastos: el aviso al aparato falló', e));
  let porCorreo = false;
  for (const c of correos) {
    if (c.status === 'rejected') console.error('gastos: el correo del aviso falló', c.reason);
    else if (c.value.ok || c.value.porCupo === 'aplazado') porCorreo = true;
    else console.error('gastos: el correo del aviso no salió', c.value.motivo);
  }
  // El correo los lleva todos; el mensaje de texto, solo los suyos.
  if (porCorreo) return nuevos;
  return Number(mensajes ?? 0) > 0 ? sms.van : [];
}

/** Avisa lo nuevo y vuelve a armar lo que ya se arregló. Sin nada nuevo no escribe. */
export async function avisarGastos(
  env: Env,
  db: D1Database,
  control: Control,
): Promise<{ avisados: number }> {
  const { results } = await db
    .prepare('SELECT clave, n FROM contadores WHERE clave >= ?1 AND clave < ?2')
    .bind(PREFIJO_AVISO, `${PREFIJO_AVISO.slice(0, -1)};`)
    .all<{ clave: string; n: number }>();
  const marcas = new Map(results.map((r) => [r.clave, Number(r.n)]));
  const deAhora = control.atencion.map((a) => ({ a, ...marcaDe(a, control.mes) }));

  // Saldo recargado o pago hecho: la próxima vez avisa de nuevo. Solo si el proveedor contestó.
  const contestaron = new Set(
    control.filas.filter((x) => x.estado === 'ok' || x.estado === 'anotado').map((x) => x.id),
  );
  const vigentes = new Set(deAhora.map((x) => x.clave));
  for (const clave of marcas.keys()) {
    const [, tipo, ...id] = clave.split(':');
    if (tipo !== 'saldo' && tipo !== 'rechazado') continue;
    if (!vigentes.has(clave) && contestaron.has(id.join(':')))
      await db.prepare('DELETE FROM contadores WHERE clave = ?').bind(clave).run();
  }

  const nuevos: typeof deAhora = [];
  for (const x of deAhora) {
    if ((marcas.get(x.clave) ?? 0) >= x.n) continue;
    // La marca va ANTES del envío: si dos vueltas coinciden, solo una avisa.
    const r = await db
      .prepare(
        `INSERT INTO contadores (clave, n) VALUES (?1, ?2)
         ON CONFLICT(clave) DO UPDATE SET n = ?2 WHERE n < ?2`,
      )
      .bind(x.clave, x.n)
      .run();
    if (Number(r.meta?.changes ?? 0) > 0) nuevos.push(x);
  }
  if (!nuevos.length) return { avisados: 0 };
  let salieron: readonly Atencion[] = [];
  try {
    salieron = await enviar(
      env,
      db,
      nuevos.map((x) => x.a),
    );
  } finally {
    // Lo que no le llegó a nadie lo intenta otra vez la vuelta de la hora siguiente.
    for (const x of nuevos)
      if (!salieron.includes(x.a))
        await db
          .prepare('UPDATE contadores SET n = ?2 WHERE clave = ?1')
          .bind(x.clave, marcas.get(x.clave) ?? 0)
          .run();
  }
  return { avisados: salieron.length };
}

/** La tarea del reloj. Solo en la central; en pruebas lee y guarda, pero no avisa (misma llave). */
export async function relojGastos(env: Env, db: D1Database) {
  if (env.CELDA) return;
  const control = await leerYGuardar(env, db);
  if (env.SITIO_DE_PRUEBAS === 'si') return { avisados: 0 };
  return avisarGastos(env, db, control);
}
