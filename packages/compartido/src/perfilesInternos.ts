/**
 * C-ROLES-INTERNOS (29 oct 2026): qué puede hacer cada perfil del equipo interno en el superadmin,
 * como los roles de soporte, finanzas y solo lectura de las plataformas grandes. Una sola regla,
 * la usa el servidor para frenar y el panel para no ofrecer lo que no se puede.
 */
export const PERFILES_INTERNOS = ['total', 'soporte', 'finanzas', 'lectura'] as const;
export type PerfilInterno = (typeof PERFILES_INTERNOS)[number];

/** Familias de rutas de soporte (pedidos, casos, clientes, comercios, repartidores). */
const SOPORTE = [
  'pedidos',
  'tickets',
  // C-CAMILA: la bandeja de la asistente de soporte (responder, devolver, aprender, líderes).
  'camila',
  // C-CASOS-SOPORTE: los casos de soporte de las gerencias (abrir, anotar, cerrar).
  'casos-soporte',
  'clientes',
  'restaurantes',
  // C-FLEX-ALTA-POR-EQUIPO: crear la cuenta de una empresa de Flex y entregarle la propiedad, como los comercios.
  'flex',
  'repartidores',
  // C-PRUEBA-TIMBRE: probar el timbre de una ciudad (una oferta de prueba a sus conductores) es de soporte.
  'prueba-timbre',
  'kyc',
  'lista-espera',
  'quejas-config',
  'bandeja-dinero',
  'aprobaciones-dinero',
  'disputas',
  'viajes',
  // C-CANCELACION-JUSTA: el tablero de cancelaciones de viajes y sus reglas.
  'cancelaciones-viaje',
  // C-LUGARES-PROPIOS: los lugares de la ciudad van con los precios del tabulador (viajes).
  'lugares-propios',
  // C-ESTOY-AQUI: las tareas de medición de esos lugares y su aprobación.
  'mediciones',
  'vehiculos',
  'habilitaciones',
  'solicitudes-franquicia',
  'errores',
  'auditoria',
  'mis-avisos',
  'seguridad',
  // C-MODERACION: la bandeja de reportes (mensajes y reseñas) es trabajo de soporte.
  'reportes',
];
/** Familias de dinero y configuración de países. */
const FINANZAS = [
  'finanzas',
  'retiros',
  // C-RETIRO-PAGO-MOVIL: anular un retiro por pago móvil por pagar es de finanzas.
  'retiros-pago-movil',
  'liquidaciones',
  'libro',
  'conciliacion',
  // C-RESERVA-VIAJE-DEVUELTA: devolver una comisión colgada de antes del arreglo es de finanzas.
  'reservas-colgadas',
  'abonos-fallidos',
  'cuentas-cobro',
  'config-dinero',
  'paises',
  'puntos-venta',
  // C-PROMO-CONDUCTOR-FUNDADOR: el programa «El Aguinaldo Divoox» (el cambio lo firma el
  // dueño; el servidor lo exige aparte).
  'fundador',
  'codigos-recarga',
  'cupones',
  // C-CUPON-DIVOOX: los regalos que paga Divoox (presupuesto y pago al conductor) son de finanzas.
  'regalos-divoox',
  // C-CUPON-COMIDA: los cupones de comida (Divoox compra la comida) también son de finanzas.
  'cupones-comida',
  // C-GASTOS-ENVIOS (2 dic 2026): las tarifas del calculador de gastos de envíos son de finanzas.
  'gastos',
  // C-SALDO-CONDUCTOR: el saldo de los conductores y el regalo de arranque.
  'conductores-ciudad',
  // C-SALDO-CLIENTE: el Saldo Divoox de los clientes.
  'saldo-clientes',
  // C-UN-VIAJE-UN-CONDUCTOR: anular una penalización injusta y devolver el dinero (con el saldo).
  'deudas-pasajero',
  // C-SALDO-BIENVENIDA / C-SALDO-MASIVO: los regalos automáticos del Saldo Divoox.
  'saldo-regalos',
  // C-CUPOS-REGALO-ZONA: los cupos de regalo de campaña por zona.
  'campana-cupos',
  // C-REFERIDOS-EQUIPOS: los programas de referidos y los equipos.
  'referidos-programas',
  'equipos',
  // C-REFERIDOS-CLIENTES-CONDUCTOR (8 dic 2026): el programa de clientes de conductores.
  'clientes-conductor',
  // C-LINEAS-TAXI: las líneas de taxi y mototaxi y sus solicitudes, como los equipos.
  'lineas',
  'lineas-solicitudes',
  'lineas-invitaciones',
  // C-GERENTE-ZONA: los Gerentes de Zona, sus porcentajes y sus liquidaciones, como los equipos.
  'gerentes-zona',
  // C-SOCIO-FLOTA: los Socios de Flota (su código y su QR), como los equipos.
  'socios-flota',
  // C-FLOTA-REGIMEN: el interruptor del cobro semanal de las flotas.
  'flota-cobro-semanal',
  // C-CONTRATO-FIRMA: los contratos de los Gerentes de Zona (su aporte y sus ganancias), como ellos.
  'contratos',
  'comercios-equipo',
  'regalo-conductor-nuevo',
  // C-CREDITO-CONDUCTOR: el crédito para comisiones por ciudad y quién debe.
  'credito-conductores',
  // C-REGALO-COMERCIO-NUEVO: el regalo del negocio nuevo, como el del conductor.
  'regalo-comercio-nuevo',
  // C-REGALO-ARRANQUE-LOTE: el regalo de arranque dado a varios conductores desde Verificaciones.
  'regalo-arranque',
  // C-REGALO-TODAS: los 5 USD para toda cuenta real.
  'regalo-todas',
  // C-ESPERA-PUNTOS-PROMO: la promoción de espera con puntos por país y ciudad.
  'espera-puntos',
  // C-AGENTE-DIVOOX: los agentes (fondo, topes y conciliación) son de finanzas.
  'agentes',
  'agentes-ciudad',
  // C-PROMO-GERENTE: el saldo promocional de los Gerentes (tope y reporte).
  'agentes-promo',
  // C-RECARGA-PAGO-MOVIL: confirmar en nombre del responsable las recargas atrasadas.
  'recargas-pago-movil',
  // C-PALANCAS-GERENTE (12 dic 2026): lo que ve cada gerente en su panel, como la palanca KYC de agentes.
  'permisos-gerentes',
  'stripe',
  'bandeja-dinero',
  'aprobaciones-dinero',
  'disputas',
  'auditoria',
  'mis-avisos',
];

/** `ruta` = la ruta completa de la petición (/datos/admin/…). */
export function permiteAccionInterna(perfil: PerfilInterno, metodo: string, ruta: string) {
  if (perfil === 'total') return true;
  const lee = metodo === 'GET' || metodo === 'HEAD';
  if (lee) return true;
  const familia = /^\/datos\/admin\/([a-z-]+)/.exec(ruta)?.[1] ?? '';
  // C-FILTROS-GUARDADOS: cada persona del equipo guarda SUS filtros (no cambia nada del negocio).
  if (familia === 'preferencias') return true;
  if (perfil === 'lectura') return false;
  // Los perfiles y el equipo solo los toca una cuenta total.
  if (familia === 'equipo') return false;
  return (perfil === 'soporte' ? SOPORTE : FINANZAS).includes(familia);
}
