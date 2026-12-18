import type { Hono } from 'hono';
import { CIUDAD_ICA, CIUDAD_PRUEBAS_VENEZUELA, VERSION_TERMINOS } from '@tumbite/compartido';
import { hashClave, nuevoToken, sha256 } from '../cripto';
import type { Env } from '../env';
import { type Variables, base } from '../sesion';
import { ErrorDatos } from '../validar';

/**
 * Divoox Moto · Venezuela — C-MOTO-VE-PUNTA-A-PUNTA (13 nov 2026). El guion
 * scripts/staging/probar-moto-venezuela.mjs hace el alta del conductor, la recarga y dos viajes
 * (efectivo y pago móvil) por la API, como las apps y el panel. Estas rutas viven detrás de la
 * puerta del diagnóstico (solo sitio de pruebas o local, con el secreto del reloj) y hacen solo lo
 * que una persona no hace con la app:
 *
 * - pases de sesión de 30 minutos para cuentas FIJAS que se reutilizan en cada vuelta. El saldo y el
 *   libro del conductor no se borran nunca: borrar dinero a mano descuadra la conciliación;
 * - el alta del conductor vuelve a empezar en cada vuelta: papeles, moto, identidad y requisitos como
 *   recién registrado (la moto vieja se retira, no se borra);
 * - el conductor «sin saldo», ya aprobado y conectado en Caracas de pruebas (nunca recibe recargas).
 */
export const MOTO_VE = {
  cliente: 'zz-mtve-c',
  conductor: 'zz-mtve-k',
  sinSaldo: 'zz-mtve-s',
  equipo: 'zz-mtve-a',
  vehiculoSinSaldo: 'zz-mtve-vs',
} as const;

/**
 * Divoox en Ica, Perú (19 nov 2026): las mismas cuatro rutas para el guion
 * scripts/staging/probar-moto-peru.mjs, con sus propias cuentas fijas. Su «armar» además deja
 * aprobada la comisión en soles SOLO en esta base (pruebas o local): en producción estas rutas no
 * existen y la comisión de Perú la aprueba Richard.
 */
export const MOTO_PE = {
  cliente: 'zz-mtpe-c',
  conductor: 'zz-mtpe-k',
  sinSaldo: 'zz-mtpe-s',
  equipo: 'zz-mtpe-a',
  vehiculoSinSaldo: 'zz-mtpe-vs',
} as const;

/**
 * Divoox Carga en El Vigía (C-CARGA-PUNTA-A-PUNTA, 9 dic 2026): las mismas rutas para el guion
 * scripts/staging/probar-carga-venezuela.mjs (pick-up y camión del mismo conductor), con sus cuentas
 * fijas. El alta del conductor vuelve a empezar con un carro (no una moto).
 */
export const CARGA_VE = {
  cliente: 'zz-cgve-c',
  conductor: 'zz-cgve-k',
  sinSaldo: 'zz-cgve-s',
  equipo: 'zz-cgve-a',
  vehiculoSinSaldo: 'zz-cgve-vs',
} as const;

type App = Hono<{ Bindings: Env; Variables: Variables }>;
type Cuentas = { [K in keyof typeof MOTO_VE]: string };
type PaisDePruebas = {
  /** El tramo de la ruta: «moto-ve», «moto-pe». */
  ruta: string;
  pais: 'VE' | 'PE';
  cuentas: Cuentas;
  /** La ciudad del conductor sin saldo cuando el guion no manda una. */
  zonaPorDefecto: string;
  placaSinSaldo: string;
  /** La comisión del país nace sin aprobar: el guion la necesita aprobada en la base de pruebas. */
  aprobarComision?: boolean;
  /** El vehículo con que vuelve a empezar el alta (Moto: moto; Carga: carro). */
  vehiculoTipo?: 'moto' | 'carro';
};

