import { describe, expect, it } from 'vitest';
import { PERMISO_KYC_REVISAR, permisoGerente } from '@tumbite/compartido';
import { mundo } from '../pruebas/agentesMundo';

/**
 * C-KYC-ZONA (15 dic 2026, Richard por Gerencia, con Loriana y Fernando en Valencia) — todos los
 * países. Los Gerentes de su zona revisan y deciden la verificación de los conductores de SU ciudad,
 * con la misma ficha de Verificaciones del superadmin, a través de un puente acotado:
 * - el permiso «kyc.revisar» nace cerrado;
 * - solo conductores, solo su ciudad, y solo lo que el robot ya miró (el robot va primero);
 * - solo las rutas de verificación (nada más del superadmin);
 * - cada decisión queda a nombre de la persona (cuenta de sistema «Nombre · Gerente de Zona»).
 */
const OTRA = 'VE-CAR-VALENCIA';

async function escenario() {
  const m = await mundo();
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, activa) VALUES (?, 'Valencia', 'VE', 'USD', 'America/Caracas', 10.16, -68.0, 1)",
  )
    .bind(OTRA)
    .run();
  const a = await m.agente('Gerente De Ejemplo');
  const enviar = async (id: string, minutos: number) =>
    m.DB.prepare(
      `INSERT INTO kyc (usuario_id, estado, doc_tipo, doc_frente, selfie, enviado_en)
       VALUES (?, 'pendiente', 'identificacion', 'kyc/doc', 'kyc/cara', datetime('now', ?))`,
    )
      .bind(id, `-${minutos} minutes`)
      .run();
  const suyo = await m.conductor('Conductor De Ejemplo Uno');
  await enviar(suyo.id, 90);
  const reciente = await m.conductor('Conductor De Ejemplo Dos');
  await enviar(reciente.id, 2);
  const ajeno = await m.conductor('Conductor De Ejemplo Tres', 0, OTRA);
  await enviar(ajeno.id, 90);
  const comercio = await m.e.m.cuenta('restaurante', 'Comercio De Ejemplo');
  const encender = async (activo = true) => {
    const r = await m.admin('PUT', 'permisos-gerentes', {
      tipo: 'gerente',
      id: a.id,
      permiso: PERMISO_KYC_REVISAR,
      activo,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  };
  return { m, a, suyo, reciente, ajeno, comercio, encender };
}

type Fila = { id: string };

describe('C-KYC-ZONA: verificaciones de la zona para los Gerentes', () => {
  it('el permiso está construido, es delegable, sirve a los dos papeles y nace cerrado', async () => {
    const p = permisoGerente(PERMISO_KYC_REVISAR);
    expect(p?.construido).toBe(true);
    expect(p?.delegable).toBe(true);
    expect(p?.papeles).toEqual(expect.arrayContaining(['gerente', 'operaciones']));
    const { m, a } = await escenario();
    const r = await m.como(a.cookie, 'GET', 'admin/kyc');
    expect(r.estado).toBe(403);
  });

  it('con el permiso ve solo los conductores de su ciudad que el robot ya miró', async () => {
    const { m, a, suyo, reciente, ajeno, encender } = await escenario();
    await encender();
    const r = await m.como(
      a.cookie,
      'GET',
      'admin/kyc?estado=pendiente&zona=' + OTRA + '&tipo=comercios',
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const ids = (r.datos.solicitudes as Fila[]).map((f) => f.id);
    expect(ids).toContain(suyo.id);
    expect(ids).not.toContain(reciente.id); // el robot va primero
    expect(ids).not.toContain(ajeno.id); // otra ciudad, aunque la pida
    expect(r.res.headers.get('cache-control')).toContain('no-store');
  });

  it('un permiso o una foto de camión no le cae en la bandeja: solo lo decide el equipo de Divoox', async () => {
    const { m, a, encender } = await escenario();
    await encender();
    const camionero = await m.conductor('Camionero De Ejemplo');
    await m.DB.batch([
      m.DB.prepare(
        `INSERT INTO kyc (usuario_id, estado, doc_tipo, doc_frente, selfie, enviado_en, revisado_en)
         VALUES (?, 'aprobado', 'identificacion', 'kyc/doc', 'kyc/cara', datetime('now', '-2 days'), datetime('now', '-1 day'))`,
      ).bind(camionero.id),
      m.DB.prepare(
        "INSERT INTO vehiculos (id, conductor_id, tipo, placa, estado) VALUES ('camion-ejemplo', ?, 'carro', 'EJEMPLO1', 'aprobado')",
      ).bind(camionero.id),
      ...['rotc', 'foto'].map((tipo) =>
        m.DB.prepare(
          `INSERT INTO camiones_permisos (id, vehiculo_id, conductor_id, tipo, archivo, clave, creado_en)
           VALUES (?1, 'camion-ejemplo', ?2, ?1, 'image/jpeg', ?1, datetime('now', '-1 hour'))`,
        ).bind(tipo, camionero.id),
      ),
    ]);
    const ver = async (como: 'gerente' | 'equipo', estado: string) => {
      const ruta = `kyc?estado=${estado}&cuentas=todas`;
      const r =
        como === 'gerente'
          ? await m.como(a.cookie, 'GET', `admin/${ruta}`)
          : await m.admin('GET', ruta);
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      return r.datos as { solicitudes: Fila[]; totales?: Record<string, number> };
    };
    const esta = async (como: 'gerente' | 'equipo') => {
      const listas = [];
      for (const e of ['cuentas_nuevas', 'por_revisar'])
        listas.push(...(await ver(como, e)).solicitudes);
      return listas.some((f) => f.id === camionero.id);
    };
    expect(await esta('equipo')).toBe(true);
    expect(await esta('gerente')).toBe(false);
  });

  it('fuera de las rutas de verificación, el puente no abre nada', async () => {
    const { m, a, encender } = await escenario();
    await encender();
    for (const ruta of [
      'admin/usuarios',
      'admin/agentes',
      'admin/camila/hilos',
      'admin/permisos-gerentes',
    ])
      expect((await m.como(a.cookie, 'GET', ruta)).estado, ruta).toBe(403);
  });

  it('la ficha de otra ciudad o de un comercio no se abre', async () => {
    const { m, a, suyo, ajeno, comercio, encender } = await escenario();
    await encender();
    expect((await m.como(a.cookie, 'GET', `admin/kyc/${suyo.id}`)).estado).toBe(200);
    expect((await m.como(a.cookie, 'GET', `admin/kyc/${ajeno.id}`)).estado).not.toBe(200);
    expect((await m.como(a.cookie, 'GET', `admin/kyc/${comercio.id}`)).estado).toBe(404);
    expect(
      (await m.como(a.cookie, 'PATCH', `admin/kyc/${ajeno.id}`, { estado: 'aprobado' })).estado,
    ).not.toBe(200);
  });

  it('aprobar deja la decisión a su nombre y la base la acepta como del equipo', async () => {
    const { m, a, suyo, encender } = await escenario();
    await encender();
    const r = await m.como(a.cookie, 'PATCH', `admin/kyc/${suyo.id}`, { estado: 'aprobado' });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const k = await m.DB.prepare('SELECT estado, revisado_por FROM kyc WHERE usuario_id = ?')
      .bind(suyo.id)
      .first<{ estado: string; revisado_por: string }>();
    expect(k).toEqual({ estado: 'aprobado', revisado_por: `gerencia-gz-${a.id}` });
    const u = await m.DB.prepare('SELECT nombre, rol, activo FROM usuarios WHERE id = ?')
      .bind(k?.revisado_por)
      .first<{ nombre: string; rol: string; activo: number }>();
    expect(u).toEqual({ nombre: 'Gerente De Ejemplo · Gerente de Zona', rol: 'admin', activo: 0 });
    // Nadie entra con esa cuenta: no tiene clave.
    const entrar = await m.e.m.llamar('POST', '/datos/auth/login', {
      correo: `gerencia-gz-${a.id}@gerencia.divoox.invalid`,
      clave: '-',
    });
    expect(entrar.estado).not.toBe(200);
  });

  it('«Envíales lo que falta por WhatsApp» abre para UNA persona de su ciudad; ajustes, zona, otra ciudad y comercios no (C-GERENTE-FICHA-SIN-ERRORES)', async () => {
    const { m, a, suyo, ajeno, comercio, encender } = await escenario();
    // Sin el permiso, nada abre.
    expect(
      (await m.como(a.cookie, 'POST', `admin/camila/whatsapp/${suyo.id}`, { soloVista: true }))
        .estado,
    ).toBe(403);
    await encender();
    // La vista previa de su conductor (lo que hace la ventana «WhatsApp: ¿qué falta?»).
    const vista = await m.como(a.cookie, 'POST', `admin/camila/whatsapp/${suyo.id}`, {
      soloVista: true,
    });
    expect(vista.estado, JSON.stringify(vista.datos)).toBe(200);
    expect(vista.datos.vista).toBeTruthy();
    // Confirmar con el canal sin configurar: no sale nada y lo dice (nunca un error mudo).
    const mando = await m.como(a.cookie, 'POST', `admin/camila/whatsapp/${suyo.id}`, {
      confirmar: true,
    });
    expect(mando.estado, JSON.stringify(mando.datos)).toBe(200);
    expect(mando.datos.enviado).toBe(false);
    // De otra ciudad o de un comercio: como si no existiera.
    expect(
      (await m.como(a.cookie, 'POST', `admin/camila/whatsapp/${ajeno.id}`, { soloVista: true }))
        .estado,
    ).not.toBe(200);
    expect(
      (await m.como(a.cookie, 'POST', `admin/camila/whatsapp/${comercio.id}`, { soloVista: true }))
        .estado,
    ).toBe(404);
    // Nada del canal ni del envío masivo por zona.
    for (const [metodo, ruta, cuerpo] of [
      ['GET', 'admin/camila/whatsapp', undefined],
      ['PUT', 'admin/camila/whatsapp', { activo: true }],
      ['POST', 'admin/camila/whatsapp/plantillas/sincronizar', {}],
      ['GET', 'admin/camila/whatsapp/zona/VE-CAR-VALENCIA', undefined],
      ['POST', 'admin/camila/whatsapp/zona/VE-CAR-VALENCIA', { ids: [suyo.id], confirmar: true }],
    ] as const) {
      const r = await m.como(a.cookie, metodo, ruta, cuerpo);
      expect(r.estado, `${metodo} ${ruta}`).toBe(403);
    }
  });

  it('al apagar el permiso se cierra de inmediato', async () => {
    const { m, a, encender } = await escenario();
    await encender();
    expect((await m.como(a.cookie, 'GET', 'admin/kyc')).estado).toBe(200);
    await encender(false);
    expect((await m.como(a.cookie, 'GET', 'admin/kyc')).estado).toBe(403);
  });
});

it('C-FICHA-ZONA consultar originales no concede decisiones ni acceso a otras ciudades', async () => {
  const { m, a, suyo, ajeno } = await escenario();
  const permiso = await m.admin('PUT', 'permisos-gerentes', {
    tipo: 'gerente',
    id: a.id,
    permiso: 'ficha.originales',
    activo: true,
  });
  expect(permiso.estado).toBe(200);
  expect((await m.como(a.cookie, 'GET', 'drivers/' + ajeno.id + '/case')).estado).toBe(404);
  expect(
    (await m.como(a.cookie, 'POST', 'drivers/search', { texto: 'Ejemplo Tres' })).datos.personas,
  ).toEqual([]);
  expect((await m.como(a.cookie, 'GET', 'admin/kyc/' + ajeno.id + '/foto/selfie')).estado).toBe(
    404,
  );
  expect(
    (await m.como(a.cookie, 'PATCH', 'admin/kyc/' + suyo.id, { estado: 'aprobado' })).estado,
  ).toBe(403);
  expect(
    (
      await m.como(a.cookie, 'POST', 'drivers/' + suyo.id + '/correction', {
        clave: 'cara',
        motivo: 'Foto borrosa',
        bloquear: true,
      })
    ).estado,
  ).not.toBe(200);
  await m.como(a.cookie, 'GET', 'admin/kyc/' + suyo.id + '/foto/selfie');
  expect(
    await m.DB.prepare(
      "SELECT 1 FROM agente_acciones WHERE accion='consulta_original' AND agente_id=?",
    )
      .bind(a.id)
      .first(),
  ).toBeTruthy();
});
it('C-FICHA-ZONA pide una corrección con plazo una sola vez sin levantar ni crear bloqueos inmediatos', async () => {
  const { m, a, suyo } = await escenario();
  const corregir = () =>
    m.como(a.cookie, 'POST', 'drivers/' + suyo.id + '/correction', {
      clave: 'cara',
      motivo: 'Repite la imagen con luz',
    });
  const r = await corregir();
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  expect(r.datos.bloqueado).toBe(false);
  expect((await corregir()).estado).toBe(409);
});

it('el gerente no puede decidir en su propia ficha ni sobre su vehículo', async () => {
  const { m, a, suyo, encender } = await escenario();
  await encender();
  await m.DB.prepare('UPDATE agentes SET usuario_id=? WHERE id=?').bind(suyo.id, a.id).run();
  await m.DB.prepare(
    "INSERT INTO vehiculos(id,conductor_id,tipo,marca,modelo,placa,estado) VALUES ('veh-propio',?,'moto','Marca','Modelo','ZZ00001','en_revision')",
  )
    .bind(suyo.id)
    .run();
  for (const [metodo, ruta] of [
    ['PATCH', `admin/kyc/${suyo.id}`],
    ['PUT', 'admin/vehiculos/veh-propio'],
    ['PUT', 'admin/vehiculos/veh-propio/documentos/doc'],
  ] as const) {
    const r = await m.como(a.cookie, metodo, ruta, { estado: 'aprobado' });
    expect(r.estado).toBe(403);
    expect(JSON.stringify(r.datos)).toContain('revision_propia');
  }
});
