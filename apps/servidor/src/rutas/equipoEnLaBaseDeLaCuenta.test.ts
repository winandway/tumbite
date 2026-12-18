import { describe, expect, it } from 'vitest';
import { CABECERA_CELDA, TODAS, olvidarSesionesMudadas } from '../celdas';
import { dineroAjeno, pasoDeMudanza } from '../mudanza';
import { olvidarFormaDeTablas } from '../mudanzaCuenta';
import { mundo } from '../pruebas/ayuda';
import { crearBasePruebas } from '../pruebas/d1';
import { conductorListoEn } from '../pruebas/motoVe';

/**
 * C-EQUIPO-EN-LA-BASE-DE-LA-CUENTA (18 dic 2026, Gerencia antes de mudar Carabobo) — Venezuela y todos ·
 * servidor. Cuando el equipo actúa desde el superadmin sobre una cuenta que vive en su estado (Carabobo en
 * su propia base), cada cambio va a la base de ESA cuenta y la central (donde solo queda su reflejo) no
 * se toca. Y la ficha muestra el saldo y los papeles reales, no un cero. El panel manda las peticiones
 * tal cual (sin decir la base): lo decide el servidor con el directorio de la central.
 */
const VALENCIA = { lat: 10.162, lng: -68.0077, direccion: 'Plaza Bolívar de Valencia' };
const PUERTO = { lat: 10.4731, lng: -68.0125, direccion: 'Malecón de Puerto Cabello' };

/**
 * Las tablas que la central sí cambia por cualquier petición del equipo: su propia sesión, sus topes y su
 * bitácora (`acciones_equipo` anota también el intento que no encontró la fila en la central). Ninguna es
 * un dato de la cuenta.
 */
const CENTRAL_PUEDE = new Set([
  'sesiones',
  'limites',
  'limite_intentos',
  'intentos',
  'acciones_equipo',
]);

async function huella(db: D1Database): Promise<Map<string, string>> {
  const tablas = (
    await db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name",
      )
      .all<{ name: string }>()
  ).results.map((t) => t.name);
  const h = new Map<string, string>();
  for (const t of tablas) {
    const filas = await db.prepare(`SELECT * FROM "${t}" ORDER BY 1`).all();
    h.set(t, JSON.stringify(filas.results));
  }
  return h;
}
const cambios = (a: Map<string, string>, b: Map<string, string>) =>
  [...b.keys()].filter((t) => a.get(t) !== b.get(t));

