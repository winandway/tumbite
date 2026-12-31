import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { barraActivacion } from '../activacion';
import { asegurarEsquema, reiniciarEsquema } from '../esquema';
import { asegurarVehiculoDesdeDriver } from '../flex/vehiculoDriver';
import { mundo } from '../pruebas/ayuda';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { abrirCaracas } from '../pruebas/motoVe';
import { queTeFalta } from '../queTeFalta';
import { vehiculoDesdeDatosReparto } from '../vehiculoDeReparto';
import { CLAVE_REPARACION_SCOOTER_ES_MOTO, repararScooterEsMoto } from '../reparacionScooterEsMoto';

/**
 * C-SCOOTER-ES-MOTO (30 dic 2026, Richard, conductor real de Valencia: «en Valencia abrimos hace mucho
 * tiempo… él no puede trabajar porque le sale esto») — Venezuela. Su moto automática estaba guardada
 * como «scooter», que solo sirve para Comida.
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  expect((await abrirCaracas({ m, admin, cliente })).estado).toBe(201);
  const q = (sql: string, ...v: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...v)
      .run();
  const tipo = async (id: string) =>
    (
      await m.DB.prepare('SELECT tipo FROM vehiculos WHERE id = ?')
        .bind(id)
        .first<{ tipo: string }>()
    )?.tipo;
  return { m, q, tipo };
}
const SCOOTER = {
  tipo: 'scooter',
  marca: 'Marca de ejemplo',
  modelo: 'Automática',
  anio: 2020,
  color: 'Blanco',
};

describe('C-SCOOTER-ES-MOTO', () => {
  it('en Venezuela el scooter se guarda como moto, al registrarlo y al corregirlo', async () => {
    const { m, tipo } = await escenario();
    const rep = await m.cuenta('repartidor', 'Conductor de ejemplo');
    const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
      m.llamar(metodo, ruta, cuerpo, rep.token);
    expect((await yo('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id })).estado).toBe(200);
    const v = await yo('POST', '/datos/conductor/vehiculos', { ...SCOOTER, placa: 'AB1C23D' });
    expect(v.estado).toBe(201);
    expect(await tipo(v.datos.id)).toBe('moto');
    const e = await yo('PUT', `/datos/conductor/vehiculos/${v.datos.id}`, {
      ...SCOOTER,
      placa: 'AB1C23E',
    });
    expect(e.estado).toBe(200);
    expect(await tipo(v.datos.id)).toBe('moto');
    // Y por «Datos para Comida y Envíos», que todavía mandan las apps viejas.
    await m.DB.prepare('DELETE FROM vehiculos WHERE id = ?').bind(v.datos.id).run();
    const id = await vehiculoDesdeDatosReparto(m.DB, rep.id, {
      ...SCOOTER,
      vehiculoTipo: 'scooter',
      placa: 'AB1C23D',
    });
    expect(await tipo(id!)).toBe('moto');
  });

  it('en Estados Unidos el scooter sigue siendo scooter', async () => {
    const { m, tipo } = await escenario();
    const rep = await m.cuenta('repartidor', 'Conductor de Miami');
    const v = await m.llamar(
      'POST',
      '/datos/conductor/vehiculos',
      { ...SCOOTER, placa: 'ABC123', placaEstado: 'FL' },
      rep.token,
    );
    expect(v.estado).toBe(201);
    expect(await tipo(v.datos.id)).toBe('scooter');
  });

  it('la reparación deja trabajando al que ya estaba trabado, corre una vez y no toca una placa que no es de moto', async () => {
    const { m, q, tipo } = await escenario();
    await q(
      "INSERT INTO servicios_zona (zona_id, servicio_id, estado) VALUES (?, 'comida', 'disponible') ON CONFLICT(zona_id, servicio_id) DO UPDATE SET estado = 'disponible'",
      CCS.id,
    );
    const donde = { lat: CCS.lat, lng: CCS.lng };
    const trabado = await conductorDeMoto(m, donde, CCS.id, 'moto');
    const camioneta = await conductorDeMoto(m, donde, CCS.id, 'moto');
    for (const [c, placa] of [
      [trabado, 'AB1C23D'],
      [camioneta, 'A12BC3D'],
    ] as const) {
      await q("UPDATE vehiculos SET tipo = 'scooter', placa = ? WHERE id = ?", placa, c.vehiculo);
      await q('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?', c.id);
      await q('DELETE FROM preferencias_servicio WHERE conductor_id = ?', c.id);
      await q(
        "INSERT INTO habilitaciones (conductor_id, servicio_id, estado, motivo) VALUES (?, 'comida', 'aprobada', '')",
        c.id,
      );
    }
    // Como él: la ficha decía «abrir el servicio en su ciudad», con su ciudad abierta.
    const antes = await barraActivacion(m.DB, trabado.id);
    expect(antes.pasos.find((p) => p.clave === 'zona')?.estado).toBe('pendiente');

    await q('DELETE FROM config WHERE clave = ?', CLAVE_REPARACION_SCOOTER_ES_MOTO);
    expect(await repararScooterEsMoto(m.DB)).toEqual([trabado.vehiculo]);
    expect(await tipo(trabado.vehiculo)).toBe('moto');
    expect(await tipo(camioneta.vehiculo)).toBe('scooter');
    const claves = (await queTeFalta(m.DB, trabado.id)).faltas.map((f) => f.clave);
    expect(claves).not.toContain('sin_restaurantes');
    const barra = await barraActivacion(m.DB, trabado.id);
    expect(barra.pasos.find((p) => p.clave === 'zona')?.estado ?? 'hecho').toBe('hecho');
    const moto = await m.DB.prepare(
      "SELECT activa FROM preferencias_servicio WHERE conductor_id = ? AND servicio_id = 'moto'",
    )
      .bind(trabado.id)
      .first<{ activa: number }>();
    expect(moto?.activa).toBe(1);
    expect(await repararScooterEsMoto(m.DB)).toBeNull();
    // Y corre sola al arrancar el servidor (así llega a producción).
    await q("UPDATE vehiculos SET tipo = 'scooter' WHERE id = ?", trabado.vehiculo);
    await q(
      "DELETE FROM config WHERE clave = ? OR clave LIKE '%esquema%'",
      CLAVE_REPARACION_SCOOTER_ES_MOTO,
    );
    reiniciarEsquema();
    await asegurarEsquema(m.DB);
    expect(await tipo(trabado.vehiculo)).toBe('moto');
  });

  it('al sumarse a una empresa de Flex, el scooter de «Mis datos» también queda como moto', async () => {
    const { m, q } = await escenario();
    const rep = await m.cuenta('repartidor', 'Conductor de ejemplo');
    await m.llamar('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id }, rep.token);
    await q(
      "INSERT INTO repartidor_datos (usuario_id, vehiculo_tipo, marca, modelo, color, placa) VALUES (?, 'scooter', 'Marca', 'Modelo', 'Blanco', 'AB1C23D') ON CONFLICT(usuario_id) DO UPDATE SET vehiculo_tipo = 'scooter'",
      rep.id,
    );
    await asegurarVehiculoDesdeDriver(m.DB, rep.id);
    const v = await m.DB.prepare('SELECT tipo FROM vehiculos WHERE conductor_id = ?')
      .bind(rep.id)
      .first<{ tipo: string }>();
    expect(v?.tipo).toBe('moto');
  });

  it('el equipo corrige el tipo desde la ficha: la camioneta registrada como scooter queda como carro', async () => {
    const { m, q, tipo } = await escenario();
    const c = await conductorDeMoto(m, { lat: CCS.lat, lng: CCS.lng }, CCS.id, 'carro');
    const equipo = await m.cuenta('admin', 'Soporte Divoox');
    await q("UPDATE vehiculos SET tipo = 'scooter' WHERE id = ?", c.vehiculo);
    await q('DELETE FROM preferencias_servicio WHERE conductor_id = ?', c.id);
    const datos = { marca: 'Marca de ejemplo', color: 'Blanco', placa: 'A12BC3D' };
    const corregir = (cuerpo: object) =>
      m.llamar(
        'PUT',
        `/datos/admin/vehiculos/${c.vehiculo}/datos`,
        { ...datos, ...cuerpo },
        equipo.token,
      );
    // Conectado con ese vehículo no se le cambia; y nunca se corrige hacia uno de solo entregas.
    expect((await corregir({ tipo: 'carro' })).estado).toBe(409);
    await q('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?', c.id);
    expect((await corregir({ tipo: 'bicicleta' })).estado).toBe(422);
    // Sin mandar el tipo (un panel de antes) queda como estaba.
    expect((await corregir({})).estado).toBe(200);
    expect(await tipo(c.vehiculo)).toBe('scooter');
    // Aprobado, no pasa a carro sin las fotos que se le piden a un carro.
    const falta = await corregir({ tipo: 'carro' });
    expect(falta.estado).toBe(409);
    expect(falta.datos.error).toContain('la foto del interior');
    expect(await tipo(c.vehiculo)).toBe('scooter');
    for (const f of ['foto_frente', 'foto_placa', 'foto_interior'])
      await q(
        "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES (?, ?, ?, 'doc', 'aprobado')",
        `doc-${f}`,
        c.vehiculo,
        f,
      );
    expect((await corregir({ tipo: 'carro' })).estado).toBe(200);
    expect(await tipo(c.vehiculo)).toBe('carro');
    const nota = await m.DB.prepare(
      "SELECT antes_json AS a, despues_json AS d FROM auditoria_admin WHERE accion = 'vehiculo.datos_equipo' ORDER BY rowid DESC LIMIT 1",
    ).first<{ a: string; d: string }>();
    expect([JSON.parse(nota!.a).tipo, JSON.parse(nota!.d).tipo]).toEqual(['scooter', 'carro']);
  });
});
