import { describe, expect, it } from 'vitest';
import { contarFilas, type CuentaFilas } from '../presupuestoFilas';
import { mundo } from '../pruebas/ayuda';
import { inicioDelDia, puntosDePedidos } from './operacionCiudad';

/**
 * C-OPERACION-CIUDAD (6 dic 2026, apertura de Guayana) — todos los países. La pantalla de una
 * ciudad: quién está conectado DE VERDAD (marca y señal de los últimos 5 minutos), carros y motos
 * aparte, quién tiene avisos, si recibió la última campaña y los pedidos de hoy. Mirarla no escribe.
 */
const Z = 'VE-GUA';

function conConteo() {
  let cuenta: CuentaFilas = { leidas: 0, escritas: 0 };
  const m = mundo(
    {},
    {
      envolver: (db) => {
        const r = contarFilas(db);
        cuenta = r.cuenta;
        return r.db;
      },
    },
  );
  return { m, escritas: () => cuenta.escritas };
}

type M = ReturnType<typeof mundo>;
const q = (m: M, sql: string, ...v: unknown[]) =>
  m.DB.prepare(sql)
    .bind(...v)
    .run();

async function conductor(
  m: M,
  admin: string,
  o: {
    tipo: 'carro' | 'moto';
    aprobado: boolean;
    conectado: boolean;
    senalMin: number | null;
    token?: string;
  },
) {
  const c = await m.cuenta('repartidor');
  await q(m, 'UPDATE usuarios SET zona_id = ? WHERE id = ?', Z, c.id);
  await q(
    m,
    `INSERT INTO repartidores (usuario_id, zona_id, conectado, lat, lng, ubicacion_en) VALUES (?, ?, ?, 8.3, -62.7, ${
      o.senalMin === null ? 'NULL' : `datetime('now', '-${o.senalMin} minutes')`
    })
     ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id, conectado = excluded.conectado,
       lat = excluded.lat, lng = excluded.lng, ubicacion_en = excluded.ubicacion_en`,
    c.id,
    Z,
    o.conectado ? 1 : 0,
  );
  await q(
    m,
    `INSERT INTO vehiculos (id, conductor_id, tipo, marca, placa, estado) VALUES (?, ?, ?, 'Honda', ?, ?)`,
    `v-${c.id}`,
    c.id,
    o.tipo,
    `P${c.id.slice(0, 8)}`,
    o.aprobado ? 'aprobado' : 'registrado',
  );
  if (o.aprobado)
    await q(
      m,
      "INSERT INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_por) VALUES (?, ?, 'aprobada', ?)",
      c.id,
      o.tipo,
      admin,
    );
  if (o.token)
    await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo',
      { token: o.token, plataforma: 'android', app: 'repartidor' },
      c.token,
    );
  return c;
}

async function preparar(m: M) {
  const admin = await m.cuenta('admin');
  // Esta prueba solo LEE la operación: los papeles de cada conductor no son su tema.
  await q(m, 'DROP TRIGGER IF EXISTS habilitaciones_exigen_requisitos_alta');
  await q(m, 'DROP TRIGGER IF EXISTS habilitaciones_exigen_requisitos');
  await q(
    m,
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES (?, 'Guayana', 'VE', 'USD', 'America/Caracas', 8.3, -62.7, 30, 1)",
    Z,
  );
  const libre = await conductor(m, admin.id, {
    tipo: 'carro',
    aprobado: true,
    conectado: true,
    senalMin: 1,
    token: 'ExponentPushToken[libre]',
  });
  const fantasma = await conductor(m, admin.id, {
    tipo: 'moto',
    aprobado: true,
    conectado: true,
    senalMin: 300,
  });
  const enViaje = await conductor(m, admin.id, {
    tipo: 'moto',
    aprobado: true,
    conectado: true,
    senalMin: 2,
    token: 'ExponentPushToken[viaje]',
  });
  const fuera = await conductor(m, admin.id, {
    tipo: 'moto',
    aprobado: false,
    conectado: false,
    senalMin: null,
  });
  const cliente = await m.cuenta('cliente');
  await q(
    m,
    `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, vehiculo_id, zona_id, estado_general)
     VALUES ('op-1', 'moto', 'viaje_pasajero', ?, ?, ?, ?, 'en_curso')`,
    cliente.id,
    enViaje.id,
    `v-${enViaje.id}`,
    Z,
  );
  await q(
    m,
    `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general)
     VALUES ('op-2', 'carro', 'viaje_pasajero', ?, ?, 'sin_conductor'),
            ('op-3', 'carro', 'viaje_pasajero', ?, ?, 'pago_pendiente'),
            ('op-viejo', 'carro', 'viaje_pasajero', ?, ?, 'terminada')`,
    cliente.id,
    Z,
    cliente.id,
    Z,
    cliente.id,
    Z,
  );
  await q(m, "UPDATE operaciones SET creado_en = datetime('now', '-3 days') WHERE id = 'op-viejo'");
  // La última campaña a conductores de la ciudad: al de viaje le llegó; al libre le falló.
  await q(
    m,
    `INSERT INTO avisos_masivos (id, plantilla_id, plantilla_nombre, publico, zona_id, titulo_es, cuerpo_es, titulo_en, cuerpo_en)
     VALUES ('camp-1', 'p', 'Viajes saliendo ahora', 'repartidores', ?, 't', 'c', 't', 'c')`,
    Z,
  );
  await q(
    m,
    `INSERT INTO avisos_recibos (ticket_id, aviso_id, usuario_id, token, estado, error) VALUES
       ('t1', 'camp-1', ?, 'ExponentPushToken[viaje]', 'entregado', ''),
       ('t2', 'camp-1', ?, 'ExponentPushToken[libre]', 'fallo', 'MessageRateExceeded')`,
    enViaje.id,
    libre.id,
  );
  return { admin, libre, fantasma, enViaje, fuera };
}

