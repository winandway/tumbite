import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CIUDAD_PRUEBAS_VENEZUELA as CCS,
  CONFIG_CAMIONES_FABRICA,
  diaLegible,
} from '@tumbite/compartido';
import { avisarSiAbreLaCiudad } from '../ciudadSinAbrir';
import { usarTransporteCorreo } from '../correo';
import type { Env } from '../env';
import {
  CARACAS,
  AYER,
  CARGA,
  CELULAR_CAMION,
  CELULAR_CLIENTE,
  type Camionero,
  type Escena,
  MANANA,
  contratar,
  escena,
  paso,
} from '../pruebas/camiones';
import { cargarPagoMovilVe, conductorListoVe } from '../pruebas/motoVe';
import { olvidarCatalogos } from '../rutas/servicios';
import { olvidarQuienLoTome } from '../servicioSinOferta';
import { cancelarAcuerdo } from './cliente';
import { abiertoEn, acuerdoPorId, exigirAbierto } from './comun';
import { pasadaCamiones } from './pasada';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, orden de Richard por Gerencia) — Venezuela, visible desde
 * cualquier país. Camiones como avisos clasificados, tramo por tramo: (a) el directorio de la ciudad,
 * (b) publicar la carga y recibir precios, (c) avisar a un camión desconectado con sus topes, (d) el
 * chat con el aviso amarillo y sin datos de contacto antes del acuerdo, (e) la tarjeta de acuerdo,
 * (f) la franja de cinco pasos, (g) la calificación de los dos y (h) la comisión del saldo prepago.
 */
afterEach(() => {
  vi.unstubAllGlobals();
  usarTransporteCorreo(null);
});

describe('C-CAMIONES-CLASIFICADOS (a): los camiones registrados de la ciudad se ven siempre', () => {
  it('apagado no se ve nada; encendido salen conectados y desconectados, verificados y sin datos de contacto', async () => {
    const s = await escena();
    const ana = await s.camionero('Ana Camionera Rojas');
    const beto = await s.camionero('Beto Fletes Díaz', 0, 'camion_mudanza');
    await s.m.DB.prepare('UPDATE usuarios SET telefono = ? WHERE id = ?')
      .bind(CELULAR_CAMION, ana.id)
      .run();
    // Un conductor de moto de la misma ciudad no es un camión.
    await conductorListoVe(s.e, 0, 'Carlos Moto');
    expect((await beto.yo('POST', '/datos/repartidor/conectar', { conectado: false })).estado).toBe(
      200,
    );

    const apagado = await s.yo('GET', `/datos/camiones?zona=${CCS.id}`);
    expect(apagado.datos).toMatchObject({ abierto: false, camiones: [] });
    expect((await s.yo('GET', '/datos/camiones/ciudades')).datos.ciudades).toEqual([]);

    await s.encender();
    // Desde cualquier país: la lista de ciudades no depende de dónde está el cliente.
    const ciudades = await s.yo('GET', '/datos/camiones/ciudades');
    expect(ciudades.datos.ciudades).toEqual([
      {
        id: CCS.id,
        nombre: CARACAS,
        pais: 'VE',
        lat: CCS.lat,
        lng: CCS.lng,
        zonaHoraria: 'America/Caracas',
        estado: 'Distrito Capital',
        camiones: 2,
      },
    ]);

    const r = await s.yo('GET', `/datos/camiones?zona=${CCS.id}`);
    expect(r.estado).toBe(200);
    const lista = r.datos.camiones as Array<Record<string, unknown>>;
    expect(lista.map((c) => [c.id, c.conectado])).toEqual([
      [ana.camion, true],
      [beto.camion, false],
    ]);
    expect(lista[0]).toMatchObject({
      conductor: 'Ana',
      ciudad: CARACAS,
      verificado: true,
      carroceria: 'camion_350',
      foto: '',
      fotos: [],
      estrellas: null,
      viajes: 0,
    });
    expect(String(lista[0]?.capacidad)).not.toBe('');
    expect(String(lista[0]?.nombre)).not.toBe('');
    // Ni el celular, ni el apellido, ni la placa viajan al cliente.
    const crudo = JSON.stringify(r.datos);
    expect(crudo).not.toContain(CELULAR_CAMION);
    expect(crudo).not.toContain('Rojas');
    expect(crudo).not.toMatch(/placa|telefono/i);
    // La ficha de un camión, y un camión que no existe.
    expect((await s.yo('GET', `/datos/camiones/${ana.camion}`)).datos.camion.id).toBe(ana.camion);
    expect((await s.yo('GET', '/datos/camiones/no-existe')).estado).toBe(404);
  });

  it('un camión sin aprobar no sale, el conductor edita su aviso y lo puede esconder', async () => {
    const s = await escena();
    await s.encender();
    // El camión de Nino sigue en revisión: todavía no sale.
    await s.camionero('Nino Nuevo', 0, 'camion_cerrado', false);
    expect((await s.yo('GET', `/datos/camiones?zona=${CCS.id}`)).datos.camiones).toEqual([]);
    const ana = await s.camionero('Ana Camionera');
    const ficha = await ana.yo('PUT', '/datos/conductor/camiones/ficha', {
      vehiculoId: ana.camion,
      capacidadKg: 3500,
      nota: 'Con lona y ayudante',
      visible: true,
    });
    expect(ficha.estado, JSON.stringify(ficha.datos)).toBe(200);
    const visto = (await s.yo('GET', `/datos/camiones?zona=${CCS.id}`)).datos.camiones[0];
    expect(visto).toMatchObject({ capacidad: 'Up to 7,716 lb', nota: 'Con lona y ayudante' });
    // En español, en kilos: cada idioma con sus unidades.
    const es = await s.m.crudo(`/datos/camiones?zona=${CCS.id}`, {
      headers: { authorization: `Bearer ${s.cliente.token}`, 'x-idioma': 'es' },
    });
    const enEspanol = (await es.json()) as {
      camiones: Array<{ capacidad: string; nombre: string }>;
    };
    expect(enEspanol.camiones[0]?.capacidad).toBe('Hasta 3.500 kg');
    // Con la identidad del conductor sin aprobar, su camión no sale: «verificado» es de verdad.
    await s.m.DB.prepare("UPDATE kyc SET estado = 'pendiente' WHERE usuario_id = ?")
      .bind(ana.id)
      .run();
    expect((await s.yo('GET', `/datos/camiones?zona=${CCS.id}`)).datos.camiones).toEqual([]);
    await s.m.DB.prepare("UPDATE kyc SET estado = 'aprobado' WHERE usuario_id = ?")
      .bind(ana.id)
      .run();
    const mia = await ana.yo('GET', '/datos/conductor/camiones/ficha');
    expect(mia.datos).toMatchObject({ abierto: true });
    expect(mia.datos.camiones[0]).toMatchObject({ vehiculoId: ana.camion, capacidadKg: 3500 });
    await ana.yo('PUT', '/datos/conductor/camiones/ficha', {
      vehiculoId: ana.camion,
      visible: false,
    });
    expect((await s.yo('GET', `/datos/camiones?zona=${CCS.id}`)).datos.camiones).toEqual([]);
  });

  it('encender Camiones no les anuncia «ya abrimos tu ciudad» a los conductores en espera', async () => {
    const s = await escena();
    await s.camionero('Ana Camionera');
    const r = await avisarSiAbreLaCiudad({} as Env, s.m.DB, {
      zonaId: CCS.id,
      servicioId: 'camiones',
      antes: null,
      despues: 'disponible',
      otrosAbiertos: false,
    });
    expect(r).toEqual({ avisados: 0 });
    // Con un servicio de conductores (Moto) sí avisaría: la regla sigue viva.
    const moto = await avisarSiAbreLaCiudad({} as Env, s.m.DB, {
      zonaId: CCS.id,
      servicioId: 'moto',
      antes: null,
      despues: 'disponible',
      otrosAbiertos: false,
    });
    expect(moto.avisados).toBeGreaterThan(0);
  });

  it('el inicio de cualquier persona, en cualquier país, abre Camiones solo cuando está encendido en alguna ciudad', async () => {
    const s = await escena();
    const deLejos = await s.m.cuenta('cliente', 'Nora Lejos');
    // Sin ubicación y también desde Novi, Michigan: no importa dónde esté la persona.
    const catalogo = async (q = '') => {
      const r = await s.m.llamar('GET', `/datos/servicios${q}`, undefined, deLejos.token);
      expect(r.estado).toBe(200);
      const camion = (r.datos.servicios as Array<{ id: string; accion: string }>).find(
        (x) => x.id === 'camiones',
      );
      return { accion: camion?.accion, camiones: r.datos.camiones };
    };
    // Apagado en todas las ciudades: el inicio queda como siempre.
    for (const q of ['', '?lat=42.4806&lng=-83.4755']) {
      const antes = await catalogo(q);
      expect(antes.accion).not.toBe('abrir');
      expect(antes.camiones).toBeUndefined();
    }
    await s.encender();
    for (const q of ['', '?lat=42.4806&lng=-83.4755'])
      expect(await catalogo(q)).toMatchObject({
        accion: 'abrir',
        camiones: { desdeFuera: false },
      });
    // El equipo apaga el banner del carrusel sin compilar; el cuadro sigue.
    expect(
      (await s.equipo('PUT', '/datos/admin/camiones/config', { bannerInicio: false })).estado,
    ).toBe(200);
    expect(await catalogo(`?lat=${CCS.lat}&lng=${CCS.lng}`)).toEqual({
      accion: 'abrir',
      camiones: { banner: false, desdeFuera: false },
    });
    // Y al apagar el servicio en la ciudad, se va del inicio de todos.
    expect(
      (await s.equipo('PUT', `/datos/admin/camiones/zonas/${CCS.id}`, { activo: false })).estado,
    ).toBe(200);
    expect((await catalogo()).camiones).toBeUndefined();
  });

  it('si falla la lectura de Camiones, el inicio sale igual, sin Camiones', async () => {
    const s = await escena();
    await s.encender();
    const real = s.m.DB.prepare.bind(s.m.DB);
    const roto = vi.spyOn(s.m.DB, 'prepare').mockImplementation((sql: string) => {
      if (sql.includes("WHERE clave = 'camiones') AS ajustes"))
        return real('SELECT ?1, ?2, ?3 FROM no_existe');
      return real(sql);
    });
    const aviso = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const r = await s.m.llamar('GET', '/datos/servicios');
    roto.mockRestore();
    expect(r.estado).toBe(200);
    const ids = (r.datos.servicios as Array<{ id: string }>).map((x) => x.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids).not.toContain('camiones');
    expect(aviso).toHaveBeenCalledWith(expect.stringContaining('camiones:'), expect.any(String));
    aviso.mockRestore();
  });

  it('C-CAMIONES-BANNER-EN-SU-PAIS: el banner sale solo en una zona de Venezuela; el cuadro, a todos', async () => {
    const s = await escena();
    await s.encender();
    const VALENCIA = { lat: 10.162, lng: -68.0077 };
    await s.m.DB.prepare(
      `INSERT OR REPLACE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES ('ve-valencia-prueba', 'Valencia', 'VE', 'USD', 'America/Caracas', ?, ?, 30, 1),
              ('pe-ica-prueba', 'Ica', 'PE', 'PEN', 'America/Lima', -14.0678, -75.7286, 30, 1),
              ('us-novi-prueba', 'Novi', 'US', 'USD', 'America/Detroit', 42.4806, -83.4755, 30, 1)`,
    )
      .bind(VALENCIA.lat, VALENCIA.lng)
      .run();
    const inicio = async (q: string) => {
      const r = await s.m.llamar('GET', `/datos/servicios${q}`);
      const camion = (r.datos.servicios as Array<{ id: string; accion: string }>).find(
        (x) => x.id === 'camiones',
      );
      return {
        zona: r.datos.zona?.nombre ?? null,
        cuadro: camion?.accion,
        banner: r.datos.camiones?.banner,
        cache: r.res.headers.get('cache-control'),
      };
    };
    const en = (lat: number, lng: number) => `?lat=${lat}&lng=${lng}`;
    const casos = [
      [en(VALENCIA.lat, VALENCIA.lng), 'Valencia', true],
      [en(42.4806, -83.4755), 'Novi', false],
      [en(-14.0678, -75.7286), 'Ica', false],
      [en(0, 0), null, false],
    ] as const;
    // Dos vueltas: lo guardado un minuto de una ciudad no se le cuela a otra.
    for (let vuelta = 0; vuelta < 2; vuelta++)
      for (const [q, zona, banner] of casos)
        expect(await inicio(q)).toEqual({
          zona,
          cuadro: 'abrir',
          banner,
          // La guarda solo ese teléfono, por dirección con su punto: nunca una caché de todos.
          cache: 'private, max-age=60',
        });
    expect(await inicio('')).toMatchObject({ cuadro: 'abrir', banner: false });
    await s.equipo('PUT', '/datos/admin/camiones/config', { bannerInicio: false });
    for (const [q] of casos) expect((await inicio(q)).banner).toBe(false);
  });

  it('el panel dice cuántos camiones aprobados no ve el cliente y por qué; los demás cuadran con su lista', async () => {
    const s = await escena();
    await s.encender();
    await s.camionero('Ana Camionera');
    const [beto, caro, dani] = [
      await s.camionero('Beto Fletes'),
      await s.camionero('Caro Carga'),
      await s.camionero('Dani Rutas'),
    ];
    const poner = (sql: string, id: string) => s.m.DB.prepare(sql).bind(id).run();
    await poner("UPDATE kyc SET estado = 'pendiente' WHERE usuario_id = ?", beto.id);
    await poner('UPDATE usuarios SET activo = 0 WHERE id = ?', caro.id);
    await poner(
      `INSERT INTO camiones_fichas (vehiculo_id, conductor_id, visible)
       SELECT id, conductor_id, 0 FROM vehiculos WHERE conductor_id = ?
       ON CONFLICT DO UPDATE SET visible = 0`,
      dani.id,
    );
    const { zonas } = (await s.equipo('GET', '/datos/admin/camiones')).datos;
    const suya = zonas.find((z: { id: string }) => z.id === CCS.id);
    expect(suya).toMatchObject({
      camiones: 4,
      noSeVen: { cuenta: 1, identidad: 1, escondido: 1 },
    });
    const lista = await s.yo('GET', `/datos/camiones?zona=${CCS.id}`);
    expect(lista.datos.camiones).toHaveLength(1);
  });

  it('la tabla por ciudad lee los camiones una sola vez, no otra vez por cada ciudad', async () => {
    const s = await escena();
    const prepara = vi.spyOn(s.m.DB, 'prepare');
    await s.equipo('GET', '/datos/admin/camiones');
    const consulta = prepara.mock.calls.map(([q]) => q).find((q) => q.includes('noSeVen')) ?? '';
    prepara.mockRestore();
    const { results } = await s.m.DB.prepare(`EXPLAIN QUERY PLAN ${consulta}`)
      .bind('VE')
      .all<{ id: number; parent: number; detail: string }>();
    const camiones = results.filter((r) => /^(SCAN|SEARCH) v\b/.test(r.detail));
    expect(camiones).toHaveLength(1);
    // Ningún paso de arriba depende de la ciudad.
    const arriba = (id: number): string[] => {
      const r = results.find((x) => x.id === id);
      return r ? [r.detail, ...arriba(r.parent)] : [];
    };
    expect(arriba(camiones[0]?.id ?? 0).join(' ')).not.toMatch(/CORRELATED/);
  });

  it('Camiones solo se enciende en Venezuela', async () => {
    const s = await escena();
    const r = await s.equipo('PUT', '/datos/admin/camiones/zonas/US-FL-MIAMI', { activo: true });
    expect(r.estado).toBe(422);
    const panel = await s.equipo('GET', '/datos/admin/camiones');
    expect(panel.estado).toBe(200);
    expect(panel.datos.zonas.map((z: { id: string }) => z.id)).toContain(CCS.id);
    expect(panel.datos.zonas.map((z: { id: string }) => z.id)).not.toContain('US-FL-MIAMI');
    expect(panel.datos.config.smsActivo).toBe(false);
  });
});

