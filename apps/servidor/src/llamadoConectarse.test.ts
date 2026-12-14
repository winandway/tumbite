import { afterEach, describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas, conductorListoVe, escenarioVe, pedirMotoVe } from './pruebas/motoVe';
import {
  AJUSTES_LLAMADO_DE_FABRICA,
  ajustesDeLoGuardado,
  debeDisparar,
  disparosDeZona,
  guardarAjustesLlamado,
  llamadoEnCurso,
  ordenarPorCercania,
  puedeLlamarALaHora,
  resumenLlamados,
  saludLlamado,
  textoGerente,
  textoLlamado,
  vueltaLlamadoConectarse,
} from './llamadoConectarse';
import { procesarAvisosGenerales } from './avisosGenerales';
import { usarTransporteAvisos } from './notificaciones';
import type { Env } from './env';

/**
 * C-LLAMADO-AUTOMATICO (14 dic 2026, Richard por Gerencia) — todos los países. El caso real de
 * Guayana: los pedidos se quedaban sin conductor (cancelados o vencidos) y, como ya no había ninguno
 * «buscando», el llamado del 30 nov nunca saltaba: el aviso a los desconectados lo mandó Gerencia a
 * mano. Ahora cuentan los que se quedaron sin conductor en 20 minutos, y uno buscando más de 4 minutos.
 * Comprobado en ROJO: con la regla vieja (solo los que siguen buscando, frente a los libres) el caso de
 * Guayana no llamaba a nadie; sin el orden por cercanía, con un solo lugar, se llamaba al de lejos.
 */
const TODO_EL_DIA = {
  ...AJUSTES_LLAMADO_DE_FABRICA,
  horaDesde: 0,
  horaHasta: 24,
};
/** Caracas, 4 de la mañana (madrugada). */
const MADRUGADA = new Date('2026-12-01T08:00:00Z');

async function escenario() {
  const e = await escenarioVe();
  expect((await abrirCaracas(e)).estado).toBe(201);
  await guardarAjustesLlamado(e.m.DB, TODO_EL_DIA);
  const cerca = await conductorListoVe(e, 100, 'Conductor Cerca');
  const lejos = await conductorListoVe(e, 100, 'Conductor Lejos');
  // Cuentas reales (las de correo de ejemplo nunca reciben llamados).
  const real = (id: string) =>
    e.m.DB.prepare('UPDATE usuarios SET correo = ? WHERE id = ?')
      .bind(`conductor-${id.slice(0, 8)}@correo-real.net`, id)
      .run();
  await real(cerca.rep.id);
  await real(lejos.rep.id);
  // Los dos se desconectan; su última ubicación queda: uno al lado de la plaza, el otro a 25 km.
  for (const c of [cerca, lejos])
    expect((await c.yo('POST', '/datos/repartidor/conectar', { conectado: false })).estado).toBe(
      200,
    );
  await e.m.DB.prepare(
    "UPDATE repartidores SET lat = 10.70, lng = -66.9036, ubicacion_en = datetime('now', '-3 hours') WHERE usuario_id = ?",
  )
    .bind(lejos.rep.id)
    .run();
  await e.m.DB.prepare(
    "UPDATE repartidores SET ubicacion_en = datetime('now', '-1 hours') WHERE usuario_id = ?",
  )
    .bind(cerca.rep.id)
    .run();
  const llamadosDe = (id: string) =>
    e.m.DB.prepare('SELECT * FROM llamados_conectarse WHERE conductor_id = ?')
      .bind(id)
      .all<{ conectado_en: string | null; disparo_id: string | null }>()
      .then((r) => r.results);
  /** El aviso del llamado que le toca a ese conductor (en la cola de los avisos generales). */
  const avisoDe = (id: string) =>
    e.m.DB.prepare(
      `SELECT a.titulo_es, a.cuerpo_es, a.titulo_en, a.cuerpo_en, a.boton, d.estado
         FROM avisos_generales_destinos d JOIN avisos_generales a ON a.id = d.aviso_id
        WHERE d.usuario_id = ? AND a.creado_por = 'llamado_automatico' ORDER BY a.rowid DESC`,
    )
      .bind(id)
      .first<{
        titulo_es: string;
        cuerpo_es: string;
        titulo_en: string;
        cuerpo_en: string;
        boton: string;
        estado: string;
      }>();
  /** Un pedido que el pasajero canceló hace un momento, después de buscar 3 minutos sin conductor. */
  let n = 0;
  const sinConductor = async () => {
    const p = await pedirMotoVe(e, 'efectivo');
    n++;
    const c = await e.m.llamar('POST', `/datos/viajes/${p.id}/cancelar`, {}, e.cliente.token, {
      'idempotency-key': `llamado-cancelar-${n}`,
    });
    expect(c.estado).toBe(200);
    await e.m.DB.prepare(
      "UPDATE operaciones SET creado_en = datetime('now', '-4 minutes'), actualizado_en = datetime('now', '-1 minutes') WHERE id = ?",
    )
      .bind(p.id)
      .run();
    return p;
  };
  /** Un pedido que sigue buscando desde hace `segundos`. */
  const buscando = async (segundos: number) => {
    const p = await pedirMotoVe(e, 'efectivo');
    await e.m.DB.prepare("UPDATE operaciones SET creado_en = datetime('now', ?) WHERE id = ?")
      .bind(`-${segundos} seconds`, p.id)
      .run();
    return p;
  };
  return { e, cerca, lejos, llamadosDe, avisoDe, sinConductor, buscando };
}

