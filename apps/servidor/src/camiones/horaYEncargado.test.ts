import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { horaLegible } from '@tumbite/compartido';
import { usarTransporteCorreo } from '../correo';
import { usarTransporteAvisos } from '../notificaciones';
import { CARGA, type Camionero, type Escena, MANANA, escena, paso } from '../pruebas/camiones';

/**
 * C-CAMIONES-HORA y C-CAMIONES-ENCARGADO (Richard, 27 dic 2026, en su mudanza) — Venezuela, visible desde
 * cualquier país. La hora de recogida va en todo el camino; quien recibe al camión lo ve el conductor SOLO
 * con el acuerdo aceptado.
 */
const RECIBE = {
  recibeRecoger: { nombre: 'Marta Lobo', telefono: '0412 555 0177' },
  recibeEntregar: { nombre: 'Tío Beto', telefono: '' },
};
const SECRETOS = ['Marta', 'Beto', '5550177', '555 0177'];

let sonaron: string[] = [];
let correos: string[] = [];
beforeEach(() => {
  sonaron = [];
  correos = [];
  usarTransporteAvisos(async (_u, init) => {
    sonaron.push(String(init?.body));
    const n = [JSON.parse(String(init?.body))].flat().length;
    return Response.json({ data: Array.from({ length: n }, () => ({ status: 'ok', id: 'x' })) });
  });
  usarTransporteCorreo(async (_e, init) => {
    correos.push(String(init.body));
    return Response.json({ success: true, message_id: 'm' });
  });
});
afterEach(() => {
  usarTransporteAvisos(null);
  usarTransporteCorreo(null);
});

async function preparar(extra: object = { hora: '08:00', ...RECIBE }) {
  const s = await escena();
  await s.encender();
  const ana = await s.camionero('Ana Camionera');
  const carga = await s.publicar(extra);
  return { s, ana, carga };
}
const acordar = (c: Camionero, carga: string) =>
  c.yo('POST', `/datos/conductor/camiones/cargas/${carga}/acuerdo`, {
    queLleva: CARGA.queLleva,
    recoger: CARGA.recoger,
    entregar: CARGA.entregar,
    dia: MANANA,
    precio: 4_000,
  });
const loQueVe = async (s: Escena, c: Camionero, carga: string) =>
  JSON.stringify([
    (await c.yo('GET', '/datos/conductor/camiones/cargas')).datos,
    (await c.yo('GET', `/datos/conductor/camiones/cargas/${carga}/chat`)).datos,
    (await c.yo('GET', '/datos/conductor/camiones/contratos')).datos,
    (await s.m.DB.prepare('SELECT * FROM avisos_enviados WHERE usuario_id = ?').bind(c.id).all())
      .results,
    sonaron,
    correos,
  ]);
const sinSecretos = (texto: string) => {
  for (const x of SECRETOS) expect(texto, `salió «${x}»`).not.toContain(x);
};
const precio = (c: Camionero, carga: string) =>
  c.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, { precio: 4_000 });

