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
  app: string;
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
      `SELECT u.id, u.rol, u.correo_confirmado_en,
              EXISTS (SELECT 1 FROM repartidores r WHERE r.usuario_id = u.id) AS conduce
         FROM usuarios u WHERE u.id IN (SELECT value FROM json_each(?1))`,
    )
    .bind(JSON.stringify(ids))
    .all<FilaCuenta>();
  return new Map(
    results.map((f) => {
      const conductor = f.rol === 'repartidor' || Number(f.conduce) === 1;
      const app = conductor ? 'repartidor' : f.rol === 'restaurante' ? 'restaurante' : 'cliente';
      return [f.id, { id: f.id, conductor, app, correoConfirmado: ms(f.correo_confirmado_en) }];
    }),
  );
}

type FilaTramo = { cuenta: string; clase: Clase; en: string; desde: string | null };
type FilaDocumento = {
  cuenta: string;
  llave: string;
  estado: string;
  con_motivo: number;
  creado_en: string;
  revisado_en: string | null;
};
type FilaEquipo = {
  cuenta: string;
  app: string;
  version: string;
  minima: string;
  creado_en: string;
  visto_en: string;
};

/** Las filas de una tabla para muchas cuentas, cada una en su tramo («?1» es la lista). */
const enSuTramo = (campos: string, tabla: string, cuenta: string, hora: string, ademas = '') =>
  `SELECT x.${cuenta} AS cuenta, ${campos}
     FROM json_each(?1) j CROSS JOIN ${tabla} x
       ON x.${cuenta} = json_extract(j.value, '$.c')
      AND x.${hora} >= json_extract(j.value, '$.d') AND x.${hora} <= json_extract(j.value, '$.h')${ademas}`;

/** «1.2.10» es más que «1.2.9». */
export function menorVersion(a: string, b: string): boolean {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (const i of [0, 1, 2]) {
    const d = (x.at(i) ?? 0) - (y.at(i) ?? 0);
    if (d) return d < 0;
  }
  return false;
}

/** Los documentos de una cuenta, dichos como señales. */
export function eventosDeDocumentos(filas: readonly FilaDocumento[], tabla: string) {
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
        return t !== null && t < revisado ? [t] : [];
      });
    poner({
      clase: 'documento_aprobado',
      en: revisado,
      desde: Math.min(creado ?? revisado, rechazos.length ? Math.max(...rechazos) : revisado),
    });
  }
  return salida;
}

/** Todo lo que pasó en esas cuentas, por cuenta y sin ordenar. */
export async function leerHechos(
  db: D1Database,
  pedidos: readonly Pedido[],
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
        "'oferta' AS clase, x.creada_en AS en, NULL AS desde",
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
  const acceso = con('acceso_codigo');
  if (acceso.length)
    simple(
      'sesiones',
      enSuTramo(
        "'sesion' AS clase, x.creada_en AS en, NULL AS desde",
        'sesiones',
        'usuario_id',
        'creada_en',
      ),
      tramos(acceso),
    );
  const documentos = con('documentos_aprobacion');
  if (documentos.length) {
    simple(
      'vehiculos',
      enSuTramo(
        "'vehiculo_aprobado' AS clase, x.aprobado_en AS en, x.creado_en AS desde",
        'vehiculos',
        'conductor_id',
        'aprobado_en',
      ),
      tramos(documentos),
    );
    simple(
      'conductor_bloqueos',
      `SELECT conductor_id AS cuenta, 'bloqueo_levantado' AS clase, levantado_en AS en, desde
         FROM conductor_bloqueos
        WHERE levantado_en >= ?1 AND conductor_id IN (SELECT value FROM json_each(?2))`,
      aSql(Math.min(...documentos.map((p) => p.desde))),
      ids(documentos),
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
          `SELECT d.conductor_id AS cuenta, d.tipo AS llave, d.estado, d.motivo <> '' AS con_motivo,
                  d.creado_en, d.revisado_en
             FROM conductor_documentos d WHERE d.conductor_id IN (SELECT value FROM json_each(?1))`,
        )
        .bind(ids(documentos)),
      db
        .prepare(
          `SELECT v.conductor_id AS cuenta, d.vehiculo_id || ':' || d.tipo AS llave, d.estado,
                  d.motivo <> '' AS con_motivo, d.creado_en, d.revisado_en
             FROM vehiculos v CROSS JOIN vehiculo_documentos d ON d.vehiculo_id = v.id
            WHERE v.conductor_id IN (SELECT value FROM json_each(?1))`,
        )
        .bind(ids(documentos)),
    ]);
    for (const x of [
      ...eventosDeDocumentos(propios?.results ?? [], 'conductor_documentos'),
      ...eventosDeDocumentos(delVehiculo?.results ?? [], 'vehiculo_documentos'),
    ])
      poner(x.cuenta, x.evento);
  }

  const equipos = con('actualizar_instalar');
  if (equipos.length) {
    const { results } = await db
      .prepare(
        `SELECT d.usuario_id AS cuenta, d.app, d.version, v.minima, d.creado_en, d.visto_en
           FROM dispositivos d JOIN versiones_app v ON v.app = d.app
          WHERE d.usuario_id IN (SELECT value FROM json_each(?1)) AND d.activo = 1
            AND d.version IS NOT NULL AND v.minima IS NOT NULL`,
      )
      .bind(ids(equipos))
      .all<FilaEquipo>();
    for (const p of equipos) {
      // Su equipo de hoy en la app que usa: el último que se vio.
      const suyo = results
        .filter((f) => f.cuenta === p.cuenta.id && f.app === p.cuenta.app)
        .reduce<FilaEquipo | undefined>(
          (a, b) => (!a || b.visto_en > a.visto_en ? b : a),
          undefined,
        );
      const en = ms(suyo?.visto_en);
      if (!suyo || en === null) continue;
      const nace = ms(suyo.creado_en);
      poner(p.cuenta.id, {
        clase: menorVersion(suyo.version, suyo.minima) ? 'equipo_viejo' : 'equipo_al_dia',
        tabla: 'dispositivos',
        en,
        ...(nace === null ? {} : { nace }),
      });
    }
  }

  for (const p of acceso)
    if (p.cuenta.correoConfirmado !== null)
      poner(p.cuenta.id, {
        clase: 'correo_confirmado',
        tabla: 'usuarios',
        en: p.cuenta.correoConfirmado,
      });
  return porCuenta;
}
