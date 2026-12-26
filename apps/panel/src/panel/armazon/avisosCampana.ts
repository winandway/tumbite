import { type IdiomaFlex, enIdiomaFlex } from '@tumbite/compartido';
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
    cobro_viaje: 'Cobro de un viaje en revisión',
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
    cobro_viaje: 'Trip payment under review',
    pedido: 'New order',
    incidencia: 'Delivery issue',
    estado: 'Status page',
    candidato: 'A Zone Manager candidate replied',
    otro: 'Notification',
  },
  // C-FLEX-IDIOMA-CHINO: la campana del panel de empresas de Divoox Flex (sus avisos son de incidencias).
  zh: {
    ticket: '新工单',
    camila: 'Camila 新案例',
    verificacion: '已提交认证',
    foto: '新头像待审核',
    restaurante: '新商户待审批',
    linea: '司机车队申请',
    aprobacion: '资金变动待审批',
    emergencia: '行程紧急情况',
    moderacion: '消息或评价被举报',
    sin_zona: '司机未设置城市：请为其设置城市',
    registro: '司机注册停滞：需团队跟进',
    tabulador: '区域经理价目表变更',
    regalo: '区域赠礼：请核对预算',
    caja: '区域经理备用金不足',
    cobro_viaje: '行程收款待审核',
    pedido: '新订单',
    incidencia: '派送异常',
    estado: '状态页面',
    candidato: '区域经理候选人已回复',
    otro: '通知',
  },
};

const textoDe = (tipo: string, idioma: IdiomaFlex) =>
  new Map(Object.entries(enIdiomaFlex(TEXTOS, idioma))).get(tipo) ??
  enIdiomaFlex(TEXTOS, idioma).otro;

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
    // C-INICIO-IMPOSIBLE-DE-OLVIDAR: donde se aprueba o se rechaza.
    case 'cobro_viaje':
      return `${raiz}/gift-codes#cobros-viaje`;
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
  idioma: IdiomaFlex,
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

export function avisosDelRestaurante(lista: AvisoServidor[], idioma: IdiomaFlex): AvisoCampana[] {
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
  idioma: IdiomaFlex,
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
