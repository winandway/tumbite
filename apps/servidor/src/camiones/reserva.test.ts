import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import type { Env } from '../env';
import { reservaDeViaje, reservarComisionViaje } from '../finanzas/conductor';
import {
  AYER,
  CARGA,
  type Camionero,
  type Escena,
  MANANA,
  contratar,
  escena,
  paso,
} from '../pruebas/camiones';
import { candidatasColgadas, saludReservasColgadas } from '../reservasColgadas';
import { saludViajes } from '../rutas/viajesPasajero';
import { pasadaCamiones } from './pasada';
import { liberarComision } from './trato';

/**
 * C-CAMIONES-RESERVA-COMISION (26 dic 2026, orden de Richard: «autorizo romper el congelamiento de billetera
 * para que Camiones aparte la comisión al aceptar el acuerdo, igual que los viajes») — Venezuela.
 * La comisión del flete se aparta al aceptar, se cobra al entregar y vuelve al conductor si el flete no
 * se hace. Con la MISMA pieza de los viajes. En cada caso el libro cuadra: nada se aparta dos veces y
 * nada queda apartado para siempre.
 */
const sql = (s: Escena, texto: string, ...v: (string | number | null)[]) =>
  s.m.DB.prepare(texto)
    .bind(...v)
    .run();

/** Lo que tiene cada bolsillo: el saldo del conductor, lo apartado y lo que ya es de Divoox. */
async function cuentas(s: Escena, id: string) {
  const f = await s.m.DB.prepare(
    `SELECT COALESCE(SUM(CASE WHEN cuenta_id = ?1 AND bolsillo = 'prepago' THEN monto END), 0) AS saldo,
            COALESCE(SUM(CASE WHEN cuenta_id = ?1 AND bolsillo = 'reservado' THEN monto END), 0) AS apartado,
            COALESCE(SUM(CASE WHEN cuenta_id = 'tumbite' AND bolsillo = 'comisiones' THEN monto END), 0) AS divoox
       FROM libro`,
  )
    .bind(id)
    .first<{ saldo: number; apartado: number; divoox: number }>();
  return { saldo: Number(f?.saldo), apartado: Number(f?.apartado), divoox: Number(f?.divoox) };
}

const fila = (s: Escena, id: string) =>
  s.m.DB.prepare(
    'SELECT estado, paso, comision_estado, comision_prevista, comision_cobrada FROM camiones_acuerdos WHERE id = ?',
  )
    .bind(id)
    .first<Record<string, unknown>>();

async function proponer(s: Escena, c: Camionero, precio = 4_000) {
  const carga = await s.publicar();
  await c.yo('PUT', `/datos/conductor/camiones/cargas/${carga}/respuesta`, { precio });
  const p = await c.yo('POST', `/datos/conductor/camiones/cargas/${carga}/acuerdo`, {
    queLleva: CARGA.queLleva,
    recoger: CARGA.recoger,
    entregar: CARGA.entregar,
    dia: MANANA,
    precio,
  });
  return { carga, estado: p.estado, datos: p.datos, acuerdo: p.datos.acuerdo?.id as string };
}
const aceptar = (s: Escena, id: string) => s.yo('POST', `/datos/camiones/acuerdos/${id}/aceptar`);
const equipo = (s: Escena, id: string, que: string, cuerpo: object) =>
  s.equipo('POST', `/datos/admin/camiones/acuerdos/${id}/${que}`, cuerpo);
/** Al mediodía de Venezuela de hoy (la fecha de la base, en UTC), corra la prueba a la hora que corra. */
const MEDIODIA = new Date(`${new Date().toISOString().slice(0, 10)}T16:00:00Z`);
const pasada = (s: Escena, ahora = MEDIODIA) => pasadaCamiones({} as Env, s.m.DB, ahora);
const envejecer = (s: Escena) =>
  sql(s, "UPDATE camiones_acuerdos SET actualizado_en = datetime('now', '-30 minutes')");

/** 15 % de comisión y un conductor sin crédito: su saldo es todo lo que tiene. */
async function conSaldo(saldo = 2_000) {
  const s = await escena();
  await s.encender();
  await s.comision(1500);
  const ana = await s.camionero('Ana Camionera', saldo);
  await sql(s, 'INSERT INTO credito_conductor_ciudad (zona_id, limite) VALUES (?, 0)', CCS.id);
  return { s, ana };
}

