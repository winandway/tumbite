import { describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { medidorDeLecturas } from '../pruebas/lecturas';

/**
 * C-EN-VIVO-ZONA (roadmap 0.5b-1) y C-PILOTO-TABLERO (roadmap P4), 30 nov 2026 — todos los países.
 */
const ZONA = 'US-FL-MIAMI';
const zonaNueva = (i: number) =>
  `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
   VALUES ('ZZ-V${i}', 'Ciudad ${i}', 'VE', 'USD', 'America/Caracas', 8.6, -71.6, 10, 1)`;

async function viaje(
  m: ReturnType<typeof mundo>,
  clienteId: string,
  estado: string,
  extra: { conductorId?: string; minutosAtras?: number; asignadoTrasS?: number } = {},
) {
  const id = crypto.randomUUID();
  const atras = `-${extra.minutosAtras ?? 1} minutes`;
  const general =
    estado === 'buscando'
      ? 'buscando'
      : estado === 'terminado'
        ? 'terminada'
        : estado === 'sin_conductor'
          ? 'sin_conductor'
          : 'cancelada';
  await m.DB.prepare(
    `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general, creado_en, actualizado_en)
     VALUES (?, 'moto', 'viaje_pasajero', ?, ?, ?, datetime('now', ?), datetime('now'))`,
  )
    .bind(id, clienteId, ZONA, general, atras)
    .run();
  await m.DB.prepare(
    `INSERT INTO viajes (operacion_id, estado, ultimo_actor, ultima_clave, origen_lat, origen_lng, origen_direccion,
       destino_lat, destino_lng, destino_direccion, pin_recogida, asignado_en, iniciado_en, terminado_en)
     VALUES (?, ?, 'sistema', ?, 25.76, -80.19, 'Origen de prueba', 25.78, -80.2, 'Destino de prueba', '4321',
       CASE WHEN ? IS NULL THEN NULL ELSE datetime((SELECT creado_en FROM operaciones WHERE id = ?), '+' || ? || ' seconds') END,
       CASE WHEN ? = 'terminado' THEN datetime('now', '-5 minutes') END,
       CASE WHEN ? = 'terminado' THEN datetime('now') END)`,
  )
    .bind(
      id,
      estado,
      `clave-${id}`,
      extra.asignadoTrasS ?? null,
      // Desde la hora guardada, no otro «ahora»: si cambiaba el segundo entre los dos, daba 91 y no 90.
      id,
      extra.asignadoTrasS ?? 0,
      estado,
      estado,
    )
    .run();
  return id;
}

describe('C-EN-VIVO-ZONA · tablero en vivo por zona', () => {
  it('cuenta conductores libres y ocupados, la espera y pone el semáforo en rojo si nadie está libre', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin');
    const cliente = await m.cuenta('cliente');
    const conductor = await m.cuenta('repartidor');
    await m.DB.prepare('INSERT OR IGNORE INTO repartidores (usuario_id, zona_id) VALUES (?, ?)')
      .bind(conductor.id, ZONA)
      .run();
    await m.DB.prepare(
      'UPDATE repartidores SET conectado = 1, pausado = 0, zona_id = ? WHERE usuario_id = ?',
    )
      .bind(ZONA, conductor.id)
      .run();
    const leer = async () => {
      const r = await m.llamar('GET', '/datos/admin/en-vivo', undefined, admin.token);
      expect(r.estado).toBe(200);
      return (r.datos.zonas as { id: string }[]).find((z) => z.id === ZONA) as unknown as {
        conductores: { conectados: number; libres: number; ocupados: number };
        esperando: number;
        esperaPromedioS: number | null;
        pedidosUltimaHora: number;
        semaforo: { color: string; motivo: string };
      };
    };
    const libre = await leer();
    expect(libre.conductores).toMatchObject({ conectados: 1, libres: 1, ocupados: 0 });
    expect(libre.semaforo.color).toBe('verde');
    // Un viaje terminado hace poco, asignado a los 90 segundos: la espera promedio.
    await viaje(m, cliente.id, 'terminado', { minutosAtras: 20, asignadoTrasS: 90 });
    // Alguien espera y el único conductor se pausa: rojo.
    await viaje(m, cliente.id, 'buscando');
    await m.DB.prepare('UPDATE repartidores SET pausado = 1 WHERE usuario_id = ?')
      .bind(conductor.id)
      .run();
    const rojo = await leer();
    expect(rojo.esperando).toBe(1);
    expect(rojo.esperaPromedioS).toBe(90);
    expect(rojo.pedidosUltimaHora).toBe(2);
    expect(rojo.conductores.libres).toBe(0);
    expect(rojo.semaforo).toEqual({ color: 'rojo', motivo: 'sin_libres_con_espera' });
  });

  it('el número de consultas no crece con las zonas', async () => {
    let medidor!: ReturnType<typeof medidorDeLecturas>;
    const m = mundo({}, { envolver: (db) => (medidor = medidorDeLecturas(db)).db });
    const admin = await m.cuenta('admin');
    const contar = async () =>
      (
        await medidor.medir(() => m.llamar('GET', '/datos/admin/en-vivo', undefined, admin.token))
      ).lecturas.filter((l) => /zonas|repartidores|operaciones|pedidos|dispositivos/.test(l.sql))
        .length;
    await contar();
    const antes = await contar();
    for (let i = 1; i <= 10; i++) await m.DB.prepare(zonaNueva(i)).run();
    expect(await contar()).toBe(antes);
  });
});

