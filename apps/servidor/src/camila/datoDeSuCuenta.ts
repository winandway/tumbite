import { fichasDe, queParaLaPersona } from '@tumbite/compartido';
import { pedidosAbiertos } from '../pedidosReemplazo';
import type { IdiomaCamila } from './identidad';
import type { Herramienta } from './modelo';
import { abrirCaso, type Contexto, estadoCuenta } from './herramientas';

/**
 * C-CAMILA-SOPORTE-SIN-PERMISO (26 dic 2026, condición del dueño del módulo) — todos los países. Tres datos
 * de la cuenta que Camila ahora contesta a quien está identificado, y que escribe el CÓDIGO, no el modelo:
 *  - `viaje`: en qué va su viaje en curso y a dónde va,
 *  - `documento`: qué le falta o qué se le pidió de nuevo, con su motivo,
 *  - `estado`: si su cuenta está activa o en pausa, y por qué.
 * Las frases conocidas ni llegan al modelo. Con las demás, el modelo solo dice DE CUÁL se trata (una lista
 * cerrada) y no recibe nada de vuelta. La respuesta queda marcada y en el hilo el modelo ve «[respuesta
 * omitida]»: ningún campo nuevo de la cuenta sale al proveedor.
 */
const TEMAS_DE_SU_CUENTA = ['viaje', 'documento', 'estado'] as const;
export type TemaDeSuCuenta = (typeof TEMAS_DE_SU_CUENTA)[number];
export const DATO_DE_SU_CUENTA: Herramienta = {
  name: 'dato_de_su_cuenta',
  description:
    'La persona pregunta por uno de estos tres datos suyos: viaje (dónde va su viaje en curso), documento (qué documento le falta o cuál se le pidió de nuevo) o estado (si su cuenta está activa o en pausa, y por qué). Di solo de cuál se trata: la respuesta la escribe Divoox y tú no la ves.',
  parameters: {
    type: 'object',
    properties: { tema: { type: 'string', enum: [...TEMAS_DE_SU_CUENTA] } },
    required: ['tema'],
  },
};
/** Lo que no está en la lista no es un tema: se contesta como lo que Camila no supo. */
export const temaValido = (x: unknown): TemaDeSuCuenta | null =>
  TEMAS_DE_SU_CUENTA.find((t) => t === x) ?? null;

/**
 * ¿El modelo escribió la señal en vez de llamarla? Su nombre, o un renglón que solo dice «cuenta: <tema>».
 * Una frase normal («para crear tu cuenta: abre la app…») no lo es.
 */
