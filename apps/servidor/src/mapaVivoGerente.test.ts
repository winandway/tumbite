import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas } from './pruebas/motoVe';
import { EL_VIGIA } from './pruebas/comidaVe';
import { mundo } from './pruebas/agentesMundo';
import { MS_MAPA_VIVO_GUARDADO, olvidarMapasVivos } from './rutas/operacionCiudad';

/**
 * C-MAPA-VIVO-GERENTE (8 dic 2026, Richard: «igual, hermosa como está», solo para mirar) — todos los
 * países. El Gerente de Zona ve en su panel la misma «Operación de ciudad» del superadmin, pero:
 * - la ciudad sale de SU sesión: pedir otra (`?zona=`) no cambia nada;
 * - los conductores son solo los de SU equipo (ni los de otra ciudad ni los sueltos de la suya);
 * - su ubicación, solo si están libres y aceptaron en Driver que su Gerente los vea;
 * - los pedidos de hoy van solo como números y puntos redondeados: ni nombre, ni teléfono, ni dirección
 *   del cliente;
 * - quien no es Gerente de Zona no la ve; mirarla no escribe nada.
 */
type Conductor = {
  id: string;
  nombre: string;
  telefono: string;
  estado: string;
  ubicacion: { lat: number; lng: number } | null;
};

async function listo() {
  const m = await mundo();
  expect((await m.ciudad()).estado).toBe(200);
  const a = await m.agente('Gerente Ejemplo');
  const eq = await m.DB.prepare('SELECT id FROM equipos WHERE lider_id = ? AND activo = 1')
    .bind(a.usuarioId)
    .first<{ id: string }>();
  const equipo = eq?.id as string;
  expect(equipo).toBeTruthy();
  /** Un conductor conectado con señal de hace un minuto, en El Vigía. */
  const conectado = async (nombre: string, deEquipo: boolean, zona = EL_VIGIA.id) => {
    const c = await m.conductor(nombre, 0, zona);
    await m.DB.prepare(
      "UPDATE repartidores SET conectado = 1, lat = 8.6231234, lng = -71.6512345, ubicacion_en = datetime('now', '-1 minutes') WHERE usuario_id = ?",
    )
      .bind(c.id)
      .run();
    if (deEquipo)
      await m.DB.prepare('INSERT INTO miembros_equipo (equipo_id, usuario_id) VALUES (?, ?)')
        .bind(equipo, c.id)
        .run();
    await m.DB.prepare(
      "INSERT INTO vehiculos (id, conductor_id, tipo, marca, placa, estado) VALUES (?, ?, 'moto', 'Honda', ?, 'aprobado')",
    )
      .bind(`v-${c.id}`, c.id, `P${c.id.slice(0, 8)}`)
      .run();
    return c;
  };
  // Cada mirada de estas pruebas ve la base al día (la vista guardada un minuto se prueba aparte, abajo).
  const mapa = (cookie = a.cookie, consulta = '') => {
    olvidarMapasVivos();
    return m.como(cookie, 'GET', `live-map${consulta}`);
  };
  /** Mirar como el panel de verdad: sin olvidar la vista guardada. */
  const mirar = () => m.como(a.cookie, 'GET', 'live-map');
  return { m, a, equipo, conectado, mapa, mirar };
}

const nombres = (d: Record<string, unknown>) =>
  (d.conductores as Conductor[]).map((c) => c.nombre).sort();

