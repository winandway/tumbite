import type { IdiomaFlex } from './idiomasFlex';

/**
 * C-FLEX-ACTIVIDAD (30 oct 2026): frases para la actividad reciente del panel de Flex y nombres
 * claros para los permisos de las claves de la API. El servidor guarda códigos («empresa.crear»);
 * la persona lee «Creó la empresa».
 */
const ACCIONES: [string, string, string][] = [
  ['empresa.crear', 'Creó la empresa', 'Created the company'],
  ['empresa.editar', 'Cambió los datos de la empresa', 'Updated the company details'],
  [
    'empresa.crear_por_equipo',
    'El equipo de Divoox creó la empresa',
    'The Divoox team set up the company',
  ],
  ['dueno.invitar', 'Invitó al dueño de la empresa', 'Invited the company owner'],
  ['dueno.revocar', 'Anuló la invitación del dueño', 'Revoked the owner invitation'],
  ['dueno.aceptar', 'Aceptó la propiedad de la empresa', 'Accepted ownership of the company'],
  [
    'empresa.ubicacion_automatica',
    'Cambió el pedido automático de la ubicación',
    'Changed the automatic location request',
  ],
  [
    'envio.ubicacion_lote',
    'Pidió la ubicación a todo un lote',
    'Asked a whole batch for their location',
  ],
  ['manifiesto.crear', 'Creó un manifiesto', 'Created a manifest'],
  ['manifiesto.agregar', 'Agregó paquetes a un manifiesto', 'Added parcels to a manifest'],
  ['manifiesto.enviar', 'Marcó un manifiesto como enviado', 'Marked a manifest as shipped'],
  ['manifiesto.cerrar', 'Cerró la recepción de un manifiesto', 'Closed receiving for a manifest'],
  [
    'paquete.etapa',
    'Marcó una etapa internacional de sus paquetes',
    'Marked an international stage for packages',
  ],
  [
    'paquete.foto_producto',
    'Subió la foto del producto de un paquete',
    'Uploaded a package’s product photo',
  ],
  [
    'empresa.bloques_abiertos',
    'Cambió los bloques abiertos para conductores Divoox',
    'Changed open blocks for Divoox drivers',
  ],
  [
    'ruta.publicar_bloque',
    'Publicó la ruta como bloque abierto',
    'Posted the route as an open block',
  ],
  ['ruta.retirar_bloque', 'Retiró el bloque abierto', 'Withdrew the open block'],
  ['ruta.tomar_bloque', 'Un conductor Divoox tomó el bloque', 'A Divoox driver took the block'],
  [
    'empresa.config_entrega',
    'Cambió las pruebas de entrega',
    'Changed the delivery proof settings',
  ],
  ['centro.crear', 'Agregó un centro', 'Added a hub'],
  ['centro.editar', 'Cambió un centro', 'Updated a hub'],
  ['clave.crear', 'Creó una clave de la API', 'Created an API key'],
  ['clave.revocar', 'Anuló una clave de la API', 'Revoked an API key'],
  [
    'cobros.recibir',
    'Recibió el dinero cobrado por un conductor',
    'Received cash collected by a driver',
  ],
  ['conductor.vincular', 'Sumó un conductor', 'Added a driver'],
  ['conductor.invitar', 'Invitó a un conductor', 'Invited a driver'],
  ['conductor.cambiar', 'Cambió un conductor', 'Updated a driver'],
  ['devolucion.recibir', 'Recibió una devolución', 'Received a return'],
  ['envio.crear', 'Creó un envío', 'Created a shipment'],
  ['envio.corregir', 'Corrigió un envío', 'Corrected a shipment'],
  [
    'envio.enlace_ubicacion',
    'Pidió la ubicación al destinatario',
    'Asked the recipient for their location',
  ],
  ['envio.pin', 'Cambió el PIN de un envío', 'Changed a shipment PIN'],
  ['importacion.previsualizar', 'Revisó una importación', 'Previewed an import'],
  ['importacion.confirmar', 'Confirmó una importación', 'Confirmed an import'],
  ['importacion.terminar', 'Terminó una importación', 'Finished an import'],
  ['importacion.cancelar', 'Canceló una importación', 'Canceled an import'],
  [
    'incidencia.autorizar_reintento',
    'Autorizó un nuevo intento de entrega',
    'Approved a delivery retry',
  ],
  ['integracion.crear', 'Conectó una integración', 'Connected an integration'],
  ['integracion.cambiar', 'Cambió una integración', 'Updated an integration'],
  [
    'integracion.rotar_secreto',
    'Cambió el secreto de una integración',
    'Rotated an integration secret',
  ],
  ['invitacion.crear', 'Invitó a una persona', 'Invited someone'],
  ['invitacion.aceptar', 'Aceptó la invitación', 'Accepted the invitation'],
  ['invitacion.revocar', 'Anuló una invitación', 'Revoked an invitation'],
  ['miembro.cambiar', 'Cambió el rol de una persona del equipo', 'Changed a team member’s role'],
  ['lote.crear', 'Creó un lote', 'Created a batch'],
  ['lote.agregar', 'Agregó paquetes a un lote', 'Added packages to a batch'],
  ['lote.cambiar', 'Cambió un lote', 'Updated a batch'],
  ['retiro.disponible', 'Dejó un paquete listo para retirar', 'Made a package ready for pickup'],
  [
    'retiro.entregar',
    'Entregó un paquete en el punto de retiro',
    'Handed over a package at the pickup point',
  ],
  ['retiro.devolver', 'Devolvió un paquete no retirado', 'Returned an uncollected package'],
  ['ruta.crear', 'Creó una ruta', 'Created a route'],
  // C-FLEX-CLASIFICAR
  ['lote.clasificar', 'Clasificó un lote en grupos y bolsas', 'Sorted a lot into groups and bags'],
  ['bolsa.cerrar', 'Cerró una bolsa y creó su ruta', 'Closed a bag and created its route'],
  ['paquete.mover_bolsa', 'Movió un paquete a otra bolsa', 'Moved a package to another bag'],
  ['ruta.cambiar', 'Cambió una ruta', 'Updated a route'],
  ['ruta.orden', 'Cambió el orden de las paradas', 'Reordered the stops'],
  ['ruta.asignar', 'Asignó una ruta a un conductor', 'Assigned a route to a driver'],
  ['ruta.ofrecer', 'Ofreció una ruta a los conductores', 'Offered a route to drivers'],
  ['ruta.retirar', 'Retiró la oferta de una ruta', 'Withdrew a route offer'],
  ['ruta.cancelar', 'Canceló una ruta', 'Canceled a route'],
  ['servicio.editar', 'Cambió un servicio', 'Updated a service'],
  ['servicio.zona', 'Cambió un servicio en una ciudad', 'Updated a service in a city'],
  ['tasa.guardar', 'Guardó una tasa de cambio', 'Saved an exchange rate'],
  ['vehiculo.capacidad', 'Cambió la capacidad de un vehículo', 'Updated a vehicle’s capacity'],
  ['vehiculo.documento', 'Subió un documento de un vehículo', 'Uploaded a vehicle document'],
  ['vehiculo.revision', 'Revisó un vehículo', 'Reviewed a vehicle'],
];
/** C-FLEX-IDIOMA-CHINO: las mismas frases en chino simplificado, para el panel de empresas. */
const ACCIONES_ZH = new Map<string, string>([
  ['empresa.crear', '创建了公司'],
  ['empresa.editar', '更新了公司信息'],
  ['empresa.crear_por_equipo', 'Divoox 团队为您开通了公司账户'],
  ['dueno.invitar', '邀请了公司所有者'],
  ['dueno.revocar', '撤销了所有者邀请'],
  ['dueno.aceptar', '接受了公司所有权'],
  ['empresa.ubicacion_automatica', '更改了自动获取位置设置'],
  ['envio.ubicacion_lote', '向整个批次请求了收件位置'],
  ['manifiesto.crear', '创建了一份舱单'],
  ['manifiesto.agregar', '向舱单添加了包裹'],
  ['manifiesto.enviar', '将舱单标记为已发运'],
  ['manifiesto.cerrar', '结束了舱单的到货接收'],
  ['paquete.etapa', '为包裹标记了国际物流节点'],
  ['paquete.foto_producto', '上传了包裹的商品照片'],
  ['empresa.bloques_abiertos', '更改了面向 Divoox 司机的开放运力班次'],
  ['ruta.publicar_bloque', '将线路发布为开放班次'],
  ['ruta.retirar_bloque', '撤回了开放班次'],
  ['ruta.tomar_bloque', '一位 Divoox 司机接下了该班次'],
  ['empresa.config_entrega', '更改了签收凭证设置'],
  ['centro.crear', '新增了一个集散中心'],
  ['centro.editar', '更新了一个集散中心'],
  ['clave.crear', '创建了一个 API 密钥'],
  ['clave.revocar', '撤销了一个 API 密钥'],
  ['cobros.recibir', '收到了司机代收的货款'],
  ['conductor.vincular', '添加了一位司机'],
  ['conductor.invitar', '邀请了一位司机'],
  ['conductor.cambiar', '更新了一位司机'],
  ['devolucion.recibir', '收到了一件退件'],
  ['envio.crear', '创建了一笔运单'],
  ['envio.corregir', '更正了一笔运单'],
  ['envio.enlace_ubicacion', '向收件人请求了位置'],
  ['envio.pin', '更改了运单的签收码'],
  ['importacion.previsualizar', '预览了一次导入'],
  ['importacion.confirmar', '确认了一次导入'],
  ['importacion.terminar', '完成了一次导入'],
  ['importacion.cancelar', '取消了一次导入'],
  ['incidencia.autorizar_reintento', '批准了再次派送'],
  ['integracion.crear', '接入了一项集成'],
  ['integracion.cambiar', '更新了一项集成'],
  ['integracion.rotar_secreto', '轮换了集成密钥'],
  ['invitacion.crear', '邀请了一位成员'],
  ['invitacion.aceptar', '接受了邀请'],
  ['invitacion.revocar', '撤销了一项邀请'],
  ['miembro.cambiar', '更改了团队成员的角色'],
  ['lote.crear', '创建了一个批次'],
  ['lote.agregar', '向批次添加了包裹'],
  ['lote.cambiar', '更新了一个批次'],
  ['retiro.disponible', '将包裹设为可自提'],
  ['retiro.entregar', '在自提点交付了包裹'],
  ['retiro.devolver', '退回了未自提的包裹'],
  ['ruta.crear', '创建了一条线路'],
  ['lote.clasificar', '将批次分拣为分组和袋'],
  ['bolsa.cerrar', '封袋并创建了对应线路'],
  ['paquete.mover_bolsa', '将包裹移至另一个袋'],
  ['ruta.cambiar', '更新了一条线路'],
  ['ruta.orden', '调整了站点顺序'],
  ['ruta.asignar', '将线路指派给司机'],
  ['ruta.ofrecer', '向司机发布了线路'],
  ['ruta.retirar', '撤回了线路发布'],
  ['ruta.cancelar', '取消了一条线路'],
  ['servicio.editar', '更新了一项服务'],
  ['servicio.zona', '更新了某城市的服务'],
  ['tasa.guardar', '保存了汇率'],
  ['vehiculo.capacidad', '更新了车辆载量'],
  ['vehiculo.documento', '上传了车辆证件'],
  ['vehiculo.revision', '审核了一辆车'],
]);
const POR_ACCION = new Map(
  ACCIONES.map(([a, es, en]) => [a, { es, en, zh: ACCIONES_ZH.get(a) ?? en }]),
);