const SENAL_ESCRITA =
  /dato_de_su_cuenta|^[\s[(*"«]*cuenta:\s?(viaje|documento|estado)[^\p{L}\n]*$/imu;
export const esSenalEscrita = (texto: string) => SENAL_ESCRITA.test(texto);
export const temaEscrito = (texto: string) =>
  temaValido(/\b(viaje|documento|estado)\b/i.exec(texto)?.[1]?.toLowerCase());

/** Las frases conocidas (texto ya normalizado). */
const VIAJE =
  /\b(donde|como|cuando) (va|esta|viene|sigue|llega) mi (viaje|carrera|conductor|chofer)\b|\b(mi|el) (viaje|carrera) en curso\b|\bestado de mi (viaje|carrera)\b|\bcuanto le falta a mi (viaje|conductor|chofer)\b|\bwhere( is|s) my (ride|trip|driver)\b|\b(status of my|my current) (ride|trip)\b/;
const DOCUMENTO =
  /\b(que|cual|cuales) (documentos?|papel|papeles|fotos?) (me (falta|faltan|pidieron|piden)|tengo pendientes?|tengo que (repetir|mandar de nuevo|volver a (subir|mandar)))\b|\bme (pidieron|piden|estan pidiendo) (de nuevo|otra vez|repetir)\b|\b(which|what) (documents?|photos?) (am i missing|do i (need to|have to) (resend|send again|retake))\b/;
const ESTADO =
  /\bmi cuenta (ya )?(esta |sigue )?(activa|activada|en pausa|pausada|suspendida|bloqueada|inactiva)\b|\b(esta|sigue) (activa|activada|en pausa|pausada|suspendida|bloqueada) mi cuenta\b|\b(pausaron|suspendieron|bloquearon) (la|mi) cuenta\b|\bme (han )?(pausaron|suspendieron|bloquearon|suspendido|bloqueado)\b|\b(estoy|sigo) (suspendid[oa]|bloquead[oa]|en pausa)\b|\bmy account (is )?(active|paused|suspended|blocked|on hold)\b|\b(paused|suspended|blocked) my account\b/;
export const temaDeSuCuenta = (normalizado: string): TemaDeSuCuenta | null =>
  VIAJE.test(normalizado)
    ? 'viaje'
    : DOCUMENTO.test(normalizado)
      ? 'documento'
      : ESTADO.test(normalizado)
        ? 'estado'
        : null;

/** `reservado`: lleva un dato que no va al proveedor (ni en el hilo ni a traducir). */
export type DatoDeSuCuenta = { texto: string; reservado: boolean };
const t = (i: IdiomaCamila, es: string, en: string) => (i === 'en' ? en : es);

const PIEZAS = new Map<string, [string, string]>([
  ['cedula', ['tu documento de identidad', 'your ID document']],
  ['cara', ['la foto de tu cara', 'the photo of your face']],
  ['licencia', ['tu licencia', 'your license']],
  ['seguro', ['tu seguro', 'your insurance']],
  ['foto_frente', ['la foto del frente de tu vehículo', 'the front photo of your vehicle']],
  ['foto_placa', ['la foto de la placa', 'the photo of your license plate']],
  [
    'foto_interior',
    ['la foto del interior de tu vehículo', 'the photo of your vehicle’s interior'],
  ],
  ['foto_equipo_frio', ['la foto del equipo de frío', 'the photo of your cooling unit']],
  ['permiso_sanitario', ['tu permiso sanitario', 'your vehicle health permit']],
  ['registro', ['el título o registro de tu vehículo', 'your vehicle title or registration']],
  ['vehiculo', ['tu vehículo', 'your vehicle']],
]);
const pieza = (clave: string, i: IdiomaCamila) => {
  const par = PIEZAS.get(clave) ?? ['un documento', 'a document'];
  return i === 'en' ? par[1] : par[0];
};

/** Lo que el equipo le pidió de nuevo, con el motivo que ya vio en su aviso de Driver. */
async function pedidoDeNuevo(c: Contexto, id: string) {
  const pedidos = await pedidosAbiertos(c.db, id);
  return {
    enPausa: pedidos.some((p) => p.bloquea),
    lineas: pedidos.map((p) => {
      const motivo = p.motivo.trim().replace(/[.\s]+$/, '');
      return `${t(c.idioma, 'Te pedimos de nuevo', 'We asked you again for')} ${pieza(p.clave, c.idioma)}${motivo ? `: ${motivo}` : ''}.`;
    }),
  };
}
const DONDE_SE_MANDA = (i: IdiomaCamila) =>
  t(
    i,
    'Se manda desde Divoox Driver, en tus papeles.',
    'You send it from Divoox Driver, in your documents.',
  );

/** Cada estado del viaje, dicho al pasajero y dicho al conductor. */
const PASOS_VIAJE = new Map<string, { pasajero: [string, string]; conductor: [string, string] }>([
  [
    'pago_pendiente',
    {
      pasajero: ['está esperando el pago', 'is waiting for the payment'],
      conductor: ['está esperando el pago', 'is waiting for the payment'],
    },
  ],
  [
    'buscando',
    {
      pasajero: ['está buscando conductor', 'is looking for a driver'],
      conductor: ['está buscando conductor', 'is looking for a driver'],
    },
  ],
  [
    'asignado',
    {
      pasajero: [
        'ya tiene conductor, y va hacia el punto de recogida',
        'has a driver, who is on the way to the pickup point',
      ],
      conductor: [
        'está asignado a ti: ve al punto de recogida',
        'is yours: go to the pickup point',
      ],
    },
  ],
  [
    'conductor_llego',
    {
      pasajero: [
        'tiene a tu conductor en el punto de recogida, esperándote',
        'has your driver at the pickup point, waiting for you',
      ],
      conductor: [
        'está en el punto de recogida, esperando al pasajero',
        'is at the pickup point, waiting for the passenger',
      ],
    },
  ],
  [
    'en_curso',
    {
      pasajero: ['va en camino a tu destino', 'is on the way to your destination'],
      conductor: ['va en camino al destino', 'is on the way to the destination'],
    },
  ],
]);

/** Su viaje en curso: en qué va y a dónde. Solo el suyo; nunca datos de la otra persona ni el código. */
async function viajeEnCurso(c: Contexto, id: string): Promise<DatoDeSuCuenta> {
  const v = await c.db
    .prepare(
      `SELECT v.estado, v.destino_direccion AS destino, o.conductor_id = ?1 AS conduce
         FROM operaciones o JOIN viajes v ON v.operacion_id = o.id
        WHERE (o.cliente_id = ?1 OR o.conductor_id = ?1)
          AND o.estado_general IN ('pago_pendiente', 'buscando', 'asignada', 'en_curso')
        ORDER BY o.actualizado_en DESC LIMIT 1`,
    )
    .bind(id)
    .first<{ estado: string; destino: string; conduce: number | null }>();
  const paso = v ? PASOS_VIAJE.get(v.estado) : undefined;
  if (!v || !paso)
    return {
      texto: t(
        c.idioma,
        'En este momento no veo un viaje en curso en tu cuenta.',
        'I do not see a ride in progress on your account right now.',
      ),
      reservado: true,
    };
  const [es, en] = Number(v.conduce) ? paso.conductor : paso.pasajero;
  return {
    texto: t(
      c.idioma,
      `Tu viaje ${es}.\nDestino: ${v.destino}.\nLo sigues en el mapa de tu app.`,
      `Your ride ${en}.\nDestination: ${v.destino}.\nYou can follow it on the map in your app.`,
    ),
    reservado: true,
  };
}

/** Qué documento le falta (la misma barra que ve en Driver) y cuál se le pidió de nuevo. */
async function documentos(c: Contexto, id: string): Promise<DatoDeSuCuenta | null> {
  const rol = await c.db
    .prepare('SELECT rol FROM usuarios WHERE id = ? AND activo = 1')
    .bind(id)
    .first<string>('rol');
  // Solo el conductor manda documentos por Driver; a los demás los atiende el equipo, sin adivinar.
  if (rol !== 'repartidor') return null;
  const [{ barraActivacion }, { faltanDeBarra, faltanEnPlazo }] = await Promise.all([
    import('../activacion'),
    import('../kycSimple'),
  ]);
  const [pedidos, barra] = await Promise.all([
    pedidoDeNuevo(c, id),
    barraActivacion(c.db, id, c.env),
  ]);
  const fichas = fichasDe([...faltanDeBarra(barra), ...faltanEnPlazo(barra)], c.idioma);
  const suyas = fichas
    .filter((f) => !f.loHaceDivoox)
    .map((f) => `- ${queParaLaPersona(f.que, c.idioma)}`);
  const lineas = [...pedidos.lineas];
  if (suyas.length) lineas.push(t(c.idioma, 'Todavía te falta:', 'You still need:'), ...suyas);
  if (lineas.length) lineas.push(DONDE_SE_MANDA(c.idioma));
  else
    lineas.push(
      fichas.length
        ? t(
            c.idioma,
            'No te falta nada por mandar: lo que queda lo está revisando el equipo.',
            'You have nothing left to send: the team is reviewing the rest.',
          )
        : t(c.idioma, 'No te falta ningún documento.', 'You are not missing any document.'),
    );
  return { texto: lineas.join('\n'), reservado: true };
}

const LO_EXPLICA_UNA_PERSONA = (i: IdiomaCamila) =>
  t(
    i,
    'Una persona del equipo te explica el motivo por aquí.',
    'A person on the team will explain why right here.',
  );

/** El estado de una tienda, como está en la base. Los que solo cambia el equipo abren su caso. */
const ESTADOS_TIENDA = new Map<string, { dice: [string, string]; caso: boolean }>([
  [
    'aprobado',
    {
      dice: [
        'está aprobada: recibe pedidos cuando la tienes abierta.',
        'is approved: it gets orders while you have it open.',
      ],
      caso: false,
    },
  ],
  [
    'pendiente',
    {
      dice: [
        'está en revisión: todavía no recibe pedidos.',
        'is under review: it is not getting orders yet.',
      ],
      caso: false,
    },
  ],
  [
    'pausado',
    {
      dice: ['está en pausa: no recibe pedidos.', 'is on hold: it is not getting orders.'],
      caso: true,
    },
  ],
  [
    'rechazado',
    {
      dice: ['no fue aprobada: no recibe pedidos.', 'was not approved: it is not getting orders.'],
      caso: true,
    },
  ],
]);
/** Un comercio pregunta por su cuenta: lo que cuenta es su tienda. Sin tienda o sin saberlo, null. */
async function estadoDeSuTienda(c: Contexto, id: string): Promise<DatoDeSuCuenta | null> {
  const r = await c.db
    .prepare('SELECT nombre, estado FROM restaurantes WHERE dueno_id = ?')
    .bind(id)
    .first<{ nombre: string; estado: string }>();
  const e = r ? ESTADOS_TIENDA.get(r.estado) : undefined;
  if (!r || !e) return null;
  if (e.caso) await abrirCaso(c, c.pregunta, 'ayuda');
  const lineas = [
    `${t(c.idioma, 'Tu tienda', 'Your store')} ${r.nombre} ${t(c.idioma, ...e.dice)}`,
    ...(e.caso ? [LO_EXPLICA_UNA_PERSONA(c.idioma)] : []),
  ];
  return { texto: lineas.join('\n'), reservado: true };
}

/** De lo que falta, solo papeles: su saldo, su pago móvil o su ciudad no se nombran. */
const ES_PAPEL = /^(cara|documento|identidad|papeles|requisitos|sin_placa)|vehiculo/;
export const papelesQueFaltan = (fichas: ReturnType<typeof fichasDe>, idioma: 'es' | 'en') =>
  fichas
    .filter((f) => !f.loHaceDivoox && ES_PAPEL.test(f.clave))
    .map((f) => queParaLaPersona(f.que, idioma));
const ESTADO_OTRA_TIENDA = new Map<string, [string, string]>([
  ['aprobado', ['Está activa.', 'It is active.']],
  ['pendiente', ['Está en revisión.', 'It is under review.']],
  ['pausado', ['Está en pausa.', 'It is on hold.']],
  ['rechazado', ['No está activa.', 'It is not active.']],
]);
/** ¿La cuenta de conductor está frenada, por el equipo o por sus papeles? Solo el sí o el no. */
const enPausa = async (db: D1Database, id: string) =>
  Boolean(
    await db
      .prepare(
        `SELECT 1 WHERE EXISTS (SELECT 1 FROM usuario_papeles WHERE usuario_id = ?1
             AND papel = 'repartidor' AND estado = 'suspendido')
           OR EXISTS (SELECT 1 FROM conductor_bloqueos WHERE conductor_id = ?1 AND servicio_id IS NULL
             AND levantado_en IS NULL AND (hasta IS NULL OR hasta > datetime('now')))`,
      )
      .bind(id)
      .first(),
  );

/** Si su cuenta está activa o en pausa, y por qué; y, al conductor, lo de siempre (`estadoCuenta`). */
export async function situacionDeSuCuenta(c: Contexto): Promise<DatoDeSuCuenta | null> {
  const id = c.persona.usuario_id;
  if (!id) return null;
  const u = await c.db
    .prepare(
      `SELECT u.activo, u.rol, r.pausado = 1 AND r.conectado = 1 AS descanso,
              EXISTS (SELECT 1 FROM usuario_papeles p WHERE p.usuario_id = u.id
                 AND p.papel = 'repartidor' AND p.estado = 'suspendido') AS por_papeles,
              EXISTS (SELECT 1 FROM conductor_bloqueos b WHERE b.conductor_id = u.id
                 AND b.servicio_id IS NULL AND b.levantado_en IS NULL
                 AND (b.hasta IS NULL OR b.hasta > datetime('now'))
                 AND NOT EXISTS (SELECT 1 FROM pedidos_reemplazo p
                       WHERE p.bloqueo_id = b.id AND p.resuelto_en IS NULL)) AS por_equipo
         FROM usuarios u LEFT JOIN repartidores r ON r.usuario_id = u.id WHERE u.id = ?`,
    )
    .bind(id)
    .first<{
      activo: number;
      rol: string;
      descanso: number;
      por_papeles: number;
      por_equipo: number;
    }>();
  // La cuenta entera cerrada por el equipo: el motivo lo explica una persona, no Camila.
  if (!u || !Number(u.activo)) return null;
  if (u.rol === 'restaurante') return estadoDeSuTienda(c, id);
  // De los demás papeles (franquicia, equipo…) el código no sabe si algo suyo está frenado: lo ve el equipo.
  if (u.rol !== 'cliente' && u.rol !== 'repartidor') return null;
  if (u.rol === 'cliente')
    return {
      texto: t(
        c.idioma,
        'Tu cuenta está activa: puedes usarla con normalidad.',
        'Your account is active: you can use it as usual.',
      ),
      reservado: true,
    };
  const pedidos = await pedidoDeNuevo(c, id);
  const EN_PAUSA = t(
    c.idioma,
    'Tu cuenta de conductor está en pausa',
    'Your driver account is on hold',
  );
  if (Number(u.por_equipo)) {
    // El motivo lo escribió el equipo para el equipo: no se copia. Lo explica una persona, con su caso.
    await abrirCaso(c, c.pregunta, 'ayuda');
    return {
      texto: `${EN_PAUSA}.\n${t(c.idioma, 'La puso en pausa el equipo de Divoox.', 'The Divoox team put it on hold.')} ${LO_EXPLICA_UNA_PERSONA(c.idioma)}`,
      reservado: true,
    };
  }
  if (Number(u.por_papeles) || pedidos.enPausa) {
    // Sin un pedido abierto no hay qué mandar: sin su caso, la persona quedaría en pausa y sin salida.
    if (!pedidos.lineas.length) await abrirCaso(c, c.pregunta, 'ayuda');
    return {
      texto: [
        `${EN_PAUSA} ${t(c.idioma, 'por tus papeles', 'because of your documents')}.`,
        ...(pedidos.lineas.length
          ? [...pedidos.lineas, DONDE_SE_MANDA(c.idioma)]
          : [LO_EXPLICA_UNA_PERSONA(c.idioma)]),
      ].join('\n'),
      reservado: true,
    };
  }
  const { texto } = await estadoCuenta(c);
  const antes = [
    ...pedidos.lineas,
    ...(Number(u.descanso)
      ? [
          t(
            c.idioma,
            'Tienes Divoox Driver en pausa: quítala en Inicio para volver a recibir viajes.',
            'You have Divoox Driver paused: resume it on Home to get rides again.',
          ),
        ]
      : []),
  ];
  return { texto: [...antes, texto].join('\n'), reservado: antes.length > 0 };
}

/**
 * El mismo celular confirmado en dos cuentas suyas (cliente y conductor): por WhatsApp se abre la que lo
 * confirmó más tarde, y a la otra se llega pidiéndola.
 */
const OTRA_CUENTA =
  /\b(mi|la) otra cuenta\b|\bmy other (account|profile)\b|\bcuenta (de|como) (cliente|pasajer[oa]|conductor[a]?|chofer|repartidor[a]?|comercio|tienda|restaurante)\b|\b(customer|passenger|rider|driver|store|restaurant) account\b/;
const PAPEL_NOMBRADO: [RegExp, string][] = [
  [/\b(cliente|pasajer[oa]|customer|passenger|rider)\b/, 'cliente'],
  [/\b(conductor[a]?|chofer|repartidor[a]?|driver)\b/, 'repartidor'],
  [/\b(comercio|tienda|restaurante|store|restaurant)\b/, 'restaurante'],
];
const NOMBRE_CUENTA = new Map<string, [string, string]>([
  ['cliente', ['En tu cuenta de cliente:', 'On your customer account:']],
  ['repartidor', ['En tu cuenta de conductor:', 'On your driver account:']],
  ['restaurante', ['En la cuenta de tu tienda:', 'On your store account:']],
]);
/** ¿Pide otra cuenta? «otra» sin decir cuál, el papel que nombró, o null. Texto ya normalizado. */
export const cuentaQuePide = (normalizado: string) => {
  const m = OTRA_CUENTA.exec(normalizado)?.[0];
  if (!m) return null;
  return PAPEL_NOMBRADO.find(([r]) => r.test(m))?.[1] ?? 'otra';
};
/**
 * Lo de su otra cuenta: SOLO si está activa o en pausa y qué papel falta, por su nombre genérico. El mismo número
 * no prueba que sea la misma persona: una línea cambia de dueño y la cuenta anterior la sigue teniendo confirmada
 * (número reciclado). Nunca su viaje, una dirección, el motivo que escribió el equipo, el nombre de una tienda ni
 * nada de otra persona, y no abre un caso. Para lo demás tiene que entrar con esa cuenta. Null: pasa al equipo.
 */
export async function datoDeSuOtraCuenta(
  c: Contexto,
  otra: { id: string; rol: string },
): Promise<DatoDeSuCuenta | null> {
  const nombre = NOMBRE_CUENTA.get(otra.rol);
  if (!nombre) return null;
  const falta: string[] = [];
  let estado: [string, string] = ['Está activa.', 'It is active.'];
  if (otra.rol === 'restaurante') {
    const tienda = await c.db
      .prepare('SELECT estado FROM restaurantes WHERE dueno_id = ?')
      .bind(otra.id)
      .first<string>('estado');
    const dice = ESTADO_OTRA_TIENDA.get(tienda ?? '');
    if (!dice) return null;
    estado = dice;
  } else if (otra.rol === 'repartidor') {
    const [{ barraActivacion }, { faltanDeBarra, faltanEnPlazo }] = await Promise.all([
      import('../activacion'),
      import('../kycSimple'),
    ]);
    const [pausa, pedidos, barra] = await Promise.all([
      enPausa(c.db, otra.id),
      pedidosAbiertos(c.db, otra.id),
      barraActivacion(c.db, otra.id, c.env),
    ]);
    const pendientes = fichasDe([...faltanDeBarra(barra), ...faltanEnPlazo(barra)], c.idioma);
    if (pausa || pedidos.some((p) => p.bloquea)) estado = ['Está en pausa.', 'It is on hold.'];
    else if (pendientes.length)
      estado = ['Todavía no está activa del todo.', 'It is not fully active yet.'];
    for (const p of pedidos) falta.push(pieza(p.clave, c.idioma));
    falta.push(...papelesQueFaltan(pendientes, c.idioma));
  }
  return {
    texto: [
      t(c.idioma, ...nombre),
      t(c.idioma, ...estado),
      ...(falta.length
        ? [t(c.idioma, 'Falta:', 'Missing:'), ...[...new Set(falta)].map((f) => `- ${f}`)]
        : []),
      t(
        c.idioma,
        'Para ver algo más de esa cuenta, entra con ella en la app o en divoox.com y escríbeme desde el chat: así sé que es tuya.',
        'To see anything else on that account, sign in with it in the app or at divoox.com and write to me from the chat: that is how I know it is yours.',
      ),
    ].join('\n'),
    reservado: true,
  };
}

/** El dato, buscado y escrito por el código. Null: no lo sabe (pasa al equipo a la primera). */
export async function datoDeSuCuenta(
  c: Contexto,
  tema: TemaDeSuCuenta,
): Promise<DatoDeSuCuenta | null> {
  const id = c.persona.usuario_id;
  if (!id) return null;
  if (tema === 'viaje') return viajeEnCurso(c, id);
  if (tema === 'documento') return documentos(c, id);
  return situacionDeSuCuenta(c);
}
