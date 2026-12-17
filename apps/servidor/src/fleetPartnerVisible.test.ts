import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';

/**
 * C-FLEET-PARTNER-VISIBLE (17 dic 2026, Richard por Gerencia) — todos los países (arranca en El Vigía).
 * Los conductores de la flota de Luis Villamizar decían: «aparece el gerente y el subgerente, pero tú no
 * apareces por ninguna parte». Cada conductor de una flota ve en su Driver, en Cuenta, «Tu flota: …
 * · Fleet Partner»; la ficha del conductor en el panel también lo dice; y la lista que pase el Fleet
 * Partner se carga en bloque. NUNCA se le muestra al pasajero (C-SIN-EQUIPO-AL-CLIENTE).
 */
const CIUDAD = 'VE-ZZ-VISIBLE';

async function escenario() {
  const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' });
  const admin = await m.cuenta('admin', 'Equipo Divoox');
  await m.DB.prepare(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES (?, 'Ciudad Visible Ejemplo', 'VE', 'USD', 'America/Caracas', 8.6, -71.6, 30, 1)`,
  )
    .bind(CIUDAD)
    .run();
  const r = await m.llamar(
    'POST',
    '/datos/admin/socios-flota',
    { nombre: 'Luis Villamizar', zonaId: CIUDAD },
    admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  const socio = r.datos.socio as { id: string; codigo: string };
  const conductor = async (nombre: string) => {
    const c = await m.cuenta('repartidor', nombre);
    await m.DB.prepare(
      `INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, ?)
       ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id`,
    )
      .bind(c.id, CIUDAD)
      .run();
    return c;
  };
  const agregar = (usuarioId: string) =>
    m.llamar(
      'POST',
      `/datos/admin/socios-flota/${socio.id}/conductores`,
      { usuarioId },
      admin.token,
    );
  return { m, admin, socio, conductor, agregar };
}

describe('C-FLEET-PARTNER-VISIBLE: el conductor ve a su Fleet Partner en Driver', () => {
  it('quien está en la flota recibe su nombre en «Tu zona y soporte»; quien no, nada', async () => {
    const e = await escenario();
    const a = await e.conductor('Carlos Carro');
    const b = await e.conductor('Pedro Pick');
    expect((await e.agregar(a.id)).estado).toBe(201);
    const deA = await e.m.llamar('GET', '/datos/repartidor/mi-gerente', undefined, a.token);
    expect(deA.estado, JSON.stringify(deA.datos)).toBe(200);
    expect(deA.datos.flota).toEqual({ nombre: 'Luis Villamizar' });
    const deB = await e.m.llamar('GET', '/datos/repartidor/mi-gerente', undefined, b.token);
    expect(deB.datos.flota).toBeNull();
  });

  it('entrar con el código del Fleet Partner también lo muestra', async () => {
    const e = await escenario();
    const reg = await e.m.llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Rosa Ruta',
      correo: 'rosa.ruta@ejemplo.com',
      clave: 'clave-segura-1',
      rol: 'repartidor',
      telefono: '+584145550777',
      invitacion: e.socio.codigo,
    });
    expect(reg.estado, JSON.stringify(reg.datos)).toBe(201);
    const r = await e.m.llamar('GET', '/datos/repartidor/mi-gerente', undefined, reg.datos.token);
    expect(r.datos.flota).toEqual({ nombre: 'Luis Villamizar' });
  });

  it('si quitan al conductor de la flota, deja de verla', async () => {
    const e = await escenario();
    const a = await e.conductor('Carlos Carro');
    await e.agregar(a.id);
    const q = await e.m.llamar(
      'DELETE',
      `/datos/admin/socios-flota/${e.socio.id}/conductores/${a.id}`,
      undefined,
      e.admin.token,
    );
    expect(q.estado).toBe(200);
    const r = await e.m.llamar('GET', '/datos/repartidor/mi-gerente', undefined, a.token);
    expect(r.datos.flota).toBeNull();
  });

  it('la ficha del conductor en el panel dice su flota (y «sin flota» si no tiene)', async () => {
    const e = await escenario();
    const a = await e.conductor('Carlos Carro');
    const b = await e.conductor('Pedro Pick');
    await e.agregar(a.id);
    const deA = await e.m.llamar(
      'GET',
      `/datos/admin/repartidores/${a.id}/equipo`,
      undefined,
      e.admin.token,
    );
    expect(deA.estado, JSON.stringify(deA.datos)).toBe(200);
    expect(deA.datos.flota).toEqual({ id: e.socio.id, nombre: 'Luis Villamizar' });
    const deB = await e.m.llamar(
      'GET',
      `/datos/admin/repartidores/${b.id}/equipo`,
      undefined,
      e.admin.token,
    );
    expect(deB.datos.flota).toBeNull();
  });
});

describe('C-FLEET-PARTNER-VISIBLE: nunca al pasajero (C-SIN-EQUIPO-AL-CLIENTE)', () => {
  it('ninguna pieza que arma lo que ve el pasajero lee la flota del conductor', () => {
    const src = join(__dirname);
    const archivos = [
      'rutas/viajesPasajero.ts',
      'rutas/perfilConductor.ts',
      'rutas/viajesHistorial.ts',
      'rutas/viajeDirecto.ts',
      'rutas/chatViaje.ts',
      'rutas/pedidoCompartido.ts',
      'rutas/seguridadRepartidor.ts',
    ];
    for (const a of archivos) {
      const texto = readFileSync(join(src, a), 'utf8');
      expect(texto, a).not.toMatch(/flota_socio|socios_flota|flotaDe\(|Fleet Partner/i);
    }
  });
});

describe('C-FLEET-PARTNER-VISIBLE: la lista del Fleet Partner se carga en bloque', () => {
  it('agrega a todos los que se puede, y a quien no, le dice por qué (sin frenar a los demás)', async () => {
    const e = await escenario();
    const uno = await e.conductor('Uno Carro');
    const dos = await e.conductor('Dos Carro');
    const yaEstaba = await e.conductor('Ya Estaba');
    await e.agregar(yaEstaba.id);
    const r = await e.m.llamar(
      'POST',
      `/datos/admin/socios-flota/${e.socio.id}/conductores/lote`,
      { usuarioIds: [uno.id, dos.id, yaEstaba.id, 'no-existe', uno.id] },
      e.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.agregados).toBe(2);
    const por = new Map(
      (r.datos.resultados as { usuarioId: string; ok: boolean; motivo: string | null }[]).map(
        (x) => [x.usuarioId, x],
      ),
    );
    expect(por.get(uno.id)?.ok).toBe(true);
    expect(por.get(dos.id)?.ok).toBe(true);
    expect(por.get(yaEstaba.id)).toMatchObject({ ok: false, motivo: 'Ya está en esta flota.' });
    expect(por.get('no-existe')?.ok).toBe(false);
    // Cada uno quedó en la flota, con su alta registrada.
    const n = await e.m.DB.prepare('SELECT COUNT(*) AS n FROM flota_socio WHERE socio_id = ?')
      .bind(e.socio.id)
      .first<{ n: number }>();
    expect(n?.n).toBe(3);
    const altas = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM flota_altas WHERE socio_id = ? AND accion = 'alta' AND via = 'admin'",
    )
      .bind(e.socio.id)
      .first<{ n: number }>();
    expect(altas?.n).toBeGreaterThanOrEqual(3);
  });

  it('un conductor de otra flota no se mueve; no cabe más de 100 por vez; solo el equipo lo hace', async () => {
    const e = await escenario();
    const otro = await e.m.llamar(
      'POST',
      '/datos/admin/socios-flota',
      { nombre: 'Otro Fleet Partner', zonaId: CIUDAD },
      e.admin.token,
    );
    const c = await e.conductor('Carlos Carro');
    await e.m.llamar(
      'POST',
      `/datos/admin/socios-flota/${otro.datos.socio.id}/conductores`,
      { usuarioId: c.id },
      e.admin.token,
    );
    const r = await e.m.llamar(
      'POST',
      `/datos/admin/socios-flota/${e.socio.id}/conductores/lote`,
      { usuarioIds: [c.id] },
      e.admin.token,
    );
    expect(r.datos.agregados).toBe(0);
    expect(r.datos.resultados[0].motivo).toMatch(/Ya está en la flota de Otro Fleet Partner/);
    const muchos = await e.m.llamar(
      'POST',
      `/datos/admin/socios-flota/${e.socio.id}/conductores/lote`,
      { usuarioIds: Array.from({ length: 101 }, (_, i) => `x${i}`) },
      e.admin.token,
    );
    expect(muchos.estado).toBe(400);
    // Quien no es del equipo no puede.
    const cliente = await e.m.cuenta('cliente', 'Luis Pasajero');
    const sin = await e.m.llamar(
      'POST',
      `/datos/admin/socios-flota/${e.socio.id}/conductores/lote`,
      { usuarioIds: [c.id] },
      cliente.token,
    );
    expect([401, 403]).toContain(sin.estado);
  });
});
