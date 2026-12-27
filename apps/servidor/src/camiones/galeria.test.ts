import { describe, expect, it } from 'vitest';
import { limpiarFoto } from '../fotoLimpia';
import { fichaKyc } from '../kycSimple';
import { type Camionero, type Escena, escena } from '../pruebas/camiones';
import { jpegConGps } from '../pruebas/fotoConGps';

/**
 * C-CAMIONES-GALERIA (26 dic 2026, orden de Richard por Gerencia: «como una especie de galería de los
 * camiones… hasta 10 fotos») — Venezuela. Casos 27 a 31 de docs/SIMULACION-CAMIONES.md.
 */
const FICHA = '/datos/conductor/camiones/ficha';
const almacen = (s: Escena) => s.m.extra.BUCKET as R2Bucket;
const marca = (n: number) => `subida-de-prueba-${n}`;

async function subir(s: Escena, token: string, ruta: string, bytes: Uint8Array = jpegConGps()) {
  const r = await s.m.crudo(ruta, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'image/jpeg' },
    body: bytes as BodyInit,
  });
  return { estado: r.status, datos: (await r.json()) as { id: string; error?: string } };
}
const suya = (s: Escena, c: Camionero, n: number, bytes?: Uint8Array) =>
  subir(s, c.rep.token, `${FICHA}/fotos?vehiculo=${c.camion}&subida=${marca(n)}`, bytes);

const enDriver = async (c: Camionero) =>
  (await c.yo('GET', FICHA)).datos.camiones[0].fotos as {
    id: string;
    url: string;
    estado: string;
    motivo: string;
  }[];
const alCliente = async (s: Escena, c: Camionero) =>
  (await s.yo('GET', `/datos/camiones/${c.camion}`)).datos.camion as {
    foto: string;
    fotos: string[];
  };
const ver = (s: Escena, ruta: string, token?: string) =>
  s.m.crudo(ruta, { headers: token ? { authorization: `Bearer ${token}` } : {} });

/** El equipo decide una foto, en la misma bandeja de los documentos. */
const decidir = (s: Escena, c: Camionero, foto: string, cuerpo: Record<string, unknown>) =>
  s.equipo('PUT', `/datos/admin/vehiculos/${c.camion}/permisos-camion/${foto}`, cuerpo);
async function publicarTodas(s: Escena, c: Camionero) {
  for (const f of await enDriver(c))
    if (f.estado === 'pendiente')
      expect((await decidir(s, c, f.id, { estado: 'aprobado' })).estado).toBe(200);
}

async function conCamion() {
  const s = await escena();
  await s.encender();
  return { s, ana: await s.camionero('Ana Camionera') };
}

