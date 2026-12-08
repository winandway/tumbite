import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';
import { cuentasSinRegalo, entregarRegaloTodas } from './regaloTodas';
import { acreditarBienvenida } from './saldoRegalos';
import { regaloDeBienvenidaHoy } from './camila/cerebro';
import {
  MOTIVO_REGALO_ARRANQUE,
  bonoBienvenidaDe,
  cargarSaldoConductor,
  darRegaloConductorNuevo,
  guardarRegaloConductorNuevo,
} from './saldoConductores';
import { CLAVES_FIN_BONO, CLAVE_GRACIA_BONO, corteBono, motivoFinBono } from './finBono';

/**
 * C-FIN-BONO-12DIC (6 dic 2026, orden de Richard por Gerencia: «a partir del día 12… ya nosotros no
 * vamos a regalar $5»). Desde el 12 dic 2026 a las 00:00 de Venezuela (04:00 UTC), ninguna cuenta NUEVA
 * recibe el regalo de bienvenida, por ningún camino. Lo prometido a las de antes se respeta (con el
 * plazo de gracia que decida Richard).
 */
const ANTES = '2026-12-12 03:59:59';
const DESPUES = '2026-12-12 04:00:01';

/** Un mundo con la fecha de fin de FÁBRICA (el mundo de pruebas la mueve lejos para las demás). */
function mundoConCorte() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  void m.DB.prepare('DELETE FROM config WHERE clave = ?').bind(CLAVES_FIN_BONO.clientes).run();
  return m;
}

async function conRegaloTodas() {
  const m = mundoConCorte();
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.DB.prepare(
    "INSERT OR REPLACE INTO config (clave, valor) VALUES ('regalo_todas_las_cuentas', ?)",
  )
    .bind(JSON.stringify({ activo: true, monto: 500, presupuesto: 100000 }))
    .run();
  return { m, admin };
}

async function cliente(m: ReturnType<typeof mundo>, nombre: string, creado: string, tel: string) {
  const c = await m.cuenta('cliente', nombre);
  await m.DB.prepare(
    "UPDATE usuarios SET creado_en = ?, es_prueba = 0, telefono = ?, telefono_verificado_en = datetime('now') WHERE id = ?",
  )
    .bind(creado, tel, c.id)
    .run();
  return c;
}

