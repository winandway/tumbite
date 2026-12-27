import { describe, expect, it } from 'vitest';
import { subirA } from './pruebas/motoVe';
import { escenarioPedido } from './pruebas/pedidoSeSube';
import { abrirPedido, vencerPedidos } from './pedidosReemplazo';
import { ACCION_DESTRABE, destrabarPedidos } from './destrabePedidos';
import { ROBOT_ID, asegurarCuentaRobot } from './robotIdentidad';

/**
 * C-PEDIDO-SE-SUBE: a quien se le pidió algo de su vehículo cuando su app no le enseñaba dónde subirlo
 * se le quita la pausa, se le da el plazo otra vez y se le avisa una sola vez. Todos los países.
 */
const HOY = new Date().toISOString().slice(0, 10);
const DE_DIA = new Date(`${HOY}T17:00:00Z`);
const DE_NOCHE = new Date(`${HOY}T07:00:00Z`);

async function escenario() {
  const s = await escenarioPedido('camion');
  await asegurarCuentaRobot(s.m.DB);
  await s.q("UPDATE vehiculo_documentos SET creado_en = datetime('now', '-30 days')");
  /** Pedido hace nueve días por una persona del equipo, con el plazo ya vencido. */
  const viejo = async (clave: string, bloquear = false, por = s.admin.id) => {
    await abrirPedido(s.m.DB, {
      conductorId: s.cond.id,
      clave,
      motivo: 'No se ve bien',
      bloquear,
      actorId: por,
    });
    await s.q(
      "UPDATE pedidos_reemplazo SET creado_en = datetime('now', '-9 days'), vence_en = datetime('now', '-2 days') WHERE clave = ? AND resuelto_en IS NULL",
      clave,
    );
  };
  const correr = (ahora = DE_DIA) => destrabarPedidos(s.env, s.m.DB, { ahora });
  const destrabes = () =>
    s.uno(
      `SELECT COUNT(*) AS n FROM auditoria_admin WHERE objeto = 'conductor:' || ? AND accion = '${ACCION_DESTRABE}'`,
    );
  const ultimo = async () => {
    const a = (await s.avisos()).at(-1);
    return {
      titulo: String(a?.titulo_es),
      cuerpo: String(a?.cuerpo_es),
      datos: String(a?.datos_json),
    };
  };
  return { ...s, viejo, correr, destrabes, ultimo };
}

