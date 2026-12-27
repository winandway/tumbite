import { describe, expect, it } from 'vitest';
import { CARGA, MANANA, contratar, escena, paso } from '../pruebas/camiones';
import type { Env } from '../env';
import { nombreLimpio } from './documentos';
import { pasadaCamiones } from './pasada';

/**
 * C-CAMIONES-DOCUMENTOS (26 dic 2026, orden de Richard por Gerencia: «que suba 5 documentos en PDF para que
 * el camionero lo vea») — Venezuela.
 */
const PDF = new TextEncoder().encode('%PDF-1.7\n1 0 obj<<>>endobj\n%%EOF');
const PNG = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  ),
  (x) => x.charCodeAt(0),
);

async function conFlete() {
  const s = await escena();
  await s.encender();
  const ana = await s.camionero('Ana Camionera');
  const otro = await s.camionero('Beto Camionero');
  const { acuerdo, carga } = await contratar(s, ana);
  const pedir = (metodo: string, ruta: string, token?: string, cuerpo?: Uint8Array) =>
    s.m.crudo(ruta, {
      method: metodo,
      headers: token ? { authorization: `Bearer ${token}` } : {},
      ...(cuerpo ? { body: cuerpo as BodyInit } : {}),
    });
  const subir = async (n: string, cuerpo: Uint8Array = PDF, token = s.cliente.token) => {
    const r = await pedir(
      'POST',
      `/datos/camiones/acuerdos/${acuerdo}/documentos?nombre=${encodeURIComponent(`${n}.pdf`)}&subida=subida-${n}`,
      token,
      cuerpo,
    );
    return { estado: r.status, datos: (await r.json()) as any };
  };
  const enSuFlete = async () =>
    (await ana.yo('GET', '/datos/conductor/camiones/contratos')).datos.contratos[0].documentos;
  return { s, ana, otro, acuerdo, carga, pedir, subir, enSuFlete };
}
type Flete = Awaited<ReturnType<typeof conFlete>>;
const filas = async (f: Flete) =>
  (await f.s.m.DB.prepare('SELECT COUNT(*) AS n FROM camiones_documentos').first<{ n: number }>())
    ?.n;

