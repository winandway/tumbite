import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { abrirComida, escenarioVe } from './pruebas/comidaVe';
import { MENSAJE_CODIGO_EQUIPO_EN_CLIENTES } from './programaReferidos';

/**
 * C-EQUIPO-LIDER-CUENTA, C-EQUIPO-LIDER-REYES, C-EQUIPO-LIDER-AVISO y C-EQUIPO-CODIGO-NO-SE-PIERDE
 * (29 nov 2026, Richard: «a Yuswaldo le sale todo en cero aunque hay gente registrada con su código») —
 * todos los países.
 *
 * Causa real (producción, solo lectura): el equipo de Yuswaldo lo creó el equipo de Divoox como línea
 * (invitación de líder). Quien se registra con el código de una línea queda como SOLICITUD
 * (`pedidos_linea`) hasta que el líder lo acepta, y «Registrados» solo contaba `miembros_equipo`; la
 * pantalla «Mi equipo» ni siquiera mostraba las solicitudes. Además el código se perdía en silencio si
 * fallaba después de crear la cuenta, y en la app de clientes el código del equipo se rechazaba sin
 * decir que era para Driver.
 */
const MIAMI = 'US-FL-MIAMI';
const EL_VIGIA_LUGAR = {
  pais: 'VE',
  estado: 'L',
  municipio: 'Alberto Adriani',
  ciudad: 'El Vigía',
  lugarId: 'gn:3830307',
  lat: 8.6219,
  lng: -71.6506,
};

async function escenario() {
  const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' }, { host: 'staging.tumbite.com' });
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
  async function registrar(codigo: string, extra: Record<string, unknown> = {}) {
    const r = await m.llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Nico Nuevo',
      correo: `nico-${Math.random().toString(36).slice(2)}@ejemplo.com`,
      clave: 'clave-segura-1',
      rol: 'repartidor',
      telefono: '+13055550909',
      invitacion: codigo,
      ...extra,
    });
    return r;
  }
  const verEquipo = async (token: string) =>
    (await m.llamar('GET', '/datos/repartidor/invitaciones', undefined, token)).datos.equipo;
  return { m, admin, conductor, registrar, verEquipo };
}

