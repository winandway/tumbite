import { afterEach, describe, expect, it, vi } from 'vitest';
import { LINEAS_CON_JEFE_ACTIVAS, MENSAJE_EQUIPO_DE_ZONA } from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import { ocupar } from './pruebas/enCurso';

/**
 * C-MODELO-GERENTE-ZONA (30 nov 2026, Richard) — todos los países. En cada zona manda UN Gerente de Zona
 * con un solo código; no hay jefes de línea con control de su línea. Con la bandera apagada:
 * - no se elige una línea de la lista de la ciudad, nadie saca a un conductor desde la app y el
 *   formulario «Registra tu línea» no recibe solicitudes (410 con el camino nuevo);
 * - la emergencia ya no le llega al jefe de una línea;
 * - el registro con el código del equipo del Gerente y su «Aceptar» siguen funcionando igual.
 */
const TWILIO = {
  TWILIO_ACCOUNT_SID: 'ACprueba0000000000000000000000000',
  TWILIO_AUTH_TOKEN: 'token-de-prueba-largo-123',
  TWILIO_FROM: '+13055550000',
  ADMIN_CORREOS: 'dueno@ejemplo.com',
};
const MIAMI = 'US-FL-MIAMI';
afterEach(() => vi.unstubAllGlobals());

async function escenario() {
  const sms: { para: string; texto: string }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('api.twilio.com')) {
      const b = new URLSearchParams(String(init?.body));
      sms.push({ para: b.get('To') ?? '', texto: b.get('Body') ?? '' });
      return new Response(JSON.stringify({ sid: `SM${sms.length}` }), { status: 200 });
    }
    return new Response('{}', { status: 200 });
  });
  const m = mundo(TWILIO, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  async function conductor(nombre: string, telefono: string) {
    const c = await m.cuenta('repartidor', nombre);
    await m.DB.prepare(
      'UPDATE usuarios SET telefono = ?, telefono_canonico = ?, zona_id = ? WHERE id = ?',
    )
      .bind(telefono, telefono.replace(/\D/g, ''), MIAMI, c.id)
      .run();
    await m.DB.prepare(
      `INSERT INTO repartidores (usuario_id, zona_id) VALUES (?, ?) ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id`,
    )
      .bind(c.id, MIAMI)
      .run();
    return c;
  }
  const gerente = await conductor('Gerardo Gerente', '+13055550101');
  const equipo = (
    await m.llamar(
      'POST',
      '/datos/admin/lineas',
      {
        nombre: 'Equipo Ejemplo',
        zonaId: MIAMI,
        tipo: 'mototaxi',
        lider: '+13055550101',
        contacto2Nombre: 'Contacto Dos',
        contacto2Telefono: '+13055550202',
      },
      admin.token,
    )
  ).datos.linea;
  const c = await conductor('Carlos Conductor', '+13055550303');
  return { m, sms, gerente, equipo, c };
}

describe('C-MODELO-GERENTE-ZONA · el modelo de líneas con jefe está apagado', () => {
  it('la bandera está apagada', () => {
    expect(LINEAS_CON_JEFE_ACTIVAS).toBe(false);
  });

  // C-EQUIPO-GERENTE-DIRECTO (30 nov 2026, orden de Richard por Gerencia): con el código del Gerente
  // se entra DIRECTO a su equipo; ya no queda solicitud que aceptar.
  it('con el código del Gerente se entra directo a su equipo, sin solicitud que aceptar', async () => {
    const { m, equipo, c } = await escenario();
    const p = await m.llamar(
      'POST',
      '/datos/repartidor/linea/pedir',
      { codigo: equipo.codigo },
      c.token,
    );
    expect(p.estado, JSON.stringify(p.datos)).toBe(201);
    expect(p.datos.pendiente).toBe(false);
    const fila = await m.DB.prepare('SELECT equipo_id FROM miembros_equipo WHERE usuario_id = ?')
      .bind(c.id)
      .first<{ equipo_id: string }>();
    expect(fila?.equipo_id).toBe(equipo.id);
  });

  it('no hay lista de líneas para elegir ni pedir entrada eligiendo de la lista', async () => {
    const { m, equipo, c } = await escenario();
    const lista = await m.llamar('GET', '/datos/repartidor/lineas', undefined, c.token);
    expect(lista.datos.lineas).toEqual([]);
    const p = await m.llamar(
      'POST',
      '/datos/repartidor/linea/pedir',
      { lineaId: equipo.id },
      c.token,
    );
    expect(p.estado).toBe(410);
    expect(JSON.stringify(p.datos)).toContain('Zone Manager');
  });

  it('nadie saca a un conductor desde la app', async () => {
    const { m, gerente, equipo, c } = await escenario();
    await m.llamar('POST', '/datos/repartidor/linea/pedir', { codigo: equipo.codigo }, c.token);
    await m.llamar(
      'POST',
      `/datos/repartidor/linea/solicitudes/${c.id}`,
      { aceptar: true },
      gerente.token,
    );
    const r = await m.llamar(
      'POST',
      `/datos/repartidor/linea/miembros/${c.id}/sacar`,
      {},
      gerente.token,
    );
    expect(r.estado).toBe(410);
    const sigue = await m.DB.prepare('SELECT 1 AS si FROM miembros_equipo WHERE usuario_id = ?')
      .bind(c.id)
      .first();
    expect(sigue).toBeTruthy();
  });

  it('el formulario público «Registra tu línea» no recibe solicitudes', async () => {
    const { m } = await escenario();
    const r = await m.llamar('POST', '/datos/publico/lineas/solicitud', {
      nombre: 'Línea Del Norte',
      zonaId: MIAMI,
      tipo: 'taxi',
      conductores: 12,
      liderNombre: 'Lidia Líder',
      liderTelefono: '+13055550909',
      contacto2Nombre: 'Contacto Dos',
      contacto2Telefono: '+13055550202',
    });
    expect(r.estado).toBe(410);
    const n = await m.DB.prepare('SELECT COUNT(*) AS n FROM solicitudes_linea')
      .first<{ n: number }>()
      .catch(() => ({ n: 0 }));
    expect(n?.n ?? 0).toBe(0);
  });

  it('la emergencia ya no le llega al jefe de una línea ni a su segundo contacto', async () => {
    const { m, sms, gerente, equipo, c } = await escenario();
    await m.llamar('POST', '/datos/repartidor/linea/pedir', { codigo: equipo.codigo }, c.token);
    await m.llamar(
      'POST',
      `/datos/repartidor/linea/solicitudes/${c.id}`,
      { aceptar: true },
      gerente.token,
    );
    await ocupar(m, c.id);
    const r = await m.llamar(
      'POST',
      '/datos/repartidor/emergencia',
      { lat: 25.77, lng: -80.19 },
      c.token,
    );
    expect(r.estado).toBe(201);
    expect(sms.filter((s) => s.texto.includes('tu línea'))).toEqual([]);
    expect(sms.map((s) => s.para)).not.toContain('+13055550202');
  });

  it('el mensaje del camino nuevo existe en los dos idiomas', () => {
    // C-GERENTE-POR-CIUDAD (11 dic): el equipo es el de la ciudad, sin código.
    expect(MENSAJE_EQUIPO_DE_ZONA.es).toMatch(/Gerente de Zona.*tu ciudad.*ningún código/);
    expect(MENSAJE_EQUIPO_DE_ZONA.en).toMatch(/Zone Manager.*your city.*any code/);
  });
});
