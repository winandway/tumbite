import { describe, expect, it } from 'vitest';
import { cotizarViaje, estimarRuta } from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import { RANGO_TABULADOR, dentroDeRango } from './tabuladorZona';
import { filaATarifa, tarifaActiva } from './rutas/viajesPasajero';

/**
 * C-TABULADOR-SERVIDOR (2 dic 2026, Richard: «el deber de ustedes es tomar esos precios y agregárselos
 * al sistema») — todos los países. El Gerente de Zona propone el precio de un sector de SU zona: entre la
 * mitad y el doble de la tarifa de la ciudad se aplica solo (con «Deshacer»); fuera de rango espera un
 * toque; sin punto seguro queda en «revisar» y no se cobra fijo.
 */
const ZONA = 'US-FL-MIAMI';
const OTRA = 'US-FL-ORLANDO';
const TARIFA = { base: 150, porKm: 60, porMinuto: 12, minimo: 400 };
const PUNTO = { lat: 25.79, lng: -80.13 };
const LEJOS = { lat: 40.71, lng: -74.0 };

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const equipo = (metodo: string, ruta: string, cuerpo?: object) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  for (const servicio of ['moto', 'carro']) {
    await equipo('PUT', `/datos/admin/servicios/${servicio}`, { estado: 'disponible' });
    await equipo('PUT', `/datos/admin/servicios/${servicio}/zonas/${ZONA}`, {
      estado: 'disponible',
    });
    const r = await equipo('POST', '/datos/admin/viajes/tarifas', {
      servicio,
      zona: ZONA,
      tarifa: TARIFA,
      motivo: 'Tarifa de prueba',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  }
  const gerente = await m.cuenta('repartidor', 'Gerente Ejemplo');
  const g = await equipo('POST', '/datos/admin/gerentes-zona', {
    usuarioId: gerente.id,
    zonaId: ZONA,
  });
  expect(g.estado, JSON.stringify(g.datos)).toBe(201);
  const zona = await m.DB.prepare('SELECT lat, lng FROM zonas WHERE id = ?')
    .bind(ZONA)
    .first<{ lat: number; lng: number }>();
  const fila = await tarifaActiva(m.DB, 'moto', ZONA);
  const t = filaATarifa(fila!);
  const calculado = cotizarViaje(t, estimarRuta(t, zona!, PUNTO)).total;
  const proponer = (cuerpo: object, token = gerente.token) =>
    m.llamar(
      'POST',
      '/datos/gerente-zona/tabulador/propuestas',
      { zona: ZONA, servicio: 'moto', lugar: 'Sector Ejemplo', ...cuerpo },
      token,
    );
  const rutas = () =>
    m.DB.prepare(
      "SELECT id, precio, activa FROM rutas_precio_zona WHERE zona_id = ? AND hasta_nombre = 'Sector Ejemplo'",
    )
      .bind(ZONA)
      .all<{ id: string; precio: number; activa: number }>()
      .then((r) => r.results);
  return { m, admin, equipo, gerente, calculado, proponer, rutas };
}

describe('C-TABULADOR-SERVIDOR', () => {
  it('el rango es de la mitad al doble, con los dos bordes adentro', () => {
    expect(RANGO_TABULADOR).toEqual({ minimo: 0.5, maximo: 2 });
    expect(dentroDeRango(500, 1000)).toBe(true);
    expect(dentroDeRango(2000, 1000)).toBe(true);
    expect(dentroDeRango(499, 1000)).toBe(false);
    expect(dentroDeRango(2001, 1000)).toBe(false);
    expect(dentroDeRango(1000, null)).toBe(false);
  });

  it('dentro del rango y con su punto se aplica solo como precio fijo, y el superadmin lo ve en la campana', async () => {
    const { proponer, calculado, rutas, equipo } = await escenario();
    const precio = Math.round(calculado * 0.8);
    const r = await proponer({ precio, ...PUNTO });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.propuesta).toMatchObject({
      estado: 'aplicada',
      precio,
      calculado,
      rutaNueva: true,
    });
    expect(await rutas()).toEqual([expect.objectContaining({ precio, activa: 1 })]);
    const campana = await equipo('GET', '/datos/panel/avisos');
    const aviso = (campana.datos.campana?.avisos ?? []).find(
      (a: { tipo: string }) => a.tipo === 'tabulador',
    );
    expect(aviso, JSON.stringify(campana.datos)).toMatchObject({ titulo: 'Sector Ejemplo' });
  });

  it('fuera del rango espera un toque del superadmin y, aprobada, se aplica', async () => {
    const { proponer, calculado, rutas, equipo } = await escenario();
    const r = await proponer({ precio: calculado * 3, ...PUNTO });
    expect(r.datos.propuesta.estado).toBe('pendiente');
    expect(await rutas()).toEqual([]);
    const a = await equipo(
      'POST',
      `/datos/admin/tabulador/propuestas/${r.datos.propuesta.id}/aprobar`,
      {},
    );
    expect(a.estado, JSON.stringify(a.datos)).toBe(200);
    expect(a.datos.propuesta.estado).toBe('aplicada');
    expect(await rutas()).toEqual([expect.objectContaining({ precio: calculado * 3, activa: 1 })]);
  });

  it('sin punto seguro (sin punto, o fuera de su ciudad) queda en «revisar» y NO se cobra fijo', async () => {
    const { proponer, calculado, rutas, equipo } = await escenario();
    const sin = await proponer({ precio: calculado });
    expect(sin.datos.propuesta).toMatchObject({ estado: 'revisar', punto: null });
    const fuera = await proponer({ lugar: 'Sector Lejano', precio: calculado, ...LEJOS });
    expect(fuera.datos.propuesta).toMatchObject({ estado: 'revisar', punto: null });
    expect(await rutas()).toEqual([]);
    // Aprobarla exige el punto: con él, se aplica.
    const id = sin.datos.propuesta.id;
    const sinPunto = await equipo('POST', `/datos/admin/tabulador/propuestas/${id}/aprobar`, {});
    expect(sinPunto.estado).toBe(422);
    const conPunto = await equipo('POST', `/datos/admin/tabulador/propuestas/${id}/aprobar`, PUNTO);
    expect(conPunto.datos.propuesta.estado).toBe('aplicada');
    expect(await rutas()).toHaveLength(1);
  });

  it('solo el Gerente de SU zona propone; los demás reciben 403', async () => {
    const { m, proponer, calculado } = await escenario();
    const otro = await m.cuenta('repartidor', 'Conductor Ejemplo');
    expect((await proponer({ precio: calculado, ...PUNTO }, otro.token)).estado).toBe(403);
    expect((await proponer({ zona: OTRA, precio: calculado, ...PUNTO })).estado).toBe(403);
  });

  it('«Deshacer» vuelve al precio anterior, o apaga la ruta que creó', async () => {
    const { proponer, calculado, rutas, equipo } = await escenario();
    const primero = Math.round(calculado * 0.9);
    const p1 = await proponer({ precio: primero, ...PUNTO });
    const segundo = Math.round(calculado * 1.2);
    const p2 = await proponer({ precio: segundo, ...PUNTO });
    expect(p2.datos.propuesta).toMatchObject({
      estado: 'aplicada',
      precioAnterior: primero,
      rutaNueva: false,
    });
    // Deshacer la primera ya no se puede: el precio cambió después.
    const tarde = await equipo(
      'POST',
      `/datos/admin/tabulador/propuestas/${p1.datos.propuesta.id}/deshacer`,
    );
    expect(tarde.estado).toBe(409);
    await equipo('POST', `/datos/admin/tabulador/propuestas/${p2.datos.propuesta.id}/deshacer`);
    expect(await rutas()).toEqual([expect.objectContaining({ precio: primero, activa: 1 })]);
    const d1 = await equipo(
      'POST',
      `/datos/admin/tabulador/propuestas/${p1.datos.propuesta.id}/deshacer`,
    );
    expect(d1.datos.propuesta.estado).toBe('deshecha');
    expect(await rutas()).toEqual([expect.objectContaining({ activa: 0 })]);
  });

  it('rechazar deja la propuesta rechazada, sin tocar el precio, y queda en la auditoría', async () => {
    const { m, proponer, calculado, rutas, equipo } = await escenario();
    const r = await proponer({ precio: calculado * 5, ...PUNTO });
    const x = await equipo(
      'POST',
      `/datos/admin/tabulador/propuestas/${r.datos.propuesta.id}/rechazar`,
      {
        motivo: 'Muy alto',
      },
    );
    expect(x.datos.propuesta).toMatchObject({ estado: 'rechazada', motivo: 'Muy alto' });
    expect(await rutas()).toEqual([]);
    const n = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion IN ('tabulador.propuesta.pendiente', 'tabulador.rechazar')",
    ).first<{ n: number }>();
    expect(n?.n).toBe(2);
  });

  it('un precio nuevo del mismo sector reemplaza lo que esperaba (no quedan dos esperando)', async () => {
    const { proponer, calculado, equipo } = await escenario();
    const viejo = await proponer({ precio: calculado * 3, ...PUNTO });
    expect(viejo.datos.propuesta.estado).toBe('pendiente');
    const nuevo = await proponer({ precio: calculado, ...PUNTO });
    expect(nuevo.datos.propuesta.estado).toBe('aplicada');
    const lista = await equipo('GET', '/datos/admin/tabulador');
    const v = lista.datos.propuestas.find((p: { id: string }) => p.id === viejo.datos.propuesta.id);
    expect(v).toMatchObject({ estado: 'rechazada', motivo: 'Reemplazada por un precio nuevo' });
  });

  it('el perfil «soporte» VE el tabulador pero NO aprueba, ni rechaza, ni deshace precios', async () => {
    const { m, admin, proponer, calculado } = await escenario();
    const ayuda = await m.cuenta('admin', 'Soporte Ayuda');
    const p = await m.llamar(
      'PUT',
      `/datos/admin/equipo/${ayuda.id}`,
      { perfil: 'soporte' },
      admin.token,
    );
    expect(p.estado, JSON.stringify(p.datos)).toBe(200);
    const r = await proponer({ precio: calculado * 3, ...PUNTO });
    const id = r.datos.propuesta.id;
    expect((await m.llamar('GET', '/datos/admin/tabulador', undefined, ayuda.token)).estado).toBe(
      200,
    );
    for (const accion of ['aprobar', 'rechazar', 'deshacer'])
      expect(
        (
          await m.llamar(
            'POST',
            `/datos/admin/tabulador/propuestas/${id}/${accion}`,
            {},
            ayuda.token,
          )
        ).estado,
        accion,
      ).toBe(403);
  });

  it('C-TABULADOR-APROBAR-TODAS: primero muestra viejo → nuevo sin escribir; confirmado, aplica todo junto con auditoría', async () => {
    const { m, proponer, calculado, rutas, equipo } = await escenario();
    const alto = await proponer({ precio: calculado * 3, ...PUNTO });
    const bajo = await proponer({
      lugar: 'Sector Bajo',
      precio: Math.round(calculado / 3),
      ...PUNTO,
    });
    const sinPunto = await proponer({ lugar: 'Sector Sin Punto', precio: calculado });
    expect([alto, bajo, sinPunto].map((x) => x.datos.propuesta.estado)).toEqual([
      'pendiente',
      'pendiente',
      'revisar',
    ]);
    const ruta = `/datos/admin/tabulador/zonas/${ZONA}/aprobar-todas`;
    const escrituras = () =>
      m.DB.prepare(
        "SELECT (SELECT COUNT(*) FROM rutas_precio_zona) AS r, (SELECT COUNT(*) FROM tabulador_propuestas WHERE estado = 'aplicada') AS a",
      ).first();
    const antes = await escrituras();
    const vista = await equipo('POST', ruta, {});
    expect(vista.estado, JSON.stringify(vista.datos)).toBe(200);
    expect(vista.datos).toMatchObject({ aplicado: false, aplicables: 2, sinPunto: 1 });
    // Viejo → nuevo de cada una: hoy paga la tarifa; el fijo solo baja (el pasajero paga el menor).
    const deBajo = vista.datos.cambios.find((x: { lugar: string }) => x.lugar === 'Sector Bajo');
    expect(deBajo).toMatchObject({ antes: calculado, despues: Math.round(calculado / 3) });
    const deAlto = vista.datos.cambios.find((x: { lugar: string }) => x.lugar === 'Sector Ejemplo');
    expect(deAlto).toMatchObject({ antes: calculado, despues: calculado, precio: calculado * 3 });
    expect(await escrituras()).toEqual(antes);
    const hecho = await equipo('POST', ruta, { confirmar: true });
    expect(hecho.datos).toMatchObject({ aplicado: true, aplicables: 2, sinPunto: 1 });
    expect(await rutas()).toEqual([expect.objectContaining({ precio: calculado * 3, activa: 1 })]);
    const lista = await equipo('GET', '/datos/admin/tabulador');
    const estados = new Map(
      lista.datos.propuestas.map((x: { lugar: string; estado: string }) => [x.lugar, x.estado]),
    );
    expect(estados.get('Sector Bajo')).toBe('aplicada');
    expect(estados.get('Sector Sin Punto')).toBe('revisar');
    const audit = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'tabulador.aprobar_todas'",
    ).first<{ n: number }>();
    expect(audit?.n).toBe(1);
  });

  it('C-TABULADOR-APROBAR-TODAS: soporte (solo ve) no puede aprobar todo junto', async () => {
    const { m, admin } = await escenario();
    const ayuda = await m.cuenta('admin', 'Soporte Ayuda');
    await m.llamar('PUT', `/datos/admin/equipo/${ayuda.id}`, { perfil: 'soporte' }, admin.token);
    const r = await m.llamar(
      'POST',
      `/datos/admin/tabulador/zonas/${ZONA}/aprobar-todas`,
      { confirmar: true },
      ayuda.token,
    );
    expect(r.estado).toBe(403);
  });

  it('el Gerente ve el tabulador de su zona con sus sectores y propuestas', async () => {
    const { m, proponer, calculado, gerente } = await escenario();
    await proponer({ precio: calculado, ...PUNTO });
    await proponer({ servicio: 'carro', precio: calculado * 2, ...PUNTO });
    const t = await m.llamar('GET', '/datos/gerente-zona/tabulador', undefined, gerente.token);
    expect(t.estado).toBe(200);
    expect(t.datos.zonas).toHaveLength(1);
    expect(t.datos.zonas[0].zona.id).toBe(ZONA);
    expect(t.datos.zonas[0].sectores).toEqual([
      expect.objectContaining({ lugar: 'Sector Ejemplo', moto: calculado }),
    ]);
    expect(t.datos.zonas[0].propuestas).toHaveLength(2);
  });
});
