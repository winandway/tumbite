import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { barraActivacion } from '../activacion';
import { abrirCaracas, subirA } from '../pruebas/motoVe';
import { darCarta, mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { queTeFalta } from '../queTeFalta';
import {
  CLAVE_REPARACION_VEHICULO_QUE_DA_TRABAJO,
  repararVehiculoQueDaTrabajo,
} from '../reparacionVehiculoQueDaTrabajo';

/**
 * C-VEHICULO-QUE-DA-TRABAJO (20 dic 2026, Richard, conductor real de Valencia: «ya estamos en Valencia,
 * no sé por qué le tiene que decir abrir servicio en su ciudad») — todos los países. Tenía en uso una
 * bicicleta (solo Comida) en una ciudad sin comercios, y su moto aprobada sin elegir.
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  const e = { m, admin, cliente };
  expect((await abrirCaracas(e)).estado).toBe(201);
  const equipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  const rep = await m.cuenta('repartidor', 'Conductor de ejemplo');
  const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, rep.token);
  expect((await yo('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id })).estado).toBe(200);
  await yo('GET', '/datos/conductor/verificacion');
  const aprobar = async (id: string) => {
    const cola = await equipo('GET', '/datos/admin/vehiculos?estado=en_revision');
    const fila = cola.datos.vehiculos.find((x: { id: string }) => x.id === id);
    for (const d of fila?.documentos ?? [])
      await equipo('PUT', `/datos/admin/vehiculos/${id}/documentos/${d.id}`, {
        estado: 'aprobado',
        venceEn: '2030-01-01',
      });
    return equipo('PUT', `/datos/admin/vehiculos/${id}`, { estado: 'aprobado' });
  };
  /** La bicicleta aprobada y en uso, como quedó él al registrarse. */
  const bicicletaEnUso = async () => {
    const v = await yo('POST', '/datos/conductor/vehiculos', { tipo: 'bicicleta' });
    expect(v.estado).toBe(201);
    const id = v.datos.id as string;
    await subirA(e, `/datos/conductor/vehiculos/${id}/documentos?tipo=foto_frente`, rep.token);
    const r = await aprobar(id);
    expect(r.estado).toBe(200);
    expect(r.datos.activo).toBe(true);
    return id;
  };
  const moto = async () => {
    const v = await yo('POST', '/datos/conductor/vehiculos', {
      tipo: 'moto',
      marca: 'Motos Divoox',
      modelo: 'M150',
      anio: 2023,
      color: 'Negro',
      placa: `AB${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`,
      placaEstado: 'FL',
    });
    expect(v.estado).toBe(201);
    const id = v.datos.id as string;
    await subirA(e, `/datos/conductor/vehiculos/${id}/documentos?tipo=registro`, rep.token);
    return id;
  };
  const activo = async () =>
    (
      await m.DB.prepare('SELECT vehiculo_activo_id AS v FROM repartidores WHERE usuario_id = ?')
        .bind(rep.id)
        .first<{ v: string | null }>()
    )?.v ?? null;
  const ponerEnUso = (id: string) =>
    m.DB.prepare('UPDATE repartidores SET vehiculo_activo_id = ? WHERE usuario_id = ?')
      .bind(id, rep.id)
      .run();
  const abrirComercio = async () => {
    const dueno = await m.cuenta('restaurante', 'Dueño de ejemplo');
    await m.DB.prepare(
      "INSERT INTO restaurantes (id, dueno_id, nombre, estado, zona_id) VALUES ('rest-zona', ?, 'Restaurante de ejemplo', 'aprobado', ?)",
    )
      .bind(dueno.id, CCS.id)
      .run();
  };
  return { m, rep, bicicletaEnUso, moto, aprobar, activo, ponerEnUso, abrirComercio };
}

