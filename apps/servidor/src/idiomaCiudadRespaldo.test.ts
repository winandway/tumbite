import { afterEach, describe, expect, it, vi } from 'vitest';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';
import { asegurarPersona, asignarCodigosPendientes } from './casosSoporte/codigos';
import { usarTransporteCorreo } from './correo';
import { mandarInvitacionLider } from './correoInvitacionLider';
import { activarZona } from './zonaActivacion';

/**
 * C-ZONA-IDIOMA (26 dic 2026, Gerencia) — todos los países. La casilla «Idioma de la ciudad» no servía
 * casi para nada: a quien no tenía idioma propio se le escribía en español fijo, también en Novi. Ahora
 * el idioma de la ciudad es el respaldo, por una sola función (`idiomaDeCiudad`), y el de la persona
 * siempre manda.
 */
type M = ReturnType<typeof mundo>;
const MIAMI = 'US-FL-MIAMI';
const VE = 'VE-EJ-EJEMPLO';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);

afterEach(() => {
  vi.unstubAllGlobals();
  usarTransporteCorreo(null);
});

function correos() {
  const salidos: { para: string; asunto: string; texto: string }[] = [];
  usarTransporteCorreo(async (_u, init) => {
    const b = JSON.parse(String(init?.body)) as {
      to: { address: string }[];
      subject: string;
      text: string;
    };
    salidos.push({ para: b.to[0]?.address ?? '', asunto: b.subject, texto: b.text });
    return new Response(JSON.stringify({ success: true, message_id: 'c1', rebotados: [] }), {
      status: 200,
    });
  });
  return salidos;
}

async function escena() {
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
  const m = mundo(
    { STRIPE_SECRET_KEY: 'sk_test_x', YAD_TOKEN: 'token-de-prueba-'.padEnd(40, 'x') },
    { host: 'staging.tumbite.com' },
  );
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  // Una ciudad de Venezuela como las que creaba el equipo antes: guardada en inglés.
  await m.DB.prepare(
    `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa, idioma)
     VALUES (?, 'Ciudad de ejemplo VE', 'VE', 'USD', 'America/Caracas', 8.6, -71.6, 12, 1, 'en')`,
  )
    .bind(VE)
    .run();
  const idiomaDeZona = (id: string, idioma: string) =>
    m.DB.prepare('UPDATE zonas SET idioma = ? WHERE id = ?').bind(idioma, id).run();
  return { m, admin, idiomaDeZona };
}

describe('C-ZONA-IDIOMA: la invitación de un restaurante a su repartidor', () => {
  async function restaurante(m: M, admin: { token: string }) {
    const dueno = await m.cuenta('restaurante', 'Dueño de Ejemplo');
    const r = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
    await m.llamar(
      'PATCH',
      `/datos/admin/restaurantes/${r.datos.restaurante.id}`,
      { estado: 'aprobado' },
      admin.token,
    );
    return (correo: string) =>
      m.llamar(
        'POST',
        '/datos/mi-restaurante/flota/invitaciones',
        { nombre: 'Persona Ejemplo', correo },
        dueno.token,
      );
  }

  it('sin cuenta, va en el idioma de la ciudad; con cuenta, en el de la persona', async () => {
    const { m, admin, idiomaDeZona } = await escena();
    const invitar = await restaurante(m, admin);
    const salidos = correos();
    const ultimoA = (para: string) => salidos.filter((c) => c.para === para).at(-1);
    await idiomaDeZona(MIAMI, 'en');
    expect((await invitar('nueva.persona@ejemplo.com')).estado).toBe(201);
    expect(ultimoA('nueva.persona@ejemplo.com')?.asunto).toMatch(/invited you/);
    expect(ultimoA('nueva.persona@ejemplo.com')?.texto).toMatch(/Install the app/);
    await idiomaDeZona(MIAMI, 'es');
    await invitar('otra.persona@ejemplo.com');
    expect(ultimoA('otra.persona@ejemplo.com')?.asunto).toMatch(/te invitó/);
    // Quien ya tiene cuenta en español lo lee en español aunque la ciudad esté en inglés.
    await idiomaDeZona(MIAMI, 'en');
    const rep = await m.cuenta('repartidor', 'Conductora Ejemplo');
    await m.DB.prepare(
      "UPDATE usuarios SET idioma = 'es', correo = 'con.cuenta@ejemplo.com', correo_canonico = 'con.cuenta@ejemplo.com' WHERE id = ?",
    )
      .bind(rep.id)
      .run();
    await invitar('con.cuenta@ejemplo.com');
    expect(ultimoA('con.cuenta@ejemplo.com')?.asunto).toMatch(/te invitó/);
  });
});