describe('C-PILOTO-TABLERO · clientes piloto y tablero de la prueba', () => {
  it('crea el cliente piloto como cuenta de prueba, con su regalo, y lo lista con su saldo', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin');
    const sinPermiso = await m.llamar(
      'POST',
      '/datos/admin/saldo-clientes/piloto',
      { zonaId: ZONA, nombre: 'Soporte Ana Pérez', telefono: '+13055550142' },
      admin.token,
    );
    expect(sinPermiso.estado).toBe(400);
    expect(sinPermiso.datos.error).toMatch(/aceptó participar|agreed to take part/);
    const r = await m.llamar(
      'POST',
      '/datos/admin/saldo-clientes/piloto',
      {
        zonaId: ZONA,
        nombre: 'Soporte Ana Pérez',
        telefono: '+13055550142',
        consentimiento: true,
        regalo: 500,
      },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.regalo).toMatchObject({ estado: 'cargado', saldo: 500 });
    const fila = await m.DB.prepare(
      'SELECT rol, es_prueba, zona_id, alta_equipo_por FROM usuarios WHERE id = ?',
    )
      .bind(r.datos.id)
      .first<Record<string, unknown>>();
    expect(fila).toMatchObject({
      rol: 'cliente',
      es_prueba: 1,
      zona_id: ZONA,
      alta_equipo_por: admin.id,
    });
    const otra = await m.llamar(
      'POST',
      '/datos/admin/saldo-clientes/piloto',
      {
        zonaId: ZONA,
        nombre: 'Soporte Otro Nombre',
        telefono: '+13055550142',
        consentimiento: true,
      },
      admin.token,
    );
    expect(otra.estado).toBe(409);
    const lista = await m.llamar(
      'GET',
      `/datos/admin/piloto/clientes?zona=${ZONA}`,
      undefined,
      admin.token,
    );
    expect(lista.datos.clientes).toEqual([
      expect.objectContaining({
        id: r.datos.id,
        nombre: 'Soporte Ana Pérez',
        saldo: 500,
        regalo: 500,
      }),
    ]);
  });

  it('el tablero de la prueba cuenta carreras, tiempos y fallos de las últimas 24 horas', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin');
    const cliente = await m.cuenta('cliente');
    await viaje(m, cliente.id, 'terminado', { minutosAtras: 30, asignadoTrasS: 60 });
    await viaje(m, cliente.id, 'sin_conductor', { minutosAtras: 10 });
    await viaje(m, cliente.id, 'cancelado', { minutosAtras: 5 });
    const r = await m.llamar(
      'GET',
      `/datos/admin/piloto/tablero?zona=${ZONA}`,
      undefined,
      admin.token,
    );
    expect(r.estado).toBe(200);
    expect(r.datos.carreras).toMatchObject({
      pedidas: 3,
      hechas: 1,
      sinConductor: 1,
      canceladas: 1,
    });
    expect(r.datos.tiempos.asignarS).toBe(60);
    expect(r.datos.tiempos.viajeS).toBe(300);
    expect(r.datos.ultimas).toHaveLength(3);
    const ajena = await m.llamar(
      'GET',
      '/datos/admin/piloto/tablero?zona=NO-EXISTE',
      undefined,
      admin.token,
    );
    expect(ajena.estado).toBe(404);
  });
});
