import { correosEquipo } from './avisosEquipo';
import {
  CORREOS_SOPORTE,
  PAGINAS,
  enIdiomaDireccion,
  formatearMonto,
  textoLinea,
} from '@tumbite/compartido';
import { enviarCorreo } from './correo';
import type { Env } from './env';

/**
 * Los correos que el sitio manda solo: recibo del pedido, aviso al restaurante, restaurante nuevo
 * al administrador, bienvenida a la lista de espera y confirmar el correo. Todos bilingües.
 * Nunca frenan el flujo principal: si el correo falla, queda en el canario y el pedido sigue.
 */
type Idioma = 'es' | 'en';
type Linea = {
  nombreEs: string;
  nombreEn: string;
  precioCentavos: number;
  cantidad: number;
  opciones?: { id: string; nombreEs: string; nombreEn: string; precioCentavos: number }[];
  nota?: string;
};

function sitio(env: Env): string {
  return (env.SITIO_URL ?? 'https://divoox.com').replace(/\/$/, '');
}

function lineasTexto(lineas: Linea[], idioma: Idioma, moneda: string): string {
  return lineas
    .map(
      (l) =>
        // Con sus opciones y la nota del plato (C-NOTA-PLATO), como en la pantalla.
        `${l.cantidad} × ${textoLinea(l, idioma)} — ${formatearMonto(l.precioCentavos * l.cantidad, moneda, idioma)}`,
    )
    .join('\n');
}

export async function reciboDePedido(
  env: Env,
  p: {
    correo: string;
    nombre: string;
    idioma: Idioma;
    pedidoId: string;
    restaurante: string;
    lineas: Linea[];
    subtotal: number;
    envio: number;
    servicio: number;
    /** Impuesto de ventas recaudado (0 = no se muestra). */
    impuesto?: number;
    propina: number;
    regalo: number;
    total: number;
    direccion: string;
    /** C-MONEDA-RECORRIDO: la moneda del pedido (sin ella, dólares como siempre). */
    moneda?: string;
  },
) {
  const corto = p.pedidoId.slice(0, 8).toUpperCase();
  const d = p.idioma;
  const m = p.moneda ?? 'USD';
  const fm = (x: number) => formatearMonto(x, m, d);
  const asunto =
    d === 'en'
      ? `Your Divoox order #${corto} is confirmed`
      : `Tu pedido #${corto} en Divoox quedó confirmado`;
  // C-COMIDA-VE-QUIEN-PAGA (23 nov 2026): un cargo en 0 (servicio, envío) no se escribe.
  const texto =
    d === 'en'
      ? `Hi ${p.nombre},\n\nWe got your payment and ${p.restaurante} is on it.\n\n${lineasTexto(p.lineas, d, m)}\n\nSubtotal: ${fm(p.subtotal)}${p.envio ? `\nDelivery: ${fm(p.envio)}` : ''}${p.servicio ? `\nService: ${fm(p.servicio)}` : ''}${p.impuesto ? `\nTax: ${fm(p.impuesto)}` : ''}\nTip: ${fm(p.propina)}${p.regalo ? `\nGift: −${fm(p.regalo)}` : ''}\nTotal: ${fm(p.total)}\n\nDelivering to: ${p.direccion}\n\nFollow it live in the app:\n\n${sitio(env)}/app/order/${p.pedidoId}`
      : `Hola, ${p.nombre}.\n\nRecibimos tu pago y ${p.restaurante} ya está con tu pedido.\n\n${lineasTexto(p.lineas, d, m)}\n\nComida: ${fm(p.subtotal)}${p.envio ? `\nEnvío: ${fm(p.envio)}` : ''}${p.servicio ? `\nServicio: ${fm(p.servicio)}` : ''}${p.impuesto ? `\nImpuesto: ${fm(p.impuesto)}` : ''}\nPropina: ${fm(p.propina)}${p.regalo ? `\nRegalo: −${fm(p.regalo)}` : ''}\nTotal: ${fm(p.total)}\n\nLo llevamos a: ${p.direccion}\n\nSíguelo en vivo en la app:\n\n${sitio(env)}/app/order/${p.pedidoId}`;
  return enviarCorreo(env, { de: 'pedidos', para: p.correo, asunto, texto });
}

