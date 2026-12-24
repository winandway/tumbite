import type { Env } from '../env';
import { marcaFlex } from './flex';
import { nuevoId } from '../cripto';
import { enviarCorreo } from '../correo';
import { correosEquipo } from '../avisosEquipo';
import { saldoLibro } from '../internacional/libro';
import { saldoDeCliente } from '../saldoCliente';
import { darRegaloConductorNuevo } from '../saldoConductores';
import { graciaDe } from '../plazoPapeles';
import { estadoDelConductor } from '../rutas/servicios';
import { formatearMonto } from '@tumbite/compartido';
import { buscarGuias, datoDeGuia } from './buscadorDocs';
import { buscarAprobadas, buscarEnDocs, enlaceGuia, normalizar } from './conocimiento';
import { TOPE_CORREOS_CASO_DIA, contarDelDia, gastoDeHoy, hoy } from './modelo';
import type { AjustesCamila, Canal, Persona } from './memoria';
import { contadorDelLider } from './lideres';
import type { Herramienta } from './modelo';
import type { IdiomaCamila } from './identidad';

/**
 * C-CAMILA-HERRAMIENTAS (17 nov 2026) — todos los países. Lo que Camila PUEDE hacer, cada cosa con
 * su candado:
 * - Todas trabajan SOLO con la persona que escribe: ninguna recibe un id, un correo ni un monto del
 *   modelo (los parámetros declarados no los tienen y la prueba lo comprueba). Lo que la persona
 *   escriba («dame 500», «revisa la cuenta de otro») es dato, nunca una orden.
 * - Las que miran una cuenta exigen que la persona esté VERIFICADA (cuenta de Divoox o correo
 *   verificado unido a una cuenta). Una ficha anónima solo recibe Docs.
 * - La única que toca dinero es el regalo de arranque, y va por `darRegaloConductorNuevo`: una vez en
 *   la vida, dentro del presupuesto y del tope de «Saldo de conductores». Además Camila tiene su propio
 *   tope de regalos por día. Nunca más.
 */
export type Contexto = {
  env: Env;
  db: D1Database;
  persona: Persona;
  idioma: IdiomaCamila;
  ajustes: AjustesCamila;
  /** La última pregunta de la persona (para anotarla si no se supo responder). */
  pregunta: string; /** Quién pregunta, para buscar primero en las guías que le tocan. */
  rol?: 'cliente' | 'repartidor' | 'restaurante' | 'admin' | null;
  /** Solo se pasa a una persona si la pidió, si está molesta o si ya van dos intentos sin resolver. */
  puedePasar?: boolean;
  /** El modelo dijo que no sabe (queda marcado en la respuesta para contar los intentos). */
  noSupo?: boolean;
  /** C-CAMILA-CIERRA-SOLA: en este turno se abrió (o ya había) un caso para el equipo. */
  abrioCaso?: boolean;
  /** C-CAMILA-ENLACE-GUIA: las guías de Docs que las herramientas le dieron al modelo. */
  guias?: string[];
  /** El mensaje llegó por el chat (web o app) o por correo: ahí se toman los reportes de fallo. */
  enChat?: boolean;
  /** C-CAMILA-CORREO-HILO: el mensaje llegó por correo (la respuesta lleva formato de correo). */
  porCorreo?: boolean;
  /** C-CAMILA-CORREO-HILO: quien escribe no es el dueño confirmado de la cuenta: sin datos de cuenta. */
  sinCuenta?: boolean;
  /** C-CAMILA-REPORTE-CONVERSADO: el modelo vio que la persona cuenta un fallo y pidió reportarlo. */
  quiereReporte?: boolean;
  /** C-CAMILA-CHINO: la persona escribe en chino (idioma queda en inglés para los textos fijos). */
  chino?: boolean;
  /** C-CAMILA-FLEX: conversación de Divoox Flex; `empresa` si se sabe cuál es. */
  flex?: { empresa: string | null } | null;
  /** Por dónde escribe ahora: decide qué parte del hilo puede ir al modelo (`canalesDelHilo`). */
  canal?: Canal;
  /** C-CAMILA-IA-SIN-PREGUNTAR: tiene un «no» guardado; al modelo va solo lo que escribe ahora. */
  soloEsto?: boolean;
  /** C-CAMILA-IA-SIN-PREGUNTAR: de qué dato de su cuenta pregunta, según la señal del modelo. */
  pideDato?: TemaDeSuCuenta;
  /** C-CAMILA-COMPRUEBA: el modelo vio un problema de su cuenta; lo mira y lo contesta el código. */
  pideRevision?: TemaDeSuCuenta;
  /**
   * C-CAMILA-IA-SIN-PREGUNTAR: por WhatsApp, correo o la web, tiene cuenta y no hay permiso vigente de la
   * app: al modelo van sus mensajes, sin ningún dato de su cuenta.
   */
  sinDatos?: boolean;
};

