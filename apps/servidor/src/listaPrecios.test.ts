import { afterEach, describe, expect, it } from 'vitest';
import type { DesgloseViaje } from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import { type LlamadaIa, usarModeloVerificacion } from './verificacionIa';
import {
  deClienteAConductor,
  emparejar,
  esCambioGrande,
  normalizarLugar,
  parecido,
} from './listaPrecios';
import { conPrecioNocheRuta, rutaPrecioPara } from './precioZona';

/**
 * C-LISTA-PRECIOS (14 dic 2026, Richard por Gerencia: «que usted suba un PDF y que se cargue de forma
 * automática por dentro los precios… en tiempo real sin estar esperando que hay que compilar») — todos
 * los países, Moto y Carro.
 *
 * Se sube la hoja, se revisa la tabla y «Aplicar» deja los precios en vivo al instante. Topes en código:
 * nada bajo el mínimo de la ciudad y un cambio de más del 50 % pide una segunda confirmación. Cada carga
 * queda en el historial y se puede volver a la anterior. El Gerente de Zona, solo en su ciudad.
 * Comprobado en ROJO: sin el tope del mínimo se guardaba un precio de 1,00 en una ciudad de 4,00; sin
 * la segunda confirmación un 2,00 → 9,00 entraba de un toque; y sin el precio de noche en la ruta, la
 * noche cobraba el recargo de la ciudad en vez de lo que escribió el conductor.
 */
const ZONA = 'US-FL-MIAMI';
const PUNTO = { lat: 25.79, lng: -80.13 };
const SALIDA = { lat: 25.7617, lng: -80.1918 };
const TARIFA = { base: 150, porKm: 60, porMinuto: 12, minimo: 400 };

function modelo(respuesta: unknown): LlamadaIa {
  return async () => ({ texto: JSON.stringify(respuesta), entrada: 2000, salida: 300 });
}

const HOJA = [{ datos: 'A'.repeat(200), mime: 'image/jpeg' }];

async function escenario(conLlave = true) {
  const m = mundo(conLlave ? { DEEPSEEK_API_KEY: 'llave-de-mentira-para-pruebas-000000' } : {}, {
    host: 'staging.tumbite.com',
  });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const equipo = (metodo: string, ruta: string, cuerpo?: object) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  await equipo('PUT', '/datos/admin/servicios/carro', { estado: 'disponible' });
  await equipo('PUT', `/datos/admin/servicios/carro/zonas/${ZONA}`, { estado: 'disponible' });
  const r = await equipo('POST', '/datos/admin/viajes/tarifas', {
    servicio: 'carro',
    zona: ZONA,
    tarifa: TARIFA,
    motivo: 'Tarifa de prueba',
  });
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  await m.DB.prepare(
    `INSERT INTO rutas_precio_zona (id, zona_id, servicio_id, moneda, desde_lat, desde_lng, desde_radio_km,
       desde_nombre, hasta_lat, hasta_lng, hasta_radio_km, hasta_nombre, precio)
     VALUES ('ruta-uno', ?, 'carro', 'USD', ?, ?, 3, 'Centro', ?, ?, 0.8, 'Sector Uno', 500),
            ('ruta-dos', ?, 'carro', 'USD', ?, ?, 3, 'Centro', 25.70, -80.30, 0.8, 'C.C. Plaza Ejemplo', 600)`,
  )
    .bind(ZONA, SALIDA.lat, SALIDA.lng, PUNTO.lat, PUNTO.lng, ZONA, SALIDA.lat, SALIDA.lng)
    .run();
  const gerente = await m.cuenta('repartidor', 'Gerente Ejemplo');
  const g = await equipo('POST', '/datos/admin/gerentes-zona', {
    usuarioId: gerente.id,
    zonaId: ZONA,
  });
  expect(g.estado, JSON.stringify(g.datos)).toBe(201);
  const precio = async (id: string) =>
    m.DB.prepare(
      'SELECT r.precio, r.activa, n.precio AS noche FROM rutas_precio_zona r LEFT JOIN rutas_precio_noche n ON n.ruta_id = r.id WHERE r.id = ?',
    )
      .bind(id)
      .first<{ precio: number; activa: number; noche: number | null }>();
  return { m, admin, equipo, gerente, precio };
}

afterEach(() => usarModeloVerificacion(null));

