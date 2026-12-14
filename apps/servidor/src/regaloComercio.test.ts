import { describe, expect, it } from 'vitest';
import { CIUDAD_EL_VIGIA as EVG } from '@tumbite/compartido';
import { RESTAURANTE_BASE } from './pruebas/ayuda';
import { escenarioVe } from './pruebas/motoVe';
import { saldoRestaurante } from './internacional/pagoComida';
import { regalosComercioAtrasados } from './regaloComercio';

/**
 * C-REGALO-COMERCIO-NUEVO (29 nov 2026, orden de Richard por Gerencia) — corre en El Vigía. El negocio
 * nuevo aprobado recibe 5 $ en su saldo prepago, una vez en la vida, dentro del presupuesto y del tope
 * de 24 horas de su ciudad; la cuenta de prueba lo recibe sin gastar el presupuesto; el reloj entrega
 * lo atrasado.
 */
async function preparar() {
  const e = await escenarioVe();
  const r = await e.m.llamar(
    'POST',
    '/datos/admin/viajes/ciudades',
    {
      servicio: 'moto',
      zona: {
        id: EVG.id,
        nombre: EVG.nombre,
        lat: EVG.lat,
        lng: EVG.lng,
        radioKm: EVG.radioKm,
        zonaHoraria: EVG.zonaHoraria,
      },
      motivo: 'El Vigía',
    },
    e.admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  const db = e.m.DB;
  const regla = async (d: Record<string, unknown>) => {
    const x = await e.m.llamar(
      'PUT',
      `/datos/admin/regalo-comercio-nuevo/${EVG.id}`,
      {
        motivo: 'Prueba firmada por el dueño',
        monto: 500,
        presupuesto: 1000,
        topeDiario: 1000,
        vigenciaDias: 30,
        activo: true,
        ...d,
      },
      e.admin.token,
    );
    expect(x.estado, JSON.stringify(x.datos)).toBe(200);
    return x.datos.regalo;
  };
  let n = 0;
  const duenos = new Map<string, { id: string; token: string }>();
  // C-REGALO-COMERCIO-UN-CELULAR: cada negocio con su propio celular, salvo que la prueba diga otro.
  const negocio = async (o: { prueba?: boolean; telefono?: string; nombre?: string } = {}) => {
    const dueno = await e.m.cuenta('restaurante', `Negocio ${'ABCDEFGHIJ'[++n]}x`);
    const x = await e.m.llamar(
      'PUT',
      '/datos/mi-restaurante',
      {
        ...RESTAURANTE_BASE,
        ...(o.nombre ? { nombre: o.nombre } : {}),
        telefono: o.telefono ?? `0412100${String(n).padStart(4, '0')}`,
      },
      dueno.token,
    );
    expect(x.estado, JSON.stringify(x.datos)).toBe(201);
    const rid = x.datos.restaurante.id as string;
    duenos.set(rid, dueno);
    await db.prepare('UPDATE restaurantes SET zona_id = ? WHERE id = ?').bind(EVG.id, rid).run();
    if (o.prueba)
      await db.prepare('UPDATE usuarios SET es_prueba = 1 WHERE id = ?').bind(dueno.id).run();
    return rid;
  };
  const aprobar = (rid: string, estado = 'aprobado') =>
    e.m.llamar('PATCH', `/datos/admin/restaurantes/${rid}`, { estado }, e.admin.token);
  const saldo = (rid: string) => saldoRestaurante(db, rid, 'VE', 'USD');
  return { e, db, regla, negocio, aprobar, saldo, duenos };
}

describe('C-REGALO-COMERCIO-NUEVO: 5 $ al negocio nuevo aprobado', () => {
  it('al aprobarlo: 5 $ en su saldo, una sola vez, con su aviso', async () => {
    const p = await preparar();
    await p.regla({});
    const rid = await p.negocio();
    expect(await p.saldo(rid)).toBe(0);
    expect((await p.aprobar(rid)).estado).toBe(200);
    expect(await p.saldo(rid)).toBe(500);
    // Pausarlo y aprobarlo otra vez no lo repite.
    await p.aprobar(rid, 'pausado');
    await p.aprobar(rid);
    expect(await p.saldo(rid)).toBe(500);
    const aviso = await p.db
      .prepare("SELECT titulo_es FROM avisos_enviados WHERE tipo = 'saldo_recargado' LIMIT 1")
      .first<{ titulo_es: string }>();
    expect(aviso?.titulo_es).toMatch(/^Te regalamos .*5[.,]00.* de saldo$/);
  });

  it('C-REGALO-ENCENDIDO-FIJO: apagarlo y volver a encenderlo no deja fuera al negocio de en medio', async () => {
    const p = await preparar();
    await p.regla({});
    const mientras = await p.negocio();
    await p.regla({ activo: false });
    const pausa = await p.negocio();
    // En la vida real el reencendido llega horas después: las fechas quedan atrás.
    await p.db
      .prepare(
        "UPDATE restaurantes SET creado_en = datetime(creado_en, '-1 hour') WHERE id IN (?, ?)",
      )
      .bind(mientras, pausa)
      .run();
    await p.db
      .prepare(
        "UPDATE regalo_comercio_nuevo SET encendido_en = datetime(encendido_en, '-1 day') WHERE zona_id = ?",
      )
      .bind(EVG.id)
      .run();
    await p.regla({ activo: true });
    expect((await p.aprobar(mientras)).estado).toBe(200);
    expect((await p.aprobar(pausa)).estado).toBe(200);
    expect(await p.saldo(mientras)).toBe(500);
    expect(await p.saldo(pausa)).toBe(500);
  });

  it('apagado o negocio de antes de encenderlo: no regala', async () => {
    const p = await preparar();
    const viejo = await p.negocio();
    await p.db
      .prepare("UPDATE restaurantes SET creado_en = datetime('now', '-2 days') WHERE id = ?")
      .bind(viejo)
      .run();
    await p.regla({ activo: false });
    const otro = await p.negocio();
    await p.aprobar(otro);
    expect(await p.saldo(otro)).toBe(0);
    await p.regla({ activo: true });
    await p.aprobar(viejo);
    expect(await p.saldo(viejo)).toBe(0);
  });

  it('presupuesto: no se pasa, se apaga solo; la cuenta de prueba no lo gasta', async () => {
    const p = await preparar();
    await p.regla({ presupuesto: 500, topeDiario: 500 });
    const prueba = await p.negocio({ prueba: true });
    await p.aprobar(prueba);
    expect(await p.saldo(prueba)).toBe(500);
    const a = await p.negocio();
    await p.aprobar(a);
    expect(await p.saldo(a)).toBe(500);
    const b = await p.negocio();
    await p.aprobar(b);
    expect(await p.saldo(b)).toBe(0);
    const g = await p.db
      .prepare('SELECT activo FROM regalo_comercio_nuevo WHERE zona_id = ?')
      .bind(EVG.id)
      .first<{ activo: number }>();
    expect(g?.activo).toBe(0);
  });

  it('el reloj entrega lo atrasado (aprobado por otra vía)', async () => {
    const p = await preparar();
    await p.regla({});
    const rid = await p.negocio();
    await p.db.prepare("UPDATE restaurantes SET estado = 'aprobado' WHERE id = ?").bind(rid).run();
    expect(await regalosComercioAtrasados(undefined, p.db)).toMatchObject({ dados: 1 });
    expect(await p.saldo(rid)).toBe(500);
    expect(await regalosComercioAtrasados(undefined, p.db)).toMatchObject({ dados: 0 });
  });

  it('C-REGALO-COMERCIO-NO-VENCE: se da sin fecha, y al que se dio con fecha el reloj se la quita y no le saca el saldo', async () => {
    const p = await preparar();
    await p.regla({ vigenciaDias: 30 });
    const rid = await p.negocio();
    await p.db.prepare("UPDATE restaurantes SET estado = 'aprobado' WHERE id = ?").bind(rid).run();
    await regalosComercioAtrasados(undefined, p.db);
    const dado = () =>
      p.db
        .prepare('SELECT vence_en, vencido FROM regalos_comercio_dados WHERE restaurante_id = ?')
        .bind(rid)
        .first<{ vence_en: string | null; vencido: number }>();
    expect((await dado())?.vence_en).toBeNull();
    // Un regalo de antes, con su fecha ya pasada y una regla con vigencia: nada vence.
    await p.db
      .prepare("UPDATE regalos_comercio_dados SET vence_en = datetime('now', '-1 minute')")
      .run();
    await p.db.prepare('UPDATE regalo_comercio_nuevo SET vigencia_dias = 30').run();
    expect(await regalosComercioAtrasados(undefined, p.db)).toMatchObject({
      vencidos: 0,
      sinFecha: 1,
    });
    expect(await dado()).toMatchObject({ vence_en: null, vencido: 0 });
    expect(await p.saldo(rid)).toBe(500);
    const g = await p.db
      .prepare('SELECT COUNT(*) AS n FROM regalo_comercio_nuevo WHERE vigencia_dias IS NOT NULL')
      .first<{ n: number }>();
    expect(g?.n).toBe(0);
  });

  it('C-REGALO-COMERCIO-VENEZUELA: una ciudad de Venezuela sin regla la recibe sola, encendida, y su negocio nuevo aprobado recibe 5 $', async () => {
    const { regaloComercioVenezuela, REGALO_COMERCIO_VE } = await import('./regalosCiudadNueva');
    const p = await preparar();
    // Una ciudad que nació sin regla (por guion o semilla), con un negocio nuevo aprobado.
    await p.db.prepare('DELETE FROM regalo_comercio_nuevo').run();
    const rid = await p.negocio();
    await p.db.prepare("UPDATE restaurantes SET estado = 'aprobado' WHERE id = ?").bind(rid).run();
    expect(await regalosComercioAtrasados(undefined, p.db)).toMatchObject({ dados: 0 });
    expect(await p.saldo(rid)).toBe(0);
    expect(await regaloComercioVenezuela(undefined, p.db)).toContain(EVG.id);
    const g = await p.db
      .prepare('SELECT monto, activo, vigencia_dias FROM regalo_comercio_nuevo WHERE zona_id = ?')
      .bind(EVG.id)
      .first<{ monto: number; activo: number; vigencia_dias: number | null }>();
    expect(g).toEqual({ monto: REGALO_COMERCIO_VE.monto, activo: 1, vigencia_dias: null });
    expect(await regalosComercioAtrasados(undefined, p.db)).toMatchObject({ dados: 1 });
    expect(await p.saldo(rid)).toBe(500);
    // Una regla apagada a propósito no se vuelve a encender; y con la llave en '0' no nace ninguna.
    await p.db.prepare('UPDATE regalo_comercio_nuevo SET activo = 0').run();
    expect(await regaloComercioVenezuela(undefined, p.db)).toEqual([]);
    await p.db.prepare('DELETE FROM regalo_comercio_nuevo').run();
    await p.db
      .prepare("INSERT INTO config (clave, valor) VALUES ('regalo_comercio_ve', '0')")
      .run();
    expect(await regaloComercioVenezuela(undefined, p.db)).toEqual([]);
  });
});

describe('C-REGALO-COMERCIO-TARJETA-UNA-VEZ: la tarjeta grande sale una vez y después es una línea', () => {
  it('recién llegado: vista=false; al mostrarla se marca vista y no vuelve; el saldo sigue igual', async () => {
    const p = await preparar();
    await p.regla({});
    const rid = await p.negocio();
    expect((await p.aprobar(rid)).estado).toBe(200);
    const d = p.duenos.get(rid);
    if (!d) throw new Error('sin dueño');
    const leer = async () => {
      const r = await p.e.m.llamar('GET', '/datos/cuentas/yo/regalo', undefined, d.token);
      expect(r.estado, JSON.stringify(r.datos)).toBe(200);
      return r.datos.regalo as { monto: number; vista?: boolean };
    };
    const antes = await leer();
    expect(antes.monto).toBe(500);
    expect(antes.vista).toBe(false);
    const v = await p.e.m.llamar('POST', '/datos/cuentas/yo/regalo/vista', {}, d.token);
    expect(v.estado, JSON.stringify(v.datos)).toBe(200);
    const despues = await leer();
    expect(despues.vista).toBe(true);
    expect(despues.monto).toBe(500);
    // Un regalo nuevo (más reciente que la marca) vuelve a mostrarse una vez.
    await p.db
      .prepare(
        "UPDATE regalo_tarjeta_vista SET visto_en = datetime('now', '-1 day') WHERE usuario_id = ?",
      )
      .bind(d.id)
      .run();
    expect((await leer()).vista).toBe(false);
  });

  it('el regalo dado antes del corte (14 dic 2026) ya cuenta como visto', async () => {
    const p = await preparar();
    await p.regla({});
    const rid = await p.negocio();
    expect((await p.aprobar(rid)).estado).toBe(200);
    await p.db
      .prepare(
        "UPDATE regalos_comercio_dados SET creado_en = '2026-12-09 14:52:51' WHERE restaurante_id = ?",
      )
      .bind(rid)
      .run();
    const d = p.duenos.get(rid);
    if (!d) throw new Error('sin dueño');
    const r = await p.e.m.llamar('GET', '/datos/cuentas/yo/regalo', undefined, d.token);
    expect(r.datos.regalo.vista).toBe(true);
  });
});

describe('C-CANARIO-REGALOS: el robot diario de los 5 $', () => {
  it('cliente, conductor y negocio de prueba reciben su regalo sin gastar el presupuesto; una vez al día; si no llega, alerta', async () => {
    const { canarioRegalos } = await import('./canarioRegalos');
    const p = await preparar();
    await p.regla({});
    const r1 = await p.e.m.llamar(
      'PUT',
      '/datos/admin/saldo-regalos/reglas',
      {
        motivo: 'Prueba firmada por el dueño',
        zonaId: EVG.id,
        tipo: 'bienvenida',
        monto: 500,
        encendida: true,
        presupuesto: 30000,
        topeDiario: 5000,
        vigenciaDias: 30,
      },
      p.e.admin.token,
    );
    expect(r1.estado, JSON.stringify(r1.datos)).toBe(200);
    const r2 = await p.e.m.llamar(
      'PUT',
      `/datos/admin/regalo-conductor-nuevo/${EVG.id}`,
      {
        motivo: 'Prueba firmada por el dueño',
        monto: 500,
        presupuesto: 30000,
        topeDiario: 5000,
        vigenciaDias: 30,
        activo: true,
      },
      p.e.admin.token,
    );
    expect(r2.estado, JSON.stringify(r2.datos)).toBe(200);
    const x = await canarioRegalos(p.db);
    expect(x.corrio).toBe(true);
    expect(x.filas.map((f) => [f.rol, f.resultado]).sort()).toEqual([
      ['cliente', 'ok'],
      ['repartidor', 'ok'],
      ['restaurante', 'ok'],
    ]);
    // Una vez al día.
    expect((await canarioRegalos(p.db)).corrio).toBe(false);
    // No gastó el presupuesto real: las tres reglas siguen con todo.
    const panel = (
      await p.e.m.llamar('GET', '/datos/admin/regalo-comercio-nuevo', undefined, p.e.admin.token)
    ).datos.regalos[0];
    expect(panel.dado).toBe(0);
    // Con el regalo del negocio apagado a mano por error, el robot lo dice.
    await p.db.prepare('UPDATE regalo_comercio_nuevo SET monto = 400').run();
    await p.db.prepare('UPDATE saldo_reglas_regalo SET monto = 700').run();
    const y = await canarioRegalos(p.db, { forzar: true });
    expect(y.filas.find((f) => f.rol === 'cliente')?.resultado).toBe('ok');
    await p.db.prepare('UPDATE saldo_reglas_regalo SET encendida = 0').run();
    await p.db.prepare('UPDATE saldo_reglas_regalo SET encendida = 1, presupuesto = 100').run();
    const z = await canarioRegalos(p.db, { forzar: true });
    expect(z.filas.find((f) => f.rol === 'cliente')?.resultado).toMatch(/^fallo/);
    const al = await p.db
      .prepare("SELECT COUNT(*) AS n FROM alertas_regalo WHERE tipo = 'canario_regalo_fallo'")
      .first<{ n: number }>();
    expect(Number(al?.n)).toBeGreaterThan(0);
  });
});

describe('C-REGALO-COMERCIO-UN-CELULAR: una vez por celular, no solo por negocio', () => {
  it('el segundo negocio con el mismo celular (escrito de otra forma) no lo recibe, queda el motivo y el reloj no insiste', async () => {
    const p = await preparar();
    await p.regla({});
    const primero = await p.negocio({ telefono: '+584121817669' });
    const segundo = await p.negocio({ telefono: '04121817669' });
    await p.aprobar(primero);
    await p.aprobar(segundo);
    expect(await p.saldo(primero)).toBe(500);
    expect(await p.saldo(segundo)).toBe(0);
    const ficha = await p.e.m.llamar(
      'GET',
      `/datos/admin/restaurantes/${segundo}`,
      undefined,
      p.e.admin.token,
    );
    expect(ficha.datos.restaurante.regalo).toMatchObject({
      dado: null,
      negado: { motivo: 'mismo_celular', otroId: primero, otroNombre: 'Sabor Prueba' },
    });
    const delPrimero = await p.e.m.llamar(
      'GET',
      `/datos/admin/restaurantes/${primero}`,
      undefined,
      p.e.admin.token,
    );
    expect(delPrimero.datos.restaurante.regalo).toMatchObject({
      dado: { monto: 500 },
      negado: null,
    });
    // El reloj no lo vuelve a intentar, y aprobarlo otra vez tampoco se lo da.
    expect(await regalosComercioAtrasados(undefined, p.db)).toMatchObject({ dados: 0 });
    await p.aprobar(segundo, 'pausado');
    await p.aprobar(segundo);
    expect(await p.saldo(segundo)).toBe(0);
  });

  it('el celular del dueño también cuenta, aunque el negocio tenga otro número', async () => {
    const p = await preparar();
    await p.regla({});
    const primero = await p.negocio({ telefono: '+584121817669' });
    const segundo = await p.negocio();
    const dueno = await p.db
      .prepare('SELECT dueno_id FROM restaurantes WHERE id = ?')
      .bind(segundo)
      .first<{ dueno_id: string }>();
    await p.db
      .prepare(
        "UPDATE usuarios SET telefono = '+584121817669', telefono_canonico = '584121817669' WHERE id = ?",
      )
      .bind(dueno?.dueno_id)
      .run();
    await p.aprobar(primero);
    await p.aprobar(segundo);
    expect(await p.saldo(primero)).toBe(500);
    expect(await p.saldo(segundo)).toBe(0);
  });

  it('C-REGALO-COMERCIO-UNA-PERSONA: la misma persona con dos negocios y dos celulares recibe uno solo', async () => {
    const p = await preparar();
    await p.regla({});
    const a = await p.negocio();
    const b = await p.negocio();
    // Los dos negocios cuelgan de la MISMA persona (cuenta única), cada uno con su propio celular.
    const persona = await p.e.m.cuenta('repartidor', 'Persona Dueña');
    await p.db
      .prepare(
        `INSERT INTO duenos_negocio (negocio_id, persona_id)
         SELECT dueno_id, ? FROM restaurantes WHERE id IN (?, ?)`,
      )
      .bind(persona.id, a, b)
      .run();
    await p.aprobar(a);
    await p.aprobar(b);
    expect(await p.saldo(a)).toBe(500);
    expect(await p.saldo(b)).toBe(0);
    const ficha = await p.e.m.llamar(
      'GET',
      `/datos/admin/restaurantes/${b}`,
      undefined,
      p.e.admin.token,
    );
    expect(ficha.datos.restaurante.regalo).toMatchObject({ dado: null, negado: { otroId: a } });
  });

  it('C-REGALO-COMERCIO-UNA-PERSONA: el celular de la persona dueña cuenta como el del negocio', async () => {
    const p = await preparar();
    await p.regla({});
    const a = await p.negocio({ telefono: '+584121817669' });
    const b = await p.negocio();
    // El negocio B es de una persona cuyo celular personal es el del negocio A.
    const persona = await p.e.m.cuenta('repartidor', 'Persona Dueña');
    await p.db
      .prepare(
        "UPDATE usuarios SET telefono = '+584121817669', telefono_canonico = '584121817669' WHERE id = ?",
      )
      .bind(persona.id)
      .run();
    await p.db
      .prepare(
        'INSERT INTO duenos_negocio (negocio_id, persona_id) SELECT dueno_id, ? FROM restaurantes WHERE id = ?',
      )
      .bind(persona.id, b)
      .run();
    await p.aprobar(a);
    await p.aprobar(b);
    expect(await p.saldo(b)).toBe(0);
  });

  it('celulares distintos: cada negocio recibe el suyo', async () => {
    const p = await preparar();
    await p.regla({});
    const a = await p.negocio();
    const b = await p.negocio();
    await p.aprobar(a);
    await p.aprobar(b);
    expect(await p.saldo(a)).toBe(500);
    expect(await p.saldo(b)).toBe(500);
  });
});

describe('C-COMERCIO-PARECE-REPETIDO: el aviso antes de aprobar', () => {
  it('el pendiente con el mismo celular o el mismo nombre en su ciudad sale con el otro negocio', async () => {
    const p = await preparar();
    const original = await p.negocio({ nombre: 'Villa Recarga', telefono: '+584121817669' });
    await p.aprobar(original);
    const mismoCelular = await p.negocio({ nombre: 'Recargas Centro', telefono: '04121817669' });
    const mismoNombre = await p.negocio({ nombre: 'VILLA  RECARGA' });
    const distinto = await p.negocio({ nombre: 'Otra Tienda' });
    const lista = await p.e.m.llamar(
      'GET',
      '/datos/admin/restaurantes',
      undefined,
      p.e.admin.token,
    );
    const de = (id: string) =>
      (lista.datos.restaurantes as { id: string; repetido: unknown[] }[]).find((r) => r.id === id)
        ?.repetido;
    expect(de(mismoCelular)).toEqual([
      { id: original, nombre: 'Villa Recarga', motivo: 'celular' },
    ]);
    expect(de(mismoNombre)).toEqual([{ id: original, nombre: 'Villa Recarga', motivo: 'nombre' }]);
    expect(de(distinto)).toEqual([]);
    // Al aprobado no se le calcula: el aviso es para antes de aprobar.
    expect(de(original)).toEqual([]);
  });

  it('el nombre se compara sin tildes, mayúsculas ni signos', async () => {
    const { nombreComercioClave } = await import('./comercioRepetido');
    expect(nombreComercioClave('  VILLA  RECARGA ')).toBe(nombreComercioClave('Villa Recarga'));
    expect(nombreComercioClave('Café Mérida!')).toBe('cafe merida');
  });
});
