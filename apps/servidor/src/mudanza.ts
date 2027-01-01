import { sha256 } from './cripto';
import { TERRITORIOS_VE } from '@tumbite/compartido';
import { type Celda, celdaDeZona } from './celdas';
import { asegurarEsquema } from './esquema';
import { copiarEsquemaDeLaCentral } from './esquemaCelda';
import { replicarGlobales } from './replicaGlobal';

/**
 * C-BASE-POR-PAIS, mudanza de un estado (fase 3, 15 dic 2026) — Venezuela. Ficha:
 * docs/investigaciones-rea/2026-12-09-base-por-pais.md §8.
 *
 * Mueve las filas de UN estado de una base a otra (la central → la base del estado; o, para volver
 * atrás, la base del estado → la central) sin perder una fila ni un céntimo:
 *
 * 1. PLAN. Cada fila de cada tabla tiene un DUEÑO: la zona (zona → estado) o, si no tiene zona, la
 *    fila a la que apunta (la cuenta, el pedido, el viaje…), en el orden de `COLUMNAS_DUENO`. Se
 *    calcula por pasadas hasta que nada cambie. Lo del estado se MUDA; lo que una fila mudada nombra y
 *    no es del estado (el conductor de otro estado de un viaje de aquí) viaja como REFLEJO (para sus
 *    llaves foráneas) y queda anotado en `filas_reflejo`. Lo que se queda en el origen y nombra una
 *    fila mudada (al revés) la deja en el origen como reflejo, sin borrarla.
 * 2. COPIA, tabla por tabla en el orden de sus llaves (padres primero), por tandas.
 * 3. VERIFICACIÓN fila por fila (la misma huella en las dos bases) y saldo por saldo del libro.
 * 4. QUITAR del origen lo mudado que nadie más nombra; las cuentas que sí se nombran quedan como reflejo
 *    (sin clave con la que entrar). Las sesiones de las cuentas mudadas se cierran: vuelven a entrar
 *    una vez y el directorio las lleva a su estado.
 *
 * Todo en pasos cortos (una base de D1 admite mil consultas por invocación): el guion de la Mac
 * (`scripts/celdas/mudar-estado.mjs`) los llama uno tras otro por la ruta interna.
 */

/** Tablas que nunca se mudan: sesiones, marcas y registros de la base que los escribió. */
export const NO_SE_MUDAN: ReadonlySet<string> = new Set([
  'sesiones',
  'config',
  'directorio_cuentas',
  'sesiones_en_celda',
  'mudanzas_cuenta',
  'visitas_conductor',
  'filas_reflejo',
  'mudanzas',
  'errores_servidor',
  'intentos_acceso',
  'intentos_limite',
  'reloj_tareas',
  'auditor_avance', // Hasta qué mensaje leyó el auditor en cada base.
  'tareas_programadas',
  'peticiones_internas',
  'alertas_canario',
  'ubicaciones_recientes',
  'lotes_ubicacion',
  'embudo_anonimo',
  'docs_busquedas_sin_resultado',
  'segundo_factor_codigos',
  'simulador_sesiones',
  'trabajos_en_proceso',
  'vueltas_pruebas',
  'vueltas_pruebas_rutas',
  'catalogo_ia_gasto',
  'tarifas_especiales', // Las órdenes nacionales y de zona siguen en la central.
  'camila_gasto',
  'one_gasto',
  'casos_soporte_gasto',
  'verificacion_ia_gasto',
  'contadores',
  // C-CASOS-DESDE-EL-ESTADO (1 ene 2027): los casos de soporte llevan UN número y UN código en toda la
  // empresa. Tienen ciudad, y por ella se habrían ido al estado: se quedan siempre en la central.
  'casos_soporte',
  'casos_soporte_adjuntos',
  'casos_soporte_borradores',
  'casos_soporte_interno',
  'casos_soporte_publico',
  'casos_soporte_soluciones',
  'soporte_ciudades',
  'soporte_personas',
]);

/**
 * C-TODA-TABLA-CON-DESTINO (24 dic 2026) — Venezuela. Tablas pequeñas sin dueño que una ruta atendida
 * en el estado lee de SU base: viajan ENTERAS como reflejo (la central conserva la suya). Lo que el
 * estado escriba después es suyo y vuelve con la vuelta. Sin esto, una reseña oculta volvía a verse
 * y un correo frenado por rebote volvía a recibir envíos al mudar el estado.
 */
export const VIAJAN_ENTERAS: ReadonlySet<string> = new Set([
  'contenido_oculto',
  'fotos_gps',
  'correos_rebotados',
  'sesiones_cerradas',
]);

/** Referencias que solo valen en UNA tabla (el nombre de la columna es demasiado común para todas). */
const REFERENCIAS_PROPIAS: Readonly<Record<string, ReadonlyArray<[string, string]>>> = {
  // C-DINERO-CON-DUENO (1 ene 2027): la disputa de una recarga viaja con la recarga.
  disputas: [
    ['recarga_id', 'recargas'],
    ['recarga_empresa_id', 'recargas_empresa'],
  ],
  // Un reporte sigue al autor del contenido; si no hay, a quien reportó.
  reportes_contenido: [
    ['autor_id', 'usuarios'],
    ['reporta_id', 'usuarios'],
  ],
  // C-CAMILA-AUDITOR: el historial sigue a su asunto; el asunto, a la ficha de su persona (en leerTablas).
  auditor_historial: [['asunto_id', 'auditor_asuntos']],
};

/**
 * Tablas sin camino a un estado que se quedan A PROPÓSITO en la central, con su motivo. Una tabla
 * nueva sin zona, sin dueño y sin apuntarse aquí (o en las otras listas) pone en rojo el candado.
 */
export const QUEDAN_EN_LA_CENTRAL: Readonly<Record<string, string>> = {
  anuncios_alcance: 'Contador nacional del tope de anuncios.',
  anuncios_estado: 'Interruptor y alcance nacional de anuncios.',
  archivos_por_borrar: 'Cola de limpieza del almacén, de la base que la escribió.',
  auditoria_admin: 'Bitácora del equipo; el equipo trabaja en la central.',
  avisos_sin_responder: 'Marcas de avisos al equipo.',
  avisos_stripe: 'Webhooks de Stripe: entran por la central.',
  camila_codigos_dia: 'Contador diario por correo.',
  camila_correo_dia: 'Contador diario del buzón.',
  camila_fallos: 'Fallos agrupados de toda la plataforma.',
  camila_problema_casos: 'Qué caso cuenta en qué problema repetido; lo agrupa el equipo.',
  camila_problemas: 'Catálogo de problemas repetidos y su solución aprobada por el equipo.',
  casos_dinero: 'Bandeja del equipo de finanzas.',
  casos_dinero_historial: 'Bandeja del equipo de finanzas.',
  codigos_recuperacion: 'Recuperar la cuenta ocurre sin sesión: entra por la central.',
  conciliacion_excepciones: 'Conciliación nacional del equipo.',
  conciliaciones: 'Conciliación nacional del equipo.',
  correo_cuentas: 'Cupo nacional de correo.',
  correo_fallos: 'Registro de la base que envió.',
  correos_aplazados: 'Cola de la base que aplazó el correo.',
  envios_recuperacion: 'Recuperar la cuenta ocurre sin sesión.',
  espera_puntos_promo_historial: 'Historial de cambios del equipo.',
  estado_actualizaciones: 'Página pública de estado, nacional.',
  estado_dias: 'Página pública de estado, nacional.',
  estado_incidentes: 'Página pública de estado, nacional.',
  flex_limpiezas: 'Registro de limpiezas de la base que las corrió.',
  llegadas_estimadas: 'Memoria temporal de llegadas; cada base rehace la suya.',
  medidor_bases: 'Medición de todas las bases, del equipo.',
  plantillas_aviso: 'Plantillas del equipo de marketing.',
  plantillas_internas: 'Plantillas de permisos del equipo.',
  respuestas_guardadas: 'Respuestas del equipo de soporte.',
  revision_gerencia: 'Bandeja de Gerencia.',
  saldo_cargas_masivas: 'Cargas masivas que lanza el equipo.',
  tandas_verificar_celular: 'Tandas que lanza el equipo.',
  tutoriales_vistas: 'Contador diario anónimo.',
  verificar_whatsapp_fallos: 'Fallos de envío por número, de la base que envió.',
  whatsapp_entrantes: 'Mensajes que entran por la central.',
};

import { copiarConfigDeFilas, copiarMarcasDeConfig } from './clavesDeConfig';
import { DINERO_DE_LA_CUENTA } from './dineroDeLaCuenta';
export { DINERO_DE_LA_CUENTA };

/**
 * Catálogos de toda la plataforma: viven en la central y cada celda tiene una copia exacta que la
 * réplica mantiene al día (`replicarGlobales`). Nunca se escriben en una celda.
 */
export const TABLAS_GLOBALES: readonly string[] = [
  // Catálogos de toda la plataforma.
  'servicios',
  // C-SERVICIOS-DESDE-LA-CENTRAL (18 dic 2026): qué servicios atiende este código lo decide SOLO la
  // central (con las aperturas por país) y llega a cada estado por la réplica. Si cada estado lo
  // calculara en su arranque, lo haría antes de tener las aperturas y Moto saldría «próximamente».
  'servicios_implementados',
  // C-CATALOGOS-FIJOS-EN-EL-ESTADO (18 dic 2026): lo que siembra schema.sql (que corre solo en la
  // central) y lo que el equipo configura desde la central. Sin ellas, la base de un estado nace sin
  // transiciones y ningún conductor puede aceptar un viaje ni un pedido.
  'transiciones_viaje',
  'transiciones_pedido',
  'transiciones_paquete',
  'transiciones_ruta_flex',
  'servicio_requisitos',
  'servicio_vehiculo_requisitos',
  'politicas_financieras',
  'quien_paga_viajes',
  'servicio_vehiculos',
  'requisitos_def',
  'politica_requisitos',
  'versiones_app',
  'tasas_cambio',
  'tasas_modo',
  'banners',
  'cupones_divoox',
  'programas_referido',
  'tutoriales_videos',
  'camila_conocimiento',
  // Configuración por zona: la decide el equipo en la central y cada estado la lee (no se muda).
  'zonas',
  'areas',
  'franquicia_areas',
  'tarifas_viaje',
  'servicios_zona',
  'ajustes_viaje_zona',
  'rutas_precio_zona',
  'rutas_precio_noche',
  // C-CONFIG-LLEGA-AL-ESTADO (24 dic 2026): configuración que el equipo escribe en la central y que las
  // rutas atendidas en un estado leen de SU base. Sin réplica, el estado cobraba sin la tarifa de
  // madrugada, liberaba toda cancelación sin cargo y mostraba premios y programas de fábrica.
  'rutas_precio_madrugada',
  'politicas_cancelacion',
  'puntos_premios',
  'espera_puntos_promo',
  'programa_clientes_conductor',
  'ajustes_regreso_pais',
  'camila_preguntas',
  'revisores',
  'tabulador_ciudades',
  'ciudades_catalogo',
  'ciudades_piloto',
  'ciudades_web',
  'credito_conductor_ciudad',
  'despacho_catalogo_zonas',
  'avisos_zona',
  'zona_grupo_whatsapp',
  'zona_grupos_publico',
  // C-CONFIG-CON-DESTINO (1 ene 2027): configuración por ciudad que el equipo edita en la central. Antes
  // se mudaba con la ciudad: el panel la editaba en la central y el estado seguía con la copia vieja. Lo
  // que de estas tablas se escribe desde un estado sube a la central (subeALaCentral.ts).
  'metodos_pago_zona',
  'agentes_ciudad',
  'campana_cupos',
  'fundador_zonas',
  'fundador_convocatorias',
  'lugares_propios',
  'metas_bono',
  'puntos_valor',
  'regalo_comercio_nuevo',
  'regalo_conductor_nuevo',
  'rewards_presupuesto',
  'saldo_reglas_regalo',
  'servicios_piloto',
  'servicios_prueba',
  'tabulador_exacto_servicio',
  'tabulador_nucleo',
  'tabulador_salidas',
  'tarifas_madrugada',
];

