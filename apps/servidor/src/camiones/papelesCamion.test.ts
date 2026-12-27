import { describe, expect, it } from 'vitest';
import { type Camionero, escena } from '../pruebas/camiones';
import { jpegConGps } from '../pruebas/fotoConGps';
import { fichaKyc } from '../kycSimple';
import type { Env } from '../env';
import { RUTAS_KYC_ZONA } from '../rutas/puenteKycZona';
import { pasadaCamiones } from './pasada';

/** C-CAMIONES-ROTC (26 dic 2026, orden de Richard por Gerencia) — Venezuela. Casos 44 a 48 de la simulación. */
const PDF = new TextEncoder().encode('%PDF-1.7\n1 0 obj<<>>endobj\n%%EOF');
const FICHA = '/datos/conductor/camiones/ficha';
const en = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10);

async function conCamion() {
  const s = await escena();
  await s.encender();
  const ana = await s.camionero('Ana Camionera');
  const beto = await s.camionero('Beto Camionero');
  const crudo = (metodo: string, ruta: string, token: string, body?: Uint8Array) =>
    s.m.crudo(ruta, {
      method: metodo,
      headers: { authorization: `Bearer ${token}` },
      ...(body ? { body: body as BodyInit } : {}),
    });
  const subir = async (
    tipo: string,
    n: string,
    o: { vence?: string; de?: Camionero; camion?: string; bytes?: Uint8Array } = {},
  ) => {
    const de = o.de ?? ana;
    const r = await crudo(
      'POST',
      `/datos/conductor/camiones/permisos?vehiculo=${o.camion ?? ana.camion}&tipo=${tipo}&subida=permiso-${n}${o.vence ? `&vence=${o.vence}` : ''}`,
      de.rep.token,
      o.bytes ?? PDF,
    );
    return { estado: r.status, datos: (await r.json()) as any };
  };
  const mios = async () => (await ana.yo('GET', FICHA)).datos.camiones[0].permisos as any[];
  const publico = async () =>
    (await s.yo('GET', `/datos/camiones/${ana.camion}`)).datos.camion.rotc as boolean;
  const decidir = (n: string, cuerpo: object) =>
    s.equipo('PUT', `/datos/admin/vehiculos/${ana.camion}/permisos-camion/permiso-${n}`, cuerpo);
  return { s, ana, beto, crudo, subir, mios, publico, decidir };
}