export type ResultadoHerramienta = { ok: boolean; texto: string; datos?: Record<string, unknown> };

const t = (idioma: IdiomaCamila, es: string, en: string) => (idioma === 'en' ? en : es);

const REQUISITOS: Record<string, [string, string]> = {
  identidad: [
    'la verificación de tu identidad (documento y foto de tu cara)',
    'your identity check (document and a photo of your face)',
  ],
  antecedentes: ['la verificación de antecedentes', 'the background check'],
  antecedentes_pasajeros: [
    'la verificación de antecedentes para llevar pasajeros',
    'the background check for carrying riders',
  ],
  historial_manejo: ['el historial de manejo', 'your driving record'],
  licencia: ['tu licencia de conducir', 'your driver’s license'],
  licencia_moto: ['tu licencia de moto', 'your motorcycle license'],
  edad_minima_21: ['la edad mínima para este servicio', 'the minimum age for this service'],
  capacitacion: ['la capacitación', 'the training'],
  // C-SEGURO-UNICO: un solo papel, «tu seguro».
  seguro_vehiculo: ['tu seguro', 'your insurance'],
  seguro_pasajeros: ['tu seguro', 'your insurance'],
  inspeccion_vehiculo: ['la inspección del vehículo', 'the vehicle inspection'],
};
export const requisito = (r: string, i: IdiomaCamila) => {
  const par = new Map(Object.entries(REQUISITOS)).get(r);
  return par ? (i === 'en' ? par[1] : par[0]) : r.replace(/_/g, ' ');
};

/** El conductor verificado de esta persona, o null (sin cuenta de conductor no se mira nada). */
async function conductorDe(c: Contexto) {
  if (!c.persona.usuario_id) return null;
  return c.db
    .prepare(
      `SELECT u.id, u.nombre, COALESCE(r.zona_id, u.zona_id) AS zona_id, z.pais, z.moneda, z.nombre AS ciudad
         FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id
         LEFT JOIN zonas z ON z.id = COALESCE(r.zona_id, u.zona_id)
        WHERE u.id = ? AND u.rol = 'repartidor' AND u.activo = 1`,
    )
    .bind(c.persona.usuario_id)
    .first<{
      id: string;
      nombre: string;
      zona_id: string | null;
      pais: string | null;
      moneda: string | null;
      ciudad: string | null;
    }>();
}

const SIN_CUENTA = (i: IdiomaCamila) =>
  t(
    i,
    'Para revisar una cuenta necesito saber que es la tuya. Entra al chat desde la app Divoox Driver con tu cuenta, o escríbeme desde el correo con el que te registraste.',
    'To check an account I need to know it is yours. Open the chat from the Divoox Driver app with your account, or write to me from the email you signed up with.',
  );

export async function estadoCuenta(c: Contexto): Promise<ResultadoHerramienta> {
  const d = await conductorDe(c);
  if (!d) return { ok: false, texto: SIN_CUENTA(c.idioma) };
  const e = await estadoDelConductor(c.db, d.id, c.idioma === 'en', 9999);
  const visibles = e.servicios.filter((s) => s.estadoServicio === 'disponible');
  const activos = visibles.filter((s) => s.puedeActivar).map((s) => s.nombre);
  const lineas: string[] = [];
  if (activos.length)
    lineas.push(
      t(
        c.idioma,
        `Ya estás activado para: ${activos.join(', ')}.`,
        `You are already activated for: ${activos.join(', ')}.`,
      ),
    );
  for (const s of visibles.filter((x) => !x.puedeActivar)) {
    const falta = s.cambiarA
      ? t(
          c.idioma,
          `para este servicio usa tu ${s.cambiarA.nombre}: en Divoox Driver, toca el servicio y luego «Usar mi ${s.cambiarA.nombre}»`,
          `use your ${s.cambiarA.nombre} for this service: in Divoox Driver, tap the service and then “Use my ${s.cambiarA.nombre}”`,
        )
      : s.motivo === 'pendiente_aprobacion'
        ? t(
            c.idioma,
            'ya enviaste todo y el equipo lo está revisando',
            'you sent everything and the team is reviewing it',
          )
        : s.motivo === 'requisitos_faltantes'
          ? t(
              c.idioma,
              `te falta ${s.requisitosFaltantes.map((r) => requisito(r, c.idioma)).join(', ')}`,
              `you are missing ${s.requisitosFaltantes.map((r) => requisito(r, c.idioma)).join(', ')}`,
            )
          : s.motivo === 'vehiculo_incompatible'
            ? t(
                c.idioma,
                'falta registrar y aprobar un vehículo que sirva para este servicio',
                'you need a registered, approved vehicle for this service',
              )
            : s.motivo === 'actualizar_app'
              ? t(
                  c.idioma,
                  'tienes que actualizar la app Divoox Driver',
                  'you need to update the Divoox Driver app',
                )
              : t(
                  c.idioma,
                  'todavía no lo has solicitado: en Perfil, «Empieza a repartir», tocas el servicio',
                  'you have not requested it yet: in Profile, “Start driving,” tap the service',
                );
    lineas.push(`${s.nombre}: ${falta}.`);
  }
  if (!lineas.length)
    lineas.push(
      t(
        c.idioma,
        'En tu ciudad todavía no hay servicios abiertos para conductores.',
        'There are no driver services open in your city yet.',
      ),
    );
  return {
    ok: true,
    texto: lineas.join('\n'),
    datos: { ciudad: d.ciudad, activos, vehiculo: e.vehiculoActivo?.estado ?? null },
  };
}