/**
 * Claves de `config` que son de toda la plataforma (la central manda; la réplica las copia). Las
 * demás claves son marcas de la base que las escribió (el reloj, las semillas, las reparaciones).
 */
/**
 * C-COLAS-DE-TODOS-LOS-ESTADOS (18 dic 2026): el reflejo que queda de una cuenta mudada (solo para que lo
 * que la nombra no se rompa) no entra en ninguna cuenta de personas de esa base: no entra (su clave), no
 * está activo y se cuenta como de prueba. Su cuenta de verdad, la de su estado, es la que suma.
 */
export const COLUMNAS_DEL_REFLEJO = {
  clave_hash: `'!reflejo'`,
  activo: '0',
  es_prueba: '1',
} as const;

export const CONFIG_GLOBAL: readonly RegExp[] = [
  // C-COLAS-DE-TODOS-LOS-ESTADOS (18 dic 2026): lo que el equipo decide en Configuración (los segundos y
  // el radio de la oferta, el agente de oferta, las llamadas por la app, los topes del piloto, el pago
  // pico…) vale igual en Carabobo que en la central: antes cada estado se quedaba con lo de fábrica.
  /^agente_oferta$/,
  // C-CAMILA-AUDITOR: apagarlo en el panel lo apaga en todos los estados.
  /^auditor_camila$/,
  /^anuncios$/,
  // C-DESPERTAR-NO-APAGA: el aviso que revive el rastreo se enciende y se apaga en todos los estados.
  /^despertar_rastreo$/,
  // C-MODO-DESPIERTO: la posición la atiende la base del estado; el experimento se apaga en todos.
  /^despierto_rastreo$/,
  // C-BURBUJA-DRIVER: por lo mismo.
  /^burbuja_driver$/,
  /^dinero$/,
  /^edad_minima_por_pais$/,
  // C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: cuántos minutos después de terminar cuenta como «en curso».
  /^emergencia_en_curso_min$/,
  /^flota_cobro_semanal$/,
  /^ganar_por_tiempo$/,
  /^llamada_(app|numero)_paises$/,
  // C-TANDA-LLEGA-AL-ESTADO: el interruptor y el ritmo de la tanda de «confirma tu celular».
  /^verificar_celular_masivo$/,
  // C-CONFIG-LLEGA-AL-ESTADO: los usos diarios del modo destino que fija el equipo por país.
  /^modo_destino_usos:/,
  /^oferta_radio$/,
  /^oferta_segundos$/,
  /^pago_pico$/,
  /^piloto_tope_(dia|pedido)$/,
  /^promociones_restaurante$/,
  /^puntos_pagos$/,
  /^reparto_turnos$/,
  /^telefono_codigo_paises$/,
  /^videos_ayuda$/,
  /^bono_bienvenida_/,
  /^cedula-para-empezar:/,
  /^edad_repartidor_por_estado$/,
  // C-CATALOGOS-FIJOS-EN-EL-ESTADO: la comisión de la flota se cobra en el estado donde termina el viaje.
  /^flota_cobro_desde$/,
  /^gerente_oficial:/,
  /^pais:/,
  /^pasajeros_pais:/,
  /^palanca-kyc:/,
  /^papeles_vehiculo_obligatorios$/,
  /^promo_carreras$/,
  /^promo_vence_zonas$/,
  // C-RECIBO-VIAJE: el interruptor y el tope del recibo por WhatsApp valen en todos los estados.
  /^recibo_whatsapp$/,
  /^regalo_todas_las_cuentas$/,
  /^retiros_activos$/,
  /^rewards_ajustes$/,
  /^robot_identidad$/,
  /^servicios_inicio$/,
  /^whatsapp_plantillas$/,
  // C-CONFIG-CON-DESTINO (1 ene 2027): ajustes del equipo que una ruta o el reloj del estado leen de SU
  // base y que faltaban aquí: el estado se quedaba con lo de fábrica (porcentajes de Gerentes, topes de
  // saldo, motor de ubicación, pagos frenados).
  /^avisos_autorizados_pruebas$/,
  /^(camiones|cancelaciones_reglas|control_dual_umbrales|divoox_one|documentos_esperando)$/,
  /^exigir_repartidor_(al_pedir|paises)$/,
  /^(foto_al_conectar|llamado_conectarse|motor_rastreo_nativo|pausa_sin_senal_minutos)$/,
  /^gerentes:porcentajes$/,
  /^gerentes_por_estado$/,
  /^(plus|plus_producto|pregunta_corta|promo_gerente_topes|quejas|referidos)$/,
  /^rezagados(_foto_vehiculo)?$/,
  /^saldo_(cliente|masiva)_topes$/,
  /^(sms_respaldo_viaje|tarjetas_regalo|trabadas_auto|equipo_segundo_factor)$/,
  /^verificacion:reemplazo_dias$/,
  /^whatsapp_(avisos|falta)$/,
  /^casos_(borradores_ia|envio_solo)$/,
  /^(connect_frenado|medidor_topes|gastos_tarifas)$/,
  /^fin_recargas(_locales)?:/,
  /^zona_exige_panico:/,
];
export const esConfigGlobal = (clave: string) => CONFIG_GLOBAL.some((r) => r.test(clave));

/** Columnas del EQUIPO (quién aprobó, quién creó): nombran a alguien, pero no deciden el dueño. */
export const COLUMNAS_DEL_EQUIPO =
  /^(creado_por|actualizado_por|revisado_por|aprobado_por|nombrado_por|invitado_por|decidido_por|resuelto_por|atendido_por|autorizado_por|cargado_por|registrado_por|marcado_por|asignado_por|cerrado_por|anulado_por|pagado_por|firmado_por|responsable_por|confirmado_por|enviado_por|quitado_por|subido_por|editado_por|borrado_por|verificado_por|rechazado_por|por_usuario|admin_id|equipo_usuario_id|autor_id|actor_id|operador_id|atiende_operador_id|responsable_id|humano_id)$/;

/** Columnas sin llave foránea declarada que nombran una fila de otra tabla (nombre → tabla). */
const NOMBRES_DE_REFERENCIA: ReadonlyArray<[RegExp, string]> = [
  [
    /^(usuario_id|cliente_id|repartidor_id|conductor_id|persona_id|dueno_id|negocio_id|lider_id|agente_id|gerente_id|pasajero_id|comprador_id|vendedor_id|referido_id|referidor_id|invitado_id|cuenta_id|beneficiario_id|destinatario_usuario_id|invitador_id|conductor_preferido_id|sujeto_id|candidato_id)$/,
    'usuarios',
  ],
  [/^pedido_id$/, 'pedidos'],
  [/^viaje_id$/, 'viajes'],
  [/^operacion_id$/, 'operaciones'],
  [/^restaurante_id$/, 'restaurantes'],
  [/^empresa_id$/, 'empresas'],
  [/^paquete_id$/, 'paquetes'],
  [/^ticket_id$/, 'tickets'],
  [/^vehiculo_id$/, 'vehiculos'],
  [/^equipo_id$/, 'equipos'],
  // C-TODA-TABLA-CON-DESTINO (24 dic 2026): hijas que nombraban a su madre sin declararlo; sin esto
  // se quedaban en la central cuando la madre se mudaba al estado.
  [/^caso_id$/, 'camila_casos'],
  [/^tarea_id$/, 'mediciones_tareas'],
  [/^encuesta_id$/, 'tabulador_encuestas'],
  [/^fila_id$/, 'tabulador_encuesta_filas'],
  [/^postulacion_id$/, 'postulaciones_gerente'],
  [/^(principal_id|secundaria_id)$/, 'usuarios'],
];

export type Referencia = { columna: string; tabla: string; columnaDestino: string; dueno: boolean };
export type Tabla = {
  nombre: string;
  columnas: string[];
  /** La llave primaria (o `rowid` si la tabla no declara ninguna). */
  llave: string[];
  referencias: Referencia[];
};