/**
 * C-AUTORIZACION-VENCIDA (16 nov 2026): cuando soporte vuelve a cobrar con la tarjeta guardada un
 * pedido ya entregado (la autorización temporal venció antes de la entrega), el cliente recibe en
 * su idioma qué pedido se cobró, cuánto, con qué tarjeta y por qué. Es el aviso que exigen las
 * reglas de las tarjetas para un cobro hecho sin el cliente presente.
 */
export async function avisoCobroAutorizacionVencida(
  env: Env,
  p: {
    correo: string;
    nombre: string;
    idioma: Idioma;
    pedidoId: string;
    restaurante: string;
    entregadoEn: string | null;
    monto: number;
    moneda: string;
    tarjeta: { marca: string; ultimos4: string } | null;
  },
) {
  const corto = p.pedidoId.slice(0, 8).toUpperCase();
  const en = p.idioma === 'en';
  const monto = formatearMonto(p.monto, p.moneda, p.idioma);
  const dia = p.entregadoEn ? String(p.entregadoEn).slice(0, 10) : null;
  const marca = p.tarjeta?.marca
    ? p.tarjeta.marca.charAt(0).toUpperCase() + p.tarjeta.marca.slice(1)
    : '';
  const tarjeta = p.tarjeta?.ultimos4
    ? en
      ? `your ${marca || 'card'} ending in ${p.tarjeta.ultimos4}`
      : `tu ${marca || 'tarjeta'} terminada en ${p.tarjeta.ultimos4}`
    : en
      ? 'the card you saved when paying'
      : 'la tarjeta que guardaste al pagar';
  const asunto = en
    ? `Charge for your Divoox order #${corto}`
    : `Cobro de tu pedido #${corto} en Divoox`;
  const texto = en
    ? `Hi ${p.nombre},\n\nYour order #${corto} from ${p.restaurante}${dia ? `, delivered on ${dia},` : ''} hadn’t been charged yet: the temporary hold on your card expired before delivery. Today we charged ${monto} to ${tarjeta}. It’s the same amount as your order, with no extra fees.\n\nIf you have any questions, just reply to this email and we’ll help.\n\n${sitio(env)}/app/order/${p.pedidoId}`
    : `Hola, ${p.nombre}.\n\nTu pedido #${corto} de ${p.restaurante}${dia ? `, entregado el ${dia},` : ''} todavía no se había cobrado: la retención temporal de tu tarjeta venció antes de la entrega. Hoy cobramos ${monto} a ${tarjeta}. Es el mismo monto de tu pedido, sin ningún cargo extra.\n\nSi tienes alguna pregunta, responde a este correo y te ayudamos.\n\n${sitio(env)}/app/order/${p.pedidoId}`;
  return enviarCorreo(env, { de: 'pedidos', para: p.correo, asunto, texto, idioma: p.idioma });
}