type Respuesta = {
  resumen: Record<string, number>;
  hoy: Record<string, number>;
  ultimaCampana: { nombre: string; entregados: number; fallidos: number } | null;
  conductores: {
    id: string;
    estado: string;
    avisos: boolean;
    puedeTrabajar: boolean;
    campana: string | null;
    campanaError: string;
    telefono: string;
    vehiculo: { tipo: string } | null;
    ubicacion: unknown;
  }[];
};

describe('C-OPERACION-CIUDAD: la operación de una ciudad', () => {
  it('cuenta conectados de verdad (con señal), carros y motos aparte, y los pedidos de hoy', async () => {
    const m = mundo();
    const p = await preparar(m);
    const r = await m.llamar(
      'GET',
      `/datos/admin/operacion-ciudad?zona=${Z}`,
      undefined,
      p.admin.token,
    );
    expect(r.estado).toBe(200);
    const d = r.datos as Respuesta;
    expect(d.resumen).toMatchObject({
      conectados: 2,
      carros: 1,
      motos: 1,
      libres: 1,
      enViaje: 1,
      sinSenal: 1,
      desconectados: 1,
      registrados: 4,
      puedenTrabajar: 3,
      conAvisos: 2,
      sinAvisos: 2,
    });
    // Hoy: el viaje en curso y el sin conductor; ni el de pago pendiente ni el de hace tres días.
    expect(d.hoy).toMatchObject({ pedidos: 2, aceptados: 1, completados: 0, sinConductor: 1 });
    const de = (id: string) => d.conductores.find((x) => x.id === id);
    expect(de(p.libre.id)).toMatchObject({ estado: 'libre', avisos: true, campana: 'fallo' });
    expect(de(p.libre.id)?.campanaError).toBe('MessageRateExceeded');
    expect(de(p.enViaje.id)).toMatchObject({ estado: 'en_viaje', campana: 'entregado' });
    // Cerró la app sin desconectarse: no se cuenta como conectado.
    expect(de(p.fantasma.id)).toMatchObject({
      estado: 'sin_senal',
      avisos: false,
      campana: 'no_enviado',
    });
    expect(de(p.fuera.id)).toMatchObject({ estado: 'desconectado', puedeTrabajar: false });
    expect(d.ultimaCampana).toMatchObject({
      nombre: 'Viajes saliendo ahora',
      entregados: 1,
      fallidos: 1,
    });
    // El orden: primero quien está trabajando.
    expect(d.conductores[0]?.estado).toBe('en_viaje');
  });

  it('C-OPERACION-MAPA-PEDIDOS: el mapa trae dónde se pidió cada carrera de hoy, redondeado', async () => {
    const m = mundo();
    const p = await preparar(m);
    await q(
      m,
      `INSERT INTO viajes (operacion_id, estado, ultimo_actor, ultima_clave, origen_lat, origen_lng, origen_direccion,
         destino_lat, destino_lng, destino_direccion, pin_recogida, metodo_pago, total_final_centavos)
       VALUES ('op-1', 'en_curso', 'sistema', 'alta:op-1', 8.296712, -62.711234, 'Origen', 8.3, -62.72, 'Destino', '4321', 'efectivo', 500),
              ('op-2', 'sin_conductor', 'sistema', 'alta:op-2', 8.2711, -62.7699, 'Origen', 8.28, -62.77, 'Destino', '4321', 'efectivo', 500)`,
    );
    const r = await m.llamar(
      'GET',
      `/datos/admin/operacion-ciudad?zona=${Z}`,
      undefined,
      p.admin.token,
    );
    const d = r.datos as Respuesta & {
      pedidosMapa: { lat: number; lng: number; tipo: string; cantidad: number }[];
    };
    // Los números de hoy siguen iguales con la lectura nueva.
    expect(d.hoy).toMatchObject({ pedidos: 2, aceptados: 1, sinConductor: 1 });
    expect(d.pedidosMapa).toEqual(
      expect.arrayContaining([
        { lat: 8.297, lng: -62.711, tipo: 'atendido', cantidad: 1 },
        { lat: 8.271, lng: -62.77, tipo: 'sin_conductor', cantidad: 1 },
      ]),
    );
    // Ni el de hace tres días ni el de pago pendiente.
    expect(d.pedidosMapa).toHaveLength(2);
  });

  it('C-OPERACION-MAPA-PEDIDOS: los pedidos del mismo sitio y tipo van en una marca con su número', () => {
    expect(
      puntosDePedidos([
        { estado: 'terminada', aceptado: 1, lat: 8.29671, lng: -62.71123 },
        { estado: 'en_curso', aceptado: 1, lat: 8.29669, lng: -62.71118 },
        { estado: 'cancelada', aceptado: 0, lat: 8.29671, lng: -62.71123 },
        { estado: 'buscando', aceptado: 0, lat: null, lng: null },
      ]),
    ).toEqual([
      { lat: 8.297, lng: -62.711, tipo: 'atendido', cantidad: 2 },
      { lat: 8.297, lng: -62.711, tipo: 'cancelado', cantidad: 1 },
    ]);
  });

  it('mirar la pantalla no escribe nada en la base', async () => {
    const { m, escritas } = conConteo();
    const p = await preparar(m);
    await m.llamar('GET', `/datos/admin/operacion-ciudad?zona=${Z}`, undefined, p.admin.token);
    const antes = escritas();
    await m.llamar('GET', `/datos/admin/operacion-ciudad?zona=${Z}`, undefined, p.admin.token);
    expect(escritas() - antes).toBe(0);
  });

  it('sin ciudad trae la lista para elegir, primero las que tienen conductores', async () => {
    const m = mundo();
    const p = await preparar(m);
    const r = await m.llamar('GET', '/datos/admin/operacion-ciudad', undefined, p.admin.token);
    expect(r.estado).toBe(200);
    const zonas = r.datos.zonas as { id: string; conductores: number }[];
    expect(zonas[0]).toMatchObject({ id: Z, conductores: 4 });
  });

  it('solo el equipo entra y la ciudad tiene que existir', async () => {
    const m = mundo();
    const p = await preparar(m);
    expect(
      (await m.llamar('GET', `/datos/admin/operacion-ciudad?zona=${Z}`, undefined, p.libre.token))
        .estado,
    ).toBe(403);
    expect(
      (
        await m.llamar(
          'GET',
          '/datos/admin/operacion-ciudad?zona=NO-EXISTE',
          undefined,
          p.admin.token,
        )
      ).estado,
    ).toBe(404);
  });

  it('la medianoche se toma en la hora de la ciudad', () => {
    // 6 dic, 14:20 UTC = 10:20 en Caracas (UTC−4): el día empezó a las 04:00 UTC.
    const ahora = new Date('2026-12-06T14:20:00Z');
    expect(inicioDelDia('America/Caracas', ahora)).toBe('2026-12-06 04:00:00');
    // 6 dic, 02:00 UTC = 5 dic, 22:00 en Caracas: el día empezó el 5 a las 04:00 UTC.
    expect(inicioDelDia('America/Caracas', new Date('2026-12-06T02:00:00Z'))).toBe(
      '2026-12-05 04:00:00',
    );
    expect(inicioDelDia('Zona/Inventada', ahora)).toBe('2026-12-06 00:00:00');
  });
});