describe('C-VEHICULO-QUE-DA-TRABAJO', () => {
  it('al aprobarle la moto, deja la bicicleta que no le daba trabajo y queda con la moto en uso', async () => {
    const s = await escenario();
    await s.bicicletaEnUso();
    const id = await s.moto();
    const r = await s.aprobar(id);
    expect(r.estado).toBe(200);
    expect(r.datos.activo).toBe(true);
    expect(await s.activo()).toBe(id);
  });

  it('con comercios en su ciudad la bicicleta sí le da trabajo: no se le cambia', async () => {
    const s = await escenario();
    const bici = await s.bicicletaEnUso();
    await s.abrirComercio();
    const id = await s.moto();
    await s.aprobar(id);
    expect(await s.activo()).toBe(bici);
  });

  it('con la bicicleta en uso, la ficha le pide usar su moto: nunca «abrir el servicio en su ciudad»', async () => {
    // Un conductor con todo en regla y su moto aprobada, en una ciudad con Moto abierta y sin comercios.
    const { m } = await escenario();
    await m.DB.prepare(
      "INSERT INTO servicios_zona (zona_id, servicio_id, estado) VALUES (?, 'comida', 'disponible') ON CONFLICT(zona_id, servicio_id) DO UPDATE SET estado = 'disponible'",
    )
      .bind(CCS.id)
      .run();
    const cond = await conductorDeMoto(m, { lat: CCS.lat, lng: CCS.lng }, CCS.id, 'moto');
    const q = (sql: string, ...v: unknown[]) =>
      m.DB.prepare(sql)
        .bind(...v)
        .run();
    await q(
      "INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, color, placa, placa_estado, anio, plazas, estado) VALUES ('bici-1', ?, 'bicicleta', '', '', '', '', '', 2022, 1, 'aprobado')",
      cond.id,
    );
    await q(
      "INSERT INTO habilitaciones (conductor_id, servicio_id, estado, motivo) VALUES (?, 'comida', 'aprobada', '')",
      cond.id,
    );
    // Como él: la bicicleta en uso (solo sirve para Comida) y desconectado.
    await q(
      "UPDATE repartidores SET conectado = 0, vehiculo_activo_id = 'bici-1' WHERE usuario_id = ?",
      cond.id,
    );
    const falta = await queTeFalta(m.DB, cond.id);
    const claves = falta.faltas.map((f) => f.clave);
    expect(claves).not.toContain('sin_restaurantes');
    expect(claves).not.toContain('servicio_no_disponible');
    expect(falta.faltas.find((f) => f.clave === 'vehiculo_sin_activar')).toMatchObject({
      quien: 'conductor',
      vehiculoId: cond.vehiculo,
      vehiculoTipo: 'moto',
    });
    const barra = await barraActivacion(m.DB, cond.id);
    expect(barra.pasos.find((p) => p.clave === 'zona')?.estado ?? 'hecho').toBe('hecho');
    expect(barra.pasos.find((p) => p.clave === 'vehiculo_activo')?.estado).toBe('pendiente');
    // Con un comercio con carta en su ciudad la bicicleta ya le da trabajo: no se le pide cambiar.
    const dueno = await m.cuenta('restaurante', 'Dueño de ejemplo');
    await q(
      "INSERT INTO restaurantes (id, dueno_id, nombre, estado, zona_id) VALUES ('rest-zona', ?, 'Restaurante de ejemplo', 'aprobado', ?)",
      dueno.id,
      CCS.id,
    );
    await darCarta(m.DB);
    const despues = (await queTeFalta(m.DB, cond.id)).faltas.map((f) => f.clave);
    expect(despues).not.toContain('vehiculo_sin_activar');
  });

  it('la reparación corre una vez y deja con su moto a quien quedó con la bicicleta en uso', async () => {
    const s = await escenario();
    const bici = await s.bicicletaEnUso();
    const id = await s.moto();
    await s.aprobar(id);
    await s.ponerEnUso(bici);
    await s.m.DB.prepare('DELETE FROM config WHERE clave = ?')
      .bind(CLAVE_REPARACION_VEHICULO_QUE_DA_TRABAJO)
      .run();
    expect(await repararVehiculoQueDaTrabajo(s.m.DB)).toEqual([s.rep.id]);
    expect(await s.activo()).toBe(id);
    expect(await repararVehiculoQueDaTrabajo(s.m.DB)).toBeNull();
  });
});
