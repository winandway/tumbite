import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { RUTAS_KYC_ZONA } from './rutas/puenteKycZona';
import { pausaReservadaAlEquipo } from './pedidosReemplazo';
import { mundo as mundoGerentes } from './pruebas/agentesMundo';
import { PERMISO_KYC_REVISAR } from '@tumbite/compartido';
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

type Doc = {
  clave: string;
  estado: string;
  pedido?: { aprobable: boolean; porRevisar: boolean; bloquea: boolean };
};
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

  // El caso real del camión de El Vigía: la foto estaba EN REVISIÓN y la tarjeta salía «Pedido de
  // nuevo» sin ningún botón. Ahora conserva su «Aprobar», y aprobarla cierra el pedido.
  it('lo pedido de nuevo que está en revisión se aprueba con su botón de siempre y cierra el pedido', async () => {
    const s = await escenario();
    await s.m.DB.prepare(
      "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado) VALUES ('doc-pla', ?, 'foto_placa', 'vehiculos/x/placa.jpg', 'pendiente')",
    )
      .bind(s.cond.vehiculo)
      .run();
    await s.pedir('foto_placa');
    expect(await s.pausas()).toBe(1);
    const ficha = (
      (
        await s.m.llamar(
          'GET',
          `/datos/admin/conductores/${s.cond.id}/kyc`,
          undefined,
          s.admin.token,
        )
      ).datos as { documentos: Doc[] }
    ).documentos.find((d) => d.clave === 'foto_placa');
    expect(ficha?.pedido?.porRevisar).toBe(true);
    expect(ficha?.pedido?.aprobable).toBe(false);
    const r = await s.m.llamar(
      'PUT',
      `/datos/admin/vehiculos/${s.cond.vehiculo}/documentos/doc-pla`,
      { estado: 'aprobado', venceEn: null },
      s.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await s.abiertos()).toBe(0);
    expect(await s.pausas()).toBe(0);
  });

  it('la cédula aprobada con la foto del asistente «a repetir»: se da por buena sin error y la foto vuelve a valer', async () => {
    const s = await escenario();
    await s.m.DB.batch([
      s.m.DB.prepare(
        `INSERT INTO kyc (usuario_id, estado, doc_frente, selfie) VALUES (?, 'aprobado', 'kyc/a', 'kyc/b')
         ON CONFLICT(usuario_id) DO UPDATE SET estado = 'aprobado'`,
      ).bind(s.cond.id),
      s.m.DB.prepare(
        "INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, estado, motivo) VALUES ('vf-1', ?, 'doc_frente', 'verificacion/x/doc_frente.jpg', 'VE', 'vigente', '')",
      ).bind(s.cond.id),
    ]);
    await s.pedir('cedula');
    const foto = () =>
      s.m.DB.prepare("SELECT estado FROM verificacion_fotos WHERE id = 'vf-1'").first<{
        estado: string;
      }>();
    expect((await foto())?.estado).toBe('repetir');
    const r = await s.m.llamar('POST', s.ruta('/aprobar'), { clave: 'cedula' }, s.admin.token);
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect((await foto())?.estado).toBe('vigente');
    expect(await s.abiertos()).toBe(0);
    expect(await s.pausas()).toBe(0);
    expect(await s.auditoria('kyc.pedido_aprobado')).toBeTruthy();
  });

  it('el seguro en revisión con la foto del asistente «a repetir»: al aprobarlo, la foto vuelve a valer y la tarjeta queda aprobada', async () => {
    const s = await escenario();
    await s.m.DB.batch([
      s.m.DB.prepare(
        "UPDATE vehiculo_documentos SET estado = 'pendiente' WHERE vehiculo_id = ? AND tipo = 'seguro'",
      ).bind(s.cond.vehiculo),
      s.m.DB.prepare(
        "INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, estado, motivo) VALUES ('vf-seg', ?, 'seguro', 'verificacion/x/seguro.jpg', 'VE', 'vigente', '')",
      ).bind(s.cond.id),
    ]);
    await s.pedir('seguro', false);
    const doc = await s.m.DB.prepare(
      "SELECT id FROM vehiculo_documentos WHERE vehiculo_id = ? AND tipo = 'seguro'",
    )
      .bind(s.cond.vehiculo)
      .first<{ id: string }>();
    const r = await s.m.llamar(
      'PUT',
      `/datos/admin/vehiculos/${s.cond.vehiculo}/documentos/${doc!.id}`,
      { estado: 'aprobado', venceEn: null },
      s.admin.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(await s.abiertos()).toBe(0);
    const foto = await s.m.DB.prepare(
      "SELECT estado FROM verificacion_fotos WHERE id = 'vf-seg'",
    ).first<{ estado: string }>();
    expect(foto?.estado).toBe('vigente');
    const tarjeta = (
      (
        await s.m.llamar(
          'GET',
          `/datos/admin/conductores/${s.cond.id}/kyc`,
          undefined,
          s.admin.token,
        )
      ).datos as { documentos: Doc[] }
    ).documentos.find((d) => d.clave === 'seguro');
    expect(tarjeta?.estado).toBe('aprobado');
  });

  it('el reloj no da por cumplida la pausa grave del equipo porque un Gerente aprobó el documento', async () => {
    const s = await escenario();
    await s.pedir('seguro', true);
    expect(await s.pausas()).toBe(1);
    const { vencerPedidos } = await import('./pedidosReemplazo');
    const env = { DB: s.m.DB, ...s.m.extra } as never;
    const aprobadoPor = (quien: string) =>
      s.m.DB.prepare(
        "UPDATE vehiculo_documentos SET estado = 'aprobado', revisado_por = ?, revisado_en = datetime('now', '+1 minute') WHERE vehiculo_id = ? AND tipo = 'seguro'",
      )
        .bind(quien, s.cond.vehiculo)
        .run();
    await s.m.DB.prepare(
      "INSERT OR IGNORE INTO usuarios (id, nombre, correo, rol, clave_hash) SELECT 'gerencia-gz-prueba', 'Gerente De Ejemplo', 'gerencia-gz-prueba@gerencia.divoox.invalid', rol, clave_hash FROM usuarios WHERE id = ?",
    )
      .bind(s.admin.id)
      .run();
    await aprobadoPor('gerencia-gz-prueba');
    await vencerPedidos(env, s.m.DB);
    expect(await s.pausas()).toBe(1);
    expect(await s.abiertos()).toBe(1);
    // La misma aprobación hecha por el equipo sí la cumple.
    await aprobadoPor(s.admin.id);
    await vencerPedidos(env, s.m.DB);
    expect(await s.pausas()).toBe(0);
    expect(await s.abiertos()).toBe(0);
  });
});

