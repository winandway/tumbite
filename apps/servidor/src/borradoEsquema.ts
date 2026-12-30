/**
 * C-BORRADO-ESQUEMA (21 nov 2026, pedido del auditor de tiendas) — todos los países.
 * Toda tabla del esquema que `borrarCuenta` NO limpia tiene que estar aquí, con el motivo por el que
 * se conserva cuando una persona borra su cuenta. La prueba `borradoEsquema.test.ts` recorre el
 * esquema entero y falla si aparece una tabla nueva sin clasificar: quien la crea decide en ese
 * momento si se borra con la cuenta (y la agrega a `borrarCuenta`) o si se conserva (y dice por qué).
 * Ante la duda, se borra.
 */
export const MOTIVOS_CONSERVAR = {
  sin_persona:
    'Configuración, catálogo, contadores o registros técnicos: no apunta a ninguna persona.',
  historial:
    'Historial de la operación por número interno (estados, ofertas, asignaciones, habilitaciones), sin nombre, contacto, dirección ni texto de la persona; la cuenta a la que apunta queda como «Cuenta borrada».',
  dinero:
    'Contabilidad e impuestos: importes y referencias por número interno, sin nombre. La política de privacidad lo declara.',
  equipo:
    'Registro del trabajo del equipo interno (quién aprobó, cambió o vio qué). Es de la empresa, no de la cuenta personal.',
  antifraude:
    'Huellas e identificadores sin nombre que evitan que un abuso se repita con otra cuenta. La política de privacidad lo declara.',
  empresa:
    'Datos de un negocio (restaurante, empresa de Flex o franquicia) y de sus envíos: los conserva el negocio con su propia retención; no son de la cuenta personal.',
  seguridad:
    'Emergencias y alertas de seguridad de un viaje: se conservan como registro del hecho.',
  agente:
    'Cuentas de agentes: viven fuera de `usuarios` y no pasan por el borrado de cuenta de las apps.',
  legal: 'Prueba de que la persona aceptó los términos, por número interno.',
} as const satisfies Record<string, string>;

export type MotivoConservar = keyof typeof MOTIVOS_CONSERVAR;