describe('C-CAMIONES-RESERVA-COMISION: apartar, cobrar y liberar', () => {
  it('al aceptar se aparta, al entregar se cobra ESA reserva, y el libro cuadra', async () => {
    const { s, ana } = await conSaldo();
    const p = await proponer(s, ana);
    // Proponer solo comprueba: no aparta.
    expect(await cuentas(s, ana.id)).toEqual({ saldo: 2_000, apartado: 0, divoox: 0 });
    expect((await aceptar(s, p.acuerdo)).estado).toBe(200);
    expect(await cuentas(s, ana.id)).toEqual({ saldo: 1_400, apartado: 600, divoox: 0 });
    // La política cambia a mitad del flete: se cobra lo que se apartó, ni más ni menos.
    await sql(s, 'UPDATE politicas_financieras SET activa = 0');
    for (const n of ['recogida', 'en-viaje']) await paso(ana, p.acuerdo, n);
    expect(await cuentas(s, ana.id)).toEqual({ saldo: 1_400, apartado: 600, divoox: 0 });
    const r = await paso(ana, p.acuerdo, 'entregado');
    expect(r.datos.acuerdo).toMatchObject({ comisionEstado: 'cobrada', comision: 600 });
    expect(await cuentas(s, ana.id)).toEqual({ saldo: 1_400, apartado: 0, divoox: 600 });
    await paso(ana, p.acuerdo, 'entregado');
    await pasada(s);
    expect(await cuentas(s, ana.id)).toEqual({ saldo: 1_400, apartado: 0, divoox: 600 });
  });

  it('aceptar dos veces, seguidas o a la vez, aparta una sola', async () => {
    const { s, ana } = await conSaldo();
    const p = await proponer(s, ana);
    const r = await Promise.all([aceptar(s, p.acuerdo), aceptar(s, p.acuerdo)]);
    expect(r.map((x) => x.estado)).toEqual([200, 200]);
    expect((await aceptar(s, p.acuerdo)).estado).toBe(200);
    expect(await cuentas(s, ana.id)).toEqual({ saldo: 1_400, apartado: 600, divoox: 0 });
  });

  it('dos acuerdos aceptados a la vez con saldo para uno: entra uno solo, y al otro se le dice cuánto falta', async () => {
    const { s, ana } = await conSaldo(1_000);
    const [uno, dos] = [await proponer(s, ana), await proponer(s, ana)];
    expect([uno.estado, dos.estado]).toEqual([201, 201]);
    const r = await Promise.all([aceptar(s, uno.acuerdo), aceptar(s, dos.acuerdo)]);
    expect(r.map((x) => x.estado).sort()).toEqual([200, 409]);
    expect(await cuentas(s, ana.id)).toEqual({ saldo: 400, apartado: 600, divoox: 0 });
    const aviso = await s.m.DB.prepare(
      "SELECT cuerpo_es FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'camiones_saldo'",
    )
      .bind(ana.id)
      .all<{ cuerpo_es: string }>();
    expect(aviso.results).toHaveLength(1);
    expect(aviso.results[0]?.cuerpo_es).toMatch(/2[.,]00.*Recarga/);
  });

  it('si la carga ya la tomó otro camión, lo apartado vuelve en el acto', async () => {
    const { s, ana } = await conSaldo();
    const p = await proponer(s, ana);
    // Entre la comprobación y la firma, la carga deja de estar abierta.
    await sql(
      s,
      `CREATE TRIGGER otro_gana AFTER INSERT ON libro WHEN NEW.bolsillo = 'reservado' AND NEW.monto > 0
         BEGIN UPDATE camiones_cargas SET estado = 'contratada' WHERE id = '${p.carga}'; END`,
    );
    expect((await aceptar(s, p.acuerdo)).estado).toBe(409);
    expect(await cuentas(s, ana.id)).toEqual({ saldo: 2_000, apartado: 0, divoox: 0 });
  });

  it.each(['cliente', 'conductor', 'equipo'] as const)(
    'si cancela %s antes de recoger, vuelve entera y una sola vez',
    async (quien) => {
      const { s, ana } = await conSaldo();
      const { acuerdo } = await contratar(s, ana);
      expect((await cuentas(s, ana.id)).apartado).toBe(600);
      for (let i = 0; i < 2; i++)
        if (quien === 'cliente')
          await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/cancelar`, {});
        else if (quien === 'conductor') await paso(ana, acuerdo, 'cancelar');
        else await equipo(s, acuerdo, 'cancelar', { motivo: 'Se dañó el camión' });
      expect(await cuentas(s, ana.id)).toEqual({ saldo: 2_000, apartado: 0, divoox: 0 });
      // La misma carga, con un acuerdo nuevo, aparta otra vez.
      const otro = await contratar(s, ana);
      expect(otro.acuerdo).not.toBe(acuerdo);
      expect(await cuentas(s, ana.id)).toEqual({ saldo: 1_400, apartado: 600, divoox: 0 });
    },
  );

  it('entregado y en revisión: sigue apartada; al resolver se cobra en el acto, sin esperar otro acuerdo', async () => {
    for (const via of ['problema', 'disputa'] as const) {
      const { s, ana } = await conSaldo();
      const { acuerdo } = await contratar(s, ana);
      if (via === 'problema')
        await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/problema`, {
          texto: 'El camión llegó con la carga mojada.',
        });
      else await equipo(s, acuerdo, 'disputa', { enDisputa: true, motivo: 'Dos versiones' });
      for (const n of ['recogida', 'en-viaje', 'entregado']) await paso(ana, acuerdo, n);
      await envejecer(s);
      await pasada(s);
      expect(await cuentas(s, ana.id)).toEqual({ saldo: 1_400, apartado: 600, divoox: 0 });
      if (via === 'problema') await equipo(s, acuerdo, 'problema-resuelto', { nota: 'Se arregló' });
      else await equipo(s, acuerdo, 'disputa', { enDisputa: false, motivo: 'Se arregló' });
      expect(await cuentas(s, ana.id)).toEqual({ saldo: 1_400, apartado: 0, divoox: 600 });
    }
  });

  it('el equipo resuelve sin cobro: la reserva vuelve, y ni «Entregado» ni la pasada la cobran después', async () => {
    const { s, ana } = await conSaldo();
    const { acuerdo } = await contratar(s, ana);
    await equipo(s, acuerdo, 'disputa', { enDisputa: true, motivo: 'La entrega no ocurrió' });
    for (let i = 0; i < 2; i++)
      expect((await equipo(s, acuerdo, 'sin-comision', { motivo: 'No ocurrió' })).estado).toBe(200);
    const vuelta = { saldo: 2_000, apartado: 0, divoox: 0 };
    expect(await cuentas(s, ana.id)).toEqual(vuelta);
    for (const n of ['recogida', 'en-viaje', 'entregado']) await paso(ana, acuerdo, n);
    await equipo(s, acuerdo, 'disputa', { enDisputa: false, motivo: 'Cerrado' });
    await envejecer(s);
    await pasada(s);
    expect(await cuentas(s, ana.id)).toEqual(vuelta);
  });
});

