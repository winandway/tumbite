import { describe, expect, it } from 'vitest';
import {
  TIPOS_DE_CARGA,
  diaLegible,
  estadoDeLaGuia,
  lineaDeGuia,
  textoGuia,
} from '@tumbite/compartido';
import { CARGA, MANANA, escena, paso } from '../pruebas/camiones';
import type { Env } from '../env';
import { cancelarAcuerdo } from './cliente';
import { acuerdoPorId } from './comun';
import { pasadaCamiones } from './pasada';

/**
 * C-CAMIONES-PERMISOS (26 dic 2026, orden de Richard por Gerencia) — Venezuela. Qué tipo de carga es, cómo
 * va su guía, los datos del camión para sacarla, y mover el día sin perder el acuerdo.
 */
const enDias = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const PASADO = enDias(5);
const PDF = new TextEncoder().encode('%PDF-1.4 guia');

async function contratado(extra: Record<string, unknown> = {}) {
  const s = await escena();
  await s.encender();
  const ana = await s.camionero('Ana Camionera Pérez');
  const carga = await s.publicar(extra);
  await ana.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, { precio: 4_000 });
  const p = await ana.yo('POST', `/datos/conductor/camiones/cargas/${carga}/acuerdo`, {
    queLleva: CARGA.queLleva,
    recoger: CARGA.recoger,
    entregar: CARGA.entregar,
    dia: MANANA,
    precio: 4_000,
  });
  expect(p.estado, JSON.stringify(p.datos)).toBe(201);
  const ruta = `/datos/camiones/acuerdos/${p.datos.acuerdo.id as string}`;
  const aceptar = async () => expect((await s.yo('POST', `${ruta}/aceptar`)).estado).toBe(200);
  const vivo = async () =>
    (await s.yo('GET', '/datos/camiones/contratos/vivo')).datos.contratos?.[0];
  const suyo = async () =>
    (await ana.yo('GET', '/datos/conductor/camiones/contratos')).datos.contratos[0];
  const titulos = async (id: string) =>
    (
      await s.m.DB.prepare('SELECT titulo_es FROM avisos_enviados WHERE usuario_id = ? ORDER BY id')
        .bind(id)
        .all<{ titulo_es: string }>()
    ).results.map((r) => r.titulo_es);
  return { s, ana, carga, ruta, id: p.datos.acuerdo.id as string, aceptar, vivo, suyo, titulos };
}

describe('C-CAMIONES-PERMISOS · qué vas a llevar', () => {
  it('cada tipo dice su línea y «Otra cosa» no dice nada; ninguna promete ni obliga', () => {
    expect(lineaDeGuia('mudanza', 'es')).toBe('Tu alcaldía puede pedirte un permiso de mudanza');
    expect(lineaDeGuia('mercancia', 'es')).toBe('Lleva la factura o la guía de despacho');
    expect(lineaDeGuia('animales', 'es')).toBe(lineaDeGuia('plantas', 'es'));
    expect(lineaDeGuia('plantas', 'es')).toContain('INSAI');
    expect(lineaDeGuia('alimentos', 'es')).toContain('SUNAGRO');
    expect([lineaDeGuia('otra', 'es'), lineaDeGuia(null, 'es')]).toEqual(['', '']);
    for (const t of TIPOS_DE_CARGA)
      for (const i of ['es', 'en'] as const)
        expect(lineaDeGuia(t, i)).not.toMatch(/obligatori|exige|required|must|multa|fine\b|ley/i);
  });

  it('el conductor lo ve antes de poner su precio, y no contestar no frena nada', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const a = await s.publicar({ tipoCarga: 'plantas', guia: 'sacando' });
    const b = await s.publicar({ queLleva: 'Una nevera' });
    // Sin nada que pedir no se guarda cómo va: no hay guía de qué hablar.
    const c = await s.publicar({ queLleva: 'Un sofá', tipoCarga: 'otra', guia: 'tengo' });
    const { cargas } = (await ana.yo('GET', '/datos/conductor/camiones/cargas')).datos;
    const de = (id: string) => cargas.find((x: { id: string }) => x.id === id);
    expect(de(a)).toMatchObject({ tipoCarga: 'plantas', guia: 'sacando' });
    expect(textoGuia(de(a), 'es')).toBe('La está sacando');
    expect(de(b)).toMatchObject({ tipoCarga: null, guia: null });
    expect(de(c)).toMatchObject({ tipoCarga: 'otra', guia: null });
    const malo = await s.yo('POST', '/datos/camiones/cargas', {
      ...CARGA,
      tipoCarga: 'x',
    });
    expect(malo.estado).toBeGreaterThanOrEqual(400);
  });

  it('decir que ya la tiene no retira el acuerdo que le mandaron; cambiar el día sí', async () => {
    const f = await contratado({ tipoCarga: 'plantas', guia: 'sacando' });
    const { carga } = (await f.s.yo('GET', `/datos/camiones/cargas/${f.carga}`)).datos;
    const datos = {
      zonaId: carga.zonaId,
      queLleva: carga.queLleva,
      recoger: carga.recoger,
      entregar: carga.entregar,
      dia: carga.dia,
      tipoCarga: 'plantas',
    };
    const antes = await f.titulos(f.ana.id);
    const r = await f.s.yo('PUT', `/datos/camiones/cargas/${f.carga}`, { ...datos, guia: 'tengo' });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await f.titulos(f.ana.id)).toEqual(antes);
    expect(await f.suyo()).toMatchObject({ estado: 'propuesto', guia: 'tengo' });
    await f.aceptar();
  });
});

