import { formatearMonto } from '@tumbite/compartido';
import { reglaBienvenida } from '../bienvenidaZona';
import { corteBono, motivoFinBono } from '../finBono';
import { huellaTelefono } from '../regalosDivoox';
import { normalizar } from './conocimiento';
import type { IdiomaCamila } from './identidad';

/**
 * C-CAMILA-REGALO-CLIENTE (9 dic 2026, orden de Richard por Gerencia: «todo lo que fuera de Puerto
 * Ordaz con esa misma pregunta de clientes… la IA Camila debería responder esto») — todos los países,
 * Venezuela primero.
 *
 * «Me registré y no recibí mi regalo / mis 5 dólares / mi tarjeta de regalo» se contesta desde el
 * código, en el chat, el correo y los tickets, SOLO a cuentas de CLIENTE. La respuesta sale del estado
 * REAL de la cuenta y del programa de su ciudad, leído del sistema; nada escrito a mano por ciudad y
 * ninguna cifra inventada:
 * - ciudad con el regalo cerrado: que terminó, con la fecha y la hora reales en que terminó para esa
 *   cuenta (el corte, o cuando se apagó la ciudad), y cuántos se entregaron solo si se acabó el cupo;
 * - ciudad abierta: si le falta confirmar el celular, si está en la fila de espera, si ese número ya lo
 *   recibió con otra cuenta, o si ya lo tiene;
 * - si la cuenta calificaba y no le llegó (un fallo nuestro): no promete nada, pasa el caso al equipo
 *   con la explicación y le dice al cliente que el equipo lo revisa.
 */

// De qué habla: el regalo (o «los 5», «mis 5 dólares»). La tarjeta de regalo COMPRADA y el código de
// regalo que alguien le pasó son otra cosa (van a su guía o al equipo).
const DEL_REGALO =
  /\b(regalo|regalito|bono|bonificacion|bienvenida|tarjeta de regalo|(mis|los|el|de) 5( dolares| usd| us| dolar)?|5 (dolares|usd|dollars|bucks)|gift|bonus|welcome credit|free credit)\b/;
// Que no le llegó o que lo está esperando.
const NO_LLEGO =
  /\b(no (me )?(llego|llegaron|ha llegado|han llegado|dieron|han dado|dio|aparece|aparecio|aparecen|sale|salio|veo|recibi|he recibido|cargaron|acreditaron|reflej\w*)|nunca (me )?(llego|recibi|dieron)|donde (esta|estan)|y (mi|el|los|mis) (regalo|bono|5)|cuando (me )?(llega|llegan|dan|van a dar)|no tengo (mi|el|los)|sin (mi|el) (regalo|bono)|didn t (get|receive)|did not (get|receive)|haven t (got|gotten|received)|have not received|never (got|received)|where is|where s|not received|still waiting|didn t show|not showing)\b/;
const OTRA_COSA =
  /\b(compre|pague|comprar|regale|bought|purchased|buy|codigo (de )?regalo|gift code|regalo de arranque|mi conductor|al conductor|propina)\b/;

/** ¿La persona dice que no recibió su regalo de bienvenida? (por palabras, sin IA) */
export function preguntaPorRegalo(texto: string): boolean {
  const t = ` ${normalizar(texto)} `;
  return DEL_REGALO.test(t) && NO_LLEGO.test(t) && !OTRA_COSA.test(t);
}

export type EstadoRegalo =
  | {
      caso: 'ya_lo_tiene';
      monto: number;
      moneda: string;
      dadoEn: string;
      restante: number;
      venceEn: string | null;
      tz: string;
    }
  | { caso: 'confirmar_celular'; monto: number; moneda: string; ciudad: string }
  | { caso: 'en_espera'; ciudad: string }
  | { caso: 'repetido' }
  | {
      caso: 'cerrado';
      ciudad: string;
      monto: number | null;
      moneda: string;
      hasta: string | null;
      dados: number | null;
      tz: string;
    }
  | { caso: 'revisar'; nota: string };

type Cuenta = {
  id: string;
  nombre: string;
  rol: string;
  zona_id: string | null;
  creado_en: string;
  telefono: string | null;
  telefono_canonico: string | null;
  telefono_verificado_en: string | null;
  ciudad: string | null;
  tz: string | null;
};

const sql = (s: string | null | undefined) =>
  String(s ?? '')
    .replace('T', ' ')
    .slice(0, 19);

/** El primer nombre de la cuenta (para el saludo), o vacío. */
export async function nombreDeCuenta(db: D1Database, usuarioId: string): Promise<string> {
  const u = await db
    .prepare('SELECT nombre FROM usuarios WHERE id = ?')
    .bind(usuarioId)
    .first<{ nombre: string }>();
  return (u?.nombre ?? '').trim().split(/\s+/)[0] ?? '';
}