describe('C-CAMIONES-CLASIFICADOS (b): el cliente publica su carga una vez y le contestan con precio', () => {
  it('la carga les llega a todos los camiones de la ciudad y cada uno contesta con su precio', async () => {
    const s = await escena();
    await s.encender();
    await s.comision();
    const ana = await s.camionero('Ana Camionera');
    const beto = await s.camionero('Beto Fletes');
    const carga = await s.publicar();
    const avisos = await s.m.DB.prepare(
      "SELECT conductor_id FROM camiones_avisos WHERE carga_id = ? AND canal = 'aviso' ORDER BY conductor_id",
    )
      .bind(carga)
      .all<{ conductor_id: string }>();
    expect(avisos.results.map((a) => a.conductor_id).sort()).toEqual([ana.id, beto.id].sort());

    const lista = await ana.yo('GET', '/datos/conductor/camiones/cargas');
    expect(lista.datos.abierto).toBe(true);
    expect(lista.datos.cargas).toHaveLength(1);
    expect(lista.datos.cargas[0]).toMatchObject({
      id: carga,
      queLleva: CARGA.queLleva,
      cliente: 'Paula',
      miRespuesta: null,
    });
    expect(JSON.stringify(lista.datos)).not.toContain(CELULAR_CLIENTE);

    const cara = await ana.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, {
      precio: 5_000,
    });
    // El conductor ve su ganancia y la comisión de Divoox aparte: 15 % en esta ciudad.
    expect(cara.datos).toMatchObject({ precio: 5_000, comision: 750, ganancia: 4_250 });
    await beto.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, {
      precio: 4_500,
    });
    // Cambiar el precio no crea otra respuesta.
    await ana.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, { precio: 4_800 });

    const detalle = await s.yo('GET', `/datos/camiones/cargas/${carga}`);
    expect(detalle.estado).toBe(200);
    expect(
      detalle.datos.respuestas.map((r: { conductor: string; precio: number }) => [
        r.conductor,
        r.precio,
      ]),
    ).toEqual([
      ['Beto', 4_500],
      ['Ana', 4_800],
    ]);
    // C-CAMIONES-REFERENCIA nace apagado: no se dice nada.
    expect(detalle.datos.referencia).toBeNull();
    const mias = await s.yo('GET', '/datos/camiones/cargas/mias');
    expect(mias.datos.cargas[0]).toMatchObject({ id: carga, respuestas: 2, estado: 'abierta' });

    // Retirar la respuesta la saca de la lista del cliente; «no me interesa» la saca de la del conductor.
    await beto.yo('DELETE', `/datos/conductor/camiones/cargas/${carga}/respuesta`);
    expect((await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos.respuestas).toHaveLength(1);
    await beto.yo('POST', `/datos/conductor/camiones/cargas/${carga}/no-interesa`);
    expect((await beto.yo('GET', '/datos/conductor/camiones/cargas')).datos.cargas).toEqual([]);
    // La carga de otro no se puede leer.
    const otro = await s.m.cuenta('cliente', 'Otro Cliente');
    expect(
      (await s.m.llamar('GET', `/datos/camiones/cargas/${carga}`, undefined, otro.token)).estado,
    ).toBe(404);
  });

  it('no se publica con el día pasado, con el servicio apagado ni más cargas que el tope del día', async () => {
    const s = await escena();
    expect((await s.yo('POST', '/datos/camiones/cargas', CARGA)).estado).toBe(409);
    await s.encender();
    expect((await s.yo('POST', '/datos/camiones/cargas', { ...CARGA, dia: AYER })).estado).toBe(
      422,
    );
    expect((await s.yo('POST', '/datos/camiones/cargas', { ...CARGA, dia: 'mañana' })).estado).toBe(
      422,
    );
    await s.equipo('PUT', '/datos/admin/camiones/config', { cargasPorClienteDia: 2 });
    await s.publicar();
    await s.publicar();
    expect((await s.yo('POST', '/datos/camiones/cargas', CARGA)).estado).toBe(429);
    // Cerrar una carga la saca de la vista de los camiones.
    const ana = await s.camionero('Ana Camionera');
    const mias = (await s.yo('GET', '/datos/camiones/cargas/mias')).datos.cargas as Array<{
      id: string;
    }>;
    expect((await ana.yo('GET', '/datos/conductor/camiones/cargas')).datos.cargas).toHaveLength(2);
    await s.yo('POST', `/datos/camiones/cargas/${mias[0]?.id}/cerrar`);
    expect((await ana.yo('GET', '/datos/conductor/camiones/cargas')).datos.cargas).toHaveLength(1);
  });
});

describe('C-CAMIONES-CLASIFICADOS (c): avisarle a un camión que no está conectado', () => {
  async function conDesconectado() {
    vi.stubGlobal('fetch', async () => Response.json({ sid: 'SM1', data: [] }));
    const s = await escena({ sms: true });
    await s.encender();
    // Sin horas de silencio: la prueba corre a cualquier hora.
    await s.equipo('PUT', '/datos/admin/camiones/config', {
      smsActivo: true,
      silencioDesde: 0,
      silencioHasta: 0,
    });
    const beto = await s.camionero('Beto Fletes');
    await s.m.DB.prepare(
      "UPDATE usuarios SET telefono = ?, sms_consentido_en = datetime('now') WHERE id = ?",
    )
      .bind(CELULAR_CAMION, beto.id)
      .run();
    await beto.yo('POST', '/datos/repartidor/conectar', { conectado: false });
    const sms = async () =>
      Number(
        (
          await s.m.DB.prepare(
            "SELECT COUNT(*) AS n FROM camiones_avisos WHERE canal = 'sms' AND conductor_id = ?",
          )
            .bind(beto.id)
            .first<{ n: number }>()
        )?.n,
      );
    const enviados = async () =>
      (
        await s.m.DB.prepare(
          "SELECT texto FROM sms_enviados WHERE usuario_id = ? AND tipo = 'camiones_carga'",
        )
          .bind(beto.id)
          .all<{ texto: string }>()
      ).results;
    return { s, beto, sms, enviados };
  }

  it('le llega el aviso de Driver y un mensaje de texto sin precio ni datos de la carga', async () => {
    const { s, beto, sms, enviados } = await conDesconectado();
    const ana = await s.camionero('Ana Camionera');
    const carga = await s.publicar({ camionId: beto.camion });
    expect(await sms()).toBe(1);
    const textos = await enviados();
    expect(textos).toHaveLength(1);
    expect(textos[0]?.texto).toContain('Divoox Driver');
    expect(textos[0]?.texto).not.toMatch(/cemento|Ferretería|\$|\d{3,}/);
    // El aviso fue para ese camión: los demás no ven esa carga.
    expect((await ana.yo('GET', '/datos/conductor/camiones/cargas')).datos.cargas).toEqual([]);
    const suya = (await beto.yo('GET', '/datos/conductor/camiones/cargas')).datos.cargas;
    expect(suya[0]).toMatchObject({ id: carga, paraMi: true });
    // El cliente ve a quién le avisó y puede escribirle aunque todavía no conteste.
    const detalle = await s.yo('GET', `/datos/camiones/cargas/${carga}`);
    expect(detalle.datos.avisado).toMatchObject({ conductorId: beto.id });
    expect(
      (
        await s.yo('POST', `/datos/camiones/cargas/${carga}/chat/${beto.id}`, {
          texto: 'Hola, ¿puedes mañana temprano?',
        })
      ).estado,
    ).toBe(201);
  });

  it.each([
    ['0.1.200', 'Entra a divoox.com/cargas y ponle tu precio.', 'Abre la app'],
    ['0.1.201', 'Abre la app y ponle tu precio.', 'divoox.com'],
  ])(
    'C-CAMIONES-AVISO-DICE-DONDE: con la Driver %s el mensaje de texto dice dónde contestar',
    async (version, dice, noDice) => {
      const { s, beto, enviados } = await conDesconectado();
      await s.m.DB.prepare(
        `INSERT INTO dispositivos (token, usuario_id, plataforma, app, version)
         VALUES ('ExponentPushToken[beto]', ?, 'android', 'repartidor', ?)`,
      )
        .bind(beto.id, version)
        .run();
      await s.publicar({ camionId: beto.camion });
      const textos = await enviados();
      expect(textos).toHaveLength(1);
      expect(textos[0]?.texto).toContain(dice);
      expect(textos[0]?.texto).not.toContain(noDice);
    },
  );

  it('tope por camión y día: el segundo aviso del día ya no manda mensaje de texto', async () => {
    const { s, beto, sms } = await conDesconectado();
    await s.equipo('PUT', '/datos/admin/camiones/config', { smsPorCamionDia: 1 });
    await s.publicar({ camionId: beto.camion });
    await s.publicar({ camionId: beto.camion });
    expect(await sms()).toBe(1);
    // El aviso de Driver sí salió las dos veces.
    const avisos = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM camiones_avisos WHERE canal = 'aviso' AND conductor_id = ?",
    )
      .bind(beto.id)
      .first<{ n: number }>();
    expect(Number(avisos?.n)).toBe(2);
  });

  it('tope por cliente y día, interruptor apagado, horas de silencio y camión sin permiso de mensajes', async () => {
    const { s, beto, sms } = await conDesconectado();
    await s.equipo('PUT', '/datos/admin/camiones/config', { smsPorClienteDia: 1 });
    const carlos = await s.camionero('Carlos Mudanzas');
    await s.m.DB.prepare(
      "UPDATE usuarios SET telefono = '+584145550103', sms_consentido_en = datetime('now') WHERE id = ?",
    )
      .bind(carlos.id)
      .run();
    await carlos.yo('POST', '/datos/repartidor/conectar', { conectado: false });
    // Le avisa a dos camiones desconectados, pero el cliente solo dispara un mensaje en el día.
    await s.publicar({ camionId: beto.camion });
    await s.publicar({ camionId: carlos.camion });
    const total = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM camiones_avisos WHERE canal = 'sms'",
    ).first<{ n: number }>();
    expect(Number(total?.n)).toBe(1);

    // Interruptor apagado: no sale ninguno.
    await s.equipo('PUT', '/datos/admin/camiones/config', {
      smsActivo: false,
      smsPorClienteDia: 10,
    });
    const antes = await sms();
    await s.publicar({ camionId: beto.camion });
    expect(await sms()).toBe(antes);
    // Las veinticuatro horas en silencio: tampoco.
    await s.equipo('PUT', '/datos/admin/camiones/config', {
      smsActivo: true,
      silencioDesde: 0,
      silencioHasta: 23,
    });
    const hora = new Date().toLocaleString('en-US', {
      timeZone: 'America/Caracas',
      hour: '2-digit',
      hourCycle: 'h23',
    });
    await s.publicar({ camionId: beto.camion });
    if (Number(hora) < 23) expect(await sms()).toBe(antes);
    // Sin permiso de mensajes de texto no se le manda y no le gasta el tope a nadie.
    await s.equipo('PUT', '/datos/admin/camiones/config', { silencioDesde: 0, silencioHasta: 0 });
    await s.m.DB.prepare('UPDATE usuarios SET sms_consentido_en = NULL WHERE id = ?')
      .bind(beto.id)
      .run();
    const previo = await sms();
    await s.publicar({ camionId: beto.camion });
    expect(await sms()).toBe(previo);
  });
});