describe('C-CAMIONES-PERMISOS · datos para la guía', () => {
  it('nombre, modelo y placa solo al cliente y solo con el flete contratado; nunca la cédula', async () => {
    const f = await contratado({ tipoCarga: 'plantas' });
    expect((await f.s.yo('GET', `${f.ruta}/datos-guia`)).estado).toBe(404);
    await f.aceptar();
    const r = await f.s.yo('GET', `${f.ruta}/datos-guia`);
    expect(Object.keys(r.datos).sort()).toEqual(['conductor', 'modelo', 'placa']);
    expect(r.datos.conductor).toBe('Ana Camionera Pérez');
    expect(r.datos.placa).not.toBe('');
    // Nada de eso viaja en las demás pantallas.
    expect(JSON.stringify(await f.vivo())).not.toContain(r.datos.placa);
    const otra = await f.s.camionero('Beto Ajeno');
    expect((await otra.yo('GET', `${f.ruta}/datos-guia`)).estado).toBeGreaterThanOrEqual(403);
    await f.s.yo('POST', `${f.ruta}/cancelar`);
    expect((await f.s.yo('GET', `${f.ruta}/datos-guia`)).estado).toBe(404);
  });

  it('«Falta la guía» hasta que adjunta algo, y no frena la recogida', async () => {
    const f = await contratado({ tipoCarga: 'animales' });
    await f.aceptar();
    expect(estadoDeLaGuia(await f.suyo())).toBe('falta');
    const sube = await f.s.m.crudo(`${f.ruta}/documentos?nombre=guia.pdf&subida=subida-guia`, {
      method: 'POST',
      body: PDF as BodyInit,
      headers: { authorization: `Bearer ${f.s.cliente.token}` },
    });
    expect(sube.status).toBe(201);
    expect(estadoDeLaGuia(await f.suyo())).toBe('adjunta');
    expect((await f.titulos(f.ana.id)).at(-1)).toContain('adjuntó los permisos y guías del viaje');
    expect((await paso(f.ana, f.id, 'recogida')).estado).toBe(200);
  });

  it('sin tipo, o con el flete entregado, no se dice nada', () => {
    expect(estadoDeLaGuia({ paso: 'contratado', documentos: [] })).toBeNull();
    expect(estadoDeLaGuia({ paso: 'contratado', tipoCarga: 'otra' })).toBeNull();
    expect(estadoDeLaGuia({ paso: 'entregado', tipoCarga: 'plantas' })).toBeNull();
  });
});