/**
 * El estado real del regalo de bienvenida de esta cuenta, o null si no es una cuenta de cliente (a los
 * conductores y a los comercios Camila no les contesta esto). Solo lee.
 */
export async function estadoRegaloCliente(
  db: D1Database,
  usuarioId: string,
  ahora: Date = new Date(),
): Promise<EstadoRegalo | null> {
  const u = await db
    .prepare(
      `SELECT u.id, u.nombre, u.rol, u.zona_id, u.creado_en, u.telefono, u.telefono_canonico,
              u.telefono_verificado_en, z.nombre AS ciudad, z.zona_horaria AS tz
         FROM usuarios u LEFT JOIN zonas z ON z.id = u.zona_id WHERE u.id = ?`,
    )
    .bind(usuarioId)
    .first<Cuenta>();
  if (!u || u.rol !== 'cliente') return null;
  const tz = u.tz || 'America/Caracas';
  // Ya lo tiene (por la regla de su ciudad o por el cupo de la campaña: los dos quedan aquí).
  const dado = await db
    .prepare(
      `SELECT b.monto, b.creado_en, COALESCE(r.moneda, 'USD') AS moneda, l.restante, l.vence_en
         FROM saldo_bienvenidas b
         LEFT JOIN saldo_reglas_regalo r ON r.id = b.regla_id
         LEFT JOIN saldo_cliente_lotes l ON l.id = b.lote_id
        WHERE b.cliente_id = ?`,
    )
    .bind(u.id)
    .first<{
      monto: number;
      creado_en: string;
      moneda: string;
      restante: number | null;
      vence_en: string | null;
    }>();
  if (dado)
    return {
      caso: 'ya_lo_tiene',
      monto: Number(dado.monto),
      moneda: dado.moneda,
      dadoEn: dado.creado_en,
      restante: Number(dado.restante ?? 0),
      venceEn: dado.vence_en,
      tz,
    };
  if (!u.zona_id)
    return {
      caso: 'revisar',
      nota: 'Regalo de bienvenida: cliente sin ciudad en su cuenta; revisar a qué ciudad pertenece y si le tocaba el regalo.',
    };
  const ciudad = u.ciudad || u.zona_id;
  // Ese número ya lo recibió con otra cuenta (o el sistema ya dejó la alerta de repetido).
  const huella = await huellaTelefono(u.telefono_canonico ?? u.telefono);
  const repetido = await db
    .prepare(
      `SELECT 1 FROM saldo_bienvenidas WHERE telefono = ?1 AND cliente_id <> ?2
        UNION ALL SELECT 1 FROM alertas_regalo WHERE cliente_id = ?2 AND tipo = 'saldo_bienvenida_repetida'
        LIMIT 1`,
    )
    .bind(huella ?? '-', u.id)
    .first();
  if (repetido) return { caso: 'repetido' };

  const regla = await reglaBienvenida(db, u.zona_id);
  const corte = await corteBono(db, 'clientes');
  const cupo = await db
    .prepare(
      `SELECT k.monto, k.cupo, k.encendido, k.actualizado_en,
              (SELECT COUNT(*) FROM campana_regalos_dados d WHERE d.zona_id = k.zona_id AND d.tipo = 'clientes') AS dados
         FROM campana_cupos k WHERE k.zona_id = ? AND k.tipo = 'clientes'`,
    )
    .bind(u.zona_id)
    .first<{
      monto: number;
      cupo: number;
      encendido: number;
      actualizado_en: string | null;
      dados: number;
    }>();
  const cupoAbierto = Boolean(
    cupo && Number(cupo.encendido) === 1 && Number(cupo.dados) < Number(cupo.cupo),
  );
  const cortePara = motivoFinBono(u.creado_en, corte, ahora);
  // El corte general manda sobre la regla de la ciudad (igual que la entrega: C-FIN-BONO-12DIC).
  const reglaAbierta = Boolean(regla?.encendida) && !cortePara;
  // Lo entregado por la regla a cuentas reales (sin restar lo vencido: C-CUPO-EXACTO).
  const dadosRegla = async (reglaId: string) =>
    db
      .prepare(
        `SELECT COALESCE(SUM(l.monto_inicial), 0) AS usado, COUNT(*) AS dados FROM saldo_cliente_lotes l
          WHERE l.regla_id = ? AND l.cliente_id NOT IN (SELECT id FROM usuarios WHERE es_prueba = 1)`,
      )
      .bind(reglaId)
      .first<{ usado: number; dados: number }>();
  const verificado = sql(u.telefono_verificado_en);

  if (reglaAbierta || cupoAbierto) {
    const monto = reglaAbierta && regla ? regla.monto : Number(cupo?.monto ?? 0);
    const moneda = regla?.moneda ?? 'USD';
    if (!verificado) return { caso: 'confirmar_celular', monto, moneda, ciudad };
    // La regla de la ciudad: lo entregado contra su presupuesto (sin las cuentas de prueba).
    if (reglaAbierta && regla) {
      const usado = await dadosRegla(regla.id);
      const lleno = Number(usado?.usado ?? 0) + regla.monto > regla.presupuesto;
      if (lleno && !cupoAbierto)
        return {
          caso: 'cerrado',
          ciudad,
          monto: regla.monto,
          moneda,
          hasta: null,
          dados: Number(usado?.dados ?? 0),
          tz,
        };
    }
    const enFila = await db
      .prepare('SELECT 1 FROM saldo_bienvenida_pendiente WHERE cliente_id = ?')
      .bind(u.id)
      .first();
    if (enFila) return { caso: 'en_espera', ciudad };
    return {
      caso: 'revisar',
      nota: `Regalo: calificaba y no le llegó (${ciudad}, abierto; celular confirmado ${verificado}; sin fila ni repetido). Revisar. No se le prometió nada.`,
    };
  }

  // Cerrado para esta cuenta. ¿Calificaba cuando estaba abierto y no le llegó? Eso es nuestro.
  const limite = corte.gracia ?? corte.fin;
  const calificaba =
    regla &&
    corte.fin &&
    sql(u.creado_en) < corte.fin &&
    verificado &&
    limite &&
    verificado < limite;
  if (calificaba)
    return {
      caso: 'revisar',
      nota: `Regalo: calificaba y no le llegó (${ciudad}; cuenta ${sql(u.creado_en).slice(0, 16)}, celular ${verificado.slice(0, 16)}, antes del fin ${(corte.fin ?? '').slice(0, 16)} UTC). Revisar.`,
    };
  // Cuándo terminó PARA ESTA CUENTA: el corte general si nació desde el corte; si no, el plazo de
  // gracia; si la ciudad se apagó, cuando se apagó; si se llenó el cupo de la campaña, cuántos se dieron.
  // C-CUPO-EXACTO: la regla que se apagó sola al llenarse se explica con los regalos dados.
  let hasta: string | null = null;
  let dados: number | null = null;
  if (cortePara === 'bono_terminado') hasta = corte.fin;
  else if (cortePara === 'plazo_vencido') hasta = corte.gracia;
  else if (regla && !regla.encendida && regla.actualizadoPor === 'sistema:cupo-lleno')
    dados = Number((await dadosRegla(regla.id))?.dados ?? 0);
  else if (regla && !regla.encendida) hasta = sql(regla.actualizadoEn);
  else if (cupo && Number(cupo.dados) >= Number(cupo.cupo)) dados = Number(cupo.dados);
  return {
    caso: 'cerrado',
    ciudad,
    monto: regla?.monto ?? (cupo ? Number(cupo.monto) : null),
    moneda: regla?.moneda ?? 'USD',
    hasta,
    dados,
    tz,
  };
}