export const TABLAS_QUE_SE_CONSERVAN: Record<string, MotivoConservar> = {
  // C-SESION-OTRO-TELEFONO: huella de una sesión cerrada y su motivo, sin persona (30 días).
  sesiones_cerradas: 'sin_persona',
  // C-AGENTE-OFERTA: cuándo se avisó al Gerente de una ciudad (zona, servicio y cuántos viajes) y el
  // resumen diario de horas con poca oferta; números por ciudad, sin persona. (Los avisos a cada
  // conductor, `agente_oferta_avisos`, sí se borran con su cuenta.)
  agente_oferta_gerentes: 'sin_persona',
  agente_oferta_resumen: 'sin_persona',
  // C-SESION-VIAJA-CON-LA-CUENTA: huella de un token y el estado al que va; sin cuenta ni datos de la
  // persona (la sesión misma se borra con la cuenta, y la huella sola ya no abre nada).
  sesiones_en_celda: 'sin_persona',
  // C-MODO-VISITANTE: cuándo y entre qué bases se mudó una cuenta, por número interno.
  mudanzas_cuenta: 'historial',
  // C-SECTOR-EN-OFERTA: el barrio de Google por celda de 110 m (sin persona ni viaje).
  sectores_google: 'sin_persona',
  // C-PAGINA-ESTADO: la página pública de estado (texto público y quién del equipo lo publicó).
  estado_incidentes: 'equipo',
  estado_actualizaciones: 'equipo',
  // C-ESTADO-MEDIDO: los minutos medidos de cada servicio por día; números, sin personas.
  estado_dias: 'sin_persona',
  // C-FLOTA-REGIMEN: cada alta y baja de una flota (quién del equipo la hizo y qué pasó con el
  // regalo), por número interno; y la deuda de cada semana al corte (importe, sin nombre).
  flota_altas: 'historial',
  flota_cortes: 'dinero',
  // C-AVISOS-GENERALES: el aviso que escribió y mandó el equipo (sin la persona que lo recibió; esa
  // fila, `avisos_generales_destinos`, se borra con la cuenta).
  avisos_generales: 'equipo',
  // C-AVISOS-ZONA-LOCALES: desde cuándo está abierto cada aviso de una zona (zona y tipo, sin persona).
  avisos_zona: 'sin_persona',
  // C-SIN-RESPONDER-ESCALA: marcas de aviso al equipo por número de caso, sin persona ni texto.
  avisos_sin_responder: 'equipo',
  // C-CORREO-REENVIAR-PERDIDOS: registro de un reenvío del equipo, por número interno.
  correos_reenviados: 'historial',
  // 0.5b-3: las metas las arma el equipo; los premios son dinero (el presupuesto se cuenta con ellos).
  metas_bono: 'equipo',
  metas_bono_premios: 'dinero',
  // C-REFERIDOS-CLIENTES-CONDUCTOR: el programa lo arma el equipo; el vínculo cliente-conductor es
  // historial por número interno; lo ganado por viaje es dinero (el presupuesto se cuenta con ello).
  programa_clientes_conductor: 'equipo',
  clientes_de_conductor: 'historial',
  ganancias_clientes_conductor: 'dinero',
  // C-MOVER-RECOGIDA: cada llamada del viaje (quién llamó, cuándo y en qué estado), por número
  // interno y sin teléfonos ni audio.
  llamadas_viaje: 'historial',
  flex_llamadas: 'historial',
  camiones_llamadas: 'historial',
  // C-PIN-CON-SALIDA: los códigos que no coincidieron y la confirmación del pasajero (sin datos de contacto).
  intentos_codigo_viaje: 'historial',
  abordajes_confirmados: 'historial',
  // C-VIAJE-SIN-PIN: «No estoy en el vehículo» es un registro de seguridad del viaje (sin texto).
  reportes_no_abordo: 'seguridad',
  // C-SMS-RESPALDO-VIAJE: qué SMS de respaldo se mandó por viaje y motivo, sin teléfonos ni texto.
  sms_respaldo_viaje: 'historial',
  // C-AVISO-ACTUALIZAR: las versiones de las apps las fija el equipo en Configuración.
  versiones_app: 'equipo',
  // C-ANUNCIOS-CON-TOPE: el interruptor y el contador de cada anuncio, y el alcance por un número al
  // azar del navegador o del celular (nunca una cuenta ni un nombre).
  anuncios_estado: 'equipo',
  anuncios_alcance: 'sin_persona',
  // Configuración, catálogo, contadores o registros técnicos
  agentes_ciudad: 'sin_persona',
  ajustes_viaje_zona: 'sin_persona',
  // C-REGRESO-PASAJERO: los números del regreso por país.
  ajustes_regreso_pais: 'sin_persona',
  alertas_canario: 'sin_persona',
  // C-PUNTOS-POR-COMISION: el valor del punto por ciudad y los premios de los hitos.
  puntos_valor: 'equipo',
  puntos_premios: 'equipo',
  // C-RASTRO: contadores por día, app, país y paso; sin persona.
  embudo_anonimo: 'sin_persona',
  anuncios_dia: 'sin_persona',
  avisos_stripe: 'sin_persona',
  banners: 'sin_persona',
  // C-TUTORIALES-VIDEO: los videos los sube el equipo; las vistas son contadores por día, sin persona.
  tutoriales_videos: 'equipo',
  tutoriales_vistas: 'sin_persona',
  camila_conocimiento: 'sin_persona',
  // C-CAMILA-PROBLEMAS: problemas repetidos y sus soluciones escritas en general; la marca de cada
  // caso mirado lleva una casilla numérica, no la cuenta.
  camila_problemas: 'sin_persona',
  camila_problema_casos: 'sin_persona',
  // C-CASOS-SOPORTE: los prefijos por ciudad no apuntan a nadie; las notas de los casos y lo
  // aprendido al cerrarlos son trabajo del equipo (el caso y la persona se limpian en borrarCuenta).
  soporte_ciudades: 'sin_persona',
  casos_soporte_publico: 'equipo',
  casos_soporte_interno: 'equipo',
  casos_soporte_soluciones: 'equipo',
  casos_soporte_borradores: 'equipo',
  casos_soporte_gasto: 'sin_persona',
  camila_correo_dia: 'sin_persona',
  camila_fallos: 'sin_persona',
  camila_gasto: 'sin_persona',
  // C-DIVOOX-ONE-TOPE: el gasto de IA de Divoox One por día (sin persona).
  one_gasto: 'sin_persona',
  camila_preguntas: 'sin_persona',
  // C-BUSCADOR-SIN-RESULTADO: la palabra que nadie encontró en Docs y cuántas veces; sin cuenta,
  // sin dirección de red y sin nada de quien la escribió.
  docs_busquedas_sin_resultado: 'sin_persona',
  campanas_anuncio: 'sin_persona',
  catalogo_ofertas: 'sin_persona',
  catalogo_ia_gasto: 'sin_persona',
  catalogo_origen: 'sin_persona',
  conexiones_comercio: 'sin_persona',
  catalogo_productos: 'sin_persona',
  cierres_restaurante: 'sin_persona',
  ciudades_web: 'sin_persona',
  cocina_ocupada: 'sin_persona',
  conciliaciones: 'sin_persona',
  config: 'sin_persona',
  // C-BASE-POR-PAIS fase 3: qué filas de una base son reflejo de otra (nombre de tabla y número interno).
  filas_reflejo: 'sin_persona',
  contadores: 'sin_persona',
  correo_fallos: 'sin_persona',
  // C-CORREO-CUPO: contadores por tipo y día, sin direcciones.
  correo_cuentas: 'sin_persona',
  cupones: 'sin_persona',
  cupones_divoox: 'sin_persona',
  despacho_catalogo_zonas: 'sin_persona',
  dinamica_zona: 'sin_persona',
  errores_servidor: 'sin_persona',
  flex_limpiezas: 'sin_persona',
  flex_retencion: 'sin_persona',
  grupos_opciones: 'sin_persona',
  horarios_categoria: 'sin_persona',
  horarios_restaurante: 'sin_persona',
  intentos_limite: 'sin_persona',
  llegadas_estimadas: 'sin_persona',
  lotes_ubicacion: 'sin_persona',
  // C-MEDIDOR-BASES: lo más alto de cada hora en cada base (conductores, viajes, tamaño); sin personas.
  // En su lugar alfabético, y no junto a las tablas nuevas de arriba, para que la rama se una sola.
  medidor_bases: 'sin_persona',
  opciones: 'sin_persona',
  peticiones_internas: 'sin_persona',
  plantillas_internas: 'sin_persona',
  platos: 'sin_persona',
  politica_requisitos: 'sin_persona',
  politicas_cancelacion: 'sin_persona',
  quien_paga_viajes: 'sin_persona',
  politicas_financieras: 'sin_persona',
  programas_referido: 'sin_persona',
  promociones_restaurante: 'sin_persona',
  regalo_conductor_nuevo: 'sin_persona',
  credito_conductor_ciudad: 'sin_persona',
  regalo_comercio_nuevo: 'sin_persona',
  // C-CUPOS-REGALO-ZONA: los cupos de campaña por zona (configuración, sin persona).
  campana_cupos: 'sin_persona',
  // C-COMERCIOS-REVISOR: lo que dijo el revisor automático de un comercio (es del negocio).
  revision_comercios: 'empresa',
  canario_regalos: 'sin_persona',
  // C-CUENTA-UNICA: qué aceptó en cada papel (como terminos_aceptados) y quién unió dos cuentas.
  terminos_papel: 'legal',
  // C-CONTRATO-FIRMA: el contrato de zona firmado es un documento legal entre Windoce LLC y el Gerente.
  contratos: 'legal',
  uniones_cuenta: 'equipo',
  suspensiones_negocio: 'equipo',
  regalos_config: 'sin_persona',
  reloj_tareas: 'sin_persona',
  auditor_avance: 'sin_persona',
  requisitos_def: 'sin_persona',
  respuestas_guardadas: 'sin_persona',
  rewards_presupuesto: 'sin_persona',
  segundo_factor_codigos: 'sin_persona',
  servicio_requisitos: 'sin_persona',
  servicio_vehiculo_requisitos: 'sin_persona',
  servicio_vehiculos: 'sin_persona',
  servicios: 'sin_persona',
  servicios_implementados: 'sin_persona',
  servicios_piloto: 'sin_persona',
  servicios_prueba: 'sin_persona',
  metodos_pago_zona: 'sin_persona',
  servicios_zona: 'sin_persona',
  // C-CIUDAD-PILOTO: el modo piloto de una ciudad (quién lo encendió es trabajo del equipo).
  ciudades_piloto: 'equipo',
  // C-CIUDADES-MUNICIPIOS: el catálogo de ciudades lo carga el equipo (sin datos de personas).
  ciudades_catalogo: 'equipo',
  simulador_sesiones: 'sin_persona',
  tareas_programadas: 'sin_persona',
  // C-PRECIO-ZONA: precios fijos de la zona (configuración de la ciudad, la escribe el equipo).
  rutas_precio_zona: 'sin_persona',
  // C-TABULADOR-SERVIDOR: lo que propone un Gerente de Zona es trabajo del equipo de la ciudad (quién
  // propuso, por número interno); la salida de cada ciudad es configuración.
  tabulador_propuestas: 'equipo',
  tabulador_salidas: 'sin_persona',
  rutas_precio_noche: 'sin_persona',
  rutas_precio_madrugada: 'sin_persona',
  // Autor y cancelador se consultan por ID y la cuenta se anonimiza. Mantener vigencia y auditoría.
  tarifas_especiales: 'historial',
  tarifas_madrugada: 'sin_persona',
  tabulador_nucleo: 'sin_persona',
  tabulador_cargas: 'equipo',
  // C-TABULADOR-SECTORES: si la ciudad cobra el tabulador exacto (configuración de la ciudad).
  tabulador_ciudades: 'sin_persona',
  // C-TABULADOR-EXACTO-SERVICIO: el exacto de un servicio en una ciudad (configuración de la ciudad).
  tabulador_exacto_servicio: 'sin_persona',
  // C-LUGARES-PROPIOS: los lugares de una ciudad son de la ciudad, no de quien los escribió.
  lugares_propios: 'sin_persona',
  // C-ESTOY-AQUI: las tareas de medición son trabajo del equipo sobre los lugares de la ciudad.
  mediciones_tareas: 'equipo',
  mediciones_tarea_lugares: 'sin_persona',
  tarifas_viaje: 'sin_persona',
  tasas_cambio: 'sin_persona',
  tasas_modo: 'sin_persona',
  trabajos_en_proceso: 'sin_persona',
  transiciones_paquete: 'sin_persona',
  transiciones_pedido: 'sin_persona',
  transiciones_ruta_flex: 'sin_persona',
  transiciones_viaje: 'sin_persona',
  verificacion_ia_gasto: 'sin_persona',
  // C-FOTO-ES-VEHICULO: un contador por número interno del vehículo, sin foto ni dato de la persona.
  vehiculo_fotos_frenadas: 'antifraude',
  vueltas_pruebas: 'sin_persona',
  vueltas_pruebas_rutas: 'sin_persona',
  zonas: 'sin_persona',
  // C-WHATSAPP-ENTRANTE: el id de Meta de cada mensaje entrante y la huella (sha256) del número, sin el
  // número ni el texto: evita procesar dos veces un reintento y frena a un número que escribe sin fin.
  whatsapp_entrantes: 'antifraude',
  // C-RECUPERAR-WHATSAPP: los topes de recuperar la cuenta, solo con huellas (sin celular ni correo).
  envios_recuperacion: 'antifraude',
  // C-CODIGO-LLEGA: los «Mi código Divoox» que no sirvieron, solo la huella del número (sin cuenta ni
  // texto), para el tope del día. Se borra sola a los dos días.
  verificar_whatsapp_fallos: 'antifraude',
  // C-CODIGO-LLEGA: las tandas del enlace «confirma tu celular»: contadores y quién del equipo la
  // empezó, sin datos de la persona que la recibe.
  tandas_verificar_celular: 'equipo',
  // Historial de la operación por número interno (estados, ofertas, asignaciones, habilitaciones), sin nombre, contacto, dirección ni texto de la persona; la cuenta a la que apunta queda como «Cuenta borrada»
  abandonos_repartidor: 'historial',
  ajustes_pedido: 'historial',
  asignaciones_operacion: 'historial',
  autorizaciones_pedido: 'historial',
  avisos_pedido: 'historial',
  bitacora_pedidos: 'historial',
  calificaciones_etiquetas: 'historial',
  calificaciones_platos: 'historial',
  conductor_bloqueos: 'historial',
  pedidos_reemplazo: 'historial',
  conductor_ocupacion: 'historial',
  contenido_oculto: 'historial',
  cumplimientos: 'historial',
  entregas_practica: 'historial',
  equipos: 'historial',
  // C-GERENTE-ZONA: el cargo por número interno (zona, equipo, fechas), sin datos de la persona.
  gerentes_zona: 'historial',
  eventos_operacion: 'historial',
  excepciones_ubicacion: 'historial',
  flex_avisos: 'historial',
  grupos_pedido: 'historial',
  habilitaciones: 'historial',
  habilitaciones_historial: 'historial',
  historial_estados: 'historial',
  hitos_pedido: 'historial',
  // C-AGUA-RECARGA: el modo (recarga o venta) de un comercio de agua.
  agua_comercios: 'empresa',
  llamadas: 'historial',
  ofertas: 'historial',
  ofertas_operacion: 'historial',
  operaciones: 'historial',
  pagos_por_tiempo: 'historial',
  pedidos_grupo: 'historial',
  pedidos_promocion: 'historial',
  pedidos_prueba: 'historial',
  piloto_eventos: 'historial',
  pines_entrega: 'historial',
  preferencias_entrega: 'historial',
  preferencias_servicio: 'historial',
  recogidas: 'historial',
  reputacion_diaria: 'historial',
  rewards_eventos: 'historial',
  ruta_asignaciones: 'historial',
  rutina_salidas: 'historial',
  solicitudes_cancelacion: 'historial',
  turnos_repartidor: 'historial',
  vehiculo_revisiones: 'historial',
  // Contabilidad e impuestos
  abonos_fallidos: 'dinero',
  aprobaciones_dinero: 'dinero',
  bonos_pedido: 'dinero',
  cargas_saldo_conductor: 'dinero',
  // C-FIADO-RECIBO: lo fiado, lo pagado y sus recibos son contabilidad (por número interno).
  fiados_conductor: 'dinero',
  pagos_fiado: 'dinero',
  recibos_saldo: 'dinero',
  casos_dinero: 'dinero',
  casos_dinero_historial: 'dinero',
  cobros: 'dinero',
  cobros_efectivo: 'dinero',
  cobros_viaje: 'dinero',
  cobros_viaje_revision: 'dinero',
  codigos_recarga: 'dinero',
  comprobantes: 'dinero',
  conciliacion_excepciones: 'dinero',
  creditos_regalo: 'dinero',
  cuentas_stripe: 'dinero',
  deudas_pasajero: 'dinero',
  devoluciones: 'dinero',
  devoluciones_ajuste: 'dinero',
  dinero_manual: 'dinero',
  disputas: 'dinero',
  empresa_finanzas: 'dinero',
  finanzas_auditoria: 'dinero',
  flex_cobros_ruta: 'dinero',
  incidencias_dinero: 'dinero',
  libro: 'dinero',
  liquidaciones: 'dinero',
  movimientos: 'dinero',
  pagos_local: 'dinero',
  // C-SALDO-RESTAURANTE: las recargas y cargas del saldo del restaurante son dinero de un negocio.
  // (`pagos_comida` y `cuentas_cobro_restaurante` se limpian en borrarCuenta.)
  recargas_restaurante: 'dinero',
  cargas_saldo_restaurante: 'dinero',
  regalos_comercio_dados: 'dinero',
  // C-REGALO-COMERCIO-UN-CELULAR: qué negocio no recibió el regalo y con cuál chocó (sin el número).
  regalos_comercio_negados: 'antifraude',
  // C-CUPOS-REGALO-ZONA: cada regalo de campaña dado (importe y número interno: el cupo se cuenta con él).
  campana_regalos_dados: 'dinero',
  pagos_regalo_conductor: 'dinero',
  pedidos_anuncio: 'dinero',
  pedidos_pago_movil: 'dinero',
  pedidos_plus: 'dinero',
  pedidos_saldo_regalo: 'dinero',
  premios_referido: 'dinero',
  propinas_extra: 'dinero',
  puntos_venta: 'dinero',
  recargas: 'dinero',
  recargas_empresa: 'dinero',
  recargas_locales_empresa: 'dinero',
  referidos: 'dinero',
  retiros: 'dinero',
  rewards_hitos: 'dinero',
  // C-PUNTOS-POR-COMISION: los puntos salen de comisiones cobradas (importes por número interno).
  puntos_movimientos: 'dinero',
  puntos_auditoria: 'dinero',
  rewards_reservas: 'dinero',
  suscripciones_plus: 'dinero',
  tarjetas_regalo: 'dinero',
  usos_cupon: 'dinero',
  ventas_saldo_agente: 'dinero',
  // C-VENTA-COMERCIO: la venta de saldo del Gerente a un comercio (importes y números internos).
  ventas_saldo_comercio: 'dinero',
  // C-GERENTE-ZONA: lo que ganó cada semana el Gerente de Zona y su pago.
  gerente_liquidaciones: 'dinero',
  // C-BIENVENIDA-GRUPO-ZONA: el enlace del grupo de cada zona; lo cargó el Gerente o el equipo.
  zona_grupo_whatsapp: 'equipo',
  // C-GRUPOS-POR-PUBLICO: los grupos de clientes y de comercios de cada zona (los carga el equipo).
  zona_grupos_publico: 'equipo',
  // C-GERENTE-POR-VIAJE: el rastro por viaje de la liquidación (sin datos de personas).
  gerente_partes_viaje: 'dinero',
  viajes_pago_movil: 'dinero',
  // C-PAGO-DIVIDIDO: lo que el conductor confirmó de la parte en efectivo de un viaje.
  viajes_efectivo: 'dinero',
  // C-SALDO-CLIENTE: el libro del Saldo Divoox es inmutable (contabilidad: lo cargado, lo usado y lo
  // pagado al conductor, por número interno, sin nombre). La política de privacidad lo declara.
  saldo_cliente_movimientos: 'dinero',
  // C-ESPERA-PUNTOS: el libro de los puntos de espera (por número interno, sin nombre).
  espera_puntos: 'dinero',
  espera_puntos_promo: 'sin_persona',
  espera_puntos_promo_historial: 'equipo',
  espera_puntos_regla_viaje: 'historial',
  usos_saldo_divoox: 'dinero',
  // C-SALDO-LOTES: de qué está hecho el saldo (lotes y sus consumos), por número interno, sin nombre;
  // al borrar la cuenta quedan en cero con su movimiento «cierre_cuenta» (contabilidad).
  saldo_cliente_lotes: 'dinero',
  saldo_cliente_consumos: 'dinero',
  // C-PROMO-VENCE-ZONA: qué lotes recortó una regla de vencimiento (para revertir) y qué avisos se
  // mandaron, por número interno; es contabilidad del saldo de promoción.
  promo_vence_lotes: 'dinero',
  promo_vence_avisos: 'historial',
  // C-PROMO-CONDUCTOR-FUNDADOR: el programa por número interno (puestos, carreras invitadas, puntos y
  // días sin cobro); el puesto guarda solo la huella del celular, no el número.
  fundador_zonas: 'sin_persona',
  fundador_clientes: 'antifraude',
  fundador_viajes: 'dinero',
  fundador_conductores: 'historial',
  fundador_puntos: 'historial',
  // Quién del equipo sacó a un conductor del programa (a pedido de su Gerente de Zona) y por qué.
  fundador_salidas: 'equipo',
  // La invitación a los conductores (quién la abrió) y qué respondió cada uno (avisado, visto, acepta o
  // ahora no), por número interno.
  fundador_convocatorias: 'equipo',
  fundador_respuestas: 'historial',
  // C-SALDO-MASIVO / C-SALDO-FIDELIDAD: cargas del equipo y viajes contados, por número interno.
  saldo_cargas_masivas: 'equipo',
  saldo_fidelidad_viajes: 'dinero',
  // C-SALDO-BIENVENIDA: la regla es configuración; la bienvenida guarda solo huellas (número y aparato)
  // para que la misma persona no la reciba otra vez con otra cuenta (como el cupón de bienvenida).
  saldo_reglas_regalo: 'sin_persona',
  saldo_bienvenidas: 'antifraude',
  // Registro del trabajo del equipo interno (quién aprobó, cambió o vio qué)
  accesos_sensibles: 'equipo',
  acciones_equipo: 'equipo',
  areas: 'equipo',
  asignaciones_internas: 'equipo',
  auditoria_admin: 'equipo',
  avisos_equipo: 'equipo',
  equipo_cuentas: 'equipo',
  franquicia_areas: 'equipo',
  invitaciones_equipo: 'equipo',
  perfiles_internos: 'equipo',
  permisos_persona: 'equipo',
  preferencias_internas: 'equipo',
  revisores: 'equipo',
  // Huellas e identificadores sin nombre que evitan que un abuso se repita con otra cuenta
  alertas_regalo: 'antifraude',
  aparatos_usuario: 'antifraude',
  bloqueos_identidad: 'antifraude',
  referidos_conductor: 'antifraude',
  regalos_en_revision: 'antifraude',
  cupones_comida: 'dinero',
  lotes_cupon_comida: 'dinero',
  usos_cupon_divoox: 'antifraude',
  // Datos de un negocio (restaurante, empresa de Flex o franquicia) y de sus envíos
  clasif_grupos: 'empresa',
  clasif_lotes: 'empresa',
  clasif_paquetes: 'empresa',
  clasif_subgrupos: 'empresa',
  claves_restaurante: 'empresa',
  empresa_auditoria: 'empresa',
  empresa_centros: 'empresa',
  empresa_claves: 'empresa',
  empresa_conductores: 'empresa',
  empresa_miembros: 'empresa',
  empresas: 'empresa',
  envios: 'empresa',
  // C-FLEX-MANIFIESTO: los manifiestos de carga y su recepción son de la empresa.
  flex_manifiestos: 'empresa',
  flex_bloques_abiertos: 'empresa',
  flex_manifiesto_paquetes: 'empresa',
  flex_manifiesto_sobrantes: 'empresa',
  flex_capacidad_vehiculo: 'empresa',
  flex_eventos: 'empresa',
  flex_incidencias: 'empresa',
  flex_pines: 'empresa',
  flex_pruebas: 'empresa',
  flex_webhook_entregas: 'empresa',
  flex_webhook_intentos: 'empresa',
  flex_webhooks: 'empresa',
  flota_restaurante: 'empresa',
  franquicia_miembros: 'empresa',
  franquicias: 'empresa',
  idempotencia_flex: 'empresa',
  importacion_filas: 'empresa',
  importaciones: 'empresa',
  lote_paquetes: 'empresa',
  lotes: 'empresa',
  miembros_restaurante: 'empresa',
  paquete_eventos: 'empresa',
  paquetes: 'empresa',
  restaurantes: 'empresa',
  ruta_paquetes: 'empresa',
  ruta_paradas: 'empresa',
  rutas_flex_calles: 'empresa',
  // Emergencias y alertas de seguridad de un viaje
  alertas_viaje: 'seguridad',
  emergencias_linea: 'seguridad',
  emergencias_viaje: 'seguridad',
  // C-PANICO-ALERTAS-ZONA: a quién del equipo se avisó de cada pánico (registro del hecho).
  panico_avisos: 'seguridad',
  // Cuentas de agentes
  agente_acciones: 'agente',
  agente_libro: 'agente',
  // C-GERENTE-DOS-CAJAS: el fondo en bolívares para pagar conductores es dinero de Divoox.
  gerente_fondo_bs: 'dinero',
  gerente_porcentajes: 'dinero',
  // C-PROMO-GERENTE: el libro del saldo promocional (quién lo cargó, quién lo dio y a quién) es dinero.
  promo_gerente_libro: 'dinero',
  agentes: 'agente',
  agentes_enlaces: 'agente',
  agentes_sesiones: 'agente',
  agente_cierres: 'agente',
  agente_alertas: 'agente',
  // C-BORRADO-RECARGAS: la cola de carpetas del almacén por reintentar borrar (solo la ruta y el error).
  archivos_por_borrar: 'sin_persona',
  // C-RECARGA-PAGO-MOVIL: el aviso diario al responsable (agente, tipo y día).
  recargas_pm_avisos: 'agente',
  // C-GERENTE-OPERACIONES: los Gerentes de Operaciones de un Gerente y la firma de cada movimiento.
  gerentes_operaciones: 'agente',
  // C-PANICO-ALERTAS-ZONA: el interruptor de alertas de cada Gerente o Gerente de Operaciones.
  panico_alertas_zona: 'agente',
  operaciones_firmas: 'dinero',
  // C-PALANCAS-GERENTE: qué ve cada gerente (lo decide el superadministrador; no es de un usuario).
  permisos_gerente: 'agente',
  operaciones_conexiones: 'agente',
  operaciones_perfil: 'agente',
  agente_fondos_por_firmar: 'agente',
  agente_liquidaciones: 'dinero',
  ventas_saldo_agente_anuladas: 'dinero',
  // Prueba de que la persona aceptó los términos, por número interno
  terminos_aceptados: 'legal',
};