describe('C-CAMIONES-ROTC', () => {
  it('«ROTC verificado» solo con el equipo de acuerdo y sin vencer; sin él, no se dice nada', async () => {
    const f = await conCamion();
    expect(await f.publico()).toBe(false);
    expect((await f.subir('rotc', 'uno', { vence: en(90) })).estado).toBe(201);
    expect(await f.publico()).toBe(false);
    expect(await f.mios()).toMatchObject([{ tipo: 'rotc', estado: 'pendiente', vence: en(90) }]);
    expect((await f.decidir('uno', { estado: 'aprobado' })).estado).toBe(200);
    expect(await f.publico()).toBe(true);
    await f.s.m.DB.prepare("UPDATE camiones_permisos SET vence_en = date('now', '-3 days')").run();
    expect(await f.publico()).toBe(false);
    expect(await f.mios()).toMatchObject([{ vencido: true }]);
  });

  it('sin fecha no se aprueba un ROTC, ni con una pasada; el equipo la escribe', async () => {
    const f = await conCamion();
    await f.subir('rotc', 'uno');
    expect((await f.decidir('uno', { estado: 'aprobado' })).estado).toBe(422);
    expect((await f.decidir('uno', { estado: 'aprobado', vence: '2026-02-31' })).estado).toBe(400);
    expect((await f.decidir('uno', { estado: 'aprobado', vence: en(-5) })).estado).toBe(422);
    expect((await f.decidir('uno', { estado: 'aprobado', vence: en(200) })).estado).toBe(200);
    expect(await f.publico()).toBe(true);
  });

  it('nada de esto frena su trabajo: devuelto, sigue saliendo y puede subir otro', async () => {
    const f = await conCamion();
    await f.subir('rotc', 'uno', { vence: en(90) });
    expect((await f.decidir('uno', { estado: 'rechazado' })).estado).toBe(422);
    await f.decidir('uno', { estado: 'rechazado', motivo: 'Se ve borroso.' });
    expect(await f.mios()).toMatchObject([{ estado: 'rechazado', motivo: 'Se ve borroso.' }]);
    expect((await f.s.yo('GET', `/datos/camiones/${f.ana.camion}`)).estado).toBe(200);
    await f.subir('rotc', 'dos', { vence: en(90) });
    expect((await f.mios()).map((p) => p.id)).toEqual(['permiso-dos']);
  });

  it('al renovarlo, el aprobado sigue valiendo hasta que el equipo decide el nuevo', async () => {
    const f = await conCamion();
    await f.subir('rotc', 'uno', { vence: en(20) });
    await f.decidir('uno', { estado: 'aprobado' });
    await f.subir('rotc', 'dos', { vence: en(380) });
    expect(await f.publico()).toBe(true);
    expect((await f.mios()).map((p) => p.estado)).toEqual(['pendiente', 'aprobado']);
    await f.decidir('dos', { estado: 'aprobado' });
    expect((await f.mios()).map((p) => p.id)).toEqual(['permiso-dos']);
    expect(
      await (f.s.m.extra.BUCKET as R2Bucket).get(`camiones/${f.ana.rep.id}/permisos/permiso-uno`),
    ).toBeNull();
  });

  it('es privado: ni otro conductor ni el cliente lo abren, y solo su dueño lo quita', async () => {
    const f = await conCamion();
    expect((await f.subir('rotc', 'ajeno', { de: f.beto })).estado).toBe(404);
    await f.subir('rotc', 'uno', { vence: en(90), bytes: jpegConGps() });
    const ruta = `/datos/admin/vehiculos/${f.ana.camion}/permisos-camion/permiso-uno/archivo`;
    for (const token of [f.ana.rep.token, f.beto.rep.token, f.s.cliente.token])
      expect((await f.crudo('GET', ruta, token)).status).toBeGreaterThanOrEqual(401);
    const r = await f.crudo('GET', ruta, f.s.admin.token);
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('private, no-store');
    // El Gerente de Zona tampoco: su puente no la lleva.
    expect(RUTAS_KYC_ZONA.some((x) => x.includes('permisos-camion'))).toBe(false);
    await f.beto.yo('DELETE', '/datos/conductor/camiones/permisos/permiso-uno');
    expect(await f.mios()).toHaveLength(1);
    await f.ana.yo('DELETE', '/datos/conductor/camiones/permisos/permiso-uno');
    expect(await f.mios()).toHaveLength(0);
    expect((await f.crudo('GET', ruta, f.s.admin.token)).status).toBe(404);
  });

  it('otros permisos: hasta cinco, la misma subida no se repite y un archivo raro no entra', async () => {
    const f = await conCamion();
    for (const n of ['1', '1', '2', '3', '4', '5'])
      expect((await f.subir('otro', n)).estado).toBeLessThan(202);
    expect(await f.mios()).toHaveLength(5);
    expect((await f.subir('otro', '6')).estado).toBe(409);
    expect((await f.subir('rotc', '7', { bytes: new TextEncoder().encode('hola') })).estado).toBe(
      415,
    );
  });

  it('entra a la cola del equipo con su tarjeta, y al decidirlo sale', async () => {
    const f = await conCamion();
    await f.s.m.DB.prepare('UPDATE usuarios SET es_prueba = 0 WHERE id = ?')
      .bind(f.ana.rep.id)
      .run();
    const cola = async () => {
      const filas = [];
      for (const estado of ['cuentas_nuevas', 'por_revisar'])
        filas.push(
          ...((await f.s.equipo('GET', `/datos/admin/kyc?estado=${estado}&cuentas=todas`)).datos
            .solicitudes as { id: string; subido?: { que: string } }[]),
        );
      return filas.find((x) => x.id === f.ana.rep.id);
    };
    const marca = async () =>
      JSON.stringify((await f.s.equipo('GET', '/datos/admin/kyc/marca')).datos);
    expect(await cola()).toBeUndefined();
    const antes = await marca();
    await f.subir('rotc', 'uno', { vence: en(90) });
    expect((await cola())?.subido?.que).toBe('doc_vehiculo:rotc');
    expect(await marca()).not.toBe(antes);
    const ficha = await fichaKyc(f.s.m.DB, f.ana.rep.id);
    expect(ficha.permisosCamion).toMatchObject([
      { estado: 'revision', frena: false, accion: { docId: 'permiso-uno', pideFecha: true } },
    ]);
    // Los papeles que deciden si trabaja no se enteran de este.
    expect(ficha.documentos.some((d) => d.accion?.tipo === 'permiso_camion')).toBe(false);
    await f.decidir('uno', { estado: 'aprobado' });
    expect(await cola()).toBeUndefined();
  });

  it('avisa 30 y 7 días antes, una vez cada uno, de día, y no si ya subió el nuevo', async () => {
    const f = await conCamion();
    const vuelta = (hora = 16) => {
      const t = new Date();
      t.setUTCHours(hora, 0, 0, 0);
      return pasadaCamiones(f.s.m.extra as unknown as Env, f.s.m.DB, t);
    };
    const poner = (dias: number) =>
      f.s.m.DB.prepare('UPDATE camiones_permisos SET vence_en = ?').bind(en(dias)).run();
    await f.subir('rotc', 'uno', { vence: en(200) });
    await f.decidir('uno', { estado: 'aprobado' });
    expect(await vuelta()).toBeNull();
    await poner(20);
    // Las tres de la mañana en Venezuela.
    expect(await vuelta(7)).toBeNull();
    expect(await vuelta()).toMatchObject({ rotc: 1 });
    expect(await vuelta()).toBeNull();
    await poner(5);
    await f.subir('rotc', 'dos', { vence: en(400) });
    expect(await vuelta()).toBeNull();
    await f.decidir('dos', { estado: 'rechazado', motivo: 'Está cortado.' });
    expect(await vuelta()).toMatchObject({ rotc: 1 });
    expect(await vuelta()).toBeNull();
  });

  it('a una pickup se le ofrece, pero no se le recuerda', async () => {
    const f = await conCamion();
    await f.subir('rotc', 'uno', { vence: en(5) });
    await f.decidir('uno', { estado: 'aprobado' });
    await f.s.m.DB.prepare("UPDATE vehiculos SET carroceria = 'pickup' WHERE id = ?")
      .bind(f.ana.camion)
      .run();
    const t = new Date();
    t.setUTCHours(16, 0, 0, 0);
    expect(await pasadaCamiones(f.s.m.extra as unknown as Env, f.s.m.DB, t)).toBeNull();
    expect(await f.publico()).toBe(true);
  });
});