// ───────────────────────── Las respuestas ─────────────────────────

const plata = (monto: number, moneda: string, idioma: IdiomaCamila) =>
  formatearMonto(monto, moneda, idioma);

function cuando(s: string, tz: string, idioma: IdiomaCamila) {
  const d = new Date(`${sql(s).replace(' ', 'T')}Z`);
  const lengua = idioma === 'en' ? 'en-US' : 'es-US';
  const dia = d.toLocaleDateString(lengua, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: tz,
  });
  const hora = d.toLocaleTimeString(lengua, {
    hour: idioma === 'en' ? 'numeric' : '2-digit',
    minute: '2-digit',
    hour12: idioma === 'en',
    timeZone: tz,
  });
  return idioma === 'en' ? `${dia} at ${hora}` : `${dia} a las ${hora}`;
}

/** La respuesta al cliente, en su idioma, con su nombre. Nunca dice que es una IA (C-CAMILA-SIN-AVISO). */
export function respuestaRegalo(e: EstadoRegalo, idioma: IdiomaCamila, nombre: string): string {
  const en = idioma === 'en';
  const hola = en ? `Hi${nombre ? ` ${nombre}` : ''}.` : `Hola${nombre ? `, ${nombre}` : ''}.`;
  const gracias = en
    ? 'Thank you for reaching out to us.'
    : 'Gracias por comunicarte con nosotros.';
  switch (e.caso) {
    case 'cerrado': {
      const delRegalo = e.monto
        ? en
          ? `the ${plata(e.monto, e.moneda, idioma)} welcome gift in ${e.ciudad}`
          : `el regalo de bienvenida de ${plata(e.monto, e.moneda, idioma)} en ${e.ciudad}`
        : en
          ? `the welcome gift in ${e.ciudad}`
          : `el regalo de bienvenida en ${e.ciudad}`;
      const porque = e.hasta
        ? en
          ? `We'd like to let you know that the promotion for ${delRegalo} ended on ${cuando(e.hasta, e.tz, idioma)}.`
          : `Te comentamos que la promoción de ${delRegalo} terminó el ${cuando(e.hasta, e.tz, idioma)}.`
        : e.dados
          ? en
            ? `We'd like to let you know that ${delRegalo} was for the first new accounts, while supplies lasted, and all ${e.dados} gifts have already been given out.`
            : `Te comentamos que ${delRegalo} era para las primeras cuentas nuevas, hasta agotar existencias, y ya se entregaron los ${e.dados} regalos.`
          : en
            ? `We'd like to let you know that ${delRegalo} is not active right now.`
            : `Te comentamos que ${delRegalo} no está activo en este momento.`;
      const terminada = Boolean(e.dados || e.hasta);
      const cierre = en
        ? `${terminada ? 'Unfortunately, the promotion has ended. ' : ''}We hope to see you in our upcoming offers!`
        : `${terminada ? 'Lamentablemente, la promoción ya finalizó. ' : ''}¡Esperamos contar contigo en nuestras próximas ofertas!`;
      return `${hola} ${gracias} ${porque} ${cierre}`;
    }
    case 'ya_lo_tiene': {
      const monto = plata(e.monto, e.moneda, idioma);
      const tz = e.tz;
      const fecha = cuando(e.dadoEn, tz, idioma);
      const vencio = e.venceEn && sql(e.venceEn) < sql(new Date().toISOString());
      const resto =
        e.restante > 0 && !vencio
          ? en
            ? ` You still have ${plata(e.restante, e.moneda, idioma)}${e.venceEn ? `, valid until ${cuando(e.venceEn, tz, idioma)}` : ''}.`
            : ` Te quedan ${plata(e.restante, e.moneda, idioma)}${e.venceEn ? `, que vencen el ${cuando(e.venceEn, tz, idioma)}` : ''}.`
          : en
            ? ' It has already been used or it expired.'
            : ' Ya se usó o ya venció.';
      return en
        ? `${hola} You already received your ${monto} welcome gift on ${fecha}. You can see it in your Divoox Balance.${resto}`
        : `${hola} Ya recibiste tu regalo de bienvenida de ${monto} el ${fecha}. Lo ves en tu Saldo Divoox.${resto}`;
    }
    case 'confirmar_celular': {
      const monto = plata(e.monto, e.moneda, idioma);
      return en
        ? `${hola} Your ${monto} welcome gift in ${e.ciudad} arrives as soon as you confirm your cell phone: in the app, go to your account and confirm your number with the code we send you. It is for the first new accounts in ${e.ciudad}, while supplies last.`
        : `${hola} Tu regalo de bienvenida de ${monto} en ${e.ciudad} te llega apenas confirmes tu celular: en la app, entra a tu cuenta y confirma tu número con el código que te enviamos. Es para las primeras cuentas nuevas de ${e.ciudad}, hasta agotar existencias.`;
    }
    case 'en_espera':
      return en
        ? `${hola} Your account meets every requirement and your welcome gift is in the waiting line for ${e.ciudad}: the system gives it to you on its own as soon as there is room, and we'll let you know when it arrives.`
        : `${hola} Tu cuenta cumple con todo y tu regalo de bienvenida está en la fila de espera de ${e.ciudad}: el sistema te lo entrega solo apenas haya lugar, y te avisamos cuando llegue.`;
    case 'repetido':
      return en
        ? `${hola} ${gracias} The welcome gift is one per person, per cell phone number and per phone. This number or this phone already received it with another account, so this account does not receive it.`
        : `${hola} ${gracias} El regalo de bienvenida es uno por persona, por número de celular y por teléfono. Este número o este teléfono ya lo recibió con otra cuenta, por eso esta cuenta no lo recibe.`;
    case 'revisar':
      return en
        ? `${hola} Thank you for letting us know. I checked your account and passed your case to our team with the details. They will review it and reply to you right here.`
        : `${hola} Gracias por avisarnos. Revisé tu cuenta y le pasé tu caso a nuestro equipo con los detalles. Ellos lo revisan y te responden por aquí mismo.`;
  }
}
