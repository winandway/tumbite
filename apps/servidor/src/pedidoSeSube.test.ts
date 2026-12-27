import { describe, expect, it } from 'vitest';
import { subirA } from './pruebas/motoVe';
import { escenarioPedido as escenario } from './pruebas/pedidoSeSube';
import { abrirPedido, vencerPedidos } from './pedidosReemplazo';
import { recordarLoPedido } from './documentosEsperando';

/** C-PEDIDO-SE-SUBE: lo que dice la tarjeta, a dónde lleva el aviso y qué pasa con la foto. */
describe('C-PEDIDO-SE-SUBE: la tarjeta del inicio', () => {
  it('el motivo nombra la pieza y dice lo que escribió el equipo, sin decir que se rechazó', async () => {
    const s = await escenario('camion');
    await s.conDocumento('foto_interior', 'aprobado');
    await s.pedir('foto_interior');
    const f = (await s.faltas())[0];
    expect(f?.motivo).toContain('la foto del cajón de carga');
    expect(f?.motivo).toContain('La foto salió borrosa');
    expect(f?.motivo).not.toMatch(/rechaz/i);
    expect(
      await s.uno(
        "SELECT COUNT(*) AS n FROM vehiculos WHERE conductor_id = ? AND estado = 'aprobado'",
      ),
    ).toBe(1);
  });

  it('en pausa, lo pedido va de primero y ya no dice que puede esperar', async () => {
    const s = await escenario('carro');
    await s.pedir('seguro', true);
    expect(await s.pausas()).toBe(1);
    const f = (await s.faltas())[0];
    expect(f?.clave).toBe('vehiculo_rechazado');
    expect(f?.noFrena).toBeUndefined();
  });

  it('en pausa por la cédula o la cara, el inicio también le dice qué hacer', async () => {
    for (const [clave, falta] of [
      ['cedula', 'identidad'],
      ['cara', 'cara'],
    ] as const) {
      const s = await escenario('moto');
      await s.pedir(clave, true);
      expect((await s.faltas())[0]).toMatchObject({ clave: falta, quien: 'conductor' });
    }
  });

  it('en pausa la app sí le dice que no puede conectarse', async () => {
    const s = await escenario('moto');
    await s.pedir('foto_placa', true);
    expect(await s.diceQueNoPuede()).toBe(true);
  });

  it('el Gerente de Zona que maneja también ve lo que se le pidió de su vehículo', async () => {
    const s = await escenario('carro');
    await s.q(
      "INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, inicio_en) VALUES ('gz', ?1, (SELECT zona_id FROM repartidores WHERE usuario_id = ?1), 'eq', datetime('now'))",
      s.cond.id,
    );
    expect((await s.yo('/datos/conductor/que-te-falta')).datos.gerente).toBe(true);
    await s.pedir('foto_placa');
    const r = await s.tocar();
    expect(r.botones.some((d) => d.tipo === 'foto_placa')).toBe(true);
  });

  it('con el vehículo rechazado de verdad no se pierde ese motivo, y lo sigue frenando', async () => {
    const s = await escenario('carro');
    await s.pedir('foto_placa');
    for (const paso of ['vencido', 'en_revision'])
      await s.q('UPDATE vehiculos SET estado = ? WHERE id = ?', paso, s.cond.vehiculo);
    await s.q(
      "UPDATE vehiculos SET estado = 'rechazado', motivo = 'El modelo no coincide' WHERE id = ?",
      s.cond.vehiculo,
    );
    const suyas = (await s.faltas()).filter((f) => f.clave === 'vehiculo_rechazado');
    expect(suyas).toHaveLength(1);
    expect(suyas[0]?.motivo).toContain('El modelo no coincide');
    expect(suyas[0]?.motivo).toContain('la foto de la placa');
    expect(suyas[0]?.quien).toBe('conductor');
    expect(suyas[0]?.noFrena).toBeUndefined();
    expect(suyas[0]?.pedido?.claves).toEqual(['foto_placa']);
  });

  it('con el vehículo vencido también sale: ese sí acepta documentos', async () => {
    const s = await escenario('carro');
    await s.q("UPDATE vehiculos SET estado = 'vencido' WHERE id = ?", s.cond.vehiculo);
    await s.pedir('registro');
    expect((await s.tocar()).botones.some((d) => d.tipo === 'registro')).toBe(true);
  });

  it('pedir la placa de un vehículo no marca por corregir la del otro', async () => {
    const s = await escenario('moto');
    await s.conDocumento('foto_placa', 'aprobado');
    await s.q(
      "INSERT INTO vehiculos (id, conductor_id, tipo, placa, placa_estado, estado) VALUES ('otro', ?, 'carro', 'ZZ999', 'FL', 'en_revision')",
      s.cond.id,
    );
    await s.q(
      "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES ('dz', 'otro', 'foto_placa', 'doc', 'pendiente')",
    );
    await s.pedir('foto_placa');
    const v = (await s.yo('/datos/conductor/vehiculos')).datos.vehiculos as {
      id: string;
      documentos: { tipo: string; estado: string }[];
    }[];
    const placa = (id: string) =>
      v.find((x) => x.id === id)?.documentos.find((d) => d.tipo === 'foto_placa')?.estado;
    expect(placa(s.cond.vehiculo)).toBe('rechazado');
    expect(placa('otro')).toBe('pendiente');
  });

  it('sin nada pedido, la respuesta es la de siempre', async () => {
    const s = await escenario('carro');
    expect((await s.faltas()).some((f) => f.pedido)).toBe(false);
  });

  it('con dos carros, no manda a la pantalla que enseña el otro', async () => {
    const s = await escenario('carro');
    await s.q(
      "INSERT INTO vehiculos (id, conductor_id, tipo, placa, placa_estado, estado, creado_en) VALUES ('otro', ?, 'carro', 'ZZ999', 'FL', 'registrado', datetime('now', '-90 days'))",
      s.cond.id,
    );
    await s.conDocumento('foto_placa', 'aprobado');
    await s.pedir('foto_placa');
    const r = await s.tocar();
    expect(r.f?.vehiculoId).toBe(s.cond.vehiculo);
    expect(r.pantalla).toBe('perfil');
    expect(r.botones.some((d) => d.tipo === 'foto_placa')).toBe(true);
  });

  it('el papel del camión que Driver no sabe nombrar lleva su nombre del servidor', async () => {
    const s = await escenario('camion');
    await s.pedir('foto_equipo_frio');
    const r = await s.tocar();
    const n = new Map(Object.entries(r.nombres ?? {})).get('foto_equipo_frio');
    expect(n?.es).toBe('Foto del equipo de frío');
  });
});