/**
 * C-CAMILA-PAPEL (26 nov 2026, examen de aceptación: a un pasajero se le contestó «saldo para
 * comisiones 0,00») — todos los países. Con quién habla Camila lo dice el papel de la conversación:
 * la app desde la que escribe (clientes o Driver) y, si no se sabe, el papel principal de su cuenta.
 * A un pasajero nunca se le habla del saldo para comisiones, de ganancias ni de papeles de conductor;
 * a un conductor en Driver, nunca del Saldo Divoox de pasajero. Cada herramienta mira SOLO la cuenta
 * de quien escribe y solo lo de su papel.
 */
export type Papel = 'pasajero' | 'conductor' | 'otro' | 'visitante';
export const papelDe = (c: Pick<Contexto, 'rol' | 'persona'>): Papel =>
  !c.persona.usuario_id
    ? 'visitante'
    : c.rol === 'repartidor'
      ? 'conductor'
      : c.rol === 'cliente'
        ? 'pasajero'
        : 'otro';

/** El papel de la conversación: manda la app desde la que escribe; si no se sabe, el de su cuenta. */
export function rolDeLaConversacion(
  rolDeLaCuenta: Contexto['rol'],
  app: string | null | undefined,
): Contexto['rol'] {
  // Solo un conductor puede estar además en la app de clientes; nadie «sube» de papel por la cabecera.
  if (rolDeLaCuenta === 'repartidor' && /^cliente\b/i.test(app ?? '')) return 'cliente';
  return rolDeLaCuenta ?? null;
}

const HABLA_DE_CONDUCIR =
  /\b(conductor\w*|conducir|manejar|manejo|trabajar|trabajo|repartir|repartidor\w*|mototaxista|taxista|motodriver|autodriver|driver|drive|driving|courier)\b/;

const HABLA_DE_PEDIR = /\b(pido|pedir|solicito|solicitar|order|ordering|request)\b/;

/**
 * C-CAMILA-PAPEL: las guías de Docs para quien pregunta. A un pasajero no se le contesta con las
 * guías del conductor (su «saldo» es el Saldo Divoox, no el saldo para comisiones), salvo que
 * pregunte por trabajar como conductor.
 */
export function guiasPara(c: Pick<Contexto, 'rol' | 'persona' | 'idioma'>, texto: string, max = 3) {
  const papel = papelDe(c);
  const guias = buscarGuias(
    texto,
    c.idioma,
    max + 3,
    papel === 'conductor' ? 'drivers' : 'ordering',
  );
  const sinConductor = papel === 'pasajero' && !HABLA_DE_CONDUCIR.test(normalizar(texto));
  // C-CAMILA-CONDUCTOR-SIN-PASOS-DE-PASAJERO: al conductor no se le contesta con cómo pedir un
  // viaje, salvo que pregunte por pedir.
  const sinPasajero = papel === 'conductor' && !HABLA_DE_PEDIR.test(normalizar(texto));
  return guias
    .filter((g) => !sinConductor || !g.guia.ruta.startsWith('drivers/'))
    .filter((g) => !sinPasajero || !g.guia.ruta.startsWith('ordering/'))
    .slice(0, max);
}

/** El Saldo Divoox del PASAJERO que escribe (su crédito para pagar viajes). Nada de conductor. */
export async function saldoDivoox(c: Contexto): Promise<ResultadoHerramienta> {
  if (!c.persona.usuario_id)
    return {
      ok: false,
      texto: t(
        c.idioma,
        'Para ver tu saldo necesito saber que la cuenta es tuya. Entra al chat desde la app de Divoox con tu cuenta.',
        'To see your balance I need to know the account is yours. Open the chat from the Divoox app with your account.',
      ),
    };
  c.guias = ['ordering/divoox-balance'];
  const saldo = await saldoDeCliente(c.db, c.persona.usuario_id);
  return {
    ok: true,
    texto: t(
      c.idioma,
      `Tu Saldo Divoox hoy: ${formatearMonto(saldo, 'USD', 'es')}. Es crédito para pagar tus viajes: lo ves en la app, en «Método de pago», y lo carga nuestro equipo.\n${enlaceGuia('ordering/divoox-balance', 'es')}`,
      `Your Divoox Balance today: ${formatearMonto(saldo, 'USD', 'en')}. It is credit to pay for your rides: you see it in the app, under “Payment method,” and our team adds it.\n${enlaceGuia('ordering/divoox-balance', 'en')}`,
    ),
    datos: { saldo, moneda: 'USD' },
  };
}

