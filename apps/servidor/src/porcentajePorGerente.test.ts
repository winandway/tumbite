import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { liquidarSemana } from './gerentesZona';
import { comisionBpDe } from './agentesCaja';

/**
 * C-PORCENTAJE-POR-GERENTE (9 dic 2026, Richard por Gerencia: «lo firmado manda») — todos los países.
 * Cada Gerente de Zona puede llevar sus propios porcentajes (equipo, saldo vendido y comercios). El que
 * no tiene, sigue con los de fábrica (o los de la clave global): a los demás no les cambia nada. Caso
 * real: el contrato de José da la MITAD de lo que cobra Divoox y nada aparte por el saldo que vende.
 */
const ZONA = 'VE-PRUEBA-PORCENTAJE';
const SEMANA = '2026-11-09';

async function dosGerentes() {
  const m = mundo({ ADMIN_CORREOS: 'dueno@ejemplo.com' }, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.DB.prepare(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, lat, lng, activa) VALUES (?, 'Zona Ejemplo', 'VE', 'USD', 8.6, -71.6, 1)",
  )
    .bind(ZONA)
    .run();
  const equipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  const nombrar = async (nombre: string, tel: string) => {
    const u = await m.cuenta('repartidor', nombre);
    await m.DB.prepare('UPDATE usuarios SET telefono = ?, telefono_canonico = ? WHERE id = ?')
      .bind(`+${tel}`, tel, u.id)
      .run();
    const r = await equipo('POST', '/datos/admin/gerentes-zona', { usuarioId: u.id, zonaId: ZONA });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const g = r.datos.gerente;
    await m.DB.prepare("UPDATE gerentes_zona SET inicio_en = '2026-11-02 00:00:00' WHERE id = ?")
      .bind(g.id)
      .run();
    const miembro = await m.cuenta('repartidor', `Conductor de ${nombre}`);
    await m.DB.prepare(
      "INSERT INTO miembros_equipo (usuario_id, equipo_id, creado_en) VALUES (?, ?, '2026-11-03 00:00:00')",
    )
      .bind(miembro.id, g.equipo.id)
      .run();
    await m.DB.prepare(
      "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, creado_en) VALUES (?, 'tumbite', 'comisiones', 'VE', 'USD', 1000, 'comision', ?, '2026-11-11 12:00:00')",
    )
      .bind(`l-${g.id}`, `reserva_viaje:op-${g.id}:${miembro.id}:cobrada:divoox`)
      .run();
    const agente = await m.DB.prepare('SELECT id FROM agentes WHERE usuario_id = ?')
      .bind(u.id)
      .first<{ id: string }>();
    return { g, usuarioId: u.id, agenteId: String(agente?.id ?? '') };
  };
  const jose = await nombrar('Jose Ejemplo', '584120000101');
  const otro = await nombrar('Otro Ejemplo', '584120000202');
  return { m, equipo, jose, otro };
}

const liq = (m: ReturnType<typeof mundo>, gerenteId: string) =>
  m.DB.prepare(
    'SELECT pct_saldo, pct_equipo, monto_equipo, total FROM gerente_liquidaciones WHERE gerente_id = ?',
  )
    .bind(gerenteId)
    .first();