describe('C-CAMIONES-CLASIFICADOS (d): el chat, el aviso amarillo y ningún dato de contacto antes del acuerdo', () => {
  it('un conductor no le escribe a un cliente en frío; después de contestar, hablan los dos', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const carga = await s.publicar();
    expect(
      (await ana.yo('POST', `/datos/conductor/camiones/cargas/${carga}/chat`, { texto: 'Hola' }))
        .estado,
    ).toBe(403);
    expect((await s.yo('GET', `/datos/camiones/cargas/${carga}/chat/${ana.id}`)).estado).toBe(404);
    await ana.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, { precio: 4_000 });
    const uno = await ana.yo('POST', `/datos/conductor/camiones/cargas/${carga}/chat`, {
      texto: 'Buenas, tengo lona y un ayudante.',
    });
    expect(uno.estado).toBe(201);
    expect(uno.datos.mensaje).toMatchObject({ de: 'conductor', avisoCelular: false });
    await s.yo('POST', `/datos/camiones/cargas/${carga}/chat/${ana.id}`, {
      texto: 'Perfecto. ¿A qué hora llegas?',
    });
    const hilo = await s.yo('GET', `/datos/camiones/cargas/${carga}/chat/${ana.id}`);
    expect(hilo.datos.mensajes.map((x: { de: string }) => x.de)).toEqual(['conductor', 'cliente']);
    expect(hilo.datos.acuerdo).toBeNull();
    const suyo = await ana.yo('GET', `/datos/conductor/camiones/cargas/${carga}/chat`);
    expect(suyo.datos).toMatchObject({ cliente: 'Paula' });
    expect(suyo.datos.mensajes).toHaveLength(2);
    // Ni el celular ni el apellido de la otra persona viajan por el chat.
    expect(JSON.stringify(suyo.datos)).not.toContain(CELULAR_CLIENTE);
    expect(JSON.stringify(suyo.datos)).not.toContain('Contratante');
    // Otro conductor no entra a ese hilo.
    const beto = await s.camionero('Beto Fletes');
    expect((await beto.yo('GET', `/datos/conductor/camiones/cargas/${carga}/chat`)).estado).toBe(
      403,
    );
  });

  it('si alguien escribe un celular sale el aviso amarillo, sin bloquear ni tapar el mensaje', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const carga = await s.publicar();
    await ana.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, { precio: 4_000 });
    const escribe = (texto: string) =>
      ana.yo('POST', `/datos/conductor/camiones/cargas/${carga}/chat`, { texto });
    const entero = await escribe('Llámame al 0412 555 12 34 y cuadramos');
    expect(entero.estado).toBe(201);
    expect(entero.datos.mensaje).toMatchObject({
      avisoCelular: true,
      texto: 'Llámame al 0412 555 12 34 y cuadramos',
    });
    // En letras, y partido en dos mensajes.
    expect(
      (await escribe('cero cuatro uno dos, cinco cinco cinco, doce treinta y cuatro')).datos.mensaje
        .avisoCelular,
    ).toBe(true);
    expect((await escribe('mi número empieza 0424')).datos.mensaje.avisoCelular).toBe(false);
    expect((await escribe('555 12 34')).datos.mensaje.avisoCelular).toBe(true);
    // Un precio o una dirección con números no son un celular.
    expect(
      (await escribe('Te lo dejo en 400 dólares, calle 12 con 34')).datos.mensaje.avisoCelular,
    ).toBe(false);
    // El cliente lo ve igual, con su marca.
    const hilo = await s.yo('GET', `/datos/camiones/cargas/${carga}/chat/${ana.id}`);
    expect(
      hilo.datos.mensajes.filter((x: { avisoCelular: boolean }) => x.avisoCelular),
    ).toHaveLength(3);
    // Interruptor de Richard: tapar el número antes del acuerdo.
    await s.equipo('PUT', '/datos/admin/camiones/config', { taparCelular: true });
    const tapado = await escribe('Mi celular es 04125551234');
    expect(tapado.datos.mensaje.avisoCelular).toBe(true);
    expect(tapado.datos.mensaje.texto).not.toContain('04125551234');
  });

  it('con el acuerdo aceptado el aviso amarillo ya no sale', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const { carga } = await contratar(s, ana);
    const r = await s.yo('POST', `/datos/camiones/cargas/${carga}/chat/${ana.id}`, {
      texto: 'Te espero en la obra, mi número es 0412 555 12 34',
    });
    expect(r.datos.mensaje.avisoCelular).toBe(false);
  });
});

describe('C-CAMIONES-CLASIFICADOS (e): la tarjeta de acuerdo, aceptar y el precio guardado con su ruta', () => {
  it('el conductor la llena, el cliente pide un cambio, la acepta y queda contratado un solo camión', async () => {
    const s = await escena();
    await s.encender();
    await s.comision();
    const ana = await s.camionero('Ana Camionera');
    const beto = await s.camionero('Beto Fletes');
    const carga = await s.publicar();
    for (const c of [ana, beto])
      await c.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, { precio: 4_200 });
    const tarjeta = {
      queLleva: 'Veinte sacos de cemento',
      recoger: CARGA.recoger,
      entregar: CARGA.entregar,
      dia: MANANA,
      precio: 4_200,
    };
    const primera = await ana.yo(
      'POST',
      `/datos/conductor/camiones/cargas/${carga}/acuerdo`,
      tarjeta,
    );
    expect(primera.estado, JSON.stringify(primera.datos)).toBe(201);
    expect(primera.datos.acuerdo).toMatchObject({
      estado: 'propuesto',
      precio: 4_200,
      comision: 630,
      ganancia: 3_570,
      paso: null,
    });
    // El cliente la ve en el chat y pide un cambio de precio.
    const hilo = await s.yo('GET', `/datos/camiones/cargas/${carga}/chat/${ana.id}`);
    expect(hilo.datos.acuerdo).toMatchObject({ estado: 'propuesto', precio: 4_200 });
    expect(hilo.datos.acuerdo.comision).toBeUndefined();
    const cambio = await s.yo(
      'POST',
      `/datos/camiones/acuerdos/${primera.datos.acuerdo.id}/pedir-cambio`,
      { precio: 4_000, nota: 'Si me lo dejas en 400 cerramos' },
    );
    expect(cambio.estado).toBe(200);
    // Un acuerdo con cambio pedido ya no se puede aceptar: hace falta la tarjeta nueva.
    expect(
      (await s.yo('POST', `/datos/camiones/acuerdos/${primera.datos.acuerdo.id}/aceptar`)).estado,
    ).toBe(409);
    const visto = await ana.yo('GET', `/datos/conductor/camiones/cargas/${carga}/chat`);
    expect(visto.datos.acuerdo.cambio).toEqual({
      precio: 4_000,
      nota: 'Si me lo dejas en 400 cerramos',
    });
    const segunda = await ana.yo('POST', `/datos/conductor/camiones/cargas/${carga}/acuerdo`, {
      ...tarjeta,
      precio: 4_000,
    });
    const deBeto = await beto.yo('POST', `/datos/conductor/camiones/cargas/${carga}/acuerdo`, {
      ...tarjeta,
      precio: 4_100,
    });
    expect(deBeto.estado).toBe(201);
    // Otra persona no puede aceptar la tarjeta.
    const otro = await s.m.cuenta('cliente', 'Otro Cliente');
    expect(
      (
        await s.m.llamar(
          'POST',
          `/datos/camiones/acuerdos/${segunda.datos.acuerdo.id}/aceptar`,
          undefined,
          otro.token,
        )
      ).estado,
    ).toBe(404);

    const ok = await s.yo('POST', `/datos/camiones/acuerdos/${segunda.datos.acuerdo.id}/aceptar`);
    expect(ok.estado).toBe(200);
    expect(ok.datos.acuerdo).toMatchObject({ estado: 'aceptado', paso: 'contratado' });
    expect(ok.datos.acuerdo.pasos.contratado).toBeTruthy();
    // Tocar dos veces no rompe nada, y el otro camión ya no se puede contratar.
    expect(
      (await s.yo('POST', `/datos/camiones/acuerdos/${segunda.datos.acuerdo.id}/aceptar`)).estado,
    ).toBe(200);
    expect(
      (await s.yo('POST', `/datos/camiones/acuerdos/${deBeto.datos.acuerdo.id}/aceptar`)).estado,
    ).toBe(409);
    const filas = await s.m.DB.prepare(
      'SELECT estado, precio, zona_id, que_lleva, recoger, entregar, carroceria FROM camiones_acuerdos WHERE carga_id = ? ORDER BY creado_en, rowid',
    )
      .bind(carga)
      .all<Record<string, unknown>>();
    expect(filas.results.map((f) => f.estado)).toEqual(['retirado', 'aceptado', 'retirado']);
    // El precio aceptado queda guardado con su ruta y su carga: de aquí saldrá la referencia.
    expect(filas.results[1]).toMatchObject({
      precio: 4_000,
      zona_id: CCS.id,
      que_lleva: 'Veinte sacos de cemento',
      recoger: CARGA.recoger,
      entregar: CARGA.entregar,
      carroceria: 'camion_350',
    });
    const mia = (await s.yo('GET', '/datos/camiones/cargas/mias')).datos.cargas[0];
    expect(mia.estado).toBe('contratada');
    // La carga contratada ya no les sale a los camiones.
    expect((await beto.yo('GET', '/datos/conductor/camiones/cargas')).datos.cargas).toEqual([]);
  });

  it('cancelar antes de recoger deja la carga abierta con las demás respuestas; después lo ve soporte', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const beto = await s.camionero('Beto Fletes');
    const { carga, acuerdo } = await contratar(s, ana);
    // (Beto había contestado antes de que se contratara a Ana.)
    await s.m.DB.prepare(
      "INSERT INTO camiones_respuestas (carga_id, conductor_id, vehiculo_id, precio, moneda) VALUES (?, ?, ?, 4500, 'USD')",
    )
      .bind(carga, beto.id, beto.camion)
      .run();
    expect((await paso(ana, acuerdo, 'cancelar')).estado).toBe(200);
    const detalle = await s.yo('GET', `/datos/camiones/cargas/${carga}`);
    expect(detalle.datos.carga.estado).toBe('abierta');
    expect(detalle.datos.respuestas).toHaveLength(2);
    expect(detalle.datos.acuerdo).toBeNull();
    // Contrata al otro y, con la carga recogida, ya no se cancela desde la app.
    const p = await beto.yo('POST', `/datos/conductor/camiones/cargas/${carga}/acuerdo`, {
      queLleva: CARGA.queLleva,
      recoger: CARGA.recoger,
      entregar: CARGA.entregar,
      dia: MANANA,
      precio: 4_500,
    });
    await s.yo('POST', `/datos/camiones/acuerdos/${p.datos.acuerdo.id}/aceptar`);
    await paso(beto, p.datos.acuerdo.id, 'recogida');
    expect(
      (await s.yo('POST', `/datos/camiones/acuerdos/${p.datos.acuerdo.id}/cancelar`, {})).estado,
    ).toBe(409);
    const equipo = await s.equipo(
      'POST',
      `/datos/admin/camiones/acuerdos/${p.datos.acuerdo.id}/cancelar`,
      { motivo: 'El cliente y el conductor lo pidieron por soporte' },
    );
    expect(equipo.estado).toBe(200);
  });
});

