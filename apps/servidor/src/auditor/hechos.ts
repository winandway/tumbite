import { aSql, type Clase, ms } from './reglas';
import type { Evento } from './senales';

/**
 * C-CAMILA-AUDITOR: lo que pasó en cada cuenta, leído en lote (nunca una consulta por persona). Solo
 * SELECT. Cada consulta corre únicamente si alguna cuenta tiene un tema que la necesita, y entra por el
 * índice de la cuenta. La única que recorre su tabla es la de bloqueos levantados: su índice de hoy solo
 * guarda los vivos.
 */
export type Cuenta = {
  id: string;
  conductor: boolean;
  /** El correo de la cuenta: hay tickets que entran solo por él. */
  correo: string;
  correoConfirmado: number | null;
};

/** Qué cuenta, qué temas y qué tramo de tiempo (de `desde` a `hasta`, los dos incluidos). */
export type Pedido = {
  cuenta: Cuenta;
  temas: ReadonlySet<string>;
  desde: number;
  hasta: number;
};

type FilaCuenta = {
  id: string;
  rol: string;
  correo: string | null;
  correo_confirmado_en: string | null;
  conduce: number;
};

/** Las cuentas enlazadas con enlace firme (`camila_personas.usuario_id`). */
export async function leerCuentas(
  db: D1Database,
  ids: readonly string[],
): Promise<Map<string, Cuenta>> {
  if (!ids.length) return new Map();
  const { results } = await db
    .prepare(
      `SELECT u.id, u.rol, u.correo, u.correo_confirmado_en,
              EXISTS (SELECT 1 FROM repartidores r WHERE r.usuario_id = u.id) AS conduce
         FROM usuarios u WHERE u.id IN (SELECT value FROM json_each(?1))`,
    )
    .bind(JSON.stringify(ids))
    .all<FilaCuenta>();
  return new Map(
    results.map((f) => {
      const conductor = f.rol === 'repartidor' || Number(f.conduce) === 1;
      return [
        f.id,
        {
          id: f.id,
          conductor,
          correo: f.correo ?? '',
          correoConfirmado: ms(f.correo_confirmado_en),
        },
      ];
    }),
  );
}

type FilaTramo = { cuenta: string; clase: Clase; en: string; desde: string | null };
type FilaDocumento = {
  cuenta: string;
  llave: string;
  /** Con qué nombre lo anota la bitácora del equipo. */
  objeto: string;
  estado: string;
  con_motivo: number;
  creado_en: string;
  revisado_en: string | null;
};
/** Las filas de una tabla para muchas cuentas, cada una en su tramo («?1» es la lista). */
const enSuTramo = (campos: string, tabla: string, cuenta: string, hora: string, ademas = '') =>
  `SELECT x.${cuenta} AS cuenta, ${campos}
     FROM json_each(?1) j CROSS JOIN ${tabla} x
       ON x.${cuenta} = json_extract(j.value, '$.c')
      AND x.${hora} >= json_extract(j.value, '$.d') AND x.${hora} <= json_extract(j.value, '$.h')${ademas}`;

/**
 * Los documentos de una cuenta, dichos como señales. Decidir otra vez sobre un documento ya aprobado
 * reescribe su `revisado_en`: por eso la aprobación sale de la bitácora del equipo, y solo si ahí consta
 * que antes no estaba aprobado (`aprobaciones`). Sin constancia no es una señal.
 */
export function eventosDeDocumentos(
  filas: readonly FilaDocumento[],
  tabla: string,
  aprobaciones: ReadonlyMap<string, readonly number[]>,
) {
  const salida: { cuenta: string; evento: Evento }[] = [];
  for (const f of filas) {
    const creado = ms(f.creado_en);
    const revisado = ms(f.revisado_en);
    const poner = (evento: Omit<Evento, 'tabla'>) =>
      salida.push({ cuenta: f.cuenta, evento: { ...evento, tabla } });
    if (f.estado === 'pendiente' && creado !== null)
      poner({ clase: 'documento_subido', en: creado });
    if (revisado === null) continue;
    const loRechazaron = f.estado === 'rechazado';
    if (loRechazaron) poner({ clase: 'documento_rechazado', en: revisado });
    if (f.estado === 'reemplazado' && !f.con_motivo)
      poner({ clase: 'documento_reemplazado', en: revisado });
    if (f.estado !== 'aprobado' && f.estado !== 'vencido') continue;
    // «El documento que faltaba»: ya lo había subido, o ya se lo habían rechazado, cuando escribió.
    const rechazos = filas
      .filter(
        (o) =>
          o.cuenta === f.cuenta &&
          o.llave === f.llave &&
          (o.estado === 'rechazado' || (o.estado === 'reemplazado' && o.con_motivo)),
      )
      .flatMap((o) => {
        const t = ms(o.revisado_en);
        return t === null ? [] : [t];
      });
    const constan = aprobaciones.get(f.objeto) ?? [];
    if (!constan.length) poner({ clase: 'documento_sin_constancia', en: revisado });
    for (const en of constan) {
      const antes = rechazos.filter((r) => r < en);
      poner({
        clase: 'documento_aprobado',
        en,
        desde: Math.min(creado ?? en, antes.length ? Math.max(...antes) : en),
      });
    }
  }
  return salida;
}