describe('C-CAMIONES-PERMISOS · mover el día sin perder el acuerdo', () => {
  const mover = (f: Awaited<ReturnType<typeof contratado>>, dia: string) =>
    f.s.yo('POST', `${f.ruta}/dia`, { dia });

  it('lo propone uno y el otro acepta: cambia el día y nada más', async () => {
    const f = await contratado({ tipoCarga: 'plantas' });
    expect((await mover(f, PASADO)).estado).toBe(409);
    await f.aceptar();
    const libro = async () =>
      (await f.s.m.DB.prepare('SELECT COUNT(*) AS n, SUM(monto) AS m FROM libro').first())!;
    const antes = await libro();
    const r = await mover(f, PASADO);
    expect(r.datos.acuerdo).toMatchObject({
      dia: MANANA,
      diaPropuesto: { dia: PASADO, por: 'cliente' },
    });
    await mover(f, PASADO);
    const avisos = (await f.titulos(f.ana.id)).filter((x) => x.includes('mover el flete'));
    expect(avisos).toHaveLength(1);
    // Quien lo propuso no se contesta solo.
    const cuerpo = { acepta: true, dia: PASADO };
    expect((await f.s.yo('POST', `${f.ruta}/dia/respuesta`, cuerpo)).estado).toBe(409);
    expect((await f.vivo()).dia).toBe(MANANA);

    const si = await f.ana.yo('POST', `${f.ruta}/dia/respuesta`, cuerpo);
    expect(si.estado, JSON.stringify(si.datos)).toBe(200);
    expect((await f.ana.yo('POST', `${f.ruta}/dia/respuesta`, cuerpo)).estado).toBe(200);
    expect(await f.vivo()).toMatchObject({
      dia: PASADO,
      diaPropuesto: null,
      precio: 4_000,
      paso: 'contratado',
    });
    const g = await f.s.m.DB.prepare('SELECT dia, estado FROM camiones_cargas').first();
    expect(g).toEqual({ dia: PASADO, estado: 'contratada' });
    expect(await libro()).toEqual(antes);
    expect(
      (await f.titulos(f.s.cliente.id)).filter((x) => x.includes('aceptó el día')),
    ).toHaveLength(1);
  });

  it('el conductor lo propone y el cliente dice que no: sigue el de antes', async () => {
    const f = await contratado();
    await f.aceptar();
    await f.ana.yo('POST', `${f.ruta}/dia`, { dia: PASADO });
    const no = await f.s.yo('POST', `${f.ruta}/dia/respuesta`, { acepta: false, dia: PASADO });
    expect(no.datos.acuerdo).toMatchObject({ dia: MANANA, diaPropuesto: null });
    expect((await f.titulos(f.ana.id)).at(-1)).toContain('no puede ese día');
  });

  it('no se acepta un día que cambió, ni uno pasado, ni con la carga ya recogida', async () => {
    const f = await contratado();
    await f.aceptar();
    expect((await mover(f, enDias(-3))).estado).toBe(422);
    expect((await mover(f, MANANA)).estado).toBe(422);
    await mover(f, PASADO);
    await mover(f, enDias(6));
    const vieja = await f.ana.yo('POST', `${f.ruta}/dia/respuesta`, { acepta: true, dia: PASADO });
    expect(vieja.estado).toBe(409);
    expect((await f.vivo()).dia).toBe(MANANA);
    await paso(f.ana, f.id, 'recogida');
    expect((await mover(f, PASADO)).estado).toBe(409);
    expect((await f.vivo()).diaPropuesto).toBeNull();
    const ajena = await f.s.camionero('Beto Ajeno');
    expect((await ajena.yo('POST', `${f.ruta}/dia`, { dia: PASADO })).estado).toBe(404);
  });

  it('ningún flete se pone a más de tres meses: la comisión quedaría apartada todo ese tiempo', async () => {
    const f = await contratado();
    await f.aceptar();
    const r = await mover(f, enDias(120));
    expect(r.estado).toBe(422);
    expect(r.datos.error).toBe('Choose a day within the next three months.');
    expect((await f.vivo()).diaPropuesto).toBeNull();
    expect((await mover(f, enDias(80))).estado).toBe(200);
    const lejos = await f.s.yo('POST', '/datos/camiones/cargas', { ...CARGA, dia: enDias(120) });
    expect(lejos.estado).toBe(422);
  });

  it('si mueven el día mientras el cierre solo lo estaba mirando, no se cierra', async () => {
    const f = await contratado();
    await f.aceptar();
    const { DB } = f.s.m;
    await DB.prepare('UPDATE camiones_acuerdos SET dia = ?').bind(enDias(-9)).run();
    const leido = (await acuerdoPorId(DB, f.id))!;
    await DB.prepare('UPDATE camiones_acuerdos SET dia = ?').bind(PASADO).run();
    await expect(
      cancelarAcuerdo(DB, leido, 'equipo', 'x', { soloSinRecoger: true }),
    ).rejects.toThrow();
    expect((await f.vivo()).paso).toBe('contratado');
  });

  it('con el día movido, «¿llegó tu camión?» y el cierre se cuentan desde el nuevo', async () => {
    const f = await contratado();
    await f.aceptar();
    const { DB } = f.s.m;
    await DB.prepare(
      "UPDATE camiones_acuerdos SET dia = ?, atraso_avisado_en = datetime('now', '-5 days'), cierre_avisado_en = datetime('now', '-2 days')",
    )
      .bind(enDias(-9))
      .run();
    await mover(f, PASADO);
    await f.ana.yo('POST', `${f.ruta}/dia/respuesta`, { acepta: true, dia: PASADO });
    expect(await pasadaCamiones({ DB } as Env, DB)).toBeNull();
    expect((await f.vivo()).paso).toBe('contratado');
    expect(
      await DB.prepare(
        'SELECT atraso_avisado_en AS a, cierre_avisado_en AS c FROM camiones_acuerdos',
      ).first(),
    ).toEqual({ a: null, c: null });
    expect(diaLegible(PASADO, 'es')).not.toBe('');
  });
});