export function textoAccionFlex(accion: string, idioma: IdiomaFlex): string {
  const t = POR_ACCION.get(accion);
  if (t) return idioma === 'zh' ? t.zh : idioma === 'en' ? t.en : t.es;
  return idioma === 'zh'
    ? '公司信息变更'
    : idioma === 'en'
      ? 'Company change'
      : 'Cambio en la empresa';
}

const PERMISOS = new Map<string, { es: string; en: string; zh: string }>([
  [
    'empresa.ver',
    { es: 'Ver los datos de la empresa', en: 'View company details', zh: '查看公司信息' },
  ],
  ['centros.gestionar', { es: 'Manejar centros', en: 'Manage hubs', zh: '管理集散中心' }],
  ['envios.crear', { es: 'Crear envíos', en: 'Create shipments', zh: '创建运单' }],
  ['envios.ver', { es: 'Ver envíos', en: 'View shipments', zh: '查看运单' }],
  [
    'paquetes.eventos',
    {
      es: 'Ver el recorrido de los paquetes',
      en: 'View package tracking events',
      zh: '查看包裹轨迹',
    },
  ],
  ['importar', { es: 'Importar envíos', en: 'Import shipments', zh: '导入运单' }],
  ['lotes.gestionar', { es: 'Manejar lotes', en: 'Manage batches', zh: '管理批次' }],
]);

export function textoPermisoClave(permiso: string, idioma: IdiomaFlex): string {
  const t = PERMISOS.get(permiso);
  return t ? (idioma === 'zh' ? t.zh : idioma === 'en' ? t.en : t.es) : permiso;
}

/** Fecha y hora de la base (UTC, «2026-10-30 12:23:05») en la hora de quien mira, en su idioma. */
export function fechaHoraLocal(sql: string, idioma: IdiomaFlex, zona?: string): string {
  const d = new Date(`${sql.replace(' ', 'T')}${/[zZ]|[+-]\d\d:?\d\d$/.test(sql) ? '' : 'Z'}`);
  if (Number.isNaN(d.getTime())) return sql;
  return d.toLocaleString(idioma === 'zh' ? 'zh-CN' : idioma === 'en' ? 'en-US' : 'es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    ...(zona ? { timeZone: zona } : {}),
  });
}
