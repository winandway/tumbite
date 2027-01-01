import { expect, it } from 'vitest';
import { DINERO_DE_LA_CUENTA } from './dineroDeLaCuenta';
import { asegurarEsquema } from './esquema';
import {
  COLUMNAS_DEL_EQUIPO,
  type Tabla,
  NO_SE_MUDAN,
  QUEDAN_EN_LA_CENTRAL,
  TABLAS_GLOBALES,
  leerTablas,
} from './mudanza';
import { crearBasePruebas } from './pruebas/d1';

/**
 * C-DINERO-CON-DUENO (1 ene 2027, antes de mudar Carabobo) — todos los países. Una tabla NUEVA con dinero
 * o con un id dice, antes de llegar a producción, a quién sigue cuando su estado se muda. Comprobado en
 * ROJO: los puntos del conductor y el regalo de campaña seguían a la ciudad y no a su cuenta.
 */
const DE_DINERO =
  /monto|saldo|centavos|premio|total|valor|importe|delta|comision|deuda|cobrado|pagado$|puntos$/;

/**
 * Revisadas una por una: no suman al saldo de una persona. Son el precio o el recibo de UN viaje o pedido
 * (van con él), lo del cargo de un Gerente o agente (va con su ciudad), o lo de un comercio o una empresa.
 * Lo que se suma por persona va en `DINERO_DE_LA_CUENTA`, nunca aquí.
 */
const SIGUE_A_SU_PRIMER_DUENO = new Set([
  'agente_cierres',
  'agente_fondos_por_firmar',
  'agente_libro',
  'agente_liquidaciones',
  'agentes',
  'aprobaciones_dinero',
  'bloqueos_identidad',
  'bonos_pedido',
  'cambios_viaje',
  'camiones_acuerdos',
  'canario_regalos',
  'cargas_saldo_restaurante',
  'cobros_efectivo',
  'cobros_viaje_revision',
  'codigos_recarga',
  'comprobantes',
  'cotizaciones_viaje',
  'cupones',
  'cupones_comida',
  'devoluciones',
  'devoluciones_ajuste',
  'dinero_manual',
  'disputas',
  'empresa_finanzas',
  'envios',
  'envios_persona',
  'espera_puntos',
  'espera_puntos_regla_viaje',
  'flex_cobros_ruta',
  'flota_altas',
  'flota_cortes',
  'fundador_conductores',
  'fundador_viajes',
  'ganancias_clientes_conductor',
  'gerente_fondo_bs',
  'gerente_liquidaciones',
  'gerente_partes_viaje',
  'gerente_porcentajes',
  'hitos_pedido',
  'importaciones',
  'incidencias_dinero',
  'inicios_viaje',
  'liquidaciones',
  'llegadas_viaje',
  'lotes_cupon_comida',
  'ofertas_operacion',
  'opciones',
  'operaciones_firmas',
  'pagos_comida',
  'pagos_local',
  'pagos_por_tiempo',
  'pedidos',
  'pedidos_anuncio',
  'pedidos_pago_movil',
  'pedidos_prueba',
  'pedidos_saldo_regalo',
  'platos',
  'postulaciones_gerente',
  'preferencias_internas',
  'promociones_restaurante',
  'propinas_extra',
  'recargas_empresa',
  'recargas_locales_empresa',
  'recargas_restaurante',
  'regalos_comercio_dados',
  'repartidores',
  'rewards_hitos',
  'saldo_bienvenidas',
  'tarjetas_regalo',
  'ventas_saldo_agente',
  'ventas_saldo_agente_anuladas',
  'ventas_saldo_comercio',
  'viajes',
  'viajes_efectivo',
  'viajes_pago_movil',
]);

/**
 * Revisadas: la fila ya sigue a otro dueño (su cuenta, su viaje, su pedido) y este id solo nombra a otra
 * que viaja con ese mismo dueño, un catálogo o un código de afuera. No decide a dónde va.
 */