/** Lee la forma de todas las tablas de una base (columnas, llave y referencias). */
export async function leerTablas(db: D1Database): Promise<Map<string, Tabla>> {
  const { results } = await db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table'
         AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'd1_%' ORDER BY name`,
    )
    .all<{ name: string }>();
  const nombres = results.map((r) => r.name).filter((n) => /^[a-z_0-9]+$/.test(n));
  const info = await db.batch(
    nombres.flatMap((n) => [
      db.prepare(`SELECT name, pk FROM pragma_table_info('${n}')`),
      db.prepare(
        `SELECT "from" AS desde, "table" AS tabla, "to" AS hacia FROM pragma_foreign_key_list('${n}')`,
      ),
    ]),
  );
  const tablas = new Map<string, Tabla>();
  nombres.forEach((nombre, i) => {
    const cols = (info[i * 2]?.results ?? []) as { name: string; pk: number }[];
    const fks = (info[i * 2 + 1]?.results ?? []) as {
      desde: string;
      tabla: string;
      hacia: string | null;
    }[];
    const columnas = cols.map((c) => c.name);
    const llave = cols
      .filter((c) => c.pk > 0)
      .sort((a, b) => a.pk - b.pk)
      .map((c) => c.name);
    const referencias: Referencia[] = [];
    const vistas = new Set<string>();
    for (const f of fks) {
      vistas.add(f.desde);
      referencias.push({
        columna: f.desde,
        tabla: f.tabla,
        columnaDestino: f.hacia ?? 'id',
        dueno: !COLUMNAS_DEL_EQUIPO.test(f.desde),
      });
    }
    // C-CAMILA-AUDITOR (26 dic 2026): en sus asuntos, `persona_id` es la ficha del buzón de Camila, no una
    // cuenta. Leído como cuenta, la ficha se mudaba al estado y sus asuntos se quedaban en la central.
    if (nombre === 'auditor_asuntos') {
      vistas.add('persona_id');
      referencias.push({
        columna: 'persona_id',
        tabla: 'camila_personas',
        columnaDestino: 'id',
        dueno: true,
      });
    }
    for (const c of columnas) {
      if (vistas.has(c) || COLUMNAS_DEL_EQUIPO.test(c)) continue;
      const hallada = NOMBRES_DE_REFERENCIA.find(([r]) => r.test(c));
      if (hallada && hallada[1] !== nombre)
        referencias.push({ columna: c, tabla: hallada[1], columnaDestino: 'id', dueno: true });
    }
    for (const [c, destino] of (Object.hasOwn(REFERENCIAS_PROPIAS, nombre)
      ? REFERENCIAS_PROPIAS[nombre as keyof typeof REFERENCIAS_PROPIAS]
      : undefined) ?? [])
      if (columnas.includes(c) && !referencias.some((r) => r.columna === c))
        referencias.push({ columna: c, tabla: destino, columnaDestino: 'id', dueno: true });
    tablas.set(nombre, { nombre, columnas, llave: llave.length ? llave : ['rowid'], referencias });
  });
  return tablas;
}

/** Orden de copia: las tablas que otras nombran van primero (padres antes que hijos). */
export function ordenDeCopia(tablas: Map<string, Tabla>): string[] {
  const orden: string[] = [];
  const estado = new Map<string, 'visitando' | 'lista'>();
  const visitar = (n: string) => {
    if (estado.get(n) === 'lista' || estado.get(n) === 'visitando') return;
    estado.set(n, 'visitando');
    for (const r of tablas.get(n)?.referencias ?? [])
      if (tablas.has(r.tabla) && r.tabla !== n) visitar(r.tabla);
    estado.set(n, 'lista');
    orden.push(n);
  };
  for (const n of [...tablas.keys()].sort()) visitar(n);
  return orden;
}

/** Lee un campo de un objeto de datos por su nombre, sin mirar lo heredado. */
const campo = <T>(o: Record<string, T>, k: string): T | undefined =>
  Object.hasOwn(o, k) ? (Reflect.get(o, k) as T) : undefined;

export const llaveFila = (t: Tabla, f: Record<string, unknown>) =>
  t.llave.length === 1
    ? String(campo(f, t.llave[0]!))
    : JSON.stringify(t.llave.map((k) => campo(f, k)));

export type Plan = {
  celda: Celda;
  /** Por tabla: las llaves de las filas del estado (se mudan y, al final, salen del origen). */
  mudar: Record<string, string[]>;
  /** Por tabla: filas de otro dueño que viajan como reflejo (las nombra una fila mudada). */
  reflejos: Record<string, string[]>;
  /** Por tabla: filas mudadas que se QUEDAN en el origen como reflejo (las nombra algo que se queda). */
  quedanComoReflejo: Record<string, string[]>;
  /** Tablas con filas sin dueño decidible (no se mudan; se revisan a mano). */
  sinDueno: Record<string, number>;
  orden: string[];
  cuentas: number;
};

/**
 * Calcula el plan leyendo solo las columnas que deciden (llave, zona y referencias) de cada tabla.
 * `filasDe` lee una tabla entera (en la ruta: una consulta por tabla; en las pruebas, igual).
 */
export async function planDeMudanza(
  db: D1Database,
  celda: Celda,
  /** Sentido: 'ida' (la central → el estado) o 'vuelta' (todo lo propio de la base del estado). */
  sentido: 'ida' | 'vuelta' = 'ida',
): Promise<Plan> {
  const tablas = await leerTablas(db);
  const orden = ordenDeCopia(tablas).filter(
    (n) => !NO_SE_MUDAN.has(n) && !TABLAS_GLOBALES.includes(n),
  );
  // Las columnas que hacen falta de cada tabla (nunca la fila entera: el plan lee poco).
  const filas = new Map<string, Record<string, unknown>[]>();
  const lecturas = orden.map((n) => {
    const t = tablas.get(n)!;
    const cols = new Set([...t.llave, ...t.referencias.map((r) => r.columna)]);
    if (t.columnas.includes('zona_id')) cols.add('zona_id');
    if (n === 'zonas' || n === 'usuarios') cols.add('id');
    if (n === 'usuarios') {
      cols.add('clave_hash');
      cols.add('rol');
    }
    const lista = [...cols].map((c) => (c === 'rowid' ? 'rowid AS rowid' : `"${c}"`)).join(', ');
    return db.prepare(`SELECT ${lista} FROM "${n}"`);
  });
  // De a 50 tablas por viaje a la base.
  for (let i = 0; i < lecturas.length; i += 50) {
    const r = await db.batch(lecturas.slice(i, i + 50));
    if (
      r.length !== Math.min(50, lecturas.length - i) ||
      r.some((x) => !x.success || !Array.isArray(x.results))
    )
      throw new Error('Lectura incompleta del plan de mudanza');
    r.forEach((x, j) => filas.set(orden[i + j]!, x.results as Record<string, unknown>[]));
  }

  // dueño[tabla][llave] = 'aqui' (del estado) | 'fuera' (de otro) ; sin entrada = sin decidir.
  const dueno = new Map<string, Map<string, 'aqui' | 'fuera'>>();
  for (const n of orden) dueno.set(n, new Map());
  const idsPorColumna = (n: string, columna: string) => {
    // La columna destino casi siempre es la llave; si no, se busca la fila por esa columna.
    const t = tablas.get(n)!;
    if (t.llave.length === 1 && t.llave[0] === columna) return null;
    const m = new Map<string, string>();
    for (const f of filas.get(n) ?? []) m.set(String(campo(f, columna)), llaveFila(t, f));
    return m;
  };
  const indices = new Map<string, Map<string, string> | null>();
  const llaveDestino = (tabla: string, columna: string, valor: unknown): string | null => {
    if (valor === null || valor === undefined) return null;
    const k = `${tabla}.${columna}`;
    if (!indices.has(k)) indices.set(k, filas.has(tabla) ? idsPorColumna(tabla, columna) : null);
    const ix = indices.get(k);
    return ix ? (ix.get(String(valor)) ?? null) : String(valor);
  };

  // El equipo (administradores y cuentas del equipo interno) vive SIEMPRE en la central.
  const delEquipo = new Set((filas.get('equipo_cuentas') ?? []).map((f) => String(f.usuario_id)));
  // C-TERRITORIOS-VE: el estado OFICIAL de cada zona (`zonas.region`) decide su base, nunca el nombre.
  // Las zonas son globales y no aparecen en filas. Leerlas directamente y
  // conservar la compatibilidad con copias históricas anteriores a la migración.
  const conRegion = tablas.get('zonas')?.columnas.includes('region');
  const catalogo = await db
    .prepare(conRegion ? 'SELECT id, region FROM zonas' : 'SELECT id, NULL AS region FROM zonas')
    .all<{ id: string; region: string | null }>();
  if (!catalogo.success || !Array.isArray(catalogo.results))
    throw new Error('Catálogo de zonas incompleto');
  const regionDeZona = new Map(catalogo.results.map((z) => [z.id, z.region]));
  // Paso 0: lo que decide sin mirar a nadie.
  for (const n of orden) {
    const t = tablas.get(n)!;
    const d = dueno.get(n)!;
    for (const f of filas.get(n) ?? []) {
      const k = llaveFila(t, f);
      if (sentido === 'vuelta') {
        // En la base del estado todo es suyo, salvo los reflejos (se leen abajo).
        d.set(k, 'aqui');
        continue;
      }
      if (
        n === 'usuarios' &&
        (f.clave_hash === '!reflejo' || f.rol === 'admin' || delEquipo.has(k))
      ) {
        d.set(k, 'fuera');
        continue;
      }
      if (n === 'equipo_cuentas') {
        d.set(k, 'fuera');
        continue;
      }
      // C-DINERO-SIGUE-A-LA-CUENTA: la zona donde se movió el dinero no decide nada.
      if (DINERO_DE_LA_CUENTA.has(n)) continue;
      const zona = n === 'zonas' ? f.id : f.zona_id;
      if (zona !== null && zona !== undefined && String(zona) !== '')
        d.set(
          k,
          celdaDeZona(String(zona), regionDeZona.get(String(zona))) === celda ? 'aqui' : 'fuera',
        );
    }
  }
  if (sentido === 'vuelta') {
    const r = await db
      .prepare('SELECT tabla, llave FROM filas_reflejo')
      .all<{ tabla: string; llave: string }>()
      .catch(() => ({ results: [] as { tabla: string; llave: string }[] }));
    for (const x of r.results) dueno.get(x.tabla)?.set(x.llave, 'fuera');
  } else {
    // Pasadas: una fila sin zona hereda el dueño de la primera fila que nombra (en el orden de sus
    // columnas) que ya lo tenga decidido. Cuentas sin zona: por su conductor o su comercio.
    for (let pasada = 0; pasada < 8; pasada++) {
      let cambios = 0;
      for (const n of orden) {
        const t = tablas.get(n)!;
        const d = dueno.get(n)!;
        for (const f of filas.get(n) ?? []) {
          const k = llaveFila(t, f);
          if (d.has(k)) continue;
          const deLaCuenta = DINERO_DE_LA_CUENTA.get(n);
          for (const r of t.referencias) {
            if (!r.dueno) continue;
            // C-DINERO-SIGUE-A-LA-CUENTA: el dinero solo hereda el dueño de su cuenta.
            if (deLaCuenta && r.columna !== deLaCuenta) continue;
            const destino = llaveDestino(r.tabla, r.columnaDestino, f[r.columna]);
            const suyo = destino ? dueno.get(r.tabla)?.get(destino) : undefined;
            if (suyo) {
              d.set(k, suyo);
              cambios++;
              break;
            }
          }
        }
        // Una cuenta sin zona es del estado de su conductor, su comercio o su zona de Gerente.
        if (n === 'repartidores' || n === 'restaurantes' || n === 'gerentes_zona') {
          const usuarios = dueno.get('usuarios');
          for (const f of filas.get(n) ?? []) {
            const quien = String(f.usuario_id ?? f.dueno_id ?? '');
            const k = llaveFila(t, f);
            const suyo = d.get(k);
            if (quien && suyo && usuarios && !usuarios.has(quien) && !delEquipo.has(quien)) {
              usuarios.set(quien, suyo);
              cambios++;
            }
          }
        }
      }
      if (!cambios) break;
    }
  }

  const listaMudar: [string, string[]][] = [];
  const listaSinDueno: [string, number][] = [];
  for (const n of orden) {
    const d = dueno.get(n)!;
    const aqui = [...d].filter(([, v]) => v === 'aqui').map(([k]) => k);
    if (aqui.length) listaMudar.push([n, aqui]);
    const total = filas.get(n)?.length ?? 0;
    if (sentido === 'ida' && total > d.size) listaSinDueno.push([n, total - d.size]);
  }
  const mudar: Record<string, string[]> = Object.fromEntries(listaMudar);
  const sinDueno: Record<string, number> = Object.fromEntries(listaSinDueno);

  // Reflejos: lo que nombra una fila mudada y no se muda (sus llaves foráneas), por pasadas.
  const reflejos = new Map<string, Set<string>>();
  const seMuda = (tabla: string, k: string) => dueno.get(tabla)?.get(k) === 'aqui';
  let pendientes: [string, string][] = Object.entries(mudar).flatMap(([n, ks]) =>
    ks.map((k) => [n, k] as [string, string]),
  );
  const porLlave = new Map<string, Map<string, Record<string, unknown>>>();
  const filaDe = (n: string, k: string) => {
    if (!porLlave.has(n)) {
      const t = tablas.get(n)!;
      porLlave.set(n, new Map((filas.get(n) ?? []).map((f) => [llaveFila(t, f), f])));
    }
    return porLlave.get(n)!.get(k);
  };
  while (pendientes.length) {
    const nuevos: [string, string][] = [];
    for (const [n, k] of pendientes) {
      const t = tablas.get(n);
      const f = t ? filaDe(n, k) : undefined;
      if (!t || !f) continue;
      for (const r of t.referencias) {
        if (!filas.has(r.tabla)) continue;
        const destino = llaveDestino(r.tabla, r.columnaDestino, f[r.columna]);
        if (!destino || seMuda(r.tabla, destino) || !filaDe(r.tabla, destino)) continue;
        const s = reflejos.get(r.tabla) ?? new Set<string>();
        if (!s.has(destino)) {
          s.add(destino);
          reflejos.set(r.tabla, s);
          nuevos.push([r.tabla, destino]);
        }
      }
    }
    pendientes = nuevos;
  }

  // C-TODA-TABLA-CON-DESTINO: las tablas pequeñas sin dueño viajan enteras como reflejo.
  if (sentido === 'ida')
    for (const n of orden) {
      if (!VIAJAN_ENTERAS.has(n)) continue;
      const t = tablas.get(n)!;
      const d = dueno.get(n)!;
      const s = reflejos.get(n) ?? new Set<string>();
      for (const f of filas.get(n) ?? []) {
        const k = llaveFila(t, f);
        if (!d.has(k)) s.add(k);
      }
      if (s.size) reflejos.set(n, s);
    }

  // Al revés: lo mudado que una fila que SE QUEDA nombra queda en el origen como reflejo.
  const quedan = new Map<string, Set<string>>();
  for (const n of orden) {
    const t = tablas.get(n)!;
    for (const f of filas.get(n) ?? []) {
      const k = llaveFila(t, f);
      if (seMuda(n, k)) continue;
      for (const r of t.referencias) {
        if (!filas.has(r.tabla)) continue;
        const destino = llaveDestino(r.tabla, r.columnaDestino, f[r.columna]);
        if (destino && seMuda(r.tabla, destino)) {
          const s = quedan.get(r.tabla) ?? new Set<string>();
          s.add(destino);
          quedan.set(r.tabla, s);
        }
      }
    }
  }
  // Lo que se queda como reflejo arrastra a lo que ÉL nombra (también tiene que quedarse).
  let cola: [string, string][] = [...quedan].flatMap(([n, s]) =>
    [...s].map((k) => [n, k] as [string, string]),
  );
  while (cola.length) {
    const nuevos: [string, string][] = [];
    for (const [n, k] of cola) {
      const t = tablas.get(n);
      const f = t ? filaDe(n, k) : undefined;
      if (!t || !f) continue;
      for (const r of t.referencias) {
        if (!filas.has(r.tabla)) continue;
        const destino = llaveDestino(r.tabla, r.columnaDestino, f[r.columna]);
        if (!destino || !seMuda(r.tabla, destino)) continue;
        const s = quedan.get(r.tabla) ?? new Set<string>();
        if (!s.has(destino)) {
          s.add(destino);
          quedan.set(r.tabla, s);
          nuevos.push([r.tabla, destino]);
        }
      }
    }
    cola = nuevos;
  }

  const aObjeto = (m: Map<string, Set<string>>) =>
    Object.fromEntries([...m].filter(([, s]) => s.size).map(([n, s]) => [n, [...s]]));
  return {
    celda,
    mudar,
    reflejos: aObjeto(reflejos),
    quedanComoReflejo: aObjeto(quedan),
    sinDueno,
    orden,
    cuentas: mudar.usuarios?.length ?? 0,
  };
}

// ─────────────────────────────── La copia ───────────────────────────────

export const comillas = (c: string) => `"${c.replace(/"/g, '""')}"`;
/** Cuántas filas viajan por tanda: el JSON de una sentencia no pasa de unos 90 KB. */
export const FILAS_POR_TANDA = 200;