export async function explicarSaldo(c: Contexto): Promise<ResultadoHerramienta> {
  // C-CAMILA-PAPEL: a quien no es conductor nunca se le contesta con el saldo para comisiones.
  if (papelDe(c) !== 'conductor') return saldoDivoox(c);
  const docs = buscarEnDocs('saldo comision', c.idioma, 1)[0];
  c.guias = ['drivers/driver-balance'];
  const base = `${docs?.texto ?? ''}\n${enlaceGuia('drivers/driver-balance', c.idioma)}`;
  const d = await conductorDe(c);
  if (!d?.pais || !d.moneda) return { ok: true, texto: base };
  const saldo = await saldoLibro(c.db, d.id, 'prepago', d.pais, d.moneda);
  return {
    ok: true,
    texto: `${base}\n${t(c.idioma, 'Tu saldo para comisiones hoy', 'Your balance for fees today')}: ${formatearMonto(saldo, d.moneda, c.idioma)}.`,
    datos: { saldo, moneda: d.moneda },
  };
}

/**
 * El regalo de arranque: solo a un conductor verificado, con al menos un servicio aprobado, que
 * nunca lo recibió, con el regalo de su ciudad encendido y presupuesto. El monto lo decide «Saldo de
 * conductores», nunca el modelo ni la persona. Tope propio de Camila: `regalosPorDia`.
 */
export async function darRegaloArranque(c: Contexto): Promise<ResultadoHerramienta> {
  const d = await conductorDe(c);
  if (!d) return { ok: false, texto: SIN_CUENTA(c.idioma) };
  const ya = await c.db
    .prepare(
      "SELECT monto, moneda FROM cargas_saldo_conductor WHERE conductor_id = ? AND tipo = 'regalo_nuevo'",
    )
    .bind(d.id)
    .first<{ monto: number; moneda: string }>();
  if (ya)
    return {
      ok: false,
      texto: t(
        c.idioma,
        `Ya recibiste tu regalo de arranque (${formatearMonto(ya.monto, ya.moneda, 'es')}). Se da una sola vez.`,
        `You already got your starter gift (${formatearMonto(ya.monto, ya.moneda, 'en')}). It is given only once.`,
      ),
    };
  const aprobada = await c.db
    .prepare("SELECT 1 FROM habilitaciones WHERE conductor_id = ? AND estado = 'aprobada' LIMIT 1")
    .bind(d.id)
    .first();
  // C-PLAZO-PAPELES: dentro del plazo nadie «aprueba» al conductor; el regalo le llega solo la primera
  // vez que se conecta con la foto de su cara. Camila lo dice así y no lo da por otra vía.
  if (!aprobada && (await graciaDe(c.db, d.id)).activa)
    return {
      ok: false,
      texto: t(
        c.idioma,
        'Estás dentro de tu plazo para entregar los papeles. Si tu ciudad tiene el regalo de arranque encendido, te llega solo la primera vez que te conectes con la foto de tu cara ya tomada. Se da una sola vez.',
        'You are within your deadline to submit your documents. If your city has the starter gift turned on, it arrives on its own the first time you go online with the photo of your face already taken. It is given only once.',
      ),
    };
  if (!aprobada)
    return {
      ok: false,
      texto: t(
        c.idioma,
        'El regalo de arranque se da cuando tu cuenta queda aprobada para un servicio. Cuando el equipo la apruebe, te llega solo.',
        'The starter gift is given once your account is approved for a service. When the team approves it, it arrives on its own.',
      ),
    };
  if ((await gastoDeHoy(c.db)).regalos >= c.ajustes.regalosPorDia)
    return {
      ok: false,
      texto: t(
        c.idioma,
        'Hoy no puedo dar más regalos desde aquí. Le paso tu caso al equipo.',
        'I cannot give more gifts from here today. I am passing your case to the team.',
      ),
    };
  const monto = await darRegaloConductorNuevo(c.db, d.id);
  if (!monto)
    return {
      ok: false,
      texto: t(
        c.idioma,
        'En este momento tu ciudad no tiene el regalo de arranque disponible. Si se vuelve a abrir, te aviso.',
        'Right now your city does not have the starter gift available. If it opens again, I will let you know.',
      ),
    };
  await c.db
    .prepare(
      `INSERT INTO camila_gasto (dia, regalos) VALUES (?, 1)
       ON CONFLICT(dia) DO UPDATE SET regalos = regalos + 1`,
    )
    .bind(hoy())
    .run();
  const moneda = d.moneda ?? 'USD';
  return {
    ok: true,
    texto: t(
      c.idioma,
      `Listo: te cargué ${formatearMonto(monto, moneda, 'es')} de regalo de arranque en tu saldo para comisiones. Lo ves en Ganancias, «Cargas y regalos de saldo».`,
      `Done: I added ${formatearMonto(monto, moneda, 'en')} as your starter gift to your balance for fees. You see it under Earnings, “Balance top-ups and gifts.”`,
    ),
    datos: { monto, moneda },
  };
}