describe('C-CAMIONES-CLASIFICADOS (f): la franja de cinco pasos', () => {
  it('contratado, carga recogida, en viaje, entregado y pagado, en orden y vista por los dos', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    await cargarPagoMovilVe(ana);
    const { acuerdo } = await contratar(s, ana);
    const vivo = async () =>
      (await s.yo('GET', '/datos/camiones/contratos/vivo')).datos.contratos[0] as Record<
        string,
        unknown
      >;
    expect(await vivo()).toMatchObject({ id: acuerdo, paso: 'contratado', pagoMovil: null });
    // Saltarse un paso no se puede.
    expect((await paso(ana, acuerdo, 'en-viaje')).estado).toBe(409);
    expect((await paso(ana, acuerdo, 'entregado')).estado).toBe(409);
    expect((await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/pague`, {})).estado).toBe(409);

    expect((await paso(ana, acuerdo, 'recogida')).datos.acuerdo.paso).toBe('recogida');
    // Tocar dos veces el mismo botón deja todo igual.
    expect((await paso(ana, acuerdo, 'recogida')).estado).toBe(200);
    expect((await paso(ana, acuerdo, 'en-viaje')).datos.acuerdo.paso).toBe('en_viaje');
    expect((await vivo()).paso).toBe('en_viaje');
    expect((await paso(ana, acuerdo, 'entregado')).datos.acuerdo.paso).toBe('entregado');

    // Al entregar aparecen los datos de pago móvil del conductor: el pago es entre ellos.
    const entregado = await vivo();
    expect(entregado).toMatchObject({ paso: 'entregado', pagoAvisado: false });
    expect(entregado.pagoMovil).toMatchObject({
      tipo: 'pago_movil',
      banco: 'Banco de pruebas',
      identificador: '0412-0000000 · V-00000000',
    });
    expect((await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/pague`, {})).estado).toBe(200);
    expect((await vivo()).pagoAvisado).toBe(true);
    const fin = await paso(ana, acuerdo, 'pago-recibido');
    expect(fin.datos.acuerdo).toMatchObject({ paso: 'pagado', pagoAvisado: false });
    expect(Object.keys(fin.datos.acuerdo.pasos)).toEqual([
      'contratado',
      'recogida',
      'en_viaje',
      'entregado',
      'pagado',
    ]);
    // El conductor lo ve en sus fletes, con su ganancia.
    const suyos = await ana.yo('GET', '/datos/conductor/camiones/contratos');
    expect(suyos.datos.contratos[0]).toMatchObject({
      id: acuerdo,
      paso: 'pagado',
      cliente: 'Paula',
    });
    // Nadie movió dinero del flete: Divoox no cobró al cliente.
    const cobros = await s.m.DB.prepare('SELECT COUNT(*) AS n FROM libro WHERE cuenta_id = ?')
      .bind(s.cliente.id)
      .first<{ n: number }>();
    expect(Number(cobros?.n)).toBe(0);
  });
});

describe('C-CAMIONES-CLASIFICADOS (g): se califican los dos, a ciegas', () => {
  it('solo con la carga entregada, una vez cada uno, y la nota sale cuando calificaron los dos', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const { acuerdo } = await contratar(s, ana);
    const califica = (estrellas: number) =>
      s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/calificar`, {
        estrellas,
        comentario: 'Llegó puntual y cuidó la carga',
      });
    expect((await califica(5)).estado).toBe(409);
    for (const p of ['recogida', 'en-viaje', 'entregado']) await paso(ana, acuerdo, p);
    expect((await califica(6)).estado).toBe(400);
    expect((await califica(4)).estado).toBe(201);
    expect((await califica(1)).estado).toBe(409);
    // A ciegas: mientras el conductor no califique, la nota del cliente no se ve.
    const antes = (await s.yo('GET', `/datos/camiones?zona=${CCS.id}`)).datos.camiones[0];
    expect(antes).toMatchObject({ estrellas: null, viajes: 1 });
    const suya = await ana.yo('POST', `/datos/conductor/camiones/acuerdos/${acuerdo}/calificar`, {
      estrellas: 5,
    });
    expect(suya.estado).toBe(201);
    const despues = (await s.yo('GET', `/datos/camiones?zona=${CCS.id}`)).datos.camiones[0];
    expect(despues).toMatchObject({ estrellas: 4, viajes: 1 });
    expect(
      (await ana.yo('GET', '/datos/conductor/camiones/contratos')).datos.contratos[0],
    ).toMatchObject({ calificado: true });
  });
});

describe('C-CAMIONES-CLASIFICADOS (h): la comisión sale del saldo prepago del conductor', () => {
  it('se aparta al aceptar y se cobra una sola vez, al entregar: 15 % en la ciudad', async () => {
    const s = await escena();
    await s.encender();
    await s.comision(1500);
    const ana = await s.camionero('Ana Camionera', 2_000);
    const inicial = await s.saldo(ana.id);
    const { acuerdo } = await contratar(s, ana, 4_000);
    await paso(ana, acuerdo, 'recogida');
    await paso(ana, acuerdo, 'en-viaje');
    // Hasta entregar está apartada, sin cobrar.
    expect(await s.saldo(ana.id)).toBe(inicial - 600);
    expect((await s.equipo('GET', '/datos/admin/camiones')).datos.acuerdos[0]).toMatchObject({
      comisionCobrada: 0,
      comisionEstado: 'apartada',
    });
    const entregado = await paso(ana, acuerdo, 'entregado');
    expect(entregado.datos.acuerdo).toMatchObject({
      precio: 4_000,
      comision: 600,
      ganancia: 3_400,
      comisionEstado: 'cobrada',
    });
    expect(await s.saldo(ana.id)).toBe(inicial - 600);
    // Tocar otra vez «Entregado» o confirmar el pago no cobra de nuevo.
    await paso(ana, acuerdo, 'entregado');
    await paso(ana, acuerdo, 'pago-recibido');
    expect(await s.saldo(ana.id)).toBe(inicial - 600);
    const panel = await s.equipo('GET', '/datos/admin/camiones');
    expect(panel.datos.acuerdos[0]).toMatchObject({
      id: acuerdo,
      comisionCobrada: 600,
      comisionEstado: 'cobrada',
    });
  });

  it('10 % donde la ciudad lo dice (como Ciudad Guayana)', async () => {
    const s = await escena();
    await s.encender();
    await s.comision(1000);
    const ana = await s.camionero('Ana Camionera', 2_000);
    const inicial = await s.saldo(ana.id);
    const { acuerdo } = await contratar(s, ana, 4_000);
    for (const p of ['recogida', 'en-viaje', 'entregado']) await paso(ana, acuerdo, p);
    expect(await s.saldo(ana.id)).toBe(inicial - 400);
  });

  it('sin saldo la tarjeta no sale y el cliente sigue con sus demás respuestas', async () => {
    const s = await escena();
    await s.encender();
    await s.comision(1500);
    const sinSaldo = await s.camionero('Sergio Sinsaldo', 0);
    const ana = await s.camionero('Ana Camionera', 2_000);
    const carga = await s.publicar();
    for (const c of [sinSaldo, ana])
      await c.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, { precio: 4_000 });
    const tarjeta = {
      queLleva: CARGA.queLleva,
      recoger: CARGA.recoger,
      entregar: CARGA.entregar,
      dia: MANANA,
      precio: 4_000,
    };
    const r = await sinSaldo.yo(
      'POST',
      `/datos/conductor/camiones/cargas/${carga}/acuerdo`,
      tarjeta,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(409);
    expect(JSON.stringify(r.datos)).toContain('Your balance doesn’t cover the commission');
    // El cliente no se entera de nada raro: su carga sigue abierta y con sus dos respuestas.
    const detalle = await s.yo('GET', `/datos/camiones/cargas/${carga}`);
    expect(detalle.datos.carga.estado).toBe('abierta');
    expect(detalle.datos.respuestas).toHaveLength(2);
    expect(detalle.datos.acuerdo).toBeNull();
    // Y contrata al que sí puede.
    const p = await ana.yo('POST', `/datos/conductor/camiones/cargas/${carga}/acuerdo`, tarjeta);
    expect(p.estado).toBe(201);
    expect(
      (await s.yo('POST', `/datos/camiones/acuerdos/${p.datos.acuerdo.id}/aceptar`)).estado,
    ).toBe(200);
  });

  it('con saldo para la comisión de un solo flete no se firma el segundo; al recargar, sí', async () => {
    const s = await escena();
    await s.encender();
    await s.comision(1500);
    const ana = await s.camionero('Ana Camionera', 2_000);
    // Sin crédito en su ciudad: su saldo es todo lo que tiene.
    await s.m.DB.prepare('INSERT INTO credito_conductor_ciudad (zona_id, limite) VALUES (?, 0)')
      .bind(CCS.id)
      .run();
    const inicial = await s.saldo(ana.id);
    // Cada uno lleva 1.200 de comisión: el saldo cubre uno solo.
    const uno = await contratar(s, ana, 8_000);
    expect(await s.saldo(ana.id)).toBe(inicial - 1_200);
    const dos = await proponer(s, ana, 8_000);
    expect(dos.estado).toBe(409);
    expect(JSON.stringify(dos.datos)).toContain('Your balance doesn’t cover the commission');
    // El primero termina y cobra lo suyo, sin deudas; con más saldo contrata el otro.
    for (const p of ['recogida', 'en-viaje', 'entregado', 'pago-recibido'])
      expect((await paso(ana, uno.acuerdo, p)).estado).toBe(200);
    expect(await s.saldo(ana.id)).toBe(inicial - 1_200);
    expect((await proponer(s, ana, 1_000)).estado).toBe(201);
  });
});

/** La tarjeta de acuerdo con los datos de la carga de siempre. */
const tarjetaDe = (precio = 4_000, extra: object = {}) => ({
  queLleva: CARGA.queLleva,
  recoger: CARGA.recoger,
  entregar: CARGA.entregar,
  dia: MANANA,
  precio,
  ...extra,
});

/** Publicada, contestada y con la tarjeta enviada, sin aceptar todavía. */
async function proponer(s: Escena, c: Camionero, precio = 4_000) {
  const carga = await s.publicar();
  await c.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, { precio });
  const p = await c.yo(
    'POST',
    `/datos/conductor/camiones/cargas/${carga}/acuerdo`,
    tarjetaDe(precio),
  );
  return { carga, estado: p.estado, datos: p.datos, acuerdo: p.datos.acuerdo?.id as string };
}

async function apagar(s: Escena) {
  const r = await s.equipo('PUT', `/datos/admin/camiones/zonas/${CCS.id}`, { activo: false });
  expect(r.estado).toBe(200);
  olvidarQuienLoTome(s.m.DB);
}

const estadoDeCarga = async (s: Escena, id: string) =>
  (
    await s.m.DB.prepare('SELECT estado FROM camiones_cargas WHERE id = ?')
      .bind(id)
      .first<{ estado: string }>()
  )?.estado;

const filaDe = (s: Escena, acuerdo: string) =>
  s.m.DB.prepare(
    'SELECT estado, paso, comision_estado, comision_prevista, comision_cobrada, vehiculo_id FROM camiones_acuerdos WHERE id = ?',
  )
    .bind(acuerdo)
    .first<Record<string, unknown>>();

describe('C-CAMIONES-CLASIFICADOS (i): ningún celular en los textos que se ven antes del acuerdo', () => {
  const MENSAJE = 'No phone numbers here. Once you agree, you can talk in the Divoox chat.';
  // Direcciones, medidas y pesos con números: nada de esto es un celular.
  const SANOS = [
    'Av. 100, casa 12-34',
    '2 neveras de 300 kg',
    'Calle 4 con av. 12, edificio 3, piso 10, apto 104',
    'Carrera 23, casa 04-12, Barquisimeto 3001',
    '120 sacos de 42 kg y 4 vigas de 6 x 12',
  ];

  it('la nota del aviso no acepta un celular; una dirección con números sí', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const nota = (texto: string) =>
      ana.yo('PUT', '/datos/conductor/camiones/ficha', { vehiculoId: ana.camion, nota: texto });
    for (const malo of ['Llámame al 0414-1234567', 'cero cuatro catorce 123 45 67']) {
      const r = await nota(malo);
      expect(r.estado, malo).toBe(422);
      expect(r.datos).toMatchObject({ error: MENSAJE, campo: 'nota' });
    }
    // No se guardó nada: el directorio no lo muestra.
    const lista = await s.yo('GET', `/datos/camiones?zona=${CCS.id}`);
    expect(lista.datos.camiones[0].nota).toBe('');
    for (const sano of SANOS) expect((await nota(sano)).estado, sano).toBe(200);
  });

  it('la carga publicada no acepta un celular en ninguno de sus tres textos', async () => {
    const s = await escena();
    await s.encender();
    await s.equipo('PUT', '/datos/admin/camiones/config', { cargasPorClienteDia: 50 });
    for (const campo of ['queLleva', 'recoger', 'entregar']) {
      const r = await s.yo('POST', '/datos/camiones/cargas', {
        ...CARGA,
        [campo]: 'Mudanza, escríbeme al 0412 555 01 01',
      });
      expect(r.estado, campo).toBe(422);
      expect(r.datos).toMatchObject({ error: MENSAJE, campo });
    }
    expect((await s.yo('GET', '/datos/camiones/cargas/mias')).datos.cargas).toEqual([]);
    for (const sano of SANOS) await s.publicar({ queLleva: sano, recoger: sano, entregar: sano });
  });

  it('la tarjeta de acuerdo y la nota de «pedir cambio» tampoco', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const carga = await s.publicar();
    await ana.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, { precio: 4_000 });
    const enviar = (extra: object) =>
      ana.yo('POST', `/datos/conductor/camiones/cargas/${carga}/acuerdo`, tarjetaDe(4_000, extra));
    for (const campo of ['queLleva', 'recoger', 'entregar']) {
      const r = await enviar({ [campo]: 'Obra, pregunta por el +58 424 555 01 02' });
      expect(r.estado, campo).toBe(422);
      expect(r.datos).toMatchObject({ error: MENSAJE, campo });
    }
    const p = await enviar({ recoger: SANOS[0], entregar: SANOS[2], queLleva: SANOS[1] });
    expect(p.estado).toBe(201);
    const cambio = (nota: string) =>
      s.yo('POST', `/datos/camiones/acuerdos/${p.datos.acuerdo.id}/pedir-cambio`, { nota });
    const malo = await cambio('Mejor me llamas: 04145550101');
    expect(malo.estado).toBe(422);
    expect(malo.datos).toMatchObject({ error: MENSAJE, campo: 'nota' });
    expect((await filaDe(s, p.datos.acuerdo.id))?.estado).toBe('propuesto');
    expect((await cambio('Que sea en la av. 100, casa 12-34')).estado).toBe(200);
  });
});

describe('C-CAMIONES-CLASIFICADOS (j): con la ciudad apagada o la carga vencida no se contrata', () => {
  it('apagada la ciudad no se acepta ni se propone; al encenderla vuelve a poder', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const { carga, acuerdo } = await proponer(s, ana);
    await apagar(s);
    const r = await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/aceptar`);
    expect(r.estado).toBe(409);
    expect(r.datos.error).toBe('Trucks is not available in that city.');
    expect((await filaDe(s, acuerdo))?.estado).toBe('propuesto');
    expect(
      (await ana.yo('POST', `/datos/conductor/camiones/cargas/${carga}/acuerdo`, tarjetaDe()))
        .estado,
    ).toBe(409);
    await s.encender();
    expect((await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/aceptar`)).estado).toBe(200);
  });

  it('con la carga vencida, o con el día del acuerdo ya pasado, no se acepta ni se propone', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const { carga, acuerdo } = await proponer(s, ana);
    const aceptar = () => s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/aceptar`);
    await s.m.DB.prepare('UPDATE camiones_acuerdos SET dia = ?').bind(AYER).run();
    expect((await aceptar()).estado).toBe(409);
    await s.m.DB.prepare('UPDATE camiones_acuerdos SET dia = ?').bind(MANANA).run();
    // Publicada hace un mes: pasó sus días de vigencia aunque su día no haya llegado.
    await s.m.DB.prepare(
      "UPDATE camiones_cargas SET creado_en = datetime('now', '-30 days')",
    ).run();
    const vencida = await aceptar();
    expect(vencida.estado).toBe(409);
    expect(vencida.datos.error).toBe('That load has expired. Post it again with the new day.');
    await s.m.DB.prepare("UPDATE camiones_cargas SET creado_en = datetime('now'), dia = ?")
      .bind(AYER)
      .run();
    expect((await aceptar()).estado).toBe(409);
    expect(
      (await ana.yo('POST', `/datos/conductor/camiones/cargas/${carga}/acuerdo`, tarjetaDe()))
        .estado,
    ).toBe(409);
    expect((await filaDe(s, acuerdo))?.estado).toBe('propuesto');
  });
});

