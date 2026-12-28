import { describe, expect, it } from 'vitest';
import { FOTOS_POR_CARGA, textoMudanza } from '@tumbite/compartido';
import { CARGA, MANANA, contratar, escena } from '../pruebas/camiones';
import type { Env } from '../env';
import { pasadaCamiones } from './pasada';

/**
 * C-CAMIONES-ASISTENTE (Richard, 27 dic 2026: «Sí, así») — Venezuela, visible desde cualquier país. Lo que
 * el pedido paso a paso guarda de más (ayudantes, ascensor, tipo de camión y fotos) y a cuántos les llega.
 */
const PNG = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  ),
  (x) => x.charCodeAt(0),
);

async function preparar() {
  const s = await escena();
  await s.encender();
  const pedir = (metodo: string, ruta: string, token?: string, cuerpo?: Uint8Array) =>
    s.m.crudo(ruta, {
      method: metodo,
      headers: token ? { authorization: `Bearer ${token}` } : {},
      ...(cuerpo ? { body: cuerpo as BodyInit } : {}),
    });
  const subir = async (n: string, token = s.cliente.token, cuerpo: Uint8Array = PNG) => {
    const r = await pedir(
      'POST',
      `/datos/camiones/fotos-de-carga?subida=subida-${n}`,
      token,
      cuerpo,
    );
    return { estado: r.status, id: ((await r.json()) as { id: string }).id };
  };
  const ver = async (id: string, token?: string) =>
    (await pedir('GET', `/datos/camiones/fotos-de-carga/${id}`, token)).status;
  const cuantas = async () =>
    Number(
      (
        await s.m.DB.prepare('SELECT COUNT(*) AS n FROM camiones_fotos_carga').first<{
          n: number;
        }>()
      )?.n,
    );
  return { s, pedir, subir, ver, cuantas };
}
const enSuLista = async (c: { yo: any }, carga: string) =>
  (await c.yo('GET', '/datos/conductor/camiones/cargas')).datos.cargas.find(
    (g: { id: string }) => g.id === carga,
  );

describe('C-CAMIONES-ASISTENTE · los datos', () => {
  it('ayudantes, ascensor y tipo de camión le llegan al camionero, también en su flete', async () => {
    const { s } = await preparar();
    const ana = await s.camionero('Ana Camionera');
    const carga = await s.publicar({
      ayudantes: 2,
      pisoRecoger: 2,
      ascensorRecoger: false,
      pisoEntregar: 0,
      ascensorEntregar: true,
      tipoCamion: 'mediano',
    });
    const pide = 'Que lleves 2 ayudantes · del 2 a planta baja · sin ascensor donde se recoge';
    // En planta baja el ascensor no cuenta, aunque lo mande.
    expect(textoMudanza(await enSuLista(ana, carga), 'conductor', 'es')).toBe(pide);
    expect((await enSuLista(ana, carga)).tipoCamion).toBe('mediano');
    // Una app de antes sigue leyendo quién carga.
    expect((await enSuLista(ana, carga)).quienCarga).toBe('conductor');
    await s.yo('PUT', `/datos/camiones/cargas/${carga}`, {
      ...CARGA,
      quienCarga: 'conductor',
      pisoRecoger: 2,
      pisoEntregar: 0,
    });
    // Guardar desde una app de antes no borra lo que no conoce.
    expect(textoMudanza(await enSuLista(ana, carga), 'conductor', 'es')).toBe(pide);
  });

  it('en el flete contratado siguen los ayudantes y el ascensor', async () => {
    const { s } = await preparar();
    const ana = await s.camionero('Ana Camionera');
    const { carga } = await contratar(s, ana);
    await s.m.DB.prepare(
      'UPDATE camiones_cargas SET ayudantes = 1, piso_entregar = 3, ascensor_entregar = 1 WHERE id = ?',
    )
      .bind(carga)
      .run();
    const [flete] = (await ana.yo('GET', '/datos/conductor/camiones/contratos')).datos.contratos;
    expect(textoMudanza(flete, 'conductor', 'en')).toBe(
      'Bring 1 helper · delivery: floor 3 · elevator at delivery',
    );
  });
});