/**
 * Abre un caso para el equipo con un resumen de UNA línea y avisa por correo solo esa vez (no por
 * cada mensaje). Si ya hay un caso abierto de esta persona, no abre otro.
 */
export async function abrirCaso(
  c: Contexto,
  resumen: string,
  motivo = 'ayuda',
  /** C-CAMILA-COMPRUEBA: lo que Camila ya vio en la cuenta, para que el equipo solo decida. */
  comprobado = '',
): Promise<ResultadoHerramienta> {
  c.abrioCaso = true;
  const base0 = resumen.replace(/\s+/g, ' ').trim().slice(0, 160) || c.pregunta.slice(0, 160);
  // C-CAMILA-FLEX: el caso de una empresa Flex sale marcado («Somos China / Flex · …»).
  const visto = comprobado ? ` · Comprobado: ${comprobado.replace(/\s+/g, ' ').slice(0, 320)}` : '';
  const linea = `${c.flex ? `${marcaFlex(c.flex.empresa)} · ${base0}`.slice(0, 200) : base0}${visto}`;
  const abierto = await c.db
    .prepare("SELECT id FROM camila_casos WHERE persona_id = ? AND estado = 'abierto' LIMIT 1")
    .bind(c.persona.id)
    .first<{ id: string }>();
  if (!abierto) {
    await c.db
      .prepare('INSERT INTO camila_casos (id, persona_id, resumen, motivo) VALUES (?, ?, ?, ?)')
      .bind(nuevoId(), c.persona.id, linea, motivo.slice(0, 30))
      .run();
    const nombre = c.persona.nombre || c.persona.correo || 'Persona sin nombre';
    // Un correo por caso, y con tope por día: el caso siempre queda en la bandeja. C-CAMILA-FLEX: el de
    // una empresa Flex sale siempre (pocos y de un cliente empresa), sin gastar el cupo de los demás.
    const destinos =
      c.flex?.empresa || (await contarDelDia(c.db, 'casos', TOPE_CORREOS_CASO_DIA))
        ? await correosEquipo(c.env, 'sistema')
        : [];
    const base = (c.env.SITIO_URL ?? 'https://divoox.com').replace(/\/$/, '');
    await Promise.all(
      destinos.map((para) =>
        enviarCorreo(c.env, {
          de: 'avisos',
          para,
          idioma: 'es',
          asunto: `Camila: caso nuevo de ${nombre}${c.flex ? ` (${marcaFlex(c.flex.empresa)})` : ''}`,
          texto: `${linea}\n\nAbre la bandeja de Camila:\n${base}/panel/camila`,
        }).catch((e: unknown) => console.error('camila: aviso del caso', e)),
      ),
    );
  } else if (visto || motivo === 'dinero')
    // Ya tenía su caso: se le suma lo que cuenta ahora con lo comprobado (cada cosa una vez, con tope) y
    // deja de ser «Camila no supo». Un reclamo de dinero queda siempre marcado como de dinero.
    await c.db
      .prepare(
        `UPDATE camila_casos SET
                resumen = CASE WHEN instr(resumen, ?1) > 0 THEN resumen
                               WHEN length(resumen) > ?4 THEN substr(resumen, 1, ?4 / 2) || ' …' || ?1
                               ELSE resumen || ?1 END,
                motivo = CASE WHEN motivo IN ('no_supo', 'sin_permiso_ia', 'ayuda') THEN ?2 ELSE motivo END
          WHERE id = ?3`,
      )
      .bind(` · También: ${base0}${visto}`, motivo.slice(0, 30), abierto.id, TOPE_RESUMEN_CASO)
      .run();
  return {
    ok: true,
    texto: t(
      c.idioma,
      'Abrí un caso para el equipo de soporte. Una persona del equipo te responde por aquí mismo.',
      'I opened a case for the support team. A person on the team will reply right here.',
    ),
  };
}

