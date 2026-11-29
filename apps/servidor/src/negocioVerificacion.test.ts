import { describe, expect, it } from 'vitest';
import type { LugarCuenta } from '@tumbite/compartido';
import { FOTO_PRUEBA, mundo } from './pruebas/ayuda';

/**
 * C-NEGOCIO-CON-CIUDAD, C-MERCHANT-POR-FOTO y C-MERCHANT-PESTANA (29 nov 2026, Richard; caso Villa
 * Recarga) — todos los países. Un negocio registrado desde la web nacía «Sin zona» y se aprobaba de un
 * golpe, con sus fotos «a mano». Comprobado en ROJO: sin heredar la zona del dueño, el negocio salía
 * sin zona; sin la guarda, el «Aprobar» de siempre lo aprobaba sin zona ni fotos aprobadas; sin el
 * filtro, la pestaña Merchant traía también a los conductores.
 */
const CARACAS: LugarCuenta = {
  pais: 'VE',
  estado: 'A',
  municipio: 'Libertador',
  ciudad: 'Caracas',
  lugarId: 'gn:3646738',
  lat: 10.4806,
  lng: -66.9036,
};

async function preparar() {
  const m = mundo({});
  const admin = await m.cuenta('admin');
  const zona = await m.DB.prepare('SELECT id FROM zonas ORDER BY id LIMIT 1').first<{
    id: string;
  }>();
  if (!zona) throw new Error('la base de pruebas no tiene zonas');
  const persona = async (conZona: boolean) => {
    const p = await m.cuenta('cliente', 'Dueño Ejemplo');
    if (conZona)
      await m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?').bind(zona.id, p.id).run();
    return p;
  };
  const registrar = (token: string, extra: Record<string, unknown> = {}) =>
    m.llamar(
      'POST',
      '/datos/cuentas/mis-restaurantes',
      { nombre: 'Negocio Ejemplo', aceptaTerminos: true, ...extra },
      token,
    );
  const subir = (token: string, pieza: string) =>
    m.crudo(`/datos/kyc/foto/${pieza}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'image/webp' },
      body: FOTO_PRUEBA as BodyInit,
    });
  /** Un negocio con zona, con sus cuatro fotos enviadas a revisión. */
  const enRevision = async () => {
    const p = await persona(true);
    const r = await registrar(p.token);
    expect(r.estado).toBe(201);
    for (const pieza of ['doc_frente', 'doc_reverso', 'selfie', 'local'])
      expect((await subir(p.token, pieza)).status).toBe(201);
    const env = await m.llamar('POST', '/datos/kyc/enviar', { docTipo: 'identificacion' }, p.token);
    expect(env.estado).toBe(200);
    return { negocio: r.datos.negocioId as string, token: p.token };
  };
  return { m, admin, zona: zona.id, persona, registrar, subir, enRevision };
}

describe('C-NEGOCIO-CON-CIUDAD: un negocio nunca nace sin zona', () => {
  it('el negocio de una persona con ciudad nace en la zona de su dueño', async () => {
    const s = await preparar();
    const p = await s.persona(true);
    const r = await s.registrar(p.token);
    expect(r.estado).toBe(201);
    const n = await s.m.DB.prepare('SELECT zona_id FROM usuarios WHERE id = ?')
      .bind(r.datos.negocioId)
      .first<{ zona_id: string | null }>();
    expect(n?.zona_id).toBe(s.zona);
  });

  it('sin ciudad del dueño ni elegida, no se crea: «Elige la ciudad de tu negocio»', async () => {
    const s = await preparar();
    const p = await s.persona(false);
    const r = await s.registrar(p.token);
    expect(r.estado).toBe(422);
    expect(r.datos.codigo).toBe('falta_ciudad');
  });

  it('con la ciudad elegida en el formulario, guarda su lugar (y queda en espera si no hay zona)', async () => {
    const s = await preparar();
    const p = await s.persona(false);
    const r = await s.registrar(p.token, { lugar: CARACAS });
    expect(r.estado).toBe(201);
    const n = await s.m.DB.prepare('SELECT lugar_ciudad, lugar_id FROM usuarios WHERE id = ?')
      .bind(r.datos.negocioId)
      .first<{ lugar_ciudad: string; lugar_id: string }>();
    expect(n).toMatchObject({ lugar_ciudad: 'Caracas', lugar_id: CARACAS.lugarId });
  });
});

describe('C-MERCHANT-POR-FOTO: cada foto del negocio con su botón y la zona obligatoria', () => {
  it('el «Aprobar» de un golpe ya no aprueba un negocio con fotos sin aprobar', async () => {
    const s = await preparar();
    const { negocio } = await s.enRevision();
    const r = await s.m.llamar(
      'PATCH',
      `/datos/admin/kyc/${negocio}`,
      { estado: 'aprobado' },
      s.admin.token,
    );
    expect(r.estado).toBe(409);
    expect(r.datos.codigo).toBe('negocio_fotos_sin_aprobar');
  });

  it('sin zona no se aprueba aunque las fotos estén bien; al ponerle zona se cierra sola', async () => {
    const s = await preparar();
    const { negocio } = await s.enRevision();
    await s.m.DB.prepare('UPDATE usuarios SET zona_id = NULL WHERE id = ?').bind(negocio).run();
    let f: { datos: Record<string, any> } = { datos: {} };
    for (const pieza of ['doc_frente', 'doc_reverso', 'selfie', 'local']) {
      f = await s.m.llamar(
        'POST',
        `/datos/admin/kyc/negocio/${negocio}/pieza`,
        { pieza, decision: 'aprobado' },
        s.admin.token,
      );
      expect(f.datos.aprobadoAhora).toBe(false);
    }
    expect(f.datos.verificacion.estado).toBe('pendiente');
    expect(f.datos.pasos.find((p: { clave: string }) => p.clave === 'zona').hecho).toBe(false);
    const z = await s.m.llamar(
      'PUT',
      `/datos/admin/kyc/negocio/${negocio}/zona`,
      { zonaId: s.zona, motivo: 'su dueño vive ahí' },
      s.admin.token,
    );
    expect(z.estado).toBe(200);
    expect(z.datos.aprobadoAhora).toBe(true);
    expect(z.datos.verificacion.estado).toBe('aprobado');
    const audit = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE objeto = ? AND accion IN ('negocio.zona', 'negocio.foto_aprobada', 'kyc.decision')",
    )
      .bind(`usuario:${negocio}`)
      .first<{ n: number }>();
    expect(Number(audit?.n)).toBe(6);
  });

  it('«Pedir de nuevo» quita esa foto, devuelve la verificación al negocio y la foto nueva vuelve a revisión', async () => {
    const s = await preparar();
    const { negocio, token } = await s.enRevision();
    const aprobar = (pieza: string) =>
      s.m.llamar(
        'POST',
        `/datos/admin/kyc/negocio/${negocio}/pieza`,
        { pieza, decision: 'aprobado' },
        s.admin.token,
      );
    await aprobar('doc_frente');
    const sinMotivo = await s.m.llamar(
      'POST',
      `/datos/admin/kyc/negocio/${negocio}/pieza`,
      { pieza: 'local', decision: 'repetir' },
      s.admin.token,
    );
    expect(sinMotivo.estado).toBe(400);
    const r = await s.m.llamar(
      'POST',
      `/datos/admin/kyc/negocio/${negocio}/pieza`,
      { pieza: 'local', decision: 'repetir', motivo: 'No se ve el letrero del local' },
      s.admin.token,
    );
    expect(r.estado).toBe(200);
    expect(r.datos.verificacion.estado).toBe('rechazado');
    const local = r.datos.piezas.find((p: { pieza: string }) => p.pieza === 'local');
    expect(local).toMatchObject({ estado: 'repetir', motivo: 'No se ve el letrero del local' });
    // El negocio vuelve a tomarla y a enviar: solo esa foto queda por revisar.
    expect((await s.subir(token, 'local')).status).toBe(201);
    await s.m.llamar('POST', '/datos/kyc/enviar', { docTipo: 'identificacion' }, token);
    const f = await s.m.llamar(
      'GET',
      `/datos/admin/kyc/negocio/${negocio}`,
      undefined,
      s.admin.token,
    );
    const estados = Object.fromEntries(
      f.datos.piezas.map((p: { pieza: string; estado: string }) => [p.pieza, p.estado]),
    );
    expect(estados).toEqual({
      doc_frente: 'aprobado',
      doc_reverso: 'revision',
      selfie: 'revision',
      local: 'revision',
    });
  });
});

describe('C-MERCHANT-PESTANA: Divoox Merchant tiene su propia pestaña en Verificaciones', () => {
  it('tipo=negocios trae solo negocios y tipo=conductores solo conductores', async () => {
    const s = await preparar();
    const { negocio } = await s.enRevision();
    const rep = await s.m.cuenta('repartidor');
    expect((await s.subir(rep.token, 'doc_frente')).status).toBe(201);
    await s.m.DB.prepare(
      "UPDATE kyc SET estado = 'pendiente', enviado_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(rep.id)
      .run();
    const lista = async (tipo: string) =>
      (
        await s.m.llamar(
          'GET',
          `/datos/admin/kyc?estado=pendiente&cuentas=todas&tipo=${tipo}`,
          undefined,
          s.admin.token,
        )
      ).datos.solicitudes.map((x: { id: string }) => x.id) as string[];
    expect(await lista('negocios')).toEqual([negocio]);
    const conductores = await lista('conductores');
    expect(conductores).toContain(rep.id);
    expect(conductores).not.toContain(negocio);
  });

  it('la fila del negocio dice «por revisar» o «aprobada» por foto, nunca «a mano»', async () => {
    const s = await preparar();
    const { negocio } = await s.enRevision();
    const motivos = async () =>
      (
        await s.m.llamar(
          'GET',
          '/datos/admin/kyc?estado=pendiente&cuentas=todas&tipo=negocios',
          undefined,
          s.admin.token,
        )
      ).datos.solicitudes[0].comprobaciones.map((c: { motivo: string }) => c.motivo) as string[];
    expect(await motivos()).toEqual(['por_revisar', 'por_revisar', 'por_revisar', 'por_revisar']);
    await s.m.llamar(
      'POST',
      `/datos/admin/kyc/negocio/${negocio}/pieza`,
      { pieza: 'selfie', decision: 'aprobado' },
      s.admin.token,
    );
    expect(await motivos()).toEqual(['por_revisar', 'por_revisar', 'aprobada', 'por_revisar']);
  });
});