export async function avisoPedidoAlRestaurante(
  env: Env,
  p: {
    correo: string;
    idioma: Idioma;
    pedidoId: string;
    restaurante: string;
    lineas: Linea[];
    pagoRestaurante: number;
    notas: string;
    /** C-MONEDA-RECORRIDO: la moneda del pedido (sin ella, dólares como siempre). */
    moneda?: string;
  },
) {
  const corto = p.pedidoId.slice(0, 8).toUpperCase();
  const d = p.idioma;
  const m = p.moneda ?? 'USD';
  const fm = (x: number) => formatearMonto(x, m, d);
  const asunto = d === 'en' ? `New paid order #${corto}` : `Pedido nuevo pagado #${corto}`;
  const texto =
    d === 'en'
      ? `${p.restaurante}: a new order just came in and it's already paid.\n\n${lineasTexto(p.lineas, d, m)}${p.notas ? `\n\nCustomer notes: ${p.notas}` : ''}\n\nYou'll receive ${fm(p.pagoRestaurante)} for this order.\n\nAccept it in your panel (the alarm rings there until someone accepts):\n\n${sitio(env)}/panel/orders`
      : `${p.restaurante}: acaba de entrar un pedido nuevo y ya está pagado.\n\n${lineasTexto(p.lineas, d, m)}${p.notas ? `\n\nNotas del cliente: ${p.notas}` : ''}\n\nPor este pedido recibes ${fm(p.pagoRestaurante)}.\n\nAcéptalo en tu panel (la alarma suena ahí hasta que alguien lo acepte):\n\n${sitio(env)}/panel/orders`;
  return enviarCorreo(env, { de: 'pedidos', para: p.correo, asunto, texto });
}

export async function avisoRestauranteNuevoAlAdmin(
  env: Env,
  p: {
    restaurante: string;
    dueno: string;
    correoDueno: string;
    direccion: string;
    categoria: string;
  },
) {
  const admins = await correosEquipo(env, 'verificaciones');
  const texto = `Un comercio nuevo pidió entrar a Divoox y espera aprobación.\n\nComercio: ${p.restaurante}\nTipo: ${p.categoria || '—'}\nDirección: ${p.direccion}\nDueño: ${p.dueno} (${p.correoDueno})\n\nRevísalo y apruébalo en el panel de administración:\n\n${sitio(env)}/panel/restaurants`;
  for (const para of admins)
    await enviarCorreo(env, {
      de: 'avisos',
      para,
      asunto: `Comercio nuevo: ${p.restaurante}`,
      texto,
      responderA: p.correoDueno,
    });
}

/** Al dueño, cuando el equipo aprueba, pausa o rechaza su restaurante (F14). */
export async function correoEstadoRestaurante(
  env: Env,
  p: {
    correo: string;
    nombre: string;
    idioma: Idioma;
    restaurante: string;
    estado: 'aprobado' | 'pausado' | 'rechazado' | 'pendiente';
    motivo?: string;
  },
) {
  const en = p.idioma === 'en';
  const motivo = p.motivo?.trim();
  const porque = motivo ? (en ? `\n\nReason: ${motivo}` : `\n\nMotivo: ${motivo}`) : '';
  const panel = `${sitio(env)}/panel`;
  const textos = {
    aprobado: en
      ? [
          `${p.restaurante} is approved on Divoox`,
          `Hi ${p.nombre},\n\n${p.restaurante} is approved. Your next step: add your first dishes with their price (you can take a photo of your menu and we read it for you), set your hours and tap “Open” to start taking orders:\n\n${panel}`,
        ]
      : [
          `${p.restaurante} quedó aprobado en Divoox`,
          `Hola, ${p.nombre}.\n\n${p.restaurante} quedó aprobado. Tu siguiente paso: sube tus primeros platos con su precio (puedes tomarle una foto a tu carta y la leemos por ti), pon tu horario y toca «Abrir» para empezar a recibir pedidos:\n\n${panel}`,
        ],
    pausado: en
      ? [
          `${p.restaurante} was paused on Divoox`,
          `Hi ${p.nombre},\n\n${p.restaurante} was paused by our team and isn't taking orders for now.${porque}\n\nReply to this email if you have questions.`,
        ]
      : [
          `${p.restaurante} quedó en pausa en Divoox`,
          `Hola, ${p.nombre}.\n\nNuestro equipo puso ${p.restaurante} en pausa y por ahora no recibe pedidos.${porque}\n\nResponde este correo si tienes dudas.`,
        ],
    rechazado: en
      ? [
          `About ${p.restaurante} on Divoox`,
          `Hi ${p.nombre},\n\nWe couldn't approve ${p.restaurante} for now.${porque}\n\nReply to this email if you'd like to review it with us.`,
        ]
      : [
          `Sobre ${p.restaurante} en Divoox`,
          `Hola, ${p.nombre}.\n\nPor ahora no pudimos aprobar ${p.restaurante}.${porque}\n\nResponde este correo si quieres revisarlo con nosotros.`,
        ],
    pendiente: en
      ? [
          `${p.restaurante} is under review again`,
          `Hi ${p.nombre},\n\n${p.restaurante} went back to review.${porque}`,
        ]
      : [
          `${p.restaurante} vuelve a revisión`,
          `Hola, ${p.nombre}.\n\n${p.restaurante} volvió a revisión.${porque}`,
        ],
  }[p.estado];
  return enviarCorreo(env, {
    de: 'avisos',
    para: p.correo,
    asunto: textos[0]!,
    texto: textos[1]!,
    responderA: CORREOS_SOPORTE.restaurantes,
  });
}