export async function disparadores(db: D1Database) {
  const r = await db
    .prepare(`SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND sql IS NOT NULL`)
    .all<{ name: string; sql: string }>();
  return r.results;
}

/** Filtro de llaves con UN solo parámetro (D1 admite cien por sentencia). */
export function dondeLlaves(t: Tabla) {
  if (t.llave.length === 1) {
    const k = t.llave[0] === 'rowid' ? 'rowid' : comillas(t.llave[0]!);
    return `${k} IN (SELECT value FROM json_each(?))`;
  }
  const lista = t.llave.map(comillas).join(', ');
  return `json_array(${lista}) IN (SELECT value FROM json_each(?))`;
}
export const valorLlaves = (t: Tabla, llaves: string[]) =>
  JSON.stringify(
    t.llave.length === 1 ? llaves.map((k) => (t.llave[0] === 'rowid' ? Number(k) : k)) : llaves,
  );

/** Lee las filas completas de unas llaves (en el orden de las columnas de la tabla). */
export async function leerFilas(db: D1Database, t: Tabla, llaves: string[]) {
  const cols = t.llave[0] === 'rowid' ? ['rowid', ...t.columnas] : t.columnas;
  const r = await db
    .prepare(
      `SELECT ${cols.map((c) => (c === 'rowid' ? 'rowid AS rowid' : comillas(c))).join(', ')} FROM ${comillas(t.nombre)} WHERE ${dondeLlaves(t)}`,
    )
    .bind(valorLlaves(t, llaves))
    .all<Record<string, unknown>>();
  return r.results;
}

/**
 * Escribe unas filas en la base de destino, en UNA transacción: quita los disparadores de la base
 * (un disparador de saldo acreditaría dos veces lo que solo se está copiando), escribe y los vuelve
 * a poner. Como todo va en la misma tanda, nadie ve nunca la base sin sus disparadores.
 * `reflejo`: la fila es de otro estado; si ya existe no se toca, y una cuenta llega sin clave.
 */
export async function escribirFilas(
  destino: D1Database,
  t: Tabla,
  filas: Record<string, unknown>[],
  reflejo = false,
) {
  if (!filas.length) return 0;
  const conRowid = t.llave[0] === 'rowid';
  const cols = conRowid ? ['rowid', ...t.columnas] : t.columnas;
  const extraer = cols
    .map((c) =>
      reflejo && t.nombre === 'usuarios' && c in COLUMNAS_DEL_REFLEJO
        ? COLUMNAS_DEL_REFLEJO[c as keyof typeof COLUMNAS_DEL_REFLEJO]
        : `json_extract(value, '${`$.${JSON.stringify(c)}`.replace(/'/g, "''")}')`,
    )
    .join(', ');
  const lista = cols.map((c) => (c === 'rowid' ? 'rowid' : comillas(c))).join(', ');
  const resto = t.columnas.filter((c) => !t.llave.includes(c));
  const conflicto =
    reflejo || conRowid
      ? ' ON CONFLICT DO NOTHING'
      : resto.length
        ? ` ON CONFLICT(${t.llave.map(comillas).join(', ')}) DO UPDATE SET ${resto.map((c) => `${comillas(c)} = excluded.${comillas(c)}`).join(', ')}`
        : ' ON CONFLICT DO NOTHING';
  const disp = await disparadores(destino);
  const sentencias: D1PreparedStatement[] = [destino.prepare('PRAGMA defer_foreign_keys = on')];
  for (const d of disp)
    sentencias.push(destino.prepare(`DROP TRIGGER IF EXISTS ${comillas(d.name)}`));
  let escritas = 0;
  for (let i = 0; i < filas.length; i += FILAS_POR_TANDA) {
    const parte = filas.slice(i, i + FILAS_POR_TANDA);
    sentencias.push(
      destino
        .prepare(
          `INSERT INTO ${comillas(t.nombre)} (${lista}) SELECT ${extraer} FROM json_each(?) WHERE true${conflicto}`,
        )
        .bind(JSON.stringify(parte)),
    );
    escritas += parte.length;
  }
  for (const d of disp) sentencias.push(destino.prepare(d.sql));
  await destino.batch(sentencias);
  return escritas;
}

/**
 * C-NUMERACION-POR-ESTADO (25 dic 2026) — Venezuela. Las tablas que numeran sus filas solas seguían la
 * MISMA cuenta en la central y en el estado: al devolver un estado, su fila N pisaba la fila N de otra
 * persona en la central y la verificación lo daba por bueno (comparaba la fila recién pisada).
 *
 *  - Con AUTOINCREMENT: cada estado numera en su propia ventana, lejos de la central y de los demás:
 *    generación × 10^12 + número del estado × 10^10. La generación sube en cada reversión, para que un
 *    estado que vuelve a salir numere por encima de todo lo que ya volvió a la central.
 *  - Sin AUTOINCREMENT (a propósito, para no escribir el contador): su número no significa nada y nadie
 *    lo nombra. En la reversión esas filas vuelven por su CONTENIDO, con el número que les dé la central.
 */
export const VENTANA_POR_ESTADO = 10_000_000_000;
export const VENTANA_POR_GENERACION = 1_000_000_000_000;
export const CLAVE_GENERACION = 'mudanza_generacion';

/** El número fijo de cada estado: la letra oficial del territorio (A = 1 … Z = 26). Otros países, aparte. */
export function numeroDeLaCelda(celda: string): number {
  const t = TERRITORIOS_VE.find((x) => x.celda === celda);
  if (t) return t.iso.charCodeAt(0) - 64;
  if (celda === 'US') return 40;
  throw new Error(`Sin número de numeración para la base ${celda}`);
}