describe('C-PEDIDO-SE-SUBE: destrabar a quien quedó atrapado', () => {
  it('quita la pausa, renueva el plazo, avisa una vez y lo deja anotado', async () => {
    const s = await escenario();
    await s.viejo('foto_interior');
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.pausas()).toBe(1);
    expect(await s.correr()).toEqual({ pausas: 1, plazos: 0, avisos: 1 });
    expect(await s.pausas()).toBe(0);
    expect(await s.abiertos()).toBe(1);
    expect(await s.destrabes()).toBe(1);
    const a = await s.ultimo();
    expect(a.titulo).toBe('Ya puedes volver a trabajar');
    expect(a.cuerpo).toContain('la foto del interior');
    expect(a.datos).toContain('papeles_vehiculo');
    // Otra vuelta no hace nada, y el reloj no lo vuelve a pausar mientras corre el plazo nuevo.
    expect(await s.correr()).toEqual({ pausas: 0, plazos: 0, avisos: 0 });
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.pausas()).toBe(0);
    // Si tampoco lo manda en el plazo nuevo, vuelve a contar como siempre.
    await s.q("UPDATE pedidos_reemplazo SET vence_en = datetime('now', '-1 hour')");
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.pausas()).toBe(1);
    expect(await s.correr()).toEqual({ pausas: 0, plazos: 0, avisos: 0 });
    expect(await s.pausas()).toBe(1);
  });

  it('la cédula, la cara y lo grave no se tocan: solo se avisa', async () => {
    const s = await escenario();
    await s.viejo('cedula');
    await s.viejo('foto_placa', true);
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.pausas()).toBe(2);
    expect(await s.correr()).toEqual({ pausas: 0, plazos: 0, avisos: 1 });
    expect(await s.pausas()).toBe(2);
    expect(await s.destrabes()).toBe(0);
    const a = await s.ultimo();
    expect(a.titulo).toBe('Te falta subir algo para seguir');
    expect(a.cuerpo).toContain('Vuelves a trabajar apenas lo mandes');
  });

  it('si le queda otra pausa, no le dice que ya puede trabajar', async () => {
    const s = await escenario();
    await s.viejo('cara');
    await s.viejo('seguro');
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.correr()).toEqual({ pausas: 1, plazos: 0, avisos: 1 });
    expect(await s.pausas()).toBe(1);
    const a = await s.ultimo();
    expect(a.titulo).not.toContain('Ya puedes');
    // Tocarlo lleva a lo que lo tiene en pausa: la cara, en el asistente.
    expect(JSON.parse(a.datos)).toEqual({ tipo: 'papeles', documento: 'cara' });
  });

  it('sin pausa: plazo completo y un solo aviso; lo del robot también se avisa', async () => {
    const s = await escenario();
    await s.viejo('registro');
    await s.viejo('foto_interior', false, ROBOT_ID);
    expect(await s.correr()).toEqual({ pausas: 0, plazos: 1, avisos: 1 });
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.pausas()).toBe(0);
    expect((await s.ultimo()).cuerpo).toContain('la foto del interior y el título del vehículo');
  });

  it('la pausa se quita a cualquier hora; el aviso espera a que sea de día', async () => {
    const s = await escenario();
    await s.viejo('foto_placa');
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.correr(DE_NOCHE)).toEqual({ pausas: 1, plazos: 0, avisos: 0 });
    expect(await s.correr()).toEqual({ pausas: 0, plazos: 0, avisos: 1 });
    expect((await s.ultimo()).titulo).toBe('Ya puedes volver a trabajar');
  });

  it('respeta los tres días entre recordatorios, menos para quien vuelve a trabajar', async () => {
    for (const enPausa of [false, true]) {
      const s = await escenario();
      await s.viejo('foto_placa');
      if (enPausa) await vencerPedidos(s.env, s.m.DB);
      await s.q(
        'INSERT INTO avisos_vencimiento (documento_id, dias, conductor_id, enviado_en) VALUES (?, -3, ?, ?)',
        `pedido|${s.cond.id}|${HOY}`,
        s.cond.id,
        `${HOY} 12:00:00`,
      );
      expect((await s.correr()).avisos).toBe(enPausa ? 1 : 0);
      expect((await s.correr(new Date(DE_DIA.getTime() + 4 * 86_400_000))).avisos).toBe(
        enPausa ? 0 : 1,
      );
    }
  });

  it('lo que se pida después de la primera vuelta sigue la regla normal', async () => {
    const s = await escenario();
    await s.correr();
    await s.viejo('foto_placa');
    await s.q("UPDATE pedidos_reemplazo SET creado_en = datetime('now', '+1 day')");
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.correr()).toEqual({ pausas: 0, plazos: 0, avisos: 0 });
    expect(await s.pausas()).toBe(1);
  });

  it('el aviso solo promete el botón del inicio para lo que de verdad sale ahí', async () => {
    const s = await escenario();
    await s.viejo('foto_placa');
    await s.viejo('licencia', false, ROBOT_ID);
    await vencerPedidos(s.env, s.m.DB);
    expect((await s.correr()).avisos).toBe(1);
    const a = await s.ultimo();
    expect(a.titulo).toBe('Ya puedes volver a trabajar');
    expect(a.cuerpo).not.toContain('con su botón');
    expect(a.cuerpo).toContain('desde tu cuenta');
  });

  it('a quien no tiene un vehículo donde subirlo no se le manda un aviso que no puede cumplir', async () => {
    const s = await escenario();
    await s.viejo('foto_placa');
    await s.q("UPDATE vehiculos SET estado = 'suspendido' WHERE id = ?", s.cond.vehiculo);
    expect((await s.correr()).avisos).toBe(0);
    // Al volver a tener uno, sí: no quedó marcado.
    await s.q("UPDATE vehiculos SET estado = 'aprobado' WHERE id = ?", s.cond.vehiculo);
    expect((await s.correr()).avisos).toBe(1);
  });

  it('a quien todavía le toca que le quiten la pausa no se le dice que sigue en pausa', async () => {
    const s = await escenario();
    await s.viejo('foto_placa');
    await vencerPedidos(s.env, s.m.DB);
    // La base no dejó quitarla en esta vuelta (como cuando hay más pedidos que los de un lote).
    await s.q(
      "CREATE TRIGGER no_hoy BEFORE INSERT ON auditoria_admin WHEN NEW.accion = 'kyc.pedido_destrabado' BEGIN SELECT RAISE(ABORT, 'no'); END",
    );
    expect(await s.correr()).toEqual({ pausas: 0, plazos: 0, avisos: 0 });
    await s.q('DROP TRIGGER no_hoy');
    expect(await s.correr()).toEqual({ pausas: 1, plazos: 0, avisos: 1 });
    expect((await s.ultimo()).titulo).toBe('Ya puedes volver a trabajar');
  });

  it('la pausa que el equipo ya había quitado no gana un plazo nuevo', async () => {
    const s = await escenario();
    await s.viejo('foto_placa');
    await vencerPedidos(s.env, s.m.DB);
    await s.q("UPDATE conductor_bloqueos SET levantado_en = datetime('now')");
    expect(await s.correr()).toMatchObject({ pausas: 0, plazos: 0 });
  });

  it('con la identidad rechazada o sin enviar y en pausa, la cédula y la cara sí se pueden subir', async () => {
    for (const estado of ['rechazado', 'sin_enviar'])
      for (const [clave, paso] of [
        ['cedula', 'doc_frente'],
        ['cara', 'cara'],
      ] as const) {
        const s = await escenario();
        await s.q(
          `INSERT INTO kyc (usuario_id, estado, consentimiento_en) VALUES (?, ?, datetime('now'))
           ON CONFLICT(usuario_id) DO UPDATE SET estado = excluded.estado, consentimiento_en = excluded.consentimiento_en`,
          s.cond.id,
          estado,
        );
        await s.viejo(clave, true);
        const papel = clave === 'cedula' ? 'identidad' : 'cara';
        const v = (await s.yo('/datos/conductor/verificacion?opcionales=1')).datos as {
          papeles: { papel: string; estado: string }[];
        };
        expect(v.papeles.find((p) => p.papel === papel)?.estado, `${estado} ${clave}`).toMatch(
          /^(repetir|pendiente)$/,
        );
        const r = await subirA(
          { m: s.m } as never,
          `/datos/conductor/verificacion/foto/${paso}?origen=camara`,
          s.cond.token,
        );
        expect(r.estado).toBe(201);
        expect(await s.abiertos()).toBe(0);
        expect(await s.pausas()).toBe(0);
      }
  });
});
