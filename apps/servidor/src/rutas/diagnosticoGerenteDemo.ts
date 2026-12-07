import type { Hono } from 'hono';
import { anotarEnAgente } from '../agentes';
import { cargoDeUsuario, nombrarGerente } from '../gerentesZona';
import type { Env } from '../env';
import { type Variables, base } from '../sesion';

/**
 * C-GERENTE-DEMO (7 dic 2026, Richard: «quiero el link, todo listo, usuario, contraseña… llave en
 * mano») — todos los países. Arma, en un sitio de pruebas o una vista previa (detrás de la puerta del
 * diagnóstico: nunca producción, siempre con el secreto del reloj), un Gerente de Zona de demostración
 * con las MISMAS piezas del sistema: el nombramiento de siempre, su caja encendida con un fondo anotado
 * en el libro y un equipo de seis conductores (tres conectados). Así se muestra el panel completo sin
 * tocar a nadie real. Las cuentas son fijas (zz-demo-…), en una ciudad de pruebas apagada para el
 * público, y se reutilizan; con `reiniciarPin` el PIN se borra para estrenarlo otra vez.
 */
export const GERENTE_DEMO = {
  zona: 'ZZ-DEMO-GERENTE',
  equipoInterno: 'zz-demo-eq',
  gerente: 'zz-demo-ge',
  agente: 'zz-demo-ag',
  // C-CASILLA-CON-SU-TIPO: un celular de Venezuela del plan de numeración (0412), ficticio.
  telefono: '+584120000201',
  fondo: 50_000,
} as const;

const CONDUCTORES: { id: string; nombre: string; conectado: boolean }[] = [
  { id: 'zz-demo-c1', nombre: 'Andrés Ejemplo', conectado: true },
  { id: 'zz-demo-c2', nombre: 'Brenda Muestra', conectado: true },
  { id: 'zz-demo-c3', nombre: 'Carlos Ejemplo', conectado: true },
  { id: 'zz-demo-c4', nombre: 'Diana Muestra', conectado: false },
  { id: 'zz-demo-c5', nombre: 'Eduardo Ejemplo', conectado: false },
  { id: 'zz-demo-c6', nombre: 'Fabiola Muestra', conectado: false },
];

type App = Hono<{ Bindings: Env; Variables: Variables }>;

export function rutasGerenteDemo(diagnostico: App) {
  diagnostico.post('/interno/diagnostico/gerente/demo', async (c) => {
    const db = base(c);
    const cuerpo = (await c.req.json().catch(() => ({}))) as { reiniciarPin?: boolean };
    const { zona, equipoInterno, gerente, agente, telefono, fondo } = GERENTE_DEMO;
    const usuario = (id: string, rol: string, nombre: string, tel: string | null) =>
      db
        .prepare(
          `INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, correo_confirmado_en, zona_id, telefono, telefono_canonico, fecha_nacimiento)
           VALUES (?, ?, ?, ?, '', datetime('now'), ?, ?, ?, '1990-03-15') ON CONFLICT(id) DO NOTHING`,
        )
        .bind(
          id,
          `${id}@prueba.invalid`,
          nombre,
          rol,
          zona,
          tel,
          tel ? tel.replace(/\D/g, '') : null,
        );
    await db.batch([
      // Una ciudad solo de pruebas, apagada: no sale en ninguna lista del público.
      db
        .prepare(
          `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
           VALUES (?, 'Ciudad de demostración', 'VE', 'USD', 'America/Caracas', 1, -66, 5, 0)`,
        )
        .bind(zona),
      usuario(equipoInterno, 'admin', 'Soporte de demostración', null),
      usuario(gerente, 'cliente', 'Gerente de demostración', telefono),
      ...CONDUCTORES.map((k, i) =>
        usuario(k.id, 'repartidor', k.nombre, `+58414000020${String(i + 1)}`),
      ),
      ...CONDUCTORES.map((k) =>
        db
          .prepare(
            `INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id) VALUES (?, ?, 1, -66, datetime('now'), ?)
             ON CONFLICT(usuario_id) DO UPDATE SET conectado = excluded.conectado, ubicacion_en = excluded.ubicacion_en, zona_id = excluded.zona_id`,
          )
          .bind(k.id, k.conectado ? 1 : 0, zona),
      ),
      // La caja de la ciudad encendida, en dólares (como la enciende el equipo en el superadmin).
      db
        .prepare(
          `INSERT INTO agentes_ciudad (zona_id, activo, paga_en, minimo, tope_conductor_dia, actualizado_por)
           VALUES (?, 1, 'USD', 500, 20000, ?) ON CONFLICT(zona_id) DO UPDATE SET activo = 1`,
        )
        .bind(zona, equipoInterno),
    ]);
    // El nombramiento de siempre (crea su equipo con su código).
    if (!(await cargoDeUsuario(db, gerente)))
      await nombrarGerente(c.env, db, { usuarioId: gerente, zonaId: zona, actorId: equipoInterno });
    const equipo = await db
      .prepare('SELECT equipo_id AS id FROM gerentes_zona WHERE usuario_id = ? AND fin_en IS NULL')
      .bind(gerente)
      .first<{ id: string }>();
    await db.batch([
      db
        .prepare(
          `INSERT INTO agentes (id, nombre, correo, telefono, zona_id, direccion, horario, usuario_id, creado_por)
           VALUES (?, 'Gerente de demostración', ?, ?, ?, 'Oficina de demostración', 'Lunes a sábado', ?, ?)
           ON CONFLICT(id) DO UPDATE SET estado = 'activo', bloqueado_en = NULL, codigos_fallidos = 0, pin_fallidos = 0,
             telefono = excluded.telefono, usuario_id = excluded.usuario_id, zona_id = excluded.zona_id`,
        )
        .bind(agente, `${agente}@prueba.invalid`, telefono, zona, gerente, equipoInterno),
      ...(cuerpo.reiniciarPin
        ? [
            db.prepare('UPDATE agentes SET pin_hash = NULL WHERE id = ?').bind(agente),
            db.prepare('DELETE FROM agentes_sesiones WHERE agente_id = ?').bind(agente),
          ]
        : []),
      ...CONDUCTORES.map((k) =>
        db
          .prepare(
            `INSERT INTO miembros_equipo (usuario_id, equipo_id) VALUES (?, ?)
             ON CONFLICT(usuario_id) DO UPDATE SET equipo_id = excluded.equipo_id`,
          )
          .bind(k.id, equipo?.id ?? ''),
      ),
    ]);
    // El fondo, anotado en el libro una sola vez (el comprobante fijo no se repite).
    const yaTiene = await db
      .prepare("SELECT 1 FROM agente_libro WHERE agente_id = ? AND concepto = 'fondo' LIMIT 1")
      .bind(agente)
      .first();
    if (!yaTiene)
      await anotarEnAgente(db, {
        agenteId: agente,
        concepto: 'fondo',
        monto: fondo,
        comprobante: 'DEMO-FONDO-1',
        motivo: 'Fondo de la demostración',
        autorId: equipoInterno,
      });
    const pin = await db
      .prepare('SELECT pin_hash IS NOT NULL AS tiene FROM agentes WHERE id = ?')
      .bind(agente)
      .first<{ tiene: number }>();
    return c.json({ zona, telefono, equipo: equipo?.id ?? null, tienePin: Boolean(pin?.tiene) });
  });
}