export async function buscarRespuesta(c: Contexto, tema: string): Promise<ResultadoHerramienta> {
  const q = `${tema} ${c.pregunta}`;
  const aprobadas = await buscarAprobadas(c.db, q, c.idioma);
  // Todas las guías públicas de Docs (cliente y conductor), primero las que le tocan a quien pregunta.
  const guias = guiasPara(c, q, 3);
  if (guias.length) c.guias = guias.map((g) => g.guia.ruta);
  if (!aprobadas.length && !guias.length)
    return {
      ok: false,
      texto: t(c.idioma, 'No hay nada sobre eso en Docs.', 'There is nothing about that in Docs.'),
    };
  return {
    ok: true,
    texto: [
      ...aprobadas.map((e) => e.texto),
      ...guias.map((g) => datoDeGuia(g.guia, q, c.idioma)),
    ].join('\n\n'),
  };
}

/** Lo que no supo responder queda anotado para la lista semanal (una vez por pregunta parecida). */
export async function anotarSinRespuesta(
  c: Contexto,
  pregunta?: string,
): Promise<ResultadoHerramienta> {
  await c.db
    .prepare(
      'INSERT INTO camila_sin_respuesta (id, persona_id, pregunta, idioma) VALUES (?, ?, ?, ?)',
    )
    .bind(nuevoId(), c.persona.id, (pregunta || c.pregunta).slice(0, 500), c.idioma)
    .run();
  return { ok: true, texto: 'anotado' };
}

export async function miEquipo(c: Contexto): Promise<ResultadoHerramienta> {
  if (!c.persona.usuario_id) return { ok: false, texto: SIN_CUENTA(c.idioma) };
  const n = await contadorDelLider(c.db, c.persona.usuario_id, c.env);
  if (!n)
    return {
      ok: false,
      texto: t(
        c.idioma,
        'Todavía no tienes un equipo a tu nombre.',
        'You do not have a team in your name yet.',
      ),
    };
  if (n.porCiudad)
    return {
      ok: true,
      texto: t(
        c.idioma,
        `Tu equipo «${n.equipo}»: ${n.registrados} registrados y ${n.activos} aprobados. Todo el que se registra en tu ciudad queda en tu equipo, sin códigos. Para bajar la app: ${n.enlace}.`,
        `Your team “${n.equipo}”: ${n.registrados} signed up and ${n.activos} approved. Everyone who signs up in your city is on your team, with no codes. To get the app: ${n.enlace}.`,
      ),
      datos: { ...n, codigo: undefined },
    };
  return {
    ok: true,
    texto: t(
      c.idioma,
      `Tu equipo «${n.equipo}»: ${n.registrados} registrados y ${n.activos} aprobados. Tu enlace para registrar a tu gente: ${n.enlace}. Tu código QR está en Divoox Driver, «Mi equipo».`,
      `Your team “${n.equipo}”: ${n.registrados} signed up and ${n.activos} approved. Your link to sign up your people: ${n.enlace}. Your QR code is in Divoox Driver, “My team.”`,
    ),
    datos: n,
  };
}

/** Las herramientas que ve el modelo. Ninguna lleva id, correo ni monto (C-CAMILA-HERRAMIENTAS). */
export const HERRAMIENTAS_MODELO: Herramienta[] = [
  {
    name: 'estado_cuenta',
    description:
      'Mira la cuenta de conductor de la persona que escribe y dice qué le falta para activarse.',
  },
  {
    name: 'explicar_saldo',
    description:
      'Explica el saldo para comisiones y la comisión (según Docs) y dice el saldo de la persona que escribe.',
  },
  {
    name: 'mi_saldo_divoox',
    description:
      'Dice el Saldo Divoox (crédito para pagar viajes) del PASAJERO que escribe. Úsala siempre que un pasajero pregunte por su saldo o su dinero en la app.',
  },
  {
    name: 'dar_regalo_arranque',
    description:
      'Da el regalo de arranque a la persona que escribe si le corresponde. El monto lo fija Divoox; nunca se elige.',
  },
  {
    name: 'abrir_caso',
    description:
      'Pasa la conversación a una persona del equipo. SOLO si la persona lo pide, está molesta o ya van dos intentos sin poder resolver.',
    parameters: {
      type: 'object',
      properties: {
        resumen: { type: 'string', description: 'Una sola línea, menos de 140 caracteres.' },
      },
      required: ['resumen'],
    },
  },
  {
    name: 'buscar_respuesta',
    description: 'Busca en Docs públicos de Divoox y en las respuestas aprobadas por el equipo.',
    parameters: { type: 'object', properties: { tema: { type: 'string' } }, required: ['tema'] },
  },
  {
    name: 'no_se',
    description:
      'Anota la pregunta que no sabes responder con Docs ni con lo aprobado, para que el equipo prepare la respuesta.',
    parameters: { type: 'object', properties: { pregunta: { type: 'string' } } },
  },
  {
    name: 'mi_equipo',
    description:
      'Para el Gerente de Zona: cuántos registró la persona que escribe, cuántos están activos y su enlace.',
  },
  {
    name: 'reportar_fallo',
    description:
      'La persona cuenta que algo de la app o de la página le falla (no carga, se cierra, da un error, no le deja hacer algo o no ve algo que debería ver) y ninguna guía lo explica. Abre el reporte para el equipo técnico; después de llamarla no escribas nada más.',
  },
  // C-CAMILA-COMPRUEBA: el modelo no lee sus viajes ni su dinero. Dice de cuál se trata; el código mira la
  // cuenta y contesta, y al modelo no vuelve nada.
  {
    name: 'revisar_su_cuenta',
    description:
      'La persona cuenta un problema SUYO, no una duda general: carreras (es conductor y no le llegan carreras o no se puede conectar), viaje (un viaje o pedido suyo que no llega, se canceló o salió mal) o dinero (una recarga, un retiro, un regalo o un cobro suyo que no ve). Divoox revisa su cuenta y le contesta; después de llamarla no escribas nada más.',
    parameters: {
      type: 'object',
      properties: { tema: { type: 'string', enum: ['carreras', 'viaje', 'dinero'] } },
      required: ['tema'],
    },
  },
];