describe('C-CAMIONES-CLASIFICADOS (k): cancelar solo lo que todavía se puede cancelar', () => {
  const MOTIVO = { motivo: 'El camión se dañó en la vía' };
  const cancelaEquipo = (s: Escena, acuerdo: string) =>
    s.equipo('POST', `/datos/admin/camiones/acuerdos/${acuerdo}/cancelar`, MOTIVO);
  const avisosDe = async (s: Escena, usuario: string) =>
    (
      await s.m.DB.prepare(
        "SELECT cuerpo_es, cuerpo_en FROM avisos_enviados WHERE usuario_id = ? AND cuerpo_es LIKE '%se dañó%'",
      )
        .bind(usuario)
        .all<{ cuerpo_es: string; cuerpo_en: string }>()
    ).results;

  it('un flete entregado o pagado no lo cancela nadie, tampoco el equipo', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const { carga, acuerdo } = await contratar(s, ana);
    for (const p of ['recogida', 'en-viaje', 'entregado']) await paso(ana, acuerdo, p);
    const intentar = async () => {
      for (const r of [
        await cancelaEquipo(s, acuerdo),
        await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/cancelar`, {}),
        await paso(ana, acuerdo, 'cancelar'),
      ]) {
        expect(r.estado).toBe(409);
        expect(r.datos.error).toBe('That haul was already delivered.');
      }
    };
    await intentar();
    await paso(ana, acuerdo, 'pago-recibido');
    await intentar();
    expect(await filaDe(s, acuerdo)).toMatchObject({ estado: 'aceptado', paso: 'pagado' });
    expect(await estadoDeCarga(s, carga)).toBe('contratada');
    expect(await avisosDe(s, ana.id)).toEqual([]);
    const { results } = await s.m.DB.prepare(
      "SELECT 1 FROM auditoria_admin WHERE accion = 'camiones.cancelar'",
    ).all();
    expect(results).toEqual([]);
  });

  it('el equipo cancela con la carga recogida: les avisa a los dos con el motivo y la carga no se reabre', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    for (const pasos of [['recogida'], ['recogida', 'en-viaje']]) {
      const { carga, acuerdo } = await contratar(s, ana);
      for (const p of pasos) await paso(ana, acuerdo, p);
      expect((await cancelaEquipo(s, acuerdo)).estado).toBe(200);
      expect(await estadoDeCarga(s, carga)).toBe('cerrada');
      expect((await ana.yo('GET', '/datos/conductor/camiones/cargas')).datos.cargas).toEqual([]);
      // Tocar otra vez no avisa de nuevo.
      await cancelaEquipo(s, acuerdo);
    }
    for (const quien of [s.cliente.id, ana.id]) {
      const avisos = await avisosDe(s, quien);
      expect(avisos).toHaveLength(2);
      expect(avisos[0]?.cuerpo_es).toContain(`Motivo: ${MOTIVO.motivo}`);
      expect(avisos[0]?.cuerpo_en).toContain(`Reason: ${MOTIVO.motivo}`);
    }
  });

  it('si el equipo cancela antes de recoger, la carga sí vuelve a quedar abierta', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const { carga, acuerdo } = await contratar(s, ana);
    expect((await cancelaEquipo(s, acuerdo)).estado).toBe(200);
    expect(await estadoDeCarga(s, carga)).toBe('abierta');
    expect(await avisosDe(s, s.cliente.id)).toHaveLength(1);
  });

  it('carrera: si el flete avanzó mientras se cancelaba, no se cancela', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const { carga, acuerdo } = await contratar(s, ana);
    // Lo que cada uno leyó ANTES de que el conductor marcara el paso.
    const viejo = (await acuerdoPorId(s.m.DB, acuerdo))!;
    await paso(ana, acuerdo, 'recogida');
    for (const quien of ['cliente', 'conductor'] as const)
      await expect(cancelarAcuerdo(s.m.DB, viejo, quien, '')).rejects.toMatchObject({
        estado: 409,
      });
    for (const p of ['en-viaje', 'entregado']) await paso(ana, acuerdo, p);
    await expect(cancelarAcuerdo(s.m.DB, viejo, 'equipo', 'x')).rejects.toMatchObject({
      estado: 409,
    });
    expect(await filaDe(s, acuerdo)).toMatchObject({ estado: 'aceptado', paso: 'entregado' });
    expect(await estadoDeCarga(s, carga)).toBe('contratada');
  });
});

describe('C-CAMIONES-CLASIFICADOS (l): la comisión prevista es la misma que se cobra', () => {
  it('en sus días sin cobro no se le niega el acuerdo por saldo ni se le muestra comisión', async () => {
    const s = await escena();
    await s.encender();
    await s.comision(1500);
    const ana = await s.camionero('Ana Fundadora', 0);
    await s.m.DB.prepare(
      `INSERT OR REPLACE INTO fundador_conductores (conductor_id, sin_cobro_desde, sin_cobro_hasta)
       VALUES (?, datetime('now', '-1 day'), datetime('now', '+30 days'))`,
    )
      .bind(ana.id)
      .run();
    const antes = await s.saldo(ana.id);
    const r = await proponer(s, ana, 4_000);
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.acuerdo).toMatchObject({ comision: 0, ganancia: 4_000 });
    const reparto = await ana.yo(
      'GET',
      `/datos/conductor/camiones/cargas/${r.carga}/reparto?precio=4000`,
    );
    expect(reparto.datos).toMatchObject({ comision: 0, ganancia: 4_000 });
    const lista = await ana.yo('GET', '/datos/conductor/camiones/cargas');
    expect(lista.datos.cargas[0].miRespuesta).toMatchObject({ comision: 0 });
    await s.yo('POST', `/datos/camiones/acuerdos/${r.acuerdo}/aceptar`);
    for (const p of ['recogida', 'en-viaje', 'entregado']) await paso(ana, r.acuerdo, p);
    expect(await s.saldo(ana.id)).toBe(antes);
    expect(await filaDe(s, r.acuerdo)).toMatchObject({ comision_estado: 'sin_cobro' });
  });

  it('en una flota se muestra el mismo porcentaje que se cobra', async () => {
    const s = await escena();
    await s.encender();
    // La ciudad cobra 10 %; la flota, 15 %.
    await s.comision(1000);
    const ana = await s.camionero('Ana Flotera', 2_000);
    await s.m.DB.batch([
      s.m.DB.prepare(
        "INSERT INTO socios_flota (id, nombre, zona_id, codigo, activo) VALUES ('socio-camiones', 'Flota Caracas', ?, 'FLOTACAMIONES', 1)",
      ).bind(CCS.id),
      s.m.DB.prepare(
        "INSERT INTO flota_socio (usuario_id, socio_id) VALUES (?, 'socio-camiones')",
      ).bind(ana.id),
    ]);
    const inicial = await s.saldo(ana.id);
    const { acuerdo } = await contratar(s, ana, 4_000);
    for (const p of ['recogida', 'en-viaje', 'entregado']) await paso(ana, acuerdo, p);
    const fila = await filaDe(s, acuerdo);
    expect(fila).toMatchObject({ comision_prevista: 600, comision_cobrada: 600 });
    expect(await s.saldo(ana.id)).toBe(inicial - 600);
  });

  it('si el cobro falla al entregar sigue apartada, no frena su próximo acuerdo y la pasada la cobra', async () => {
    const s = await escena();
    await s.encender();
    await s.comision(1500);
    const ana = await s.camionero('Ana Camionera', 2_000);
    const inicial = await s.saldo(ana.id);
    const { acuerdo } = await contratar(s, ana, 4_000);
    for (const p of ['recogida', 'en-viaje']) await paso(ana, acuerdo, p);
    // El libro no contesta justo en ese momento.
    await s.m.DB.prepare(
      `CREATE TRIGGER libro_caido BEFORE INSERT ON libro WHEN NEW.concepto = 'comision_viaje'
         BEGIN SELECT RAISE(ABORT, 'base ocupada'); END`,
    ).run();
    const callado = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const r = await paso(ana, acuerdo, 'entregado');
    expect(callado).toHaveBeenCalled();
    callado.mockRestore();
    // El cliente no se entera: su flete quedó entregado.
    expect(r.estado).toBe(200);
    expect(r.datos.acuerdo).toMatchObject({ paso: 'entregado', comisionEstado: 'apartada' });
    expect(await s.saldo(ana.id)).toBe(inicial - 600);
    await s.m.DB.prepare('DROP TRIGGER libro_caido').run();
    const otro = await proponer(s, ana, 1_000);
    expect(otro.estado).toBe(201);
    await s.m.DB.prepare(
      "UPDATE camiones_acuerdos SET actualizado_en = datetime('now', '-30 minutes')",
    ).run();
    await pasadaCamiones({} as Env, s.m.DB);
    expect(await filaDe(s, acuerdo)).toMatchObject({
      comision_estado: 'cobrada',
      comision_cobrada: 600,
    });
    expect(await s.saldo(ana.id)).toBe(inicial - 600);
  });
});

describe('C-CAMIONES-CLASIFICADOS (m): solo Venezuela, sin interruptores muertos y sin tocar el inicio', () => {
  it('cada tope e interruptor de la configuración se usa de verdad en el servidor', () => {
    const src = join(import.meta.dirname, '..');
    const codigo = [
      ...readdirSync(import.meta.dirname)
        .filter((n) => n.endsWith('.ts') && !n.endsWith('.test.ts') && n !== 'equipo.ts')
        .map((n) => join(import.meta.dirname, n)),
      join(src, 'rutas', 'servicios.ts'),
      join(src, '..', '..', '..', 'packages', 'compartido', 'src', 'camiones.ts'),
    ]
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n');
    const muertos = Object.keys(CONFIG_CAMIONES_FABRICA).filter(
      (clave) =>
        !codigo.includes(`cfg.${clave}`) &&
        !codigo.includes(`).${clave}`) &&
        // Las horas de silencio se leen desarmando la configuración.
        !codigo.includes(`${clave}: d`) &&
        !codigo.includes(`${clave}: h`),
    );
    expect(muertos).toEqual([]);
  });

  it('por la ruta general de servicios tampoco se enciende fuera de Venezuela', async () => {
    const s = await escena();
    await s.equipo('PUT', '/datos/admin/servicios/camiones', { estado: 'disponible' });
    const ruta = '/datos/admin/servicios/camiones/zonas/US-FL-MIAMI';
    const r = await s.equipo('PUT', ruta, { estado: 'disponible', motivo: 'prueba' });
    expect(r.estado).toBe(422);
    expect(r.datos.error).toBe('Trucks isn’t open in that country yet.');
    // Apagarlo ahí sí se puede, y en Venezuela esa ruta sigue encendiendo.
    expect((await s.equipo('PUT', ruta, { estado: 'suspendido' })).estado).toBe(200);
    expect(
      (
        await s.equipo('PUT', `/datos/admin/servicios/camiones/zonas/${CCS.id}`, {
          estado: 'disponible',
        })
      ).estado,
    ).toBe(200);
  });

  it('una fila vieja encendida en otro país no abre nada: ni directorio, ni cargas, ni el inicio', async () => {
    const s = await escena();
    await s.m.DB.batch([
      s.m.DB.prepare("UPDATE servicios SET estado = 'disponible' WHERE id = 'camiones'"),
      s.m.DB.prepare(
        "INSERT INTO servicios_zona (servicio_id, zona_id, estado) VALUES ('camiones', 'US-FL-MIAMI', 'disponible') ON CONFLICT DO UPDATE SET estado = 'disponible'",
      ),
    ]);
    olvidarCatalogos();
    expect(await abiertoEn(s.m.DB, 'US-FL-MIAMI', null)).toBe(false);
    await expect(exigirAbierto(s.m.DB, 'US-FL-MIAMI', null)).rejects.toMatchObject({
      estado: 409,
    });
    expect((await s.yo('GET', '/datos/camiones?zona=US-FL-MIAMI')).datos.abierto).toBe(false);
    expect(
      (await s.yo('POST', '/datos/camiones/cargas', { ...CARGA, zonaId: 'US-FL-MIAMI' })).estado,
    ).toBe(409);
    const inicio = (await s.yo('GET', '/datos/servicios')).datos;
    expect(inicio.camiones).toBeUndefined();
    expect(inicio.servicios.map((x: { id: string }) => x.id)).not.toContain('camiones');
  });
});

describe('C-CAMIONES-CLASIFICADOS (n): un conductor con dos camiones', () => {
  /** Otro camión aprobado del mismo conductor. */
  async function otroCamion(s: Escena, c: Camionero, carroceria: string, estado = 'aprobado') {
    const v = await c.yo('POST', '/datos/conductor/vehiculos', {
      tipo: 'carro',
      marca: 'Iveco',
      modelo: 'Daily',
      anio: 2018,
      color: 'Blanco',
      placa: `B${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}C`,
      plazas: 2,
      carroceria,
    });
    expect(v.estado, JSON.stringify(v.datos)).toBe(201);
    const id = v.datos.id as string;
    await s.m.DB.prepare("UPDATE vehiculos SET estado = 'en_revision' WHERE id = ?").bind(id).run();
    for (const tipo of ['registro', 'seguro'])
      await s.m.DB.prepare(
        "INSERT OR REPLACE INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES (?, ?, ?, 'doc', 'aprobado')",
      )
        .bind(`c-${tipo}-${id}`, id, tipo)
        .run();
    // El segundo siempre es más nuevo que el primero, sin depender del reloj.
    await s.m.DB.prepare(
      "UPDATE vehiculos SET estado = ?, creado_en = datetime('now', '+1 minute') WHERE id = ?",
    )
      .bind(estado, id)
      .run();
    return id;
  }

  it('si le avisaron a su segundo camión, la respuesta y el acuerdo salen con ese', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const mudanza = await otroCamion(s, ana, 'camion_mudanza');
    const carga = await s.publicar({ camionId: mudanza });
    await ana.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, { precio: 4_000 });
    const detalle = await s.yo('GET', `/datos/camiones/cargas/${carga}`);
    expect(detalle.datos.respuestas[0].camion).toMatchObject({
      id: mudanza,
      carroceria: 'camion_mudanza',
    });
    const p = await ana.yo(
      'POST',
      `/datos/conductor/camiones/cargas/${carga}/acuerdo`,
      tarjetaDe(),
    );
    expect(p.estado).toBe(201);
    expect((await filaDe(s, p.datos.acuerdo.id))?.vehiculo_id).toBe(mudanza);
  });

  it('en una carga para todos puede decir con cuál contesta, y el acuerdo sale con ese mismo', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const mudanza = await otroCamion(s, ana, 'camion_mudanza');
    const enRevision = await otroCamion(s, ana, 'camion_cerrado', 'en_revision');
    const beto = await s.camionero('Beto Fletes');
    const carga = await s.publicar();
    const ruta = `/datos/conductor/camiones/cargas/${carga}`;
    // Ni el de otro ni uno sin aprobar.
    for (const vehiculoId of [beto.camion, enRevision, 'no-existe']) {
      const r = await ana.yo('PUT', `${ruta}/respuesta`, { precio: 4_000, vehiculoId });
      expect(r.estado).toBe(404);
    }
    const r = await ana.yo('PUT', `${ruta}/respuesta`, { precio: 4_000, vehiculoId: mudanza });
    expect(r.estado).toBe(200);
    // Cambiar solo el precio no le cambia el camión.
    await ana.yo('PUT', `${ruta}/respuesta`, { precio: 3_900 });
    const p = await ana.yo('POST', `${ruta}/acuerdo`, tarjetaDe());
    expect((await filaDe(s, p.datos.acuerdo.id))?.vehiculo_id).toBe(mudanza);
    // Y en la tarjeta puede escoger otro.
    const q = await ana.yo('POST', `${ruta}/acuerdo`, tarjetaDe(4_000, { vehiculoId: ana.camion }));
    expect((await filaDe(s, q.datos.acuerdo.id))?.vehiculo_id).toBe(ana.camion);
  });
});

describe('C-CAMIONES-CLASIFICADOS (o): apagar la ciudad no deja colgado un flete ya contratado', () => {
  it('los dos siguen: ver, chat, pasos, pago y calificación; Driver sabe que tiene fletes vivos', async () => {
    const s = await escena();
    await s.encender();
    await s.comision(1500);
    const ana = await s.camionero('Ana Camionera');
    const ficha = async () => (await ana.yo('GET', '/datos/conductor/camiones/ficha')).datos;
    expect(await ficha()).toMatchObject({ abierto: true, fletesVivos: false });
    const { carga, acuerdo } = await contratar(s, ana, 4_000);
    await apagar(s);
    expect(await ficha()).toMatchObject({ abierto: false, fletesVivos: true });

    const cliente = `/datos/camiones/cargas/${carga}`;
    const conductor = `/datos/conductor/camiones/cargas/${carga}`;
    expect((await s.yo('GET', '/datos/camiones/contratos/vivo')).datos.contratos).toHaveLength(1);
    expect((await s.yo('GET', '/datos/camiones/cargas/mias')).datos.cargas).toHaveLength(1);
    expect((await s.yo('GET', cliente)).datos.acuerdo.id).toBe(acuerdo);
    expect((await s.yo('POST', `${cliente}/chat/${ana.id}`, { texto: 'Hola' })).estado).toBe(201);
    expect((await s.yo('GET', `${cliente}/chat/${ana.id}`)).estado).toBe(200);
    expect((await ana.yo('POST', `${conductor}/chat`, { texto: 'Voy' })).estado).toBe(201);
    expect((await ana.yo('GET', `${conductor}/chat`)).datos.mensajes).toHaveLength(2);
    expect(
      (await ana.yo('GET', '/datos/conductor/camiones/contratos')).datos.contratos,
    ).toHaveLength(1);
    for (const p of ['recogida', 'en-viaje', 'entregado'])
      expect((await paso(ana, acuerdo, p)).estado, p).toBe(200);
    expect(await filaDe(s, acuerdo)).toMatchObject({ comision_estado: 'cobrada' });
    expect((await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/pague`, {})).estado).toBe(200);
    // Entregado y sin pagar: todavía es un flete vivo.
    expect((await ficha()).fletesVivos).toBe(true);
    expect((await paso(ana, acuerdo, 'pago-recibido')).estado).toBe(200);
    expect((await ficha()).fletesVivos).toBe(false);
    expect(
      (await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/calificar`, { estrellas: 5 }))
        .estado,
    ).toBe(201);
    expect(
      (
        await ana.yo('POST', `/datos/conductor/camiones/acuerdos/${acuerdo}/calificar`, {
          estrellas: 5,
        })
      ).estado,
    ).toBe(201);
    // Lo nuevo sí exige la ciudad abierta.
    expect((await s.yo('POST', '/datos/camiones/cargas', CARGA)).estado).toBe(409);
  });
});

describe('C-CAMIONES-CLASIFICADOS (p): publicar avisa por Driver y por correo, nunca por mensaje de texto', () => {
  /** Los correos que saldrían, con el servicio de correo de mentira. */
  function buzon(
    respuesta: () => Response = () => Response.json({ success: true, message_id: 'm' }),
  ) {
    const enviados: { to: string; subject: string; text: string; html: string }[] = [];
    usarTransporteCorreo(async (_e, init) => {
      const c = JSON.parse(String(init.body));
      enviados.push({ to: c.to[0].address, subject: c.subject, text: c.text, html: c.html });
      return respuesta();
    });
    return enviados;
  }
  async function conDesconectados(cuantos: number) {
    const mensajes = vi.fn(async () => Response.json({ sid: 'SM1', data: [] }));
    vi.stubGlobal('fetch', mensajes);
    const s = await escena({ sms: true });
    await s.encender();
    await s.equipo('PUT', '/datos/admin/camiones/config', {
      smsActivo: true,
      silencioDesde: 0,
      silencioHasta: 0,
    });
    const lista: Camionero[] = [];
    for (let i = 0; i < cuantos; i++) {
      const c = await s.camionero(
        ['Luis Fletes', 'Marta Fletes', 'Pedro Cargas'][i] ?? 'Rosa Cargas',
      );
      await s.m.DB.prepare(
        "UPDATE usuarios SET telefono = ?, sms_consentido_en = datetime('now') WHERE id = ?",
      )
        .bind(`+58414555020${i}`, c.id)
        .run();
      await s.m.confirmarCorreo(c.id);
      await c.yo('POST', '/datos/repartidor/conectar', { conectado: false });
      lista.push(c);
    }
    const canal = async (nombre: string) =>
      (
        await s.m.DB.prepare(
          'SELECT conductor_id FROM camiones_avisos WHERE canal = ? ORDER BY conductor_id',
        )
          .bind(nombre)
          .all<{ conductor_id: string }>()
      ).results.map((f) => f.conductor_id);
    const sms = async () =>
      Number(
        (
          await s.m.DB.prepare(
            "SELECT COUNT(*) AS n FROM sms_enviados WHERE tipo = 'camiones_carga'",
          ).first<{ n: number }>()
        )?.n,
      );
    const correoDe = async (id: string) =>
      (await s.m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
        .bind(id)
        .first<{ correo: string }>())!.correo;
    return { s, lista, canal, sms, correoDe };
  }

  it('con varios camiones desconectados y los mensajes de texto encendidos: cero mensajes y un correo a cada uno', async () => {
    const { s, lista, canal, sms, correoDe } = await conDesconectados(3);
    await s.m.DB.prepare("UPDATE usuarios SET idioma = 'es' WHERE id = ?").bind(lista[0]!.id).run();
    await s.m.DB.prepare("UPDATE usuarios SET idioma = 'en' WHERE id = ?").bind(lista[1]!.id).run();
    const correoEs = await correoDe(lista[0]!.id);
    const correoEn = await correoDe(lista[1]!.id);
    const correos = buzon();
    await s.publicar({
      queLleva: 'Cemento, mira https://otra-pagina.com/x o paula@gmail.com',
    });
    expect(await sms()).toBe(0);
    expect(await canal('sms')).toEqual([]);
    const todos = lista.map((c) => c.id).sort();
    expect(await canal('aviso')).toEqual(todos);
    expect(await canal('correo')).toEqual(todos);
    expect(correos.map((c) => c.to).sort()).toEqual(
      (await Promise.all(todos.map(correoDe))).sort(),
    );
    const es = correos.find((c) => c.to === correoEs)!;
    expect(es.subject).toBe(`Carga nueva en ${CARACAS}`);
    for (const dato of ['Cemento', `Se recoge en: ${CARACAS}`, diaLegible(MANANA, 'es')])
      expect(es.text).toContain(dato);
    // La dirección le llega cuando los dos aceptan (C-CAMIONES-SOLO-SECTOR).
    for (const dato of [CARGA.recoger, CARGA.entregar]) expect(es.text).not.toContain(dato);
    // Con una Driver que no trae Camiones (o no se sabe): dónde se contesta, y el enlace de ESA carga.
    const [{ id: carga }] = (
      await s.m.DB.prepare('SELECT id FROM camiones_cargas').all<{ id: string }>()
    ).results as [{ id: string }];
    expect(es.text).toContain('Entra con tu misma cuenta de Divoox Driver y pon tu precio');
    for (const c of [es, correos.find((x) => x.to === correoEn)!]) {
      expect(c.text).toContain(`https://divoox.com/carga/${carga}`);
      expect(c.html).toContain(`href="https://divoox.com/carga/${carga}"`);
    }
    const en = correos.find((c) => c.to === correoEn)!;
    expect(en.subject).toBe(`New load in ${CARACAS}`);
    expect(en.text).toContain('Sign in with your Divoox Driver account and send your price');
    // Nada del cliente, ni un enlace o un correo que haya escrito él.
    for (const c of correos)
      expect(c.text + c.html).not.toMatch(/Contratante|Pérez|5550101|otra-pagina|paula@/);
  });

  it('si el correo falla o el cupo del día va alto, la carga queda publicada igual', async () => {
    const { s, lista, canal } = await conDesconectados(1);
    const callado = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const caidos = buzon(() => Response.json({ error: 'caído' }, { status: 500 }));
    const una = await s.publicar();
    expect(caidos.length).toBeGreaterThan(0);
    expect(callado.mock.calls.flat().join(' ')).toContain('camiones: correo de carga');
    callado.mockRestore();
    expect((await lista[0]!.yo('GET', '/datos/conductor/camiones/cargas')).datos.cargas[0].id).toBe(
      una,
    );
    // Con el 80 % del cupo gastado manda el freno de la pieza de correo: no sale ni se guarda para mañana.
    const correos = buzon();
    await s.m.DB.prepare(
      "INSERT OR REPLACE INTO correo_cuentas (dia, tipo, enviados, incluidos) VALUES (date('now'), '_proveedor', 90, 100)",
    ).run();
    await s.publicar();
    expect(correos).toEqual([]);
    expect(await canal('aviso')).toHaveLength(2);
  });

  it('con el peso, solo se avisa a los camiones que pueden llevarla y a los demás no les sale', async () => {
    const { s, lista, canal } = await conDesconectados(0);
    expect(lista).toEqual([]);
    const correos = buzon();
    const chica = await s.camionero('Camioneta Chica', 2_000, 'pickup');
    // 350 de 3.000 kg de fábrica, y otro igual que declaró 6.000 en su aviso.
    const mediano = await s.camionero('Camión Mediano');
    const grande = await s.camionero('Camión Grande');
    const mudanza = await s.camionero('Mudanza Siete Mil', 2_000, 'camion_mudanza');
    for (const c of [chica, mediano, grande, mudanza]) await s.m.confirmarCorreo(c.id);
    await chica.yo('PUT', '/datos/conductor/camiones/ficha', {
      vehiculoId: chica.camion,
      capacidadKg: 1_200,
    });
    await grande.yo('PUT', '/datos/conductor/camiones/ficha', {
      vehiculoId: grande.camion,
      capacidadKg: 6_000,
    });
    // Uno lee en español y el otro en inglés: cada uno en su unidad.
    for (const [c, idioma] of [
      [grande, 'es'],
      [mudanza, 'en'],
    ] as const)
      await s.m.DB.prepare('UPDATE usuarios SET idioma = ? WHERE id = ?').bind(idioma, c.id).run();
    const carga = await s.publicar({ pesoKg: 5_000 });
    const pueden = [grande.id, mudanza.id].sort();
    expect(await canal('aviso')).toEqual(pueden);
    expect(await canal('correo')).toEqual(pueden);
    // (Los demás correos del buzón son los de sus registros.)
    const deCarga = correos.filter((c) => /Carga nueva|New load/.test(c.subject));
    expect(deCarga).toHaveLength(2);
    expect(deCarga.find((c) => /Carga nueva/.test(c.subject))?.text).toContain('Peso: 5.000 kg');
    expect(deCarga.find((c) => /New load/.test(c.subject))?.text).toContain('Weight: 11,023 lb');
    const cargasDe = async (c: Camionero) =>
      (await c.yo('GET', '/datos/conductor/camiones/cargas')).datos.cargas;
    expect(await cargasDe(chica)).toEqual([]);
    expect(await cargasDe(mediano)).toEqual([]);
    expect((await cargasDe(grande))[0]).toMatchObject({ id: carga, pesoKg: 5_000 });
    expect(await cargasDe(mudanza)).toHaveLength(1);
    // Tampoco la contesta quien no puede con ella.
    const no = await chica.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, {
      precio: 4_000,
    });
    expect(no.estado).toBe(422);
    expect(no.datos.error).toBe('That truck can’t carry the weight of this load.');
    expect((await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos.carga.pesoKg).toBe(5_000);
    // Sin peso les llega a todos, y la respuesta lo dice con null.
    const libre = await s.publicar();
    expect((await cargasDe(chica)).map((g: { id: string }) => g.id)).toEqual([libre]);
    expect((await s.yo('GET', `/datos/camiones/cargas/${libre}`)).datos.carga.pesoKg).toBeNull();
    // A un camión que no puede no se le avisa: se le dice al cliente en su casilla.
    const directo = await s.yo('POST', '/datos/camiones/cargas', {
      ...CARGA,
      pesoKg: 5_000,
      camionId: chica.camion,
    });
    expect(directo.estado).toBe(422);
    expect(directo.datos).toMatchObject({
      campo: 'pesoKg',
      error:
        'That truck can’t carry that weight. Pick a bigger one or post your load for everyone.',
    });
    for (const pesoKg of [0, -5, 60_001, 1.5])
      expect(
        (await s.yo('POST', '/datos/camiones/cargas', { ...CARGA, pesoKg })).estado,
        String(pesoKg),
      ).toBe(400);
  });

  it('con dos camiones, contesta con el que puede llevar el peso', async () => {
    const { s } = await conDesconectados(0);
    buzon();
    const ana = await s.camionero('Ana Dos Camiones', 2_000, 'pickup');
    const beto = await s.camionero('Beto Mudanzas', 2_000, 'camion_mudanza');
    // El segundo camión de Ana es el grande.
    await s.m.DB.prepare(
      "UPDATE vehiculos SET conductor_id = ?, creado_en = datetime('now', '+1 minute') WHERE id = ?",
    )
      .bind(ana.id, beto.camion)
      .run();
    const carga = await s.publicar({ pesoKg: 5_000 });
    const ruta = `/datos/conductor/camiones/cargas/${carga}/respuesta`;
    expect((await ana.yo('PUT', ruta, { precio: 4_000, vehiculoId: ana.camion })).estado).toBe(422);
    expect((await ana.yo('PUT', ruta, { precio: 4_000 })).estado).toBe(200);
    expect(
      (await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos.respuestas[0].camion.id,
    ).toBe(beto.camion);
  });

  it('«Avisarle que lo necesito» a un camión desconectado manda un solo mensaje de texto y respeta los topes', async () => {
    const { s, lista, canal, sms } = await conDesconectados(2);
    const correos = buzon();
    const [uno, otro] = lista as [Camionero, Camionero];
    await s.publicar({ camionId: uno.camion });
    expect(await sms()).toBe(1);
    expect(await canal('sms')).toEqual([uno.id]);
    expect(await canal('aviso')).toEqual([uno.id]);
    expect(correos).toEqual([]);
    // Conectado no recibe mensaje de texto: ya le sonó Driver.
    const ana = await s.camionero('Ana Conectada');
    await s.m.DB.prepare(
      "UPDATE usuarios SET telefono = '+584145550209', sms_consentido_en = datetime('now') WHERE id = ?",
    )
      .bind(ana.id)
      .run();
    await s.publicar({ camionId: ana.camion });
    expect(await sms()).toBe(1);
    // Con el tope de la ciudad ya gastado, tampoco el otro.
    await s.equipo('PUT', '/datos/admin/camiones/config', { smsPorCiudadDia: 1 });
    await s.publicar({ camionId: otro.camion });
    expect(await sms()).toBe(1);
    expect(await canal('aviso')).toContain(otro.id);
  });
});

