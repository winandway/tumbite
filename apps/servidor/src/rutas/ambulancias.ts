import { Hono } from 'hono';
import { z } from 'zod';
import {
  SERVICIO_AMBULANCIA,
  TOPE_SOLICITUDES_HORA,
  type AmbulanciaPublica,
  celularDeAmbulancia,
} from '@tumbite/compartido';
import { nuevoId } from '../cripto';
import type { Env } from '../env';
import { notificar } from '../notificaciones';
import { type Variables, base, exigir } from '../sesion';
import { ErrorDatos, leerCuerpo } from '../validar';
import {
  cambiarServicioEnZona,
  encenderServicioEnZona,
  estadoServicioEnZona,
  olvidarCatalogos,
} from './servicios';
import { olvidarQuienLoTome } from '../servicioSinOferta';
import { zonaParaCuenta } from './zonas';

/**
 * C-AMBULANCIA (17 dic 2026, orden de Richard por Gerencia) — todos los países donde el equipo abra el
 * servicio «Ambulancia» en la zona (Países y servicios). Alquiler de ambulancia privada como
 * directorio: el dueño la sube desde Driver (vehículo con carrocería `ambulancia`, permiso sanitario y
 * seguro, aprobada por una persona del equipo), pone su celular y la zona; el cliente ve las de su zona,
 * llama al dueño o le manda su ubicación, y el precio lo acuerdan por teléfono. Divoox no cobra ni
 * muestra tarifas. Mirar la lista no escribe nada; solo el botón «Enviar mi ubicación» guarda una fila.
 */
export const ambulancias = new Hono<{ Bindings: Env; Variables: Variables }>();

const coord = z.coerce.number().finite().optional();

type Fila = {
  id: string;
  dueno: string;
  marca: string;
  modelo: string;
  color: string;
  telefono: string;
  nota: string;
};

/** Las ambulancias aprobadas, disponibles y con celular de una zona (la misma regla que decide si el servicio se ve). */
export async function ambulanciasDeLaZona(
  db: D1Database,
  zonaId: string,
): Promise<AmbulanciaPublica[]> {
  const { results } = await db
    .prepare(
      `SELECT v.id, u.nombre AS dueno, v.marca, v.modelo, v.color, a.telefono, a.nota
         FROM ambulancias a
         JOIN vehiculos v ON v.id = a.vehiculo_id AND v.estado = 'aprobado' AND v.carroceria = 'ambulancia'
         JOIN usuarios u ON u.id = a.conductor_id AND u.activo = 1
        WHERE a.zona_id = ? AND a.disponible = 1 AND a.telefono != ''
        ORDER BY a.creado_en LIMIT 30`,
    )
    .bind(zonaId)
    .all<Fila>();
  return results.map((r) => ({
    id: r.id,
    dueno: String(r.dueno).trim().split(/\s+/)[0] ?? '',
    vehiculo: [r.marca, r.modelo, r.color].filter(Boolean).join(' ').trim(),
    telefono: r.telefono,
    nota: r.nota,
  }));
}

// ---------------------------------------------------------------- cliente

ambulancias.get('/ambulancias', async (c) => {
  const db = base(c);
  const q = z.object({ lat: coord, lng: coord }).safeParse(c.req.query());
  const lat = q.success ? q.data.lat : undefined;
  const lng = q.success ? q.data.lng : undefined;
  const u = c.get('usuario');
  let zona: { id: string; nombre: string } | null = await zonaParaCuenta(db, u?.id, lat, lng);
  if (!zona && u) {
    zona = await db
      .prepare(
        'SELECT z.id, z.nombre FROM usuarios u JOIN zonas z ON z.id = u.zona_id WHERE u.id = ?',
      )
      .bind(u.id)
      .first<{ id: string; nombre: string }>();
  }
  c.header('cache-control', 'private, no-store');
  if (!zona) return c.json({ zona: null, abierto: false, ambulancias: [] });
  // El servicio tiene que estar abierto en la zona (el interruptor de Países y servicios).
  const abierto =
    (await estadoServicioEnZona(db, SERVICIO_AMBULANCIA, zona.id, u?.id ?? null)) === 'disponible';
  return c.json({
    zona,
    abierto,
    ambulancias: abierto ? await ambulanciasDeLaZona(db, zona.id) : [],
  });
});

const CuerpoSolicitud = z
  .object({
    lat: z.number().finite().min(-90).max(90),
    lng: z.number().finite().min(-180).max(180),
    telefono: z.string().trim().max(24),
    direccion: z.string().trim().max(200).default(''),
    nota: z.string().trim().max(300).default(''),
  })
  .strict();