describe('C-CAMIONES-GALERIA', () => {
  it('sin fotos sale igual; la primera es la portada y las demás van en orden', async () => {
    const { s, ana } = await conCamion();
    expect(await alCliente(s, ana)).toMatchObject({ foto: '', fotos: [] });
    for (const n of [1, 2, 3]) expect((await suya(s, ana, n)).estado).toBe(201);
    await publicarTodas(s, ana);
    const c = await alCliente(s, ana);
    expect(c.fotos).toHaveLength(3);
    expect(c.foto).toBe(c.fotos[0]);
    expect(c.foto).toContain(marca(1));
    const r = await ver(s, c.fotos[1]!);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/jpeg');
  });

  it('la foto se guarda sin la ubicación que trae el teléfono', async () => {
    const { s, ana } = await conCamion();
    await suya(s, ana, 1);
    await publicarTodas(s, ana);
    const bytes = new Uint8Array(
      await (await ver(s, (await alCliente(s, ana)).foto)).arrayBuffer(),
    );
    expect(bytes.byteLength).toBeLessThan(jpegConGps().byteLength);
    // El original sí la traía; la guardada no.
    expect(limpiarFoto(jpegConGps(), 'image/jpeg').gps).not.toBeNull();
    expect(limpiarFoto(bytes, 'image/jpeg').gps).toBeNull();
  });

  it('si se perdió la respuesta y la manda otra vez, no se repite', async () => {
    const { s, ana } = await conCamion();
    const a = await suya(s, ana, 1);
    const b = await suya(s, ana, 1);
    expect([a.estado, b.estado]).toEqual([201, 200]);
    expect(b.datos.id).toBe(a.datos.id);
    expect(await enDriver(ana)).toHaveLength(1);
  });

  it('diez a la vez entran todas; la once no, y no deja un archivo suelto', async () => {
    const { s, ana } = await conCamion();
    const once = await Promise.all(Array.from({ length: 11 }, (_, n) => suya(s, ana, n)));
    expect(once.filter((r) => r.estado === 201)).toHaveLength(10);
    const fuera = once.find((r) => r.estado !== 201)!;
    expect(fuera.estado).toBe(409);
    expect(fuera.datos.error).toMatch(/10 (fotos|photos)/);
    expect(await enDriver(ana)).toHaveLength(10);
    const { objects } = await almacen(s).list({ prefix: `camiones/${ana.id}/` });
    expect(objects).toHaveLength(10);
  });

  it('ordenar cambia la portada; con una lista vieja no se pierde la foto que acaba de entrar', async () => {
    const { s, ana } = await conCamion();
    for (const n of [1, 2]) await suya(s, ana, n);
    await publicarTodas(s, ana);
    const [uno, dos] = (await enDriver(ana)).map((f) => f.id);
    const ordenar = (orden: (string | undefined)[]) =>
      ana.yo('PUT', `${FICHA}/fotos`, { vehiculoId: ana.camion, orden });
    expect((await ordenar([dos, uno])).estado).toBe(200);
    expect((await alCliente(s, ana)).foto).toContain(marca(2));
    await suya(s, ana, 3);
    for (const mala of [[uno, dos], [uno, uno, dos], [uno, dos, 'otra-que-no-es'], []])
      expect((await ordenar(mala)).estado).toBe(409);
    expect((await enDriver(ana)).map((f) => f.id.slice(-1))).toEqual(['2', '1', '3']);
  });

  it('borrar la portada deja la siguiente; borrar la última vuelve al ícono; el archivo también se va', async () => {
    const { s, ana } = await conCamion();
    for (const n of [1, 2]) await suya(s, ana, n);
    await publicarTodas(s, ana);
    const [uno, dos] = await enDriver(ana);
    const vieja = (await alCliente(s, ana)).foto;
    const borrar = (id: string) => ana.yo('DELETE', `${FICHA}/fotos/${id}?vehiculo=${ana.camion}`);
    expect((await borrar(uno!.id)).estado).toBe(200);
    expect((await borrar(uno!.id)).estado).toBe(200);
    expect((await alCliente(s, ana)).foto).toContain(marca(2));
    expect((await ver(s, vieja)).status).toBe(404);
    await borrar(dos!.id);
    expect(await alCliente(s, ana)).toMatchObject({ foto: '', fotos: [] });
    const { objects } = await almacen(s).list({ prefix: `camiones/${ana.id}/` });
    expect(objects).toHaveLength(0);
  });

  it('con el aviso oculto el público no las ve y su conductor sí; otro conductor, nunca', async () => {
    const { s, ana } = await conCamion();
    await suya(s, ana, 1);
    await publicarTodas(s, ana);
    const publica = (await alCliente(s, ana)).foto;
    const [mia] = await enDriver(ana);
    await ana.yo('PUT', FICHA, { vehiculoId: ana.camion, visible: false });
    expect((await ver(s, publica)).status).toBe(404);
    const propia = await ver(s, mia!.url, ana.rep.token);
    expect(propia.status).toBe(200);
    expect(propia.headers.get('cache-control')).toBe('private, no-store');
    const beto = await s.camionero('Beto Camionero');
    expect((await ver(s, mia!.url, beto.rep.token)).status).toBe(404);
    expect((await ver(s, mia!.url)).status).toBe(401);
    expect(
      (await subir(s, beto.rep.token, `${FICHA}/fotos?vehiculo=${ana.camion}&subida=${marca(9)}`))
        .estado,
    ).toBe(404);
  });

  it('lo que no es una foto no entra, aunque diga que lo es', async () => {
    const { s, ana } = await conCamion();
    const pdf = new TextEncoder().encode('%PDF-1.7 hola');
    expect((await suya(s, ana, 1, pdf)).estado).toBe(415);
    expect(await enDriver(ana)).toHaveLength(0);
  });

  it('el equipo sube y borra en nombre del conductor, y queda quién lo hizo', async () => {
    const { s, ana } = await conCamion();
    const ruta = `/datos/admin/vehiculos/${ana.camion}/galeria`;
    const r = await subir(s, s.admin.token, `${ruta}?subida=${marca(1)}`);
    expect(r.estado).toBe(201);
    // La subió el equipo: ya la miró, sale enseguida.
    expect(await enDriver(ana)).toMatchObject([{ estado: 'aprobado' }]);
    expect((await alCliente(s, ana)).fotos).toHaveLength(1);
    const g = await s.equipo('GET', ruta);
    expect(g.datos).toMatchObject({ maximo: 10, fotos: [{ id: r.datos.id }] });
    expect((await ver(s, g.datos.fotos[0].url, s.admin.token)).status).toBe(200);
    expect((await ver(s, g.datos.fotos[0].url, ana.rep.token)).status).toBe(403);
    expect((await s.equipo('DELETE', `${ruta}/${r.datos.id}`)).estado).toBe(200);
    expect(await enDriver(ana)).toHaveLength(0);
    const { results } = await s.m.DB.prepare(
      "SELECT actor_id, accion, objeto FROM auditoria_admin WHERE accion LIKE 'camiones.foto%' ORDER BY rowid",
    ).all();
    expect(results).toEqual([
      { actor_id: s.admin.id, accion: 'camiones.foto_agregada', objeto: `vehiculo:${ana.camion}` },
      { actor_id: s.admin.id, accion: 'camiones.foto_quitada', objeto: `vehiculo:${ana.camion}` },
    ]);
  });

  it('su dueño la ve «En revisión» al momento; el cliente, solo cuando el equipo la publica', async () => {
    const { s, ana } = await conCamion();
    for (const n of [1, 2]) await suya(s, ana, n);
    const [uno, dos] = await enDriver(ana);
    expect([uno!.estado, dos!.estado]).toEqual(['pendiente', 'pendiente']);
    expect((await ver(s, uno!.url, ana.rep.token)).status).toBe(200);
    // La ficha sale igual, sin foto, y la dirección de la foto tampoco la entrega.
    expect(await alCliente(s, ana)).toMatchObject({ foto: '', fotos: [] });
    expect((await ver(s, `/datos/camiones/${ana.camion}/fotos/${uno!.id}`)).status).toBe(404);
    // Con la segunda aprobada, la portada es esa: la primera sigue esperando.
    await decidir(s, ana, dos!.id, { estado: 'aprobado' });
    const c = await alCliente(s, ana);
    expect(c.fotos).toHaveLength(1);
    expect(c.foto).toContain(dos!.id);
  });

  it('«Pedir otra foto» dice por qué en su idioma y abre esa foto; las demás siguen publicadas', async () => {
    const { s, ana } = await conCamion();
    for (const n of [1, 2]) await suya(s, ana, n);
    const [uno, dos] = await enDriver(ana);
    await decidir(s, ana, uno!.id, { estado: 'aprobado' });
    const avisos = async () =>
      (
        await s.m.DB.prepare(
          "SELECT cuerpo_es, cuerpo_en, datos_json FROM avisos_enviados WHERE usuario_id = ? AND datos_json LIKE '%camiones_aviso%'",
        )
          .bind(ana.rep.id)
          .all<{ cuerpo_es: string; cuerpo_en: string; datos_json: string }>()
      ).results;
    expect(await avisos()).toHaveLength(0);
    // Sin motivo no se devuelve: el conductor no sabría qué cambiar.
    expect((await decidir(s, ana, dos!.id, { estado: 'rechazado' })).estado).toBe(422);
    await decidir(s, ana, dos!.id, {
      estado: 'rechazado',
      motivo: 'Se ve la placa.',
    });
    expect(await enDriver(ana)).toMatchObject([
      { estado: 'aprobado' },
      // Escrito en español por el equipo; quien pide en inglés lo lee en inglés.
      { estado: 'rechazado', motivo: 'The license plate is visible.' },
    ]);
    expect((await alCliente(s, ana)).fotos).toHaveLength(1);
    const [aviso] = await avisos();
    expect(aviso!.cuerpo_es).toContain('Se ve la placa.');
    expect(aviso!.cuerpo_en).toContain('The license plate is visible.');
    expect(JSON.parse(aviso!.datos_json)).toMatchObject({ tipo: 'camiones_aviso', foto: dos!.id });
  });

  it('la foto nueva queda en el lugar de la que cambia, y vuelve a revisión', async () => {
    const { s, ana } = await conCamion();
    for (const n of [1, 2, 3]) await suya(s, ana, n);
    await publicarTodas(s, ana);
    const antes = await enDriver(ana);
    const cambiar = (n: number, vieja: string) =>
      subir(
        s,
        ana.rep.token,
        `${FICHA}/fotos?vehiculo=${ana.camion}&subida=${marca(n)}&reemplaza=${vieja}`,
      );
    expect((await cambiar(7, antes[1]!.id)).estado).toBe(201);
    // Se perdió la respuesta y la manda otra vez: es la misma.
    expect((await cambiar(7, antes[1]!.id)).estado).toBe(200);
    const ahora = await enDriver(ana);
    expect(ahora.map((f) => [f.id.slice(-1), f.estado])).toEqual([
      ['1', 'aprobado'],
      ['7', 'pendiente'],
      ['3', 'aprobado'],
    ]);
    // Cambiar una que ya no está no agrega nada.
    expect((await cambiar(8, antes[1]!.id)).estado).toBe(409);
    expect(await enDriver(ana)).toHaveLength(3);
    const { objects } = await almacen(s).list({ prefix: `camiones/${ana.id}/` });
    expect(objects).toHaveLength(3);
    const filas = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM camiones_permisos WHERE tipo = 'foto'",
    ).first<{ n: number }>();
    expect(filas?.n).toBe(3);
  });

  it('con las diez puestas también se puede cambiar una', async () => {
    const { s, ana } = await conCamion();
    for (let n = 0; n < 10; n++) await suya(s, ana, n);
    const [uno] = await enDriver(ana);
    const r = await subir(
      s,
      ana.rep.token,
      `${FICHA}/fotos?vehiculo=${ana.camion}&subida=${marca(20)}&reemplaza=${uno!.id}`,
    );
    expect(r.estado).toBe(201);
    expect(await enDriver(ana)).toHaveLength(10);
  });

  it('la foto no se mezcla con sus permisos: ni en su lista ni para borrarla por ahí', async () => {
    const { s, ana } = await conCamion();
    await suya(s, ana, 1);
    const [f] = await enDriver(ana);
    expect((await ana.yo('GET', FICHA)).datos.camiones[0].permisos).toEqual([]);
    await publicarTodas(s, ana);
    await ana.yo('DELETE', `/datos/conductor/camiones/permisos/${f!.id}`);
    expect(await enDriver(ana)).toMatchObject([{ id: f!.id, estado: 'aprobado' }]);
    expect((await ver(s, f!.url, ana.rep.token)).status).toBe(200);
  });

  it('la foto que espera no lo frena: contesta con su precio igual', async () => {
    const { s, ana } = await conCamion();
    await suya(s, ana, 1);
    const carga = await s.publicar();
    expect(
      (
        await ana.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, {
          precio: 4_000,
        })
      ).estado,
    ).toBe(200);
  });

  it('cae en la bandeja del equipo y sale al publicarla', async () => {
    const { s, ana } = await conCamion();
    await s.m.DB.prepare('UPDATE usuarios SET es_prueba = 0 WHERE id = ?').bind(ana.rep.id).run();
    const cola = async () => {
      for (const estado of ['cuentas_nuevas', 'por_revisar']) {
        const r = await s.equipo('GET', `/datos/admin/kyc?estado=${estado}&cuentas=todas`);
        const fila = (r.datos.solicitudes as { id: string; subido?: { que: string } }[]).find(
          (x) => x.id === ana.rep.id,
        );
        if (fila) return fila.subido?.que;
      }
      return undefined;
    };
    await suya(s, ana, 1);
    expect(await cola()).toBe('doc_vehiculo:foto_aviso');
    const ficha = await fichaKyc(s.m.DB, ana.rep.id);
    expect(ficha.permisosCamion).toMatchObject([
      { papel: { tipo: 'foto_aviso' }, frena: false, accion: { esFoto: true, pideFecha: false } },
    ]);
    await publicarTodas(s, ana);
    expect(await cola()).toBeUndefined();
    expect((await fichaKyc(s.m.DB, ana.rep.id)).permisosCamion ?? []).toHaveLength(0);
  });
});
