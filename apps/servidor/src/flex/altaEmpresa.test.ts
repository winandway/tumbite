import { beforeEach, describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { usarTransporteCorreo } from '../correo';

/**
 * C-FLEX-ALTA-POR-EQUIPO (21 dic 2026, importadora de China): el equipo crea la empresa de un tercero y le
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
    nombre: 'Importadora de China',
    razonSocial: 'Importadora de China Importaciones, C.A.',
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
    expect(
      (await m.llamar('POST', ADMIN, alta('li@importadora.example.com'), cliente.token)).estado,
    ).toBe(403);
    const admin = await m.cuenta('admin');
    const r = await m.llamar('POST', ADMIN, alta('li@importadora.example.com'), admin.token);
    expect(r.estado).toBe(201);
    expect(correos.some((x) => x.para === 'li@importadora.example.com')).toBe(true);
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
    const token = tokenDe('li@importadora.example.com');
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
    const otra = await m.llamar('POST', ADMIN, alta('otro@importadora.example.com'), admin.token);
    expect(otra.estado).toBe(409);
    // Y aparece en la lista del equipo con su invitación pendiente.
    const lista = await m.llamar('GET', ADMIN, undefined, admin.token);
    expect(lista.datos.empresas[0].invitacion.correo).toContain('@importadora.example.com');
    expect(lista.datos.empresas[0].dueno).toBeNull();
    // La ficha dice que la invitación es de una empresa nueva y que esa persona todavía no tiene cuenta.
    const ficha = await m.llamar('GET', `${ADMIN}/${id}`, undefined, admin.token);
    expect(ficha.datos.invitaciones[0]).toMatchObject({ motivo: 'alta', cuentaExiste: false });
  });

  it('sin cuenta: el enlace le pone su clave, el correo queda confirmado y queda de dueño (sin SMS)', async () => {
    const m = mundo(ENV);
    const admin = await m.cuenta('admin');
    const r = await m.llamar('POST', ADMIN, alta('li@importadora.example.com'), admin.token);
    const id = r.datos.empresa.id as string;
    const token = tokenDe('li@importadora.example.com');
    const ver = await m.llamar('GET', `${BASE}/invitacion-dueno/${token}`);
    expect(ver.estado).toBe(200);
    expect(ver.datos.invitacion).toMatchObject({
      empresa: 'Importadora de China',
      correo: 'li@importadora.example.com',
      estado: 'pendiente',
      cuentaExiste: false,
    });
    // Otra persona con sesión no puede tomarla.
    const intruso = await m.cuenta('cliente');
    expect(
      (await m.llamar('POST', `${BASE}/invitacion-dueno/${token}/aceptar`, {}, intruso.token))
        .estado,
    ).toBe(403);
    const li = await registrar(m, 'LI@importadora.example.com');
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
    const r = await m.llamar('POST', ADMIN, alta('li@importadora.example.com'), admin.token);
    const id = r.datos.empresa.id as string;
    const viejo = tokenDe('li@importadora.example.com');
    const otra = await m.llamar(
      'POST',
      `${ADMIN}/${id}/dueno`,
      { nombre: 'Li Wei', correo: 'li@importadora.example.com' },
      admin.token,
    );
    expect(otra.estado).toBe(201);
    const nuevo = tokenDe('li@importadora.example.com');
    expect(nuevo).not.toBe(viejo);
    const li = await registrar(m, 'li@importadora.example.com');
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

  it('C-DOMINIO-DIVISIONES: el enlace del dueño va a divoox.com hasta que se enciende el sitio aparte', async () => {
    const sin = mundo({ ...ENV, SITIO_URL: 'https://divoox.com' });
    const a1 = await sin.cuenta('admin');
    const r1 = await sin.llamar('POST', ADMIN, alta('dueno@importadora.example.com'), a1.token);
    expect(r1.estado).toBe(201);
    const c1 = correos.find((x) => x.para === 'dueno@importadora.example.com');
    expect(c1?.texto).toContain('https://divoox.com/panel/business/owner/');
    const con = mundo({
      ...ENV,
      SITIO_URL: 'https://divoox.com',
      FLEX_SITIO_URL: 'https://flex.divoox.com',
    });
    const a2 = await con.cuenta('admin');
    const r2 = await con.llamar('POST', ADMIN, alta('otro@importadora.example.com'), a2.token);
    expect(r2.estado).toBe(201);
    const c2 = correos.find((x) => x.para === 'otro@importadora.example.com');
    expect(c2?.texto).toContain('https://flex.divoox.com/panel/business/owner/');
  });

  it('reenviar la invitación vencida manda un enlace nuevo a la misma persona, sin escribir el correo', async () => {
    const m = mundo(ENV);
    const admin = await m.cuenta('admin');
    const r = await m.llamar('POST', ADMIN, alta('li@importadora.example.com'), admin.token);
    const id = r.datos.empresa.id as string;
    const viejo = tokenDe('li@importadora.example.com');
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
    const nuevo = tokenDe('li@importadora.example.com');
    expect(nuevo).not.toBe(viejo);
    const li = await registrar(m, 'li@importadora.example.com');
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
    const r = await m.llamar('POST', ADMIN, alta('li@importadora.example.com'), admin.token);
    const id = r.datos.empresa.id as string;
    const li = await registrar(m, 'li@importadora.example.com');
    await m.llamar(
      'POST',
      `${BASE}/invitacion-dueno/${tokenDe('li@importadora.example.com')}/aceptar`,
      {},
      li.token,
    );
    // El dueño se la pasa a su gerente en Venezuela.
    const pase = await m.llamar(
      'POST',
      `${BASE}/empresas/${id}/dueno`,
      { nombre: 'Ana Pérez', correo: 'ana@importadora.example.com' },
      li.token,
    );
    expect(pase.estado).toBe(201);
    const ana = await registrar(m, 'ana@importadora.example.com', 'Ana Pérez');
    const ok = await m.llamar(
      'POST',
      `${BASE}/invitacion-dueno/${tokenDe('ana@importadora.example.com')}/aceptar`,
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
          { nombre: 'X Y', correo: 'x@importadora.example.com' },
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

/**
 * C-FLEX-DUENO-CUENTA-EXISTENTE (22 dic 2026, Richard por Gerencia): el dueño de la empresa puede ser
 * una cuenta que ya existe en Divoox. El equipo la busca (sin ver sus datos completos) y la elige; el
 * servidor toma su nombre y su correo de la cuenta. La persona acepta con su sesión de siempre, sin
 * clave nueva. El correo de la empresa queda aparte y nunca toca la cuenta.
 */
describe('Flex · el dueño es una cuenta que ya existe (C-FLEX-DUENO-CUENTA-EXISTENTE)', () => {
  const altaConCuenta = (cuentaId: string, correoEmpresa = 'avisos@importadora.example.com') => ({
    ...alta('no-se-usa@importadora.example.com'),
    empresa: { ...alta('x@x.com').empresa, numeroFiscal: '' },
    correoEmpresa,
    dueno: { cuentaId },
  });

  it('el equipo la encuentra por correo, celular o nombre, enmascarada; nadie más busca', async () => {
    const m = mundo(ENV);
    const persona = await registrar(m, 'jose.cuenta@ejemplo.com', 'José Prueba Martínez');
    const admin = await m.cuenta('admin');
    const cliente = await m.cuenta('cliente');
    const ruta = `${ADMIN}/cuentas?q=`;
    expect(
      (await m.llamar('GET', `${ruta}jose.cuenta@ejemplo.com`, undefined, cliente.token)).estado,
    ).toBe(403);
    for (const q of ['jose.cuenta@ejemplo.com', 'JOSÉ PRUEBA']) {
      const r = await m.llamar('GET', `${ruta}${encodeURIComponent(q)}`, undefined, admin.token);
      expect(r.estado).toBe(200);
      const c = r.datos.cuentas.find((x: { id: string }) => x.id === persona.id);
      expect(c).toBeTruthy();
      expect(c.nombre).toBe('José Prueba Martínez');
      expect(c.correo).not.toContain('jose.cuenta');
      expect(JSON.stringify(r.datos)).not.toContain('jose.cuenta@');
    }
    // Una búsqueda muy corta no lista a nadie.
    const corta = await m.llamar('GET', `${ruta}jo`, undefined, admin.token);
    expect(corta.datos.cuentas).toEqual([]);
  });

  it('crea la empresa con esa cuenta: la invitación va al correo de SU cuenta y la acepta con su sesión', async () => {
    const m = mundo(ENV);
    const persona = await registrar(m, 'jose.cuenta@ejemplo.com', 'José Prueba Martínez');
    const admin = await m.cuenta('admin');
    const r = await m.llamar(
      'POST',
      ADMIN,
      altaConCuenta(persona.id, ' Avisos@Importadora.example.com '),
      admin.token,
    );
    expect(r.estado).toBe(201);
    // La respuesta no trae el correo de la cuenta.
    expect(JSON.stringify(r.datos)).not.toContain('jose.cuenta@');
    // El enlace llega al buzón de su cuenta, no al correo de la empresa.
    const token = tokenDe('jose.cuenta@ejemplo.com');
    expect(token.length).toBeGreaterThan(30);
    expect(correos.some((x) => x.para === 'avisos@importadora.example.com')).toBe(false);
    const id = r.datos.empresa.id as string;
    // El correo de la empresa queda guardado en la empresa, no en la cuenta.
    // En empresas.correo y en minúsculas: así lo reconoce Camila al leer el correo que entra.
    const e = await m.DB.prepare('SELECT correo FROM empresas WHERE id = ?')
      .bind(id)
      .first<{ correo: string }>();
    expect(e?.correo).toBe('avisos@importadora.example.com');
    const u = await m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
      .bind(persona.id)
      .first<{ correo: string }>();
    expect(u?.correo).toBe('jose.cuenta@ejemplo.com');
    // La ficha del equipo dice que esa persona YA tiene cuenta (no «cuenta nueva»).
    const ficha = await m.llamar('GET', `${ADMIN}/${id}`, undefined, admin.token);
    expect(ficha.datos.invitaciones[0]).toMatchObject({ motivo: 'alta', cuentaExiste: true });
    const rolAntes = await m.DB.prepare('SELECT rol FROM usuarios WHERE id = ?')
      .bind(persona.id)
      .first<{ rol: string }>();
    // Acepta con su sesión de siempre y queda de dueño.
    const ok = await m.llamar(
      'POST',
      `${BASE}/invitacion-dueno/${token}/aceptar`,
      {},
      persona.token,
    );
    expect(ok.estado).toBe(200);
    const dueno = await m.DB.prepare(
      "SELECT rol FROM empresa_miembros WHERE empresa_id = ? AND usuario_id = ? AND estado = 'activo'",
    )
      .bind(id, persona.id)
      .first<{ rol: string }>();
    expect(dueno?.rol).toBe('dueno');
    // Su cargo en Divoox (Gerente, conductor, cliente…) no cambia por ser dueño de la empresa.
    const rolDespues = await m.DB.prepare('SELECT rol FROM usuarios WHERE id = ?')
      .bind(persona.id)
      .first<{ rol: string }>();
    expect(rolDespues?.rol).toBe(rolAntes?.rol);
  });

  it('una cuenta que no existe o está apagada no se puede elegir', async () => {
    const m = mundo(ENV);
    const admin = await m.cuenta('admin');
    const r = await m.llamar('POST', ADMIN, altaConCuenta('no-existe-123456'), admin.token);
    expect(r.estado).toBe(404);
    const persona = await registrar(m, 'apagada@ejemplo.com', 'Cuenta Apagada');
    await m.DB.prepare('UPDATE usuarios SET activo = 0 WHERE id = ?').bind(persona.id).run();
    const r2 = await m.llamar('POST', ADMIN, altaConCuenta(persona.id), admin.token);
    expect(r2.estado).toBe(409);
    expect(correos.filter((x) => x.texto.includes('/owner/'))).toEqual([]);
  });
});
