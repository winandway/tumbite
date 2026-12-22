import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas, subirA } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';
import { ESQUEMA_FASE3 } from './esquemaFase3';
import {
  aprobadosNoElegibles,
  esperanAlConductor,
  faltaSubirPapelDelReparto,
  saludAprobadosNoElegibles,
  sqlAptos,
} from './aprobadosNoElegibles';

/**
 * C-APROBADOS-NO-ELEGIBLES (23 nov 2026, Richard): el canario ve en rojo a quien tiene la moto
 * aprobada y aun así no recibiría viajes, con su motivo; y dice lo MISMO que el reparto.
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  const e = { m, admin, cliente };
  expect((await abrirCaracas(e)).estado).toBe(201);
  const equipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  const rep = await m.cuenta('repartidor', 'Conductor de ejemplo');
  // Un conductor de verdad (los correos @ejemplo.com no cuentan en la salud: C-SALUD-SIN-CUENTAS-DE-EJEMPLO).
  await m.DB.prepare("UPDATE usuarios SET correo = 'conductor.real@gmail.com' WHERE id = ?")
    .bind(rep.id)
    .run();
  const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, rep.token);
  expect((await yo('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id })).estado).toBe(200);
  await yo('GET', '/datos/conductor/verificacion');
  // C-CARA-PARA-TRABAJAR: en Venezuela, la foto de la cara es lo primero (sin ella no hay reparto).
  await m.DB.prepare(
    "INSERT INTO kyc (usuario_id, estado, selfie) VALUES (?, 'sin_enviar', 'kyc/cara') ON CONFLICT(usuario_id) DO UPDATE SET selfie = 'kyc/cara'",
  )
    .bind(rep.id)
    .run();
  const v = await yo('POST', '/datos/conductor/vehiculos', {
    tipo: 'moto',
    marca: 'Motos Divoox',
    modelo: 'M150',
    anio: 2023,
    color: 'Negro',
    placa: `AB${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`,
    placaEstado: 'FL',
  });
  const id = v.datos.id as string;
  await subirA(e, `/datos/conductor/vehiculos/${id}/documentos?tipo=registro`, rep.token);
  const cola = await equipo('GET', '/datos/admin/vehiculos?estado=en_revision');
  const fila = cola.datos.vehiculos.find((x: { id: string }) => x.id === id);
  for (const d of fila.documentos)
    await equipo('PUT', `/datos/admin/vehiculos/${id}/documentos/${d.id}`, {
      estado: 'aprobado',
      venceEn: '2030-01-01',
    });
  expect((await equipo('PUT', `/datos/admin/vehiculos/${id}`, { estado: 'aprobado' })).estado).toBe(
    200,
  );
  const elegibleConectado = async () => {
    await m.DB.prepare(
      "UPDATE repartidores SET conectado = 1, lat = 10.5, lng = -66.9, ubicacion_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(rep.id)
      .run();
    const f = await m.DB.prepare('SELECT 1 AS si FROM conductores_elegibles WHERE conductor_id = ?')
      .bind(rep.id)
      .first<{ si: number }>();
    await m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?')
      .bind(rep.id)
      .run();
    return Boolean(f);
  };
  return { m, rep, id, elegibleConectado };
}

describe('C-APROBADOS-NO-ELEGIBLES: el canario dice lo mismo que el reparto', () => {
  it('la vista de aptos sale del mismo texto del reparto y se rompe si la vista cambia de forma', () => {
    const vista = ESQUEMA_FASE3.find((s) => s.includes('conductores_elegibles AS'));
    expect(sqlAptos()).not.toContain('conectado = 1');
    // C-APTO-SIN-CONECTAR: «apto» no mira la preferencia (estar conectado a cada servicio).
    expect(sqlAptos()).not.toContain('preferencias_servicio');
    expect(() => sqlAptos(vista?.replace('d.conectado = 1', 'd.conectado <> 0'))).toThrow(
      /cambió de forma/,
    );
  });

  it('moto aprobada y lista: fuera del canario, y el reparto la toma al conectarse', async () => {
    const s = await escenario();
    expect(await aprobadosNoElegibles(s.m.DB)).toEqual([]);
    expect(await saludAprobadosNoElegibles(s.m.DB)).toBe('ok');
    expect(await s.elegibleConectado()).toBe(true);
  });

  it('moto aprobada sin vehículo activo: rojo con su motivo, y el reparto tampoco la toma', async () => {
    const s = await escenario();
    await s.m.DB.prepare('UPDATE repartidores SET vehiculo_activo_id = NULL WHERE usuario_id = ?')
      .bind(s.rep.id)
      .run();
    const lista = await aprobadosNoElegibles(s.m.DB);
    expect(lista.map((x) => [x.conductorId, x.motivo])).toEqual([
      [s.rep.id, 'sin_vehiculo_activo'],
    ]);
    expect(await saludAprobadosNoElegibles(s.m.DB)).toBe('error');
    expect(await s.elegibleConectado()).toBe(false);
  });

  // C-APTO-SIN-CONECTAR (1 dic 2026): un conductor real de Guayana se desconectó de Comida y Moto y el
  // panel decía «Todavía no puede trabajar: le falta un requisito de su servicio». Desconectarse de un
  // servicio no es un problema: con solo conectarse, el reparto lo toma. No sale en el canario.
  it('desconectado de sus servicios (preferencia en 0): sigue apto y no sale en el canario', async () => {
    const s = await escenario();
    await s.m.DB.prepare('UPDATE preferencias_servicio SET activa = 0 WHERE conductor_id = ?')
      .bind(s.rep.id)
      .run();
    expect(await aprobadosNoElegibles(s.m.DB)).toEqual([]);
    expect(await saludAprobadosNoElegibles(s.m.DB)).toBe('ok');
  });
  // C-CANARIO-PEDIDO-AL-CONDUCTOR (15 dic 2026): el canario se puso en rojo (00:03 UTC) por un conductor real
  // de Guayana bloqueado a propósito por el equipo hasta que mande de nuevo su foto. Espera por él.
  it('C-CANARIO-PEDIDO-AL-CONDUCTOR: bloqueado por un pedido de reemplazo reciente no pone rojo; viejo o de otro tipo, sí', async () => {
    const s = await escenario();
    const bloquear = (motivo: string, desde: string) =>
      s.m.DB.prepare(
        `INSERT INTO conductor_bloqueos (id, conductor_id, motivo, desde, creado_por)
         VALUES (?, ?, ?, datetime('now', ?), ?)`,
      )
        .bind(crypto.randomUUID(), s.rep.id, motivo, desde, s.rep.id)
        .run();
    const limpiar = () =>
      s.m.DB.prepare('DELETE FROM conductor_bloqueos WHERE conductor_id = ?').bind(s.rep.id).run();
    await bloquear('pedido_reemplazo:foto_frente', '-1 hours');
    expect(await aprobadosNoElegibles(s.m.DB)).toEqual([]);
    expect(await saludAprobadosNoElegibles(s.m.DB, Date.now() + 3_600_000)).toBe('ok');
    // Hace semanas y nadie lo atendió: vuelve a salir.
    await limpiar();
    await bloquear('pedido_reemplazo:foto_frente', '-20 days');
    expect((await aprobadosNoElegibles(s.m.DB)).map((x) => x.motivo)).toEqual(['bloqueado']);
    // Un bloqueo de otra clase nunca se esconde.
    await limpiar();
    await bloquear('fraude', '-1 hours');
    expect((await aprobadosNoElegibles(s.m.DB)).map((x) => x.motivo)).toEqual(['bloqueado']);
  });
  it('C-SALUD-SIN-CUENTAS-DE-EJEMPLO: una cuenta de ejemplo o de guion se lista, pero no pone rojo', async () => {
    const s = await escenario();
    await s.m.DB.prepare('UPDATE repartidores SET vehiculo_activo_id = NULL WHERE usuario_id = ?')
      .bind(s.rep.id)
      .run();
    for (const correo of [
      'robot@recorrido.test',
      'demo.repartidor@ejemplo.com',
      'zz@prueba.invalid',
    ]) {
      await s.m.DB.prepare('UPDATE usuarios SET correo = ? WHERE id = ?')
        .bind(correo, s.rep.id)
        .run();
      expect(await saludAprobadosNoElegibles(s.m.DB, Date.now() + 3_600_000), correo).toBe('ok');
      expect((await aprobadosNoElegibles(s.m.DB))[0]?.deEjemplo).toBe(true);
    }
  });
});

// C-CANARIO-SOLO-LO-DEL-EQUIPO (22 dic 2026, Gerencia): el canario se puso en rojo por 4 conductores reales
// de Venezuela cuyo plazo de papeles venció: nunca subieron el registro, o su servicio está cerrado en su
// zona. Eso espera al CONDUCTOR (o a la apertura de su zona): sale como número, sin poner la salud en rojo.
// Un documento subido que espera la revisión del equipo SÍ es nuestro y sigue en rojo.
describe('C-CANARIO-SOLO-LO-DEL-EQUIPO: rojo solo lo que puede resolver el equipo', () => {
  const sinPlazo = (s: Awaited<ReturnType<typeof escenario>>) =>
    s.m.DB.prepare('DELETE FROM plazo_papeles WHERE conductor_id = ?').bind(s.rep.id).run();
  const delVehiculo = `vehiculo_id IN (SELECT vehiculo_activo_id FROM repartidores WHERE usuario_id = ?)`;
  const borrarRegistro = (s: Awaited<ReturnType<typeof escenario>>) =>
    s.m.DB.prepare(`DELETE FROM vehiculo_documentos WHERE tipo = 'registro' AND ${delVehiculo}`)
      .bind(s.rep.id)
      .run();
  const registroPendiente = (s: Awaited<ReturnType<typeof escenario>>) =>
    s.m.DB.prepare(
      `UPDATE vehiculo_documentos SET estado = 'pendiente' WHERE tipo = 'registro' AND ${delVehiculo}`,
    )
      .bind(s.rep.id)
      .run();

  it('plazo vencido y el registro nunca subido: le toca al conductor, no pone rojo y se cuenta aparte', async () => {
    const s = await escenario();
    await sinPlazo(s);
    await borrarRegistro(s);
    const lista = await aprobadosNoElegibles(s.m.DB);
    expect(lista.map((x) => [x.conductorId, x.motivo, x.espera])).toEqual([
      [s.rep.id, 'falta_papel_del_conductor', 'conductor'],
    ]);
    expect(await saludAprobadosNoElegibles(s.m.DB, Date.now() + 3_600_000)).toBe('ok');
    expect(await esperanAlConductor(s.m.DB)).toBe(1);
  });

  it('el registro subido y sin revisar es del equipo: sigue en rojo', async () => {
    const s = await escenario();
    await sinPlazo(s);
    await registroPendiente(s);
    const lista = await aprobadosNoElegibles(s.m.DB);
    expect(lista.map((x) => [x.motivo, x.espera])).toEqual([
      ['documento_pendiente_del_equipo', 'equipo'],
    ]);
    expect(await saludAprobadosNoElegibles(s.m.DB, Date.now() + 3_600_000)).toBe('error');
    expect(await esperanAlConductor(s.m.DB)).toBe(0);
  });

  it('su servicio está cerrado en su zona: no es error del equipo', async () => {
    const s = await escenario();
    await s.m.DB.prepare(
      "UPDATE servicios_zona SET estado = 'proximamente' WHERE zona_id = ? AND servicio_id IN ('moto', 'envios')",
    )
      .bind(CCS.id)
      .run();
    const lista = await aprobadosNoElegibles(s.m.DB);
    expect(lista.map((x) => [x.motivo, x.espera])).toEqual([
      ['servicio_cerrado_en_zona', 'conductor'],
    ]);
    expect(await saludAprobadosNoElegibles(s.m.DB, Date.now() + 3_600_000)).toBe('ok');
  });
});

// C-PLAZO-AVISA-LO-QUE-FALTA (22 dic 2026): el plazo decía «subió todo, solo falta la revisión del equipo» a
// quien nunca subió el registro y alargaba su plazo 7 días en vez de avisarle. Falta subir = sin documento.
describe('C-PLAZO-AVISA-LO-QUE-FALTA: lo que falta subir es del conductor', () => {
  it('sin registro subido le falta; subido (aunque sin revisar) o aprobado, no', async () => {
    const s = await escenario();
    const delVehiculo = `vehiculo_id IN (SELECT vehiculo_activo_id FROM repartidores WHERE usuario_id = ?)`;
    // El escenario cubría el seguro con el plazo: con el seguro y el registro aprobados, nada que subir.
    await s.m.DB.prepare(
      `INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado)
       SELECT 'seguro-de-prueba', vehiculo_activo_id, 'seguro', 'k-seguro', 'aprobado'
         FROM repartidores WHERE usuario_id = ?`,
    )
      .bind(s.rep.id)
      .run();
    expect(await faltaSubirPapelDelReparto(s.m.DB, s.rep.id)).toBe(false);
    await s.m.DB.prepare(
      `UPDATE vehiculo_documentos SET estado = 'pendiente' WHERE tipo = 'registro' AND ${delVehiculo}`,
    )
      .bind(s.rep.id)
      .run();
    expect(await faltaSubirPapelDelReparto(s.m.DB, s.rep.id)).toBe(false);
    await s.m.DB.prepare(
      `DELETE FROM vehiculo_documentos WHERE tipo = 'registro' AND ${delVehiculo}`,
    )
      .bind(s.rep.id)
      .run();
    expect(await faltaSubirPapelDelReparto(s.m.DB, s.rep.id)).toBe(true);
  });
});

describe('C-APROBADOS-NO-ELEGIBLES en la salud y el panel', () => {
  it('la salud lo muestra en rojo sin dar 503, y el panel lo lista con su motivo', async () => {
    const s = await escenario();
    await s.m.DB.prepare('UPDATE repartidores SET vehiculo_activo_id = NULL WHERE usuario_id = ?')
      .bind(s.rep.id)
      .run();
    const salud = await s.m.llamar('GET', '/datos/salud');
    expect(salud.datos.piezas.aprobadosNoElegibles).toBe('error');
    const admin = await s.m.cuenta('admin', 'Soporte Divoox');
    const panel = await s.m.llamar(
      'GET',
      '/datos/admin/repartidores/no-elegibles',
      undefined,
      admin.token,
    );
    expect(panel.estado).toBe(200);
    expect(panel.datos.conductores.map((x: { motivo: string }) => x.motivo)).toEqual([
      'sin_vehiculo_activo',
    ]);
    const conductor = await s.m.llamar(
      'GET',
      '/datos/admin/repartidores/no-elegibles',
      undefined,
      s.rep.token,
    );
    expect(conductor.estado).toBe(403);
  });
});