/**
 * C-CAMIONES-CLASIFICADOS · Moderación (26 dic 2026, lo devolvió el revisor de calidad; la receta es la
 * de C-FLEX-MODERACION). Google y Apple piden, en todo chat entre dos personas, reportar y bloquear
 * dentro de la app. Reportar un mensaje del otro va a la bandeja «Reportes»; bloquear es el mismo
 * bloqueo de la cuenta y corta Camiones entre los dos.
 */
describe('reportar y bloquear en el chat de Camiones', () => {
  /** Una carga con el precio de Ana y un mensaje de cada lado. */
  async function conversacion() {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const carga = await s.publicar();
    const conductor = `/datos/conductor/camiones/cargas/${carga}`;
    const cliente = `/datos/camiones/cargas/${carga}/chat/${ana.id}`;
    expect((await ana.yo('PUT', `${conductor}/respuesta`, { precio: 4_000 })).estado).toBe(200);
    const suyo = await ana.yo('POST', `${conductor}/chat`, { texto: 'Mensaje feo de prueba' });
    expect(suyo.estado).toBe(201);
    const mio = await s.yo('POST', cliente, { texto: 'Hola Ana' });
    expect(mio.estado).toBe(201);
    const avisos = async (id: string) =>
      Number(
        (
          await s.m.DB.prepare('SELECT COUNT(*) AS n FROM avisos_enviados WHERE usuario_id = ?')
            .bind(id)
            .first<{ n: number }>()
        )?.n,
      );
    const acuerdo = (precio = 4_000) =>
      ana.yo('POST', `${conductor}/acuerdo`, {
        queLleva: CARGA.queLleva,
        recoger: CARGA.recoger,
        entregar: CARGA.entregar,
        dia: MANANA,
        precio,
      });
    const deAna = suyo.datos.mensaje.id as string;
    const deCliente = mio.datos.mensaje.id as string;
    return { s, ana, carga, conductor, cliente, avisos, acuerdo, deAna, deCliente };
  }
  type Bandeja = { id: string; tipo: string; motivo: string; objeto: string; objetoId: string };

  it('reportar un mensaje del otro entra a la bandeja; uno propio o de un hilo ajeno, no', async () => {
    const { s, ana, carga, conductor, cliente, deAna, deCliente } = await conversacion();
    const reportar = (quien: { yo: Escena['yo'] }, id: string, motivo = 'acoso') =>
      quien.yo('POST', '/datos/reportes', { tipo: 'mensaje_camion', id, motivo });
    expect((await reportar(ana, deAna)).estado).toBe(404);
    const beto = await s.camionero('Beto Fletes');
    expect((await reportar(beto, deAna)).estado).toBe(404);
    expect((await reportar(s, 'no-existe')).estado).toBe(404);
    const r = await reportar(s, deAna);
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    // El conductor también reporta lo que le escribió el cliente.
    expect((await reportar(ana, deCliente, 'spam')).estado).toBe(201);

    const bandeja = (await s.equipo('GET', '/datos/admin/reportes')).datos.reportes as Bandeja[];
    const fila = bandeja.find((x) => x.motivo === 'acoso');
    expect(fila).toMatchObject({
      tipo: 'mensaje_camion',
      objeto: 'carga',
      objetoId: carga,
      texto: 'Mensaje feo de prueba',
    });
    // Oculto por el equipo: deja de verse en el hilo y no cuenta como no leído; publicado, vuelve.
    await ana.yo('POST', `${conductor}/chat`, { texto: 'Otro mensaje' });
    const accion = (a: string) =>
      s.equipo('POST', `/datos/admin/reportes/${fila?.id}/accion`, { accion: a });
    expect((await accion('ocultar')).estado).toBe(200);
    const mia = async () =>
      (await s.yo('GET', '/datos/camiones/cargas/mias')).datos.cargas[0].sinLeer;
    expect(await mia()).toBe(1);
    const textos = async () =>
      (await s.yo('GET', cliente)).datos.mensajes.map((x: { texto: string }) => x.texto);
    expect(await textos()).toEqual(['Hola Ana', 'Otro mensaje']);
    expect((await accion('publicar')).estado).toBe(200);
    expect(await textos()).toEqual(['Mensaje feo de prueba', 'Hola Ana', 'Otro mensaje']);
  });

  it('lo que tapa el filtro de palabras queda en la bandeja', async () => {
    const { s, ana, carga, conductor } = await conversacion();
    const m = await ana.yo('POST', `${conductor}/chat`, { texto: 'Vaya mierda de carga' });
    expect(m.datos.mensaje.texto).toBe('Vaya ••• de carga');
    const bandeja = (await s.equipo('GET', '/datos/admin/reportes')).datos.reportes as Bandeja[];
    expect(bandeja).toHaveLength(1);
    expect(bandeja[0]).toMatchObject({
      tipo: 'mensaje_camion',
      motivo: 'filtro',
      objeto: 'carga',
      objetoId: carga,
      texto: 'Vaya mierda de carga',
    });
  });

  it('el cliente bloquea al conductor: ni mensajes, ni avisos, ni precios, ni acuerdos, ni su camión', async () => {
    const { s, ana, carga, conductor, cliente, avisos, acuerdo } = await conversacion();
    const propuesto = await acuerdo();
    expect(propuesto.estado, JSON.stringify(propuesto.datos)).toBe(201);
    const idAcuerdo = propuesto.datos.acuerdo.id as string;
    expect((await s.yo('GET', cliente)).datos.bloqueaste).toBe(false);

    const curioso = await s.m.cuenta('cliente', 'Curioso Bloquea');
    expect((await s.m.llamar('POST', `${cliente}/bloquear`, {}, curioso.token)).estado).toBe(404);
    expect((await s.yo('POST', `${cliente}/bloquear`, {})).estado).toBe(201);
    // Un toque de más no hace nada raro.
    expect((await s.yo('POST', `${cliente}/bloquear`, {})).estado).toBe(201);

    const hilo = (await s.yo('GET', cliente)).datos;
    expect(hilo.bloqueaste).toBe(true);
    expect(hilo.mensajes.map((x: { texto: string }) => x.texto)).toEqual(['Hola Ana']);
    expect(hilo.acuerdo).toBeNull();
    // El conductor no se entera: su chat sigue igual y puede escribir, pero al cliente no le llega.
    const deAna = (await ana.yo('GET', `${conductor}/chat`)).datos;
    expect(deAna.bloqueaste).toBe(false);
    expect(deAna.mensajes).toHaveLength(2);
    const antes = await avisos(s.cliente.id);
    expect((await ana.yo('POST', `${conductor}/chat`, { texto: 'Contéstame' })).estado).toBe(201);
    const precio = await ana.yo('PUT', `${conductor}/respuesta`, { precio: 3_000 });
    expect(precio.estado).toBe(409);
    expect(precio.datos.error).toBe('We couldn’t send your reply to this load.');
    const otro = await acuerdo(3_000);
    expect(otro.estado).toBe(409);
    expect(otro.datos.error).toBe('We couldn’t send your deal for this load.');
    expect(await avisos(s.cliente.id)).toBe(antes);
    // El acuerdo que ya había mandado tampoco se contrata.
    expect((await s.yo('POST', `/datos/camiones/acuerdos/${idAcuerdo}/aceptar`)).estado).toBe(409);
    expect(
      (
        await s.yo('POST', `/datos/camiones/acuerdos/${idAcuerdo}/pedir-cambio`, {
          nota: 'Más barato',
        })
      ).estado,
    ).toBe(409);

    const detalle = (await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos;
    expect(detalle).toMatchObject({ respuestas: [], acuerdo: null });
    expect((await s.yo('GET', '/datos/camiones/cargas/mias')).datos.cargas[0]).toMatchObject({
      respuestas: 0,
      sinLeer: 0,
    });
    // Su camión no le sale al cliente; a los demás, sí.
    const lista = `/datos/camiones?zona=${CCS.id}`;
    expect((await s.yo('GET', lista)).datos.camiones).toEqual([]);
    expect((await s.yo('GET', `/datos/camiones/${ana.camion}`)).estado).toBe(404);
    expect(
      (await s.yo('POST', '/datos/camiones/cargas', { ...CARGA, camionId: ana.camion })).estado,
    ).toBe(404);
    expect((await s.m.llamar('GET', lista, undefined, curioso.token)).datos.camiones).toHaveLength(
      1,
    );
    // Al conductor no le salen las cargas del cliente ni le llegan las nuevas.
    expect((await ana.yo('GET', '/datos/conductor/camiones/cargas')).datos.cargas).toEqual([]);
    const suyos = await avisos(ana.id);
    await s.publicar({ queLleva: 'Una nevera' });
    expect(await avisos(ana.id)).toBe(suyos);

    // Es el bloqueo de la cuenta: se deshace en «Personas bloqueadas» y todo vuelve.
    const bloqueos = (await s.yo('GET', '/datos/bloqueos')).datos.bloqueos;
    expect(bloqueos.map((x: { nombre: string }) => x.nombre)).toEqual(['Ana']);
    expect((await s.yo('DELETE', `/datos/bloqueos/${bloqueos[0].id}`)).estado).toBe(200);
    expect((await s.yo('GET', cliente)).datos.mensajes).toHaveLength(3);
    expect((await s.yo('GET', lista)).datos.camiones).toHaveLength(1);
    expect((await ana.yo('PUT', `${conductor}/respuesta`, { precio: 3_000 })).estado).toBe(200);
  });

  it('el conductor bloquea al cliente: lo mismo en el otro sentido', async () => {
    const { s, ana, carga, conductor, cliente, avisos, acuerdo } = await conversacion();
    const beto = await s.camionero('Beto Fletes');
    // Sin hilo no hay a quién bloquear.
    expect((await beto.yo('POST', `${conductor}/chat/bloquear`, {})).estado).toBe(403);
    expect((await ana.yo('POST', `${conductor}/chat/bloquear`, {})).estado).toBe(201);
    const hilo = (await ana.yo('GET', `${conductor}/chat`)).datos;
    expect(hilo.bloqueaste).toBe(true);
    expect(hilo.mensajes.map((x: { de: string }) => x.de)).toEqual(['conductor']);
    // Ella no se entera de lo nuevo del cliente; él no sabe que lo bloquearon.
    const antes = await avisos(ana.id);
    expect((await s.yo('POST', cliente, { texto: '¿Sigues ahí?' })).estado).toBe(201);
    expect(await avisos(ana.id)).toBe(antes);
    const suyo = (await s.yo('GET', cliente)).datos;
    expect(suyo.bloqueaste).toBe(false);
    expect(suyo.mensajes).toHaveLength(3);
    expect((await ana.yo('PUT', `${conductor}/respuesta`, { precio: 3_000 })).estado).toBe(409);
    expect((await acuerdo()).estado).toBe(409);
    expect((await ana.yo('GET', '/datos/conductor/camiones/cargas')).datos.cargas).toEqual([]);
    expect((await s.yo('GET', `/datos/camiones/cargas/${carga}`)).datos.respuestas).toEqual([]);
    const camiones = (await s.yo('GET', `/datos/camiones?zona=${CCS.id}`)).datos.camiones;
    expect(camiones.map((x: { id: string }) => x.id)).toEqual([beto.camion]);
  });

  it('un flete ya contratado sigue su curso aunque uno bloquee al otro', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const { carga, acuerdo } = await contratar(s, ana);
    const cliente = `/datos/camiones/cargas/${carga}/chat/${ana.id}`;
    expect((await s.yo('POST', `${cliente}/bloquear`, {})).estado).toBe(201);
    for (const p of ['recogida', 'en-viaje', 'entregado'])
      expect((await paso(ana, acuerdo, p)).estado, p).toBe(200);
    expect((await s.yo('GET', cliente)).datos.acuerdo).toMatchObject({ paso: 'entregado' });
    expect((await s.yo('GET', '/datos/camiones/contratos/vivo')).datos.contratos).toHaveLength(1);
  });

  it('la nota y la foto del aviso de un camión se reportan, y ocultas dejan de verse', async () => {
    const s = await escena();
    await s.encender();
    const ana = await s.camionero('Ana Camionera');
    const reportar = (quien: { yo: Escena['yo'] }) =>
      quien.yo('POST', '/datos/reportes', {
        tipo: 'ficha_camion',
        id: ana.camion,
        motivo: 'ofensivo',
      });
    // Sin nota ni foto no hay nada que reportar.
    expect((await reportar(s)).estado).toBe(404);
    await ana.yo('PUT', '/datos/conductor/camiones/ficha', {
      vehiculoId: ana.camion,
      nota: 'Nota fea de prueba',
    });
    await s.m.DB.prepare(
      'UPDATE camiones_fichas SET fotos = \'["camiones/x/aviso-1"]\' WHERE vehiculo_id = ?',
    )
      .bind(ana.camion)
      .run();
    await s.m.DB.prepare(
      `INSERT INTO camiones_permisos (id, vehiculo_id, conductor_id, tipo, archivo, clave, estado)
       VALUES ('aviso-1', ?, ?, 'foto', 'image/jpeg', 'camiones/x/aviso-1', 'aprobado')`,
    )
      .bind(ana.camion, ana.id)
      .run();
    expect((await reportar(ana)).estado).toBe(404);
    expect((await reportar(s)).estado).toBe(201);
    const [fila] = (await s.equipo('GET', '/datos/admin/reportes')).datos.reportes;
    expect(fila).toMatchObject({
      tipo: 'ficha_camion',
      objeto: 'camion',
      objetoId: ana.camion,
      texto: 'Nota fea de prueba [foto]',
    });
    const ficha = async () =>
      (await s.yo('GET', `/datos/camiones/${ana.camion}`)).datos.camion as {
        nota: string;
        foto: string;
      };
    expect((await ficha()).nota).toBe('Nota fea de prueba');
    expect((await ficha()).foto).not.toBe('');
    await s.equipo('POST', `/datos/admin/reportes/${fila.id}/accion`, { accion: 'ocultar' });
    expect(await ficha()).toMatchObject({ nota: '', foto: '' });
    expect((await s.yo('GET', `/datos/camiones/${ana.camion}/fotos/aviso-1`)).estado).toBe(404);
  });
});