describe('C-LISTA-PRECIOS: piezas', () => {
  it('empareja los nombres de la hoja con los lugares de la ciudad', () => {
    expect(normalizarLugar('  C.C. Júnior   Mall ')).toBe('c c junior mall');
    expect(parecido('Junior Mall', 'C.C. Junior Mall')).toBeGreaterThan(0.72);
    const rutas = [
      { id: 'a', lugar: 'C.C. Plaza Ejemplo', dia: 600, noche: null },
      { id: 'b', lugar: 'Sector Uno', dia: 500, noche: null },
    ];
    expect(emparejar('cc plaza ejemplo', rutas)?.ruta.id).toBe('a');
    expect(emparejar('Sector uno', rutas)?.parecido).toBe(1);
    expect(emparejar('Aeropuerto', rutas)).toBeNull();
  });

  it('un cambio de más del 50 % es grande; sin precio de hoy no hay con qué comparar', () => {
    expect(esCambioGrande(200, 300)).toBe(false);
    expect(esCambioGrande(200, 301)).toBe(true);
    expect(esCambioGrande(200, 99)).toBe(true);
    expect(esCambioGrande(null, 900)).toBe(false);
  });

  it('la hoja del cliente se convierte a lo que recibe el conductor', () => {
    // 15 % de tarifa de servicio redondeada: 217 → 250 al cliente.
    const aCliente = (p: number) => p + Math.floor(p * 0.15 + 0.5);
    expect(deClienteAConductor(250, aCliente)).toBe(217);
    expect(aCliente(deClienteAConductor(999, aCliente))).toBeLessThanOrEqual(999);
  });

  it('de noche la ruta con precio de noche cobra ese precio (y no el recargo de la ciudad)', () => {
    const deDia = { total: 500, precioZona: 500, precioZonaId: 'r1' } as DesgloseViaje;
    const conRecargo = { ...deDia, total: 650, recargoNoche: 150 } as DesgloseViaje;
    const ruta = { id: 'r1', precio_noche: 700 };
    expect(conPrecioNocheRuta(deDia, conRecargo, ruta, true).total).toBe(700);
    expect(conPrecioNocheRuta(deDia, conRecargo, ruta, true).recargoNoche).toBe(200);
    // De día, sin precio de noche, de ida y vuelta o si la ruta no ganó: lo de siempre.
    expect(conPrecioNocheRuta(deDia, deDia, ruta, false).total).toBe(500);
    expect(conPrecioNocheRuta(deDia, conRecargo, { id: 'r1' }, true).total).toBe(650);
    expect(conPrecioNocheRuta(deDia, conRecargo, ruta, true, true).total).toBe(650);
    const calculado = { total: 480 } as DesgloseViaje;
    expect(conPrecioNocheRuta(calculado, calculado, ruta, true).total).toBe(480);
  });
});