async function conLinea() {
  const e = await escenario();
  const lider = await e.conductor('Lidia Líder', '+13055550101');
  const r = await e.m.llamar(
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
    e.admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  return { ...e, lider, codigo: r.datos.linea.codigo as string, equipoId: r.datos.linea.id };
}

async function conEquipo() {
  const e = await escenario();
  const lider = await e.conductor('Luis Líder', '+13055550111');
  const r = await e.m.llamar(
    'POST',
    '/datos/admin/equipos',
    { nombre: 'Equipo Norte', zonaId: MIAMI, lider: '+13055550111' },
    e.admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  return { ...e, lider, codigo: r.datos.equipo.codigo as string, equipoId: r.datos.equipo.id };
}

describe('C-EQUIPO-LIDER-CUENTA · quien se registra con el código cuenta desde ese momento', () => {
  // C-EQUIPO-GERENTE-DIRECTO (30 nov 2026): el equipo de Yuswaldo nació como «línea»; con el modelo de
  // un solo Gerente de Zona quien entra con su código queda DIRECTO de miembro, sin solicitud.
  it('equipo de Gerente de Zona (como el de Yuswaldo): entra directo de miembro y cuenta una vez', async () => {
    const { lider, codigo, registrar, verEquipo } = await conLinea();
    expect((await verEquipo(lider.token)).registrados).toBe(0);
    const r = await registrar(codigo);
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const eq = await verEquipo(lider.token);
    expect(eq.registrados).toBe(1);
    expect(eq.contadores).toMatchObject({ registrados: 1, solicitudes: 0, listos: 0, lesFalta: 1 });
    expect(eq.personas[0]).toMatchObject({ nombre: 'Nico Nuevo', estado: 'miembro', puede: false });
    // La app que ya está en las tiendas lee `miembros`: también lo ve.
    expect(eq.miembros).toHaveLength(1);
  });

  it('«Se registró el …» es el día que creó su cuenta, aunque lo hayan puesto en el equipo después', async () => {
    const { m, lider, equipoId, verEquipo } = await conLinea();
    const ana = await m.cuenta('repartidor', 'Ana Antes');
    await m.DB.prepare("UPDATE usuarios SET creado_en = '2026-11-01 10:00:00' WHERE id = ?")
      .bind(ana.id)
      .run();
    await m.DB.prepare('INSERT INTO miembros_equipo (usuario_id, equipo_id) VALUES (?, ?)')
      .bind(ana.id, equipoId)
      .run();
    const eq = await verEquipo(lider.token);
    expect(eq.personas[0].desde).toBe('2026-11-01 10:00:00');
  });

  it('equipo de referidos: cuenta y queda como miembro al registrarse', async () => {
    const { lider, codigo, registrar, verEquipo } = await conEquipo();
    expect((await registrar(codigo)).estado).toBe(201);
    const eq = await verEquipo(lider.token);
    expect(eq.contadores).toMatchObject({ registrados: 1, solicitudes: 0 });
    expect(eq.personas[0].estado).toBe('miembro');
  });

  it('el superadmin ve el mismo número, ya como miembro', async () => {
    const { m, admin, codigo, registrar, equipoId } = await conLinea();
    await registrar(codigo);
    const r = await m.llamar('GET', `/datos/admin/equipos/${equipoId}`, undefined, admin.token);
    expect(r.datos.equipo.registrados).toBe(1);
    expect(r.datos.miembros[0].estado).toBe('miembro');
  });
});

describe('C-EQUIPO-LIDER-REYES · el líder ve a cada uno con su luz, sin datos sensibles', () => {
  it('cada persona trae conectado, la luz, qué le falta y su celular; nada de documentos ni correo', async () => {
    const { lider, codigo, registrar, verEquipo } = await conEquipo();
    await registrar(codigo);
    const p = (await verEquipo(lider.token)).personas[0];
    expect(p.telefono).toBe('+13055550909');
    expect(p.conectado).toBe(false);
    expect(p.puede).toBe(false);
    expect(p.faltan.length).toBeGreaterThan(0);
    expect(
      p.faltan.every((f: { quien: string }) =>
        ['conductor', 'equipo', 'sistema'].includes(f.quien),
      ),
    ).toBe(true);
    expect(p.total).toBeGreaterThan(p.hechos);
    const texto = JSON.stringify(p);
    for (const prohibido of ['correo', '@ejemplo.com', 'doc_frente', 'selfie', 'cedula', 'saldo'])
      expect(texto).not.toContain(prohibido);
  });

  it('solo su propio equipo: pedir el de otro es 403, y un conductor sin equipo no ve a nadie', async () => {
    const { m, conductor, codigo, registrar, equipoId } = await conEquipo();
    await registrar(codigo);
    const otro = await conductor('Otro Líder', '+13055550122');
    const ajeno = await m.llamar(
      'GET',
      `/datos/repartidor/mi-equipo?equipo=${equipoId}`,
      undefined,
      otro.token,
    );
    expect(ajeno.estado).toBe(403);
    const propio = await m.llamar('GET', '/datos/repartidor/mi-equipo', undefined, otro.token);
    expect(propio.datos.equipo).toBeNull();
  });

  it('el líder lee su equipo por la ruta propia', async () => {
    const { m, lider, codigo, registrar, equipoId } = await conEquipo();
    await registrar(codigo);
    const r = await m.llamar(
      'GET',
      `/datos/repartidor/mi-equipo?equipo=${equipoId}`,
      undefined,
      lider.token,
    );
    expect(r.estado).toBe(200);
    expect(r.datos.equipo.contadores.registrados).toBe(1);
    expect(r.datos.equipo.enlace).toContain(`/join/${r.datos.equipo.codigo}`);
  });
});

describe('C-EQUIPO-LIDER-AVISO · el líder se entera en el momento', () => {
  const avisos = (m: Awaited<ReturnType<typeof escenario>>['m'], id: string) =>
    m.DB.prepare('SELECT tipo, titulo_es, cuerpo_es FROM avisos_enviados WHERE usuario_id = ?')
      .bind(id)
      .all<{ tipo: string | null; titulo_es: string; cuerpo_es: string }>();

  it('equipo: aviso en su campana al registrarse alguien con su código', async () => {
    const { m, lider, codigo, registrar } = await conEquipo();
    await registrar(codigo);
    const { results } = await avisos(m, lider.id);
    expect(results.some((a) => a.titulo_es === 'Alguien entró con tu código')).toBe(true);
    expect(results.find((a) => a.titulo_es === 'Alguien entró con tu código')?.cuerpo_es).toContain(
      'Nico Nuevo',
    );
  });

  it('Gerente de Zona: el aviso dice «equipo» (no «línea»), lo manda a «Mi equipo» y no pide aceptar', async () => {
    const { m, lider, codigo, registrar } = await conLinea();
    await registrar(codigo);
    const a = (await avisos(m, lider.id)).results.find(
      (x) => x.titulo_es === 'Alguien entró con tu código',
    );
    expect(a?.cuerpo_es).toContain('«Mi equipo»');
    expect(a?.cuerpo_es).not.toContain('línea');
    expect(a?.cuerpo_es).not.toMatch(/Acépt/);
  });
});

describe('C-EQUIPO-CODIGO-NO-SE-PIERDE · el código nunca se pierde en silencio', () => {
  it('código de una línea de otra ciudad: se dice ANTES en su casilla y no se crea la cuenta a medias', async () => {
    // El Vigía abierto para conductores y una línea de Miami.
    const e = await escenarioVe();
    expect((await abrirComida(e)).estado).toBe(201);
    const m = e.m;
    const lider = await m.cuenta('repartidor', 'Lidia Líder');
    await m.DB.prepare(
      "UPDATE usuarios SET telefono = '+13055550101', telefono_canonico = '13055550101', zona_id = ? WHERE id = ?",
    )
      .bind(MIAMI, lider.id)
      .run();
    const l = await m.llamar(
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
      e.admin.token,
    );
    expect(l.estado, JSON.stringify(l.datos)).toBe(201);
    const r = await m.llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Nico Nuevo',
      correo: `nico-${Math.random().toString(36).slice(2)}@ejemplo.com`,
      clave: 'clave-segura-1',
      rol: 'repartidor',
      telefono: '+584247000001',
      invitacion: l.datos.linea.codigo,
      lugar: EL_VIGIA_LUGAR,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(409);
    expect(JSON.stringify(r.datos)).toContain('invitacion');
    const n = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM usuarios WHERE nombre = 'Nico Nuevo'",
    ).first<{
      n: number;
    }>();
    expect(n?.n).toBe(0);
  });

  it('en la app de clientes, el código de un equipo dice que es para Divoox Driver', async () => {
    const { m, codigo } = await conEquipo();
    const r = await m.llamar('POST', '/datos/cuentas/registro', {
      nombre: 'Clara Cliente',
      correo: `clara-${Math.random().toString(36).slice(2)}@ejemplo.com`,
      clave: 'clave-segura-1',
      rol: 'cliente',
      invitacion: codigo,
    });
    expect(r.estado).toBe(409);
    expect(JSON.stringify(r.datos)).toContain('Divoox Driver');
    expect(MENSAJE_CODIGO_EQUIPO_EN_CLIENTES).toContain('Divoox Driver');
  });
});

describe('C-FICHA-FALTA · «Mi equipo» del Gerente: contadores y la ficha de lo que falta', () => {
  it('cuenta conectados, trabajando, registrados y directos; cada falta trae su detalle', async () => {
    const { m, lider, codigo, registrar, verEquipo, equipoId, conductor } = await conLinea();
    // Entró con su código (directo).
    expect((await registrar(codigo)).estado).toBe(201);
    // Lo puso el equipo de Divoox desde su ficha (no es directo) y está en una carrera ahora.
    const puesto = await conductor('Pedro Puesto', '+13055550303');
    await m.DB.prepare('INSERT INTO miembros_equipo (usuario_id, equipo_id) VALUES (?, ?)')
      .bind(puesto.id, equipoId)
      .run();
    await m.DB.prepare(
      "INSERT INTO vehiculos (id, conductor_id, tipo) VALUES ('v-ahora', ?, 'moto')",
    )
      .bind(puesto.id)
      .run();
    await m.DB.prepare(
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, vehiculo_id, zona_id, estado_general)
       VALUES ('op-ahora', 'moto', 'viaje_pasajero', ?, ?, 'v-ahora', ?, 'en_curso')`,
    )
      .bind(lider.id, puesto.id, MIAMI)
      .run();
    const eq = await verEquipo(lider.token);
    expect(eq.contadores).toMatchObject({ registrados: 2, directos: 1, trabajando: 1 });
    const nico = eq.personas.find((p: { nombre: string }) => p.nombre === 'Nico Nuevo');
    expect(nico).toMatchObject({ directo: true, trabajando: false });
    expect(eq.personas.find((p: { nombre: string }) => p.nombre === 'Pedro Puesto')).toMatchObject({
      directo: false,
      trabajando: true,
    });
    // La falta detallada (la misma que ve el conductor en Driver) viaja con el paso.
    expect(
      nico.faltan.some((f: { falta?: string }) => typeof f.falta === 'string' && f.falta.length),
    ).toBe(true);
  });
});

/**
 * C-EQUIPO-SIN-ACEPTAR (1 dic 2026, Richard: «¿para qué va a aceptarlo? Es su equipo… con 300 Gerentes y
 * 2.000 personas no podemos depender de que alguien acepte») — todos los países. Quien se registra con
 * el código de un Gerente de Zona aparece en su «Mi equipo» como miembro AL INSTANTE, sin ningún paso,
 * y el Gerente recibe el aviso. Una solicitud vieja que quedara «pendiente» también se ve como miembro.
 * Comprobado en ROJO: con la vista vieja, la solicitud pendiente salía como «solicitud» (por aceptar).
 */
describe('C-EQUIPO-SIN-ACEPTAR', () => {
  it('se registra con el código del Gerente → aparece en su «Mi equipo» sin ningún paso', async () => {
    const e = await conLinea();
    const r = await e.registrar(e.codigo);
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const nuevo = r.datos.usuario.id as string;
    const eq = await e.verEquipo(e.lider.token);
    const p = (eq.personas as { id: string; estado: string }[]).find((x) => x.id === nuevo);
    expect(p?.estado).toBe('miembro');
    const fila = await e.m.DB.prepare('SELECT equipo_id FROM miembros_equipo WHERE usuario_id = ?')
      .bind(nuevo)
      .first<{ equipo_id: string }>();
    expect(fila?.equipo_id).toBe(e.equipoId);
    expect(eq.contadores.solicitudes).toBe(0);
    const aviso = await e.m.DB.prepare(
      "SELECT 1 AS si FROM avisos_enviados WHERE usuario_id = ? AND datos_json LIKE '%equipo_nuevo%'",
    )
      .bind(e.lider.id)
      .first();
    expect(aviso).not.toBeNull();
  });

  it('una solicitud vieja «pendiente» se ve como miembro, nunca «por aceptar»', async () => {
    const e = await conLinea();
    const viejo = await e.conductor('Vico Viejo', '+13055550303');
    await e.m.DB.prepare(
      "INSERT INTO pedidos_linea (usuario_id, equipo_id, estado) VALUES (?, ?, 'pendiente')",
    )
      .bind(viejo.id, e.equipoId)
      .run();
    const eq = await e.verEquipo(e.lider.token);
    const p = (eq.personas as { id: string; estado: string }[]).find((x) => x.id === viejo.id);
    expect(p?.estado).toBe('miembro');
    expect(eq.contadores.solicitudes).toBe(0);
  });
});