describe('C-CAMIONES-ASISTENTE · a cuántos les llega', () => {
  it('el número del botón es el de los avisados, con su tipo de camión', async () => {
    const { s } = await preparar();
    const ana = await s.camionero('Ana Camionera');
    const beto = await s.camionero('Beto Camionero', 2_000, 'camion_mudanza');
    const alcance = async (mas = '') =>
      (await s.yo('GET', `/datos/camiones/alcance?zona=${CARGA.zonaId}${mas}`)).datos;
    expect(await alcance()).toEqual({ camiones: 2, deCualquiera: 2 });
    expect(await alcance('&tipo=grande')).toEqual({ camiones: 1, deCualquiera: 2 });
    expect(await alcance('&tipo=camioneta')).toEqual({ camiones: 0, deCualquiera: 2 });
    expect(await alcance('&peso=5000')).toEqual({ camiones: 1, deCualquiera: 1 });
    // Contar no le avisa a nadie.
    const avisos = await s.m.DB.prepare('SELECT COUNT(*) AS n FROM camiones_avisos').first<{
      n: number;
    }>();
    expect(avisos?.n).toBe(0);
    const r = await s.yo('POST', '/datos/camiones/cargas', { ...CARGA, tipoCamion: 'grande' });
    expect(r.datos.avisados).toBe(1);
    expect(await enSuLista(beto, r.datos.id)).toBeTruthy();
    expect(await enSuLista(ana, r.datos.id)).toBeUndefined();
  });

  it('si no hay de ese tipo, las ciudades cercanas no se ofrecen por camiones que no son', async () => {
    const { s } = await preparar();
    await s.camionero('Ana Camionera');
    const r = await s.yo('POST', '/datos/camiones/cargas', { ...CARGA, tipoCamion: 'camioneta' });
    expect(r.datos).toMatchObject({ avisados: 0, sinCamiones: true, ciudadesCercanas: [] });
  });

  it('a un camión escogido por su ficha no se le pide otro tipo', async () => {
    const { s } = await preparar();
    const ana = await s.camionero('Ana Camionera');
    const r = await s.yo('POST', '/datos/camiones/cargas', {
      ...CARGA,
      camionId: ana.camion,
      tipoCamion: 'grande',
    });
    expect(r.datos.avisados).toBe(1);
    expect((await enSuLista(ana, r.datos.id)).tipoCamion).toBeNull();
  });
});