/** Tablas con llave de un solo número: las que llevan contador propio y las que no. */
export async function tablasNumeradas(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT name, sql FROM sqlite_master WHERE type = 'table' AND sql IS NOT NULL
         AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'd1_%'`,
    )
    .all<{ name: string; sql: string }>();
  const conContador = new Set<string>();
  const sinContador = new Set<string>();
  for (const { name, sql } of results) {
    const plano = sql.replace(/\s+/g, ' ').toUpperCase();
    if (plano.includes('INTEGER PRIMARY KEY AUTOINCREMENT')) conContador.add(name);
    else if (plano.includes('INTEGER PRIMARY KEY')) sinContador.add(name);
  }
  return { conContador, sinContador };
}

async function generacion(central: D1Database): Promise<number> {
  const v = await central
    .prepare('SELECT valor FROM config WHERE clave = ?')
    .bind(CLAVE_GENERACION)
    .first<string>('valor');
  return Number(v ?? 0) || 0;
}

/** Deja el contador de cada tabla del estado en su ventana. Nunca lo baja; repetirlo no cambia nada. */
export async function reservarNumeracion(central: D1Database, base: D1Database, celda: string) {
  const desde =
    (await generacion(central)) * VENTANA_POR_GENERACION +
    numeroDeLaCelda(celda) * VENTANA_POR_ESTADO;
  const { conContador } = await tablasNumeradas(base);
  const nombres = [...conContador];
  for (let i = 0; i < nombres.length; i += 40)
    await base.batch(
      nombres
        .slice(i, i + 40)
        .flatMap((n) => [
          base
            .prepare('UPDATE sqlite_sequence SET seq = ?1 WHERE name = ?2 AND seq < ?1')
            .bind(desde, n),
          base
            .prepare(
              'INSERT INTO sqlite_sequence (name, seq) SELECT ?2, ?1 WHERE NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = ?2)',
            )
            .bind(desde, n),
        ]),
    );
  return desde;
}

const sinLlave = (t: Tabla) => t.columnas.filter((c) => !t.llave.includes(c));
const igualPorContenido = (t: Tabla) =>
  sinLlave(t)
    .map(
      (c) =>
        `x.${comillas(c)} IS json_extract(v.value, '${`$.${JSON.stringify(c)}`.replace(/'/g, "''")}')`,
    )
    .join(' AND ');

/** Escribe por contenido (sin su número) las filas que el destino todavía no tiene. */
export async function escribirPorContenido(
  destino: D1Database,
  t: Tabla,
  filas: Record<string, unknown>[],
) {
  const cols = sinLlave(t);
  for (let i = 0; i < filas.length; i += FILAS_POR_TANDA)
    await destino
      .prepare(
        `INSERT INTO ${comillas(t.nombre)} (${cols.map(comillas).join(', ')})
         SELECT ${cols.map((c) => `json_extract(v.value, '${`$.${JSON.stringify(c)}`.replace(/'/g, "''")}')`).join(', ')}
           FROM json_each(?) v
          WHERE NOT EXISTS (SELECT 1 FROM ${comillas(t.nombre)} x WHERE ${igualPorContenido(t)})`,
      )
      .bind(JSON.stringify(filas.slice(i, i + FILAS_POR_TANDA)))
      .run();
}

/** Las llaves del origen cuyo contenido no está en el destino. */
export async function faltanPorContenido(
  origen: D1Database,
  destino: D1Database,
  t: Tabla,
  llaves: string[],
) {
  const filas = await leerFilas(origen, t, llaves);
  const malas: string[] = [];
  for (let i = 0; i < filas.length; i += FILAS_POR_TANDA) {
    const parte = filas.slice(i, i + FILAS_POR_TANDA);
    const { results } = await destino
      .prepare(
        `SELECT v.key AS i FROM json_each(?) v
          WHERE NOT EXISTS (SELECT 1 FROM ${comillas(t.nombre)} x WHERE ${igualPorContenido(t)})`,
      )
      .bind(JSON.stringify(parte))
      .all<{ i: number }>();
    for (const r of results) malas.push(llaveFila(t, parte[Number(r.i)]!));
  }
  return malas;
}

/**
 * C-MARCAS-VIAJAN-CON-LA-CUENTA (25 dic 2026) — Venezuela. La bitácora del equipo se queda en la base
 * que la escribió, pero unas pocas anotaciones son además una MARCA que el código vuelve a leer en la
 * base de la cuenta: «a esta persona la mira una persona, no el robot», «esta constancia ya se usó para
 * un fondo», «este traspaso ya se devolvió». Sin copiarlas, al mudar un estado el robot volvía a decidir
 * solo a quien el equipo corrigió y una constancia vieja se podía usar otra vez.
 */
export const MARCAS_DE_BITACORA: readonly string[] = [
  'kyc.corrige_robot',
  'agente.fondo_bs.fondo',
  'agente.fondo_bs.pedir_firma',
  'conductor.devolver_a_ganancias',
];

type Marca = {
  actor_id: string;
  accion: string;
  objeto: string;
  antes_json: string | null;
  despues_json: string | null;
  creado_en: string;
};

/** Copia al destino las marcas de las cuentas mudadas que todavía no tiene. Repetirla no duplica. */
export async function copiarMarcasDeBitacora(
  origen: D1Database,
  destino: D1Database,
  cuentas: string[],
  /**
   * En la ida: la copia queda anotada como reflejo en el estado, para que una reversión no la devuelva
   * a la central como si fuera una anotación nueva (la central ya tiene la suya).
   */
  comoReflejo = false,
): Promise<number> {
  const acciones = JSON.stringify(MARCAS_DE_BITACORA);
  let copiadas = 0;
  for (let i = 0; i < cuentas.length; i += 200) {
    const parte = JSON.stringify(cuentas.slice(i, i + 200));
    const { results: marcas } = await origen
      .prepare(
        `SELECT a.actor_id, a.accion, a.objeto, a.antes_json, a.despues_json, a.creado_en
           FROM auditoria_admin a, json_each(?1) c
          WHERE a.accion IN (SELECT value FROM json_each(?2))
            AND (a.objeto = 'usuario:' || c.value OR a.objeto = 'agente:' || c.value
                 OR a.objeto LIKE c.value || ':%')
          ORDER BY a.id`,
      )
      .bind(parte, acciones)
      .all<Marca>();
    if (!marcas.length) continue;
    // Quien la firmó tiene que existir en el destino (la bitácora lo nombra): viaja como reflejo.
    const tablas = await leerTablas(origen);
    const usuarios = tablas.get('usuarios');
    const actores = [...new Set(marcas.map((m) => m.actor_id))];
    if (usuarios)
      await escribirFilas(destino, usuarios, await leerFilas(origen, usuarios, actores), true);
    const r = await destino
      .prepare(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json, creado_en)
         SELECT json_extract(value, '$.actor_id'), json_extract(value, '$.accion'),
                json_extract(value, '$.objeto'), json_extract(value, '$.antes_json'),
                json_extract(value, '$.despues_json'), json_extract(value, '$.creado_en')
           FROM json_each(?) m
          WHERE NOT EXISTS (SELECT 1 FROM auditoria_admin x
                             WHERE x.accion = json_extract(m.value, '$.accion')
                               AND x.objeto = json_extract(m.value, '$.objeto')
                               AND x.creado_en = json_extract(m.value, '$.creado_en'))
         RETURNING id`,
      )
      .bind(JSON.stringify(marcas))
      .all<{ id: number }>();
    if (comoReflejo && r.results.length)
      await destino
        .prepare(
          "INSERT OR IGNORE INTO filas_reflejo (tabla, llave) SELECT 'auditoria_admin', value FROM json_each(?)",
        )
        .bind(JSON.stringify(r.results.map((x) => String(x.id))))
        .run();
    copiadas += r.results.length;
  }
  return copiadas;
}

/**
 * C-CASOS-DE-DINERO-VIAJAN (25 dic 2026) — Venezuela. Los casos de la bandeja de dinero salen de los
 * datos (pedido, incidencia, disputa, recarga) y su seguimiento (estado, responsable, notas) se guarda
 * aparte, con la clave «tipo:id». En la ida ese seguimiento viaja con las filas mudadas; las notas quedan
 * como reflejo (la central ya tiene las suyas) y el estado vuelve solo en la reversión.
 */
export const TABLAS_CON_CASO_DE_DINERO = ['pedidos', 'incidencias_dinero', 'disputas', 'recargas'];

export async function copiarCasosDeDinero(
  origen: D1Database,
  destino: D1Database,
  mudar: Plan['mudar'],
): Promise<number> {
  const ids = TABLAS_CON_CASO_DE_DINERO.flatMap((t) => campo(mudar, t) ?? []);
  const tablas = await leerTablas(origen);
  const usuarios = tablas.get('usuarios');
  let copiados = 0;
  for (let i = 0; i < ids.length; i += 500) {
    const parte = JSON.stringify(ids.slice(i, i + 500));
    const mios = "substr(clave, instr(clave, ':') + 1) IN (SELECT value FROM json_each(?))";
    const [casos, notas] = await Promise.all([
      origen
        .prepare(
          `SELECT clave, estado, responsable_id, actualizado_en FROM casos_dinero WHERE ${mios}`,
        )
        .bind(parte)
        .all<Record<string, unknown>>(),
      origen
        .prepare(
          `SELECT clave, accion, nota, autor_id, idempotencia, creado_en FROM casos_dinero_historial WHERE ${mios} ORDER BY id`,
        )
        .bind(parte)
        .all<Record<string, unknown>>(),
    ]);
    if (!casos.results.length && !notas.results.length) continue;
    const personas = [
      ...new Set(
        [
          ...casos.results.map((c) => c.responsable_id),
          ...notas.results.map((n) => n.autor_id),
        ].filter((x): x is string => typeof x === 'string' && x.length > 0),
      ),
    ];
    if (usuarios && personas.length)
      await escribirFilas(destino, usuarios, await leerFilas(origen, usuarios, personas), true);
    if (casos.results.length)
      await destino
        .prepare(
          `INSERT INTO casos_dinero (clave, estado, responsable_id, actualizado_en)
           SELECT json_extract(value, '$.clave'), json_extract(value, '$.estado'),
                  json_extract(value, '$.responsable_id'), json_extract(value, '$.actualizado_en')
             FROM json_each(?) WHERE true
           ON CONFLICT(clave) DO NOTHING`,
        )
        .bind(JSON.stringify(casos.results))
        .run();
    if (notas.results.length) {
      const r = await destino
        .prepare(
          `INSERT INTO casos_dinero_historial (clave, accion, nota, autor_id, idempotencia, creado_en)
           SELECT json_extract(value, '$.clave'), json_extract(value, '$.accion'), json_extract(value, '$.nota'),
                  json_extract(value, '$.autor_id'), json_extract(value, '$.idempotencia'), json_extract(value, '$.creado_en')
             FROM json_each(?) WHERE true
           ON CONFLICT(idempotencia) DO NOTHING
           RETURNING id`,
        )
        .bind(JSON.stringify(notas.results))
        .all<{ id: number }>();
      if (r.results.length)
        await destino
          .prepare(
            "INSERT OR IGNORE INTO filas_reflejo (tabla, llave) SELECT 'casos_dinero_historial', value FROM json_each(?)",
          )
          .bind(JSON.stringify(r.results.map((x) => String(x.id))))
          .run();
    }
    copiados += casos.results.length;
  }
  return copiados;
}

