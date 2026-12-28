import { describe, expect, it } from 'vitest';
import { CELULAR_CAMION, CELULAR_CLIENTE, contratar, escena, paso } from '../pruebas/camiones';

/**
 * C-CAMIONES-LLAMADA (26 dic 2026, aprobado por Gerencia con la demostración) — Venezuela, también con el
 * cliente fuera del país. El cliente y su conductor contratado se llaman por la app, sin números.
 */
async function conFlete(llamadas = true) {
  const s = await escena({ llamadas });
  await s.encender();
  const ana = await s.camionero('Ana Camionera');
  const otro = await s.camionero('Beto Camionero');
  const { acuerdo, carga } = await contratar(s, ana);
  const ruta = `/datos/camiones/acuerdos/${acuerdo}/llamada-app`;
  const mia = async () =>
    (await s.yo('GET', '/datos/camiones/contratos/vivo')).datos.contratos[0]?.llamada;
  const suya = async () =>
    (await ana.yo('GET', '/datos/conductor/camiones/contratos')).datos.contratos[0]?.llamada;
  const envejecer = () =>
    s.m.DB.prepare("UPDATE camiones_llamadas SET creado_en = datetime('now', '-60 seconds')").run();
  return { s, ana, otro, acuerdo, carga, ruta, mia, suya, envejecer };
}
const sala = (token: string) =>
  JSON.parse(atob(token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/')));

describe('C-CAMIONES-LLAMADA', () => {
  it('el cliente llama, al conductor le suena, contesta en la misma sala y cuelgan', async () => {
    const f = await conFlete();
    const l = await f.s.yo('POST', f.ruta, {});
    expect(l.estado, JSON.stringify(l.datos)).toBe(200);
    expect(l.datos.llamada).toMatchObject({ estado: 'llamando', url: expect.any(String) });
    const { id } = l.datos.llamada;
    expect(await f.suya()).toMatchObject({ disponible: true, entrante: { id, de: 'cliente' } });
    // A quien llama no le suena la suya.
    expect((await f.mia()).entrante).toBeNull();
    const r = await f.ana.yo('POST', `${f.ruta}/${id}/contestar`, {});
    expect(r.datos.llamada).toMatchObject({ estado: 'en_curso', sala: l.datos.llamada.sala });
    const permiso = sala(r.datos.llamada.token);
    expect(permiso.video).toMatchObject({
      room: l.datos.llamada.sala,
      canPublishSources: ['microphone'],
    });
    expect((await f.s.yo('GET', `${f.ruta}/${id}`)).datos.estado).toBe('en_curso');
    expect((await f.s.yo('POST', `${f.ruta}/${id}/terminar`, {})).datos.estado).toBe('terminada');
    expect((await f.suya()).entrante).toBeNull();
  });

  it.each([
    ['0.1.200', null, 'Contesta la llamada. Entra a divoox.com/cargas, en «Mis fletes».'],
    [
      '0.1.230',
      'ofertas-bucle',
      'Contesta la llamada. Entra a divoox.com/cargas, en «Mis fletes».',
    ],
    ['0.1.230', 'ofertas-bucle,camiones', 'Toca para contestar en la app.'],
  ])(
    'C-CAMIONES-AVISO-DICE-DONDE: con la Driver %s (%s) el aviso de la llamada dice dónde contestar',
    async (version, capacidades, dice) => {
      const f = await conFlete();
      await f.s.m.DB.prepare(
        `INSERT INTO dispositivos (token, usuario_id, plataforma, app, version, capacidades)
         VALUES ('ExponentPushToken[ana]', ?, 'android', 'repartidor', ?, ?)`,
      )
        .bind(f.ana.id, version, capacidades)
        .run();
      await f.s.yo('POST', f.ruta, {});
      const aviso = await f.s.m.DB.prepare(
        "SELECT cuerpo_es FROM avisos_enviados WHERE usuario_id = ? AND titulo_es LIKE '%te está llamando'",
      )
        .bind(f.ana.id)
        .first<{ cuerpo_es: string }>();
      expect(aviso?.cuerpo_es).toBe(dice);
    },
  );

  it('nunca viaja el número de nadie, y quien no es del flete no puede llamar ni contestar', async () => {
    const f = await conFlete();
    const { datos } = await f.s.yo('POST', f.ruta, {});
    const todo = JSON.stringify([datos, await f.mia(), await f.suya()]);
    for (const n of [CELULAR_CLIENTE, CELULAR_CAMION]) expect(todo).not.toContain(n.slice(-7));
    expect(await f.mia()).toMatchObject({ telefonoOtro: null, numerosVisibles: false });
    expect((await f.otro.yo('POST', f.ruta, {})).estado).toBe(404);
    const contestar = `${f.ruta}/${datos.llamada.id}/contestar`;
    expect((await f.otro.yo('POST', contestar, {})).estado).toBe(404);
    // Quien llama no se contesta a sí mismo.
    expect((await f.s.yo('POST', contestar, {})).estado).toBe(404);
  });

  it('si los dos tocan «Llamar» a la vez, entran a la misma sala', async () => {
    const f = await conFlete();
    const a = await f.s.yo('POST', f.ruta, {});
    const b = await f.ana.yo('POST', f.ruta, {});
    expect(b.datos.llamada).toMatchObject({
      id: a.datos.llamada.id,
      estado: 'en_curso',
      sala: a.datos.llamada.sala,
    });
  });

  it('sin contestar deja de sonar a los 45 segundos, y la siguiente es otra', async () => {
    const f = await conFlete();
    const a = await f.ana.yo('POST', f.ruta, {});
    await f.envejecer();
    expect((await f.mia()).entrante).toBeNull();
    const r = `${f.ruta}/${a.datos.llamada.id}`;
    expect((await f.ana.yo('GET', r)).datos.estado).toBe('sin_respuesta');
    expect((await f.s.yo('POST', `${r}/contestar`, {})).estado).toBe(409);
    const b = await f.ana.yo('POST', f.ruta, {});
    expect(b.datos.llamada.id).not.toBe(a.datos.llamada.id);
  });

  it('una contestada que nadie cerró no traba las siguientes: a la hora se da por terminada', async () => {
    const f = await conFlete();
    const a = await f.s.yo('POST', f.ruta, {});
    await f.ana.yo('POST', `${f.ruta}/${a.datos.llamada.id}/contestar`, {});
    // Dentro de la hora se vuelve a entrar a la misma sala: quien perdió la señal regresa.
    expect((await f.s.yo('POST', f.ruta, {})).datos.llamada.id).toBe(a.datos.llamada.id);
    await f.s.m.DB.prepare(
      "UPDATE camiones_llamadas SET creado_en = datetime('now', '-61 minutes')",
    ).run();
    const b = await f.s.yo('POST', f.ruta, {});
    expect(b.datos.llamada).toMatchObject({ estado: 'llamando' });
    expect(b.datos.llamada.id).not.toBe(a.datos.llamada.id);
    expect((await f.ana.yo('GET', `${f.ruta}/${a.datos.llamada.id}`)).datos.estado).toBe(
      'terminada',
    );
  });

  it('solo desde que se contrata hasta que queda pagado', async () => {
    const f = await conFlete();
    expect((await f.mia()).disponible).toBe(true);
    for (const p of ['recogida', 'en-viaje', 'entregado']) await paso(f.ana, f.acuerdo, p);
    expect((await f.mia()).disponible).toBe(true);
    await paso(f.ana, f.acuerdo, 'pago-recibido');
    expect((await f.s.yo('POST', f.ruta, {})).estado).toBe(409);
  });

  it('con un bloqueo entre los dos no se llaman, y el chat no lo promete', async () => {
    const f = await conFlete();
    const chat = `/datos/camiones/cargas/${f.carga}/chat/${f.ana.rep.id}`;
    expect((await f.s.yo('GET', chat)).datos.puedenLlamarse).toBe(true);
    expect((await f.s.yo('POST', `${chat}/bloquear`, {})).estado).toBe(201);
    expect((await f.s.yo('GET', chat)).datos.puedenLlamarse).toBe(false);
    expect((await f.mia()).disponible).toBe(false);
    expect((await f.ana.yo('POST', f.ruta, {})).estado).toBe(409);
  });

  it('sin la cuenta de llamadas en el servidor no se ofrece nada', async () => {
    const f = await conFlete(false);
    expect((await f.mia()).disponible).toBe(false);
    expect((await f.s.yo('POST', f.ruta, {})).estado).toBe(409);
  });
});