describe('C-PEDIDO-LO-RESUELVE-EL-EQUIPO: el Gerente, por el puente de su ciudad', () => {
  async function conGerente() {
    const m = await mundoGerentes();
    const a = await m.agente('Gerente De Ejemplo');
    const r = await m.admin('PUT', 'permisos-gerentes', {
      tipo: 'gerente',
      id: a.id,
      permiso: PERMISO_KYC_REVISAR,
      activo: true,
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const suyo = await m.conductor('Conductor De Ejemplo Uno');
    const pausas = async () =>
      Number(
        (
          await m.DB.prepare(
            'SELECT COUNT(*) AS n FROM conductor_bloqueos WHERE conductor_id = ? AND levantado_en IS NULL',
          )
            .bind(suyo.id)
            .first<{ n: number }>()
        )?.n,
      );
    const ruta = (fin = '') => `admin/conductores/${suyo.id}/kyc/pedido${fin}`;
    return { m, a, suyo, pausas, ruta };
  }

  it('no toca la pausa inmediata del equipo por ningún camino: ni quitarla, ni aprobar, ni volver a pedir', async () => {
    const g = await conGerente();
    const p = await g.m.admin('POST', `conductores/${g.suyo.id}/kyc/pedido`, {
      clave: 'seguro',
      motivo: 'El papel parece alterado',
      bloquear: true,
    });
    expect(p.estado, JSON.stringify(p.datos)).toBe(200);
    expect(await g.pausas()).toBe(1);
    const quitar = await g.m.como(g.a.cookie, 'POST', g.ruta('/quitar-pausa'), {
      clave: 'seguro',
      motivo: 'Lo necesito trabajando',
    });
    expect(quitar.estado).toBe(403);
    const aprobar = await g.m.como(g.a.cookie, 'POST', g.ruta('/aprobar'), { clave: 'seguro' });
    expect(aprobar.estado).toBe(403);
    const repedir = await g.m.como(g.a.cookie, 'POST', g.ruta(), {
      clave: 'seguro',
      motivo: 'Mándalo otra vez',
    });
    expect(repedir.estado).toBe(403);
    expect(await g.pausas()).toBe(1);
  });

  it('sí quita la pausa que llegó por plazo vencido, y queda a su nombre', async () => {
    const g = await conGerente();
    const p = await g.m.admin('POST', `conductores/${g.suyo.id}/kyc/pedido`, {
      clave: 'seguro',
      motivo: 'La foto salió borrosa',
    });
    expect(p.estado, JSON.stringify(p.datos)).toBe(200);
    // C-PEDIDO-SE-SUBE: sin un vehículo donde subirlo, el plazo no pausa a nadie.
    await g.m.DB.prepare(
      "INSERT INTO vehiculos (id, conductor_id, tipo, placa, estado) VALUES ('v-suyo', ?, 'moto', 'EJ000', 'registrado')",
    )
      .bind(g.suyo.id)
      .run();
    await g.m.DB.prepare(
      "UPDATE pedidos_reemplazo SET vence_en = datetime('now', '-1 hour') WHERE conductor_id = ?",
    )
      .bind(g.suyo.id)
      .run();
    const { vencerPedidos } = await import('./pedidosReemplazo');
    await vencerPedidos({ DB: g.m.DB, ...g.m.e.m.extra } as never, g.m.DB);
    expect(await g.pausas()).toBe(1);
    const quitar = await g.m.como(g.a.cookie, 'POST', g.ruta('/quitar-pausa'), {
      clave: 'seguro',
      motivo: 'Hace falta en la calle hoy',
    });
    expect(quitar.estado, JSON.stringify(quitar.datos)).toBe(200);
    expect(await g.pausas()).toBe(0);
    const b = await g.m.DB.prepare(
      'SELECT levantado_por FROM conductor_bloqueos WHERE conductor_id = ?',
    )
      .bind(g.suyo.id)
      .first<{ levantado_por: string }>();
    expect(b?.levantado_por).toMatch(/^gerencia-/);
  });

  it('un conductor de otra ciudad no existe para él: 404 y su pausa sigue', async () => {
    const g = await conGerente();
    await g.m.DB.prepare(
      "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, activa) VALUES ('VE-CAR-VALENCIA', 'Valencia', 'VE', 'USD', 'America/Caracas', 10.16, -68.0, 1)",
    ).run();
    const ajeno = await g.m.conductor('Conductor De Ejemplo Tres', 0, 'VE-CAR-VALENCIA');
    await g.m.admin('POST', `conductores/${ajeno.id}/kyc/pedido`, {
      clave: 'seguro',
      motivo: 'La foto salió borrosa',
      bloquear: true,
    });
    const r = await g.m.como(
      g.a.cookie,
      'POST',
      `admin/conductores/${ajeno.id}/kyc/pedido/quitar-pausa`,
      {
        clave: 'seguro',
        motivo: 'No es de mi ciudad',
      },
    );
    expect(r.estado).toBe(404);
    const n = await g.m.DB.prepare(
      'SELECT COUNT(*) AS n FROM conductor_bloqueos WHERE conductor_id = ? AND levantado_en IS NULL',
    )
      .bind(ajeno.id)
      .first<{ n: number }>();
    expect(Number(n?.n)).toBe(1);
  });
});
