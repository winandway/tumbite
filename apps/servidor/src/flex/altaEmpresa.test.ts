import { beforeEach, describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { usarTransporteCorreo } from '../correo';

/**
 * C-FLEX-ALTA-POR-EQUIPO (21 dic 2026, Somos China): el equipo crea la empresa de un tercero y le
 * entrega la propiedad con una invitación de dueño por correo. Nadie del equipo queda de miembro.
 */

type M = ReturnType<typeof mundo>;
const BASE = '/datos/v1/flex';
const ADMIN = '/datos/admin/flex/empresas';
const ENV = { YAD_TOKEN: 'token-de-prueba-'.padEnd(40, 'x') };
const correos: { para: string; texto: string }[] = [];
const tokenDe = (para: string) => {
  const c = [...correos].reverse().find((x) => x.para === para && x.texto.includes('/owner/'));
  return /owner\/([A-Za-z0-9_-]+)/.exec(c?.texto ?? '')?.[1] ?? '';
};

const alta = (correo: string) => ({
  empresa: {
    nombre: 'Somos China',
    razonSocial: 'Somos China Importaciones, C.A.',
    pais: 'VE',
    moneda: 'USD',
    numeroFiscal: 'J-50123456-7',
    direccionFiscal: 'Av. Principal, Caracas',
    representante: 'Li Wei',
  },
  centro: { nombre: 'Centro Caracas', direccion: 'Galpón 4, La Yaguara', ciudad: 'Caracas' },
  dueno: { nombre: 'Li Wei', correo },
  idioma: 'es',
});

async function registrar(m: M, correo: string, nombre = 'Li Wei') {
  const r = await m.llamar('POST', '/datos/cuentas/registro', {
    nombre,
    correo,
    clave: 'clave-segura-1',
    rol: 'cliente',
  });
  expect(r.estado).toBe(201);
  return { token: r.datos.token as string, id: r.datos.usuario.id as string };
}

beforeEach(() => {
  correos.length = 0;
  usarTransporteCorreo(async (_url, init) => {
    const b = JSON.parse(String(init?.body ?? '{}'));
    correos.push({ para: b.to?.[0]?.address, texto: String(b.text ?? '') });
    return new Response(JSON.stringify({ ok: true, id: 'c1' }), { status: 200 });
  });
});

describe('Flex · el equipo crea la empresa de un tercero (C-FLEX-ALTA-POR-EQUIPO)', () => {
  it('solo el equipo la crea; nace con su centro, sin miembros, y el dueño recibe su enlace', async () => {
    const m = mundo(ENV);
    const cliente = await m.cuenta('cliente');
    expect((await m.llamar('POST', ADMIN, alta('li@somoschina.cn'), cliente.token)).estado).toBe(
      403,
    );
    const admin = await m.cuenta('admin');
    const r = await m.llamar('POST', ADMIN, alta('li@somoschina.cn'), admin.token);
    expect(r.estado).toBe(201);
    expect(correos.some((x) => x.para === 'li@somoschina.cn')).toBe(true);
    const id = r.datos.empresa.id as string;
    const miembros = await m.DB.prepare(
      'SELECT COUNT(*) AS n FROM empresa_miembros WHERE empresa_id = ?',
    )
      .bind(id)
      .first<{ n: number }>();
    expect(miembros?.n).toBe(0);
    const centro = await m.DB.prepare(
      'SELECT ciudad, zona_horaria FROM empresa_centros WHERE empresa_id = ?',
    )
      .bind(id)
      .first<{ ciudad: string; zona_horaria: string }>();
    expect(centro).toEqual({ ciudad: 'Caracas', zona_horaria: 'America/Caracas' });
    // El equipo no entra a la empresa como si fuera de ella.
    expect((await m.llamar('GET', `${BASE}/empresas/${id}`, undefined, admin.token)).estado).toBe(
      404,
    );
    // Solo la huella del token queda en la base.
    const token = tokenDe('li@somoschina.cn');
    expect(token.length).toBeGreaterThan(30);
    const guardado = await m.DB.prepare(
      'SELECT token_hash FROM empresa_invitaciones_dueno WHERE empresa_id = ?',
    )
      .bind(id)
      .first<{ token_hash: string }>();
    expect(guardado?.token_hash).not.toContain(token);
    // Queda en las dos auditorías.
    const aud = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'flex.empresa.crear' AND objeto = ?",
    )
      .bind(id)
      .first<{ n: number }>();
    expect(aud?.n).toBe(1);
    // El mismo número fiscal no se crea dos veces.
    const otra = await m.llamar('POST', ADMIN, alta('otro@somoschina.cn'), admin.token);
    expect(otra.estado).toBe(409);
    // Y aparece en la lista del equipo con su invitación pendiente.
    const lista = await m.llamar('GET', ADMIN, undefined, admin.token);
    expect(lista.datos.empresas[0].invitacion.correo).toContain('@somoschina.cn');
    expect(lista.datos.empresas[0].dueno).toBeNull();
  });

  it('sin cuenta: el enlace le pone su clave, el correo queda confirmado y queda de dueño (sin SMS)', async () => {
    const m = mundo(ENV);
    const admin = await m.cuenta('admin');
    const r = await m.llamar('POST', ADMIN, alta('li@somoschina.cn'), admin.token);
    const id = r.datos.empresa.id as string;
    const token = tokenDe('li@somoschina.cn');
    const ver = await m.llamar('GET', `${BASE}/invitacion-dueno/${token}`);
    expect(ver.estado).toBe(200);
    expect(ver.datos.invitacion).toMatchObject({
      empresa: 'Somos China',
      correo: 'li@somoschina.cn',
      estado: 'pendiente',
      cuentaExiste: false,
    });
    // Otra persona con sesión no puede tomarla.
    const intruso = await m.cuenta('cliente');
    expect(
      (await m.llamar('POST', `${BASE}/invitacion-dueno/${token}/aceptar`, {}, intruso.token))
        .estado,
    ).toBe(403);
    const li = await registrar(m, 'LI@somoschina.cn');
    const ok = await m.llamar('POST', `${BASE}/invitacion-dueno/${token}/aceptar`, {}, li.token);
    expect(ok.estado).toBe(200);
    expect(ok.datos.empresaId).toBe(id);
    const u = await m.DB.prepare('SELECT correo_confirmado_en FROM usuarios WHERE id = ?')
      .bind(li.id)
      .first<{ correo_confirmado_en: string | null }>();
    expect(u?.correo_confirmado_en).toBeTruthy();
    const mias = await m.llamar('GET', `${BASE}/empresas`, undefined, li.token);
    expect(mias.datos.empresas).toEqual([expect.objectContaining({ id, rol: 'dueno' })]);
    const e = await m.DB.prepare('SELECT dueno_id FROM empresas WHERE id = ?')
      .bind(id)
      .first<{ dueno_id: string }>();
    expect(e?.dueno_id).toBe(li.id);
    // Uso único.
    expect(
      (await m.llamar('POST', `${BASE}/invitacion-dueno/${token}/aceptar`, {}, li.token)).estado,
    ).toBe(410);
  });

  it('una invitación nueva revoca la anterior; vencida no sirve', async () => {
    const m = mundo(ENV);
    const admin = await m.cuenta('admin');
    const r = await m.llamar('POST', ADMIN, alta('li@somoschina.cn'), admin.token);
    const id = r.datos.empresa.id as string;
    const viejo = tokenDe('li@somoschina.cn');
    const otra = await m.llamar(
      'POST',
      `${ADMIN}/${id}/dueno`,
      { nombre: 'Li Wei', correo: 'li@somoschina.cn' },
      admin.token,
    );
    expect(otra.estado).toBe(201);
    const nuevo = tokenDe('li@somoschina.cn');
    expect(nuevo).not.toBe(viejo);
    const li = await registrar(m, 'li@somoschina.cn');
    expect(
      (await m.llamar('POST', `${BASE}/invitacion-dueno/${viejo}/aceptar`, {}, li.token)).estado,
    ).toBe(410);
    await m.DB.prepare(
      "UPDATE empresa_invitaciones_dueno SET expira_en = datetime('now', '-1 hour') WHERE estado = 'pendiente'",
    ).run();
    const vencida = await m.llamar(
      'POST',
      `${BASE}/invitacion-dueno/${nuevo}/aceptar`,
      {},
      li.token,
    );
    expect(vencida.estado).toBe(410);
    expect(
      (await m.llamar('GET', `${BASE}/invitacion-dueno/${nuevo}`)).datos.invitacion.estado,
    ).toBe('vencida');
  });

  it('reenviar la invitación vencida manda un enlace nuevo a la misma persona, sin escribir el correo', async () => {
    const m = mundo(ENV);
    const admin = await m.cuenta('admin');
    const r = await m.llamar('POST', ADMIN, alta('li@somoschina.cn'), admin.token);
    const id = r.datos.empresa.id as string;
    const viejo = tokenDe('li@somoschina.cn');
    await m.DB.prepare(
      "UPDATE empresa_invitaciones_dueno SET expira_en = datetime('now', '-1 hour') WHERE estado = 'pendiente'",
    ).run();
    // La lista dice la ciudad del centro y que la invitación venció.
    const lista = await m.llamar('GET', ADMIN, undefined, admin.token);
    const fila = lista.datos.empresas.find((e: { id: string }) => e.id === id);
    expect(fila.ciudad).toBe('Caracas');
    expect(fila.invitacion.vencida).toBe(true);
    const re = await m.llamar('POST', `${ADMIN}/${id}/dueno/reenviar`, {}, admin.token);
    expect(re.estado).toBe(201);
    const nuevo = tokenDe('li@somoschina.cn');
    expect(nuevo).not.toBe(viejo);
    const li = await registrar(m, 'li@somoschina.cn');
    const ok = await m.llamar('POST', `${BASE}/invitacion-dueno/${nuevo}/aceptar`, {}, li.token);
    expect(ok.estado).toBe(200);
    // Sin invitación pendiente no hay nada que reenviar.
    expect((await m.llamar('POST', `${ADMIN}/${id}/dueno/reenviar`, {}, admin.token)).estado).toBe(
      404,
    );
    const auditoria = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'flex.empresa.reenviar_dueno'",
    ).first<{ n: number }>();
    expect(auditoria?.n).toBe(1);
  });

  it('pasar la propiedad: el dueño anterior queda como operaciones', async () => {
    const m = mundo(ENV);
    const admin = await m.cuenta('admin');
    const r = await m.llamar('POST', ADMIN, alta('li@somoschina.cn'), admin.token);
    const id = r.datos.empresa.id as string;
    const li = await registrar(m, 'li@somoschina.cn');
    await m.llamar(
      'POST',
      `${BASE}/invitacion-dueno/${tokenDe('li@somoschina.cn')}/aceptar`,
      {},
      li.token,
    );
    // El dueño se la pasa a su gerente en Venezuela.
    const pase = await m.llamar(
      'POST',
      `${BASE}/empresas/${id}/dueno`,
      { nombre: 'Ana Pérez', correo: 'ana@somoschina.com.ve' },
      li.token,
    );
    expect(pase.estado).toBe(201);
    const ana = await registrar(m, 'ana@somoschina.com.ve', 'Ana Pérez');
    const ok = await m.llamar(
      'POST',
      `${BASE}/invitacion-dueno/${tokenDe('ana@somoschina.com.ve')}/aceptar`,
      {},
      ana.token,
    );
    expect(ok.estado).toBe(200);
    const roles = await m.DB.prepare(
      'SELECT usuario_id, rol FROM empresa_miembros WHERE empresa_id = ? ORDER BY rol',
    )
      .bind(id)
      .all<{ usuario_id: string; rol: string }>();
    expect(roles.results).toEqual([
      { usuario_id: ana.id, rol: 'dueno' },
      { usuario_id: li.id, rol: 'operaciones' },
    ]);
    // Quien ya no es dueño no puede pasarla otra vez.
    expect(
      (
        await m.llamar(
          'POST',
          `${BASE}/empresas/${id}/dueno`,
          { nombre: 'X Y', correo: 'x@somoschina.cn' },
          li.token,
        )
      ).estado,
    ).toBe(403);
    // El equipo también puede pasarla (la ficha muestra el historial).
    const ficha = await m.llamar('GET', `${ADMIN}/${id}`, undefined, admin.token);
    expect(ficha.datos.invitaciones.map((i: { estado: string }) => i.estado)).toEqual([
      'aceptada',
      'aceptada',
    ]);
  });
});
