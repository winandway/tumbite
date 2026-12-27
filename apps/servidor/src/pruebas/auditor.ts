import { HORA, aSql } from '../auditor/reglas';
import { vueltaAuditor } from '../auditor/vuelta';
import { asegurarEsquema } from '../esquema';
import { mundo } from './ayuda';

/** C-CAMILA-AUDITOR: una base con personas, mensajes y señales inventadas, para las pruebas del auditor. */
export const AHORA = Date.parse('2027-02-10T12:00:00Z');

export async function escenario(ahora = AHORA) {
  const m = mundo();
  await asegurarEsquema(m.DB);
  let n = 0;
  const hace = (horas: number) => aSql(ahora - horas * HORA);
  const q = (sql: string, ...v: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...v)
      .run();
  /** Una ficha del buzón; con `rol`, enlazada a una cuenta. */
  async function persona(
    o: { rol?: 'repartidor' | 'cliente'; prueba?: boolean; zona?: string } = {},
  ) {
    n += 1;
    const id = `ficha-${n}`;
    const cuenta = o.rol ? `cuenta-${n}` : null;
    if (cuenta)
      await q(
        "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, es_prueba) VALUES (?, ?, ?, ?, '-', ?)",
        cuenta,
        `${cuenta}@ejemplo.com`,
        `Persona ${n}`,
        o.rol,
        o.prueba ? 1 : 0,
      );
    await q(
      'INSERT INTO camila_personas (id, usuario_id, nombre, zona_id) VALUES (?, ?, ?, ?)',
      id,
      cuenta,
      `Persona ${n}`,
      o.zona ?? null,
    );
    return { id, cuenta: cuenta ?? '' };
  }
  async function dice(
    p: { id: string },
    autor: 'persona' | 'camila' | 'equipo',
    texto: string,
    horas: number,
    extra: { autorId?: string; marca?: string } = {},
  ) {
    n += 1;
    const id = `mensaje-${n}`;
    await q(
      `INSERT INTO camila_mensajes (id, persona_id, canal, autor, autor_id, texto, herramienta, creado_en)
       VALUES (?, ?, 'whatsapp', ?, ?, ?, ?, ?)`,
      id,
      p.id,
      autor,
      extra.autorId ?? null,
      texto,
      extra.marca ?? null,
      hace(horas),
    );
    return id;
  }
  /** Pregunta hace `horas` y Camila le contesta una hora después. Devuelve el id del asunto. */
  async function pregunta(p: { id: string }, texto: string, horas: number) {
    const id = await dice(p, 'persona', texto, horas);
    await dice(p, 'camila', 'Te explico cómo se hace.', horas - 1);
    return id;
  }
  const conexion = (
    cuenta: string,
    horas: number,
    evento: 'conectado' | 'rechazado' = 'conectado',
    veces = 1,
    /** Como lo guarda el servidor: el motivo y, si dice más, su detalle («motivo:detalle»). */
    porque = 'otro',
  ) => {
    const [motivo, detalle = null] = porque.split(':');
    return q(
      `INSERT INTO conexion_intentos (conductor_id, evento, motivo, detalle, origen, veces, en)
       VALUES (?, ?, ?, ?, 'servidor', ?, ?)`,
      cuenta,
      evento,
      motivo,
      detalle,
      veces,
      hace(horas),
    );
  };
  /** Una recarga pedida hace `creada` horas; sin `atendida`, sigue esperando. */
  const recarga = async (
    cuenta: string,
    creada: number,
    atendida: number | null,
    estado: string,
  ) => {
    const id = `recarga-${(n += 1)}`;
    await q(
      `INSERT INTO recargas_pago_movil
         (id, conductor_id, zona_id, agente_id, monto, pagado_en, referencia, banco_origen, captura, estado, atendida_en, creado_en)
       VALUES (?1, ?2, 'ZZ-PRUEBA', 'agente-prueba', 500, 'USD', ?1, 'Banco', 'captura', ?3, ?4, ?5)`,
      id,
      cuenta,
      estado,
      atendida === null ? null : hace(atendida),
      hace(creada),
    );
    return id;
  };
  /** Le anularon la venta de esa recarga: su hora de atención se reescribe al aprobarla otra vez. */
  const anularVenta = async (cuenta: string, recargaId: string, horas: number) => {
    // La anulación mueve el libro del agente (un disparador), y ese libro exige que el agente exista.
    await q(
      "INSERT OR IGNORE INTO agentes (id, nombre, correo, zona_id) VALUES ('agente-prueba', 'Agente de prueba', 'agente@ejemplo.com', 'ZZ-PRUEBA')",
    );
    await q(
      `INSERT INTO ventas_saldo_agente_anuladas (venta_id, agente_id, conductor_id, pais, moneda, monto, creado_en)
       VALUES (?, 'agente-prueba', ?, 'US', 'USD', 500, ?)`,
      `va-${'agente-prueba'.slice(0, 8)}-${recargaId}`,
      cuenta,
      hace(horas),
    );
  };
  /** El equipo le pidió un papel de nuevo hace `horas`; `resuelto`, cuándo lo entregó. */
  const pedirDeNuevo = (cuenta: string, horas: number, resuelto: number | null) =>
    q(
      `INSERT INTO pedidos_reemplazo (id, conductor_id, clave, vence_en, creado_en, resuelto_en)
       VALUES (?, ?, 'licencia', ?, ?, ?)`,
      `pedido-${(n += 1)}`,
      cuenta,
      hace(horas - 240),
      hace(horas),
      resuelto === null ? null : hace(resuelto),
    );
  const documento = async (
    cuenta: string,
    estado: string,
    creado: number,
    revisado: number | null,
    tipo = 'licencia_moto',
  ) => {
    const id = `documento-${(n += 1)}`;
    await q(
      `INSERT INTO conductor_documentos (id, conductor_id, tipo, clave, estado, creado_en, revisado_en)
       VALUES (?, ?, ?, 'clave', ?, ?, ?)`,
      id,
      cuenta,
      tipo,
      estado,
      hace(creado),
      revisado === null ? null : hace(revisado),
    );
    return id;
  };
  /** Un papel rechazado hace `horas`, anotado en la bitácora del equipo. */
  const rechazarPapel = async (
    cuenta: string,
    creado: number,
    horas: number,
    tipo = 'licencia_moto',
  ) => {
    const id = await documento(cuenta, 'rechazado', creado, horas, tipo);
    await q(
      `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json, creado_en)
       VALUES (?, 'conductor.documento', ?, '{"estado":"pendiente"}', '{"estado":"rechazado"}', ?)`,
      cuenta,
      `conductor:${cuenta}:${id}`,
      hace(horas),
    );
    return id;
  };
  /** Una licencia aprobada, con lo que quedó anotado en la bitácora del equipo cada vez que se decidió. */
  const aprobarLicencia = async (
    cuenta: string,
    creada: number,
    decisiones: { horas: number; antes: string | null }[],
    tipo = 'licencia_moto',
  ) => {
    const id = `documento-${(n += 1)}`;
    await q(
      `INSERT INTO conductor_documentos (id, conductor_id, tipo, clave, estado, creado_en, revisado_en)
       VALUES (?, ?, ?, 'clave', 'aprobado', ?, ?)`,
      id,
      cuenta,
      tipo,
      hace(creada),
      hace(decisiones.at(-1)?.horas ?? creada),
    );
    for (const d of decisiones)
      await q(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json, creado_en)
         VALUES (?, 'conductor.documento', ?, ?, '{"estado":"aprobado"}', ?)`,
        cuenta,
        `conductor:${cuenta}:${id}`,
        JSON.stringify(d.antes === null ? { id } : { id, estado: d.antes }),
        hace(d.horas),
      );
  };
  /** Un vehículo con su dueño, para colgarle papeles. */
  const vehiculo = async (cuenta: string) => {
    const id = `vehiculo-${(n += 1)}`;
    await q(
      "INSERT INTO vehiculos (id, conductor_id, tipo, estado, creado_en) VALUES (?, ?, 'bicicleta', 'en_revision', ?)",
      id,
      cuenta,
      hace(800),
    );
    return id;
  };
  /**
   * Sube un papel como la app: el del mismo tipo que no estaba aprobado queda reemplazado (en un vehículo,
   * también el aprobado: lo hace su disparador). Con `vehiculoId`, es un papel de ese vehículo.
   */
  const subirPapel = async (
    cuenta: string,
    horas: number,
    { tipo = 'licencia_moto', vehiculoId = '' } = {},
  ) => {
    const id = `papel-${(n += 1)}`;
    if (vehiculoId)
      await q(
        "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, creado_en) VALUES (?, ?, ?, 'clave', ?)",
        id,
        vehiculoId,
        tipo,
        hace(horas),
      );
    else {
      await q(
        `UPDATE conductor_documentos SET estado = 'reemplazado'
          WHERE conductor_id = ? AND tipo = ? AND estado IN ('pendiente', 'rechazado')`,
        cuenta,
        tipo,
      );
      await q(
        "INSERT INTO conductor_documentos (id, conductor_id, tipo, clave, creado_en) VALUES (?, ?, ?, 'clave', ?)",
        id,
        cuenta,
        tipo,
        hace(horas),
      );
    }
    return { id, cuenta, vehiculoId };
  };
  /** El equipo decide un papel. Sin `anota`, no queda en la bitácora: solo la fecha y el motivo. */
  const decidirPapel = async (
    papel: { id: string; cuenta: string; vehiculoId: string },
    horas: number,
    estado: 'aprobado' | 'rechazado',
    { motivo = estado === 'rechazado' ? 'No se lee' : '', anota = true } = {},
  ) => {
    const tabla = papel.vehiculoId ? 'vehiculo_documentos' : 'conductor_documentos';
    const antes = await m.DB.prepare(`SELECT estado FROM ${tabla} WHERE id = ?`)
      .bind(papel.id)
      .first<string>('estado');
    // Si ya lo habían reemplazado, no lo resucita.
    if (antes === 'reemplazado') return;
    await q(
      `UPDATE ${tabla} SET estado = ?, motivo = ?, revisado_en = ? WHERE id = ?`,
      estado,
      motivo,
      hace(horas),
      papel.id,
    );
    if (anota)
      await q(
        `INSERT INTO auditoria_admin (actor_id, accion, objeto, antes_json, despues_json, creado_en)
         VALUES (?, ?, ?, ?, ?, ?)`,
        papel.cuenta,
        papel.vehiculoId ? 'vehiculo.documento' : 'conductor.documento',
        papel.vehiculoId
          ? `vehiculo:${papel.vehiculoId}:${papel.id}`
          : `conductor:${papel.cuenta}:${papel.id}`,
        JSON.stringify({ estado: antes }),
        JSON.stringify({ estado, motivo }),
        hace(horas),
      );
  };
  /** Un vehículo aprobado hace `horas`; `antes` es el estado que consta en su historial, si consta. */
  const aprobarVehiculo = async (cuenta: string, horas: number, antes: string | null) => {
    const id = `vehiculo-${(n += 1)}`;
    await q(
      `INSERT INTO vehiculos (id, conductor_id, tipo, estado, aprobado_en, creado_en)
       VALUES (?, ?, 'bicicleta', 'aprobado', ?, ?)`,
      id,
      cuenta,
      hace(horas),
      hace(500),
    );
    if (antes)
      await q(
        `INSERT INTO vehiculo_revisiones (vehiculo_id, estado_anterior, estado_nuevo, creado_en)
         VALUES (?, ?, 'aprobado', ?)`,
        id,
        antes,
        hace(horas),
      );
    return id;
  };
  const bloqueo = (cuenta: string, desde: number, levantado: number | null, hasta?: number) =>
    q(
      `INSERT INTO conductor_bloqueos (id, conductor_id, motivo, desde, hasta, creado_por, levantado_en)
       VALUES (?1, ?2, 'prueba', ?3, ?4, ?2, ?5)`,
      `bloqueo-${(n += 1)}`,
      cuenta,
      hace(desde),
      hasta === undefined ? null : hace(hasta),
      levantado === null ? null : hace(levantado),
    );
  /** Una oferta de viaje creada hace `creada` horas. Sin `vista` ni respuesta suya, no la vio. */
  const oferta = async (
    cuenta: string,
    creada: number,
    o: { vista?: number; estado?: 'vencida' | 'aceptada' | 'rechazada'; respondida?: number } = {},
  ) => {
    const quien = await persona({ rol: 'cliente' });
    const vehiculo = await aprobarVehiculo(cuenta, 500, null);
    const id = `operacion-${(n += 1)}`;
    await q(
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general)
       VALUES (?, 'carro', 'viaje_pasajero', ?, 'US-FL-MIAMI', 'buscando')`,
      id,
      quien.cuenta,
    );
    await q(
      `INSERT INTO ofertas_operacion
         (operacion_id, conductor_id, vehiculo_id, estado, creada_en, expira_en, vista_en, respondida_en)
       VALUES (?1, ?2, ?3, ?4, ?5, ?5, ?6, ?7)`,
      id,
      cuenta,
      vehiculo,
      o.estado ?? 'vencida',
      hace(creada),
      o.vista === undefined ? null : hace(o.vista),
      o.respondida === undefined ? null : hace(o.respondida),
    );
  };
  const confirmarCorreo = (cuenta: string, horas: number) =>
    q('UPDATE usuarios SET correo_confirmado_en = ? WHERE id = ?', hace(horas), cuenta);
  const ticketPorCorreo = (correo: string, horas: number) =>
    q(
      `INSERT INTO tickets (id, codigo, tipo, estado, nombre, correo, asunto, creado_en)
       VALUES (?1, ?1, 'soporte', 'abierto', 'Persona', ?2, 'Prueba', ?3)`,
      `ticket-${(n += 1)}`,
      correo,
      hace(horas),
    );
  const caso = (p: { id: string }, horas: number, cerradoPor: string | null) => {
    // Fuera de la consulta: el candado de los motivos lee las palabras sueltas de cada alta de un caso.
    const estado = cerradoPor === null ? 'abierto' : 'cerrado';
    return q(
      `INSERT INTO camila_casos (id, persona_id, resumen, estado, creado_en, cerrado_en, cerrado_por)
       VALUES (?, ?, 'Caso de prueba', ?, ?, ?, ?)`,
      `caso-${(n += 1)}`,
      p.id,
      estado,
      hace(horas),
      cerradoPor === null ? null : hace(horas - 30),
      cerradoPor,
    );
  };
  const vuelta = (o: { horas?: number; tope?: number } = {}) =>
    vueltaAuditor(m.DB, {
      ahora: ahora - (o.horas ?? 0) * HORA,
      ...(o.tope === undefined ? {} : { tope: o.tope }),
    });
  /** El asunto guardado. En la columna `razon` viaja también de quién depende: aquí van aparte. */
  const asunto = async (id: string) => {
    const f = await m.DB.prepare('SELECT * FROM auditor_asuntos WHERE id = ?').bind(id).first<{
      estado: string;
      razon: string;
      evidencia: string;
      contesto: string;
      inicio_en: string;
      revisar_hasta: string | null;
    }>();
    if (!f) return null;
    const [razon = '', depende = ''] = f.razon.split(':');
    return { ...f, razon, depende };
  };
  const historial = async (id: string) =>
    (
      await m.DB.prepare(
        'SELECT antes, estado, reglas FROM auditor_historial WHERE asunto_id = ? ORDER BY en',
      )
        .bind(id)
        .all<{ antes: string; estado: string; reglas: number }>()
    ).results;
  return {
    m,
    DB: m.DB,
    q,
    hace,
    persona,
    dice,
    pregunta,
    conexion,
    recarga,
    anularVenta,
    pedirDeNuevo,
    documento,
    rechazarPapel,
    aprobarLicencia,
    vehiculo,
    subirPapel,
    decidirPapel,
    aprobarVehiculo,
    bloqueo,
    oferta,
    confirmarCorreo,
    ticketPorCorreo,
    caso,
    vuelta,
    asunto,
    historial,
  };
}