describe('C-CAMIONES-HORA', () => {
  it('el camionero la ve en el aviso, la lista, el chat, el acuerdo y su flete', async () => {
    const { s, ana, carga } = await preparar();
    const lista = await ana.yo('GET', '/datos/conductor/camiones/cargas');
    expect(lista.datos.cargas[0].hora).toBe('08:00');
    const avisos = JSON.stringify(
      (
        await s.m.DB.prepare('SELECT * FROM avisos_enviados WHERE usuario_id = ?')
          .bind(ana.id)
          .all()
      ).results,
    );
    expect(avisos).toContain('8:00 a. m.');
    await precio(ana, carga);
    const chat = await ana.yo('GET', `/datos/conductor/camiones/cargas/${carga}/chat`);
    expect(chat.datos.carga.hora).toBe('08:00');
    const p = await acordar(ana, carga);
    expect(p.datos.acuerdo.hora).toBe('08:00');
    const mia = await s.yo('GET', `/datos/camiones/cargas/${carga}`);
    expect(mia.datos.carga.hora).toBe('08:00');
    expect(mia.datos.acuerdo.hora).toBe('08:00');
  });

  it('es opcional, y una hora que no existe no entra', async () => {
    const { s, ana } = await preparar({});
    expect((await ana.yo('GET', '/datos/conductor/camiones/cargas')).datos.cargas[0].hora).toBe(
      null,
    );
    for (const hora of ['25:00', '8', '8:00 am'])
      expect((await s.yo('POST', '/datos/camiones/cargas', { ...CARGA, hora })).estado).toBe(400);
  });

  it('cambiar solo la hora retira el acuerdo y se entera también quien no había puesto precio', async () => {
    const { s, ana, carga } = await preparar({ camionId: undefined });
    await precio(ana, carga);
    expect((await acordar(ana, carga)).estado).toBe(201);
    await s.m.DB.prepare('DELETE FROM camiones_respuestas').run();
    sonaron = [];
    const r = await s.yo('PUT', `/datos/camiones/cargas/${carga}/dia`, {
      dia: MANANA,
      hora: '09:30',
    });
    expect(r.estado).toBe(200);
    const g = (await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos;
    expect(g.carga.hora).toBe('09:30');
    expect(g.acuerdo).toBe(null);
    const avisos = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'camiones_cambio'",
    )
      .bind(ana.id)
      .first();
    expect(avisos).toEqual({ n: 1 });
  });

  it('una app de antes, que no manda la hora ni quién recibe, no los borra', async () => {
    const { s, carga } = await preparar();
    const r = await s.yo('PUT', `/datos/camiones/cargas/${carga}`, {
      ...CARGA,
      dia: MANANA,
      queLleva: 'Una nevera y dos camas',
    });
    expect(r.estado).toBe(200);
    const g = (await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos;
    expect(g.carga.hora).toBe('08:00');
    expect(g.encargados.recoger.nombre).toBe('Marta Lobo');
  });

  it('se lee como habla la gente', () => {
    expect(horaLegible('08:00', 'es')).toBe('8:00 a. m.');
    expect(horaLegible('00:15', 'en')).toBe('12:15 AM');
    expect(horaLegible('12:00', 'es')).toBe('12:00 p. m.');
    expect(horaLegible('', 'es')).toBe('');
  });
});

describe('C-CAMIONES-ENCARGADO', () => {
  it('el camionero lo ve solo con el acuerdo aceptado, y deja de verlo cuando cobra', async () => {
    const { s, ana, carga } = await preparar();
    await precio(ana, carga);
    sinSecretos(await loQueVe(s, ana, carga));
    const p = await acordar(ana, carga);
    sinSecretos(JSON.stringify(p.datos));
    sinSecretos(await loQueVe(s, ana, carga));
    const id = p.datos.acuerdo.id;
    expect((await s.yo('POST', `/datos/camiones/acuerdos/${id}/aceptar`)).estado).toBe(200);
    const flete = async () =>
      (await ana.yo('GET', '/datos/conductor/camiones/contratos')).datos.contratos[0];
    expect((await flete()).encargados).toEqual({
      recoger: { nombre: 'Marta Lobo', telefono: '+584125550177' },
      entregar: { nombre: 'Tío Beto', telefono: '' },
    });
    for (const x of ['recogida', 'en-viaje', 'entregado', 'pago-recibido']) await paso(ana, id, x);
    const f = await flete();
    expect(f.paso).toBe('pagado');
    expect(f.encargados).toBe(null);
  });

  it('si no se contrata a él, nunca lo ve', async () => {
    const { s, ana, carga } = await preparar();
    const beto = await s.camionero('Luis Camionero');
    for (const c of [ana, beto]) await precio(c, carga);
    await acordar(beto, carga);
    const p = await acordar(ana, carga);
    await s.yo('POST', `/datos/camiones/acuerdos/${p.datos.acuerdo.id}/aceptar`);
    sinSecretos(
      JSON.stringify([
        (await beto.yo('GET', '/datos/conductor/camiones/cargas')).datos,
        (await beto.yo('GET', `/datos/conductor/camiones/cargas/${carga}/chat`)).datos,
        (await beto.yo('GET', '/datos/conductor/camiones/contratos')).datos,
      ]),
    );
  });

  it('un teléfono que no se puede marcar no entra, ni uno metido en el nombre', async () => {
    const { s } = await preparar({});
    for (const recibeRecoger of [
      { nombre: 'Marta', telefono: '123' },
      { nombre: 'Marta 0412 555 0177', telefono: '' },
    ])
      expect(
        (await s.yo('POST', '/datos/camiones/cargas', { ...CARGA, recibeRecoger })).estado,
      ).toBe(422);
  });

  it('cambiar quién recibe no retira el acuerdo ni molesta a nadie', async () => {
    const { s, ana, carga } = await preparar();
    await precio(ana, carga);
    await acordar(ana, carga);
    const g = (await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos.carga;
    const r = await s.yo('PUT', `/datos/camiones/cargas/${carga}`, {
      ...CARGA,
      dia: g.dia,
      recibeRecoger: { nombre: 'Rosa', telefono: '' },
      recibeEntregar: null,
    });
    expect(r.estado).toBe(200);
    const d = (await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos;
    expect(d.acuerdo.estado).toBe('propuesto');
    expect(d.encargados).toEqual({ recoger: { nombre: 'Rosa', telefono: '' }, entregar: null });
  });
});