describe('C-LISTA-PRECIOS: leer, aplicar, historial y volver', () => {
  it('lee la hoja y arma la tabla de revisión sin escribir nada', async () => {
    const s = await escenario();
    usarModeloVerificacion(
      modelo({
        lugares: [
          { lugar: 'Sector Uno', dia: 5.5, noche: 7, dudoso: false },
          { lugar: 'Plaza Ejemplo', dia: 6.5, noche: null, dudoso: false },
          { lugar: 'Lugar Nuevo', dia: 9, noche: null, dudoso: false },
        ],
        tarifa: { base: 1.6, porKm: 0.6, porMinuto: 0.12, minimo: 4, nochePct: 30 },
      }),
    );
    const r = await s.equipo('POST', '/datos/admin/tabulador/lista/leer', {
      zona: ZONA,
      servicio: 'carro',
      paginas: HOJA,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const [uno, plaza, nuevo] = r.datos.filas;
    expect(uno).toMatchObject({
      dia: 550,
      noche: 700,
      dudoso: false,
      ruta: { id: 'ruta-uno', dia: 500 },
    });
    // Un nombre parecido pero no igual queda en amarillo.
    expect(plaza).toMatchObject({ dia: 650, dudoso: true, ruta: { id: 'ruta-dos' } });
    expect(nuevo).toMatchObject({ dia: 900, ruta: null });
    expect(r.datos.tarifa.leida).toMatchObject({ base: 160, porKm: 60, minimo: 400, nochePct: 30 });
    expect(r.datos.tarifa.hoy).toMatchObject({ base: 150, minimo: 400 });
    expect((await s.precio('ruta-uno'))?.precio).toBe(500);
    const gasto = await s.m.DB.prepare(
      "SELECT llamadas FROM catalogo_ia_gasto WHERE comercio_id = 'lista:US-FL-MIAMI'",
    ).first<{ llamadas: number }>();
    expect(gasto?.llamadas).toBe(1);
  });

  it('sin la llave del modelo, 503 y se escribe a mano', async () => {
    const s = await escenario(false);
    const r = await s.equipo('POST', '/datos/admin/tabulador/lista/leer', {
      zona: ZONA,
      servicio: 'carro',
      paginas: HOJA,
    });
    expect(r.estado).toBe(503);
  });

  it('el Gerente de Zona solo en su ciudad', async () => {
    const s = await escenario();
    const otra = await s.m.llamar(
      'POST',
      '/datos/gerente-zona/tabulador/lista/aplicar',
      { zona: 'VE-MER-ELVIGIA', servicio: 'carro', filas: [{ lugar: 'X Lugar', dia: 500 }] },
      s.gerente.token,
    );
    expect(otra.estado).toBe(403);
    const suya = await s.m.llamar(
      'POST',
      '/datos/gerente-zona/tabulador/lista/aplicar',
      {
        zona: ZONA,
        servicio: 'carro',
        filas: [{ lugar: 'Sector Uno', rutaId: 'ruta-uno', dia: 550 }],
      },
      s.gerente.token,
    );
    expect(suya.estado, JSON.stringify(suya.datos)).toBe(201);
    expect((await s.precio('ruta-uno'))?.precio).toBe(550);
    expect(suya.datos.carga.quien).toBe('Gerente Ejemplo');
  });

  it('nada bajo el mínimo de la ciudad y lo nuevo necesita su punto', async () => {
    const s = await escenario();
    const bajo = await s.equipo('POST', '/datos/admin/tabulador/lista/aplicar', {
      zona: ZONA,
      servicio: 'carro',
      filas: [{ lugar: 'Sector Uno', rutaId: 'ruta-uno', dia: 450, noche: 100 }],
    });
    expect(bajo.estado).toBe(422);
    expect(String(bajo.datos.error)).toContain('mínimo');
    const sinPunto = await s.equipo('POST', '/datos/admin/tabulador/lista/aplicar', {
      zona: ZONA,
      servicio: 'carro',
      filas: [{ lugar: 'Lugar Nuevo', dia: 900 }],
    });
    expect(sinPunto.estado).toBe(422);
    expect((await s.precio('ruta-uno'))?.precio).toBe(500);
  });

  it('un cambio de más del 50 % pide la segunda confirmación', async () => {
    const s = await escenario();
    const cuerpo = {
      zona: ZONA,
      servicio: 'carro',
      filas: [{ lugar: 'Sector Uno', rutaId: 'ruta-uno', dia: 900 }],
    };
    const primero = await s.equipo('POST', '/datos/admin/tabulador/lista/aplicar', cuerpo);
    expect(primero.estado).toBe(409);
    expect(primero.datos).toMatchObject({
      confirmar: true,
      grandes: [{ lugar: 'Sector Uno', hoy: 500, nuevo: 900 }],
    });
    expect((await s.precio('ruta-uno'))?.precio).toBe(500);
    const segundo = await s.equipo('POST', '/datos/admin/tabulador/lista/aplicar', {
      ...cuerpo,
      confirmarGrandes: true,
    });
    expect(segundo.estado, JSON.stringify(segundo.datos)).toBe(201);
    expect((await s.precio('ruta-uno'))?.precio).toBe(900);
  });

  it('aplica al instante (día, noche, lugar nuevo y tarifa) y vuelve a la anterior', async () => {
    const s = await escenario();
    const r = await s.equipo('POST', '/datos/admin/tabulador/lista/aplicar', {
      zona: ZONA,
      servicio: 'carro',
      archivo: 'lista-diciembre.pdf',
      filas: [
        { lugar: 'Sector Uno', rutaId: 'ruta-uno', dia: 550, noche: 700 },
        { lugar: 'Lugar Nuevo', dia: 900, lat: 25.8, lng: -80.2 },
      ],
      tarifa: { base: 160, porKm: 60, porMinuto: 12, minimo: 400, nochePct: 30 },
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos).toMatchObject({ cambiados: 1, nuevos: 1, tarifa: true });
    expect(await s.precio('ruta-uno')).toMatchObject({ precio: 550, noche: 700 });
    // La cotización lee la ruta con su precio de noche al instante (sin compilar ni publicar).
    const ruta = await rutaPrecioPara(s.m.DB, 'carro', { id: ZONA }, 'USD', SALIDA, PUNTO);
    expect(ruta).toMatchObject({ id: 'ruta-uno', precio: 550, precio_noche: 700 });
    const tarifa = await s.m.DB.prepare(
      "SELECT base, recargo_noche_pb FROM tarifas_viaje WHERE zona_id = ? AND servicio_id = 'carro' AND activa = 1",
    )
      .bind(ZONA)
      .first<{ base: number; recargo_noche_pb: number }>();
    expect(tarifa).toEqual({ base: 160, recargo_noche_pb: 3000 });

    const h = await s.equipo('GET', `/datos/admin/tabulador/lista/historial?zona=${ZONA}`);
    expect(h.datos.cargas[0]).toMatchObject({
      archivo: 'lista-diciembre.pdf',
      quien: 'Soporte Divoox',
      estado: 'aplicada',
      tarifa: true,
    });
    const nuevaId = h.datos.cargas[0].cambios.find((x: { nueva: boolean }) => x.nueva).rutaId;

    const v = await s.equipo('POST', `/datos/admin/tabulador/lista/${r.datos.carga.id}/volver`);
    expect(v.estado, JSON.stringify(v.datos)).toBe(200);
    expect(v.datos.carga.estado).toBe('revertida');
    expect(await s.precio('ruta-uno')).toMatchObject({ precio: 500, noche: null });
    expect((await s.precio(nuevaId))?.activa).toBe(0);
    const vieja = await s.m.DB.prepare(
      "SELECT base FROM tarifas_viaje WHERE zona_id = ? AND servicio_id = 'carro' AND activa = 1",
    )
      .bind(ZONA)
      .first<{ base: number }>();
    expect(vieja?.base).toBe(150);
    const otraVez = await s.equipo(
      'POST',
      `/datos/admin/tabulador/lista/${r.datos.carga.id}/volver`,
    );
    expect(otraVez.estado).toBe(409);
  });

  it('no deshace una lista si después alguien cambió el precio', async () => {
    const s = await escenario();
    const r = await s.equipo('POST', '/datos/admin/tabulador/lista/aplicar', {
      zona: ZONA,
      servicio: 'carro',
      filas: [{ lugar: 'Sector Uno', rutaId: 'ruta-uno', dia: 550 }],
    });
    await s.m.DB.prepare("UPDATE rutas_precio_zona SET precio = 520 WHERE id = 'ruta-uno'").run();
    const v = await s.equipo('POST', `/datos/admin/tabulador/lista/${r.datos.carga.id}/volver`);
    expect(v.estado).toBe(409);
    expect((await s.precio('ruta-uno'))?.precio).toBe(520);
  });
});

it('Fleet Partner con permiso de precios solo en su ciudad, sin nombramiento ni acceso al equipo', async () => {
  const { m, precio } = await escenario();
  const socio = await m.cuenta('repartidor', 'Socio Autorizado');
  const otro = await m.cuenta('repartidor', 'Otro Socio');
  await m.DB.prepare(
    "INSERT INTO socios_flota (id,nombre,zona_id,codigo,usuario_id) VALUES ('flota','Flota',?,'FLOTA1',?)",
  )
    .bind(ZONA, socio.id)
    .run();
  const ruta = '/datos/gerente-zona/tabulador';
  const ver = async (token = socio.token) =>
    (await m.llamar('GET', ruta, undefined, token)).datos.zonas;
  const aplicar = (zona: string) =>
    m.llamar(
      'POST',
      ruta + '/lista/aplicar',
      { zona, servicio: 'carro', filas: [{ lugar: 'Sector Uno', rutaId: 'ruta-uno', dia: 550 }] },
      socio.token,
    );
  expect(await ver()).toEqual([]);
  expect((await aplicar(ZONA)).estado).toBe(403);
  await m.DB.prepare("INSERT INTO config (clave,valor) VALUES ('tabulador_flota:flota',?)")
    .bind(socio.id + ':' + ZONA)
    .run();
  expect(await ver()).toMatchObject([{ fleetPartner: true, zona: { id: ZONA } }]);
  expect(
    (
      await m.llamar(
        'POST',
        ruta + '/lista/aplicar',
        { zona: ZONA, servicio: 'carro', filas: [], tarifa: { ...TARIFA, nochePct: 50 } },
        socio.token,
      )
    ).estado,
  ).toBe(403);
  expect((await aplicar(ZONA)).estado).toBe(201);
  expect((await precio('ruta-uno'))?.precio).toBe(550);
  expect((await aplicar('VE-MER-ELVIGIA')).estado).toBe(403);
  expect(await ver(otro.token)).toEqual([]);
  expect(
    await m.DB.prepare('SELECT id FROM gerentes_zona WHERE usuario_id=?').bind(socio.id).first(),
  ).toBeNull();
  await m.DB.prepare("UPDATE socios_flota SET activo=0 WHERE id='flota'").run();
  expect(await ver()).toEqual([]);
  await m.DB.prepare("UPDATE socios_flota SET activo=1,usuario_id=? WHERE id='flota'")
    .bind(otro.id)
    .run();
  expect(await ver(otro.token)).toEqual([]);
  expect(await ver()).toEqual([]);
});
