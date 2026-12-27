/**
 * C-CAMILA-AUDITOR: la lista CERRADA de lo que el auditor puede leer. Una prueba recorre la carpeta y
 * falla si se lee una tabla que no está aquí.
 *
 * Una fuente sirve de constancia solo si guarda, con su hora, cómo estaba ANTES y cómo quedó DESPUÉS, y
 * nadie reescribe ni borra esas filas al usarlas. Lo que no cumple, no entra:
 *  - carreras: el «antes» sería que no le llegaban ofertas, y una ausencia no es constancia;
 *  - acceso: `usuarios.correo_confirmado_en` se reescribe con cada enlace, se vacía al cambiar el correo y
 *    se puede llenar sin dejar rastro; las sesiones se borran y los códigos por SMS se reescriben;
 *  - cargas de saldo del equipo: no dicen qué pedido atienden;
 *  - vehículos y bloqueos: que se levante un bloqueo no dice que se arregló lo que la persona reclamó.
 */
export type Fuente = {
  /** El plazo, en horas desde la respuesta de fondo. */
  horas: number;
  /** Las tablas de donde salen el antes y el después. */
  tablas: readonly string[];
};
export const FUENTES: ReadonlyMap<string, Fuente> = new Map<string, Fuente>([
  // Un rechazo y una conexión lograda son filas nuevas con su hora, que no cambia. Lo único que se suma en
  // la misma fila es otro rechazo igual en los diez minutos siguientes: por eso ese rato no se da por bueno.
  ['conectarse', { horas: 48, tablas: ['conexion_intentos'] }],
  // La bitácora del equipo solo agrega, y cada decisión trae el estado de antes y el de después de ESE
  // documento. La hora en que lo subió tampoco cambia. `revisado_en` sí se reescribe: solo dice que un papel
  // sin decisión en la bitácora se rechazó (con su motivo), y nunca confirma.
  [
    'documentos_aprobacion',
    { horas: 72, tablas: ['auditoria_admin', 'conductor_documentos', 'vehiculo_documentos'] },
  ],
  // La hora en que se pidió no cambia, y la de atención se pone una vez. Solo se reescribe si le anulan la
  // venta y la vuelven a aprobar: eso consta en las anuladas, y esa recarga ya no sirve de constancia.
  ['saldo_recarga', { horas: 24, tablas: ['recargas_pago_movil', 'ventas_saldo_agente_anuladas'] }],
]);
/**
 * Desde cuándo hay con qué comprobar (UTC): cuándo empezó a guardarse cada registro. Son fechas fijas. La de
 * los papeles del conductor es la primera vuelta del auditor en cada base, que se publicó junto con ese
 * registro. Nula si todavía no ha corrido.
 */
export const historiaDe = (primeraVuelta: string | null) => [
  { tema: 'conectarse', desde: '2026-12-26 19:00:00' },
  { tema: 'papeles_vehiculo', desde: '2026-10-15 17:00:00' },
  { tema: 'papeles_conductor', desde: primeraVuelta },
  { tema: 'saldo_recarga', desde: '2026-12-14 12:00:00' },
];

/** El plazo más largo: hasta aquí hay que leer después de la respuesta. */
export const HORAS_MAXIMAS = Math.max(...[...FUENTES.values()].map((f) => f.horas));

/** Lo que puede impedir una confirmación si está vigente al mirar. Nunca confirma nada. */
export const EN_CONTRA = [
  'conductor_bloqueos',
  'pedidos_reemplazo',
  'camila_casos',
  'tickets',
] as const;
/** Quién es, qué se dijo y el interruptor. */
export const DE_QUIEN = [
  'usuarios',
  'vehiculos',
  'camila_personas',
  'camila_mensajes',
  'config',
] as const;
/** Las tres del auditor. */
export const SUYAS = ['auditor_asuntos', 'auditor_historial', 'auditor_avance'] as const;
export const TABLAS_PERMITIDAS: ReadonlySet<string> = new Set([
  ...[...FUENTES.values()].flatMap((f) => f.tablas),
  ...EN_CONTRA,
  ...DE_QUIEN,
  ...SUYAS,
]);