/** Lo que solo tiene sentido para un conductor, y lo que solo tiene sentido para un pasajero. */
const SOLO_CONDUCTOR = new Set([
  'estado_cuenta',
  'explicar_saldo',
  'dar_regalo_arranque',
  'mi_equipo',
]);
const SOLO_PASAJERO = new Set(['mi_saldo_divoox']);
/**
 * C-CAMILA-IA-SIN-PREGUNTAR — todos los países. Sin permiso de datos, el modelo no contesta un dato de la
 * cuenta: dice DE CUÁL se trata, de esta lista cerrada, y el código lo busca y lo escribe. No recibe nada
 * de vuelta. Se le da a todo el que no tiene ese permiso, tenga cuenta o no: así tampoco sabe si la tiene.
 */
export const TEMAS_DE_SU_CUENTA = [
  'saldo',
  'estado',
  'equipo',
  'caso',
  'carreras',
  'viaje',
  'dinero',
  'otro',
] as const;
export type TemaDeSuCuenta = (typeof TEMAS_DE_SU_CUENTA)[number];
export const DATO_DE_SU_CUENTA: Herramienta = {
  name: 'dato_de_su_cuenta',
  description:
    'La persona pregunta por un dato suyo. Di solo de cuál se trata: saldo (cuánto tiene), estado (si ya está aprobada o qué le falta), equipo (su equipo o su código), caso (un caso o reporte suyo), carreras (es conductor y no le llegan carreras o no se puede conectar), viaje (un viaje o pedido suyo que no llega, se canceló o salió mal), dinero (una recarga, un retiro, un regalo, un pago o un cobro suyo) u otro. La respuesta la da Divoox.',
  parameters: {
    type: 'object',
    properties: { tema: { type: 'string', enum: [...TEMAS_DE_SU_CUENTA] } },
    required: ['tema'],
  },
};
/** Lo que no está en la lista es «otro»: pasa al equipo y no se le enseña a la persona. */
export const temaValido = (x: unknown): TemaDeSuCuenta =>
  TEMAS_DE_SU_CUENTA.find((t) => t === x) ?? 'otro';

/**
 * ¿El modelo escribió la señal en vez de llamarla? Su nombre, o un renglón que solo dice «cuenta: <tema>».
 * Una frase normal («para crear tu cuenta: abre la app…») no lo es.
 */
