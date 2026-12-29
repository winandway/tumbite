import { describe, expect, it } from 'vitest';
import { avanzarCopia } from './copiaBase';
import { huellas, leerFilas, leerTablas } from './mudanza';
import { mundo } from './pruebas/ayuda';
import { crearAlmacenPruebas } from './pruebas/r2';
import { TAREAS_RELOJ } from './rutas/operacion';

const marcas = {
  hasta: null,
  vistas: [[100, 'a']],
  ultimaAceptada: 'a',
  avanceTardio: true,
};
const origenCierre = { lat: 10.123456, lng: -70.987654 };
const registro = JSON.stringify({ ...marcas, origenCierre });

async function prueba() {
  const almacen = crearAlmacenPruebas();
  const m = mundo({ BUCKET: almacen.bucket });
  const cliente = await m.cuenta('cliente');
  const conductor = await m.cuenta('repartidor');
  await m.DB.exec('PRAGMA foreign_keys = OFF');
  async function crear(id: string, edad: string) {
    await m.DB.prepare(
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, zona_id, estado_general)
       VALUES (?1, 'moto', 'viaje_pasajero', ?2, ?3, 'z', 'terminada')`,
    )
      .bind(id, cliente.id, conductor.id)
      .run();
    await m.DB.prepare(
      `INSERT INTO viajes (operacion_id, estado, ultimo_actor, ultima_clave, origen_lat, origen_lng,
       origen_direccion, destino_lat, destino_lng, destino_direccion, pin_recogida, terminado_en,
       iniciado_en, recorrido_marcas, distancia_m_real, duracion_s_real)
       VALUES (?1, 'terminado', 'sistema', 'k', 10, -70, 'inicio', 11, -71, 'fin', '1234',
       datetime('now', ?2), datetime('now', ?2, '-30 minutes'), ?3, 333, 1800)`,
    )
      .bind(id, edad, registro)
      .run();
  }
  await crear('op-vigente', '-23 hours');
  await crear('op-vencido', '-25 hours');
  const fila = (id: string) =>
    m.DB.prepare('SELECT * FROM viajes WHERE operacion_id = ?')
      .bind(id)
      .first<Record<string, unknown>>();
  return { m, almacen, cliente, conductor, fila };
}

describe('C-KILOMETROS-UNICOS · la referencia solo vive en el servidor del viaje', () => {
  it('24 h después del cierre un lote en el margen de 30 s ya no usa el punto, incluso antes de la limpieza', async () => {
    const { m, fila, conductor } = await prueba();
    await m.DB.exec(`UPDATE viajes SET terminado_en = datetime('now', '-1 day', '-3 seconds')
      WHERE operacion_id = 'op-vencido'`);
    await m.DB.prepare("UPDATE viajes SET recorrido_marcas = ? WHERE operacion_id = 'op-vencido'")
      .bind(registro)
      .run();
    const antes = await fila('op-vencido');
    const puntos = [
      {
        lat: origenCierre.lat + 0.001,
        lng: origenCierre.lng,
        edadMs: 86400000,
        enviadaEn: Date.now(),
        precision: 8,
      },
    ];
    const r = await m.llamar(
      'POST',
      '/datos/repartidor/ubicaciones',
      { viajeId: 'op-vencido', puntos },
      conductor.token,
    );
    expect(r.estado).toBe(200);
    expect(await fila('op-vencido')).toEqual(antes);
  });
  it('el reloj retira las marcas vencidas incluso sin almacén y respeta las demás columnas y viajes', async () => {
    const { m, fila } = await prueba();
    const vigente = await fila('op-vigente');
    const vencido = await fila('op-vencido');
    const tarea = TAREAS_RELOJ.find((t) => t.nombre === 'fotos')!;
    expect(tarea.cada).toBe('hora');
    await tarea.correr({ DB: m.DB }, m.DB);
    expect(await fila('op-vencido')).toEqual({ ...vencido, recorrido_marcas: null });
    expect(await fila('op-vigente')).toEqual(vigente);
    expect(await tarea.correr({ DB: m.DB }, m.DB)).toBe(0);
  });
  it.each(['cliente', 'conductor'] as const)(
    'borrar la cuenta de %s borra la referencia e impide recrearla',
    async (rol) => {
      const p = await prueba();
      const r = await p.m.llamar('DELETE', '/datos/cuentas/yo', undefined, p[rol].token);
      expect(r.estado).toBe(200);
      const v = await p.fila('op-vigente');
      expect(v).toMatchObject({
        recorrido_marcas: '{"retiradas":true}',
        distancia_m_real: 333,
        duracion_s_real: 1800,
      });
      if (rol === 'cliente') {
        const puntos = [
          {
            lat: 10.001,
            lng: -70,
            precision: 8,
            edadMs: (23 * 60 + 10) * 60000,
            enviadaEn: Date.now(),
          },
        ];
        const entrega = await p.m.llamar(
          'POST',
          '/datos/repartidor/ubicaciones',
          { puntos, viajeId: 'op-vigente' },
          p.conductor.token,
        );
        expect(entrega.estado, JSON.stringify(entrega.datos)).toBe(200);
        expect(await p.fila('op-vigente')).toEqual(v);
      }
    },
  );
  it.each([1, 10])(
    'las copias sintéticas conservan las huellas y demás campos, límite de filas por tabla %i',
    async (limite) => {
      const { m, almacen, fila } = await prueba();
      const resultado = await avanzarCopia(
        m.DB,
        almacen.bucket,
        'nueva',
        { ms: 60_000, filas: Number.POSITIVE_INFINITY },
        { filasTablaChica: limite, filasPorParte: 1 },
      );
      expect('terminada' in resultado).toBe(true);
      const entregados = [...almacen.datos.entries()]
        .filter(([k]) => k.includes('/viajes.') && k.endsWith('.json'))
        .flatMap(
          ([, dato]) =>
            JSON.parse(new TextDecoder().decode(dato.bytes)) as Record<string, unknown>[],
        );
      expect(entregados).toHaveLength(2);
      for (const id of ['op-vencido', 'op-vigente']) {
        const v = await fila(id);
        expect(v?.recorrido_marcas).toBe(registro);
        expect(entregados).toContainEqual({ ...v, recorrido_marcas: JSON.stringify(marcas) });
      }
    },
  );
  it('la lectura para trasladar viajes excluye solo el punto y verifica el resto', async () => {
    const { m, fila } = await prueba();
    const t = (await leerTablas(m.DB)).get('viajes')!;
    const [v] = await leerFilas(m.DB, t, ['op-vigente']);
    expect(v).toEqual({ ...(await fila('op-vigente')), recorrido_marcas: JSON.stringify(marcas) });
    const huella = () => huellas(m.DB, t, ['op-vigente']);
    const antes = await huella();
    expect(antes.get('op-vigente')).not.toContain('origenCierre');
    await m.DB.prepare("UPDATE viajes SET recorrido_marcas = ? WHERE operacion_id = 'op-vigente'")
      .bind(JSON.stringify(marcas))
      .run();
    expect(await huella()).toEqual(antes);
    await m.DB.exec("UPDATE viajes SET distancia_m_real = 334 WHERE operacion_id = 'op-vigente'");
    expect(await huella()).not.toEqual(antes);
  });
});