ambulancias.post('/ambulancias/:id/solicitud', async (c) => {
  const db = base(c);
  const u = c.get('usuario');
  if (!u) throw new ErrorDatos('Entra a tu cuenta para enviar tu ubicación.', undefined, 401);
  const d = await leerCuerpo(c, CuerpoSolicitud);
  const tel = celularDeAmbulancia(d.telefono);
  if (!tel) throw new ErrorDatos('Escribe tu celular para que el dueño te llame.', 'telefono', 422);
  const a = await db
    .prepare(
      `SELECT v.id, a.conductor_id, a.zona_id, a.telefono, v.marca, v.modelo
         FROM ambulancias a JOIN vehiculos v ON v.id = a.vehiculo_id
        WHERE v.id = ? AND v.estado = 'aprobado' AND v.carroceria = 'ambulancia'
          AND a.disponible = 1 AND a.telefono != '' AND a.zona_id IS NOT NULL`,
    )
    .bind(c.req.param('id'))
    .first<{
      id: string;
      conductor_id: string;
      zona_id: string;
      telefono: string;
      marca: string;
      modelo: string;
    }>();
  if (!a) throw new ErrorDatos('Esa ambulancia ya no está disponible.', undefined, 404);
  if ((await estadoServicioEnZona(db, SERVICIO_AMBULANCIA, a.zona_id, u.id)) !== 'disponible')
    throw new ErrorDatos('Ambulancia no está disponible en esa zona.', undefined, 409);
  const donde = await zonaParaCuenta(db, u.id, d.lat, d.lng);
  if (donde?.id !== a.zona_id)
    throw new ErrorDatos(
      'Esa ambulancia trabaja en otra zona. Elige una de tu zona.',
      undefined,
      409,
    );
  // Freno de abuso: más de cinco al hora, que llame directo.
  const hora = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM ambulancia_solicitudes WHERE cliente_id = ? AND creado_en > datetime('now', '-1 hour')",
    )
    .bind(u.id)
    .first<{ n: number }>();
  if (Number(hora?.n) >= TOPE_SOLICITUDES_HORA)
    throw new ErrorDatos(
      'Ya enviaste varias solicitudes. Llama directamente al dueño.',
      undefined,
      429,
    );
  await db
    .prepare(
      `INSERT INTO ambulancia_solicitudes (id, vehiculo_id, conductor_id, cliente_id, zona_id, telefono, lat, lng, direccion, nota)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(nuevoId(), a.id, a.conductor_id, u.id, a.zona_id, tel, d.lat, d.lng, d.direccion, d.nota)
    .run();
  // El aviso al dueño: quién llama, a qué número y dónde está. Nunca frena la solicitud.
  const mapa = `https://maps.google.com/?q=${d.lat},${d.lng}`;
  await notificar(c.env, db, { id: a.conductor_id, app: 'repartidor' }, (i) => ({
    titulo: i === 'en' ? 'Ambulance request' : 'Solicitud de ambulancia',
    cuerpo:
      i === 'en'
        ? `Call ${tel}. Location: ${d.direccion || mapa}${d.nota ? `. ${d.nota}` : ''}`
        : `Llama al ${tel}. Ubicación: ${d.direccion || mapa}${d.nota ? `. ${d.nota}` : ''}`,
    datos: { tipo: 'ambulancia_solicitud', lat: String(d.lat), lng: String(d.lng), telefono: tel },
  })).catch((e: unknown) => console.error('ambulancia: aviso al dueño', String(e)));
  return c.json({ ok: true }, 201);
});

// ---------------------------------------------------------------- dueño (Driver)

const CuerpoFicha = z
  .object({
    telefono: z.string().trim().max(24),
    nota: z.string().trim().max(200).default(''),
    disponible: z.boolean().default(true),
    zonaId: z.string().trim().max(64).optional(),
  })
  .strict();

ambulancias.put('/conductor/vehiculos/:id/ambulancia', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const d = await leerCuerpo(c, CuerpoFicha);
  const tel = celularDeAmbulancia(d.telefono);
  if (!tel) throw new ErrorDatos('Escribe un celular válido para que te llamen.', 'telefono', 422);
  const v = await db
    .prepare('SELECT id, carroceria, estado FROM vehiculos WHERE id = ? AND conductor_id = ?')
    .bind(c.req.param('id'), u.id)
    .first<{ id: string; carroceria: string | null; estado: string }>();
  if (!v) throw new ErrorDatos('No encontramos ese vehículo.', undefined, 404);
  if (v.carroceria !== 'ambulancia')
    throw new ErrorDatos('Ese vehículo no es una ambulancia.', undefined, 422);
  const propia = await db
    .prepare('SELECT zona_id FROM repartidores WHERE usuario_id = ?')
    .bind(u.id)
    .first<{ zona_id: string | null }>();
  const zonaId = d.zonaId ?? propia?.zona_id ?? null;
  if (!zonaId) throw new ErrorDatos('Elige la zona donde trabajas.', 'zonaId', 422);
  const z = await db
    .prepare('SELECT id FROM zonas WHERE id = ? AND activa = 1')
    .bind(zonaId)
    .first();
  if (!z) throw new ErrorDatos('Esa zona no existe.', 'zonaId', 422);
  await db
    .prepare(
      `INSERT INTO ambulancias (vehiculo_id, conductor_id, zona_id, telefono, nota, disponible)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(vehiculo_id) DO UPDATE SET zona_id = excluded.zona_id, telefono = excluded.telefono,
         nota = excluded.nota, disponible = excluded.disponible, actualizado_en = datetime('now')`,
    )
    .bind(v.id, u.id, zonaId, tel, d.nota, d.disponible ? 1 : 0)
    .run();
  return c.json({ vehiculoId: v.id, zonaId, telefono: tel, disponible: d.disponible });
});