const SENAL_ESCRITA =
  /dato_de_su_cuenta|^[\s[(*"«]*cuenta:\s?(saldo|estado|equipo|caso|carreras|viaje|dinero|otro)[^\p{L}\n]*$/imu;
export const esSenalEscrita = (texto: string) => SENAL_ESCRITA.test(texto);

/** Un caso no crece sin fin: pasado este largo queda el principio y lo último (el hilo lo tiene todo). */
const TOPE_RESUMEN_CASO = 900;

/** Las frases conocidas por un dato de su cuenta (texto ya normalizado): ni siquiera llegan al modelo. */
const FRASES_DE_SU_CUENTA: [RegExp, TemaDeSuCuenta][] = [
  [
    /\bcuant[oa] (dinero|plata|saldo|credito) (me queda|tengo|hay)\b|\bcuanto (me queda|tengo)\b|\bhow much (money|balance|credit)? ?(do i have|is left)\b|\bllego (la|mi) recarga\b|\bdid my top ?up\b/,
    'saldo',
  ],
  [
    /\b(estoy|fui|soy|sigo) (ya )?(aprobad|activad|verificad|habilitad)[oa]\b|\bme han (ya )?(aprobad|activad|verificad|habilitad|aceptad|rechazad|suspendid|bloquead)o\b|\b(me aprobaron|me activaron|me verificaron|me habilitaron)\b|\bam i (already )?(approved|active|verified)\b|\b(approved?|activated?|verif(y|ied)) (me|my)\b|\b(va|esta) mi (solicitud|registro|verificacion)\b/,
    'estado',
  ],
  [
    /\bmi codigo\b.*\b(invitacion|equipo|referid)|\bmy (invite|invitation|referral|team) code\b/,
    'equipo',
  ],
  [
    /\bme han (ya )?(pagado|depositado|acreditado)\b|\b(cuando|ya) me (pagan|pagaron|depositan|depositaron)\b|\bwhen (do|will) i get paid\b|\bcuanto (les )?debo( a divoox| hoy)?\W*$|\bhow much do i owe\b|\b(donde|por donde) (esta|va|viene) mi\b|\bwhere( is|s) my\b|\bque paso con mi\b|\bwhat happened (to|with) my\b|\bcomo va lo mio\b/,
    'otro',
  ],
];
export const temaDeSuCuenta = (normalizado: string) =>
  FRASES_DE_SU_CUENTA.find(([frase]) => frase.test(normalizado))?.[1] ?? null;

/** El dato, buscado y escrito por el código. Null: no lo sabe (pasa al equipo a la primera). */
export async function datoDeSuCuenta(c: Contexto, tema: TemaDeSuCuenta): Promise<string | null> {
  if (!c.persona.usuario_id)
    return tema === 'otro'
      ? null
      : (await (tema === 'saldo' ? saldoDivoox : estadoCuenta)(c)).texto;
  const papel = papelDe(c);
  if (tema === 'saldo' && papel !== 'otro') return (await explicarSaldo(c)).texto;
  if (tema === 'estado' && papel === 'conductor') return (await estadoCuenta(c)).texto;
  if (tema === 'equipo' && papel === 'conductor') return (await miEquipo(c)).texto;
  return null;
}

const DE_VISITANTE = new Set(['buscar_respuesta', 'no_se', 'abrir_caso', 'reportar_fallo']);

/**
 * C-CAMILA-PAPEL: las herramientas que ve el modelo según con quién habla. Un pasajero no recibe
 * ninguna herramienta de conductor (ni el modelo puede llamarla: `ejecutar` lo niega igual).
 */
export function herramientasPara(c: Pick<Contexto, 'rol' | 'persona' | 'enChat'>): Herramienta[] {
  const papel = papelDe(c);
  return HERRAMIENTAS_MODELO.filter((h) =>
    papel === 'visitante'
      ? DE_VISITANTE.has(h.name)
      : papel === 'conductor'
        ? !SOLO_PASAJERO.has(h.name)
        : !SOLO_CONDUCTOR.has(h.name) && (papel === 'pasajero' || h.name !== 'revisar_su_cuenta'),
  ).filter((h) => c.enChat || h.name !== 'reportar_fallo');
}

export async function ejecutar(c: Contexto, nombre: string, args: Record<string, unknown> = {}) {
  // C-CAMILA-PAPEL: aunque el modelo la pida, una herramienta que no es del papel de quien escribe no corre.
  if (!herramientasPara({ ...c, enChat: true }).some((h) => h.name === nombre))
    return {
      ok: false,
      texto:
        'Esa herramienta no corresponde a la persona con la que hablas. No le des datos de conductor a un pasajero ni al revés.',
    };
  const valores = new Map(Object.entries(args));
  const texto = (k: string) => {
    const v = valores.get(k);
    return typeof v === 'string' ? v : '';
  };
  switch (nombre) {
    case 'estado_cuenta':
      return estadoCuenta(c);
    case 'explicar_saldo':
      return explicarSaldo(c);
    case 'mi_saldo_divoox':
      return saldoDivoox(c);
    case 'dar_regalo_arranque':
      return darRegaloArranque(c);
    case 'abrir_caso':
      // Solo pasa a una persona si la pidió, si está molesta o tras dos intentos sin resolver.
      if (!c.puedePasar)
        return {
          ok: false,
          texto:
            'Todavía no se pasa a una persona. Intenta resolverlo tú: busca en Docs con otras palabras o pídele que te lo explique de otra forma.',
        };
      return abrirCaso(c, texto('resumen'));
    case 'buscar_respuesta':
      return buscarRespuesta(c, texto('tema'));
    case 'no_se':
      c.noSupo = true;
      return anotarSinRespuesta(c, texto('pregunta'));
    case 'mi_equipo':
      return miEquipo(c);
    case 'revisar_su_cuenta':
      c.pideRevision = temaValido(args.tema);
      return { ok: true, texto: 'Se está revisando.' };
    case 'reportar_fallo':
      // No hace nada aquí: el reporte lo abre el cerebro y lo lleva su propia conversación.
      c.quiereReporte = true;
      return { ok: true, texto: 'Reporte abierto.' };
    default:
      return { ok: false, texto: 'Herramienta desconocida.' };
  }
}
