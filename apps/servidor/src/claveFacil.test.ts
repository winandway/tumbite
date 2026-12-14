import { describe, expect, it } from 'vitest';
import { FORMA_CLAVE_FACIL, PALABRAS_A, PALABRAS_B, claveFacil } from './claveFacil';
import { mundo } from './pruebas/ayuda';

/**
 * C-CLAVE-FACIL-PRUEBA (14 dic 2026, orden de Richard por Gerencia) — todos los países. «Poner
 * contraseña fácil» en el superadmin: palabra-palabra-número, solo cuentas de prueba, se ve una vez,
 * queda en la auditoría quién la cambió. NUNCA con una cuenta real.
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const real = await m.cuenta('repartidor', 'Conductor Real');
  const prueba = await m.cuenta('repartidor', 'Soporte Prueba Conductor');
  await m.llamar(
    'POST',
    `/datos/admin/usuarios/${prueba.id}/prueba`,
    { prueba: true },
    admin.token,
  );
  const poner = (id: string, token = admin.token) =>
    m.llamar('POST', `/datos/admin/usuarios/${id}/clave-facil`, { confirmar: true }, token);
  const correo = async (id: string) =>
    (
      await m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
        .bind(id)
        .first<{ correo: string }>()
    )?.correo ?? '';
  const hash = async (id: string) =>
    (
      await m.DB.prepare('SELECT clave_hash FROM usuarios WHERE id = ?')
        .bind(id)
        .first<{ clave_hash: string }>()
    )?.clave_hash;
  return { m, admin, real, prueba, poner, correo, hash };
}

describe('C-CLAVE-FACIL-PRUEBA · la contraseña', () => {
  it('es palabra-palabra-número, en minúsculas, sin tildes ni símbolos raros', () => {
    for (let i = 0; i < 300; i++) expect(claveFacil()).toMatch(FORMA_CLAVE_FACIL);
    // Cumple el mínimo de 8 caracteres de cualquier contraseña de Divoox.
    for (let i = 0; i < 300; i++) expect(claveFacil().length).toBeGreaterThanOrEqual(8);
    expect(new Set(PALABRAS_A).size).toBe(PALABRAS_A.length);
    expect(new Set(PALABRAS_B).size).toBe(PALABRAS_B.length);
    for (const p of [...PALABRAS_A, ...PALABRAS_B]) expect(p).toMatch(/^[a-z]{2,8}$/);
  });

  it('no sale siempre la misma', () => {
    expect(new Set(Array.from({ length: 50 }, claveFacil)).size).toBeGreaterThan(40);
  });
});

describe('C-CLAVE-FACIL-PRUEBA · la ruta', () => {
  it('con una cuenta de prueba: la pone, sirve para entrar, cierra sesiones y deja la auditoría', async () => {
    const { m, admin, prueba, poner, correo } = await escenario();
    const r = await poner(prueba.id);
    expect(r.estado).toBe(200);
    expect(r.res.headers.get('cache-control')).toContain('no-store');
    expect(r.datos.clave).toMatch(FORMA_CLAVE_FACIL);
    expect(r.datos.correo).toBe(await correo(prueba.id));
    // La sesión que tenía abierta ya no sirve.
    expect((await m.llamar('GET', '/datos/cuentas/yo', undefined, prueba.token)).estado).toBe(401);
    // Con la nueva entra.
    const entrar = await m.llamar('POST', '/datos/cuentas/entrar', {
      correo: r.datos.correo,
      clave: r.datos.clave,
    });
    expect(entrar.estado).toBe(200);
    const a = await m.DB.prepare(
      "SELECT actor_id, despues_json FROM auditoria_admin WHERE accion = 'clave_facil' AND objeto = ?",
    )
      .bind(prueba.id)
      .all<{ actor_id: string; despues_json: string }>();
    expect(a.results).toHaveLength(1);
    expect(a.results[0]?.actor_id).toBe(admin.id);
    // La contraseña no queda escrita en ningún lado.
    expect(a.results[0]?.despues_json).not.toContain(r.datos.clave);
  });

  it('NUNCA con una cuenta real: 403 y su contraseña no cambia', async () => {
    const { real, poner, hash } = await escenario();
    const antes = await hash(real.id);
    const r = await poner(real.id);
    expect(r.estado).toBe(403);
    expect(r.datos.clave).toBeUndefined();
    expect(await hash(real.id)).toBe(antes);
  });

  it('NUNCA con una cuenta de revisión de las tiendas, aunque lleve la marca', async () => {
    const { m, prueba, poner, hash, correo } = await escenario();
    await m.DB.prepare("INSERT INTO revisores (correo, rol) VALUES (?, 'repartidor')")
      .bind(await correo(prueba.id))
      .run();
    const antes = await hash(prueba.id);
    expect((await poner(prueba.id)).estado).toBe(403);
    expect(await hash(prueba.id)).toBe(antes);
  });

  it('NUNCA con una cuenta del equipo, y solo el equipo la puede poner', async () => {
    const { m, admin, prueba, poner } = await escenario();
    await m.DB.prepare('UPDATE usuarios SET es_prueba = 1 WHERE id = ?').bind(admin.id).run();
    expect((await poner(admin.id)).estado).toBe(403);
    expect((await poner(prueba.id, prueba.token)).estado).toBe(403);
  });
});