describe('C-FIN-BONO-12DIC · el regalo de bienvenida termina el 12 dic a las 00:00 de Venezuela', () => {
  it('cliente: un segundo antes lo recibe; un segundo después no', async () => {
    const { m } = await conRegaloTodas();
    const antes = await cliente(m, 'Ana Antes', ANTES, '+584141110001');
    const despues = await cliente(m, 'Luis Despues', DESPUES, '+584141110002');
    expect(await entregarRegaloTodas(undefined, m.DB, antes.id)).toBe(500);
    expect(await entregarRegaloTodas(undefined, m.DB, despues.id)).toBe(0);
    const lotes = await m.DB.prepare(
      "SELECT cliente_id FROM saldo_cliente_lotes WHERE origen = 'bienvenida'",
    ).all<{ cliente_id: string }>();
    expect(lotes.results.map((l) => l.cliente_id)).toEqual([antes.id]);
  });

  it('conductor: cortar a los clientes NO toca a los conductores; con su propia fecha, ni solo ni a mano', async () => {
    const m = mundoConCorte();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const c0 = await m.cuenta('cliente', 'Pasajero de ejemplo');
    expect((await abrirCaracas({ m, admin, cliente: c0 })).estado).toBe(201);
    await guardarRegaloConductorNuevo(m.DB, {
      zonaId: CCS.id,
      monto: 500,
      presupuesto: 100000,
      activo: true,
      autorId: admin.id,
    });
    // El regalo de la ciudad nació antes que las dos cuentas.
    await m.DB.prepare(
      "UPDATE regalo_conductor_nuevo SET encendido_en = '2026-12-01 00:00:00', actualizado_en = '2026-12-01 00:00:00'",
    ).run();
    const conductor = async (nombre: string, creado: string) => {
      const r = await m.cuenta('repartidor', nombre);
      await m.DB.prepare('UPDATE repartidores SET zona_id = ? WHERE usuario_id = ?')
        .bind(CCS.id, r.id)
        .run();
      await m.DB.prepare(
        'UPDATE usuarios SET zona_id = ?, es_prueba = 0, creado_en = ? WHERE id = ?',
      )
        .bind(CCS.id, creado, r.id)
        .run();
      return r;
    };
    // Gerencia (6 dic): el de conductores sigue mientras Richard no decida. Sin fecha propia, el
    // conductor creado después del corte de los clientes lo recibe igual.
    const sigue = await conductor('Ana Sigue', DESPUES);
    expect(await darRegaloConductorNuevo(m.DB, sigue.id)).toBe(500);
    expect(await bonoBienvenidaDe(m.DB, sigue.id)).toMatchObject({ estado: 'entregado' });
    // Cuando Richard decida, se pone su fecha y listo (sin publicar).
    await m.DB.prepare('INSERT OR REPLACE INTO config (clave, valor) VALUES (?, ?)')
      .bind(CLAVES_FIN_BONO.conductores, '2026-12-12 04:00:00')
      .run();
    const antes = await conductor('Elena Antes', ANTES);
    const despues = await conductor('Mario Despues', DESPUES);
    expect(await darRegaloConductorNuevo(m.DB, antes.id)).toBe(500);
    expect(await darRegaloConductorNuevo(m.DB, despues.id)).toBe(0);
    expect(await darRegaloConductorNuevo(m.DB, despues.id, undefined, { manual: true })).toBe(0);
    await expect(
      cargarSaldoConductor(m.DB, {
        conductorId: despues.id,
        monto: 500,
        motivo: MOTIVO_REGALO_ARRANQUE,
        comprobante: '',
        autorId: admin.id,
      }),
    ).rejects.toThrow(/regalo de bienvenida ya terminó/);
    expect(await bonoBienvenidaDe(m.DB, despues.id)).toMatchObject({
      estado: 'sin_derecho',
      motivo: 'bono_terminado',
    });
  });

  it('el tablero de Clientes dice «terminado», no «pendiente», para la cuenta de después', async () => {
    const { m, admin } = await conRegaloTodas();
    const c = await m.cuenta('cliente', 'Sara Despues');
    await m.DB.prepare('UPDATE usuarios SET creado_en = ?, es_prueba = 0 WHERE id = ?')
      .bind(DESPUES, c.id)
      .run();
    const ficha = await m.llamar('GET', `/datos/admin/clientes/${c.id}`, undefined, admin.token);
    expect(ficha.datos.cliente.bono).toMatchObject({
      estado: 'sin_derecho',
      motivo: 'bono_terminado',
    });
  });

  it('lo prometido se respeta hasta el plazo de gracia; vencido, tampoco llega', async () => {
    const { m } = await conRegaloTodas();
    const antes = await cliente(m, 'Pedro Antes', ANTES, '+584141110003');
    await m.DB.prepare('INSERT OR REPLACE INTO config (clave, valor) VALUES (?, ?)')
      .bind(CLAVE_GRACIA_BONO, '2026-12-19 04:00:00')
      .run();
    const corte = await corteBono(m.DB, 'clientes');
    expect(corte).toEqual({ fin: '2026-12-12 04:00:00', gracia: '2026-12-19 04:00:00' });
    expect(motivoFinBono(ANTES, corte, new Date('2026-12-15T12:00:00Z'))).toBeNull();
    expect(motivoFinBono(ANTES, corte, new Date('2026-12-20T12:00:00Z'))).toBe('plazo_vencido');
    expect(
      motivoFinBono(DESPUES, { ...corte, gracia: null }, new Date('2026-12-12T05:00:00Z')),
    ).toBe('bono_terminado');
    // Con el plazo ya pasado (en el reloj real de la prueba, después del 19 dic no llegaría).
    await m.DB.prepare('UPDATE config SET valor = ? WHERE clave = ?')
      .bind('2020-01-01 00:00:00', CLAVE_GRACIA_BONO)
      .run();
    expect(await entregarRegaloTodas(undefined, m.DB, antes.id)).toBe(0);
  });

  it('el regalo de bienvenida de la ciudad tampoco llega después del corte', async () => {
    const { m } = await conRegaloTodas();
    const despues = await cliente(m, 'Rosa Despues', DESPUES, '+584141110004');
    expect(
      await acreditarBienvenida(undefined, m.DB, {
        clienteId: despues.id,
        zonaId: CCS.id,
        aparato: null,
      }),
    ).toBe('bono_terminado');
  });

  it('Camila lo dice según la hora: antes, que termina el 12; después, que terminó', () => {
    expect(regaloDeBienvenidaHoy(new Date('2026-12-12T03:59:59Z'))).toMatch(
      /hasta el 12 de diciembre/,
    );
    expect(regaloDeBienvenidaHoy(new Date('2026-12-12T04:00:01Z'))).toMatch(
      /TERMINÓ el 12 de diciembre/,
    );
  });

  it('la configuración: clientes con el 12 dic de fábrica; conductores y comercios sin corte', async () => {
    const m = mundoConCorte();
    expect(await corteBono(m.DB, 'clientes')).toEqual({ fin: '2026-12-12 04:00:00', gracia: null });
    expect(await corteBono(m.DB, 'conductores')).toEqual({ fin: null, gracia: null });
    expect(await corteBono(m.DB, 'comercios')).toEqual({ fin: null, gracia: null });
    // Un valor vacío en clientes apaga el corte (por si Richard lo pospone).
    await m.DB.prepare('INSERT OR REPLACE INTO config (clave, valor) VALUES (?, ?)')
      .bind(CLAVES_FIN_BONO.clientes, '')
      .run();
    expect((await corteBono(m.DB, 'clientes')).fin).toBeNull();
  });

  it('la lista del reloj deja fuera al cliente de después del corte, pero no al conductor', async () => {
    const { m } = await conRegaloTodas();
    const cli = await cliente(m, 'Rita Despues', DESPUES, '+584141110005');
    const cond = await m.cuenta('repartidor', 'Juan Despues');
    await m.DB.prepare('UPDATE usuarios SET creado_en = ?, es_prueba = 0 WHERE id = ?')
      .bind(DESPUES, cond.id)
      .run();
    const lista = await cuentasSinRegalo(m.DB, 500, true);
    expect(lista).toContain(cond.id);
    expect(lista).not.toContain(cli.id);
  });
});