/** Huella de cada fila (llave → texto) para comparar las dos bases fila por fila. */
export async function huellas(db: D1Database, t: Tabla, llaves: string[], sinClave = false) {
  const cols = t.columnas.filter(
    (c) => !(sinClave && t.nombre === 'usuarios' && c === 'clave_hash'),
  );
  const llave =
    t.llave.length === 1
      ? t.llave[0] === 'rowid'
        ? 'rowid'
        : comillas(t.llave[0]!)
      : `json_array(${t.llave.map(comillas).join(', ')})`;
  const r = await db
    .prepare(
      `SELECT CAST(${llave} AS TEXT) AS k, json_array(${cols.map((c) => `typeof(${comillas(c)}), ${comillas(c)}`).join(', ')}) AS h
         FROM ${comillas(t.nombre)} WHERE ${dondeLlaves(t)}`,
    )
    .bind(valorLlaves(t, llaves))
    .all<{ k: string; h: string }>();
  return new Map(r.results.map((x) => [x.k, x.h]));
}

/** Compara unas filas en las dos bases: devuelve las llaves que faltan o difieren. */
export async function compararFilas(
  origen: D1Database,
  destino: D1Database,
  t: Tabla,
  llaves: string[],
  reflejo = false,
) {
  const [a, b] = await Promise.all([
    huellas(origen, t, llaves, reflejo),
    huellas(destino, t, llaves, reflejo),
  ]);
  const malas: string[] = [];
  for (const [k, h] of a) if (b.get(k) !== h && !(reflejo && b.has(k))) malas.push(k);
  return malas;
}

/**
 * Saldos del libro de un grupo de cuentas, para comprobar que la mudanza no movió un céntimo:
 * suma por cuenta y moneda de cada libro de dinero.
 */
export const LIBROS_DE_DINERO: ReadonlyArray<{
  tabla: string;
  cuenta: string;
  moneda?: string;
  /** C-LIBRO-DEL-GERENTE-SE-COMPARA: de qué tabla son los ids de `cuenta` (si no dice, de usuarios). */
  duenos?: string;
}> = [
  { tabla: 'libro', cuenta: 'cuenta_id', moneda: 'moneda' },
  { tabla: 'movimientos', cuenta: 'usuario_id' },
  { tabla: 'saldo_cliente_movimientos', cuenta: 'cliente_id', moneda: 'moneda' },
  { tabla: 'agente_libro', cuenta: 'agente_id', duenos: 'agentes' },
  { tabla: 'promo_gerente_libro', cuenta: 'persona_id', moneda: 'moneda' },
];

const duenosDelLibro = (mudar: Plan['mudar'], l: { duenos?: string }) =>
  JSON.stringify(campo(mudar, l.duenos ?? 'usuarios') ?? []);

export async function saldos(db: D1Database, mudar: Plan['mudar']) {
  const total = new Map<string, number>();
  for (const l of LIBROS_DE_DINERO) {
    const r = await db
      .prepare(
        `SELECT ${comillas(l.cuenta)} AS c, ${l.moneda ? comillas(l.moneda) : "''"} AS m, SUM(monto) AS s, COUNT(*) AS n
           FROM ${comillas(l.tabla)} WHERE ${comillas(l.cuenta)} IN (SELECT value FROM json_each(?)) GROUP BY 1, 2`,
      )
      .bind(duenosDelLibro(mudar, l))
      .all<{ c: string; m: string; s: number; n: number }>();
    if (!r.success || !Array.isArray(r.results)) throw new Error('Lectura de libro incompleta');
    for (const x of r.results) {
      if (!Number.isSafeInteger(x.s) || !Number.isSafeInteger(x.n))
        throw new Error('Libro inválido');
      total.set(JSON.stringify([l.tabla, x.c, x.m, x.n]), x.s);
    }
  }
  return total;
}

async function librosCoinciden(origen: D1Database, destino: D1Database, mudar: Plan['mudar']) {
  const [s1, s2] = await Promise.all([saldos(origen, mudar), saldos(destino, mudar)]);
  if (s1.size !== s2.size || ![...s1].every(([k, v]) => s2.get(k) === v)) return false;
  // Igual saldo y cantidad no garantizan los mismos asientos. Leer páginas
  // acotadas en orden de clave y rechazar también columnas que difieran.
  for (const l of LIBROS_DE_DINERO) {
    const ids = duenosDelLibro(mudar, l);
    let cursor: string | null = null;
    const pagina = async (db: D1Database) => {
      const r = await db
        .prepare(
          `SELECT * FROM ${comillas(l.tabla)} WHERE ${comillas(l.cuenta)} IN (SELECT value FROM json_each(?1))
         AND (?2 IS NULL OR id > ?2) ORDER BY id LIMIT 100`,
        )
        .bind(ids, cursor)
        .all<Record<string, unknown>>();
      if (!r.success || !Array.isArray(r.results))
        throw new Error('Lectura de asientos incompleta');
      return r.results;
    };
    for (;;) {
      const [a, b] = await Promise.all([pagina(origen), pagina(destino)]);
      if (a.length !== b.length) return false;
      for (const [i, fila] of a.entries()) {
        const otra = b.at(i);
        const valores = new Map(Object.entries(otra ?? {}));
        if (
          !otra ||
          typeof fila.id !== 'string' ||
          !fila.id ||
          Object.keys(fila).length !== Object.keys(otra).length ||
          !Object.entries(fila).every(([k, v]) => valores.has(k) && valores.get(k) === v)
        )
          return false;
      }
      if (a.length < 100) break;
      cursor = a.at(-1)!.id as string;
    }
  }
  return true;
}

/** Quita del origen las filas mudadas (hijos primero), en una transacción por tanda y sin disparadores. */
/** C-DINERO-SIGUE-A-LA-CUENTA: dinero de una base a nombre de cuentas que allí son solo reflejo. */
export async function dineroAjeno(db: D1Database): Promise<Record<string, number>> {
  // Solo las tablas que existen en esa base (una base vieja puede no tener alguna todavía).
  const { results } = await db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all<{ name: string }>();
  const hay = new Set(results.map((x) => x.name));
  const tablas = [...DINERO_DE_LA_CUENTA].filter(([t]) => hay.has(t));
  const ajeno: Record<string, number> = {};
  if (!tablas.length || !hay.has('usuarios')) return ajeno;
  const r = await db.batch(
    tablas.map(([tabla, cuenta]) =>
      db.prepare(
        `SELECT COUNT(*) AS n FROM ${comillas(tabla)}
          WHERE ${comillas(cuenta)} IN (SELECT id FROM usuarios WHERE clave_hash = '!reflejo')`,
      ),
    ),
  );
  tablas.forEach(([tabla], i) => {
    const n = Number((r.at(i)?.results?.[0] as { n?: number } | undefined)?.n ?? 0);
    if (n) Reflect.set(ajeno, tabla, n);
  });
  return ajeno;
}

/**
 * C-RETIRADA-SIN-BARRIDOS (1 ene 2027): al borrar una cuenta o un pedido, SQLite busca en cada tabla hija
 * quién la nombra; si esa columna no tiene índice, recorre la tabla entera por CADA fila borrada. En el
 * ensayo de Carabobo fueron cientos de millones de filas y la central rechazó a todo el país a ratos,
 * casi dos minutos. Estos índices existen solo mientras dura la retirada.
 */
const PREFIJO_RETIRADA = 'mudanza_retirada_';
/** Una tabla hija con menos filas que esto se recorre sin que se note. */
export const FILAS_SIN_INDICE = 200;

/** Las llaves foráneas sin índice de tablas con filas suficientes para frenar la base. */
export async function relacionesSinIndice(
  db: D1Database,
  tablas: Map<string, Tabla>,
): Promise<{ tabla: string; columna: string }[]> {
  const nombres = [...tablas.keys()];
  const info = await db.batch<Record<string, unknown>>(
    nombres.flatMap((n) => [
      db.prepare(
        `SELECT DISTINCT "from" AS c FROM pragma_foreign_key_list('${n}') WHERE "from" NOT IN (
           SELECT x.name FROM pragma_index_list('${n}') i, pragma_index_info(i.name) x
            WHERE x.seqno = 0 AND i.partial = 0 AND x.name IS NOT NULL)`,
      ),
      db.prepare(`SELECT 1 AS hay FROM ${comillas(n)} LIMIT 1 OFFSET ${FILAS_SIN_INDICE - 1}`),
    ]),
  );
  return nombres.flatMap((tabla, i) =>
    info.at(i * 2 + 1)?.results.length
      ? (info.at(i * 2)?.results ?? []).map((r) => ({ tabla, columna: String(r.c) }))
      : [],
  );
}

async function ponerIndicesDeRetirada(db: D1Database, tablas: Map<string, Tabla>) {
  for (const { tabla, columna } of await relacionesSinIndice(db, tablas))
    await db
      .prepare(
        `CREATE INDEX IF NOT EXISTS ${comillas(`${PREFIJO_RETIRADA}${tabla}_${columna}`)} ON ${comillas(tabla)} (${comillas(columna)})`,
      )
      .run();
}

async function quitarIndicesDeRetirada(db: D1Database) {
  const { results } = await db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND substr(name, 1, ?) = ?")
    .bind(PREFIJO_RETIRADA.length, PREFIJO_RETIRADA)
    .all<{ name: string }>();
  for (const { name } of results) await db.prepare(`DROP INDEX IF EXISTS ${comillas(name)}`).run();
}

export async function quitarFilas(origen: D1Database, t: Tabla, llaves: string[]) {
  if (!llaves.length) return 0;
  const disp = await disparadores(origen);
  const sentencias: D1PreparedStatement[] = [origen.prepare('PRAGMA defer_foreign_keys = on')];
  for (const d of disp)
    sentencias.push(origen.prepare(`DROP TRIGGER IF EXISTS ${comillas(d.name)}`));
  for (let i = 0; i < llaves.length; i += 500)
    sentencias.push(
      origen
        .prepare(`DELETE FROM ${comillas(t.nombre)} WHERE ${dondeLlaves(t)}`)
        .bind(valorLlaves(t, llaves.slice(i, i + 500))),
    );
  for (const d of disp) sentencias.push(origen.prepare(d.sql));
  const r = await origen.batch(sentencias);
  return r.reduce(
    (n, x, i) =>
      n +
      (i > disp.length && i <= sentencias.length - disp.length - 1 ? (x.meta?.changes ?? 0) : 0),
    0,
  );
}

// ─────────────────────────────── El conductor, paso a paso ───────────────────────────────

/**
 * Pasos de una mudanza. La ida (la central → el estado) va en dos vueltas:
 *  1. `plan` → `copiar` → `verificar`: la copia en caliente, sin que nadie lo note (la celda aún está
 *     apagada). Se puede repetir: escribe con «insertar o poner al día».
 *  2. Se anota el directorio (`directorio`), se ENCIENDE el estado en la variable y se republica.
 *  3. `plan` otra vez → `copiar` → `verificar` (lo que pasó mientras tanto) → `sesiones` (las cuentas
 *     mudadas vuelven a entrar una vez, ya en su estado) → `quitar` (salen de la central; lo que otra
 *     fila de la central nombra queda allí como reflejo).
 * La vuelta (el estado → la central) es la misma copia al revés, seguida de `directorio` (borra sus
 * filas) y de apagar el estado en la variable.
 */
