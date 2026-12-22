import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas, subirA } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';
import { barraActivacion, regalosAtrasados } from './activacion';
import { type FichaKyc, fichaKyc } from './kycSimple';

/**
 * C-KYC-SIMPLE (28 nov 2026, Richard con la ficha de un conductor de Venezuela) — todos los países.
 * Tres candados:
 * - C-KYC-LUZ-PERMISO: la luz «Puede trabajar» es exactamente lo que el reparto haría.
 * - C-KYC-SIN-BOTON: nada que le toque al equipo se queda sin su acción.
 * - C-KYC-IGUAL-ARRIBA-Y-ABAJO: lo que la luz dice que falta es lo mismo que la lista muestra.
 */
async function escenario({ conSaldo = true }: { conSaldo?: boolean } = {}) {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  const e = { m, admin, cliente };
  expect((await abrirCaracas(e)).estado).toBe(201);
  const equipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  const rep = await m.cuenta('repartidor', 'Conductor de ejemplo');
  const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, rep.token);
  expect((await yo('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id })).estado).toBe(200);
  await yo('GET', '/datos/conductor/verificacion');
  // Su identidad ya aprobada: lo único por decidir es la moto (el caso real de Tucaní).
  await m.DB.prepare(
    "INSERT INTO kyc (usuario_id, estado, doc_frente, selfie, enviado_en, revisado_en) VALUES (?, 'aprobado', 'kyc/doc', 'kyc/cara', datetime('now', '-2 hours'), datetime('now'))",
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
  // Un conductor listo de verdad tiene saldo para la comisión (C-SALDO-OFERTAS, C-BARRA-SALDO).
  if (conSaldo)
    await m.DB.prepare(
      "INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia) VALUES (?, ?, 'prepago', 'VE', 'USD', 10000, 'recarga', ?)",
    )
      .bind(`rec-${rep.id}`, rep.id, `rec-${rep.id}`)
      .run();
  await subirA(e, `/datos/conductor/vehiculos/${id}/documentos?tipo=registro`, rep.token);
  const aprobarMoto = async () => {
    const cola = await equipo('GET', '/datos/admin/vehiculos?estado=en_revision');
    const fila = cola.datos.vehiculos.find((x: { id: string }) => x.id === id);
    for (const d of fila.documentos)
      await equipo('PUT', `/datos/admin/vehiculos/${id}/documentos/${d.id}`, {
        estado: 'aprobado',
        venceEn: '2030-01-01',
      });
    expect(
      (await equipo('PUT', `/datos/admin/vehiculos/${id}`, { estado: 'aprobado' })).estado,
    ).toBe(200);
  };
  /** Lo que haría el reparto si se conectara ahora mismo (la vista real, conectado). */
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
  const menu = async () => {
    const r = await equipo('GET', '/datos/panel/avisos');
    return (
      (r.datos.menu as { clave: string; cantidad: number }[]).find(
        (x) => x.clave === 'verifications',
      )?.cantidad ?? 0
    );
  };
  return { m, admin, cliente, rep, id, equipo, yo, aprobarMoto, elegibleConectado, menu };
}

/** Las reglas que valen en CUALQUIER estado de la ficha. */
function revisarFicha(f: FichaKyc) {
  // C-KYC-SIN-BOTON
  for (const d of f.documentos) {
    if (d.quien === 'equipo') expect(d.accion, `${d.clave} sin acción`).not.toBeNull();
    if (d.estado === 'revision') expect(d.quien, d.clave).toBe('equipo');
    if (d.estado === 'aprobado') expect(d.frena, d.clave).toBe(false);
  }
  // C-KYC-IGUAL-ARRIBA-Y-ABAJO
  if (f.luz.puede) {
    expect(f.luz.faltan).toEqual([]);
    expect(f.documentos.filter((d) => d.frena)).toEqual([]);
  }
  const falta = new Set(f.luz.faltan.map((x) => x.clave));
  const doc = (c: string) => f.documentos.find((d) => d.clave === c)!;
  if (!falta.has('identidad')) {
    expect(doc('cedula').estado).toBe('aprobado');
    expect(doc('cara').estado).toBe('aprobado');
  }
  if (f.luz.faltan.some((x) => x.clave === 'identidad' && x.quien === 'equipo')) {
    expect(doc('cedula').estado).toBe('revision');
    expect(doc('cara').estado).toBe('revision');
  }
  if (f.luz.faltan.some((x) => x.clave === 'vehiculo_aprobado' && x.quien === 'equipo'))
    expect(doc('vehiculo')).toMatchObject({ estado: 'revision', quien: 'equipo', frena: true });
  if (!falta.has('vehiculo') && !falta.has('vehiculo_aprobado') && !f.luz.puede)
    expect(doc('vehiculo').frena).toBe(false);
}

describe('C-KYC-SIMPLE: una ficha, una luz, el mismo cálculo que el reparto', () => {
  it('moto en revisión: luz roja, «le falta» la moto y le toca al equipo; abajo la moto en revisión con su botón', async () => {
    const s = await escenario();
    const f = await fichaKyc(s.m.DB, s.rep.id);
    expect(f.luz.puede).toBe(false);
    expect(f.luz.puede).toBe(await s.elegibleConectado());
    expect(f.luz.faltan).toContainEqual({ clave: 'vehiculo_aprobado', quien: 'equipo' });
    const moto = f.documentos.find((d) => d.clave === 'vehiculo')!;
    expect(moto).toMatchObject({ estado: 'revision', quien: 'equipo', frena: true });
    expect(moto.accion).toEqual({ tipo: 'vehiculo', vehiculoId: s.id });
    // El vehículo va DENTRO de la lista, en orden: cédula, cara, licencia, seguro, vehículo, fotos y título.
    expect(f.documentos.map((d) => d.clave)).toEqual([
      'cedula',
      'cara',
      'licencia',
      'seguro',
      'vehiculo',
      'foto_frente',
      'foto_placa',
      'registro',
    ]);
    const titulo = f.documentos.find((d) => d.clave === 'registro')!;
    expect(titulo).toMatchObject({ estado: 'revision', quien: 'equipo' });
    expect(titulo.accion?.tipo).toBe('vehiculo_doc');
    expect(titulo.fotos).toHaveLength(1);
    revisarFicha(f);
  });

  // C-VENCIDO-POR-FECHA y C-LICENCIA-CON-SU-NOMBRE (1 dic 2026, conductor real de Guayana): su licencia
  // vence en 2029 y la ficha decía «No cuadra · Parece vencido»; y la tarjeta de su licencia de MOTO se
  // llamaba «Licencia de conducir», que es otro papel (el del servicio Carro).
  it('la licencia de moto con fecha futura: no sale vencida ni en rojo, y la tarjeta dice cuál es', async () => {
    const s = await escenario();
    await s.m.DB.prepare(
      `INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, estado, ia_color, ia_clase, ia_confianza, ia_json)
       VALUES ('vf-lic', ?, 'licencia_frente', 'verificacion/ejemplo/licencia', 'US', 'vigente', 'rojo', 'licencia_frente', 100, ?)`,
    )
      .bind(
        s.rep.id,
        JSON.stringify({
          clase: 'licencia_frente',
          legible: true,
          vencido: 'si',
          vence: '2029-04-08',
          nombre: 'CONDUCTOR DE EJEMPLO',
          numero: 'EJEMPLO01',
          fotoDeOtraFoto: false,
          confianza: 100,
        }),
      )
      .run();
    const f = await fichaKyc(s.m.DB, s.rep.id);
    const lic = f.documentos.find((d) => d.clave === 'licencia')!;
    expect(lic.tipoLicencia).toBe('licencia_moto');
    expect(lic.ia).toMatchObject({ vence: '2029-04-08', vencido: false, color: 'verde' });
  });

  it('al aprobar la moto: luz verde «Puede trabajar», igual que el reparto, y nada frena', async () => {
    const s = await escenario();
    await s.aprobarMoto();
    const f = await fichaKyc(s.m.DB, s.rep.id);
    expect(f.luz.puede).toBe(true);
    expect(await s.elegibleConectado()).toBe(true);
    expect(f.luz.puede).toBe((await barraActivacion(s.m.DB, s.rep.id)).listo);
    expect(f.documentos.find((d) => d.clave === 'vehiculo')?.estado).toBe('aprobado');
    revisarFicha(f);
  });

  // C-DOS-VEHICULOS (1 dic 2026, Richard con el primer carro aprobado en San Félix: «hay que darle
  // protagonismo a los dos tipos de vehículos»): la ficha trae SIEMPRE moto y carro; el activo con el que
  // trabaja en verde y el otro con lo que le falta.
  it('moto y carro en la ficha: la moto activa en verde; el carro dice qué le falta', async () => {
    const s = await escenario();
    await s.aprobarMoto();
    let f = await fichaKyc(s.m.DB, s.rep.id);
    expect(f.vehiculos.map((v) => v.tipo)).toEqual(['moto', 'carro']);
    expect(f.vehiculos[0]).toMatchObject({ tipo: 'moto', activo: true, faltan: [] });
    expect(f.vehiculos[1]).toMatchObject({ tipo: 'carro', activo: false });
    expect(f.vehiculos[1]?.faltan).toEqual(['registrar', 'licencia']);
    // Registra un carro y lo manda: el carro pasa a «que el equipo lo revise».
    await s.m.DB.prepare(
      `INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, placa, estado)
       VALUES ('v-carro', ?, 'carro', 'Marca', 'Modelo', 'EJEMPLO01', 'en_revision')`,
    )
      .bind(s.rep.id)
      .run();
    f = await fichaKyc(s.m.DB, s.rep.id);
    expect(f.vehiculos[1]).toMatchObject({ tipo: 'carro', activo: false, placa: 'EJEMPLO01' });
    expect(f.vehiculos[1]?.faltan).toEqual(['revision', 'licencia']);
  });

  it('sin saldo: la luz sigue roja aunque todo esté aprobado (el reparto lo salta), y dice que le toca a él', async () => {
    const s = await escenario({ conSaldo: false });
    await s.aprobarMoto();
    const f = await fichaKyc(s.m.DB, s.rep.id);
    expect(f.luz.puede).toBe(false);
    expect(f.luz.faltan).toContainEqual({ clave: 'saldo', quien: 'conductor' });
    revisarFicha(f);
  });

  it('identidad por decidir: arriba «le toca al equipo» y abajo cédula y cara en revisión, con su botón', async () => {
    const s = await escenario();
    await s.m.DB.prepare("UPDATE kyc SET estado = 'pendiente' WHERE usuario_id = ?")
      .bind(s.rep.id)
      .run();
    const f = await fichaKyc(s.m.DB, s.rep.id);
    expect(f.luz.faltan).toContainEqual({ clave: 'identidad', quien: 'equipo' });
    const cedula = f.documentos.find((d) => d.clave === 'cedula')!;
    expect(cedula).toMatchObject({ estado: 'revision', quien: 'equipo', frena: true });
    expect(cedula.accion?.tipo).toBe('identidad');
    revisarFicha(f);
  });

  it('sin vehículo: «le toca al conductor: enviar su moto», dentro de la misma lista', async () => {
    const s = await escenario();
    await s.m.DB.prepare("UPDATE vehiculos SET estado = 'retirado' WHERE id = ?").bind(s.id).run();
    const f = await fichaKyc(s.m.DB, s.rep.id);
    expect(f.luz.puede).toBe(false);
    const moto = f.documentos.find((d) => d.clave === 'vehiculo')!;
    expect(moto).toMatchObject({ estado: 'falta', quien: 'conductor', frena: true });
    revisarFicha(f);
  });

  it('las rutas: la ficha y las luces de la lista salen del mismo cálculo; un conductor no las ve', async () => {
    const s = await escenario();
    const r = await s.equipo('GET', `/datos/admin/conductores/${s.rep.id}/kyc`);
    expect(r.estado).toBe(200);
    expect(r.datos.luz.puede).toBe(false);
    const l = await s.equipo('GET', `/datos/admin/conductores/luces?ids=${s.rep.id}`);
    expect(l.estado).toBe(200);
    expect(l.datos.luces[s.rep.id]).toEqual(r.datos.luz);
    await s.aprobarMoto();
    const l2 = await s.equipo('GET', `/datos/admin/conductores/luces?ids=${s.rep.id}`);
    expect(l2.datos.luces[s.rep.id].puede).toBe(true);
    const ajeno = await s.m.llamar(
      'GET',
      `/datos/admin/conductores/${s.rep.id}/kyc`,
      undefined,
      s.rep.token,
    );
    expect(ajeno.estado).toBe(403);
  });

  it('«Pedir de nuevo» le llega al conductor con su motivo (C-KYC-PEDIR-LLEGA)', async () => {
    const s = await escenario();
    const r = await s.equipo('POST', `/datos/admin/conductores/${s.rep.id}/kyc/pedido`, {
      clave: 'registro',
      motivo: 'La foto salió borrosa',
    });
    expect(r.estado).toBe(200);
    const aviso = await s.m.DB.prepare(
      "SELECT cuerpo_es FROM avisos_enviados WHERE usuario_id = ? AND cuerpo_es LIKE '%borrosa%'",
    )
      .bind(s.rep.id)
      .first<{ cuerpo_es: string }>();
    expect(aviso?.cuerpo_es).toContain('el título o registro del vehículo');
  });

  // C-PEDIDO-A-LA-VISTA (7 dic 2026, Richard con la ficha de un conductor de Guayana: «yo lo pedí de
  // nuevo y arriba debería salir pendiente en amarillo, no en verde. Al conductor debería salirle que
  // se lo tiene que volver a enviar»). El pedido se guardaba, pero nadie lo leía: la tarjeta seguía
  // «Aprobado» y la app del conductor no le enseñaba nada que corregir.
  it('pedir de nuevo una foto ya aprobada: la ficha dice «pedido», el conductor la ve por corregir y sigue trabajando', async () => {
    const s = await escenario();
    for (const tipo of ['foto_frente', 'foto_placa'])
      await subirA(
        { m: s.m } as Parameters<typeof subirA>[0],
        `/datos/conductor/vehiculos/${s.id}/documentos?tipo=${tipo}`,
        s.rep.token,
      );
    await s.aprobarMoto();
    const antes = await fichaKyc(s.m.DB, s.rep.id);
    expect(antes.documentos.find((d) => d.clave === 'foto_frente')?.estado).toBe('aprobado');
    const r = await s.equipo('POST', `/datos/admin/conductores/${s.rep.id}/kyc/pedido`, {
      clave: 'foto_frente',
      motivo: 'No es la foto de la moto',
    });
    expect(r.estado).toBe(200);
    const f = await fichaKyc(s.m.DB, s.rep.id);
    const foto = f.documentos.find((d) => d.clave === 'foto_frente')!;
    expect(foto).toMatchObject({
      estado: 'pedido',
      quien: 'conductor',
      motivo: 'No es la foto de la moto',
      frena: false,
    });
    expect(foto.pedido?.venceEn).toBeTruthy();
    expect(foto.pedido?.bloquea).toBe(false);
    // C-PEDIR-NO-QUITA-VERDE: mientras corre su plazo sigue pudiendo trabajar.
    expect(f.luz.puede).toBe(true);
    // Su app (la ya publicada) enseña «Hay que corregir», el motivo y los botones de subir.
    const v = await s.m.llamar('GET', '/datos/conductor/vehiculos', undefined, s.rep.token);
    const docs = (
      v.datos as { vehiculos: { documentos: { tipo: string; estado: string; motivo: string }[] }[] }
    ).vehiculos.flatMap((x) => x.documentos);
    expect(docs.find((d) => d.tipo === 'foto_frente')).toMatchObject({
      estado: 'rechazado',
      motivo: 'No es la foto de la moto',
    });
    expect(docs.find((d) => d.tipo === 'foto_placa')?.estado).toBe('aprobado');
  });

  it('al aprobar lo último: «Tu cuenta fue activada, ya puedes trabajar», una sola vez (C-KYC-ACTIVADO)', async () => {
    const s = await escenario();
    await s.aprobarMoto();
    const { results } = await s.m.DB.prepare(
      "SELECT titulo_es, cuerpo_es FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'conductor_activado'",
    )
      .bind(s.rep.id)
      .all<{ titulo_es: string; cuerpo_es: string }>();
    expect(results).toHaveLength(1);
    expect(results[0]?.titulo_es).toBe('Tu cuenta fue activada');
    expect(results[0]?.cuerpo_es).toContain('Ya puedes trabajar');
  });
});

describe('C-REGALO-ARRANQUE-SIN-SALDO: el regalo de arranque no exige saldo para regalar saldo', () => {
  const encender = (s: Awaited<ReturnType<typeof escenario>>) =>
    s.m.DB.prepare(
      `INSERT INTO regalo_conductor_nuevo (zona_id, monto, presupuesto, activo, tope_diario, encendido_en)
       VALUES (?, 500, 30000, 1, 5000, datetime('now', '-1 day'))`,
    )
      .bind(CCS.id)
      .run();
  const regalo = (s: Awaited<ReturnType<typeof escenario>>) =>
    s.m.DB.prepare(
      "SELECT monto FROM cargas_saldo_conductor WHERE conductor_id = ? AND tipo = 'regalo_nuevo'",
    )
      .bind(s.rep.id)
      .first<{ monto: number }>();

  it('al aprobar lo último, sin saldo: recibe el regalo, queda activo y le llega «Te regalamos…»', async () => {
    const s = await escenario({ conSaldo: false });
    await encender(s);
    await s.aprobarMoto();
    expect((await regalo(s))?.monto).toBe(500);
    const f = await fichaKyc(s.m.DB, s.rep.id);
    expect(f.luz.puede).toBe(true);
    expect(await s.elegibleConectado()).toBe(true);
    const aviso = await s.m.DB.prepare(
      "SELECT titulo_es FROM avisos_enviados WHERE usuario_id = ? AND titulo_es LIKE 'Te regalamos%'",
    )
      .bind(s.rep.id)
      .first<{ titulo_es: string }>();
    expect(aviso?.titulo_es).toContain('de saldo');
  });

  it('la vuelta de cada hora se lo da a quien ya cumplía y quedó atrás, una sola vez', async () => {
    const s = await escenario({ conSaldo: false });
    await s.aprobarMoto();
    expect(await regalo(s)).toBeNull();
    await encender(s);
    // La cuenta se creó antes de encenderlo en esta prueba: se corre la fecha para que cuente como nueva.
    await s.m.DB.prepare(
      "UPDATE regalo_conductor_nuevo SET encendido_en = datetime('now', '-2 days') WHERE zona_id = ?",
    )
      .bind(CCS.id)
      .run();
    expect(await regalosAtrasados(undefined, s.m.DB)).toEqual([s.rep.id]);
    expect((await regalo(s))?.monto).toBe(500);
    expect(await regalosAtrasados(undefined, s.m.DB)).toEqual([]);
  });

  it('C-REGALO-AL-MIRAR: quien termina lo suyo sin una decisión del equipo lo recibe al abrir Driver', async () => {
    // Lo vivido en la prueba real del 30 nov (Puerto Ordaz): el conductor activó su moto él mismo y su
    // inicio le pedía «Recarga saldo» hasta la vuelta del reloj (y a las cuentas de prueba, nunca).
    const s = await escenario({ conSaldo: false });
    await s.aprobarMoto();
    expect(await regalo(s)).toBeNull();
    await encender(s);
    await s.m.DB.prepare(
      "UPDATE regalo_conductor_nuevo SET encendido_en = datetime('now', '-2 days') WHERE zona_id = ?",
    )
      .bind(CCS.id)
      .run();
    const r = await s.yo('GET', '/datos/conductor/que-te-falta');
    expect(r.estado).toBe(200);
    expect((await regalo(s))?.monto).toBe(500);
    // Lo que ve ya no le pide saldo: el regalo lo cubre.
    expect((r.datos.faltas as { clave: string }[]).map((f) => f.clave)).not.toContain('sin_saldo');
    // Una sola vez en la vida: mirar otra vez no regala otra vez.
    await s.yo('GET', '/datos/conductor/que-te-falta');
    const n = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM cargas_saldo_conductor WHERE conductor_id = ? AND tipo = 'regalo_nuevo'",
    )
      .bind(s.rep.id)
      .first<{ n: number }>();
    expect(n?.n).toBe(1);
  });

  it('a quien le falta algo más que el saldo, no se le regala todavía', async () => {
    const s = await escenario({ conSaldo: false });
    await encender(s);
    expect(await regalosAtrasados(undefined, s.m.DB)).toEqual([]);
    expect(await regalo(s)).toBeNull();
  });
});

it('un gerente que también conduce conserva la placa, las fotos y el seguro pendiente en su ficha', async () => {
  const s = await escenario();
  await s.aprobarMoto();
  expect(
    (await s.equipo('POST', '/datos/admin/gerentes-zona', { usuarioId: s.rep.id, zonaId: CCS.id }))
      .estado,
  ).toBeLessThan(300);
  for (const tipo of ['seguro', 'foto_frente', 'foto_placa'])
    await subirA(s, `/datos/conductor/vehiculos/${s.id}/documentos?tipo=${tipo}`, s.rep.token);
  const f = await fichaKyc(s.m.DB, s.rep.id);
  expect((await barraActivacion(s.m.DB, s.rep.id)).gerente).toBe(true);
  expect(f.luz.gerente).toBeUndefined();
  expect(f.vehiculos.find((v) => v.tipo === 'moto')?.placa).toBeTruthy();
  for (const clave of ['seguro', 'foto_frente', 'foto_placa']) {
    const d = f.documentos.find((x) => x.clave === clave);
    expect(d?.fotos.length).toBeGreaterThan(0);
    expect(d?.accion).toMatchObject({ tipo: 'vehiculo_doc', vehiculoId: s.id });
    expect(d?.estado).toBe('revision');
    const url = d!.fotos[0]!.url;
    const abrir = (token: string) =>
      s.m.crudo(url, { headers: { authorization: `Bearer ${token}` } });
    expect((await abrir(s.admin.token)).status).toBe(200);
    expect([401, 403, 404]).toContain((await abrir(s.cliente.token)).status);
  }
});
