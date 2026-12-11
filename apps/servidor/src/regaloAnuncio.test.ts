import { describe, expect, it } from 'vitest';
import { regaloDeBienvenidaHoy } from './camila/cerebro';
import { bienvenidasAbiertas } from './bienvenidaZona';
import { CLAVES_FIN_BONO } from './finBono';
import { mundo } from './pruebas/ayuda';
import { acreditarBienvenida, bienvenidasPendientesConCiudad } from './saldoRegalos';

/**
 * C-REGALO-ANUNCIO-VIVO (10 dic 2026, Richard por Gerencia: «2 US$ en Valencia y Maracay, y nada en las
 * demás»). La web, las condiciones y Camila anuncian lo que las reglas tienen encendido, nunca un monto
 * escrito a mano. Todos los países.
 */
const VAL = 'VE-CAR-VALENCIA';
const MAR = 'VE-ARA-MARACAY';
const VIG = 'VE-MER-ELVIGIA';

/** Como quedó producción el 10 dic: sin corte general, Valencia y Maracay a 2 US$, El Vigía apagada. */
async function comoHoy() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  for (const [id, nombre, encendida] of [
    [VAL, 'Valencia', 1],
    [MAR, 'Maracay', 1],
    [VIG, 'El Vigía', 0],
  ] as const) {
    await m.DB.prepare(
      "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES (?, ?, 'VE', 'USD', 'America/Caracas', 10, -68, 20, 1)",
    )
      .bind(id, nombre)
      .run();
    await m.DB.prepare('UPDATE zonas SET nombre = ? WHERE id = ?').bind(nombre, id).run();
    await m.DB.prepare("DELETE FROM saldo_reglas_regalo WHERE tipo = 'bienvenida' AND zona_id = ?")
      .bind(id)
      .run();
    await m.DB.prepare(
      "INSERT INTO saldo_reglas_regalo (id, tipo, zona_id, monto, moneda, vigencia_dias, encendida, presupuesto, tope_diario) VALUES (?, 'bienvenida', ?, 200, 'USD', 30, ?, 100000, 100000)",
    )
      .bind(`bienvenida:${id}`, id, encendida)
      .run();
  }
  await m.DB.prepare("INSERT OR REPLACE INTO config (clave, valor) VALUES (?, '')")
    .bind(CLAVES_FIN_BONO.clientes)
    .run();
  return m;
}

async function nuevo(m: ReturnType<typeof mundo>, zona: string, tel: string) {
  const c = await m.cuenta('cliente', 'Soporte Prueba');
  await m.DB.prepare(
    "UPDATE usuarios SET es_prueba = 0, zona_id = ?, telefono = ?, telefono_canonico = ?, telefono_verificado_en = datetime('now') WHERE id = ?",
  )
    .bind(zona, `+${tel}`, tel, c.id)
    .run();
  await acreditarBienvenida(undefined, m.DB, { clienteId: c.id, zonaId: zona, aparato: tel });
  const s = await m.DB.prepare(
    "SELECT COALESCE(SUM(monto_inicial), 0) AS s FROM saldo_cliente_lotes WHERE cliente_id = ? AND origen = 'bienvenida'",
  )
    .bind(c.id)
    .first<{ s: number }>();
  return Number(s?.s ?? 0);
}

