import { afterEach, describe, expect, it } from 'vitest';
import { darPermisoIa } from './pruebas/ayuda';
import {
  ORIGEN_CCS,
  abrirCaracas,
  conductorListoVe,
  escenarioVe,
  pedirMotoVe,
  subirA,
} from './pruebas/motoVe';
import { veredictoTrabajo } from './puedeTrabajar';
import type { Env } from './env';
import { escenarioPedido } from './pruebas/pedidoSeSube';
import { LOTE_REPONER, reponerPedidos } from './destrabePedidos';
import { recordarLoPedido } from './documentosEsperando';
import { vencerPedidos } from './pedidosReemplazo';
import { ROBOT_ID, asegurarCuentaRobot } from './robotIdentidad';
import { usarModeloVerificacion } from './verificacionIa';

/**
 * C-REPETIR-CON-PEDIDO (27 dic 2026, Gerencia) — todos los países. Una foto «por repetir» siempre tiene su
 * pedido abierto: de él salen la tarjeta del vehículo, el recordatorio y el plazo que ve el equipo.
 */
afterEach(() => usarModeloVerificacion(null));

/** Un conductor de Venezuela que sube su seguro por el asistente, con la revisión automática encendida. */
async function escenario() {
  const s = await escenarioPedido('moto', {
    DEEPSEEK_API_KEY: 'llave-de-mentira-para-pruebas-000000',
  });
  const id = s.cond.id;
  await asegurarCuentaRobot(s.m.DB);
  await darPermisoIa(s.m.DB, id, true);
  await s.q(
    "INSERT OR IGNORE INTO zonas (id, nombre, pais, lat, lng, radio_km, zona_horaria) VALUES ('VE-PRUEBA', 'Prueba', 'VE', 10.48, -66.9, 20, 'America/Caracas')",
  );
  await s.q("UPDATE repartidores SET zona_id = 'VE-PRUEBA' WHERE usuario_id = ?", id);
  await s.q(
    `INSERT INTO config (clave, valor) VALUES ('robot_identidad', '{"activo":true}')
     ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
  );
  await s.q("DELETE FROM vehiculo_documentos WHERE tipo = 'seguro'");
  await s.q('DELETE FROM verificacion_fotos WHERE conductor_id = ?', id);
  // Ya trabajaba: lo demás está aprobado, así que lo primero que ve es lo que se le pide.
  await s.q(
    `INSERT INTO kyc (usuario_id, estado, doc_frente, selfie, enviado_en, revisado_en, consentimiento_en)
     VALUES (?1, 'aprobado', 'kyc/doc', 'kyc/cara', datetime('now', '-20 days'), datetime('now', '-15 days'), '2026-11-20 10:00:00')
     ON CONFLICT(usuario_id) DO UPDATE SET estado = 'aprobado', selfie = 'kyc/cara', doc_frente = 'kyc/doc',
       enviado_en = excluded.enviado_en, revisado_en = excluded.revisado_en, consentimiento_en = excluded.consentimiento_en`,
    id,
  );
  /** Lo que contesta el lector: la póliza buena, o el certificado médico que muchos mandan en su lugar. */
  const lector = (buena: boolean) =>
    usarModeloVerificacion(async () => ({
      texto: JSON.stringify({
        ...{ clase: 'seguro', legible: true, vencido: 'no', vence: '2030-03-05', nacimiento: '' },
        ...{ confianzaNacimiento: 0, confianza: 97, certificadoMedico: !buena },
      }),
      entrada: 1300,
      salida: 120,
    }));
  const subir = async (paso = 'seguro') =>
    expect(
      (
        await subirA(
          { m: s.m } as never,
          `/datos/conductor/verificacion/foto/${paso}?origen=camara`,
          s.cond.token,
        )
      ).estado,
    ).toBe(201);
  const foto = async (paso: string, estado: string, hace = '-9 days') =>
    s.q(
      "INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, estado, motivo, ia_color, creado_en) VALUES (?, ?, ?, ?, 'VE', ?, 'No es tu póliza', 'rojo', datetime('now', ?))",
      `f-${paso}-${Math.random()}`,
      id,
      paso,
      `verificacion/x/${paso}-${Math.random()}`,
      estado,
      hace,
    );
  /** Como quedaron en producción: la foto por repetir y el pedido cerrado a los segundos. */
  const atascar = async (clave = 'seguro', paso = 'seguro') => {
    await foto(paso, 'repetir');
    await s.q(
      "INSERT INTO pedidos_reemplazo (id, conductor_id, clave, motivo, vence_en, creado_por, creado_en, resuelto_en) VALUES (?, ?, ?, 'No es tu póliza', datetime('now', '-2 days'), ?, datetime('now', '-9 days'), datetime('now', '-9 days', '+4 seconds'))",
      `p-${clave}-${Math.random()}`,
      id,
      clave,
      ROBOT_ID,
    );
  };
  const estadoFoto = async (paso: string) =>
    (
      await s.m.DB.prepare(
        "SELECT estado FROM verificacion_fotos WHERE conductor_id = ? AND paso = ? AND estado != 'reemplazada'",
      )
        .bind(id, paso)
        .first<{ estado: string }>()
    )?.estado;
  const expediente = (paso: string) =>
    s.m.llamar(
      'POST',
      `/datos/admin/verificacion/${id}/pedir-foto`,
      { paso, motivo: 'Sale muy oscura' },
      s.admin.token,
    );
  /** A quién le sale hoy el recordatorio de «todavía falta» (de día en su ciudad). */
  const recordados = async () => {
    const a: string[] = [];
    await recordarLoPedido(s.env, s.m.DB, {
      ahora: new Date(`${new Date().toISOString().slice(0, 10)}T16:00:00Z`),
      notificar: (async (_e: unknown, _d: unknown, x: { id: string }) => {
        a.push(x.id);
      }) as never,
    });
    return a;
  };
  return { ...s, id, recordados, lector, subir, foto, atascar, estadoFoto, expediente };
}

describe('C-REPETIR-CON-PEDIDO', () => {
  it('sube el papel equivocado y la revisión automática lo pide otra vez: ESE pedido queda abierto', async () => {
    const s = await escenario();
    s.lector(false);
    await s.subir();
    expect(await s.estadoFoto('seguro')).toBe('repetir');
    expect(await s.abiertos()).toBe(1);
    // Y con la app ya instalada tiene su tarjeta y su botón.
    expect((await s.tocar()).botones.map((d) => d.tipo)).toEqual(['seguro']);
    // Al mandar la buena, se cierra y nada queda por repetir.
    s.lector(true);
    await s.subir();
    expect(await s.abiertos()).toBe(0);
    expect(await s.estadoFoto('seguro')).toBe('vigente');
  });

  it('pedida desde el expediente: también queda con su pedido abierto, sin pausa ni al vencer', async () => {
    const s = await escenario();
    await s.foto('cara', 'vigente');
    expect((await s.expediente('cara')).estado).toBe(200);
    expect(await s.abiertos()).toBe(1);
    await s.q(
      "UPDATE pedidos_reemplazo SET vence_en = datetime('now', '-1 hours') WHERE resuelto_en IS NULL",
    );
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.pausas()).toBe(0);
  });

  it('pedida desde el expediente con un pedido grave ya abierto: no le quita la pausa', async () => {
    const s = await escenario();
    await s.foto('cara', 'vigente');
    await s.pedir('cara', true);
    await s.foto('cara', 'vigente');
    expect((await s.expediente('cara')).estado).toBe(200);
    expect(await s.pausas()).toBe(1);
    expect(await s.abiertos()).toBe(1);
  });

  it('los que ya estaban así: el reloj les abre el pedido una vez, sin pausa y sin avisar en ese momento', async () => {
    const s = await escenario();
    await s.atascar();
    const antes = (await s.avisos()).length;
    const suyas = async () =>
      (await s.faltas()).filter((f) => f.quien === 'conductor').map((f) => f.clave);
    const frenaban = await suyas();
    expect(await reponerPedidos(s.m.DB)).toBe(1);
    expect(await s.abiertos()).toBe(1);
    expect(await s.pausas()).toBe(0);
    expect((await s.avisos()).length).toBe(antes);
    expect((await s.tocar()).botones.map((d) => d.tipo)).toEqual(['seguro']);
    // Y su app no suma nada que lo frene: lo mismo que antes de abrirlo.
    expect(await suyas()).toEqual(frenaban);
    expect(await reponerPedidos(s.m.DB)).toBe(0);
    // Su plazo cumplido no lo pausa, y a los dos días le llega el recordatorio de siempre.
    await s.q(
      "UPDATE pedidos_reemplazo SET vence_en = datetime('now', '-1 hours'), creado_en = datetime('now', '-3 days') WHERE resuelto_en IS NULL",
    );
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.pausas()).toBe(0);
    expect(await s.recordados()).toEqual([s.id]);
  });

  it('no abre pedido por lo que ya llegó después, ni por el seguro de quien no tiene moto ni carro', async () => {
    const s = await escenario();
    await s.atascar('licencia', 'licencia_frente');
    await s.q(
      "INSERT INTO conductor_documentos (id, conductor_id, tipo, clave, estado, creado_en) VALUES ('lic-nueva', ?, 'licencia_moto', 'k', 'pendiente', datetime('now', '-1 days'))",
      s.id,
    );
    expect(await reponerPedidos(s.m.DB)).toBe(0);
    await s.atascar();
    await s.q("UPDATE vehiculos SET estado = 'retirado'");
    expect(await reponerPedidos(s.m.DB)).toBe(0);
    expect(LOTE_REPONER).toBeLessThanOrEqual(25);
  });

  it('el reloj abre el pedido UNA vez por foto, aunque ese pedido se cierre sin que llegue otra', async () => {
    const s = await escenario();
    await s.atascar();
    expect(await reponerPedidos(s.m.DB)).toBe(1);
    await s.q("UPDATE pedidos_reemplazo SET resuelto_en = datetime('now')");
    for (let vuelta = 0; vuelta < 3; vuelta++) expect(await reponerPedidos(s.m.DB)).toBe(0);
    expect(await s.abiertos()).toBe(0);
  });

  it.each(['asistente', 'pantalla del vehículo'])(
    'quien ya la subió por el %s no recibe ningún recordatorio, ni se le abre otro pedido',
    async (puerta) => {
      const s = await escenario();
      s.lector(true);
      await s.atascar();
      expect(await reponerPedidos(s.m.DB)).toBe(1);
      const haceTresDias = () =>
        s.q("UPDATE pedidos_reemplazo SET creado_en = datetime('now', '-3 days')");
      await haceTresDias();
      if (puerta === 'asistente') await s.subir();
      else
        expect(
          (
            await subirA(
              { m: s.m } as never,
              `/datos/conductor/vehiculos/${s.cond.vehiculo}/documentos?tipo=seguro`,
              s.cond.token,
            )
          ).estado,
        ).toBe(201);
      expect(await s.abiertos()).toBe(0);
      expect(await s.recordados()).toEqual([]);
      expect(await reponerPedidos(s.m.DB)).toBe(0);
      // Ni aunque el pedido siguiera abierto por error: lo que llegó manda.
      await s.q('UPDATE pedidos_reemplazo SET resuelto_en = NULL');
      expect(await s.recordados()).toEqual([]);
    },
  );

  it('con el pedido repuesto le siguen llegando los viajes: se conecta, recibe la oferta y la acepta', async () => {
    const e = await escenarioVe();
    expect((await abrirCaracas(e)).estado).toBeLessThan(300);
    const c = await conductorListoVe(e, 2000);
    const db = e.m.DB;
    await db
      .prepare(
        "INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, estado, motivo, creado_en) VALUES ('f-seg', ?, 'seguro', 'k', 'VE', 'repetir', 'No es tu póliza', datetime('now', '-9 days'))",
      )
      .bind(c.rep.id)
      .run();
    // Ese papel aprobado antes no cuenta como «llegó después de pedirlo».
    await db
      .prepare(
        "UPDATE vehiculo_documentos SET creado_en = datetime('now', '-20 days'), revisado_en = datetime('now', '-20 days')",
      )
      .run();
    const antes = await veredictoTrabajo(db, c.rep.id);
    expect(antes.servicios).toContain('moto');
    expect(await reponerPedidos(db)).toBe(1);
    await db.prepare("UPDATE pedidos_reemplazo SET vence_en = datetime('now', '-1 hours')").run();
    await vencerPedidos({ DB: db, ...e.m.extra } as unknown as Env, db);
    expect(await veredictoTrabajo(db, c.rep.id)).toEqual(antes);
    for (const conectado of [false, true])
      expect(
        (await c.yo('POST', '/datos/repartidor/conectar', { conectado, ...ORIGEN_CCS })).estado,
      ).toBe(200);
    await pedirMotoVe(e, 'efectivo');
    const oferta = await db
      .prepare('SELECT operacion_id AS op, conductor_id AS id FROM ofertas_operacion')
      .first<{ op: string; id: string }>();
    expect(oferta?.id).toBe(c.rep.id);
    expect((await c.paso(String(oferta?.op), 'aceptar')).estado).toBe(200);
    expect(
      await db
        .prepare('SELECT conductor_id AS id FROM operaciones WHERE id = ?')
        .bind(oferta?.op)
        .first(),
    ).toEqual({ id: c.rep.id });
  });

  it.each(['doc', 'licencia'])(
    'el equipo pide solo el reverso (%s, Estados Unidos): se pide esa cara y el frente sigue vigente',
    async (papel) => {
      const s = await escenarioPedido('moto');
      await s.q('DELETE FROM verificacion_fotos');
      for (const cara of ['frente', 'reverso'])
        await s.q(
          "INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, estado, creado_en) VALUES (?, ?, ?, ?, 'US', 'vigente', datetime('now', '-9 days'))",
          `f-${cara}`,
          s.cond.id,
          `${papel}_${cara}`,
          `k-${cara}`,
        );
      const r = await s.m.llamar(
        'POST',
        `/datos/admin/verificacion/${s.cond.id}/pedir-foto`,
        { paso: `${papel}_reverso`, motivo: 'Reverso borroso' },
        s.admin.token,
      );
      expect(r.estado).toBe(200);
      const pasos = (await s.yo('/datos/conductor/verificacion')).datos.pasos as {
        paso: string;
        foto: { estado: string } | null;
      }[];
      const estado = (cara: string) =>
        pasos.find((x) => x.paso === `${papel}_${cara}`)?.foto?.estado;
      expect([estado('frente'), estado('reverso')]).toEqual(['vigente', 'repetir']);
    },
  );
});