const NO_ES_REFERENCIA = new Set<string>([
  'ajustes_pedido.plato_id',
  'ajustes_pedido.reemplazo_id',
  'antecedentes_checkr.invitacion_id',
  'antecedentes_checkr.reporte_id',
  'apelaciones_repartidor.unidad_id',
  'apertura_pendientes.destino_id',
  'asignaciones_internas.plantilla_id',
  'auditor_asuntos.ultimo_id',
  'avisos_generales_destinos.aviso_id',
  'avisos_masivos.plantilla_id',
  'avisos_recibos.aviso_id',
  'avisos_vencimiento.documento_id',
  'bloqueos_usuario.bloqueado_id',
  'calificaciones_platos.plato_id',
  'camila_adjuntos.mensaje_id',
  'camila_adjuntos.reporte_id',
  'camila_correos.message_id',
  'camila_medios.media_id',
  'camila_reportes_fallo.fallo_id',
  'camila_sin_respuesta.propuesta_id',
  'catalogo_origen.externo_id',
  'conexiones_comercio.tienda_externa_id',
  'correos_reenviados.comunicacion_id',
  'cotizaciones_viaje.origen_direccion_id',
  'cumplimientos.fuente_id',
  'devoluciones_ajuste.plato_id',
  'envios.cobro_conductor_id',
  'envios.cobro_ruta_id',
  'envios.punto_centro_id',
  'flex_avisos.ruta_id',
  'flex_eventos.evento_id',
  'flex_eventos.objeto_id',
  'flex_eventos.ruta_id',
  'flex_webhook_entregas.evento_id',
  'flota_altas.socio_id',
  'flota_cortes.socio_id',
  'flota_socio.socio_id',
  'gerente_partes_viaje.liquidacion_id',
  'gerente_partes_viaje.libro_id',
  'grupos_pedido.grupo_id',
  'incidencias_dinero.recarga_id',
  'invitaciones_lider.solicitud_id',
  'lecturas_papeles.doc_id',
  'lista_espera.lugar_id',
  'mediciones_fotos.medicion_id',
  'mediciones_fotos.lugar_id',
  'mediciones_lugar.lugar_id',
  'mediciones_tarea_lugares.lugar_id',
  'metas_bono_premios.meta_id',
  'one_frases.propuesta_id',
  'one_propuestas.cotizacion_id',
  'opciones.abre_grupo_id',
  'panico_avisos.emergencia_id',
  'pedidos.direccion_id',
  'pedidos.area_id',
  'pedidos_grupo_items.plato_id',
  'promo_vence_lotes.lote_id',
  'puntos_movimientos.libro_id',
  'recargas_pago_movil.venta_id',
  'regalos_comercio_dados.libro_id',
  'regalos_comercio_negados.otro_restaurante_id',
  'regalos_config.cumple_plato_id',
  'regalos_config.sellos_plato_id',
  'regalos_en_revision.uso_id',
  'repartidores.area_id',
  'reportes_contenido.objeto_id',
  'restaurantes.area_id',
  'retiros_pago_movil_cambios.retiro_id',
  'rutina_salidas.programado_id',
  'saldo_bienvenidas.lote_id',
  'saldo_cliente_consumos.lote_id',
  'soporte_medios_wa.media_id',
  'suscripciones_web.sesion_id',
  'tabulador_cargas.tarifa_antes_id',
  'tabulador_cargas.tarifa_nueva_id',
  'tabulador_propuestas.ruta_id',
  'ubicacion_cortes.sesion_id',
  'usuarios.lugar_id',
  'ventas_saldo_agente_anuladas.venta_id',
  'ventas_saldo_comercio.comercio_id',
  'verificacion_segunda_mirada.cara_id',
  'verificacion_segunda_mirada.doc_id',
  'viajes.cotizacion_id',
  'viajes.origen_direccion_id',
  'viajes.rutina_id',
  'viajes_programados.rutina_id',
  'whatsapp_en_curso.media_id',
  'whatsapp_en_curso.mensaje_id',
]);

const delEstado = async () => {
  const db = crearBasePruebas();
  await asegurarEsquema(db, null, 'DB');
  return [...(await leerTablas(db))].filter(
    ([n]: [string, Tabla]) =>
      !NO_SE_MUDAN.has(n) &&
      !TABLAS_GLOBALES.includes(n) &&
      !Object.hasOwn(QUEDAN_EN_LA_CENTRAL, n),
  );
};

it('cada tabla con dinero dice a quién sigue', async () => {
  const tablas = await delEstado();
  const conDinero = tablas
    .filter(([, t]) => t.columnas.some((c) => DE_DINERO.test(c) && !/_id$|_en$/.test(c)))
    .map(([n]) => n)
    .filter((n) => !DINERO_DE_LA_CUENTA.has(n));
  expect(conDinero.filter((n) => !SIGUE_A_SU_PRIMER_DUENO.has(n))).toEqual([]);
  expect([...SIGUE_A_SU_PRIMER_DUENO].filter((n) => !conDinero.includes(n))).toEqual([]);
  // Y ninguna de las que siguen a la cuenta se queda sin la columna de su cuenta.
  const porNombre = new Map(tablas);
  for (const [n, c] of DINERO_DE_LA_CUENTA)
    expect(
      porNombre.get(n)?.referencias.some((r) => r.columna === c && r.tabla === 'usuarios'),
      `${n}.${c}`,
    ).toBe(true);
});

it('cada columna «…_id» es una referencia que viaja o está declarada', async () => {
  const sueltas = (await delEstado()).flatMap(([n, t]) =>
    t.columnas
      .filter(
        (c) =>
          c.endsWith('_id') &&
          // La zona y el servicio son catálogo de todo el país; quién lo hizo no decide el dueño.
          !/^(zona|zona_base|zona_entrega|servicio|regla|operador)_id$/.test(c) &&
          !COLUMNAS_DEL_EQUIPO.test(c) &&
          !t.referencias.some((r) => r.columna === c),
      )
      .map((c) => `${n}.${c}`),
  );
  expect(sueltas.filter((x) => !NO_ES_REFERENCIA.has(x))).toEqual([]);
  expect([...NO_ES_REFERENCIA].filter((x) => !sueltas.includes(x))).toEqual([]);
});