describe('C-CAMIONES-DOCUMENTOS', () => {
  it('el cliente sube un PDF y una foto; los ven él y su conductor, y nadie más', async () => {
    const f = await conFlete();
    expect((await f.subir('Inventario')).estado).toBe(201);
    const { datos } = await f.subir('Permiso', PNG);
    expect(datos.documentos).toEqual([
      { id: expect.any(String), nombre: 'Inventario', tipo: 'application/pdf' },
      { id: expect.any(String), nombre: 'Permiso', tipo: 'image/png' },
    ]);
    expect(await f.enSuFlete()).toEqual(datos.documentos);
    const ruta = `/datos/camiones/documentos/${datos.documentos[0].id}`;
    for (const [token, estado] of [
      [f.s.cliente.token, 200],
      [f.ana.rep.token, 200],
      [f.otro.rep.token, 404],
      [undefined, 401],
    ] as const) {
      const r = await f.pedir('GET', ruta, token);
      expect(r.status).toBe(estado);
      if (estado !== 200) continue;
      expect(r.headers.get('content-type')).toBe('application/pdf');
      expect(r.headers.get('cache-control')).toBe('private, no-store');
      expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    }
  });

  it('el conductor no sube ni quita: los papeles son del cliente', async () => {
    const f = await conFlete();
    expect((await f.subir('Inventario', PDF, f.ana.rep.token)).estado).toBe(404);
    const { datos } = await f.subir('Inventario');
    const r = await f.pedir(
      'DELETE',
      `/datos/camiones/documentos/${datos.documentos[0].id}`,
      f.ana.rep.token,
    );
    expect(r.status).toBe(404);
    expect(await filas(f)).toBe(1);
  });

  it('manda el contenido, no el nombre: un archivo disfrazado de PDF no entra', async () => {
    const f = await conFlete();
    const falso = new TextEncoder().encode('<html><script>alert(1)</script></html>');
    expect((await f.subir('Inventario', falso)).estado).toBe(415);
    expect((await f.subir('Vacio', new Uint8Array())).estado).toBe(400);
    const pesado = new Uint8Array(10 * 1024 * 1024 + 1);
    pesado.set(PDF);
    expect((await f.subir('Pesado', pesado)).estado).toBe(413);
    expect(await filas(f)).toBe(0);
  });

  it('caben cinco aunque lleguen juntos, y el mismo dos veces es uno', async () => {
    const f = await conFlete();
    const r = await Promise.all(['a1', 'b2', 'c3', 'd4', 'e5', 'f6'].map((n) => f.subir(n)));
    expect(r.map((x) => x.estado).sort()).toEqual([201, 201, 201, 201, 201, 409]);
    expect(await filas(f)).toBe(5);
    const g = await conFlete();
    expect((await g.subir('Inventario')).estado).toBe(201);
    expect((await g.subir('Inventario')).estado).toBe(200);
    expect(await filas(g)).toBe(1);
  });

  it('el enlace del visor abre sin sesión, vence a los cinco minutos y no se puede cambiar', async () => {
    const f = await conFlete();
    const { datos } = await f.subir('Inventario');
    const abrir = `/datos/camiones/documentos/${datos.documentos[0].id}/abrir`;
    expect((await f.pedir('POST', abrir, f.otro.rep.token)).status).toBe(404);
    const { url } = (await (await f.pedir('POST', abrir, f.ana.rep.token)).json()) as {
      url: string;
    };
    expect((await f.pedir('GET', url)).status).toBe(200);
    expect((await f.pedir('GET', url.replace(/f=./, 'f=z'))).status).toBe(404);
    expect((await f.pedir('GET', url.replace('p=conductor', 'p=cliente'))).status).toBe(404);
    const vencido = url.replace(/v=\d+/, `v=${Date.now() - 1}`);
    expect((await f.pedir('GET', vencido)).status).toBe(404);
    const masLargo = url.replace(/v=\d+/, `v=${Date.now() + 86_400_000}`);
    expect((await f.pedir('GET', masLargo)).status).toBe(404);
  });

  it('si se cancela, el conductor deja de verlos en ese momento, también con el enlace ya abierto', async () => {
    const f = await conFlete();
    const { datos } = await f.subir('Inventario');
    const ruta = `/datos/camiones/documentos/${datos.documentos[0].id}`;
    const { url } = (await (await f.pedir('POST', `${ruta}/abrir`, f.ana.rep.token)).json()) as {
      url: string;
    };
    expect((await paso(f.ana, f.acuerdo, 'cancelar')).estado).toBe(200);
    expect((await f.pedir('GET', ruta, f.ana.rep.token)).status).toBe(404);
    expect((await f.pedir('GET', url)).status).toBe(404);
    expect((await f.pedir('GET', ruta, f.s.cliente.token)).status).toBe(200);
    expect((await f.subir('Otro')).estado).toBe(409);
  });

  it('si contrata a otro para la misma carga, los papeles pasan al nuevo y el de antes no los ve', async () => {
    const f = await conFlete();
    await f.subir('Inventario');
    await paso(f.ana, f.acuerdo, 'cancelar');
    const carga = f.carga;
    await f.otro.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, {
      precio: 4_000,
    });
    const p = await f.otro.yo('POST', `/datos/conductor/camiones/cargas/${carga}/acuerdo`, {
      queLleva: CARGA.queLleva,
      recoger: CARGA.recoger,
      entregar: CARGA.entregar,
      dia: MANANA,
      precio: 4_000,
    });
    const r = await f.s.yo('POST', `/datos/camiones/acuerdos/${p.datos.acuerdo.id}/aceptar`);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.acuerdo.documentos).toMatchObject([{ nombre: 'Inventario' }]);
    const ruta = `/datos/camiones/documentos/${r.datos.acuerdo.documentos[0].id}`;
    expect((await f.pedir('GET', ruta, f.otro.rep.token)).status).toBe(200);
    expect((await f.pedir('GET', ruta, f.ana.rep.token)).status).toBe(404);
  });

  it('se borran solos con su archivo: 30 días tras entregar, y no con un problema abierto', async () => {
    const f = await conFlete();
    const { datos } = await f.subir('Inventario');
    const ruta = `/datos/camiones/documentos/${datos.documentos[0].id}`;
    const en = (dias: number) => new Date(Date.now() + dias * 86_400_000);
    const pasada = (dias: number) =>
      pasadaCamiones(f.s.m.extra as unknown as Env, f.s.m.DB, en(dias));
    for (const p of ['recogida', 'en-viaje', 'entregado']) await paso(f.ana, f.acuerdo, p);
    await pasada(29);
    expect(await filas(f)).toBe(1);
    await f.s.m.DB.prepare('UPDATE camiones_acuerdos SET en_disputa = 1').run();
    await pasada(31);
    expect(await filas(f)).toBe(1);
    await f.s.m.DB.prepare('UPDATE camiones_acuerdos SET en_disputa = 0').run();
    expect((await pasada(31))?.documentos).toBe(1);
    expect(await filas(f)).toBe(0);
    expect((await f.pedir('GET', ruta, f.s.cliente.token)).status).toBe(404);
  });

  it('al conductor le llega un aviso por el primero, no cinco', async () => {
    const f = await conFlete();
    await f.subir('Inventario');
    await f.subir('Permiso');
    const r = await f.s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM avisos_enviados WHERE usuario_id = ? AND titulo_es LIKE '%permisos y guías del viaje%'",
    )
      .bind(f.ana.id)
      .first<{ n: number }>();
    expect(r?.n).toBe(1);
  });

  it('el nombre queda sin ruta, sin extensión y sin símbolos', () => {
    expect(nombreLimpio('../../etc/Inventario de mudanza.PDF', true)).toBe('Inventario de mudanza');
    expect(nombreLimpio('a"\r\nb<c>.pdf', true)).toBe('a b c');
    expect(nombreLimpio('.pdf', true)).toBe('PDF');
    expect(nombreLimpio(undefined, false)).toBe('Foto');
  });
});