export type Paso = 'plan' | 'copiar' | 'verificar' | 'directorio' | 'sesiones' | 'quitar';
export type Sentido = 'ida' | 'vuelta';

export type Avance = {
  celda: Celda;
  sentido: Sentido;
  paso: Paso;
  /** Índice de la tabla en `plan.orden` por la que va el paso, y la fila dentro de ella. */
  tabla: number;
  desde: number;
  hecho: boolean;
  cuentas: Record<string, number>;
  /** Filas que no quedaron iguales (tabla → llaves). Vacío = todo igual. */
  diferencias: Record<string, string[]>;
  saldosIguales?: boolean;
  directorioListo?: boolean;
  sesionesListas?: boolean;
  // Referencia persistida durante la verificación. El plan y el cursor determinan
  // las llaves que ya debieron salir. Nunca guardar importes ni filas en el avance.
  controlLibros?: string;
  /**
   * C-DINERO-SIGUE-A-LA-CUENTA: filas de dinero que quedaron en el destino a nombre de una cuenta que
   * allí es solo un reflejo (vive en otra base). Tiene que ser cero: si no, ese saldo quedó partido.
   */
  dineroAjeno?: Record<string, number>;
  plan?: Plan;
};

/** Filas que caben en un paso (lecturas y escrituras de una invocación, lejos del tope de mil). */
// Ensayo de retirada parcial. Una caída entre el borrado y el guardado de
// avance deja una divergencia: exigir conciliación, jamás inferir éxito.
// No sustituye la exclusión de escritores de ambas bases durante el corte.
async function controlRetirada(
  origen: D1Database,
  destino: D1Database,
  tablas: Map<string, Tabla>,
  plan: Plan,
  a: Avance,
) {
  const fallar = () => new Error('Conciliar los libros antes de retirar más filas');
  const orden = [...plan.orden].reverse();
  const referencias: string[] = [];
  for (const libro of LIBROS_DE_DINERO) {
    const { tabla, cuenta } = libro;
    const t = tablas.get(tabla);
    if (!t) throw fallar();
    const claves = campo(plan.mudar, tabla) ?? [];
    const indice = orden.indexOf(tabla);
    if (claves.length && indice < 0) throw fallar();
    const procesadas =
      a.paso !== 'quitar' ? 0 : indice < a.tabla ? claves.length : indice === a.tabla ? a.desde : 0;
    const reflejos = new Set(campo(plan.quedanComoReflejo, tabla) ?? []);
    const retiradas = new Set(claves.slice(0, procesadas).filter((k) => !reflejos.has(k)));
    const cuentas = duenosDelLibro(plan.mudar, libro);
    // Detectar también movimientos nuevos que no figuran en las llaves del plan. C-VUELTA-CON-COMISIONES:
    // y contar los asientos del plan que no son de una cuenta (la comisión de Divoox en cada viaje).
    const contar = async (db: D1Database) =>
      db
        .prepare(
          `SELECT COUNT(*) n FROM ${comillas(tabla)}
            WHERE ${comillas(cuenta)} IN (SELECT value FROM json_each(?)) OR ${dondeLlaves(t)}`,
        )
        .bind(cuentas, valorLlaves(t, claves))
        .first<number>('n');
    // En la vuelta regresa TODO lo propio del estado: un asiento que no esté en el plan se quedaría allá.
    if (a.sentido === 'vuelta' && a.paso === 'verificar') {
      const fuera = await origen
        .prepare(
          `SELECT COUNT(*) n FROM ${comillas(tabla)} WHERE NOT (${dondeLlaves(t)})
              AND id NOT IN (SELECT llave FROM filas_reflejo WHERE tabla = ?)`,
        )
        .bind(valorLlaves(t, claves), tabla)
        .first<number>('n');
      if (fuera !== 0) throw fallar();
    }
    const [n, m] = await Promise.all([contar(origen), contar(destino)]);
    if (n === null || m === null || n + retiradas.size !== m || m !== claves.length) throw fallar();
    for (let i = 0; i < claves.length; i += 100) {
      const lote = claves.slice(i, i + 100);
      const [antes, despues] = await Promise.all([
        huellas(origen, t, lote),
        huellas(destino, t, lote),
      ]);
      if (despues.size !== lote.length) throw fallar();
      for (const k of lote) {
        if (!despues.has(k) || (retiradas.has(k) ? antes.has(k) : antes.get(k) !== despues.get(k)))
          throw fallar();
      }
      referencias.push(
        await sha256(JSON.stringify([tabla, i, lote.map((k) => [k, despues.get(k)])])),
      );
    }
  }
  const control = await sha256(JSON.stringify(referencias));
  if (a.paso === 'quitar' && control !== a.controlLibros) throw fallar();
  return control;
}

const FILAS_POR_PASO = 2000;

const llaveAvance = (celda: Celda, sentido: Sentido) => `mudanzas/${celda}-${sentido}.json`;

export async function leerAvance(
  almacen: R2Bucket,
  celda: Celda,
  sentido: Sentido,
): Promise<Avance | null> {
  const o = await almacen.get(llaveAvance(celda, sentido));
  return o ? (JSON.parse(new TextDecoder().decode(await o.arrayBuffer())) as Avance) : null;
}
async function guardarAvance(almacen: R2Bucket, a: Avance) {
  await almacen.put(llaveAvance(a.celda, a.sentido), JSON.stringify(a));
}

/** Las columnas de una tabla que existen en las dos bases (en el orden del origen). */
async function columnasComunes(origen: D1Database, destino: D1Database, tabla: string) {
  const leer = async (db: D1Database) =>
    (
      await db.prepare(`SELECT name FROM pragma_table_info(?)`).bind(tabla).all<{ name: string }>()
    ).results.map((r) => r.name);
  const [a, b] = await Promise.all([leer(origen), leer(destino)]);
  return a.filter((c) => b.includes(c) && /^[a-z_0-9]+$/.test(c));
}