describe('C-MAPA-VIVO-GERENTE · el mapa en vivo del Gerente de Zona', () => {
  it('ve solo SU ciudad y solo SU equipo, aunque pida otra ciudad', async () => {
    const { m, conectado, mapa } = await listo();
    await abrirCaracas(m.e);
    await conectado('Pedro Equipo', true);
    await conectado('Suelto Ejemplo', false);
    await conectado('Otra Ciudad Ejemplo', false, CCS.id);
    const r = await mapa();
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.zona.id).toBe(EL_VIGIA.id);
    expect(nombres(r.datos)).toEqual(['Pedro Equipo']);
    expect(r.datos.resumen).toMatchObject({ conectados: 1, registrados: 1 });
    // Pedir otra ciudad por el panel no cambia nada: la ciudad sale de su sesión.
    const otra = await mapa(undefined, `?zona=${encodeURIComponent(CCS.id)}`);
    expect(otra.datos.zona.id).toBe(EL_VIGIA.id);
    expect(nombres(otra.datos)).toEqual(['Pedro Equipo']);
  });

  it('los pedidos van solo como números y puntos redondeados, sin ningún dato del cliente', async () => {
    const { m, conectado, mapa } = await listo();
    const conductor = await conectado('Pedro Equipo', true);
    const cliente = await m.e.m.cuenta('cliente', 'Clienta Secreta Ejemplo');
    await m.DB.prepare('UPDATE usuarios SET telefono = ?, telefono_canonico = ? WHERE id = ?')
      .bind('+584149998877', '584149998877', cliente.id)
      .run();
    await m.DB.prepare(
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, vehiculo_id, zona_id, estado_general)
       VALUES ('op-g1', 'moto', 'viaje_pasajero', ?1, ?2, ?4, ?3, 'en_curso'),
              ('op-g2', 'moto', 'viaje_pasajero', ?1, NULL, NULL, ?3, 'sin_conductor')`,
    )
      .bind(cliente.id, conductor.id, EL_VIGIA.id, `v-${conductor.id}`)
      .run();
    await m.DB.prepare(
      `INSERT INTO viajes (operacion_id, estado, ultimo_actor, ultima_clave, origen_lat, origen_lng, origen_direccion,
         destino_lat, destino_lng, destino_direccion, pin_recogida, metodo_pago, total_final_centavos)
       VALUES ('op-g1', 'en_curso', 'sistema', 'alta:op-g1', 8.6212345, -71.6498765, 'Calle Secreta 12', 8.63, -71.66, 'Casa Destino 5', '4321', 'efectivo', 500),
              ('op-g2', 'sin_conductor', 'sistema', 'alta:op-g2', 8.6254321, -71.6476543, 'Calle Secreta 12', 8.63, -71.66, 'Casa Destino 5', '4321', 'efectivo', 500)`,
    ).run();
    const r = await mapa();
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.hoy).toMatchObject({ pedidos: 2, aceptados: 1, sinConductor: 1 });
    const puntos = r.datos.pedidosMapa as { lat: number; lng: number; tipo: string }[];
    expect(puntos).toHaveLength(2);
    // ~100 m: nunca la puerta del cliente.
    for (const p of puntos) {
      expect(Math.round(p.lat * 1000) / 1000).toBe(p.lat);
      expect(Math.round(p.lng * 1000) / 1000).toBe(p.lng);
      expect(Object.keys(p).sort()).toEqual(['cantidad', 'lat', 'lng', 'tipo']);
    }
    const todo = JSON.stringify(r.datos);
    expect(todo).not.toContain('Clienta Secreta');
    expect(todo).not.toContain('9998877');
    expect(todo).not.toContain('Calle Secreta');
    expect(todo).not.toContain('Casa Destino');
    expect(todo).not.toContain(cliente.id);
    expect(todo).not.toContain('op-g');
    expect(todo).not.toContain('4321');
  });

  it('la ubicación de un conductor, solo si está libre y aceptó que su Gerente lo vea', async () => {
    const { m, equipo, conectado, mapa } = await listo();
    const sinPermiso = await conectado('Sin Permiso Ejemplo', true);
    const conPermiso = await conectado('Con Permiso Ejemplo', true);
    const enViaje = await conectado('En Viaje Ejemplo', true);
    for (const c of [conPermiso, enViaje])
      await m.DB.prepare(
        'INSERT INTO permisos_ubicacion_equipo (conductor_id, equipo_id, permitido) VALUES (?, ?, 1)',
      )
        .bind(c.id, equipo)
        .run();
    await m.DB.prepare(
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, vehiculo_id, zona_id, estado_general)
       VALUES ('op-v', 'moto', 'viaje_pasajero', ?, ?, ?, ?, 'en_curso')`,
    )
      .bind(sinPermiso.id, enViaje.id, `v-${enViaje.id}`, EL_VIGIA.id)
      .run();
    const r = await mapa();
    const de = (id: string) => (r.datos.conductores as Conductor[]).find((c) => c.id === id);
    expect(de(conPermiso.id)?.ubicacion).toEqual({ lat: 8.6231234, lng: -71.6512345 });
    expect(de(sinPermiso.id)?.ubicacion).toBeNull();
    // En viaje: el mapa no sigue el recorrido de un pasajero.
    expect(de(enViaje.id)?.estado).toBe('en_viaje');
    expect(de(enViaje.id)?.ubicacion).toBeNull();
    // Su celular completo, para Llamar y WhatsApp (es su gente, como en «Mi equipo»).
    expect(de(conPermiso.id)?.telefono).toMatch(/^\+58414777/);
  });

  it('quien no es Gerente de Zona no la ve, y mirarla no escribe nada', async () => {
    const { m, a, mapa } = await listo();
    const legado = await m.agenteLegado('Casa de Cambio Vieja');
    expect((await mapa(legado.cookie)).estado).toBe(403);
    expect((await m.e.m.llamar('GET', '/datos/agent/live-map')).estado).toBe(401);
    // Ya con la sesión tocada, dos miradas seguidas no cambian ninguna fila.
    await mapa();
    const antes = await m.DB.prepare('SELECT total_changes() AS n').first<{ n: number }>();
    await mapa();
    await mapa(a.cookie);
    const despues = await m.DB.prepare('SELECT total_changes() AS n').first<{ n: number }>();
    expect(despues?.n).toBe(antes?.n);
  });

  it('C-EQUIPO-SIN-N-MAS-1: dentro del minuto, la segunda mirada no vuelve a la base', async () => {
    const { conectado, mapa, mirar } = await listo();
    expect(MS_MAPA_VIVO_GUARDADO).toBeGreaterThanOrEqual(60_000);
    await conectado('Pedro Equipo', true);
    const primera = await mapa();
    expect(nombres(primera.datos)).toEqual(['Pedro Equipo']);
    // Entra alguien nuevo al equipo: la vista guardada todavía no lo trae (no se volvió a leer).
    await conectado('Nuevo Equipo', true);
    const segunda = await mirar();
    expect(segunda.estado).toBe(200);
    expect(nombres(segunda.datos)).toEqual(['Pedro Equipo']);
    // Pasado el minuto (u olvidada la vista), se lee de nuevo.
    expect(nombres((await mapa()).datos)).toEqual(['Nuevo Equipo', 'Pedro Equipo']);
  });
});