describe('C-ZONA-IDIOMA: el conductor que registra el equipo', () => {
  async function alta(zonaId: string, extra: Record<string, string>) {
    const e = await escena();
    await e.idiomaDeZona(MIAMI, 'en');
    const f = new FormData();
    for (const [k, v] of Object.entries({
      nombre: 'Carlos Ejemplo Pérez',
      zonaId,
      fechaNacimiento: '1990-04-12',
      cedula: 'V-20.123.456',
      marca: 'Motos Ejemplo',
      modelo: 'M150',
      color: 'Azul',
      anio: '2023',
      placa: 'AB1C23D',
      consentimiento: 'si',
      ...extra,
    }))
      f.set(k, v);
    for (const foto of ['doc_frente', 'cara', 'moto_frente', 'moto_placa', 'registro'])
      f.set(foto, new Blob([JPEG], { type: 'image/jpeg' }), `${foto}.jpg`);
    const r = await e.m.crudo('/datos/admin/kyc/alta-conductor', {
      method: 'POST',
      headers: { authorization: `Bearer ${e.admin.token}` },
      body: f,
    });
    const texto = await r.text();
    const u = await e.m.DB.prepare('SELECT idioma FROM usuarios WHERE nombre = ?')
      .bind('Carlos Ejemplo Pérez')
      .first<{ idioma: string }>();
    return { texto, idioma: u?.idioma };
  }

  it('su cuenta nace en el idioma de SU ciudad, no en el del panel de quien lo registra', async () => {
    // El equipo con el panel en español registra a alguien en una ciudad en inglés.
    const us = await alta(MIAMI, { telefono: '3055550123', placaEstado: 'FL', idioma: 'es' });
    expect(us.idioma, us.texto).toBe('en');
    // Y con el panel en inglés, a alguien en Venezuela (aunque la ciudad vieja diga inglés).
    const ve = await alta(VE, { telefono: '04241234567', idioma: 'en' });
    expect(ve.idioma, ve.texto).toBe('es');
  });
});

describe('C-ZONA-IDIOMA: los correos de casos de soporte', () => {
  it('quien no tiene cuenta usa el de la ciudad; con cuenta, el suyo', async () => {
    const { m, idiomaDeZona } = await escena();
    await idiomaDeZona(MIAMI, 'en');
    await m.DB.prepare(
      `INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, idioma)
       VALUES ('u-flota', 'flota@ejemplo.com', 'Flota Ejemplo', 'cliente', 'x', 'es')`,
    ).run();
    await m.DB.batch(
      (
        [
          ['sf-sin', MIAMI, null],
          ['sf-con', MIAMI, 'u-flota'],
          ['sf-ve', VE, null],
        ] as const
      ).map(([id, zona, usuario]) =>
        m.DB.prepare(
          'INSERT INTO socios_flota (id, nombre, zona_id, codigo, usuario_id) VALUES (?, ?, ?, ?, ?)',
        ).bind(id, `Flota ${id}`, zona, id.toUpperCase(), usuario),
      ),
    );
    await asignarCodigosPendientes(m.DB);
    const { results } = await m.DB.prepare(
      "SELECT ref_id, idioma FROM soporte_personas WHERE cargo = 'fleet_partner' ORDER BY ref_id",
    ).all();
    expect(results).toEqual([
      { ref_id: 'sf-con', idioma: 'es' },
      { ref_id: 'sf-sin', idioma: 'en' },
      { ref_id: 'sf-ve', idioma: 'es' },
    ]);
    // La puerta directa (el panel del Gerente) tampoco cae a español fijo.
    const p = await asegurarPersona(m.DB, {
      cargo: 'fleet_partner',
      refId: 'sf-directa',
      zonaId: MIAMI,
    });
    expect(p?.idioma).toBe('en');
  });
});