describe('C-CAMIONES-RESERVA-COMISION: nada queda apartado para siempre', () => {
  const caido = async (s: Escena, sufijo: string) =>
    sql(
      s,
      `CREATE TRIGGER libro_caido BEFORE INSERT ON libro WHEN NEW.referencia LIKE '%${sufijo}'
         BEGIN SELECT RAISE(ABORT, 'base ocupada'); END`,
    );
  const levantar = (s: Escena) => sql(s, 'DROP TRIGGER libro_caido');

  it('si el cobro se corta al entregar, la pasada lo termina; no hay deuda ni freno para otro acuerdo', async () => {
    const { s, ana } = await conSaldo();
    const { acuerdo } = await contratar(s, ana);
    for (const n of ['recogida', 'en-viaje']) await paso(ana, acuerdo, n);
    await caido(s, ':cobrada:reservado');
    const callado = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const r = await paso(ana, acuerdo, 'entregado');
    callado.mockRestore();
    expect(r.estado).toBe(200);
    // Lo que se dice es lo que es: apartada, todavía no cobrada.
    expect(r.datos.acuerdo).toMatchObject({ paso: 'entregado', comisionEstado: 'apartada' });
    expect(await cuentas(s, ana.id)).toEqual({ saldo: 1_400, apartado: 600, divoox: 0 });
    await levantar(s);
    expect((await proponer(s, ana)).estado).toBe(201);
    await envejecer(s);
    await pasada(s);
    expect(await cuentas(s, ana.id)).toEqual({ saldo: 1_400, apartado: 0, divoox: 600 });
    expect(await fila(s, acuerdo)).toMatchObject({
      comision_estado: 'cobrada',
      comision_cobrada: 600,
    });
  });

  it('si la devolución se corta al cancelar, el flete queda cancelado y la pasada la termina', async () => {
    const { s, ana } = await conSaldo();
    const { acuerdo } = await contratar(s, ana);
    await caido(s, ':devuelta:reservado');
    const callado = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect((await paso(ana, acuerdo, 'cancelar')).estado).toBe(200);
    callado.mockRestore();
    expect((await cuentas(s, ana.id)).apartado).toBe(600);
    await levantar(s);
    // Recién apartada no se toca: puede ser un «Aceptar» que va por la mitad.
    await pasada(s);
    expect((await cuentas(s, ana.id)).apartado).toBe(600);
    await sql(s, 'DROP TRIGGER IF EXISTS libro_inmutable_update');
    await envejecerLibro(s);
    await pasada(s);
    expect(await cuentas(s, ana.id)).toEqual({ saldo: 2_000, apartado: 0, divoox: 0 });
  });

  it('siete días después del día acordado sin recoger: se cierra solo, vuelve la comisión y se avisa a los dos', async () => {
    const { s, ana } = await conSaldo();
    const { acuerdo } = await contratar(s, ana);
    const hace = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString().slice(0, 10);
    await sql(s, 'UPDATE camiones_acuerdos SET dia = ?', AYER);
    await pasada(s);
    expect((await fila(s, acuerdo))?.estado).toBe('aceptado');
    await sql(s, 'UPDATE camiones_acuerdos SET dia = ?', hace(9));
    await equipo(s, acuerdo, 'disputa', { enDisputa: true, motivo: 'Lo está viendo el equipo' });
    await pasada(s);
    expect((await fila(s, acuerdo))?.estado).toBe('aceptado');
    await equipo(s, acuerdo, 'disputa', { enDisputa: false, motivo: 'Listo' });
    // Nunca se cierra sin avisar antes a los dos, aunque ya pasaran los siete días.
    await pasada(s);
    await pasada(s);
    expect((await fila(s, acuerdo))?.estado).toBe('aceptado');
    await sql(s, "UPDATE camiones_acuerdos SET cierre_avisado_en = datetime('now', '-23 hours')");
    await pasada(s);
    await pasada(s);
    expect((await fila(s, acuerdo))?.estado).toBe('cancelado');
    expect(await cuentas(s, ana.id)).toEqual({ saldo: 2_000, apartado: 0, divoox: 0 });
    for (const id of [s.cliente.id, ana.id]) {
      const { results } = await s.m.DB.prepare(
        "SELECT cuerpo_es FROM avisos_enviados WHERE usuario_id = ? AND titulo_es = 'Cerramos tu flete'",
      )
        .bind(id)
        .all<{ cuerpo_es: string }>();
      expect(results).toHaveLength(1);
      // C-CAMIONES-AVISO-DICE-DONDE: ya no está en «Mis fletes», así que no lo manda allá.
      expect(results[0]?.cuerpo_es).not.toContain('Mis fletes');
    }
  });

  it('el día antes de cerrarse se les avisa a los dos, una sola vez, y recogerlo lo evita', async () => {
    const { s, ana } = await conSaldo();
    const { acuerdo } = await contratar(s, ana);
    const avisos = async (id: string) =>
      (
        await s.m.DB.prepare(
          "SELECT cuerpo_es FROM avisos_enviados WHERE usuario_id = ? AND titulo_es = 'Mañana se cierra tu flete'",
        )
          .bind(id)
          .all<{ cuerpo_es: string }>()
      ).results;
    await sql(s, "UPDATE camiones_acuerdos SET dia = date('now', '-6 days')");
    await pasada(s);
    expect(await avisos(ana.id)).toHaveLength(0);
    await sql(s, "UPDATE camiones_acuerdos SET dia = date('now', '-7 days')");
    // De noche allá no: ni a las nueve de la noche de ayer (en UTC ya es hoy) ni a las cinco de la mañana.
    const aLas = (horas: number) => new Date(MEDIODIA.getTime() + horas * 3_600_000);
    await pasada(s, aLas(-15));
    await pasada(s, aLas(-7));
    expect(await avisos(ana.id)).toHaveLength(0);
    await pasada(s);
    await pasada(s);
    expect(await avisos(ana.id)).toHaveLength(1);
    expect(await avisos(s.cliente.id)).toHaveLength(1);
    expect((await avisos(ana.id))[0]?.cuerpo_es).toContain('márcala como recogida');
    expect((await fila(s, acuerdo))?.estado).toBe('aceptado');
    await paso(ana, acuerdo, 'recogida');
    await sql(
      s,
      "UPDATE camiones_acuerdos SET dia = date('now', '-9 days'), cierre_avisado_en = datetime('now', '-2 days')",
    );
    await pasada(s);
    expect(await fila(s, acuerdo)).toMatchObject({ estado: 'aceptado', paso: 'recogida' });
  });

  it('avisado y luego en disputa: al resolverla se avisa de nuevo antes de cerrar', async () => {
    const { s, ana } = await conSaldo();
    const { acuerdo } = await contratar(s, ana);
    await sql(s, "UPDATE camiones_acuerdos SET dia = date('now', '-7 days')");
    await pasada(s);
    await equipo(s, acuerdo, 'disputa', { enDisputa: true, motivo: 'Lo está viendo el equipo' });
    await sql(
      s,
      "UPDATE camiones_acuerdos SET dia = date('now', '-20 days'), cierre_avisado_en = datetime('now', '-12 days')",
    );
    await pasada(s);
    await equipo(s, acuerdo, 'disputa', { enDisputa: false, motivo: 'Listo' });
    await pasada(s);
    expect((await fila(s, acuerdo))?.estado).toBe('aceptado');
  });

  it('el que se cerró solo queda señalado en la lista del equipo, con cuántos lleva ese conductor', async () => {
    const { s, ana } = await conSaldo();
    const { acuerdo } = await contratar(s, ana);
    await sql(
      s,
      "UPDATE camiones_acuerdos SET dia = date('now', '-9 days'), cierre_avisado_en = datetime('now', '-1 day')",
    );
    await pasada(s);
    // Uno que canceló una persona no se confunde con el que se cerró solo.
    const otro = await contratar(s, ana);
    await paso(ana, otro.acuerdo, 'cancelar');
    await sql(
      s,
      "UPDATE camiones_acuerdos SET actualizado_en = datetime('now', '-3 days'), creado_en = datetime('now', '-9 days') WHERE id = ?",
      acuerdo,
    );
    const { datos } = await s.equipo('GET', '/datos/admin/camiones');
    const lista = datos.acuerdos as { id: string; cerradoSolo: boolean; cerradosSolos: number }[];
    // Sale antes que el cancelado después: espera que alguien pregunte si el flete se hizo.
    expect(lista[0]).toMatchObject({ id: acuerdo, cerradoSolo: true, cerradosSolos: 1 });
    expect(lista[1]).toMatchObject({ id: otro.acuerdo, cerradoSolo: false, cerradosSolos: 1 });
  });

  it('ya recogido y sin marcar la entrega: ni se cobra ni se libera solo', async () => {
    const { s, ana } = await conSaldo();
    const { acuerdo } = await contratar(s, ana);
    await paso(ana, acuerdo, 'recogida');
    await sql(s, "UPDATE camiones_acuerdos SET dia = date('now', '-30 days')");
    await envejecer(s);
    await pasada(s);
    expect(await cuentas(s, ana.id)).toEqual({ saldo: 1_400, apartado: 600, divoox: 0 });
    expect((await fila(s, acuerdo))?.estado).toBe('aceptado');
  });
});