describe('C-LLAMADO-AUTOMATICO · reglas puras', () => {
  it('dispara con 2 sin conductor en la ventana o con uno buscando demasiado', () => {
    const a = AJUSTES_LLAMADO_DE_FABRICA;
    expect(debeDisparar(a, { buscando: 0, sinConductor: 2, largo: false })).toBe(true);
    expect(debeDisparar(a, { buscando: 1, sinConductor: 1, largo: true })).toBe(true);
    expect(debeDisparar(a, { buscando: 1, sinConductor: 1, largo: false })).toBe(false);
  });

  it('de madrugada (23 a 6, hora de la ciudad) no llama, salvo la ciudad que lo activó', () => {
    const a = AJUSTES_LLAMADO_DE_FABRICA;
    expect(puedeLlamarALaHora(a, 'VE-X', 4)).toBe(false);
    expect(puedeLlamarALaHora(a, 'VE-X', 23)).toBe(false);
    expect(puedeLlamarALaHora(a, 'VE-X', 22)).toBe(true);
    expect(puedeLlamarALaHora(a, 'VE-X', 6)).toBe(true);
    expect(puedeLlamarALaHora({ ...a, zonasMadrugada: ['VE-X'] }, 'VE-X', 4)).toBe(true);
  });

  it('los ajustes guardados antes pasan a los números nuevos sin perder su interruptor ni sus ciudades', () => {
    const viejo = {
      encendido: false,
      demandaMinima: 2,
      factor: 2,
      porPersonaDia: 1,
      horasEntre: 6,
      horaDesde: 6,
      horaHasta: 22,
      lotePorZona: 15,
      zonasApagadas: ['VE-X'],
    };
    expect(ajustesDeLoGuardado(viejo)).toEqual({
      ...AJUSTES_LLAMADO_DE_FABRICA,
      encendido: false,
      zonasApagadas: ['VE-X'],
    });
    expect(AJUSTES_LLAMADO_DE_FABRICA).toMatchObject({
      sinConductorMinimo: 2,
      minutosVentana: 20,
      minutosBuscando: 4,
      maxPorDisparo: 30,
      porPersonaDia: 3,
      horasEntre: 2,
      horaDesde: 6,
      horaHasta: 23,
      horasUbicacion: 48,
    });
  });

  it('el aviso dice números reales, en los dos idiomas; «cerca de ti» solo si es verdad', () => {
    const p = { servicio: 'carro', zona: 'Ciudad Ejemplo', minutos: 20, sinConductor: 3 };
    expect(textoLlamado('es', { ...p, buscando: 3, cerca: true }).cuerpo).toBe(
      'Hay 3 clientes pidiendo carro cerca de ti en Ciudad Ejemplo. Conéctate ahora.',
    );
    expect(textoLlamado('es', { ...p, buscando: 1, cerca: false }).cuerpo).toBe(
      'Hay 1 cliente pidiendo carro en Ciudad Ejemplo. Conéctate ahora.',
    );
    expect(textoLlamado('es', { ...p, buscando: 0, cerca: false }).cuerpo).toBe(
      'En los últimos 20 minutos, 3 clientes pidieron carro en Ciudad Ejemplo y no encontraron conductor. Conéctate ahora.',
    );
    expect(textoLlamado('en', { ...p, buscando: 3, cerca: true })).toEqual({
      titulo: 'You’re needed in Ciudad Ejemplo',
      cuerpo: '3 customers are requesting a car near you in Ciudad Ejemplo. Go online now.',
    });
    expect(
      textoGerente('es', {
        servicio: 'carro',
        zona: 'Ciudad Ejemplo',
        sinConductor: 3,
        llamados: 18,
      }).cuerpo,
    ).toBe('Faltan carros en Ciudad Ejemplo: 3 pedidos sin conductor; llamamos a 18 conductores.');
    expect(
      textoGerente('en', { servicio: 'moto', zona: 'Novi', sinConductor: 1, llamados: 0 }).cuerpo,
    ).toBe(
      'More motorcycle drivers needed in Novi: 1 request without a driver; there are no approved offline drivers to call right now.',
    );
  });

  it('primero los más cerca de los pedidos; los que no tienen ubicación reciente, al final', () => {
    const plaza = { lat: 10.4806, lng: -66.9036 };
    const orden = ordenarPorCercania(
      [
        { id: 'sin', lat: 10.48, lng: -66.9, reciente: false },
        { id: 'lejos', lat: 10.7, lng: -66.9036, reciente: true },
        { id: 'cerca', lat: 10.481, lng: -66.9036, reciente: true },
      ],
      [plaza],
    );
    expect(orden.map((c) => c.id)).toEqual(['cerca', 'lejos', 'sin']);
    expect(orden[2]?.km).toBeNull();
  });
});