describe('C-CAMIONES-ASISTENTE · las fotos', () => {
  it('sueltas las ve solo quien las subió; enviadas, solo quien puede contestar', async () => {
    const f = await preparar();
    const ana = await f.s.camionero('Ana Camionera');
    const beto = await f.s.camionero('Beto Camionero', 2_000, 'camion_mudanza');
    const otro = await f.s.m.cuenta('cliente', 'Otra Persona');
    const { id, estado } = await f.subir('1');
    expect(estado).toBe(201);
    expect(await f.ver(id, f.s.cliente.token)).toBe(200);
    for (const t of [ana.rep.token, otro.token]) expect(await f.ver(id, t)).toBe(404);
    expect(await f.ver(id)).toBe(401);

    const carga = await f.s.publicar({ fotos: [id] });
    expect((await enSuLista(ana, carga)).fotos).toEqual([id]);
    for (const t of [ana.rep.token, beto.rep.token]) expect(await f.ver(id, t)).toBe(200);
    expect(await f.ver(id, otro.token)).toBe(404);

    // Contratado uno, el otro deja de verla. Y nunca queda en una caché.
    await f.s.m.DB.prepare("UPDATE camiones_cargas SET estado = 'contratada' WHERE id = ?")
      .bind(carga)
      .run();
    expect(await f.ver(id, beto.rep.token)).toBe(404);
    const r = await f.pedir('GET', `/datos/camiones/fotos-de-carga/${id}`, f.s.cliente.token);
    expect(r.headers.get('cache-control')).toBe('private, no-store');
  });

  it('para un solo camión, el de al lado no la ve; con un bloqueo, tampoco', async () => {
    const f = await preparar();
    const ana = await f.s.camionero('Ana Camionera');
    const beto = await f.s.camionero('Beto Camionero');
    const { id } = await f.subir('1');
    await f.s.publicar({ fotos: [id], camionId: ana.camion });
    expect(await f.ver(id, ana.rep.token)).toBe(200);
    expect(await f.ver(id, beto.rep.token)).toBe(404);
  });

  it('quien no la tiene en su lista no abre sus fotos: no puede con el peso, dijo que no, oculto o vencida', async () => {
    const f = await preparar();
    const ana = await f.s.camionero('Ana Camionera');
    const beto = await f.s.camionero('Beto Camionero', 2_000, 'camion_mudanza');
    const { id } = await f.subir('1');
    const carga = await f.s.publicar({ fotos: [id], pesoKg: 5_000 });
    const db = f.s.m.DB;
    const dicen = async (c: typeof ana, si: boolean) => {
      expect(Boolean(await enSuLista(c, carga))).toBe(si);
      expect(await f.ver(id, c.rep.token)).toBe(si ? 200 : 404);
    };
    // El de Ana lleva 3.000 kg; el de Beto puede con 5.000.
    await dicen(ana, false);
    await dicen(beto, true);
    // Oculta su aviso.
    await db
      .prepare(
        'INSERT INTO camiones_fichas (vehiculo_id, conductor_id, visible) VALUES (?1, ?2, 0) ON CONFLICT(vehiculo_id) DO UPDATE SET visible = 0',
      )
      .bind(beto.camion, beto.id)
      .run();
    await dicen(beto, false);
    await db
      .prepare('UPDATE camiones_fichas SET visible = 1 WHERE vehiculo_id = ?')
      .bind(beto.camion)
      .run();
    await dicen(beto, true);
    // La carga venció: el estado sigue «abierta», pero ya no sale.
    await db
      .prepare("UPDATE camiones_cargas SET dia = '2020-01-01' WHERE id = ?")
      .bind(carga)
      .run();
    await dicen(beto, false);
    await db.prepare('UPDATE camiones_cargas SET dia = ? WHERE id = ?').bind(MANANA, carga).run();
    // «No me interesa».
    const r = await beto.yo('POST', `/datos/conductor/camiones/cargas/${carga}/no-interesa`, {});
    expect(r.estado, JSON.stringify(r.datos)).toBeLessThan(300);
    await dicen(beto, false);
  });

  it('la misma foto enviada dos veces es una; un PDF no entra; y hay tope', async () => {
    const f = await preparar();
    const a = await f.subir('1');
    expect(await f.subir('1')).toEqual({ estado: 200, id: a.id });
    expect((await f.subir('2', undefined, new TextEncoder().encode('%PDF-1.7'))).estado).toBe(415);
    for (let i = 2; i <= 10; i++) expect((await f.subir(`n${i}`)).estado).toBe(201);
    expect((await f.subir('n11')).estado).toBe(409);
    const muchas = Array.from({ length: FOTOS_POR_CARGA + 1 }, () => a.id);
    expect(
      (await f.s.yo('POST', '/datos/camiones/cargas', { ...CARGA, fotos: muchas })).estado,
    ).toBe(400);
  });

  it('nadie pone en su carga la foto de otra persona', async () => {
    const f = await preparar();
    const otro = await f.s.m.cuenta('cliente', 'Otra Persona');
    const { id } = await f.subir('1', otro.token);
    const r = await f.s.yo('POST', '/datos/camiones/cargas', { ...CARGA, fotos: [id] });
    expect(r.estado).toBe(409);
    expect(
      (await f.pedir('DELETE', `/datos/camiones/fotos-de-carga/${id}`, f.s.cliente.token)).status,
    ).toBe(404);
    expect(await f.ver(id, otro.token)).toBe(200);
  });

  it('al cambiar la carga se quitan y se agregan; publicada otra vez, conserva las suyas', async () => {
    const f = await preparar();
    const [a, b] = [await f.subir('1'), await f.subir('2')];
    const carga = await f.s.publicar({ fotos: [a.id] });
    const suyas = async (g: string) =>
      (await f.s.yo('GET', `/datos/camiones/cargas/${g}`)).datos.carga.fotos;
    await f.s.yo('PUT', `/datos/camiones/cargas/${carga}`, { ...CARGA, fotos: [b.id] });
    expect(await suyas(carga)).toEqual([b.id]);
    expect(await f.ver(a.id, f.s.cliente.token)).toBe(404);
    // Una app de antes no las manda: se quedan.
    await f.s.yo('PUT', `/datos/camiones/cargas/${carga}`, { ...CARGA, queLleva: 'Una nevera' });
    expect(await suyas(carga)).toEqual([b.id]);
    await f.s.m.DB.prepare("UPDATE camiones_cargas SET estado = 'cerrada' WHERE id = ?")
      .bind(carga)
      .run();
    const otra = await f.s.yo('POST', `/datos/camiones/cargas/${carga}/repetir`, { dia: MANANA });
    expect(otra.estado, JSON.stringify(otra.datos)).toBe(201);
    const [copia] = await suyas(otra.datos.id);
    expect(copia).toBeTruthy();
    expect(copia).not.toBe(b.id);
    expect(await f.ver(copia, f.s.cliente.token)).toBe(200);
    expect(await suyas(carga)).toEqual([b.id]);
  });

  it('se borran solas: la que nunca se envió a los 14 días, la de un flete vivo nunca', async () => {
    const f = await preparar();
    const ana = await f.s.camionero('Ana Camionera');
    const [suelta, suya] = [await f.subir('1'), await f.subir('2')];
    const { carga } = await contratar(f.s, ana);
    await f.s.m.DB.prepare('UPDATE camiones_fotos_carga SET carga_id = ? WHERE id = ?')
      .bind(carga, suya.id)
      .run();
    // Ya recogido: el flete no se cierra solo.
    await f.s.m.DB.prepare("UPDATE camiones_acuerdos SET paso = 'en_viaje' WHERE carga_id = ?")
      .bind(carga)
      .run();
    const en = (dias: number) =>
      pasadaCamiones(
        f.s.m.extra as unknown as Env,
        f.s.m.DB,
        new Date(Date.now() + dias * 86_400_000),
      );
    await en(13);
    expect(await f.cuantas()).toBe(2);
    await en(15);
    expect(await f.ver(suelta.id, f.s.cliente.token)).toBe(404);
    await en(45);
    expect(await f.ver(suya.id, ana.rep.token)).toBe(200);
    // Pagado hoy: se queda 30 días más desde que se entregó, y después se borra.
    await f.s.m.DB.prepare(
      "UPDATE camiones_acuerdos SET paso = 'pagado', entregado_en = datetime('now') WHERE carga_id = ?",
    )
      .bind(carga)
      .run();
    await f.s.m.DB.prepare(
      "UPDATE camiones_fotos_carga SET creado_en = datetime('now', '-60 days') WHERE id = ?",
    )
      .bind(suya.id)
      .run();
    await en(29);
    expect(await f.cuantas()).toBe(1);
    await en(31);
    expect(await f.cuantas()).toBe(0);
  });
});