describe('C-PORCENTAJE-POR-GERENTE: cada Gerente con sus porcentajes', () => {
  it('el Gerente con 50 % cobra la mitad de la comisión y nada aparte del saldo; el otro sigue igual', async () => {
    const { m, equipo, jose, otro } = await dosGerentes();
    const r = await equipo('PUT', `/datos/admin/gerentes-zona/${jose.g.id}/porcentajes`, {
      equipo: 50,
      saldo: 0,
      restaurantes: 50,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.gerente.porcentajes).toEqual({
      equipo: 50,
      saldo: 0,
      restaurantes: 50,
      propios: true,
    });

    await liquidarSemana(m.DB, SEMANA);
    expect(await liq(m, jose.g.id)).toEqual({
      pct_saldo: 0,
      pct_equipo: 50,
      monto_equipo: 500,
      total: 500,
    });
    expect(await liq(m, otro.g.id)).toEqual({
      pct_saldo: 10,
      pct_equipo: 15,
      monto_equipo: 150,
      total: 150,
    });
    // Su parte por viaje también va con su porcentaje.
    const parte = await m.DB.prepare(
      'SELECT pct, parte FROM gerente_partes_viaje WHERE gerente_id = ?',
    )
      .bind(jose.g.id)
      .first();
    expect(parte).toEqual({ pct: 50, parte: 500 });

    // La caja: el saldo que vende José ya no le da el 10 % aparte (no se le paga doble).
    expect(jose.agenteId).not.toBe('');
    expect(await comisionBpDe(m.DB, jose.agenteId)).toBe(0);
    expect(await comisionBpDe(m.DB, otro.agenteId)).toBe(1000);

    // Queda en la auditoría, con lo de antes y lo de ahora.
    const a = await m.DB.prepare(
      "SELECT objeto, antes_json, despues_json FROM auditoria_admin WHERE accion = 'gerente_porcentajes_propios'",
    ).first<{ objeto: string; antes_json: string | null; despues_json: string }>();
    expect(a?.objeto).toBe(jose.g.id);
    expect(JSON.parse(String(a?.despues_json))).toMatchObject({ equipo: 50, saldo: 0 });
  });

  it('lo ve en la ficha del superadmin y en «Mi equipo» de Driver con su porcentaje', async () => {
    const { m, equipo, jose, otro } = await dosGerentes();
    await equipo('PUT', `/datos/admin/gerentes-zona/${jose.g.id}/porcentajes`, {
      equipo: 50,
      saldo: 0,
      restaurantes: null,
    });
    const lista = (await equipo('GET', '/datos/admin/gerentes-zona')).datos;
    const deJose = lista.gerentes.find((x: { id: string }) => x.id === jose.g.id);
    const delOtro = lista.gerentes.find((x: { id: string }) => x.id === otro.g.id);
    expect(deJose.porcentajes).toEqual({ equipo: 50, saldo: 0, restaurantes: 0, propios: true });
    expect(delOtro.porcentajes).toEqual({ equipo: 15, saldo: 10, restaurantes: 0, propios: false });
    const { gerenteParaDriver } = await import('./gerentesZona');
    const d = await gerenteParaDriver(m.DB, jose.usuarioId, true);
    expect(d?.pctEquipo).toBe(50);
    expect(d?.pctSaldo).toBe(0);
    expect(d?.acuerdo.texto?.es).toContain('el 50 %');
  });

  it('borrar sus porcentajes lo devuelve a los de fábrica; un Director con los suyos no suma el extra', async () => {
    const { m, equipo, jose } = await dosGerentes();
    await equipo('PUT', `/datos/admin/gerentes-zona/${jose.g.id}/porcentajes`, {
      equipo: 50,
      saldo: 0,
      restaurantes: null,
    });
    await m.DB.prepare("UPDATE gerentes_zona SET cargo = 'director' WHERE id = ?")
      .bind(jose.g.id)
      .run();
    let v = (await equipo('GET', '/datos/admin/gerentes-zona')).datos.gerentes.find(
      (x: { id: string }) => x.id === jose.g.id,
    );
    expect(v.porcentajes.equipo).toBe(50);
    const r = await equipo('PUT', `/datos/admin/gerentes-zona/${jose.g.id}/porcentajes`, {
      equipo: null,
      saldo: null,
      restaurantes: null,
    });
    expect(r.estado).toBe(200);
    v = (await equipo('GET', '/datos/admin/gerentes-zona')).datos.gerentes.find(
      (x: { id: string }) => x.id === jose.g.id,
    );
    // De fábrica: 15 % + 5 % de Director.
    expect(v.porcentajes).toEqual({ equipo: 20, saldo: 10, restaurantes: 0, propios: false });
    expect(await comisionBpDe(m.DB, jose.agenteId)).toBe(1000);
  });

  it('los comercios de su equipo le dan su % de lo que Divoox les cobra; a quien no lo tiene, nada', async () => {
    const { m, equipo, jose, otro } = await dosGerentes();
    // Un comercio en el equipo de cada uno, con un pedido cobrado (comisión de 1000) y otro devuelto.
    const comercio = async (gid: string, equipoId: string, pedido: string, quien: string) => {
      const dueno = await m.cuenta('restaurante', `Comercio ${quien}`);
      const cliente = await m.cuenta('cliente', `Cliente ${quien}`);
      await m.DB.prepare(
        "INSERT INTO restaurantes (id, dueno_id, nombre) VALUES (?, ?, 'Comercio Ejemplo')",
      )
        .bind(`r-${gid}`, dueno.id)
        .run();
      await m.DB.prepare(
        "INSERT INTO comercios_equipo (usuario_id, equipo_id, desde) VALUES (?, ?, '2026-11-03 00:00:00')",
      )
        .bind(dueno.id, equipoId)
        .run();
      await m.DB.prepare(
        `INSERT INTO pedidos (id, cliente_id, restaurante_id, estado, lineas_json, subtotal, envio, servicio, cargo_pequeno,
           propina, total, comision, pago_restaurante, pago_repartidor, complemento, ganancia, plan, direccion)
         VALUES (?, ?, ?, 'entregado', '[]', 10000, 0, 0, 0, 0, 10000, 1000, 9000, 0, 0, 1000, 'basico', 'Calle Ejemplo')`,
      )
        .bind(pedido, cliente.id, `r-${gid}`)
        .run();
      await m.DB.prepare(
        "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, pedido_id, referencia, creado_en) VALUES (?, 'tumbite', 'comisiones', 'VE', 'USD', 1000, 'comision_restaurante', ?, ?, '2026-11-12 12:00:00')",
      )
        .bind(`lr-${pedido}`, pedido, `comision-restaurante:${pedido}:tumbite`)
        .run();
    };
    await comercio(jose.g.id, jose.g.equipo.id, 'ped-jose', 'Uno');
    await comercio(otro.g.id, otro.g.equipo.id, 'ped-otro', 'Dos');
    await equipo('PUT', `/datos/admin/gerentes-zona/${jose.g.id}/porcentajes`, {
      equipo: 50,
      saldo: 0,
      restaurantes: 50,
    });
    await liquidarSemana(m.DB, SEMANA);
    const fila = (gid: string) =>
      m.DB.prepare(
        'SELECT comision_comercios, pct_comercios, monto_comercios, monto_equipo, total FROM gerente_liquidaciones WHERE gerente_id = ?',
      )
        .bind(gid)
        .first();
    expect(await fila(jose.g.id)).toEqual({
      comision_comercios: 1000,
      pct_comercios: 50,
      monto_comercios: 500,
      monto_equipo: 500,
      total: 1000,
    });
    // El otro, sin % por comercios: igual que siempre (sin parte de comercios).
    expect(await fila(otro.g.id)).toEqual({
      comision_comercios: 0,
      pct_comercios: 0,
      monto_comercios: 0,
      monto_equipo: 150,
      total: 150,
    });
    const parte = await m.DB.prepare(
      "SELECT pct, parte FROM gerente_partes_viaje WHERE pedido_id = 'ped-jose'",
    ).first();
    expect(parte).toEqual({ pct: 50, parte: 500 });
  });

  it('rechaza un porcentaje fuera de 0 a 100 y no deja a un conductor cambiarlo', async () => {
    const { m, equipo, jose } = await dosGerentes();
    expect(
      (
        await equipo('PUT', `/datos/admin/gerentes-zona/${jose.g.id}/porcentajes`, {
          equipo: 150,
          saldo: 0,
          restaurantes: null,
        })
      ).estado,
    ).toBe(400);
    const c = await m.cuenta('repartidor', 'Rita Ruta');
    expect(
      (
        await m.llamar(
          'PUT',
          `/datos/admin/gerentes-zona/${jose.g.id}/porcentajes`,
          { equipo: 50, saldo: 0, restaurantes: null },
          c.token,
        )
      ).estado,
    ).toBe(403);
  });
});