/**
 * C-COMERCIOS-REVISOR: al comercio en revisión, exactamente lo que le falta para aprobarlo. La
 * respuesta va al buzón de comercios (lo atiende Camila).
 */
export async function correoComercioFalta(
  env: Env,
  p: { correo: string; nombre: string; idioma: Idioma; restaurante: string; faltan: string },
) {
  const en = p.idioma === 'en';
  const panel = `${sitio(env)}/panel`;
  return enviarCorreo(env, {
    de: 'avisos',
    para: p.correo,
    asunto: en
      ? `One step to approve ${p.restaurante} on Divoox`
      : `Un paso para aprobar ${p.restaurante} en Divoox`,
    texto: en
      ? `Hi ${p.nombre},\n\nWe reviewed ${p.restaurante} and to approve it we only need: ${p.faltan}.\n\nAdd it in the Divoox Merchant app or in your panel and we will approve it right away:\n\n${panel}\n\nReply to this email if you need help.`
      : `Hola, ${p.nombre}.\n\nRevisamos ${p.restaurante} y para aprobarlo solo nos falta: ${p.faltan}.\n\nComplétalo en la app Divoox Merchant o en tu panel y lo aprobamos enseguida:\n\n${panel}\n\nResponde este correo si necesitas ayuda.`,
    responderA: CORREOS_SOPORTE.restaurantes,
  });
}

/**
 * C-COMERCIO-SIN-CARTA: al comercio aprobado que todavía no cargó nada que vender. Le dice el paso
 * exacto y las tres formas de hacerlo (a mano, con una foto de su carta o por planilla).
 */
export async function correoComercioSinCarta(
  env: Env,
  p: { correo: string; nombre: string; idioma: Idioma; restaurante: string; platos: number },
) {
  const en = p.idioma === 'en';
  const panel = `${sitio(env)}/panel`;
  return enviarCorreo(env, {
    de: 'avisos',
    para: p.correo,
    asunto: en
      ? `${p.restaurante}: add your first dishes to start selling`
      : `${p.restaurante}: sube tus primeros platos para empezar a vender`,
    texto: en
      ? `Hi ${p.nombre},\n\n${p.restaurante} is approved on Divoox, and it still has nothing to sell. Customers only see your business once it has at least one dish with its price.\n\nAdd your first ${p.platos} dishes. It takes a few minutes, in the Divoox Merchant app or in your panel:\n\n1. Take a photo of your menu and we read the dishes for you.\n2. Or add them one by one: name, price and a photo.\n3. Then set your hours and tap “Open”.\n\n${panel}\n\nReply to this email if you want our team to load your menu for you.`
      : `Hola, ${p.nombre}.\n\n${p.restaurante} ya está aprobado en Divoox, pero todavía no tiene nada para vender. Los clientes solo ven tu negocio cuando tiene al menos un plato con su precio.\n\nSube tus primeros ${p.platos} platos. Toma unos minutos, en la app Divoox Merchant o en tu panel:\n\n1. Tómale una foto a tu carta y nosotros leemos los platos por ti.\n2. O agrégalos uno por uno: nombre, precio y una foto.\n3. Después pon tu horario y toca «Abrir».\n\n${panel}\n\nResponde este correo si quieres que nuestro equipo cargue tu carta por ti.`,
    responderA: CORREOS_SOPORTE.restaurantes,
  });
}

