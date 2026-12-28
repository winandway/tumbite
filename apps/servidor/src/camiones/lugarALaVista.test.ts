import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usarTransporteAvisos } from '../notificaciones';
import { usarTransporteCorreo } from '../correo';
import {
  CARACAS,
  CARGA,
  type Camionero,
  type Escena,
  MANANA,
  contratar,
  escena,
} from '../pruebas/camiones';
import { olvidarSectores } from '../sectorPunto';
import { kilometrosDe, lugaresALaVista, nombrado } from './lugarALaVista';
import { pasadaCamiones } from './pasada';

/**
 * C-CAMIONES-SOLO-SECTOR (Richard, 27 dic 2026) — Venezuela: antes del acuerdo el conductor ve el sector y
 * la distancia; la dirección exacta le llega cuando el cliente acepta. El servidor no la manda antes.
 */
const RECOGER = 'Calle 7 casa 14-22, portón azul, El Recreo';
const ENTREGAR = 'Residencias Mar Azul torre B piso 3, La Guaira';
const SECRETOS = ['14-22', 'portón', 'Residencias', 'torre B', '10.4861', '66.8752', '10.6013'];
const PUNTOS = {
  recoger: RECOGER,
  entregar: ENTREGAR,
  recogerLat: 10.4861,
  recogerLng: -66.8752,
  entregarLat: 10.6013,
  entregarLng: -66.9341,
};
const ruta = (id: string) => `/datos/conductor/camiones/cargas/${id}`;

/** Los pueblos y municipios de verdad, los mismos archivos que publica el sitio. */
const ASSETS = {
  fetch: async (u: string) => {
    const f = `apps/panel/public${new URL(u).pathname}`;
    return new Response(readFileSync(f, 'utf8'), { status: 200 });
  },
};

const sinSecretos = (x: unknown, donde: string) => {
  const t = JSON.stringify(x);
  for (const s of SECRETOS) expect(t, `${donde} lleva «${s}»`).not.toContain(s);
};

const guardarBarrio = (s: Escena, celda: string, sector: string, localidad: string) =>
  s.m.DB.prepare(
    'INSERT INTO sectores_google (celda, zona_id, sector, localidad) VALUES (?, ?, ?, ?)',
  )
    .bind(celda, CARGA.zonaId, sector, localidad)
    .run();

/** Lo que tiene guardado en su campana un conductor: es lo mismo que sonó en su teléfono. */
const avisosDe = async (s: Escena, id: string) =>
  (await s.m.DB.prepare('SELECT * FROM avisos_enviados WHERE usuario_id = ?').bind(id).all())
    .results;

const todoLoQueVe = async (s: Escena, c: Camionero, carga: string) => ({
  lista: (await c.yo('GET', '/datos/conductor/camiones/cargas')).datos,
  chat: (await c.yo('GET', `${ruta(carga)}/chat`)).datos,
  fletes: (await c.yo('GET', '/datos/conductor/camiones/contratos')).datos,
  avisos: await avisosDe(s, c.id),
});