/** De cada documento aprobado, las horas en que la bitácora del equipo dice que pasó a estarlo. */
async function aprobacionesQueConstan(
  db: D1Database,
  filas: readonly FilaDocumento[],
  desde: string,
): Promise<Map<string, number[]>> {
  const objetos = filas
    .filter((f) => ['aprobado', 'vencido'].includes(f.estado) && (f.revisado_en ?? '') >= desde)
    .map((f) => f.objeto);
  const salida = new Map<string, number[]>();
  if (!objetos.length) return salida;
  const { results } = await db
    .prepare(
      `SELECT a.objeto, a.creado_en FROM json_each(?1) j CROSS JOIN auditoria_admin a ON a.objeto = j.value
        WHERE a.accion IN ('conductor.documento', 'vehiculo.documento')
          AND json_extract(a.despues_json, '$.estado') = 'aprobado'
          AND json_extract(a.antes_json, '$.estado') <> 'aprobado'`,
    )
    .bind(JSON.stringify(objetos))
    .all<{ objeto: string; creado_en: string }>();
  for (const f of results) {
    const en = ms(f.creado_en);
    if (en !== null) salida.set(f.objeto, [...(salida.get(f.objeto) ?? []), en]);
  }
  return salida;
}

/** Todo lo que pasó en esas cuentas, por cuenta y sin ordenar. */
export async function leerHechos(
  db: D1Database,
  pedidos: readonly Pedido[],
  ahora: number,
): Promise<Map<string, Evento[]>> {
  const porCuenta = new Map<string, Evento[]>();
  const poner = (cuenta: string, e: Evento) => {
    const lista = porCuenta.get(cuenta);
    if (lista) lista.push(e);
    else porCuenta.set(cuenta, [e]);
  };
  const con = (tema: string) => pedidos.filter((p) => p.temas.has(tema));
  const tramos = (ps: readonly Pedido[]) =>
    JSON.stringify(ps.map((p) => ({ c: p.cuenta.id, d: aSql(p.desde), h: aSql(p.hasta) })));
  const ids = (ps: readonly Pedido[]) => JSON.stringify(ps.map((p) => p.cuenta.id));

  const simples: { tabla: string; consulta: D1PreparedStatement }[] = [];
  const simple = (tabla: string, sql: string, ...valores: unknown[]) =>
    simples.push({ tabla, consulta: db.prepare(sql).bind(...valores) });

  const conexion = con('conectarse');
  if (conexion.length)
    simple(
      'conexion_intentos',
      enSuTramo(
        "CASE x.evento WHEN 'conectado' THEN 'conexion' ELSE 'rechazo_conexion' END AS clase, x.en, NULL AS desde",
        'conexion_intentos',
        'conductor_id',
        'en',
      ),
      tramos(conexion),
    );
  const carreras = con('carreras_viajes');
  if (carreras.length)
    simple(
      'ofertas_operacion',
      enSuTramo(
        // La que venció o se retiró sola también lleva `respondida_en`: esa hora no es de la persona.
        `'oferta' AS clase, NULL AS desde,
         COALESCE(x.vista_en, CASE WHEN x.estado IN ('aceptada', 'rechazada') THEN x.respondida_en END) AS en`,
        'ofertas_operacion',
        'conductor_id',
        'creada_en',
      ),
      tramos(carreras),
    );
  const saldo = con('saldo_recarga');
  if (saldo.length) {
    simple(
      'recargas_pago_movil',
      enSuTramo(
        "CASE x.estado WHEN 'aprobada' THEN 'recarga_aprobada' ELSE 'recarga_rechazada' END AS clase, x.atendida_en AS en, x.creado_en AS desde",
        'recargas_pago_movil',
        'conductor_id',
        'atendida_en',
        " AND x.estado IN ('aprobada', 'rechazada')",
      ),
      tramos(saldo),
    );
    simple(
      'cargas_saldo_conductor',
      enSuTramo(
        "'carga_equipo' AS clase, x.creado_en AS en, NULL AS desde",
        'cargas_saldo_conductor',
        'conductor_id',
        'creado_en',
        " AND x.tipo = 'manual'",
      ),
      tramos(saldo),
    );
  }
  const documentos = con('documentos_aprobacion');
  if (documentos.length) {
    // `vehiculos.aprobado_en` se reescribe al aprobar de nuevo. El historial de estados no: guarda una
    // fila solo cuando el estado cambió de verdad, con el de antes.
    simple(
      'vehiculo_revisiones',
      `SELECT v.conductor_id AS cuenta, 'vehiculo_aprobado' AS clase, x.creado_en AS en, v.creado_en AS desde
         FROM json_each(?1) j CROSS JOIN vehiculos v ON v.conductor_id = json_extract(j.value, '$.c')
         CROSS JOIN vehiculo_revisiones x ON x.vehiculo_id = v.id
          AND x.creado_en >= json_extract(j.value, '$.d') AND x.creado_en <= json_extract(j.value, '$.h')
        WHERE x.estado_nuevo = 'aprobado' AND x.estado_anterior <> 'aprobado'`,
      tramos(documentos),
    );
    simple(
      'conductor_bloqueos',
      // Levantado de verdad: si hoy le queda cualquier otro puesto, sigue frenado.
      `SELECT b.conductor_id AS cuenta, 'bloqueo_levantado' AS clase, b.levantado_en AS en, b.desde
         FROM conductor_bloqueos b
        WHERE b.levantado_en >= ?1 AND b.conductor_id IN (SELECT value FROM json_each(?2))
          AND NOT EXISTS (SELECT 1 FROM conductor_bloqueos o WHERE o.conductor_id = b.conductor_id
                 AND o.levantado_en IS NULL AND (o.hasta IS NULL OR o.hasta > ?3))`,
      aSql(Math.min(...documentos.map((p) => p.desde))),
      ids(documentos),
      aSql(ahora),
    );
  }
  if (simples.length) {
    const r = await db.batch<FilaTramo>(simples.map((s) => s.consulta));
    simples.forEach(({ tabla }, i) => {
      for (const f of r.at(i)?.results ?? []) {
        const en = ms(f.en);
        if (en === null) continue;
        const desde = ms(f.desde);
        poner(f.cuenta, { clase: f.clase, tabla, en, ...(desde === null ? {} : { desde }) });
      }
    });
  }

  if (documentos.length) {
    const [propios, delVehiculo] = await db.batch<FilaDocumento>([
      db
        .prepare(
          `SELECT d.conductor_id AS cuenta, d.tipo AS llave,
                  'conductor:' || d.conductor_id || ':' || d.id AS objeto, d.estado,
                  d.motivo <> '' AS con_motivo, d.creado_en, d.revisado_en
             FROM conductor_documentos d WHERE d.conductor_id IN (SELECT value FROM json_each(?1))`,
        )
        .bind(ids(documentos)),
      db
        .prepare(
          `SELECT v.conductor_id AS cuenta, d.vehiculo_id || ':' || d.tipo AS llave,
                  'vehiculo:' || d.vehiculo_id || ':' || d.id AS objeto, d.estado,
                  d.motivo <> '' AS con_motivo, d.creado_en, d.revisado_en
             FROM vehiculos v CROSS JOIN vehiculo_documentos d ON d.vehiculo_id = v.id
            WHERE v.conductor_id IN (SELECT value FROM json_each(?1))`,
        )
        .bind(ids(documentos)),
    ]);
    const suyos = propios?.results ?? [];
    const delCarro = delVehiculo?.results ?? [];
    const constan = await aprobacionesQueConstan(
      db,
      [...suyos, ...delCarro],
      aSql(Math.min(...documentos.map((p) => p.desde))),
    );
    for (const x of [
      ...eventosDeDocumentos(suyos, 'conductor_documentos', constan),
      ...eventosDeDocumentos(delCarro, 'vehiculo_documentos', constan),
    ])
      poner(x.cuenta, x.evento);
  }

  const acceso = con('acceso_codigo').filter((p) => p.cuenta.correoConfirmado !== null);
  if (acceso.length) {
    // Tocar otro enlace reescribe la hora: si ya había usado uno para ese mismo correo, no es nuevo.
    const { results } = await db
      .prepare(
        `SELECT DISTINCT u.id FROM json_each(?1) j CROSS JOIN usuarios u ON u.id = j.value
           CROSS JOIN confirmaciones c ON c.usuario_id = u.id
          WHERE c.usada_en < u.correo_confirmado_en
            AND (c.correo IS NULL OR c.correo = lower(u.correo))`,
      )
      .bind(ids(acceso))
      .all<{ id: string }>();
    const yaEstaba = new Set(results.map((f) => f.id));
    for (const { cuenta } of acceso)
      if (cuenta.correoConfirmado !== null && !yaEstaba.has(cuenta.id))
        poner(cuenta.id, {
          clase: 'correo_confirmado',
          tabla: 'usuarios',
          en: cuenta.correoConfirmado,
        });
  }
  return porCuenta;
}