export async function bienvenidaListaEspera(
  env: Env,
  p: {
    correo: string;
    nombre: string;
    idioma: Idioma;
    tipo: 'comensal' | 'restaurante' | 'repartidor';
    ciudad: string;
  },
) {
  const d = p.idioma;
  const que =
    d === 'en'
      ? {
          comensal: 'order food',
          restaurante: 'bring your business on board',
          repartidor: 'start delivering',
        }[p.tipo]
      : {
          comensal: 'pedir comida',
          restaurante: 'traer tu negocio',
          repartidor: 'empezar a repartir',
        }[p.tipo];
  const asunto =
    d === 'en' ? `You're on the list, ${p.nombre}` : `Ya estás en la lista, ${p.nombre}`;
  const texto =
    d === 'en'
      ? `Hi ${p.nombre},\n\nYou're signed up to ${que} with Divoox in ${p.ciudad}. We'll email you first the moment we open in your area.\n\nThanks for being early.`
      : `Hola, ${p.nombre}.\n\nQuedaste anotado para ${que} con Divoox en ${p.ciudad}. Te avisamos primero, por este correo, en cuanto abramos en tu zona.\n\nGracias por llegar temprano.`;
  return enviarCorreo(env, {
    de: 'hola',
    para: p.correo,
    asunto,
    texto,
    responderA: CORREOS_SOPORTE.divoox,
  });
}

/**
 * C-CORREO-HONESTO: línea de disculpa que lleva SOLO el reenvío a cuentas que se quedaron sin su
 * confirmación por un problema nuestro (orden de Richard, 19 nov 2026). La confirmación normal no la lleva.
 */
export const DISCULPA_CONFIRMACION = {
  es: 'Tuvimos un inconveniente y tu correo de confirmación se demoró. Ya está resuelto: confirma tu cuenta con el botón de abajo.',
  en: 'We had an issue and your confirmation email was delayed. It’s fixed now: confirm your account with the button below.',
} as const;

export async function correoDeConfirmacion(
  env: Env,
  p: { correo: string; nombre: string; idioma: Idioma; token: string; disculpa?: boolean },
) {
  const d = p.idioma;
  const enlace = `${sitio(env)}${enIdiomaDireccion(PAGINAS.confirmEmail, d)}?token=${p.token}`;
  const asunto = d === 'en' ? 'Confirm your Divoox email' : 'Confirma tu correo de Divoox';
  const disculpa = p.disculpa ? `${DISCULPA_CONFIRMACION[d === 'en' ? 'en' : 'es']}\n\n` : '';
  const texto =
    disculpa +
    (d === 'en'
      ? `Hi ${p.nombre},\n\nWelcome to Divoox. Tap the link to confirm this email is yours (it expires in 2 days):\n\n${enlace}\n\nIf you didn't create an account, you can ignore this.`
      : `Hola, ${p.nombre}.\n\nBienvenido a Divoox. Toca el enlace para confirmar que este correo es tuyo (vence en 2 días):\n\n${enlace}\n\nSi no creaste una cuenta, ignora este correo.`);
  // C-CORREO-CUPO: confirmar la cuenta es indispensable; sale aunque el cupo del día vaya alto.
  return enviarCorreo(env, {
    de: 'avisos',
    para: p.correo,
    asunto,
    texto,
    prioridad: 'indispensable',
    tipo: 'confirmar correo',
  });
}