describe('C-LLAMADO-AUTOMATICO · el llamado de verdad', () => {
  it('el caso de Guayana: dos pedidos sin conductor (ya nadie buscando) llaman a los desconectados, cerca primero', async () => {
    const { e, cerca, lejos, llamadosDe, avisoDe, sinConductor } = await escenario();
    await sinConductor();
    await sinConductor();
    const r = await vueltaLlamadoConectarse({} as never, e.m.DB);
    expect(r.disparos).toHaveLength(1);
    expect(r.disparos[0]).toMatchObject({ zonaId: CCS.id, servicioId: 'moto', sinConductor: 2 });
    expect(r.llamados).toBe(2);
    expect(await llamadosDe(cerca.rep.id)).toHaveLength(1);
    expect((await avisoDe(cerca.rep.id))?.cuerpo_es).toBe(
      `En los últimos 20 minutos, 2 clientes pidieron moto cerca de ti en ${CCS.nombre} y no encontraron conductor. Conéctate ahora.`,
    );
    // El de lejos (25 km) también es de la ciudad, pero su aviso no dice «cerca de ti».
    expect((await avisoDe(lejos.rep.id))?.cuerpo_es).toContain(`moto en ${CCS.nombre}`);
    // La misma ciudad no se vuelve a disparar enseguida, ni se le llama dos veces a nadie.
    expect((await vueltaLlamadoConectarse({} as never, e.m.DB)).llamados).toBe(0);
    expect(await llamadosDe(cerca.rep.id)).toHaveLength(1);
  });

  it('con el tope por disparo, va el más cercano', async () => {
    const { e, cerca, lejos, llamadosDe, sinConductor } = await escenario();
    await guardarAjustesLlamado(e.m.DB, { ...TODO_EL_DIA, maxPorDisparo: 1 });
    await sinConductor();
    await sinConductor();
    expect((await vueltaLlamadoConectarse({} as never, e.m.DB)).llamados).toBe(1);
    expect(await llamadosDe(cerca.rep.id)).toHaveLength(1);
    expect(await llamadosDe(lejos.rep.id)).toHaveLength(0);
  });

  it('un pedido buscando 5 minutos dispara; uno de 2 minutos solo, no', async () => {
    const { e, avisoDe, cerca, buscando } = await escenario();
    await buscando(120);
    expect((await vueltaLlamadoConectarse({} as never, e.m.DB)).disparos).toHaveLength(0);
    await e.m.DB.prepare("UPDATE operaciones SET creado_en = datetime('now', '-5 minutes')").run();
    const r = await vueltaLlamadoConectarse({} as never, e.m.DB);
    expect(r.disparos).toHaveLength(1);
    expect((await avisoDe(cerca.rep.id))?.cuerpo_es).toBe(
      `Hay 1 cliente pidiendo moto cerca de ti en ${CCS.nombre}. Conéctate ahora.`,
    );
    // Camila se lo dice al pasajero mientras dura el llamado.
    expect(await llamadoEnCurso(e.m.DB, CCS.id, 'moto')).toBe(true);
    expect(await llamadoEnCurso(e.m.DB, CCS.id, 'carro')).toBe(false);
  });

  it('para no molestar: tope de 2 horas, tope del día, de madrugada nada (salvo la ciudad que lo activa) y quien lo apaga', async () => {
    const { e, cerca, lejos, llamadosDe, sinConductor } = await escenario();
    await guardarAjustesLlamado(e.m.DB, AJUSTES_LLAMADO_DE_FABRICA);
    await sinConductor();
    await sinConductor();
    expect((await vueltaLlamadoConectarse({} as never, e.m.DB, MADRUGADA)).llamados).toBe(0);
    await guardarAjustesLlamado(e.m.DB, {
      ...AJUSTES_LLAMADO_DE_FABRICA,
      zonasMadrugada: [CCS.id],
    });
    expect((await lejos.yo('PUT', '/datos/repartidor/llamados', { recibir: false })).estado).toBe(
      200,
    );
    expect((await vueltaLlamadoConectarse({} as never, e.m.DB, MADRUGADA)).llamados).toBe(1);
    expect(await llamadosDe(lejos.rep.id)).toHaveLength(0);
    // Pasado el disparo (y sin dejar pasar 2 horas), otro disparo no lo vuelve a llamar.
    await e.m.DB.prepare(
      "UPDATE llamados_disparos SET creado_en = datetime('now', '-30 minutes')",
    ).run();
    expect((await vueltaLlamadoConectarse({} as never, e.m.DB, MADRUGADA)).llamados).toBe(0);
    // A las 3 horas, sí; y al cuarto del día, ya no.
    for (let i = 0; i < 2; i++) {
      await e.m.DB.prepare(
        "UPDATE llamados_conectarse SET creado_en = datetime('now', '-3 hours') WHERE conductor_id = ?",
      )
        .bind(cerca.rep.id)
        .run();
      await e.m.DB.prepare(
        "UPDATE llamados_disparos SET creado_en = datetime('now', '-30 minutes')",
      ).run();
      expect((await vueltaLlamadoConectarse({} as never, e.m.DB, MADRUGADA)).llamados).toBe(1);
    }
    expect(await llamadosDe(cerca.rep.id)).toHaveLength(3);
    await e.m.DB.prepare(
      "UPDATE llamados_conectarse SET creado_en = datetime('now', '-3 hours') WHERE conductor_id = ?",
    )
      .bind(cerca.rep.id)
      .run();
    await e.m.DB.prepare(
      "UPDATE llamados_disparos SET creado_en = datetime('now', '-30 minutes')",
    ).run();
    expect((await vueltaLlamadoConectarse({} as never, e.m.DB, MADRUGADA)).llamados).toBe(0);
  });

  it('nunca a quien está bloqueado, en pausa o ya llegó al tope de avisos generales', async () => {
    const { e, cerca, lejos, sinConductor } = await escenario();
    await e.m.DB.prepare('UPDATE repartidores SET pausado = 1 WHERE usuario_id = ?')
      .bind(lejos.rep.id)
      .run();
    for (let i = 0; i < 2; i++)
      await e.m.DB.prepare(
        `INSERT INTO avisos_generales_destinos (aviso_id, usuario_id, estado, enviado_en)
         VALUES (?, ?, 'enviado', datetime('now', '-1 hours'))`,
      )
        .bind(`aviso-${i}`, cerca.rep.id)
        .run();
    await sinConductor();
    await sinConductor();
    const r = await vueltaLlamadoConectarse({} as never, e.m.DB);
    // Hubo disparo, pero el de la pausa y el que ya tiene sus dos avisos del día no reciben nada.
    expect(r.disparos).toHaveLength(1);
    expect(r.llamados).toBe(0);
    // Nadie a quien llamar: el canario lo dice (la ciudad necesita conductores).
    expect((await saludLlamado(e.m.DB)).estado).toBe('sin_a_quien');
  });

  it('el Gerente de Zona lo sabe en su celular y en su panel; se mide quién se conectó y qué se salvó', async () => {
    const { e, cerca, buscando } = await escenario();
    const gerente = await e.m.cuenta('repartidor', 'Gerente Ejemplo');
    await e.m.DB.batch([
      e.m.DB.prepare(
        "INSERT INTO equipos (id, nombre, zona_id, lider_id, codigo, creado_por) VALUES ('eq-llamado', 'Equipo Ejemplo', ?, ?, 'EQUIPOLLAM', ?)",
      ).bind(CCS.id, gerente.id, e.admin.id),
      e.m.DB.prepare(
        "INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, cargo, inicio_en, nombrado_por) VALUES ('gz-llamado', ?, ?, 'eq-llamado', 'gerente', datetime('now'), ?)",
      ).bind(gerente.id, CCS.id, e.admin.id),
    ]);
    const p = await buscando(300);
    await vueltaLlamadoConectarse({} as never, e.m.DB);
    const aviso = await e.m.DB.prepare(
      "SELECT cuerpo_es FROM avisos_enviados WHERE usuario_id = ? AND titulo_es LIKE 'Faltan%'",
    )
      .bind(gerente.id)
      .first<{ cuerpo_es: string }>();
    expect(aviso?.cuerpo_es).toBe(
      `Faltan motos en ${CCS.nombre}: 1 pedido sin conductor; llamamos a 2 conductores.`,
    );
    // El conductor llamado se conecta y toma el pedido: se conectó por el llamado y el pedido se salvó.
    expect(
      (
        await cerca.yo('POST', '/datos/repartidor/conectar', {
          conectado: true,
          lat: 10.4806,
          lng: -66.9036,
        })
      ).estado,
    ).toBe(200);
    const ofertas = await e.m.llamar(
      'GET',
      '/datos/conductor/operaciones/ofertas',
      undefined,
      cerca.rep.token,
    );
    expect(ofertas.datos.ofertas[0]?.operacionId).toBe(p.id);
    expect((await cerca.paso(p.id, 'aceptar')).estado).toBe(200);
    expect(await resumenLlamados(e.m.DB)).toMatchObject({
      hoy: 2,
      hoyConectados: 1,
      disparosHoy: 1,
      salvadosHoy: 1,
    });
    const zona = await disparosDeZona(e.m.DB, CCS.id);
    expect(zona[0]).toMatchObject({
      servicio: 'moto',
      sinConductor: 1,
      llamados: 2,
      conectados: 1,
      salvados: 1,
    });
  });
});