export function rutasMotoVenezuela(diagnostico: App) {
  rutasMotoDePais(diagnostico, {
    ruta: 'moto-ve',
    pais: 'VE',
    cuentas: MOTO_VE,
    zonaPorDefecto: CIUDAD_PRUEBAS_VENEZUELA.id,
    placaSinSaldo: 'ZZVE0001',
  });
  rutasMotoDePais(diagnostico, {
    ruta: 'moto-pe',
    pais: 'PE',
    cuentas: MOTO_PE,
    zonaPorDefecto: CIUDAD_ICA.id,
    placaSinSaldo: 'ZZPE01',
    aprobarComision: true,
  });
  rutasMotoDePais(diagnostico, {
    ruta: 'carga-ve',
    pais: 'VE',
    cuentas: CARGA_VE,
    zonaPorDefecto: CIUDAD_PRUEBAS_VENEZUELA.id,
    placaSinSaldo: 'ZZVE0002',
    vehiculoTipo: 'carro',
  });
}

/**
 * C-REFLEJO-NO-REVIVE: si una vuelta anterior dejó una cuenta del guion viviendo en otro estado (el
 * conductor aceptó allá y su cuenta viajó), vuelve a casa con una mudanza de verdad antes de rearmarla.
 * Rearmarla encima del reflejo la dejaría viva en dos bases (y la base ya no lo permite).
 */