/**
 * C-COMERCIO-CONTACTOS (21 dic 2026, Richard): el recordatorio amable al comercio que todavía no
 * confirmó su correo o su celular. Con `token`, lleva el enlace para confirmar el correo; sin él, solo
 * le pide entrar a su panel a confirmar su WhatsApp (el correo ya está confirmado).
 */
export async function correoContactosComercio(
  env: Env,
  p: {
    correo: string;
    nombre: string;
    idioma: Idioma;
    /** El enlace de confirmar el correo (si falta confirmarlo). */
    token: string | null;
    /** ¿Falta confirmar el celular? */
    faltaCelular: boolean;
  },
) {
  const en = p.idioma === 'en';
  const panel = `${sitio(env)}/panel`;
  const enlace = p.token
    ? `${sitio(env)}${enIdiomaDireccion(PAGINAS.confirmEmail, p.idioma)}?token=${p.token}`
    : null;
  const nombre = p.nombre.trim().split(/\s+/)[0] || p.nombre;
  const asunto = enlace
    ? en
      ? 'Confirm your business email on Divoox'
      : 'Confirma el correo de tu negocio en Divoox'
    : en
      ? 'Confirm your WhatsApp to get your Divoox order alerts'
      : 'Confirma tu WhatsApp para recibir las alertas de tus pedidos';
  const partes: string[] = [];
  if (en) {
    partes.push(`Hi ${nombre},`);
    if (enlace)
      partes.push(
        `To make sure your receipts, payouts and important updates reach you, confirm that this email is yours with this link (it expires in 2 days):\n\n${enlace}`,
      );
    if (p.faltaCelular)
      partes.push(
        `${enlace ? 'Then, sign' : 'Sign'} in to your panel and confirm your WhatsApp number: you get a code in seconds, and that is where we alert you about every new order.\n\n${panel}`,
      );
    partes.push(
      'It takes less than a minute. If you did not create a Divoox account, you can ignore this email.',
    );
  } else {
    partes.push(`Hola, ${nombre}.`);
    if (enlace)
      partes.push(
        `Para que los recibos, los pagos y los avisos importantes de tu negocio te lleguen, confirma que este correo es tuyo con este enlace (vence en 2 días):\n\n${enlace}`,
      );
    if (p.faltaCelular)
      partes.push(
        `${enlace ? 'Después, entra' : 'Entra'} a tu panel y confirma tu WhatsApp: te llega un código en segundos, y por ahí te avisamos al instante de cada pedido nuevo.\n\n${panel}`,
      );
    partes.push(
      'Te toma menos de un minuto. Si no creaste una cuenta en Divoox, ignora este correo.',
    );
  }
  // C-CORREO-CUPO: confirmar los datos del negocio es indispensable para recibir pedidos.
  return enviarCorreo(env, {
    de: 'avisos',
    para: p.correo,
    asunto,
    texto: partes.join('\n\n'),
    prioridad: 'indispensable',
    tipo: 'confirmar correo',
  });
}