/** Corre UN paso corto y devuelve el avance (el guion de la Mac llama hasta que `hecho`). */
export async function pasoDeMudanza(
  bases: { central: D1Database; celda: D1Database },
  almacen: R2Bucket,
  celda: Celda,
  sentido: Sentido,
  paso: Paso,
): Promise<Avance> {
  // Las dos bases con su esquema al día. Una base de estado recién creada llega VACÍA (la plataforma
  // corre schema.sql solo en la principal): primero recibe la estructura exacta de la central
  // (C-ESQUEMA-POR-BASE) y después las columnas que falten.
  await asegurarEsquema(bases.central, null, 'DB');
  await copiarEsquemaDeLaCentral(bases.central, bases.celda, ['table']);
  await asegurarEsquema(bases.celda, null, celda);
  await copiarEsquemaDeLaCentral(bases.central, bases.celda, ['index', 'trigger']);
  const origen = sentido === 'ida' ? bases.central : bases.celda;
  const destino = sentido === 'ida' ? bases.celda : bases.central;
  const previo = await leerAvance(almacen, celda, sentido);

  if (paso === 'plan') {
    // Antes que nada, el estado recibe lo global (zonas, tarifas, catálogos): lo que se copie lo nombra.
    if (sentido === 'ida') await replicarGlobales(bases.central, bases.celda);
    // C-CONFIG-CON-DESTINO: y las marcas de lo que ya se hizo una sola vez, antes que las cuentas.
    if (sentido === 'ida') await copiarMarcasDeConfig(bases.central, bases.celda);
    // C-NUMERACION-POR-ESTADO: el estado numera en su ventana desde antes de recibir la primera fila.
    if (sentido === 'ida') await reservarNumeracion(bases.central, bases.celda, celda);
    const plan = await planDeMudanza(origen, celda, sentido);
    const a: Avance = {
      celda,
      sentido,
      paso,
      tabla: 0,
      desde: 0,
      hecho: true,
      cuentas: Object.fromEntries(Object.entries(plan.mudar).map(([n, l]) => [n, l.length])),
      diferencias: {},
      plan,
    };
    await guardarAvance(almacen, a);
    return a;
  }
  if (!previo?.plan) throw new Error('Primero el plan de esta mudanza.');
  // No confiar solo en el cliente de administración, incluso al reanudar.
  if (paso === 'directorio' || paso === 'sesiones' || paso === 'quitar') {
    if (
      !['verificar', 'directorio', 'sesiones', 'quitar'].includes(previo.paso) ||
      (!previo.hecho && previo.paso !== paso) ||
      !previo.diferencias ||
      Object.keys(previo.diferencias).length ||
      previo.saldosIguales !== true ||
      !previo.dineroAjeno ||
      Object.keys(previo.dineroAjeno).length
    )
      throw new Error('Falta una verificación completa y sin diferencias.');
  }
  // Una nueva verificación al final no sustituye el traslado de sesiones.
  if ((paso === 'sesiones' || paso === 'quitar') && !previo.directorioListo)
    throw new Error('Falta trasladar el directorio.');
  if (paso === 'quitar' && !previo.sesionesListas) throw new Error('Falta trasladar las sesiones.');
  if (paso === 'quitar' && previo.paso === 'quitar' && previo.hecho) return previo;
  const plan = previo.plan;
  // Antes de cada transición, salvo que ya se haya retirado parte del origen.
  if (
    (paso === 'directorio' || paso === 'sesiones' || paso === 'quitar') &&
    !(previo.paso === 'quitar' && paso === 'quitar' && !previo.hecho) &&
    !(await librosCoinciden(origen, destino, plan.mudar))
  )
    throw new Error('Cambios en los libros desde la verificación');
  const a: Avance =
    previo.paso === paso && !previo.hecho
      ? previo
      : {
          ...previo,
          paso,
          tabla: 0,
          desde: 0,
          hecho: false,
          diferencias: paso === 'verificar' ? {} : previo.diferencias,
        };
  if (paso === 'copiar') {
    delete a.directorioListo;
    delete a.sesionesListas;
  }
  if (paso === 'copiar' || paso === 'verificar') {
    delete a.controlLibros;
    delete a.saldosIguales;
    delete a.dineroAjeno;
  }
  const tablas = await leerTablas(origen);
  const tablasDestino =
    paso === 'copiar' || paso === 'verificar' ? await leerTablas(destino) : tablas;

  if (paso === 'directorio') {
    const cuentas = plan.mudar.usuarios ?? [];
    if (sentido === 'vuelta') {
      await bases.central
        .prepare(
          'DELETE FROM directorio_cuentas WHERE celda = ? AND usuario_id IN (SELECT value FROM json_each(?))',
        )
        .bind(celda, JSON.stringify(cuentas))
        .run();
    } else {
      for (let i = 0; i < cuentas.length; i += 500)
        await bases.central
          .prepare(
            `INSERT INTO directorio_cuentas (usuario_id, celda, correo, telefono)
               SELECT id, ?, correo, telefono FROM usuarios WHERE id IN (SELECT value FROM json_each(?))
                 AND clave_hash <> '!reflejo'
             ON CONFLICT(usuario_id) DO UPDATE SET celda = excluded.celda, correo = excluded.correo,
               telefono = excluded.telefono`,
          )
          .bind(celda, JSON.stringify(cuentas.slice(i, i + 500)))
          .run();
    }
    // C-NUMERACION-POR-ESTADO: en la ida, el contador del estado queda en su ventana después de copiar
    // (las filas copiadas traen números bajos, de la central). En la vuelta sube la generación.
    if (sentido === 'ida') await reservarNumeracion(bases.central, bases.celda, celda);
    else
      await bases.central
        .prepare(
          `INSERT INTO config (clave, valor) VALUES (?1, '1')
           ON CONFLICT(clave) DO UPDATE SET valor = CAST(CAST(valor AS INTEGER) + 1 AS TEXT), actualizado_en = datetime('now')`,
        )
        .bind(CLAVE_GENERACION)
        .run();
    // C-MARCAS-VIAJAN-CON-LA-CUENTA: en los dos sentidos, antes de que el destino atienda a nadie.
    await copiarMarcasDeBitacora(origen, destino, cuentas, sentido === 'ida');
    // C-CONFIG-CON-DESTINO: los ajustes de una fila mudada van con ella (en las dos direcciones).
    await copiarConfigDeFilas(origen, destino, new Set(Object.values(plan.mudar).flat()));
    // C-CASOS-DE-DINERO-VIAJAN: el seguimiento de cada caso llega antes de que el estado atienda.
    if (sentido === 'ida' && a.plan) await copiarCasosDeDinero(origen, destino, a.plan.mudar);
    a.directorioListo = true;
    delete a.sesionesListas;
    a.hecho = true;
    await guardarAvance(almacen, a);
    return a;
  }

  if (paso === 'sesiones') {
    // C-SESION-VIAJA-CON-LA-CUENTA: la sesión abierta de cada cuenta mudada pasa al destino, y la
    // central anota a qué estado va su token viejo (sin prefijo): nadie tiene que volver a entrar por la
    // mudanza. Las del origen se borran al final de «quitar», cuando la entrada ya conoce el camino.
    const cuentas = plan.mudar.usuarios ?? [];
    const comun = await columnasComunes(origen, destino, 'sesiones');
    let n = 0;
    for (let i = 0; i < cuentas.length; i += 200) {
      const lote = JSON.stringify(cuentas.slice(i, i + 200));
      const { results } = await origen
        .prepare(
          `SELECT ${comun.map((c) => `"${c}"`).join(', ')} FROM sesiones WHERE usuario_id IN (SELECT value FROM json_each(?))`,
        )
        .bind(lote)
        .all<Record<string, unknown>>();
      const filas = results ?? [];
      if (!filas.length) continue;
      await destino.batch(
        filas.map((f) =>
          destino
            .prepare(
              `INSERT OR REPLACE INTO sesiones (${comun.map((c) => `"${c}"`).join(', ')}) VALUES (${comun.map(() => '?').join(', ')})`,
            )
            .bind(...comun.map((c) => (Reflect.get(f, c) as unknown) ?? null)),
        ),
      );
      const ids = JSON.stringify(filas.map((f) => String(f.id)));
      await (
        sentido === 'ida'
          ? bases.central
              .prepare(
                `INSERT OR REPLACE INTO sesiones_en_celda (id, celda) SELECT value, ? FROM json_each(?)`,
              )
              .bind(celda, ids)
          : bases.central
              .prepare('DELETE FROM sesiones_en_celda WHERE id IN (SELECT value FROM json_each(?))')
              .bind(ids)
      ).run();
      n += filas.length;
    }
    // C-COLAS-DE-TODOS-LOS-ESTADOS: también la sesión abierta del panel de cada Gerente mudado (y de su
    // Gerente de Operaciones): su huella es la misma que la de cualquier sesión.
    const delGerente = plan.mudar.agentes_sesiones ?? [];
    for (let i = 0; i < delGerente.length; i += 200) {
      const lote = delGerente.slice(i, i + 200);
      const ids = JSON.stringify(lote);
      await (
        sentido === 'ida'
          ? bases.central
              .prepare(
                `INSERT OR REPLACE INTO sesiones_en_celda (id, celda) SELECT value, ? FROM json_each(?)`,
              )
              .bind(celda, ids)
          : bases.central
              .prepare('DELETE FROM sesiones_en_celda WHERE id IN (SELECT value FROM json_each(?))')
              .bind(ids)
      ).run();
      n += lote.length;
    }
    if (sentido === 'vuelta')
      await bases.central
        .prepare('DELETE FROM sesiones_en_celda WHERE celda = ?')
        .bind(celda)
        .run();
    a.sesionesListas = true;
    a.cuentas = { ...a.cuentas, sesionesQueViajan: n };
    a.hecho = true;
    await guardarAvance(almacen, a);
    return a;
  }

  // Copiar y verificar van en el orden de las llaves; quitar, al revés (hijos primero).
  const orden = paso === 'quitar' ? [...plan.orden].reverse() : plan.orden;
  if (paso === 'quitar') await controlRetirada(origen, destino, tablas, plan, a);
  // C-SESION-VIAJA-CON-LA-CUENTA: al empezar «quitar», las sesiones del origen (ya copiadas al
  // destino y anotadas en la central en el paso «sesiones») se borran antes que sus cuentas.
  if (paso === 'quitar' && a.tabla === 0 && a.desde === 0) {
    await ponerIndicesDeRetirada(origen, tablas);
    const cuentas = plan.mudar.usuarios ?? [];
    for (let i = 0; i < cuentas.length; i += 500)
      await origen
        .prepare('DELETE FROM sesiones WHERE usuario_id IN (SELECT value FROM json_each(?))')
        .bind(JSON.stringify(cuentas.slice(i, i + 500)))
        .run();
  }
  // C-NUMERACION-POR-ESTADO: en la vuelta, las tablas numeradas sin contador vuelven por su contenido.
  const porContenido =
    sentido === 'vuelta' ? (await tablasNumeradas(origen)).sinContador : new Set<string>();
  let presupuesto = FILAS_POR_PASO;
  while (a.tabla < orden.length && presupuesto > 0) {
    const nombre = orden[a.tabla]!;
    const t = tablas.get(nombre);
    const td = tablasDestino.get(nombre);
    const reflejos = campo(plan.reflejos, nombre) ?? [];
    const mudar = campo(plan.mudar, nombre) ?? [];
    // Primero los reflejos de la tabla y después sus filas propias, en una sola lista.
    const todas: [string, boolean][] = [
      ...(paso === 'quitar' ? [] : reflejos.map((k) => [k, true] as [string, boolean])),
      ...mudar.map((k) => [k, false] as [string, boolean]),
    ];
    if (!t || !todas.length || ((paso === 'copiar' || paso === 'verificar') && !td)) {
      if (paso !== 'quitar' && !td && todas.length)
        Reflect.set(a.diferencias, nombre, ['(la tabla no existe en el destino)']);
      a.tabla++;
      a.desde = 0;
      continue;
    }
    const parte = todas.slice(a.desde, a.desde + Math.min(presupuesto, 500));
    const propias = parte.filter(([, r]) => !r).map(([k]) => k);
    const ajenas = parte.filter(([, r]) => r).map(([k]) => k);
    // Solo las columnas que existen en las dos bases.
    const comun: Tabla = td
      ? { ...t, columnas: t.columnas.filter((c) => td.columnas.includes(c)) }
      : t;
    if (paso === 'copiar') {
      if (ajenas.length) {
        await escribirFilas(destino, comun, await leerFilas(origen, comun, ajenas), true);
        await destino
          .prepare(
            `INSERT OR IGNORE INTO filas_reflejo (tabla, llave) SELECT ?, value FROM json_each(?)`,
          )
          .bind(nombre, JSON.stringify(ajenas))
          .run();
      }
      if (propias.length && porContenido.has(nombre)) {
        await escribirPorContenido(destino, comun, await leerFilas(origen, comun, propias));
      } else if (propias.length) {
        await escribirFilas(destino, comun, await leerFilas(origen, comun, propias), false);
        // En la vuelta, una fila que en la central era reflejo vuelve a ser propia.
        await destino
          .prepare(
            'DELETE FROM filas_reflejo WHERE tabla = ? AND llave IN (SELECT value FROM json_each(?))',
          )
          .bind(nombre, JSON.stringify(propias))
          .run()
          .catch(() => undefined);
      }
    } else if (paso === 'verificar') {
      const malas = [
        ...(propias.length
          ? porContenido.has(nombre)
            ? await faltanPorContenido(origen, destino, comun, propias)
            : await compararFilas(origen, destino, comun, propias, false)
          : []),
        ...(ajenas.length ? await compararFilas(origen, destino, comun, ajenas, true) : []),
      ];
      if (malas.length)
        Reflect.set(
          a.diferencias,
          nombre,
          [...(campo(a.diferencias, nombre) ?? []), ...malas].slice(0, 50),
        );
    } else if (paso === 'quitar') {
      const quedan = new Set(campo(plan.quedanComoReflejo, nombre) ?? []);
      const fuera = propias.filter((k) => !quedan.has(k));
      await quitarFilas(origen, t, fuera);
      const reflejar = propias.filter((k) => quedan.has(k));
      if (reflejar.length) {
        if (nombre === 'usuarios')
          await origen
            .prepare(
              `UPDATE usuarios SET ${Object.entries(COLUMNAS_DEL_REFLEJO)
                .map(([c, v]) => `${c} = ${v}`)
                .join(', ')} WHERE id IN (SELECT value FROM json_each(?))`,
            )
            .bind(JSON.stringify(reflejar))
            .run();
        await origen
          .prepare(
            'INSERT OR IGNORE INTO filas_reflejo (tabla, llave) SELECT ?, value FROM json_each(?)',
          )
          .bind(nombre, JSON.stringify(reflejar))
          .run();
      }
    }
    presupuesto -= parte.length;
    a.desde += parte.length;
    if (a.desde >= todas.length) {
      a.tabla++;
      a.desde = 0;
    }
  }
  if (a.tabla >= orden.length) {
    a.hecho = true;
    if (paso === 'verificar') {
      a.saldosIguales = await librosCoinciden(origen, destino, plan.mudar);
      a.dineroAjeno = await dineroAjeno(destino);
      if (
        a.saldosIguales &&
        !Object.keys(a.diferencias).length &&
        !Object.keys(a.dineroAjeno).length
      )
        a.controlLibros = await controlRetirada(origen, destino, tablas, plan, a);
    }
  }
  if (paso === 'quitar') await controlRetirada(origen, destino, tablas, plan, a);
  if (paso === 'quitar' && a.hecho) await quitarIndicesDeRetirada(origen);
  await guardarAvance(almacen, a);
  return a;
}
