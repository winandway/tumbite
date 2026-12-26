import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { RUTAS_KYC_ZONA } from './rutas/puenteKycZona';
import { pausaReservadaAlEquipo } from './rutas/activacion';
import { permisoDeRuta } from '@tumbite/compartido';

/**
 * C-PEDIDO-LO-RESUELVE-EL-EQUIPO (25 dic 2026, EMERGENCIA, Richard por Gerencia) — todos los países.
 * Un «Pedido de nuevo» nunca queda sin salida para el equipo: «Aprobar esta foto» cierra el pedido y
 * levanta la pausa; «Quitar la pausa» (con motivo) deja el pedido abierto y al conductor trabajando.
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cond = await conductorDeMoto(m, { lat: 25.7617, lng: -80.1918 });
  const ruta = (fin: string) => `/datos/admin/conductores/${cond.id}/kyc/pedido${fin}`;
  const pedir = (clave: string, bloquear = true) =>
    m.llamar('POST', ruta(''), { clave, motivo: 'La foto salió borrosa', bloquear }, admin.token);
  const uno = async (sql: string) =>
    Number((await m.DB.prepare(sql).bind(cond.id).first<{ n: number }>())?.n);
  const pausas = () =>
    uno(
      'SELECT COUNT(*) AS n FROM conductor_bloqueos WHERE conductor_id = ? AND levantado_en IS NULL',
    );
  const abiertos = () =>
    uno(
      'SELECT COUNT(*) AS n FROM pedidos_reemplazo WHERE conductor_id = ? AND resuelto_en IS NULL',
    );
  const auditoria = (accion: string) =>
    m.DB.prepare(
      'SELECT actor_id, despues_json FROM auditoria_admin WHERE accion = ? AND objeto = ?',
    )
      .bind(accion, `conductor:${cond.id}`)
      .first<{ actor_id: string; despues_json: string }>();
  return { m, admin, cond, ruta, pedir, pausas, abiertos, auditoria };
}

type Doc = { clave: string; estado: string; pedido?: { aprobable: boolean; bloquea: boolean } };
const PEDIBLES = ['seguro', 'registro', 'foto_placa', 'foto_frente', 'foto_interior', 'licencia'];

describe('C-PEDIDO-LO-RESUELVE-EL-EQUIPO', () => {
  it('«Aprobar esta foto» sobre algo que seguía aprobado: cierra el pedido, levanta la pausa y la tarjeta vuelve a «aprobado»', async () => {
    const s = await escenario();
    const ficha = async () =>
      (
        (
          await s.m.llamar(
            'GET',
            `/datos/admin/conductores/${s.cond.id}/kyc`,
            undefined,
            s.admin.token,
          )
        ).datos as { documentos: Doc[] }
      ).documentos;
    // Un documento del vehículo aprobado por el equipo, como el del caso real.
    await s.m.DB.prepare(
      "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES ('doc-int', ?, 'foto_interior', 'vehiculos/x/interior.jpg', 'aprobado')",
    )
      .bind(s.cond.vehiculo)
      .run();
    const aprobado = (await ficha()).find(
      (d) => d.estado === 'aprobado' && PEDIBLES.includes(d.clave),
    );
    expect(aprobado, 'la ficha de prueba necesita un documento aprobado').toBeTruthy();
    const clave = aprobado!.clave;
    await s.pedir(clave);
    expect(await s.pausas()).toBe(1);
    const pedida = (await ficha()).find((d) => d.clave === clave);
    expect(pedida?.estado).toBe('pedido');
    expect(pedida?.pedido?.aprobable).toBe(true);
    const r = await s.m.llamar('POST', s.ruta('/aprobar'), { clave }, s.admin.token);
    expect(r.estado).toBe(200);
    expect(await s.pausas()).toBe(0);
    expect(await s.abiertos()).toBe(0);
    expect((await ficha()).find((d) => d.clave === clave)?.estado).toBe('aprobado');
    const a = await s.auditoria('kyc.pedido_aprobado');
    expect(a?.actor_id).toBe(s.admin.id);
    const b = await s.m.DB.prepare(
      'SELECT levantado_por FROM conductor_bloqueos WHERE conductor_id = ?',
    )
      .bind(s.cond.id)
      .first<{ levantado_por: string }>();
    expect(b?.levantado_por).toBe(s.admin.id);
    // Ya no hay nada que aprobar: 409.
    expect((await s.m.llamar('POST', s.ruta('/aprobar'), { clave }, s.admin.token)).estado).toBe(
      409,
    );
  });

  it('lo que NO estaba aprobado no se da por bueno: 409, el pedido y la pausa siguen', async () => {
    const s = await escenario();
    // Como hace el panel: la fila en revisión se rechaza y después se pide de nuevo.
    await s.m.DB.prepare(
      "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES ('doc-int', ?, 'foto_interior', 'vehiculos/x/interior.jpg', 'rechazado')",
    )
      .bind(s.cond.vehiculo)
      .run();
    await s.pedir('foto_interior');
    const r = await s.m.llamar(
      'POST',
      s.ruta('/aprobar'),
      { clave: 'foto_interior' },
      s.admin.token,
    );
    expect(r.estado).toBe(409);
    expect(await s.pausas()).toBe(1);
    expect(await s.abiertos()).toBe(1);
    expect(await s.auditoria('kyc.pedido_aprobado')).toBeNull();
  });

  it('la pausa inmediata que puso el equipo no la toca la cuenta de un Gerente', () => {
    const delEquipo = { creadoPor: 'admin-1', bloquearYa: true };
    expect(pausaReservadaAlEquipo(delEquipo, 'gerencia-gz-7')).toBe(true);
    expect(pausaReservadaAlEquipo(delEquipo, 'admin-2')).toBe(false);
    // La que venció por plazo, o la que pidió el propio Gerente, sí.
    expect(
      pausaReservadaAlEquipo({ creadoPor: 'admin-1', bloquearYa: false }, 'gerencia-gz-7'),
    ).toBe(false);
    expect(
      pausaReservadaAlEquipo({ creadoPor: 'gerencia-gz-7', bloquearYa: true }, 'gerencia-op-3'),
    ).toBe(false);
  });

  it('«Quitar la pausa» pide motivo, deja el pedido abierto y el reloj no lo vuelve a pausar', async () => {
    const s = await escenario();
    await s.pedir('seguro');
    const sin = await s.m.llamar(
      'POST',
      s.ruta('/quitar-pausa'),
      { clave: 'seguro' },
      s.admin.token,
    );
    expect(sin.estado).toBe(400);
    expect(await s.pausas()).toBe(1);
    const r = await s.m.llamar(
      'POST',
      s.ruta('/quitar-pausa'),
      { clave: 'seguro', motivo: 'El camión hace falta hoy' },
      s.admin.token,
    );
    expect(r.estado).toBe(200);
    expect(await s.pausas()).toBe(0);
    expect(await s.abiertos()).toBe(1);
    const a = await s.auditoria('kyc.pedido_sin_pausa');
    expect(a?.actor_id).toBe(s.admin.id);
    expect(a?.despues_json).toContain('El camión hace falta hoy');
    // Vencido el plazo, el reloj no le pone otra pausa.
    await s.m.DB.prepare(
      "UPDATE pedidos_reemplazo SET vence_en = datetime('now', '-1 hour') WHERE conductor_id = ?",
    )
      .bind(s.cond.id)
      .run();
    const { vencerPedidos } = await import('./pedidosReemplazo');
    await vencerPedidos({ DB: s.m.DB, ...s.m.extra } as never, s.m.DB);
    expect(await s.pausas()).toBe(0);
    // Sin pausa puesta: 409.
    const otra = await s.m.llamar(
      'POST',
      s.ruta('/quitar-pausa'),
      { clave: 'seguro', motivo: 'Otra vez' },
      s.admin.token,
    );
    expect(otra.estado).toBe(409);
  });

  it('no es para cualquiera: sin sesión del equipo, nada', async () => {
    const s = await escenario();
    await s.pedir('seguro');
    const r = await s.m.llamar('POST', s.ruta('/aprobar'), { clave: 'seguro' }, s.cond.token);
    expect([401, 403]).toContain(r.estado);
    expect(await s.pausas()).toBe(1);
  });

  it('el Gerente de Zona las tiene en su ficha de ciudad, con permiso de gestionar', () => {
    for (const fin of ['aprobar', 'quitar-pausa']) {
      const r = `POST /admin/conductores/:id/kyc/pedido/${fin}`;
      expect(RUTAS_KYC_ZONA).toContain(r);
      expect(permisoDeRuta('POST', `/datos/admin/conductores/x/kyc/pedido/${fin}`)?.permiso).toBe(
        'repartidores.gestionar',
      );
    }
  });
});