/** Divoox Moto · M6: alguien tocó el botón de emergencia en un viaje. Va a todo el equipo. */
export async function avisoEmergenciaViaje(
  env: Env,
  p: {
    operacionId: string;
    rol: 'pasajero' | 'conductor';
    nombre: string;
    donde: string;
    /** Contestó «Necesito ayuda» (C-AYUDA-DESPUES-DE-RESPONDER). */
    pideAyuda?: boolean;
  },
) {
  const admins = await correosEquipo(env, 'sistema');
  const quien = p.rol === 'pasajero' ? 'el pasajero' : 'el conductor';
  const texto = `EMERGENCIA en un viaje: ${quien} (${p.nombre}) ${p.pideAyuda ? 'confirmó que NECESITA AYUDA' : 'tocó el botón de emergencia'}.\n\nViaje: ${p.operacionId}\nUbicación: ${p.donde}\n\nComunícate de inmediato y revisa el viaje en el panel:\n\n${sitio(env)}/panel`;
  // C-EMERGENCIA-SIN-FRENO: cada correo por su cuenta. Devuelve cuántos salieron.
  const salieron = await Promise.all(
    admins.map((para) =>
      enviarCorreo(env, {
        de: 'avisos',
        para,
        asunto: `EMERGENCIA en un viaje de Moto (${quien})`,
        texto,
        // C-CORREO-CUPO: una emergencia nunca espera al cupo.
        prioridad: 'indispensable',
      }).then(
        // Una dirección de ejemplo no se escribe: no cuenta como que alguien lo recibió.
        (r) => r.ok && r.id !== 'omitido-de-prueba',
        (e: unknown) => {
          console.error('viajes: correo de emergencia', e);
          return false;
        },
      ),
    ),
  );
  return salieron.filter(Boolean).length;
}

/** Días que vale el enlace de la foto de una entrega (C-CORREO-ENTREGA). */
export const DIAS_FOTO_ENTREGA = 7;

/**
 * C-CORREO-ENTREGA (como DoorDash): al entregar, correo al cliente con la foto de la entrega. La
 * foto es privada: va con un enlace propio de esa entrega, imposible de adivinar, que vence a los
 * 7 días. Si fue en mano (sin foto), el correo sale igual, sin imagen.
 */
export async function correoDeEntrega(env: Env, db: D1Database, pedidoId: string) {
  const f = await db
    .prepare(
      `SELECT c.correo, c.nombre, c.idioma, r.nombre AS restaurante, p.direccion,
        (SELECT e.clave FROM evidencias e WHERE e.pedido_id = p.id AND e.tipo = 'entrega' AND e.clave <> '') AS foto
       FROM pedidos p JOIN usuarios c ON c.id = p.cliente_id JOIN restaurantes r ON r.id = p.restaurante_id
       WHERE p.id = ? AND p.estado = 'entregado'`,
    )
    .bind(pedidoId)
    .first<{
      correo: string;
      nombre: string;
      idioma: string;
      restaurante: string;
      direccion: string;
      foto: string | null;
    }>();
  if (!f) return null;
  const d: Idioma = f.idioma === 'en' ? 'en' : 'es';
  let imagen: { url: string; alt: string } | undefined;
  if (f.foto) {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    const token = btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    await db
      .prepare('INSERT INTO fotos_entrega_publicas (token, pedido_id) VALUES (?, ?)')
      .bind(token, pedidoId)
      .run();
    imagen = {
      url: `${sitio(env)}/datos/entregas/foto/${token}`,
      alt: d === 'en' ? 'Photo of your delivery' : 'Foto de tu entrega',
    };
  }
  const corto = pedidoId.slice(0, 8).toUpperCase();
  const asunto =
    d === 'en' ? `Your Divoox order #${corto} was delivered` : `Tu pedido #${corto} fue entregado`;
  const nombre = f.nombre.split(' ')[0];
  const texto =
    d === 'en'
      ? `Hi ${nombre}, your order from ${f.restaurante} was delivered to ${f.direccion}.${imagen ? ' Here’s the photo your driver took:' : ''}\n\nRate your food and your driver, or let us know if something went wrong:\n\n${sitio(env)}/app/order/${pedidoId}`
      : `Hola, ${nombre}. Tu pedido de ${f.restaurante} fue entregado en ${f.direccion}.${imagen ? ' Esta es la foto que tomó tu repartidor:' : ''}\n\nCalifica la comida y a tu repartidor, o avísanos si algo salió mal:\n\n${sitio(env)}/app/order/${pedidoId}`;
  return enviarCorreo(env, {
    de: 'pedidos',
    para: f.correo,
    asunto,
    texto,
    idioma: d,
    ...(imagen ? { imagen } : {}),
  });
}