describe('C-REGALO-ANUNCIO-VIVO · se anuncia lo que está encendido', () => {
  it('la web anuncia 2 US$ en Maracay y Valencia, 500 personas, y la campaña de 5 US$ queda terminada', async () => {
    const m = await comoHoy();
    const pub = await m.llamar('GET', '/datos/publico');
    expect(pub.datos.bienvenidaCiudades).toEqual([
      { ciudad: 'Maracay', monto: 200, moneda: 'USD', personas: 500, vigenciaDias: 30 },
      { ciudad: 'Valencia', monto: 200, moneda: 'USD', personas: 500, vigenciaDias: 30 },
    ]);
    expect(pub.datos.bonoBienvenida.vigente).toBe(false);
    // La fecha va en el pasado: la portada y los videos de 5 US$ no salen, hoy ni el 12.
    expect(pub.datos.bonoBienvenida.fin < '2026-12-10 00:00:00').toBe(true);
  });

  it('un cliente nuevo de Valencia o Maracay recibe 2 US$; uno de El Vigía, nada', async () => {
    const m = await comoHoy();
    expect(await nuevo(m, VAL, '584140000001')).toBe(200);
    expect(await nuevo(m, MAR, '584140000002')).toBe(200);
    expect(await nuevo(m, VIG, '584140000003')).toBe(0);
  });

  it('Camila dice 2 US$ solo en esas dos ciudades, también después del 12 de diciembre', async () => {
    const m = await comoHoy();
    const texto = regaloDeBienvenidaHoy(
      new Date('2026-12-15T12:00:00Z'),
      null,
      await bienvenidasAbiertas(m.DB),
    );
    expect(texto).toMatch(/en Maracay, las primeras 500 cuentas nuevas reciben .*2/);
    expect(texto).toMatch(/en Valencia/);
    expect(texto).toMatch(/Solo en esas ciudades/);
    expect(texto).not.toMatch(/El Vigía/);
    expect(regaloDeBienvenidaHoy(new Date(), null, [])).toMatch(/ninguna ciudad/);
  });

  it('con el cupo lleno o la regla apagada, no se anuncia en ninguna parte', async () => {
    const m = await comoHoy();
    await m.DB.prepare('UPDATE saldo_reglas_regalo SET presupuesto = 200 WHERE zona_id = ?')
      .bind(VAL)
      .run();
    expect(await nuevo(m, VAL, '584140000004')).toBe(200);
    await m.DB.prepare('UPDATE saldo_reglas_regalo SET encendida = 0 WHERE zona_id = ?')
      .bind(MAR)
      .run();
    const pub = await m.llamar('GET', '/datos/publico');
    expect(pub.datos.bienvenidaCiudades).toEqual([]);
    // Sin corte y sin nada encendido, los 5 US$ tampoco reviven.
    expect(pub.datos.bonoBienvenida.vigente).toBe(false);
  });
});

describe('C-REGALO-RESCATE-8DIC · quien confirmó con el corte puesto lo recibe solo, una vez', () => {
  async function creado(m: ReturnType<typeof mundo>, zona: string, tel: string, cuando: string) {
    const c = await m.cuenta('cliente', 'Soporte Prueba');
    await m.DB.prepare(
      "UPDATE usuarios SET es_prueba = 0, zona_id = ?, telefono = ?, telefono_canonico = ?, telefono_verificado_en = datetime('now'), creado_en = ? WHERE id = ?",
    )
      .bind(zona, `+${tel}`, tel, cuando, c.id)
      .run();
    return c.id;
  }
  const dado = async (m: ReturnType<typeof mundo>, id: string) =>
    Number(
      (
        await m.DB.prepare(
          "SELECT COALESCE(SUM(monto_inicial), 0) AS s FROM saldo_cliente_lotes WHERE cliente_id = ? AND origen = 'bienvenida'",
        )
          .bind(id)
          .first<{ s: number }>()
      )?.s ?? 0,
    );

  it('el reloj se lo da a las de Valencia de esos días; a las de antes o de otra ciudad, no', async () => {
    const m = await comoHoy();
    const fuera = await creado(m, VAL, '584140000011', '2026-12-09 15:00:00');
    const vieja = await creado(m, VAL, '584140000012', '2026-12-07 15:00:00');
    const vigia = await creado(m, VIG, '584140000013', '2026-12-09 15:00:00');
    await bienvenidasPendientesConCiudad(undefined, m.DB);
    expect(await dado(m, fuera)).toBe(200);
    expect(await dado(m, vieja)).toBe(0);
    expect(await dado(m, vigia)).toBe(0);
    // Una sola vez: no vuelve a barrer cuentas en las vueltas siguientes.
    const despues = await creado(m, VAL, '584140000014', '2026-12-09 16:00:00');
    await bienvenidasPendientesConCiudad(undefined, m.DB);
    expect(await dado(m, fuera)).toBe(200);
    expect(await dado(m, despues)).toBe(0);
  });

  it('con el corte puesto no rescata ni se da por hecho', async () => {
    const m = await comoHoy();
    await m.DB.prepare('UPDATE config SET valor = ? WHERE clave = ?')
      .bind('2026-12-08 20:17:16', CLAVES_FIN_BONO.clientes)
      .run();
    const id = await creado(m, VAL, '584140000015', '2026-12-09 15:00:00');
    await bienvenidasPendientesConCiudad(undefined, m.DB);
    expect(await dado(m, id)).toBe(0);
    await m.DB.prepare("UPDATE config SET valor = '' WHERE clave = ?")
      .bind(CLAVES_FIN_BONO.clientes)
      .run();
    await bienvenidasPendientesConCiudad(undefined, m.DB);
    expect(await dado(m, id)).toBe(200);
  });
});