/** El libro solo agrega: para envejecer una reserva se quitan un momento los guardas de la base de prueba. */
async function envejecerLibro(s: Escena) {
  const { results } = await s.m.DB.prepare(
    "SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'libro'",
  ).all<{ name: string; sql: string }>();
  for (const t of results) await sql(s, `DROP TRIGGER ${t.name}`);
  await sql(
    s,
    "UPDATE libro SET creado_en = datetime('now', '-3 hours') WHERE bolsillo = 'reservado'",
  );
  for (const t of results) await sql(s, t.sql);
}

describe('C-CAMIONES-RESERVA-COMISION: un flete no se confunde con un viaje', () => {
  it('la reserva de un flete vivo no enciende la salud de viajes ni entra en su reparación', async () => {
    const { s, ana } = await conSaldo();
    await contratar(s, ana);
    await envejecerLibro(s);
    expect(await candidatasColgadas(s.m.DB, '2020-01-01 00:00:00')).toEqual([]);
    await sql(
      s,
      "INSERT OR REPLACE INTO config (clave, valor) VALUES ('corte_reservas_colgadas', '2026-12-16 00:00:00')",
    );
    expect(await saludReservasColgadas(s.m.DB)).toBe('ok');
    expect(await saludViajes(s.m.DB)).toBe('ok');
  });

  it('la referencia de un viaje no cambia ni una letra', async () => {
    const { s, ana } = await conSaldo();
    await reservarComisionViaje(s.m.DB, {
      servicio: 'car',
      pais: 'VE',
      ciudad: CCS.id,
      moneda: 'USD',
      operacionId: 'viaje-1',
      conductorId: ana.id,
      valor: 1_000,
    });
    const { results } = await s.m.DB.prepare(
      "SELECT referencia FROM libro WHERE referencia LIKE 'reserva_%' ORDER BY referencia",
    ).all<{ referencia: string }>();
    expect(results.map((r) => r.referencia)).toEqual([
      `reserva_viaje:viaje-1:${ana.id}:prepago`,
      `reserva_viaje:viaje-1:${ana.id}:reservado`,
    ]);
    expect((await reservaDeViaje(s.m.DB, 'viaje-1', ana.id)).monto).toBe(150);
  });

  it('ningún texto cuenta la regla vieja: se aparta al aceptar, se cobra al entregar y no queda pendiente', () => {
    const leer = (r: string) => readFileSync(join(__dirname, '../../../..', r), 'utf8');
    const driver = leer('apps/repartidor/src/camiones/textos.ts');
    expect(driver).toMatch(/comisionNota:\s*'Se aparta de tu saldo cuando el cliente acepta/);
    expect(driver).toMatch(/comisionNota:\s*'Held from your balance when the customer accepts/);
    for (const r of [
      'apps/servidor/src/ayudaInterna/camiones.ts',
      'apps/panel/src/sitio/docs/camiones.ts',
    ]) {
      const f = leer(r);
      expect(f).toMatch(/se aparta/);
      expect(f).toMatch(/is held/);
      expect(f).not.toMatch(/queda pendiente y|stays pending|próximo acuerdo|next deal/);
    }
  });

  it('si la base falla al aceptar, no se le dice al cliente que la carga ya tiene camión, y nada queda apartado', async () => {
    const s = await escena();
    await s.encender();
    await s.comision(1500);
    const ana = await s.camionero('Ana Camionera', 5_000);
    const p = await proponer(s, ana);
    await s.m.DB.prepare(
      "CREATE TRIGGER falla_aceptar BEFORE UPDATE OF estado ON camiones_acuerdos WHEN NEW.estado = 'aceptado' BEGIN SELECT RAISE(ABORT, 'base ocupada'); END",
    ).run();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const r = await s.yo('POST', `/datos/camiones/acuerdos/${p.datos.acuerdo.id}/aceptar`);
    expect(r.estado).toBe(500);
    expect(JSON.stringify(r.datos)).not.toMatch(/camión contratado|booked/);
    expect(await s.saldo(ana.id)).toBe(5_000);
    await s.m.DB.prepare('DROP TRIGGER falla_aceptar').run();
    expect(
      (await s.yo('POST', `/datos/camiones/acuerdos/${p.datos.acuerdo.id}/aceptar`)).estado,
    ).toBe(200);
  });

  it('un cierre automático que falla queda en el registro de errores del equipo', async () => {
    const s = await escena();
    await s.encender();
    await s.comision(1500);
    const ana = await s.camionero('Ana Camionera', 5_000);
    const { acuerdo } = await contratar(s, ana);
    await s.m.DB.prepare(
      "UPDATE camiones_acuerdos SET dia = date('now', '-9 days'), cierre_avisado_en = datetime('now', '-1 day') WHERE id = ?",
    )
      .bind(acuerdo)
      .run();
    await s.m.DB.prepare(
      "CREATE TRIGGER falla_cerrar BEFORE UPDATE OF estado ON camiones_acuerdos WHEN NEW.estado = 'cancelado' BEGIN SELECT RAISE(ABORT, 'base ocupada'); END",
    ).run();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await pasada(s);
    const e = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM errores_servidor WHERE ruta = '/camiones · cerrar-sin-recoger'",
    ).first<{ n: number }>();
    expect(e?.n).toBe(1);
  });

  it('una devolución que llega tarde no le quita lo apartado a un flete ya contratado', async () => {
    const { s, ana } = await conSaldo();
    const { acuerdo } = await contratar(s, ana);
    expect(await cuentas(s, ana.id)).toMatchObject({ apartado: 600 });
    // La pasada lo había elegido cuando todavía era una propuesta; el cliente aceptó en medio.
    const a = { id: acuerdo, conductor_id: ana.id };
    expect(await liberarComision(s.m.DB, a, 'camion_reparada')).toBe(0);
    expect(await cuentas(s, ana.id)).toMatchObject({ apartado: 600 });
  });

  /** Un flete contratado que se quedó sin nada apartado (no debería pasar). */
  async function sinApartar(s: Escena, c: Camionero) {
    const { acuerdo } = await contratar(s, c);
    await sql(s, "UPDATE camiones_acuerdos SET estado = 'cancelado' WHERE id = ?", acuerdo);
    await liberarComision(s.m.DB, { id: acuerdo, conductor_id: c.id }, 'prueba');
    await sql(s, "UPDATE camiones_acuerdos SET estado = 'aceptado' WHERE id = ?", acuerdo);
    return acuerdo;
  }
  const entregar = async (c: Camionero, id: string) => {
    for (const p of ['recogida', 'en-viaje', 'entregado']) await paso(c, id, p);
  };

  it('sin nada apartado y sin comisión vigente, nunca queda marcada como cobrada', async () => {
    const { s, ana } = await conSaldo();
    const acuerdo = await sinApartar(s, ana);
    await sql(s, 'UPDATE politicas_financieras SET activa = 0');
    await entregar(ana, acuerdo);
    expect(await fila(s, acuerdo)).toMatchObject({
      paso: 'entregado',
      comision_estado: 'sin_cobro',
      comision_cobrada: 0,
    });
    expect(await cuentas(s, ana.id)).toMatchObject({ apartado: 0, divoox: 0 });
    // Y el equipo se entera: la pasada ya no vuelve a mirarlo.
    const e = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM errores_servidor WHERE ruta = '/camiones · comision-de-flete'",
    ).first<{ n: number }>();
    expect(e?.n).toBe(1);
  });

  it('sin nada apartado y sin saldo, ni Driver ni el panel dicen «apartada»', async () => {
    const { s, ana } = await conSaldo();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const acuerdo = await sinApartar(s, ana);
    const otra = await contratar(s, ana, 12_000);
    expect(otra.acuerdo).toBeTruthy();
    await entregar(ana, acuerdo);
    expect(await fila(s, acuerdo)).toMatchObject({ paso: 'entregado', comision_cobrada: 0 });
    const panel = (await s.equipo('GET', '/datos/admin/camiones')).datos.acuerdos as {
      id: string;
      comisionEstado: string;
    }[];
    expect(panel.find((a) => a.id === acuerdo)?.comisionEstado).toBe('sin_cobro');
    expect(panel.find((a) => a.id === otra.acuerdo)?.comisionEstado).toBe('apartada');
  });

  it('si un paso de la pasada falla, los demás corren igual y el equipo lo ve', async () => {
    const { s, ana } = await conSaldo();
    const { acuerdo } = await contratar(s, ana);
    await sql(
      s,
      "UPDATE camiones_acuerdos SET estado = 'cancelado', actualizado_en = datetime('now', '-30 minutes') WHERE id = ?",
      acuerdo,
    );
    await sql(s, "UPDATE camiones_cargas SET dia = ?, estado = 'abierta'", AYER);
    await s.m.DB.prepare(
      "CREATE TRIGGER falla_vencida BEFORE UPDATE OF vencida_avisada_en ON camiones_cargas BEGIN SELECT RAISE(ABORT, 'base ocupada'); END",
    ).run();
    // Lo apartado tiene más de diez minutos (el libro solo agrega: se mueve el reloj, no la fila).
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await s.m.DB.prepare('DROP TRIGGER IF EXISTS libro_inmutable_update').run();
    await sql(s, "UPDATE libro SET creado_en = datetime('now', '-30 minutes')");
    await pasada(s);
    expect(await cuentas(s, ana.id)).toMatchObject({ saldo: 2_000, apartado: 0 });
    const e = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM errores_servidor WHERE ruta LIKE '/camiones%'",
    ).first<{ n: number }>();
    expect(e?.n).toBe(1);
  });
});