ambulancias.get('/conductor/ambulancias', async (c) => {
  const u = exigir(c, 'repartidor');
  const db = base(c);
  const { results } = await db
    .prepare(
      `SELECT v.id AS vehiculoId, v.estado, v.marca, v.modelo, v.placa, a.telefono, a.nota, a.disponible,
              a.zona_id AS zonaId, z.nombre AS zona,
              (SELECT COUNT(*) FROM ambulancia_solicitudes s WHERE s.vehiculo_id = v.id) AS solicitudes
         FROM vehiculos v
         LEFT JOIN ambulancias a ON a.vehiculo_id = v.id
         LEFT JOIN zonas z ON z.id = a.zona_id
        WHERE v.conductor_id = ? AND v.carroceria = 'ambulancia' AND v.estado != 'retirado'
        ORDER BY v.creado_en LIMIT 5`,
    )
    .bind(u.id)
    .all();
  return c.json({ ambulancias: results });
});

// ---------------------------------------------------------------- superadmin

ambulancias.get('/admin/ambulancias', async (c) => {
  exigir(c, 'admin');
  const db = base(c);
  const [{ results: solicitudes }, { results: lista }] = await Promise.all([
    db
      .prepare(
        `SELECT s.id, s.creado_en AS creadoEn, s.telefono, s.lat, s.lng, s.direccion, s.nota,
                z.nombre AS zona, d.nombre AS dueno, v.placa, cl.nombre AS cliente
           FROM ambulancia_solicitudes s
           JOIN zonas z ON z.id = s.zona_id
           JOIN usuarios d ON d.id = s.conductor_id
           JOIN usuarios cl ON cl.id = s.cliente_id
           JOIN vehiculos v ON v.id = s.vehiculo_id
          ORDER BY s.creado_en DESC LIMIT 200`,
      )
      .all(),
    db
      .prepare(
        `SELECT v.id AS vehiculoId, v.estado, v.placa, a.telefono, a.disponible, z.nombre AS zona, u.nombre AS dueno
           FROM vehiculos v
           JOIN usuarios u ON u.id = v.conductor_id
           LEFT JOIN ambulancias a ON a.vehiculo_id = v.id
           LEFT JOIN zonas z ON z.id = a.zona_id
          WHERE v.carroceria = 'ambulancia' AND v.estado != 'retirado'
          ORDER BY v.creado_en DESC LIMIT 200`,
      )
      .all(),
  ]);
  // El interruptor de cada zona activa: lo que dice «Países y servicios».
  const { results: zonas } = await db
    .prepare(
      `SELECT z.id, z.nombre, COALESCE(sz.estado, 'proximamente') AS estado,
              (SELECT COUNT(*) FROM ambulancias a JOIN vehiculos v ON v.id = a.vehiculo_id
                WHERE a.zona_id = z.id AND a.disponible = 1 AND a.telefono != ''
                  AND v.estado = 'aprobado' AND v.carroceria = 'ambulancia') AS aprobadas
         FROM zonas z
         LEFT JOIN servicios_zona sz ON sz.zona_id = z.id AND sz.servicio_id = 'ambulancia'
        WHERE z.activa = 1 ORDER BY z.nombre LIMIT 300`,
    )
    .all();
  return c.json({ solicitudes, ambulancias: lista, zonas });
});

/** Encender o apagar Ambulancia en una zona (Países y servicios). Mismas compuertas que cualquier servicio. */
ambulancias.put('/admin/ambulancias/zonas/:zona', async (c) => {
  const admin = exigir(c, 'admin');
  const { activo } = await leerCuerpo(c, z.object({ activo: z.boolean() }).strict());
  const zona = c.req.param('zona');
  const motivo = activo
    ? 'Ambulancia encendida desde Países y servicios'
    : 'Ambulancia apagada desde Países y servicios';
  const estado = activo
    ? await encenderServicioEnZona(c, admin.id, SERVICIO_AMBULANCIA, zona, motivo)
    : String(
        (
          (await cambiarServicioEnZona(c, admin.id, SERVICIO_AMBULANCIA, zona, {
            estado: 'suspendido',
            motivo,
          })) as { estado?: string } | null
        )?.estado ?? 'suspendido',
      );
  olvidarCatalogos();
  olvidarQuienLoTome(base(c));
  return c.json({ zona, estado });
});