describe('C-ZONA-IDIOMA: la invitación a llevar un equipo', () => {
  it('sale en el idioma de la ciudad, y en Venezuela siempre en español', async () => {
    const { m, admin, idiomaDeZona } = await escena();
    await idiomaDeZona(MIAMI, 'en');
    const salidos = correos();
    for (const [id, zona] of [
      ['inv-us', MIAMI],
      ['inv-ve', VE],
    ]) {
      await m.DB.prepare(
        `INSERT INTO invitaciones_lider (id, nombre, zona_id, tipo, conductores, lider, lider_correo, contacto2_nombre, contacto2_telefono, creado_por, token)
         VALUES (?1, 'Equipo Ejemplo', ?2, 'taxi', 5, ?3, ?3, '', '', ?4, ?5)`,
      )
        .bind(id, zona, `${id}@ejemplo.com`, admin.id, `token-de-ejemplo-${id}`)
        .run();
      const env = { DB: m.DB, YAD_TOKEN: 'token-de-prueba-'.padEnd(40, 'x') } as never;
      expect(await mandarInvitacionLider(env, m.DB, id!, 'https://divoox.com')).toEqual({
        ok: true,
      });
    }
    expect(salidos.map((c) => c.texto.includes('your account'))).toEqual([true, false]);
  });
});

describe('C-ZONA-IDIOMA: el Gerente de una ciudad y su equipo de operaciones', () => {
  it('la cuenta que se crea al activar la ciudad nace en el idioma de la ciudad', async () => {
    const { m, idiomaDeZona } = await escena();
    await idiomaDeZona(MIAMI, 'en');
    const g = await activarZona(m.extra as never, m.DB, MIAMI, {
      nombre: 'Gerente Ejemplo',
      telefono: '+13055550123',
    });
    expect(g.cuentaNueva).toBe(true);
    expect(
      await m.DB.prepare('SELECT idioma FROM usuarios WHERE id = ?').bind(g.usuarioId).first(),
    ).toEqual({ idioma: 'en' });
  });

  it('el Gerente de Operaciones: el de la ciudad si no se eligió otro; el elegido si se eligió', async () => {
    const { m, admin, idiomaDeZona } = await escena();
    await idiomaDeZona(MIAMI, 'en');
    // El Gerente de Zona habla español: su idioma no es el de la persona que suma.
    await m.DB.prepare(
      `INSERT INTO agentes (id, nombre, correo, clave_hash, zona_id, idioma, estado, telefono)
       VALUES ('ag-ej', 'Gerente Ejemplo', 'gerente@ejemplo.com', 'x', ?, 'es', 'activo', '3055550100')`,
    )
      .bind(MIAMI)
      .run();
    const sumar = async (nombre: string, telefono: string, idioma?: string) => {
      const r = await m.llamar(
        'POST',
        '/datos/admin/agentes/ag-ej/operaciones',
        { nombre, telefono, idioma },
        admin.token,
      );
      expect(r.estado, JSON.stringify(r.datos)).toBe(201);
      return m.DB.prepare('SELECT idioma FROM gerentes_operaciones WHERE id = ?')
        .bind(r.datos.id)
        .first();
    };
    expect(await sumar('Carla Ejemplo', '3055550124')).toEqual({ idioma: 'en' });
    expect(await sumar('Luis Ejemplo', '3055550125', 'es')).toEqual({ idioma: 'es' });
  });
});
