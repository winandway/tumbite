import type { Idioma } from '@tumbite/compartido';
import type { AvisoCampana } from './Campana';

/**
 * C-CAMPANA-SE-VACIA: qué dice cada aviso de la campana y adónde lleva (el lugar donde se resuelve).
 * El servidor da el tipo, el id, un dato corto, la fecha y si ya se leyó o se resolvió.
 */
export type AvisoServidor = {
  tipo: string;
  id: string;
  titulo?: string;
  motivo?: string;
  en: string;
  leido: boolean;
  resuelto?: boolean;
};

const TEXTOS = {
  es: {
    ticket: 'Ticket nuevo',
    camila: 'Caso nuevo de Camila',
    verificacion: 'Verificación enviada',
    foto: 'Foto de perfil nueva por revisar',
    restaurante: 'Comercio nuevo por aprobar',
    linea: 'Solicitud de línea de conductores',
    aprobacion: 'Movimiento de dinero por aprobar',
    emergencia: 'Emergencia en un viaje',
    moderacion: 'Reporte de un mensaje o reseña',
    sin_zona: 'Conductor sin ciudad: ponle su ciudad',
    registro: 'Conductor parado: le toca al equipo',
    tabulador: 'Precio del tabulador de un Gerente de Zona',
    regalo: 'Regalos de una zona: revisa el presupuesto',
    caja: 'Caja de un Gerente de Zona: falta fondo',
    pedido: 'Pedido nuevo',
    incidencia: 'Incidencia en una entrega',
    estado: 'Página de estado',
    candidato: 'Un candidato a Gerente de Zona respondió',
    otro: 'Aviso',
  },
  en: {
    ticket: 'New ticket',
    camila: 'New Camila case',
    verificacion: 'Verification submitted',
    foto: 'New profile photo to review',
    restaurante: 'New merchant to approve',
    linea: 'Driver line request',
    aprobacion: 'Money movement to approve',
    emergencia: 'Emergency on a ride',
    moderacion: 'Message or review reported',
    sin_zona: 'Driver with no city: set their city',
    registro: 'Driver stuck: up to the team',
    tabulador: 'Zone Manager price list change',
    regalo: 'Zone gifts: check the budget',
    caja: 'Zone Manager cash: fund running out',
    pedido: 'New order',
    incidencia: 'Delivery issue',
    estado: 'Status page',
    candidato: 'A Zone Manager candidate replied',
    otro: 'Notification',
  },
};

const textoDe = (tipo: string, idioma: Idioma) =>
  new Map(Object.entries(idioma === 'en' ? TEXTOS.en : TEXTOS.es)).get(tipo) ??
  (idioma === 'en' ? TEXTOS.en.otro : TEXTOS.es.otro);

/** El lugar del superadmin donde se resuelve cada aviso. */
function enlaceSuper(a: AvisoServidor, raiz: string) {
  const id = encodeURIComponent(a.id);
  switch (a.tipo) {
    case 'ticket':
      return `${raiz}/tickets/${id}`;
    case 'camila':
      return `${raiz}/camila?view=bandeja&person=${id}`;
    case 'verificacion':
      return `${raiz}/verifications/${id}`;
    // C-CAMBIAR-FOTO-PERFIL: las dos fotos están arriba en Verificaciones.
    case 'foto':
      return `${raiz}/verifications`;
    // C-CANDIDATO-ESCRIBIRLE: la respuesta está en la conversación de su ficha.
    case 'candidato':
      return `${raiz}/zone-manager-applications/${id}`;
    case 'restaurante':
      return `${raiz}/restaurants/${id}`;
    case 'linea':
      return `${raiz}/zone-managers`;
    case 'aprobacion':
      return `${raiz}/approvals`;
    case 'emergencia':
      return `${raiz}/rides/${id}`;
    case 'moderacion':
      return `${raiz}/moderation`;
    // La ficha del conductor: ahí, en sus tres puntos, «Cambiar ciudad».
    case 'sin_zona':
      return `${raiz}/drivers/${id}`;
    // C-VIGILANTE-REGISTROS: el conductor parado en un paso del equipo, en Verificaciones.
    case 'registro':
      return `${raiz}/verifications/${id}`;
    // C-TABULADOR-SERVIDOR: el precio que propuso un Gerente, donde están Aprobar y Deshacer.
    case 'tabulador':
      return `${raiz}/rides#tabulador`;
    // C-REGALOS-TOPE-ZONA: la vista de regalos encendidos por zona, con lo gastado.
    case 'regalo':
      return `${raiz}/configuration#regalos-zona`;
    // C-CAJA-SIN-NEGATIVO: falta fondo, fondo bajo o fondo en otra moneda; en Saldo de Gerentes.
    case 'caja':
      return `${raiz}/agents`;
    // C-ESTADO-AVISA-EQUIPO: la página de estado en amarillo o rojo, en «Estado público».
    case 'estado':
      return `${raiz}/public-status`;
    default:
      return raiz;
  }
}

export function avisosDelSuperadmin(
  lista: AvisoServidor[],
  raiz: string,
  idioma: Idioma,
): AvisoCampana[] {
  return lista.map((a) => ({
    clave: `${a.tipo}-${a.id}`,
    texto: textoDe(a.tipo, idioma),
    detalle: a.titulo || undefined,
    en: a.en,
    a: enlaceSuper(a, raiz),
    leido: a.leido,
    resuelto: a.resuelto,
  }));
}

export function avisosDelRestaurante(lista: AvisoServidor[], idioma: Idioma): AvisoCampana[] {
  return lista.map((a) => ({
    clave: `${a.tipo}-${a.id}`,
    texto: textoDe(a.tipo, idioma),
    detalle: a.titulo || undefined,
    en: a.en,
    a: '/panel/orders',
    leido: a.leido,
    resuelto: a.resuelto,
  }));
}

export function avisosDeFlex(
  lista: AvisoServidor[],
  raiz: string,
  idioma: Idioma,
  motivos: Record<string, string>,
): AvisoCampana[] {
  return lista.map((a) => ({
    clave: `${a.tipo}-${a.id}`,
    texto: textoDe(a.tipo, idioma),
    detalle:
      [a.titulo, a.motivo ? (new Map(Object.entries(motivos)).get(a.motivo) ?? a.motivo) : '']
        .filter(Boolean)
        .join(' · ') || undefined,
    en: a.en,
    a: `${raiz}/incidents`,
    leido: a.leido,
    resuelto: a.resuelto,
  }));
}
