import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas, subirA } from '../pruebas/motoVe';
import { mundo } from '../pruebas/ayuda';

/**
 * C-GUARDAR-TODO-LO-QUE-LLEGUE (14 dic 2026, Richard: «debe guardar todo lo que le manden, y aquí lo
 * verificamos. ¿Para qué le dice que no?»). Caso real: conductores de Venezuela atascados en «Tu licencia,
 * por el reverso». Su licencia ya estaba aprobada (con el frente) y la app les ofrecía el reverso
 * opcional; al subirlo el servidor respondía 409 «Ese papel ya está aprobado» y la app los dejaba en
 * «Reintentar» para siempre (109 conductores recibieron ese rechazo desde el 28 de noviembre).
 * Ahora la foto de un papel aprobado se guarda como evidencia, sin quitar la aprobación, y responde bien.
 */
async function conductorConLicenciaAprobada() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  const e = { m, admin, cliente };
  expect((await abrirCaracas(e)).estado).toBe(201);
  const rep = await m.cuenta('repartidor', 'Conductor de ejemplo');
  const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, rep.token);
  expect((await yo('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id })).estado).toBe(200);
  const v = await yo('POST', '/datos/conductor/vehiculos', {
    tipo: 'moto',
    marca: 'Motos Divoox',
    modelo: 'M150',
    anio: 2023,
    color: 'Negro',
    placa: `AB${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`,
  });
  expect(v.estado).toBe(201);
  await yo('POST', '/datos/kyc/consentimiento', { acepto: true });
  const foto = (paso: string) =>
    subirA(e, `/datos/conductor/verificacion/foto/${paso}?origen=camara`, rep.token);
  for (const p of ['doc_frente', 'licencia_frente', 'seguro', 'cara'])
    expect((await foto(p)).estado).toBe(201);
  // El equipo ya aprobó la licencia (con el frente).
  await m.DB.prepare(
    `INSERT INTO conductor_documentos (id, conductor_id, tipo, clave, estado)
     VALUES ('lic-ok', ?, 'licencia_moto', 'k/lic', 'aprobado')`,
  )
    .bind(rep.id)
    .run();
  const verificacion = async () =>
    (await yo('GET', '/datos/conductor/verificacion?opcionales=1')).datos as {
      pasos: { paso: string; foto: { estado: string } | null }[];
      papeles: { papel: string; estado: string }[];
    };
  return { m, rep, yo, foto, e, verificacion };
}

describe('C-GUARDAR-TODO-LO-QUE-LLEGUE: la foto de un papel aprobado no se rechaza', () => {
  it('el reverso de la licencia aprobada se guarda como evidencia y responde 201 (antes 409)', async () => {
    const c = await conductorConLicenciaAprobada();
    const antes = await c.verificacion();
    expect(antes.papeles.find((p) => p.papel === 'licencia')?.estado).toBe('aprobado');
    expect(antes.pasos.map((p) => p.paso)).toContain('licencia_reverso');
    const r = await c.foto('licencia_reverso');
    expect(r.estado).toBe(201);
    // La aprobación sigue intacta y el paso queda cumplido (la foto está, vigente).
    const despues = await c.verificacion();
    expect(despues.papeles.find((p) => p.papel === 'licencia')?.estado).toBe('aprobado');
    expect(
      despues.pasos.find((p) => p.paso === 'licencia_reverso')?.foto?.estado ?? 'vigente',
    ).toBe('vigente');
    const fila = await c.m.DB.prepare(
      "SELECT estado, ia_motivo FROM verificacion_fotos WHERE conductor_id = ? AND paso = 'licencia_reverso'",
    )
      .bind(c.rep.id)
      .first<{ estado: string; ia_motivo: string }>();
    expect(fila).toEqual({ estado: 'vigente', ia_motivo: 'ya_aprobado' });
    // Reintentar otra vez tampoco falla (no se queda trabado nunca).
    expect((await c.foto('licencia_reverso')).estado).toBe(201);
    // Nada de lo aprobado cambió.
    const doc = await c.m.DB.prepare(
      "SELECT estado FROM conductor_documentos WHERE id = 'lic-ok'",
    ).first<{
      estado: string;
    }>();
    expect(doc?.estado).toBe('aprobado');
  });

  it('la verificación vieja (kyc ya aprobado) también guarda la foto sin rechazarla', async () => {
    const c = await conductorConLicenciaAprobada();
    await c.m.DB.prepare("UPDATE kyc SET estado = 'aprobado' WHERE usuario_id = ?")
      .bind(c.rep.id)
      .run();
    const r = await subirA(c.e, '/datos/kyc/foto/selfie', c.rep.token);
    expect(r.estado).toBe(201);
    const k = await c.m.DB.prepare('SELECT estado FROM kyc WHERE usuario_id = ?')
      .bind(c.rep.id)
      .first<{ estado: string }>();
    expect(k?.estado).toBe('aprobado');
  });

  it('la foto de un paso que no está en su lista (sin vehículo no hay seguro) se guarda y responde 201 (antes 400)', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
    const e = { m, admin, cliente };
    expect((await abrirCaracas(e)).estado).toBe(201);
    const rep = await m.cuenta('repartidor', 'Conductor sin vehiculo');
    await m.llamar('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id }, rep.token);
    const r = await subirA(e, '/datos/conductor/verificacion/foto/seguro?origen=camara', rep.token);
    expect(r.estado).toBe(201);
    const fila = await m.DB.prepare(
      "SELECT estado, ia_motivo FROM verificacion_fotos WHERE conductor_id = ? AND paso = 'seguro'",
    )
      .bind(rep.id)
      .first<{ estado: string; ia_motivo: string }>();
    expect(fila).toEqual({ estado: 'reemplazada', ia_motivo: 'no_se_pide' });
  });
});
