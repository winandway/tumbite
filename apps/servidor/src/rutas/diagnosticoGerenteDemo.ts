import type { Hono } from 'hono';
import { anotarEnAgente } from '../agentes';
import { nuevoToken, sha256 } from '../cripto';
import { equipoDelLider, olvidarVistasEquipo } from '../equipoLider';
import { cargarSaldoConductor } from '../saldoConductores';
import { cargoDeUsuario, nombrarGerente } from '../gerentesZona';
import type { Env } from '../env';
import { type Variables, base } from '../sesion';

/**
 * C-GERENTE-DEMO (7 dic 2026, Richard: «quiero el link, todo listo, usuario, contraseña… llave en
 * mano») — todos los países. Arma, en un sitio de pruebas o una vista previa (detrás de la puerta del
 * diagnóstico: nunca producción, siempre con el secreto del reloj), un Gerente de Zona de demostración
 * con las MISMAS piezas del sistema: el nombramiento de siempre y su caja encendida con un fondo anotado
 * en el libro. Devuelve una sesión del equipo de 30 minutos para que el guion
 * (scripts/staging/armar-gerente-demo.mjs) haga lo demás por las rutas de siempre: abrir Moto en la
 * ciudad y dar de alta a sus conductores con sus fotos, aprobados por el equipo. Nada inventado en la
 * base salvo la conexión: con `conectar` pone en línea a los primeros que pueden trabajar (como si
 * hubieran deslizado en Driver). Cuentas fijas (zz-dgz-…) que se reutilizan; con `reiniciarPin` el PIN
 * se borra para estrenarlo otra vez.
 */
export const GERENTE_DEMO = {
  zona: 'VE-ZZ-DEMO-GERENTE',
  equipoInterno: 'zz-dgz-eq',
  gerente: 'zz-dgz-ge',
  agente: 'zz-dgz-ag',
  // C-GERENTE-COMPLETA-VERIFICACION: una conductora que se registró sola en Driver y no terminó.
  aMedias: 'zz-dgz-c7',
  // C-CASILLA-CON-SU-TIPO: un celular de Venezuela del plan de numeración (0412), ficticio.
  telefono: '+584120000201',
  fondo: 50_000,
  lat: 10.2,
  lng: -68.0,
} as const;

type App = Hono<{ Bindings: Env; Variables: Variables }>;

