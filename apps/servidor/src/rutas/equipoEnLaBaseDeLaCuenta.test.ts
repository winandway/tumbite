import { describe, expect, it } from 'vitest';
import { CABECERA_CELDA, TODAS } from '../celdas';
import { dineroAjeno } from '../mudanza';
import { carabobo } from '../pruebas/carabobo';

/**
 * C-EQUIPO-EN-LA-BASE-DE-LA-CUENTA (18 dic 2026, Gerencia antes de mudar Carabobo) — Venezuela y todos ·
 * servidor. Cuando el equipo actúa desde el superadmin sobre una cuenta que vive en su estado (Carabobo en
 * su propia base), cada cambio va a la base de ESA cuenta y la central (donde solo queda su reflejo) no
 * se toca. Y la ficha muestra el saldo y los papeles reales, no un cero. El panel manda las peticiones
 * tal cual (sin decir la base): lo decide el servidor con el directorio de la central.
 */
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

const escenario = () => carabobo().then(async (c) => (await c.mudar(), c));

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
      // Lo pedido de nuevo se lee de la base de la cuenta, con su motivo, mientras siga abierto.
      if (que === 'pedir un papel') {
        const pedido = await m.llamar(
          'GET',
          `/datos/admin/conductores/${id}/kyc`,
          undefined,
          admin.token,
          { [CABECERA_CELDA]: TODAS },
        );
        expect(JSON.stringify(pedido.datos)).toContain('borrosa');
      }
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
    // C-PEDIDO-SE-CIERRA: el equipo aprobó la licencia, así que lo pedido de nuevo quedó cerrado.
    expect(JSON.stringify(papeles.datos)).not.toContain('borrosa');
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