async function traerACasa(env: Env, central: D1Database, ids: string[]): Promise<void> {
  const { celdasEncendidas, baseDeCelda } = await import('../celdas');
  if (!celdasEncendidas(env).size) return;
  const { results } = await central
    .prepare(
      `SELECT d.usuario_id, d.celda FROM directorio_cuentas d
        JOIN usuarios u ON u.id = d.usuario_id AND u.clave_hash = '!reflejo'
       WHERE d.usuario_id IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(ids))
    .all<{ usuario_id: string; celda: string }>();
  if (!results.length) return;
  const { mudarCuenta, porQueNoViaja } = await import('../mudanzaCuenta');
  for (const f of results) {
    const celda = f.celda as Parameters<typeof baseDeCelda>[1];
    const origen = baseDeCelda(env, celda);
    if (!origen) throw new ErrorDatos(`La base de ${f.celda} no está conectada.`, undefined, 409);
    const motivo = await porQueNoViaja(origen, f.usuario_id);
    if (motivo)
      throw new ErrorDatos(
        `La cuenta de pruebas ${f.usuario_id} sigue en ${f.celda} (${motivo}): ciérralo primero.`,
        undefined,
        409,
      );
    await mudarCuenta(
      { central, origen, destino: central, celdaOrigen: celda },
      f.usuario_id,
      null,
    );
  }
}

function rutasMotoDePais(diagnostico: App, p: PaisDePruebas) {
  const CUENTAS = p.cuentas;
  const marca = CUENTAS.conductor.slice(0, 7);
  diagnostico.post(`/interno/diagnostico/${p.ruta}/armar`, async (c) => {
    const db = base(c);
    const { cliente, conductor, sinSaldo, equipo } = CUENTAS;
    const clave = `${p.pais === 'VE' ? 'Ve' : 'Pe'}-${nuevoToken().slice(0, 16)}-9`;
    const hash = await hashClave(clave);
    const ids = [cliente, conductor, sinSaldo, equipo];
    await traerACasa(c.env, db, ids);
    const tokens = ids.map(() => nuevoToken());
    const huellas = await Promise.all(tokens.map((t) => sha256(t)));
    const usuario = (id: string, rol: string, nombre: string) =>
      db
        .prepare(
          `INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, correo_confirmado_en)
           VALUES (?, ?, ?, ?, ?, datetime('now'))
           ON CONFLICT(id) DO UPDATE SET clave_hash = excluded.clave_hash`,
        )
        .bind(id, `${id}@prueba.invalid`, nombre, rol, hash);
    await db.batch([
      usuario(equipo, 'admin', 'Soporte de pruebas'),
      usuario(cliente, 'cliente', 'Pasajero de prueba'),
      usuario(conductor, 'repartidor', 'Conductor de prueba'),
      usuario(sinSaldo, 'repartidor', 'Conductor sin saldo de prueba'),
      db.prepare('DELETE FROM sesiones WHERE usuario_id IN (?, ?, ?, ?)').bind(...ids),
      ...ids.map((id, i) =>
        db
          .prepare(
            "INSERT INTO sesiones (id, usuario_id, expira_en) VALUES (?, ?, datetime('now', '+30 minutes'))",
          )
          .bind(huellas.at(i) ?? '', id),
      ),
      ...(p.aprobarComision
        ? [
            db
              .prepare(
                'UPDATE politicas_financieras SET revision_legal_aprobada = 1 WHERE pais = ? AND revision_legal_aprobada = 0',
              )
              .bind(p.pais),
          ]
        : []),
    ]);
    return c.json({
      ids: CUENTAS,
      clave,
      versionTerminos: VERSION_TERMINOS,
      tokens: {
        cliente: tokens.at(0),
        conductor: tokens.at(1),
        sinSaldo: tokens.at(2),
        equipo: tokens.at(3),
      },
    });
  });

  /**
   * El alta del conductor vuelve a empezar (su saldo y su libro se quedan). Se llama DESPUÉS de cerrar
   * por la API lo que una vuelta anterior haya dejado colgado: con un viaje abierto no se toca nada.
   */
  diagnostico.post(`/interno/diagnostico/${p.ruta}/reiniciar`, async (c) => {
    const db = base(c);
    const { conductor } = CUENTAS;
    const abierto = await db
      .prepare(
        "SELECT 1 FROM operaciones WHERE conductor_id = ? AND estado_general IN ('asignada', 'en_curso') LIMIT 1",
      )
      .bind(conductor)
      .first();
    if (abierto)
      throw new ErrorDatos(
        'El conductor de pruebas tiene un viaje abierto: ciérralo primero.',
        undefined,
        409,
      );
    await db.batch([
      // El alta del conductor vuelve a empezar (su saldo y su libro se quedan).
      db
        .prepare(
          "UPDATE usuarios SET fecha_nacimiento = '1994-05-10', zona_id = NULL, telefono_verificado_en = datetime('now') WHERE id = ?",
        )
        .bind(conductor),
      db.prepare('DELETE FROM cumplimientos WHERE conductor_id = ?').bind(conductor),
      db.prepare('DELETE FROM habilitaciones WHERE conductor_id = ?').bind(conductor),
      db.prepare('DELETE FROM preferencias_servicio WHERE conductor_id = ?').bind(conductor),
      db.prepare('DELETE FROM kyc WHERE usuario_id = ?').bind(conductor),
      db
        .prepare(
          "UPDATE conductor_documentos SET estado = 'reemplazado' WHERE conductor_id = ? AND estado != 'reemplazado'",
        )
        .bind(conductor),
      db
        .prepare(
          `INSERT INTO repartidores (usuario_id, conectado, zona_id) VALUES (?, 0, 'US-FL-MIAMI')
           ON CONFLICT(usuario_id) DO UPDATE SET conectado = 0, vehiculo_activo_id = NULL, zona_id = 'US-FL-MIAMI',
             ciudad_elegida_en = NULL`,
        )
        .bind(conductor),
      db
        .prepare(
          "UPDATE vehiculos SET estado = 'retirado' WHERE conductor_id = ? AND estado != 'retirado'",
        )
        .bind(conductor),
      // Lo que la app pide la primera vez y no tiene sentido sin cámara: la foto de control.
      db
        .prepare(
          "INSERT OR REPLACE INTO selfies_control (id, usuario_id, tomada_en, resultado) VALUES (?, ?, datetime('now'), 'ok')",
        )
        .bind(`${marca}-sc-${conductor}`, conductor),
      db
        .prepare(
          `INSERT INTO repartidor_datos (usuario_id, vehiculo_tipo, licencia_numero, licencia_vence, seguro_aseguradora, seguro_poliza, seguro_vence)
           VALUES (?, ?, 'PRUEBA-0000', date('now', '+1 year'), 'Aseguradora de prueba', 'POLIZA-0000', date('now', '+1 year'))
           ON CONFLICT(usuario_id) DO UPDATE SET vehiculo_tipo = excluded.vehiculo_tipo, licencia_vence = excluded.licencia_vence,
             seguro_vence = excluded.seguro_vence`,
        )
        .bind(conductor, p.vehiculoTipo ?? 'moto'),
    ]);
    return c.json({ ok: true });
  });

  /**
   * El conductor SIN saldo, aprobado y conectado en la ciudad de pruebas de Venezuela que mande el
   * guion (`zonaId`; si no, Caracas de pruebas), que el guion abrió antes con el panel. Desconecta además a cualquier otro conductor de esa ciudad, para que nadie más se
   * lleve la oferta.
   */
  diagnostico.post(`/interno/diagnostico/${p.ruta}/sin-saldo`, async (c) => {
    const db = base(c);
    const { conductor, sinSaldo, equipo, vehiculoSinSaldo: veh } = CUENTAS;
    // La ciudad de pruebas la elige el guion (El Vigía desde el 13 nov 2026); solo de Venezuela.
    const cuerpo = (await c.req.json().catch(() => ({}))) as { zonaId?: unknown };
    const zonaId =
      typeof cuerpo.zonaId === 'string' &&
      cuerpo.zonaId.startsWith(`${p.pais}-`) &&
      /^[A-Z]{2}-[A-Z0-9-]{2,30}$/.test(cuerpo.zonaId)
        ? cuerpo.zonaId
        : p.zonaPorDefecto;
    const z = await db
      .prepare('SELECT id, lat, lng FROM zonas WHERE id = ? AND pais = ?')
      .bind(zonaId, p.pais)
      .first<{ id: string; lat: number; lng: number }>();
    if (!z) throw new ErrorDatos('Primero hay que abrir la ciudad de pruebas.', undefined, 409);
    await db.batch([
      db
        .prepare(
          'UPDATE repartidores SET conectado = 0 WHERE conectado = 1 AND zona_id = ? AND usuario_id NOT IN (?, ?)',
        )
        .bind(z.id, conductor, sinSaldo),
      db
        .prepare(
          `INSERT OR IGNORE INTO vehiculos (id, conductor_id, tipo, marca, modelo, color, placa, placa_estado, anio, estado)
           VALUES (?, ?, 'moto', 'Prueba', 'Moto', 'Negro', ?, ?, 2023, 'aprobado')`,
        )
        .bind(veh, sinSaldo, p.placaSinSaldo, p.pais),
      ...['registro', 'seguro', 'seguro_pasajeros'].map((t) =>
        db
          .prepare(
            `INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, vence_en)
             VALUES (?, ?, ?, 'zz', 'aprobado', datetime('now', '+1 day'))
             ON CONFLICT(id) DO UPDATE SET vence_en = excluded.vence_en`,
          )
          .bind(`${marca}-o-${t}`, veh, t),
      ),
      db
        .prepare(
          `INSERT INTO kyc (usuario_id, estado, doc_tipo, doc_frente, selfie, enviado_en, revisado_en, revisado_por)
           VALUES (?, 'aprobado', 'identificacion', 'zz', 'zz', datetime('now'), datetime('now'), ?)
           ON CONFLICT(usuario_id) DO UPDATE SET estado = 'aprobado', revisado_en = datetime('now'), revisado_por = excluded.revisado_por`,
        )
        .bind(sinSaldo, equipo),
      ...[
        ['identidad', '', 'kyc'],
        ['antecedentes_pasajeros', '', 'documento_conductor'],
        ['historial_manejo', '', 'documento_conductor'],
        ['licencia_moto', '', 'documento_conductor'],
        ['edad_minima_21', '', 'sistema'],
        ['seguro_pasajeros', veh, 'sistema'],
      ].map(([req, v, fuente]) =>
        db
          .prepare(
            `INSERT INTO cumplimientos (conductor_id, vehiculo_id, requisito, estado, fuente, vence_en, aprobado_por)
             VALUES (?, ?, ?, 'aprobado', ?, datetime('now', '+1 day'), ?)
             ON CONFLICT(conductor_id, vehiculo_id, requisito) DO UPDATE SET estado = 'aprobado', vence_en = excluded.vence_en`,
          )
          .bind(sinSaldo, v, req, fuente, equipo),
      ),
      db
        .prepare(
          `INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id, vehiculo_activo_id)
           VALUES (?, 1, ?, ?, datetime('now'), ?, ?)
           ON CONFLICT(usuario_id) DO UPDATE SET conectado = 1, lat = excluded.lat, lng = excluded.lng,
             ubicacion_en = excluded.ubicacion_en, zona_id = excluded.zona_id, vehiculo_activo_id = excluded.vehiculo_activo_id`,
        )
        .bind(sinSaldo, z.lat, z.lng, z.id, veh),
      db
        .prepare(
          `INSERT INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_por, aprobado_en)
           VALUES (?, 'moto', 'aprobada', ?, datetime('now'))
           ON CONFLICT(conductor_id, servicio_id) DO UPDATE SET estado = 'aprobada'`,
        )
        .bind(sinSaldo, equipo),
      db
        .prepare(
          `INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES (?, 'moto', 1)
           ON CONFLICT(conductor_id, servicio_id) DO UPDATE SET activa = 1`,
        )
        .bind(sinSaldo),
    ]);
    return c.json({ ok: true, punto: { lat: z.lat, lng: z.lng } });
  });

  /**
   * El tiempo pasa: la asignación de un viaje del conductor de pruebas queda `segundos` atrás (para
   * probar la cancelación tardía sin esperar diez minutos). Solo viajes de estas cuentas.
   */
  diagnostico.post(`/interno/diagnostico/${p.ruta}/pasar-tiempo`, async (c) => {
    const cuerpo = (await c.req.json().catch(() => ({}))) as {
      operacionId?: unknown;
      segundos?: unknown;
    };
    const segundos = Number(cuerpo.segundos);
    if (typeof cuerpo.operacionId !== 'string' || !(segundos > 0 && segundos <= 3600))
      throw new ErrorDatos('Falta el viaje o los segundos (1 a 3600).', undefined, 422);
    const r = await base(c)
      .prepare(
        `UPDATE viajes SET asignado_en = datetime(asignado_en, ?) WHERE operacion_id = ?
           AND operacion_id IN (SELECT id FROM operaciones WHERE conductor_id = ?)`,
      )
      .bind(`-${Math.round(segundos)} seconds`, cuerpo.operacionId, CUENTAS.conductor)
      .run();
    if (!r.meta.changes)
      throw new ErrorDatos('Ese viaje no es del conductor de pruebas.', undefined, 404);
    // Cuántas cancelaciones ya cobró hoy: con el tope del día lleno, la siguiente no cobra.
    const f = await base(c)
      .prepare(
        `SELECT COUNT(*) AS n FROM deudas_pasajero
          WHERE conductor_id = ? AND creado_en >= date('now')`,
      )
      .bind(CUENTAS.conductor)
      .first<{ n: number }>();
    return c.json({ ok: true, cobradasHoy: Number(f?.n ?? 0) });
  });

  /** Fin de la vuelta: nadie queda conectado ni con sesión. El saldo, el libro y los viajes se quedan. */
  diagnostico.post(`/interno/diagnostico/${p.ruta}/limpiar`, async (c) => {
    const db = base(c);
    const ids = [CUENTAS.cliente, CUENTAS.conductor, CUENTAS.sinSaldo, CUENTAS.equipo];
    await db.batch([
      db
        .prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id IN (?, ?)')
        .bind(CUENTAS.conductor, CUENTAS.sinSaldo),
      db.prepare('DELETE FROM sesiones WHERE usuario_id IN (?, ?, ?, ?)').bind(...ids),
    ]);
    const quedan = await db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM sesiones WHERE usuario_id IN (?1, ?2, ?3, ?4)) +
                (SELECT COUNT(*) FROM repartidores WHERE conectado = 1 AND usuario_id IN (?1, ?2, ?3, ?4)) AS n`,
      )
      .bind(...ids)
      .first<{ n: number }>();
    return c.json({ ok: Number(quedan?.n) === 0 });
  });
}