let sonaron: unknown[] = [];
let correos: { to: string; text: string; html: string }[] = [];
beforeEach(() => {
  olvidarSectores();
  sonaron = [];
  correos = [];
  usarTransporteAvisos(async (_u, init) => {
    const lote = JSON.parse(String(init?.body)) as unknown[];
    sonaron.push(...[lote].flat());
    return Response.json({ data: [lote].flat().map(() => ({ status: 'ok', id: 'x' })) });
  });
  usarTransporteCorreo(async (_e, init) => {
    const c = JSON.parse(String(init.body));
    correos.push({ to: c.to[0].address, text: c.text, html: c.html });
    return Response.json({ success: true, message_id: 'm' });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  usarTransporteAvisos(null);
  usarTransporteCorreo(null);
});

async function preparar() {
  const s = await escena({ correo: true });
  await s.encender();
  await s.comision();
  await guardarBarrio(s, '10.486,-66.875', 'El Recreo', 'Caracas');
  await guardarBarrio(s, '10.601,-66.934', 'Maiquetía', 'La Guaira');
  const [ana, beto] = [await s.camionero('Ana Camionera'), await s.camionero('Beto Fletes')];
  for (const c of [ana, beto]) {
    await s.m.confirmarCorreo(c.id);
    await s.m.DB.prepare(
      `INSERT INTO dispositivos (token, usuario_id, plataforma, app, version)
       VALUES (?, ?, 'android', 'repartidor', '0.1.201')`,
    )
      .bind(`ExponentPushToken[${c.id}]`, c.id)
      .run();
  }
  return { s, ana, beto };
}

describe('C-CAMIONES-SOLO-SECTOR: la dirección le llega al conductor cuando los dos aceptan', () => {
  it('antes del acuerdo no sale en ningún lado; al aceptar, solo la ve el contratado', async () => {
    const { s, ana, beto } = await preparar();
    const carga = await s.publicar(PUNTOS);
    for (const c of [ana, beto]) {
      const r = await c.yo('PUT', `${ruta(carga)}/respuesta`, { precio: 4_000 });
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      sinSecretos(r.datos, 'la respuesta');
    }
    const antes = await todoLoQueVe(s, ana, carga);
    sinSecretos(antes, 'antes del acuerdo');
    expect(antes.lista.cargas[0]).toMatchObject({
      recoger: `El Recreo, ${CARACAS}`,
      entregar: expect.stringContaining('Maiquetía'),
      km: 14,
    });
    expect(antes.chat.carga).toMatchObject({ recoger: `El Recreo, ${CARACAS}`, km: 14 });

    // Una Driver de hoy devuelve los lugares que recibió: se guarda la dirección del cliente, no el sector.
    const p = await ana.yo('POST', `${ruta(carga)}/acuerdo`, {
      queLleva: CARGA.queLleva,
      recoger: antes.chat.carga.recoger,
      entregar: antes.chat.carga.entregar,
      dia: MANANA,
      precio: 4_000,
    });
    expect(p.estado, JSON.stringify(p.datos)).toBe(201);
    sinSecretos(p.datos, 'el acuerdo propuesto');
    expect(p.datos.acuerdo.recoger).toBe(`El Recreo, ${CARACAS}`);
    sinSecretos(await todoLoQueVe(s, ana, carga), 'con el acuerdo propuesto');
    const id = p.datos.acuerdo.id as string;
    // El cliente firma con SU dirección a la vista.
    const suya = (await s.yo('GET', `/datos/camiones/cargas/${carga}/chat/${ana.id}`)).datos;
    expect(suya.acuerdo).toMatchObject({ recoger: RECOGER, entregar: ENTREGAR });

    // Pide un cambio: sigue sin acuerdo.
    await s.yo('POST', `/datos/camiones/acuerdos/${id}/cambio`, { precio: 3_900, nota: '' });
    sinSecretos(await todoLoQueVe(s, ana, carga), 'con un cambio pedido');
    expect(JSON.stringify(sonaron)).toContain('El Recreo');
    sinSecretos(sonaron, 'lo que sonó antes de aceptar');
    sinSecretos(correos, 'los correos');
    expect(correos.map((c) => c.text).join('')).toMatch(
      /El Recreo[\s\S]*(14 km en línea recta|14 km in a straight line)/,
    );

    const otro = await ana.yo('POST', `${ruta(carga)}/acuerdo`, {
      queLleva: CARGA.queLleva,
      recoger: antes.chat.carga.recoger,
      entregar: antes.chat.carga.entregar,
      dia: MANANA,
      precio: 3_900,
    });
    expect(otro.estado, JSON.stringify(otro.datos)).toBe(201);
    const a = await s.yo('POST', `/datos/camiones/acuerdos/${otro.datos.acuerdo.id}/aceptar`);
    expect(a.estado, JSON.stringify(a.datos)).toBe(200);

    const suyo = await todoLoQueVe(s, ana, carga);
    expect(suyo.fletes.contratos[0]).toMatchObject({ recoger: RECOGER, entregar: ENTREGAR });
    expect(suyo.chat.carga).toMatchObject({ recoger: RECOGER, entregar: ENTREGAR });
    // El que no ganó recibe su «ya escogió otro camión», con el sector.
    const deBeto = await todoLoQueVe(s, beto, carga);
    expect(JSON.stringify(deBeto.avisos)).toContain('escogió otro camión');
    sinSecretos(deBeto, 'lo del que no ganó');
  });

  it('un flete cancelado vuelve a enseñar solo el sector', async () => {
    const { s, ana, beto } = await preparar();
    const carga = await s.publicar(PUNTOS);
    await ana.yo('PUT', `${ruta(carga)}/respuesta`, { precio: 4_000 });
    const p = await ana.yo('POST', `${ruta(carga)}/acuerdo`, {
      queLleva: CARGA.queLleva,
      recoger: `El Recreo, ${CARACAS}`,
      entregar: 'El Recreo, por la casa verde',
      dia: MANANA,
      precio: 4_000,
    });
    const id = p.datos.acuerdo.id as string;
    expect((await s.yo('POST', `/datos/camiones/acuerdos/${id}/aceptar`)).estado).toBe(200);
    // Retocó la casilla en una Driver de hoy: el contratado recibe igual la dirección del cliente.
    expect(
      (await ana.yo('GET', '/datos/conductor/camiones/contratos')).datos.contratos[0],
    ).toMatchObject({ recoger: RECOGER, entregar: ENTREGAR });
    await s.m.DB.prepare('DELETE FROM avisos_enviados').run();
    expect((await s.yo('POST', `/datos/camiones/acuerdos/${id}/cancelar`, {})).estado).toBe(200);
    for (const c of [ana, beto]) sinSecretos(await todoLoQueVe(s, c, carga), 'tras cancelar');
    expect(JSON.stringify(await avisosDe(s, ana.id))).toContain('El Recreo');
  });

  it('si el cliente corrige la dirección justo mientras sale la tarjeta, va la nueva', async () => {
    const { s, ana } = await preparar();
    const carga = await s.publicar(PUNTOS);
    await ana.yo('PUT', `${ruta(carga)}/respuesta`, { precio: 4_000 });
    const db = s.m.DB as unknown as { batch: (x: unknown[]) => Promise<unknown> };
    const batch = db.batch.bind(db);
    let cambiada = 0;
    db.batch = async (x) => {
      if (!cambiada++)
        await s.m.DB.prepare("UPDATE camiones_cargas SET entregar = 'Calle 9, casa nueva'").run();
      return batch(x);
    };
    const p = await ana.yo('POST', `${ruta(carga)}/acuerdo`, {
      queLleva: CARGA.queLleva,
      recoger: `El Recreo, ${CARACAS}`,
      entregar: 'Maiquetía, La Guaira',
      dia: MANANA,
      precio: 4_000,
    });
    db.batch = batch;
    expect(p.estado, JSON.stringify(p.datos)).toBe(201);
    expect(cambiada).toBeGreaterThan(0);
    const f = await s.m.DB.prepare('SELECT entregar FROM camiones_acuerdos').first();
    expect(f).toEqual({ entregar: 'Calle 9, casa nueva' });
  });

  it('si lo cancela el equipo o se cierra solo, el aviso al conductor tampoco la lleva', async () => {
    const { s, ana } = await preparar();
    const firmar = async () => {
      const carga = await s.publicar(PUNTOS);
      await ana.yo('PUT', `${ruta(carga)}/respuesta`, { precio: 4_000 });
      const p = await ana.yo('POST', `${ruta(carga)}/acuerdo`, {
        queLleva: CARGA.queLleva,
        recoger: `El Recreo, ${CARACAS}`,
        entregar: (await ana.yo('GET', `${ruta(carga)}/chat`)).datos.carga.entregar,
        dia: MANANA,
        precio: 4_000,
      });
      const id = p.datos.acuerdo.id as string;
      expect((await s.yo('POST', `/datos/camiones/acuerdos/${id}/aceptar`)).estado).toBe(200);
      await s.m.DB.prepare('DELETE FROM avisos_enviados').run();
      return id;
    };
    const elAviso = async (dice: string) => {
      const suyos = await avisosDe(s, ana.id);
      expect(JSON.stringify(suyos)).toContain(dice);
      expect(JSON.stringify(suyos)).toContain('El Recreo');
      sinSecretos(suyos, dice);
    };
    const motivo = { motivo: 'Lo pidió el cliente' };
    const uno = await firmar();
    const r = await s.equipo('POST', `/datos/admin/camiones/acuerdos/${uno}/cancelar`, motivo);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    await elAviso('El equipo de Divoox canceló el flete');

    const dos = await firmar();
    await s.m.DB.prepare(
      `UPDATE camiones_acuerdos SET dia = date('now', '-9 days'), cierre_avisado_en = datetime('now', '-5 days')
        WHERE id = ?`,
    )
      .bind(dos)
      .run();
    await pasadaCamiones({ DB: s.m.DB } as never, s.m.DB as never);
    await elAviso('nadie marcó la recogida');
  });

  it('cambiar la carga cambia lo que se ve, y una de antes (sin sector guardado) dice la ciudad', async () => {
    const { s, ana } = await preparar();
    const carga = await s.publicar(PUNTOS);
    const cambio = await s.yo('PUT', `/datos/camiones/cargas/${carga}`, {
      ...CARGA,
      ...PUNTOS,
      recogerLat: 10.6013,
      recogerLng: -66.9341,
      entregarLat: 10.4861,
      entregarLng: -66.8752,
    });
    expect(cambio.estado, JSON.stringify(cambio.datos)).toBe(200);
    const vista = async () =>
      (await ana.yo('GET', '/datos/conductor/camiones/cargas')).datos.cargas[0];
    expect((await vista()).recoger).toContain('Maiquetía');
    await s.m.DB.prepare(
      'UPDATE camiones_cargas SET recoger_sector = NULL, entregar_sector = NULL',
    ).run();
    expect((await vista()).recoger).toBe(CARACAS);
    sinSecretos(await vista(), 'una carga de antes');

    // Un borrador guardado con el sector viejo no se queda como dirección.
    await ana.yo('PUT', `${ruta(carga)}/respuesta`, { precio: 4_000 });
    const p = await ana.yo('POST', `${ruta(carga)}/acuerdo`, {
      queLleva: CARGA.queLleva,
      recoger: `El Recreo, ${CARACAS}`,
      entregar: 'Maiquetía, La Guaira',
      dia: MANANA,
      precio: 4_000,
    });
    const id = p.datos.acuerdo.id as string;
    expect((await s.yo('POST', `/datos/camiones/acuerdos/${id}/aceptar`)).estado).toBe(200);
    expect(
      (await ana.yo('GET', '/datos/conductor/camiones/contratos')).datos.contratos[0],
    ).toMatchObject({ recoger: RECOGER, entregar: ENTREGAR });
  });

  it('con el flete de siempre (sin puntos), el contratado ve la dirección entera', async () => {
    const { s, ana } = await preparar();
    await contratar(s, ana);
    expect(
      (await ana.yo('GET', '/datos/conductor/camiones/contratos')).datos.contratos[0],
    ).toMatchObject({ recoger: CARGA.recoger, entregar: CARGA.entregar });
  });
});

describe('C-CAMIONES-SOLO-SECTOR: qué se dice de cada punta', () => {
  const zona = { id: 'VE-MER-ELVIGIA', nombre: 'El Vigía', pais: 'VE', lat: 8.6135, lng: -71.657 };
  const nada = { recogida: null, entrega: null, recoger: RECOGER, entregar: ENTREGAR };

  it('sin sector conocido dice el pueblo y el municipio, y nunca lo que escribió el cliente', async () => {
    const s = await escena();
    const r = await lugaresALaVista({ ASSETS } as never, s.m.DB as never, {
      ...nada,
      zona,
      zonaEntrega: null,
      recogida: { lat: 8.6219, lng: -71.6503 },
      entrega: { lat: 9.3178, lng: -70.6036 },
    });
    expect(r.recoger).toMatch(/^El Vigía, .*Adriani/);
    expect(r.entregar).toMatch(/Valera/);
    sinSecretos(r, 'el respaldo');
  });

  it('sin punto en el mapa: la ciudad que nombró, solo si es un tramo entero', async () => {
    const s = await escena();
    const en = (entregar: string) =>
      lugaresALaVista({ ASSETS } as never, s.m.DB as never, {
        ...nada,
        zona,
        zonaEntrega: null,
        entregar,
      });
    expect((await en('Obra en La Guaira')).entregar).toMatch(/^La Guaira/);
    expect((await en('Calle 3 casa 2, Valera, Venezuela')).entregar).toMatch(/^Valera/);
    expect((await en('Avenida Valera casa 2')).entregar).toBe('');
    const lista = [{ nombre: 'La Blanca' }];
    expect(nombrado(lista, 'Calle 1, sector la blanca')).toBe(lista[0]);
    expect(nombrado(lista, 'Calle La Blanca Nieves 4')).toBeNull();
  });

  it('la distancia es en línea recta entre los puntos reales; sin un punto no se dice', () => {
    const g = { recoger_lat: 8.62, recoger_lng: -71.65, entregar_lat: 8.62, entregar_lng: -71.65 };
    expect(kilometrosDe(g)).toBe(1);
    expect(kilometrosDe({ ...g, entregar_lat: null })).toBeNull();
  });
});