describe('C-PEDIDO-SE-SUBE: el aviso y la foto', () => {
  it('el aviso de algo del vehículo o del seguro no manda al asistente de la cédula', async () => {
    const s = await escenario('carro');
    await s.pedir('foto_placa');
    await s.pedir('seguro');
    await s.pedir('cedula');
    const tipos = (await s.avisos()).map((a) => JSON.stringify(a));
    expect(tipos.filter((t) => t.includes('papeles_vehiculo'))).toHaveLength(2);
    expect(tipos.at(-1)).not.toContain('papeles_vehiculo');
  });

  it('el recordatorio lleva al mismo sitio', async () => {
    const s = await escenario('carro');
    await s.pedir('registro');
    await s.q("UPDATE pedidos_reemplazo SET creado_en = datetime('now', '-3 days')");
    await s.q("UPDATE vehiculo_documentos SET creado_en = datetime('now', '-9 days')");
    const datos: Record<string, unknown>[] = [];
    await recordarLoPedido(s.env, s.m.DB, {
      ahora: new Date(`${new Date().toISOString().slice(0, 10)}T17:00:00Z`),
      notificar: (async (
        _e: unknown,
        _d: unknown,
        _p: unknown,
        f: (i: string) => { datos: Record<string, unknown> },
      ) => {
        datos.push(f('es').datos);
      }) as never,
    });
    expect(datos).toEqual([{ tipo: 'papeles_vehiculo', documento: 'registro' }]);
  });

  it('el seguro subido por la pantalla del vehículo quita el «repetir» del asistente', async () => {
    const s = await escenario('moto');
    await s.q(
      "INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, estado) VALUES ('vf', ?, 'seguro', 'verificacion/x/seguro', 'US', 'vigente')",
      s.cond.id,
    );
    await s.pedir('seguro');
    expect(
      await s.uno(
        "SELECT COUNT(*) AS n FROM verificacion_fotos WHERE conductor_id = ? AND estado = 'repetir'",
      ),
    ).toBe(1);
    await subirA(
      { m: s.m } as never,
      `/datos/conductor/vehiculos/${s.cond.vehiculo}/documentos?tipo=seguro`,
      s.cond.token,
    );
    expect(
      await s.uno(
        "SELECT COUNT(*) AS n FROM verificacion_fotos WHERE conductor_id = ? AND estado = 'repetir'",
      ),
    ).toBe(0);
  });

  it('quien no tiene un vehículo donde subirlo no queda en pausa por el plazo', async () => {
    for (const retirado of [true, false]) {
      const s = await escenario('carro');
      await s.pedir('foto_placa');
      if (retirado)
        await s.q("UPDATE vehiculos SET estado = 'retirado' WHERE id = ?", s.cond.vehiculo);
      await s.q("UPDATE pedidos_reemplazo SET vence_en = datetime('now', '-1 hour')");
      await vencerPedidos(s.env, s.m.DB);
      // Con vehículo, el plazo sigue contando como siempre.
      expect(await s.pausas()).toBe(retirado ? 0 : 1);
    }
  });

  it('abrirPedido sigue guardando lo que se pidió', async () => {
    const s = await escenario('moto');
    await abrirPedido(s.m.DB, {
      conductorId: s.cond.id,
      clave: 'registro',
      motivo: 'x',
      bloquear: false,
      actorId: s.admin.id,
    });
    expect(await s.abiertos()).toBe(1);
  });
});
