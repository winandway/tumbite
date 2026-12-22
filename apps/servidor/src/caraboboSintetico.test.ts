import { it, expect } from 'vitest';
import { pasoDeMudanza, leerAvance, type Paso, type Sentido } from './mudanza';
import { crearBasePruebas } from './pruebas/d1';
import { crearAlmacenPruebas } from './pruebas/r2';
import { respaldarBase, restaurarDesdeRespaldo } from './respaldo';
import { asegurarEsquema } from './esquema';

import { TERRITORIOS_VE, type TerritorioVE } from './territorios';

it(
  'Carabobo sintético conserva relaciones y dinero tras interrupción, copia repetida, restauración e ida y vuelta',
  () => ensayo(),
  120000,
);

// El ensayo completo complementa el caso histórico de Valencia sin región explícita.
if (process.env.ENSAYO_VE_25 === '1') {
  it.each([...TERRITORIOS_VE])(
    'restaura y revierte $celda por región oficial',
    (t) => ensayo(t),
    120000,
  );
}

async function ensayo(territorio?: TerritorioVE) {
  const destino = territorio?.celda ?? 'VE-CAR';
  const central = crearBasePruebas();
  const celda = crearBasePruebas();
  const { bucket } = crearAlmacenPruebas();
  const copia = crearAlmacenPruebas().bucket;
  await asegurarEsquema(central, null, 'DB');
  const datos = [
    "INSERT OR IGNORE INTO zonas(id,nombre,pais,lat,lng,moneda,zona_horaria) VALUES('VE-CAR-VALENCIA','Ensayo','VE',10,-68,'USD','America/Caracas')",
    ...['cliente', 'repartidor', 'restaurante'].map(
      (rol) =>
        `INSERT INTO usuarios(id,correo,nombre,rol,clave_hash,zona_id) VALUES('sim-${rol}','${rol}@example.invalid','Ejemplo','${rol}','!ensayo','VE-CAR-VALENCIA')`,
    ),
    "INSERT INTO repartidores(usuario_id,zona_id) VALUES('sim-repartidor','VE-CAR-VALENCIA')",
    "INSERT INTO restaurantes(id,dueno_id,nombre,zona_id) VALUES('sim-comercio','sim-restaurante','Comercio simulado','VE-CAR-VALENCIA')",
    "INSERT INTO operaciones(id,servicio_id,tipo_operacion,cliente_id,conductor_id,zona_id,estado_general) VALUES('sim-viaje','moto','viaje_pasajero','sim-cliente','sim-repartidor','VE-CAR-VALENCIA','terminada')",
    "INSERT INTO viajes(operacion_id,estado,ultimo_actor,ultima_clave,origen_lat,origen_lng,origen_direccion,destino_lat,destino_lng,destino_direccion,pin_recogida) VALUES('sim-viaje','terminado','sistema','sim-viaje',10,-68,'A',10.01,-68,'B','0000')",
    "INSERT INTO pedidos(id,cliente_id,restaurante_id,repartidor_id,estado,lineas_json,subtotal,envio,servicio,cargo_pequeno,propina,zona_id,total,comision,pago_restaurante,pago_repartidor,complemento,ganancia,plan,direccion) VALUES('sim-pedido','sim-cliente','sim-comercio','sim-repartidor','entregado','[]',500,100,0,0,0,'VE-CAR-VALENCIA',600,50,450,100,0,50,'inicial','A')",
    "INSERT INTO libro(id,cuenta_id,bolsillo,pais,moneda,monto,concepto) VALUES('sim-1','sim-cliente','prepago','VE','USD',1000,'carga'),('sim-2','sim-cliente','prepago','VE','USD',-600,'pedido')",
    "INSERT INTO creditos_regalo(id,usuario_id,centavos,motivo,referencia) VALUES('sim-regalo','sim-cliente',200,'Ensayo','sim-ref')",
    "INSERT INTO sesiones(id,usuario_id,expira_en) VALUES('sim-sesion','sim-cliente','2099-01-01')",
    "INSERT INTO conductor_documentos(id,conductor_id,tipo,clave) VALUES('sim-doc','sim-repartidor','licencia_moto','simulado/sin-archivo')",
    "INSERT INTO avisos_enviados(usuario_id,titulo_es,cuerpo_es,titulo_en,cuerpo_en) VALUES('sim-cliente','Prueba','Aviso','Test','Notice')",
    "INSERT INTO tickets(id,codigo,tipo,nombre,correo,asunto,usuario_id,pedido_id,zona_id) VALUES('sim-ticket','sim-codigo','soporte','Ensayo','cliente@example.invalid','Prueba','sim-cliente','sim-pedido','VE-CAR-VALENCIA')",
    "WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<2050) INSERT INTO mensajes_viaje(operacion_id,de_usuario_id,texto) SELECT 'sim-viaje','sim-cliente','sim-' || i FROM seq",
  ];
  for (const sql of datos)
    await central
      .prepare(territorio ? sql.replaceAll('VE-CAR-VALENCIA', 'VE-ENSAYO-SIN-ESTADO') : sql)
      .run();
  if (territorio)
    await central
      .prepare("UPDATE zonas SET region=? WHERE id='VE-ENSAYO-SIN-ESTADO'")
      .bind(territorio.iso)
      .run();
  const tablas = [
    'usuarios',
    'repartidores',
    'restaurantes',
    'operaciones',
    'viajes',
    'pedidos',
    'libro',
    'creditos_regalo',
    'conductor_documentos',
    'avisos_enviados',
    'tickets',
    'mensajes_viaje',
    'sesiones',
  ];
  const leer = async (db: D1Database, t: string) =>
    (await db.prepare('SELECT * FROM "' + t + '" ORDER BY 1').all()).results;
  const inicio = new Map<string, unknown[]>();
  for (const t of tablas) inicio.set(t, await leer(central, t));
  const revisar = async (db: D1Database, sesion: boolean) => {
    for (const t of tablas)
      expect(await leer(db, t), t).toEqual(!sesion && t === 'sesiones' ? [] : inicio.get(t));
    expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
    expect(await db.prepare('PRAGMA integrity_check').first('integrity_check')).toBe('ok');
    expect(
      await db
        .prepare(
          "SELECT sum(monto) AS saldo FROM libro WHERE cuenta_id='sim-cliente' AND moneda='USD'",
        )
        .first('saldo'),
    ).toBe(400);
  };
  const paso = (sentido: Sentido, p: Paso) =>
    pasoDeMudanza({ central, celda }, bucket, destino, sentido, p);
  const completar = async (sentido: Sentido, p: Paso) => {
    for (let i = 0; i < 30; i++) {
      const r = await paso(sentido, p);
      if (!r.hecho) continue;
      if (p === 'verificar') {
        expect(r.diferencias).toEqual({});
        expect(r.saldosIguales).toBe(true);
        expect(r.dineroAjeno).toEqual({});
      }
      return;
    }
    throw new Error('No concluyó ' + p);
  };
  await completar('ida', 'plan');
  expect((await paso('ida', 'copiar')).hecho).toBe(false);
  expect((await leerAvance(bucket, destino, 'ida'))?.hecho).toBe(false);
  await expect(paso('ida', 'directorio')).rejects.toThrow(/verificación/);
  for (const p of [
    'copiar',
    'verificar',
    'copiar',
    'verificar',
    'directorio',
    'sesiones',
    'quitar',
    'quitar',
  ] as const)
    await completar('ida', p);
  await revisar(celda, true);
  for (const t of tablas) expect(await leer(central, t), t).toEqual([]);
  const dia = new Date().toISOString().slice(0, 10);
  const inicioCopia = performance.now();
  const resumen = await respaldarBase(celda, copia);
  const inicioRestauracion = performance.now();
  const nueva = crearBasePruebas();
  await asegurarEsquema(nueva, null, 'DB');
  const restaurada = await restaurarDesdeRespaldo(nueva, copia, dia);
  expect(restaurada).toMatchObject(resumen);
  await revisar(nueva, false);
  const inicioVuelta = performance.now();
  for (const p of ['plan', 'copiar', 'verificar', 'directorio', 'sesiones', 'quitar'] as const)
    await completar('vuelta', p);
  await revisar(central, true);
  for (const t of tablas) expect(await leer(celda, t), t).toEqual([]);
  process.stdout.write(
    JSON.stringify({
      destino,
      filasPorTabla: Object.fromEntries([...inicio].map(([t, f]) => [t, f.length])),
      resumen,
      copiaMs: inicioRestauracion - inicioCopia,
      restauracionValidadaMs: inicioVuelta - inicioRestauracion,
      vueltaMs: performance.now() - inicioVuelta,
    }),
  );
}