export function rutasGerenteDemo(diagnostico: App) {
  diagnostico.post('/interno/diagnostico/gerente/demo', async (c) => {
    const db = base(c);
    const cuerpo = (await c.req.json().catch(() => ({}))) as {
      reiniciarPin?: boolean;
      conectar?: number;
    };
    const { zona, equipoInterno, gerente, agente, aMedias, telefono, fondo, lat, lng } =
      GERENTE_DEMO;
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
    const token = nuevoToken();
    await db.batch([
      // La ciudad nace apagada; el guion la abre para Moto por la ruta del equipo.
      db
        .prepare(
          `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
           VALUES (?, 'Ciudad de demostración', 'VE', 'USD', 'America/Caracas', ?, ?, 15, 0)`,
        )
        .bind(zona, lat, lng),
      // C-PANICO-ANTES-DE-ACTIVAR: el responsable de pánico de la ciudad es su Gerente (como en la vida real).
      db
        .prepare(
          "UPDATE zonas SET responsable_nombre = ?, responsable_telefono = ? WHERE id = ? AND COALESCE(responsable_telefono, '') = ''",
        )
        .bind('Gerente de demostración', telefono, zona),
      usuario(equipoInterno, 'admin', 'Soporte de demostración', null),
      usuario(gerente, 'cliente', 'Gerente de demostración', telefono),
      // La caja de la ciudad encendida, en dólares (como la enciende el equipo en el superadmin).
      db
        .prepare(
          `INSERT INTO agentes_ciudad (zona_id, activo, paga_en, minimo, tope_conductor_dia, actualizado_por)
           VALUES (?, 1, 'USD', 500, 20000, ?) ON CONFLICT(zona_id) DO UPDATE SET activo = 1`,
        )
        .bind(zona, equipoInterno),
      db.prepare('DELETE FROM sesiones WHERE usuario_id = ?').bind(equipoInterno),
      db
        .prepare(
          "INSERT INTO sesiones (id, usuario_id, expira_en) VALUES (?, ?, datetime('now', '+30 minutes'))",
        )
        .bind(await sha256(token), equipoInterno),
    ]);
    // Su cuenta del panel primero, con su id fijo: al nombrarlo, C-GERENTE-CON-PANEL la encuentra
    // por su cuenta y no crea otra.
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
    ]);
    // El nombramiento de siempre (crea su equipo con su código).
    if (!(await cargoDeUsuario(db, gerente)))
      await nombrarGerente(c.env, db, { usuarioId: gerente, zonaId: zona, actorId: equipoInterno });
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
    // Una conductora de su equipo que se registró sola y le falta la verificación (sin fotos ni vehículo).
    const eq = await db
      .prepare('SELECT id FROM equipos WHERE lider_id = ? AND activo = 1')
      .bind(gerente)
      .first<{ id: string }>();
    await db.batch([
      usuario(aMedias, 'repartidor', 'Gabriela Ejemplo', '+584140000216'),
      db
        .prepare(
          'INSERT OR IGNORE INTO repartidores (usuario_id, conectado, lat, lng, zona_id) VALUES (?, 0, ?, ?, ?)',
        )
        .bind(aMedias, lat, lng, zona),
      ...(eq
        ? [
            db
              .prepare(
                'INSERT OR IGNORE INTO miembros_equipo (equipo_id, usuario_id) VALUES (?, ?)',
              )
              .bind(eq.id, aMedias),
          ]
        : []),
    ]);
    // En línea: los primeros de SU equipo que pueden trabajar (la misma luz de «En vivo»).
    let conectados = 0;
    const cuantos = Math.min(Math.max(0, Math.floor(Number(cuerpo.conectar ?? 0))), 10);
    if (cuantos) {
      // C-CARA-PARA-TRABAJAR: Comida sin comercios ya no cuenta como «puede trabajar». En la ciudad de
      // demostración no hay comercios: a quien solo le falta el saldo se le pone el de la demostración,
      // con la misma carga del equipo y una sola vez por conductor.
      const antes = await equipoDelLider(db, gerente, c.env);
      for (const p of (antes?.personas ?? []).filter((x) => !x.puede)) {
        const comprobante = `DEMO-SALDO-${p.id}`;
        const ya = await db
          .prepare(
            'SELECT 1 FROM cargas_saldo_conductor WHERE conductor_id = ? AND comprobante = ?',
          )
          .bind(p.id, comprobante)
          .first();
        const conVehiculo = await db
          .prepare("SELECT 1 FROM vehiculos WHERE conductor_id = ? AND estado = 'aprobado'")
          .bind(p.id)
          .first();
        if (ya || !conVehiculo) continue;
        await cargarSaldoConductor(db, {
          conductorId: p.id,
          monto: 1000,
          motivo: 'Saldo de la demostración',
          comprobante,
          autorId: equipoInterno,
        });
      }
      // La vista del equipo se guarda un minuto: se vuelve a leer con el saldo ya puesto.
      olvidarVistasEquipo(db);
      const vista = await equipoDelLider(db, gerente, c.env);
      const listos = (vista?.personas ?? []).filter((p) => p.puede).slice(0, cuantos);
      for (const p of listos)
        await db
          .prepare(
            `UPDATE repartidores SET conectado = 1, pausado = 0, lat = ?, lng = ?, ubicacion_en = datetime('now') WHERE usuario_id = ?`,
          )
          .bind(lat, lng, p.id)
          .run();
      conectados = listos.length;
    }
    const pin = await db
      .prepare('SELECT pin_hash IS NOT NULL AS tiene FROM agentes WHERE id = ?')
      .bind(agente)
      .first<{ tiene: number }>();
    return c.json({
      zona,
      agente,
      telefono,
      tienePin: Boolean(pin?.tiene),
      conectados,
      // Sesión del equipo de 30 minutos, solo para el guion (nunca sale de una vista previa o pruebas).
      equipo: token,
    });
  });
}