async function escenario() {
  const CAR = crearBasePruebas(':memory:');
  const m = mundo(
    { DB_VE_CARABOBO: CAR, CELDAS_ENCENDIDAS: '' },
    { host: 'staging.tumbite.com', entrada: true },
  );
  olvidarSesionesMudadas();
  olvidarFormaDeTablas();
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.hacerDueno(admin.id);
  for (const [id, nombre, p] of [
    ['VE-CAR-VALENCIA', 'Valencia', VALENCIA],
    ['VE-CAR-PUERTOCABELLO', 'Puerto Cabello', PUERTO],
  ] as const) {
    const r = await m.llamar(
      'POST',
      '/datos/admin/viajes/ciudades',
      {
        servicio: 'moto',
        zona: { id, nombre, lat: p.lat, lng: p.lng, radioKm: 15, zonaHoraria: 'America/Caracas' },
        motivo: 'Ciudades de pruebas del equipo',
      },
      admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBeLessThan(300);
  }
  const ana = await m.cuenta('cliente', 'Ana de Carabobo');
  await m.DB.prepare(
    "UPDATE usuarios SET zona_id = 'VE-CAR-VALENCIA', correo_confirmado_en = NULL WHERE id = ?",
  )
    .bind(ana.id)
    .run();
  const valencia = await conductorListoEn(
    { m, admin, cliente: ana },
    { zonaId: 'VE-CAR-VALENCIA', origen: VALENCIA, saldo: 300, nombre: 'Conductor Valencia' },
  );
  // Lo de Ana que el equipo atiende: una deuda de una cancelación y un ticket.
  await m.DB.batch([
    m.DB.prepare(
      `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, zona_id, estado_general)
       VALUES ('op-cancelada', 'moto', 'viaje_pasajero', ?, 'VE-CAR-VALENCIA', 'cancelada')`,
    ).bind(ana.id),
    m.DB.prepare(
      `INSERT INTO deudas_pasajero (id, cliente_id, operacion_id, motivo, monto, moneda)
       VALUES ('d-car', ?, 'op-cancelada', 'cancelacion', 100, 'USD')`,
    ).bind(ana.id),
    m.DB.prepare(
      `INSERT INTO tickets (id, codigo, tipo, nombre, correo, pais, ciudad, idioma, asunto, datos_json, usuario_id, zona_id)
       VALUES ('t-car', 'tcar0001', 'soporte', 'Ana de Carabobo', 'ana@prueba.invalid', 'VE', 'Valencia', 'es',
               'No me llega el código', '{}', ?, 'VE-CAR-VALENCIA')`,
    ).bind(ana.id),
  ]);
  // Carabobo se muda a su base y se enciende.
  for (const paso of ['plan', 'copiar', 'verificar', 'directorio', 'sesiones', 'quitar'] as const)
    for (let i = 0; i < 50; i++) {
      const a = await pasoDeMudanza(
        { central: m.DB, celda: CAR },
        m.extra.BUCKET as R2Bucket,
        'VE-CAR',
        'ida',
        paso,
      );
      if (paso === 'verificar' && a.hecho) expect(a.diferencias).toEqual({});
      if (a.hecho) break;
    }
  (m.extra as Record<string, unknown>).CELDAS_ENCENDIDAS = 'VE-CAR';
  olvidarSesionesMudadas();
  return { m, CAR, admin, ana, valencia };
}

describe('C-EQUIPO-EN-LA-BASE-DE-LA-CUENTA: el panel escribe y lee en la base donde vive la cuenta', () => {
  it('cada acción del superadmin sobre una cuenta de Carabobo cambia SU base y nunca la central', async () => {
    const { m, CAR, admin, ana, valencia } = await escenario();
    const id = valencia.rep.id;
    // Las dos cuentas viven en Carabobo (lo dice el directorio); en la central, a lo más, su reflejo.
    for (const u of [id, ana.id]) {
      const d = await m.DB.prepare('SELECT celda FROM directorio_cuentas WHERE usuario_id = ?')
        .bind(u)
        .first<{ celda: string }>();
      expect(d?.celda).toBe('VE-CAR');
      const r = await m.DB.prepare('SELECT clave_hash FROM usuarios WHERE id = ?')
        .bind(u)
        .first<{ clave_hash: string }>();
      if (r) expect(r.clave_hash).toBe('!reflejo');
    }
    const papel = await CAR.prepare(
      "SELECT id FROM conductor_documentos WHERE conductor_id = ? AND estado != 'reemplazado' LIMIT 1",
    )
      .bind(id)
      .first<{ id: string }>();
    // [qué, método, ruta, cuerpo, tabla que cambia en Carabobo, lo único que la central puede cambiar]
    const acciones: [string, string, string, unknown, string, string?][] = [
      [
        'cargar saldo',
        'POST',
        `/datos/admin/conductores-ciudad/${id}/saldo`,
        { monto: 500, motivo: 'Carga de prueba del equipo' },
        'libro',
      ],
      [
        'pedir un papel',
        'POST',
        `/datos/admin/conductores/${id}/kyc/pedido`,
        { clave: 'licencia', motivo: 'La foto de la licencia salió borrosa' },
        '',
      ],
      [
        'suspender su papel',
        'PATCH',
        `/datos/admin/usuarios/${id}`,
        { activo: false, motivo: 'Prueba del equipo' },
        'usuario_papeles',
      ],
      [
        'suspender la cuenta',
        'PATCH',
        `/datos/admin/usuarios/${id}`,
        { activo: false, motivo: 'Prueba del equipo', motivoTipo: 'otro' },
        'usuarios',
      ],
      [
        'reactivar',
        'PATCH',
        `/datos/admin/usuarios/${id}`,
        { activo: true, motivo: 'Prueba del equipo' },
        'usuarios',
      ],
      [
        'poner su ciudad',
        'PUT',
        `/datos/admin/conductores/${id}/ciudad`,
        { zonaId: 'VE-CAR-PUERTOCABELLO', motivo: 'Se mudó a Puerto Cabello' },
        '',
      ],
      [
        'corregir su correo',
        'POST',
        `/datos/admin/usuarios/${ana.id}/correo`,
        { correo: 'ana.nueva@prueba.invalid' },
        'usuarios',
        // El directorio de la central guarda el correo para que pueda entrar con el nuevo.
        'directorio_cuentas',
      ],
      [
        'darle un bono',
        'POST',
        `/datos/admin/saldo-clientes/${ana.id}/cargas`,
        { monto: 200, motivo: 'carrera_regalo', idempotencia: 'bono-ana-0001' },
        '',
      ],
      [
        'anular su deuda',
        'POST',
        '/datos/admin/deudas-pasajero/d-car/anular',
        { motivo: 'La cancelación fue por un error de la app' },
        'deudas_pasajero',
      ],
      ['cerrar su ticket', 'PATCH', '/datos/admin/tickets/t-car', { estado: 'cerrado' }, 'tickets'],
    ];
    expect(papel, 'el conductor de Valencia tiene un papel por decidir').toBeTruthy();
    if (papel)
      acciones.push([
        'aprobar un papel',
        'PUT',
        `/datos/admin/papeles-conductor/${papel.id}`,
        { estado: 'aprobado' },
        'conductor_documentos',
      ]);
    for (const [que, metodo, ruta, cuerpo, tabla, centralPuede] of acciones) {
      const [antesCentral, antesCar] = await Promise.all([huella(m.DB), huella(CAR)]);
      const r = await m.llamar(metodo, ruta, cuerpo, admin.token);
      expect(r.estado, `${que}: ${JSON.stringify(r.datos)}`).toBeLessThan(300);
      const [despuesCentral, despuesCar] = await Promise.all([huella(m.DB), huella(CAR)]);
      const enCar = cambios(antesCar, despuesCar);
      expect(enCar.length, `${que}: no cambió nada en Carabobo`).toBeGreaterThan(0);
      if (tabla) expect(enCar, `${que}: ${enCar.join(', ')}`).toContain(tabla);
      const enCentral = cambios(antesCentral, despuesCentral).filter(
        (t) => !CENTRAL_PUEDE.has(t) && t !== centralPuede,
      );
      expect(enCentral, `${que}: escribió en la central`).toEqual([]);
    }
    // Lo que quedó, en su base: el saldo cargado, la cuenta activa, su ciudad, el correo, la deuda y el
    // ticket. Y ningún dinero quedó partido en ninguna de las dos bases.
    const enCar = async (sql: string, ...v: unknown[]) =>
      CAR.prepare(sql)
        .bind(...v)
        .first<Record<string, unknown>>();
    expect(
      (
        await enCar(
          "SELECT SUM(monto) AS s FROM libro WHERE cuenta_id = ? AND bolsillo = 'prepago'",
          id,
        )
      )?.s,
    ).toBe(800);
    expect((await enCar('SELECT activo FROM usuarios WHERE id = ?', id))?.activo).toBe(1);
    expect(
      (await enCar('SELECT zona_id FROM repartidores WHERE usuario_id = ?', id))?.zona_id,
    ).toBe('VE-CAR-PUERTOCABELLO');
    expect((await enCar('SELECT correo FROM usuarios WHERE id = ?', ana.id))?.correo).toBe(
      'ana.nueva@prueba.invalid',
    );
    expect((await enCar("SELECT estado FROM deudas_pasajero WHERE id = 'd-car'"))?.estado).not.toBe(
      'pendiente',
    );
    expect((await enCar("SELECT estado FROM tickets WHERE id = 't-car'"))?.estado).toBe('cerrado');
    expect(await dineroAjeno(m.DB)).toEqual({});
    expect(await dineroAjeno(CAR)).toEqual({});

    // La ficha: el equipo ve el saldo y los papeles reales de la cuenta, no los ceros del reflejo.
    const todas = { [CABECERA_CELDA]: TODAS };
    const ficha = await m.llamar('GET', `/datos/admin/kyc/${id}`, undefined, admin.token, todas);
    expect(ficha.estado, JSON.stringify(ficha.datos)).toBe(200);
    expect(JSON.stringify(ficha.datos)).toContain('Conductor Valencia');
    const cargas = await m.llamar(
      'GET',
      `/datos/admin/conductores-ciudad/${id}/cargas`,
      undefined,
      admin.token,
      todas,
    );
    expect(cargas.estado, JSON.stringify(cargas.datos)).toBe(200);
    expect(JSON.stringify(cargas.datos)).toContain('Carga de prueba del equipo');
    const papeles = await m.llamar(
      'GET',
      `/datos/admin/conductores/${id}/kyc`,
      undefined,
      admin.token,
      todas,
    );
    expect(papeles.estado, JSON.stringify(papeles.datos)).toBe(200);
    expect(JSON.stringify(papeles.datos)).toContain('borrosa');
  });

  it('el regalo masivo se hace en la base de su ciudad, y sin ciudad responde claro sin escribir', async () => {
    const { m, CAR, admin } = await escenario();
    const [antesCentral, antesCar] = await Promise.all([huella(m.DB), huella(CAR)]);
    const sinCiudad = await m.llamar(
      'POST',
      '/datos/admin/saldo-regalos/masiva/vista-previa',
      { filtros: {}, monto: 100 },
      admin.token,
    );
    expect(sinCiudad.estado).toBe(409);
    expect(sinCiudad.datos.codigo).toBe('regalo_masivo_por_ciudad');
    const [c1, k1] = await Promise.all([huella(m.DB), huella(CAR)]);
    expect(cambios(antesCentral, c1).filter((t) => !CENTRAL_PUEDE.has(t))).toEqual([]);
    expect(cambios(antesCar, k1)).toEqual([]);
    const enValencia = await m.llamar(
      'POST',
      '/datos/admin/saldo-regalos/masiva/vista-previa',
      { filtros: { zonaId: 'VE-CAR-VALENCIA' }, monto: 100 },
      admin.token,
    );
    expect(enValencia.estado, JSON.stringify(enValencia.datos)).toBeLessThan(300);
    // Ana vive en Carabobo: la vista previa de Valencia la cuenta allí (en la central es un reflejo).
    expect(JSON.stringify(enValencia.datos)).toContain('Ana de Carabobo');
  });
});