describe('C-LLAMADO-AUTOMATICO · Camila se lo dice al pasajero', () => {
  it('con el llamado en curso, el mensaje dice «estamos llamando a conductores cerca de ti», en los dos idiomas', async () => {
    const { decidir, mensajeFijo } = await import('./asistenteBusqueda');
    const m = {
      servicio: 'carro',
      segundos: 90,
      hora: 15,
      conectados: 0,
      libres: 0,
      puedenRecibir: 0,
      kmCercano: null,
      ofrecidos: 0,
      rechazaron: 0,
      ignoraron: 0,
      ofertaAbierta: null,
      otro: null,
    };
    const sin = (llamando: boolean, idioma: 'es' | 'en') =>
      mensajeFijo(
        decidir({ ...m, llamando }, { subidaPosible: false }),
        { ...m, llamando },
        idioma,
        {
          cambio: false,
          subida: false,
        },
      );
    expect(sin(true, 'es')).toContain('Estamos llamando a conductores cerca de ti');
    expect(sin(true, 'en')).toContain('We’re calling drivers near you');
    expect(sin(false, 'es')).not.toContain('Estamos llamando');
    // Con conductores conectados que no pudieron tomarlo, también se lo dice.
    const ocupados = { ...m, conectados: 2, libres: 0, llamando: true };
    expect(
      mensajeFijo(decidir(ocupados, { subidaPosible: false }), ocupados, 'es', {
        cambio: false,
        subida: false,
      }),
    ).toContain('Estamos llamando a conductores cerca de ti.');
    // Cambia la llave: el mensaje se vuelve a redactar cuando empieza el llamado.
    expect(decidir({ ...m, llamando: true }, { subidaPosible: false }).clave).not.toBe(
      decidir({ ...m, llamando: false }, { subidaPosible: false }).clave,
    );
  });
});

describe('C-LLAMADO-AUTOMATICO + C-AVISOS-ESCALONADOS · nada sale de golpe', () => {
  afterEach(() => usarTransporteAvisos(null));

  it('el llamado entra a la cola de los avisos generales y el reloj lo reparte por tandas', async () => {
    const { e, cerca, lejos, sinConductor } = await escenario();
    // Los dos tienen Driver con avisos en su celular.
    for (const [c, token] of [
      [cerca, 'ExponentPushToken[llamado-cerca]'],
      [lejos, 'ExponentPushToken[llamado-lejos]'],
    ] as const)
      expect(
        (
          await e.m.llamar(
            'POST',
            '/datos/cuentas/dispositivo',
            { token, plataforma: 'android' },
            c.rep.token,
            { 'x-tumbite-app': 'repartidor/0.1.100 android' },
          )
        ).estado,
      ).toBeLessThan(300);
    const salieron: { to: string; title: string; data: Record<string, string> }[] = [];
    usarTransporteAvisos(async (url, init) => {
      if (String(url).includes('getReceipts'))
        return new Response(JSON.stringify({ data: {} }), { status: 200 });
      const lote = JSON.parse(String(init.body)) as typeof salieron;
      salieron.push(...lote);
      return new Response(
        JSON.stringify({
          data: lote.map((_, i) => ({ status: 'ok', id: `t-${salieron.length}-${i}` })),
        }),
        { status: 200 },
      );
    });
    await sinConductor();
    await sinConductor();
    // (Al pedir, el aviso «un pasajero espera cerca» ya salió de cinco en cinco: no es del llamado.)
    salieron.length = 0;
    const env = { DB: e.m.DB } as unknown as Env;
    expect((await vueltaLlamadoConectarse(env, e.m.DB)).llamados).toBe(2);
    // El llamado NO manda nada de golpe: los dos quedan en la cola.
    expect(salieron).toHaveLength(0);
    const pendientes = await e.m.DB.prepare(
      `SELECT COUNT(*) AS n FROM avisos_generales_destinos d JOIN avisos_generales a ON a.id = d.aviso_id
        WHERE a.creado_por = 'llamado_automatico' AND d.estado = 'pendiente'`,
    ).first<{ n: number }>();
    expect(Number(pendientes?.n)).toBe(2);
    // El reloj reparte por tandas: con una tanda de uno, sale uno por vuelta.
    await procesarAvisosGenerales(env, e.m.DB, 1);
    expect(salieron.filter((x) => x.data.tipo === 'llamado_conectarse')).toHaveLength(1);
    await procesarAvisosGenerales(env, e.m.DB, 1);
    const llamados = salieron.filter((x) => x.data.tipo === 'llamado_conectarse');
    expect(llamados).toHaveLength(2);
    // Al tocarlo abre el inicio de Driver («Desliza para conectarte»), con su texto verdadero.
    for (const x of llamados) {
      expect(x.data.tipo).toBe('llamado_conectarse');
      expect([`Te necesitan en ${CCS.nombre}`, `You’re needed in ${CCS.nombre}`]).toContain(
        x.title,
      );
    }
  });

  it('los avisos del llamado no llenan la lista de «Avisos a conductores» del equipo', async () => {
    const { e, sinConductor } = await escenario();
    await sinConductor();
    await sinConductor();
    await vueltaLlamadoConectarse({} as never, e.m.DB);
    const lista = await e.m.llamar(
      'GET',
      '/datos/admin/avisos-conductores',
      undefined,
      e.admin.token,
    );
    expect(lista.estado).toBe(200);
    expect(
      (lista.datos.avisos as { tituloEs?: string; titulo_es?: string }[]).filter((a) =>
        String(a.tituloEs ?? a.titulo_es ?? '').startsWith('Te necesitan'),
      ),
    ).toHaveLength(0);
  });
});
