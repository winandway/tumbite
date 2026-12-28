import { afterEach, describe, expect, it, vi } from 'vitest';
import { COMPONENTES_ESTADO, type IncidentePublico } from '@tumbite/compartido';
import { mundo } from './pruebas/ayuda';
import {
  UMBRAL_COMPONENTE,
  UMBRAL_SATURACION,
  calcularEstadoPublico,
  componenteDeRuta,
  conEstadoInicial,
  crearIncidente,
  diasDe,
  estadoPublicoToca,
  guardarMedicion,
  jsonEnScript,
  medir,
  olvidarSondas,
  recibirSondas,
  olvidarCacheEstado,
  palabraProhibida,
  vueltaEstadoPublico,
  medicionLeToca,
} from './estadoPublico';
import { AUDIENCIA_ESTADO, REPOSITORIO_DIVOOX, usarLlavesOidc } from './oidcGithub';

/**
 * C-PAGINA-ESTADO (15 dic 2026, Richard por Gerencia, tras la saturación de la base de 21:27 UTC) —
 * todos los países. Fija: la franja cambia de color con la detección y con los incidentes del equipo
 * (verde → amarillo → rojo → verde al resolver, con «desde»); mirar no escribe y se sirve de la
 * caché; la respuesta pública no lleva nada interno; el texto público rechaza palabras internas; el
 * reloj abre y calma el incidente automático; y la publicación firmada abre su mantenimiento corto.
 */
type M = ReturnType<typeof mundo>;

async function errores(m: M, n: number, ruta: string, mensaje = 'fallo de prueba') {
  for (let i = 0; i < n; i++)
    await m.DB.prepare(
      "INSERT INTO errores_servidor (metodo, ruta, mensaje, pila) VALUES ('GET', ?, ?, 'pila secreta')",
    )
      .bind(ruta, mensaje)
      .run();
}

/** C-ESTADO-MEDIDO: la página solo sabe lo que se midió; así corre la medición de un minuto. */
async function medida(m: M, ahora = Date.now()) {
  await guardarMedicion(m.DB, await medir(m.DB, ahora));
  olvidarCacheEstado(m.DB);
}

async function equipo(m: M) {
  const a = await m.cuenta('admin');
  return a.token;
}

const nuevo = (extra: Record<string, unknown> = {}) => ({
  tipo: 'incidente',
  tituloEs: 'Errores intermitentes en las apps y el panel',
  tituloEn: 'Intermittent errors in the apps and dashboards',
  componentes: ['pagos'],
  gravedad: 'mayor',
  estado: 'investigando',
  textoEs: 'Estamos investigando errores al pagar.',
  textoEn: 'We are investigating payment errors.',
  ...extra,
});

describe('C-PAGINA-ESTADO: la franja y los componentes', () => {
  it('cada ruta cae en su componente público', () => {
    expect(componenteDeRuta('/datos/repartidor/estado')).toBe('driver');
    expect(componenteDeRuta('/datos/conductor/panel-servicios')).toBe('driver');
    expect(componenteDeRuta('/datos/mi-restaurante/menu')).toBe('restaurantes');
    expect(componenteDeRuta('/datos/pedidos/:id/pago-comida')).toBe('pagos');
    expect(componenteDeRuta('/datos/stripe/aviso')).toBe('pagos');
    expect(componenteDeRuta('/datos/repartidor/saldo-prepago')).toBe('pagos');
    expect(componenteDeRuta('/datos/avisos')).toBe('notificaciones');
    expect(componenteDeRuta('/datos/viajes/cotizar')).toBe('clientes');
    expect(componenteDeRuta('/datos/admin/resumen')).toBe('web');
    expect(componenteDeRuta('/datos/v1/flex/envios')).toBe('flex');
    expect(componenteDeRuta('/datos/repartidor/ubicacion')).toBe('gps');
    expect(componenteDeRuta('/datos/repartidor/ofertas/:id/aceptar')).toBe('despacho');
  });

  it('C-ESTADO-MEDIDO: sin medición dice «Sin datos», nunca verde; medido y sano, verde', async () => {
    const m = mundo();
    await equipo(m);
    let e = await calcularEstadoPublico(m.DB);
    expect(e.general).toBe('sin_datos');
    expect(e.comprobado).toBeNull();
    expect(e.componentes.every((c) => c.nivel === 'sin_datos')).toBe(true);
    await medida(m);
    e = await calcularEstadoPublico(m.DB);
    expect(e.general).toBe('operativo');
    expect(e.comprobado).not.toBeNull();
    // C-ESTADO-MEDICION-10-MIN: se mide cada 10 minutos; a los 25 sigue vigente y pasados los 30
    // vuelve a «Sin datos».
    olvidarCacheEstado(m.DB);
    expect((await calcularEstadoPublico(m.DB, Date.now() + 25 * 60_000)).general).toBe('operativo');
    olvidarCacheEstado(m.DB);
    const vieja = await calcularEstadoPublico(m.DB, Date.now() + 31 * 60_000);
    expect(vieja.general).toBe('sin_datos');
    expect(vieja.comprobado).toBe(e.comprobado);
  });

  it('verde sin nada; amarillo y rojo por ráfagas; la base ocupada pinta todo', async () => {
    const m = mundo();
    await equipo(m);
    await medida(m);
    let e = await calcularEstadoPublico(m.DB);
    expect(e.general).toBe('operativo');
    expect(e.desde).toBeNull();
    expect(e.componentes.map((c) => c.clave)).toEqual([
      'clientes',
      'driver',
      'restaurantes',
      'flex',
      'despacho',
      'pagos',
      'gps',
      'notificaciones',
      'web',
      'base',
    ]);

    await errores(m, UMBRAL_COMPONENTE.degradado, '/datos/repartidor/estado');
    await medida(m);
    e = await calcularEstadoPublico(m.DB);
    expect(e.general).toBe('degradado');
    expect(e.componentes.find((c) => c.clave === 'driver')?.nivel).toBe('degradado');
    expect(e.componentes.find((c) => c.clave === 'pagos')?.nivel).toBe('operativo');
    expect(e.desde).not.toBeNull();

    await errores(m, UMBRAL_COMPONENTE.caida, '/datos/repartidor/estado');
    // C-ESTADO-RAFAGA-CORTA: una sola medición en rojo se muestra como lentitud...
    const t = Date.now() + 5 * 60_000;
    await medida(m, t);
    e = await calcularEstadoPublico(m.DB, t);
    expect(e.componentes.find((c) => c.clave === 'driver')?.nivel).toBe('degradado');
    // ...y si se repite diez minutos después, ya es una interrupción.
    await medida(m, t + 10 * 60_000);
    e = await calcularEstadoPublico(m.DB, t + 10 * 60_000);
    expect(e.general).toBe('caida');
    expect(e.componentes.find((c) => c.clave === 'driver')?.nivel).toBe('caida');

    const m2 = mundo();
    await equipo(m2);
    await errores(m2, UMBRAL_SATURACION.degradado, '/datos/admin/resumen', 'D1 DB is overloaded');
    await medida(m2);
    e = await calcularEstadoPublico(m2.DB);
    expect(e.componentes.every((c) => c.nivel === 'degradado')).toBe(true);
  });

  it('C-ESTADO-MEDIDO: «si algo está saturado, está saturado»: un solo error de base ocupada pinta la base', async () => {
    const m = mundo();
    await equipo(m);
    await errores(m, 1, '/datos/admin/resumen', 'D1 DB is overloaded');
    await medida(m);
    const e = await calcularEstadoPublico(m.DB);
    expect(e.componentes.find((c) => c.clave === 'base')?.nivel).toBe('degradado');
    expect(e.general).toBe('degradado');
    expect(e.componentes.find((c) => c.clave === 'driver')?.nivel).toBe('operativo');
  });

  it('si la base no responde, no dice que todo funciona', async () => {
    const m = mundo();
    await equipo(m);
    const rota = new Proxy(m.DB, {
      get(t, p) {
        if (p === 'prepare')
          return () => {
            throw new Error('D1 DB is overloaded');
          };
        return Reflect.get(t, p) as unknown;
      },
    });
    const e = await calcularEstadoPublico(rota);
    expect(e.general).toBe('sin_datos');
    // Y la medición con la base caída pinta la base en rojo (nunca verde).
    const med = await medir(rota);
    expect(med.niveles.base).toBe('caida');
  });

  it('un incidente del equipo pone la franja en rojo con su hora y al resolverlo vuelve a verde', async () => {
    const m = mundo();
    const token = await equipo(m);
    const inicio = new Date(Date.now() - 6 * 60_000).toISOString();
    const r = await m.llamar('POST', '/datos/admin/estado-publico', nuevo({ inicio }), token);
    expect(r.estado).toBe(200);
    const id = r.datos.id as string;
    await medida(m);

    let pub = await m.llamar('GET', '/datos/estado-publico');
    expect(pub.estado).toBe(200);
    expect(pub.datos.general).toBe('caida');
    expect(Date.parse(pub.datos.desde)).toBe(Date.parse(inicio.slice(0, 19) + 'Z'));
    expect(pub.datos.activos).toHaveLength(1);
    expect(pub.res.headers.get('cache-control')).toBe('private, max-age=30');
    expect(pub.res.headers.get('x-robots-tag')).toBe('noindex');

    for (const [estado, textoEs] of [
      ['identificado', 'Encontramos la causa: alta demanda tras una actualización.'],
      ['vigilando', 'Aplicamos el arreglo y vigilamos.'],
      ['resuelto', 'Todo funciona con normalidad.'],
    ])
      expect(
        (
          await m.llamar(
            'POST',
            `/datos/admin/estado-publico/${id}/actualizacion`,
            { estado, textoEs, textoEn: 'Update in English.' },
            token,
          )
        ).estado,
      ).toBe(200);

    pub = await m.llamar('GET', '/datos/estado-publico');
    expect(pub.datos.general).toBe('operativo');
    expect(pub.datos.desde).toBeNull();
    expect(pub.datos.activos).toHaveLength(0);
    const h = pub.datos.historial[0];
    expect(h.estado).toBe('resuelto');
    expect(h.fin).not.toBeNull();
    expect(h.actualizaciones.map((a: { estado: string }) => a.estado)).toEqual([
      'resuelto',
      'vigilando',
      'identificado',
      'investigando',
    ]);
    // La barra de hoy de Pagos queda amarilla (el incidente duró segundos: no es una caída sostenida); la de Driver, verde.
    const pagos = pub.datos.componentes.find((c: { clave: string }) => c.clave === 'pagos');
    expect(pagos.dias.at(-1).nivel).toBe('degradado');
    // Nunca «100 %»: o hay porcentaje con la caída, o (menos de 24 h observadas) no hay porcentaje.
    expect(pagos.disponibilidad).not.toBe(100);
    // Se mide desde el día en que EMPEZÓ el incidente (no «hoy»): entre las 00:00 y las 00:06 UTC el
    // incidente de hace seis minutos cae en el día anterior (falló así el 17 dic a las 00:01 UTC).
    expect(pagos.medidoDesde).toBe(inicio.slice(0, 10));
    const driver = pub.datos.componentes.find((c: { clave: string }) => c.clave === 'driver');
    expect(driver.dias.at(-1).nivel).toBe('operativo');
  });

  it('el mantenimiento en curso pinta «mantenimiento» y el programado espera su hora', async () => {
    const m = mundo();
    const token = await equipo(m);
    const ahora = Date.now();
    await m.llamar(
      'POST',
      '/datos/admin/estado-publico',
      nuevo({
        tipo: 'mantenimiento',
        estado: 'programado',
        gravedad: 'menor',
        componentes: ['web'],
        tituloEs: 'Mantenimiento de los paneles',
        tituloEn: 'Dashboard maintenance',
        inicio: new Date(ahora + 3_600_000).toISOString(),
        finPrevisto: new Date(ahora + 7_200_000).toISOString(),
      }),
      token,
    );
    await medida(m);
    let pub = await m.llamar('GET', '/datos/estado-publico');
    expect(pub.datos.general).toBe('operativo');
    expect(pub.datos.mantenimientos).toHaveLength(1);
    olvidarCacheEstado(m.DB);
    const luego = await calcularEstadoPublico(m.DB, ahora + 5_400_000);
    expect(luego.general).toBe('mantenimiento');
    expect(luego.componentes.find((c) => c.clave === 'web')?.nivel).toBe('mantenimiento');
    pub = await m.llamar('GET', '/datos/estado-publico');
    expect(pub.estado).toBe(200);
  });

  it('C-ESTADO-MEDIDO: las barras salen de lo medido; sin medición ni incidente, gris', () => {
    const ahora = Date.parse('2026-12-20T12:00:00Z');
    const porDia = new Map([
      ['2026-12-18', { web: [1440, 0, 0] as [number, number, number] }],
      ['2026-12-19', { web: [1440, 30, 5] as [number, number, number] }],
      ['2026-12-20', { web: [700, 0, 12] as [number, number, number] }],
    ]);
    const { dias, disponibilidad } = diasDe('web', [], ahora, porDia);
    expect(dias).toHaveLength(90);
    expect(dias.find((d) => d.fecha === '2026-12-17')?.nivel).toBe('sin_datos');
    expect(dias.find((d) => d.fecha === '2026-12-18')?.nivel).toBe('operativo');
    // C-ESTADO-VENTANITA-DIA: el color sale del rango de su disponibilidad (status.claude.com):
    // 5 caídos + 30 × 0,3 = 14 min perdidos de 1440 → 99,02 % → amarillo; 12 caídos de 700 → amarillo
    // también (C-ESTADO-BARRA-SOSTENIDA: el rojo pide 30 minutos de caída confirmada).
    const d19 = dias.find((d) => d.fecha === '2026-12-19');
    expect(d19?.nivel).toBe('degradado');
    expect(d19?.disponibilidad).toBe(99.02);
    expect([d19?.degradados, d19?.caidos]).toEqual([30, 5]);
    expect(dias.find((d) => d.fecha === '2026-12-18')?.disponibilidad).toBe(100);
    expect(dias.find((d) => d.fecha === '2026-12-17')?.disponibilidad).toBeNull();
    expect(dias.find((d) => d.fecha === '2026-12-20')?.nivel).toBe('degradado');
    expect(dias.find((d) => d.fecha === '2026-12-20')?.medidos).toBe(700);
    expect(dias.at(-1)?.fecha).toBe('2026-12-20');
    // Solo los minutos observados cuentan: 3580 medidos, 17 caídos y 30 × 0,3.
    expect(disponibilidad).toBe(Math.round((1 - (5 + 9 + 12) / 3580) * 10_000) / 100);
    // Ningún día medido: sin disponibilidad (no se inventa un 100 %).
    expect(diasDe('web', [], ahora).disponibilidad).toBeNull();
    expect(diasDe('web', [], ahora, porDia).medidoDesde).toBe('2026-12-18');
  });

  it('C-ESTADO-VENTANITA-DIA: un incidente publicado ese día nunca deja la barra en verde y queda enlazado', () => {
    const ahora = Date.parse('2026-12-20T12:00:00Z');
    const porDia = new Map([['2026-12-20', { pagos: [700, 0, 0] as [number, number, number] }]]);
    const inc = {
      id: 'inc-1',
      tipo: 'incidente' as const,
      tituloEs: 'Pagos lentos',
      tituloEn: 'Slow payments',
      gravedad: 'menor' as const,
      estado: 'resuelto' as const,
      componentes: ['pagos' as const],
      inicio: '2026-12-20T10:00:00Z',
      fin: '2026-12-20T10:02:00Z',
      finPrevisto: null,
      actualizaciones: [],
    };
    const hoy = diasDe('pagos', [inc], ahora, porDia).dias.at(-1);
    expect(hoy?.incidentes).toEqual(['inc-1']);
    expect(hoy?.nivel).not.toBe('operativo');
    // Un día sin medición ni incidente: sin porcentaje, gris.
    expect(diasDe('pagos', [], ahora).dias.at(-1)).toMatchObject({
      nivel: 'sin_datos',
      disponibilidad: null,
      incidentes: [],
    });
  });

  it('C-ESTADO-BARRA-SOSTENIDA: rojo solo con una caída confirmada de 30 minutos o más en un servicio central', () => {
    const ahora = Date.parse('2026-12-20T12:00:00Z');
    const m = (web: [number, number, number], gps: [number, number, number]) =>
      new Map([['2026-12-20', { web, gps }]]);
    const dia = (c: 'web' | 'gps', porDia: ReturnType<typeof m>, incs: IncidentePublico[] = []) =>
      diasDe(c, incs, ahora, porDia).dias.at(-1);
    // 21 minutos de caída (el caso del 17 dic): amarillo, no rojo.
    expect(dia('web', m([700, 0, 21], [700, 0, 0]))?.nivel).toBe('degradado');
    // Mucha lentitud sin caída (241 minutos degradados el 16 dic): amarillo.
    expect(dia('web', m([806, 242, 0], [700, 0, 0]))?.nivel).toBe('degradado');
    // 30 minutos de caída confirmada en un servicio central: rojo.
    expect(dia('web', m([700, 0, 30], [700, 0, 0]))?.nivel).toBe('caida');
    // GPS no es un servicio central: aunque pase de 30 minutos, a lo más amarillo.
    expect(dia('gps', m([700, 0, 0], [700, 0, 90]))?.nivel).toBe('degradado');
    // Un incidente «mayor» corto no pinta rojo; uno de 30 minutos o más, sí.
    const inc = (fin: string): IncidentePublico => ({
      id: 'inc-m',
      tipo: 'incidente',
      tituloEs: 'Caída',
      tituloEn: 'Outage',
      gravedad: 'mayor',
      estado: 'resuelto',
      componentes: ['web'],
      inicio: '2026-12-20T10:00:00Z',
      fin,
      finPrevisto: null,
      actualizaciones: [],
    });
    expect(dia('web', m([700, 0, 0], [0, 0, 0]), [inc('2026-12-20T10:20:00Z')])?.nivel).toBe(
      'degradado',
    );
    expect(dia('web', m([700, 0, 0], [0, 0, 0]), [inc('2026-12-20T10:45:00Z')])?.nivel).toBe(
      'caida',
    );
  });

  it('C-ESTADO-DISPONIBILIDAD-MEDIDA: con menos de 24 horas medidas no hay porcentaje, solo «desde cuándo»', () => {
    const ahora = Date.parse('2026-12-16T12:00:00Z');
    // Medio día medido, todo bien: no se puede presumir «100 %» de 90 días.
    const poco = new Map([['2026-12-16', { web: [480, 0, 0] as [number, number, number] }]]);
    const r = diasDe('web', [], ahora, poco);
    expect(r.disponibilidad).toBeNull();
    expect(r.medidoDesde).toBe('2026-12-16');
    // Con 24 horas medidas ya hay porcentaje, calculado solo sobre ellas.
    const dia = new Map([
      ['2026-12-15', { web: [1000, 0, 0] as [number, number, number] }],
      ['2026-12-16', { web: [440, 0, 0] as [number, number, number] }],
    ]);
    const s = diasDe('web', [], ahora, dia);
    expect(s.disponibilidad).toBe(100);
    expect(s.medidoDesde).toBe('2026-12-15');
  });
});

describe('C-PAGINA-ESTADO: mirar no escribe y no sale nada interno', () => {
  it('mirar la página no escribe nada y la segunda vez no lee (caché)', async () => {
    // Cada consulta que llega a la base, con su texto: así se ve si mirar escribe o vuelve a leer.
    const consultas: string[] = [];
    const m = mundo(
      {},
      {
        envolver: (db) =>
          new Proxy(db, {
            get(t, p) {
              if (p === 'prepare')
                return (sql: string) => {
                  consultas.push(sql.trim().split(/\s+/)[0]!.toUpperCase());
                  return t.prepare(sql);
                };
              const v = Reflect.get(t, p) as unknown;
              return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
            },
          }),
      },
    );
    const token = await equipo(m);
    await m.llamar('POST', '/datos/admin/estado-publico', nuevo(), token);
    await errores(m, 30, '/datos/repartidor/estado');
    consultas.length = 0;
    const a = await m.llamar('GET', '/datos/estado-publico');
    expect(a.estado).toBe(200);
    const primera = [...consultas];
    expect(primera.length).toBeGreaterThan(0);
    expect(primera.filter((q) => q !== 'SELECT')).toEqual([]);
    for (let i = 0; i < 5; i++) await m.llamar('GET', '/datos/estado-publico');
    // Las cinco siguientes salen de la caché: ni una consulta más.
    expect(consultas).toEqual(primera);
    // C-ESTADO-PIE-EN-VIVO: el punto del pie de todas las páginas lee la MISMA caché: ni una consulta.
    const r = await m.llamar('GET', '/datos/estado-publico/resumen');
    expect(r.estado).toBe(200);
    expect(consultas).toEqual(primera);
    expect(Object.keys(r.datos).sort()).toEqual(['comprobado', 'general']);
    expect(r.datos.general).toBe(a.datos.general);
    expect(r.res.headers.get('cache-control')).toBe('private, max-age=30');
    expect(r.res.headers.get('x-robots-tag')).toBe('noindex');
  });

  it('la respuesta pública no lleva rutas, mensajes, quién escribió ni piezas internas', async () => {
    const m = mundo();
    const token = await equipo(m);
    await m.llamar('POST', '/datos/admin/estado-publico', nuevo(), token);
    await errores(m, 120, '/datos/repartidor/estado', 'D1 DB is overloaded: errores_servidor');
    const pub = await m.llamar('GET', '/datos/estado-publico');
    const texto = JSON.stringify(pub.datos);
    for (const prohibido of [
      '/datos',
      'repartidor/estado',
      'overloaded',
      'errores_servidor',
      'pila secreta',
      'creado_por',
      'creadoPor',
      'origen',
      'D1',
      token,
    ])
      expect(texto).not.toContain(prohibido);
  });

  it('el texto público rechaza palabras internas, de proveedores y de empresa pequeña', async () => {
    expect(palabraProhibida('La base D1 se saturó')).toBe('D1');
    expect(palabraProhibida('Stripe no respondía')).toBe('Stripe');
    expect(palabraProhibida('Estamos en beta')).toBe('beta');
    expect(palabraProhibida('Toca el botón «Reintentar»')).toBeNull();
    expect(
      palabraProhibida('Alta demanda sobre la base de datos tras una actualización'),
    ).toBeNull();
    const m = mundo();
    const token = await equipo(m);
    const r = await m.llamar(
      'POST',
      '/datos/admin/estado-publico',
      nuevo({ textoEs: 'La tabla de pedidos en Cloudflare se trabó.' }),
      token,
    );
    expect(r.estado).toBe(400);
  });

  it('solo el equipo publica', async () => {
    const m = mundo();
    const cliente = await m.cuenta('cliente');
    expect(
      (await m.llamar('POST', '/datos/admin/estado-publico', nuevo(), cliente.token)).estado,
    ).not.toBe(200);
    expect(
      (await m.llamar('GET', '/datos/admin/estado-publico', undefined, cliente.token)).estado,
    ).not.toBe(200);
  });
});

describe('C-PAGINA-ESTADO: lo automático', () => {
  it('el reloj abre el incidente ante una caída que se repite, lo pasa a Vigilando (en amarillo) y lo resuelve solo', async () => {
    const m = mundo();
    await equipo(m);
    const t = Date.now();
    const min = (n: number) => t + n * 60_000;
    expect((await vueltaEstadoPublico(m.DB, min(0))).cambios).toEqual([]);
    await errores(m, UMBRAL_COMPONENTE.caida, '/datos/conductor/panel-servicios');
    // C-ESTADO-RAFAGA-CORTA: una sola medición en rojo no abre incidente (puede ser una ráfaga).
    expect((await vueltaEstadoPublico(m.DB, min(10))).cambios).toEqual([]);
    // Se repite diez minutos después: ahora sí.
    const v = await vueltaEstadoPublico(m.DB, min(20));
    expect(v.cambios[0]).toContain('incidente automático abierto');
    // Una vuelta más con la ráfaga no abre otro.
    expect((await vueltaEstadoPublico(m.DB, min(30))).cambios).toEqual([]);
    // La ráfaga pasa (los errores envejecen): Vigilando, y la página baja de «interrupción» a lentitud.
    await m.DB.prepare("UPDATE errores_servidor SET creado_en = datetime('now', '-2 hours')").run();
    expect((await vueltaEstadoPublico(m.DB, min(40))).cambios[0]).toContain('vigilando');
    olvidarCacheEstado(m.DB);
    const vigilando = await calcularEstadoPublico(m.DB, min(40));
    expect(vigilando.general).toBe('degradado');
    await m.DB.prepare(
      "UPDATE estado_actualizaciones SET creado_en = datetime('now', '-10 minutes') WHERE estado = 'vigilando'",
    ).run();
    expect((await vueltaEstadoPublico(m.DB, min(50))).cambios[0]).toContain('resuelto');
    olvidarCacheEstado(m.DB);
    const e = await calcularEstadoPublico(m.DB, min(50));
    expect(e.general).toBe('operativo');
    expect(e.historial[0]?.estado).toBe('resuelto');
  });

  it('C-ESTADO-RAFAGA-CORTA: una ráfaga de segundos que no se repite no abre incidente ni pone la página en «caída»', async () => {
    const m = mundo();
    await equipo(m);
    const t = Date.now();
    await vueltaEstadoPublico(m.DB, t);
    await errores(m, UMBRAL_SATURACION.caida, '/datos/admin/resumen', 'D1 DB is overloaded');
    expect((await vueltaEstadoPublico(m.DB, t + 10 * 60_000)).cambios).toEqual([]);
    olvidarCacheEstado(m.DB);
    const e = await calcularEstadoPublico(m.DB, t + 10 * 60_000);
    expect(e.general).toBe('degradado');
    expect(e.activos).toHaveLength(0);
    expect(e.componentes.some((c) => c.nivel === 'caida')).toBe(false);
    // Pasa la ráfaga: a los diez minutos vuelve a verde, sin que nadie cierre nada.
    await m.DB.prepare("UPDATE errores_servidor SET creado_en = datetime('now', '-2 hours')").run();
    await vueltaEstadoPublico(m.DB, t + 20 * 60_000);
    olvidarCacheEstado(m.DB);
    expect((await calcularEstadoPublico(m.DB, t + 20 * 60_000)).general).toBe('operativo');
  });

  it('si el equipo ya tomó el incidente automático, el reloj no lo cierra', async () => {
    const m = mundo();
    const token = await equipo(m);
    const t = Date.now();
    await errores(m, UMBRAL_COMPONENTE.caida, '/datos/conductor/panel-servicios');
    await vueltaEstadoPublico(m.DB, t);
    await vueltaEstadoPublico(m.DB, t + 10 * 60_000);
    const id = (await m.DB.prepare('SELECT id FROM estado_incidentes').first<{ id: string }>())!.id;
    await m.llamar(
      'POST',
      `/datos/admin/estado-publico/${id}/actualizacion`,
      { estado: 'identificado', textoEs: 'Encontramos la causa.', textoEn: 'We found the cause.' },
      token,
    );
    await m.DB.prepare("UPDATE errores_servidor SET creado_en = datetime('now', '-2 hours')").run();
    expect((await vueltaEstadoPublico(m.DB, t + 20 * 60_000)).cambios).toEqual([]);
  });
});

describe('C-PAGINA-ESTADO: el mantenimiento de una publicación', () => {
  afterEach(() =>
    usarLlavesOidc(async () => {
      throw new Error('sin llaves');
    }),
  );

  async function firmar(datos: Record<string, unknown>) {
    const par = (await crypto.subtle.generateKey(
      {
        name: 'RSASSA-PKCS1-v1_5',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: 'SHA-256',
      },
      true,
      ['sign', 'verify'],
    )) as CryptoKeyPair;
    const jwk = (await crypto.subtle.exportKey('jwk', par.publicKey)) as JsonWebKey;
    usarLlavesOidc(async () => [{ ...jwk, kid: 'llave-1' }]);
    const b64 = (b: Uint8Array | string) =>
      Buffer.from(typeof b === 'string' ? new TextEncoder().encode(b) : b)
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
    const h = b64(JSON.stringify({ alg: 'RS256', kid: 'llave-1', typ: 'JWT' }));
    const p = b64(JSON.stringify(datos));
    const f = new Uint8Array(
      await crypto.subtle.sign(
        'RSASSA-PKCS1-v1_5',
        par.privateKey,
        new TextEncoder().encode(`${h}.${p}`),
      ),
    );
    return `${h}.${p}.${b64(f)}`;
  }

  const claims = (extra: Record<string, unknown> = {}) => ({
    iss: 'https://token.actions.githubusercontent.com',
    aud: AUDIENCIA_ESTADO,
    repository: REPOSITORIO_DIVOOX,
    ref: 'refs/heads/main',
    exp: Math.floor(Date.now() / 1000) + 300,
    ...extra,
  });

  it('C-ESTADO-SIN-DESPLIEGUES: una publicación firmada queda solo en el registro interno, nunca en la página pública', async () => {
    const m = mundo();
    const adm = await equipo(m);
    const token = await firmar(claims());
    const publicar = (version: string) =>
      m.llamar('POST', '/datos/estado-publico/publicacion', { version }, undefined, {
        authorization: `Bearer ${token}`,
      });
    const r = await publicar('abc1234');
    expect(r.estado).toBe(200);
    expect(r.datos.nuevo).toBe(true);
    expect((await publicar('abc1234')).datos.nuevo).toBe(false);
    expect((await publicar('def5678')).datos.nuevo).toBe(true);
    // Ninguna entrada pública: ni mantenimiento en curso ni historial.
    expect(
      await m.DB.prepare('SELECT COUNT(*) AS n FROM estado_incidentes').first<{ n: number }>(),
    ).toEqual({ n: 0 });
    olvidarCacheEstado(m.DB);
    const e = await calcularEstadoPublico(m.DB);
    expect(e.general).not.toBe('mantenimiento');
    expect(e.mantenimientos).toHaveLength(0);
    expect(e.historial).toHaveLength(0);
    // El equipo la ve en «Estado público», la más nueva primero.
    const panel = await m.llamar('GET', '/datos/admin/estado-publico', undefined, adm);
    expect(panel.datos.publicaciones.map((p: { version: string }) => p.version)).toEqual([
      'def5678',
      'abc1234',
    ]);
  });

  it('C-ESTADO-SIN-DESPLIEGUES: un mantenimiento de publicación que ya estaba abierto lo sigue cerrando el reloj', async () => {
    const m = mundo();
    await equipo(m);
    // Como las que abría la publicación antes de este cambio (las que ya existen se quedan como están).
    await crearIncidente(m.DB, {
      tipo: 'mantenimiento',
      origen: 'publicacion',
      clave: 'publicacion:abc1234',
      tituloEs: 'Actualización de la plataforma',
      tituloEn: 'Platform update',
      componentes: [...COMPONENTES_ESTADO],
      gravedad: 'menor',
      estado: 'en_curso',
      inicio: new Date().toISOString(),
      finPrevisto: new Date(Date.now() + 15 * 60_000).toISOString(),
      textoEs: 'Estamos publicando una actualización.',
      textoEn: 'We are rolling out an update.',
      creadoPor: '',
    });
    expect((await vueltaEstadoPublico(m.DB, Date.now(), 'abc1234')).cambios[0]).toContain(
      'publicacion completada',
    );
  });

  it('sin firma, con otra rama o con otro repositorio: no existe', async () => {
    const m = mundo();
    await equipo(m);
    for (const auth of [
      '',
      `Bearer ${await firmar(claims({ ref: 'refs/heads/fase-x' }))}`,
      `Bearer ${await firmar(claims({ repository: 'otro/repo' }))}`,
      `Bearer ${await firmar(claims({ aud: 'otra' }))}`,
      `Bearer ${await firmar(claims({ exp: 10 }))}`,
    ]) {
      const r = await m.llamar(
        'POST',
        '/datos/estado-publico/publicacion',
        { version: 'abc1234' },
        undefined,
        {
          authorization: auth,
        },
      );
      expect(r.estado).toBe(404);
    }
    expect(
      await m.DB.prepare('SELECT COUNT(*) AS n FROM estado_incidentes').first<{ n: number }>(),
    ).toEqual({ n: 0 });
  });
});

describe('C-PAGINA-ESTADO-MINUTOS: no corre en los minutos de las tareas de la base saturada', () => {
  it('salta los minutos 20, 30 y 40 (UTC) y corre en los demás', () => {
    const en = (m: number) => new Date(Date.UTC(2026, 11, 16, 1, m, 5));
    for (const m of [20, 30, 40]) expect(estadoPublicoToca(en(m))).toBe(false);
    for (const m of [0, 19, 21, 29, 31, 39, 41, 59]) expect(estadoPublicoToca(en(m))).toBe(true);
  });

  it('la tarea del reloj no toca la base en un minuto reservado', async () => {
    const { TAREAS_RELOJ } = await import('./rutas/operacion');
    const tarea = TAREAS_RELOJ.find((t) => t.nombre === 'estado_publico');
    expect(tarea?.fondo).toBe(true);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(Date.UTC(2026, 11, 16, 1, 30, 0)));
    const base = new Proxy({} as D1Database, {
      get: () => {
        throw new Error('tocó la base en un minuto reservado');
      },
    });
    await expect(tarea!.correr({} as never, base)).resolves.toEqual({
      saltada: 'minuto_reservado',
    });
    vi.useRealTimers();
  });
});

/**
 * C-ESTADO-HORA-ACTUALIZACION (16 dic 2026, Richard por Gerencia): cada actualización se publica con
 * la hora en que pasó (como los grandes cuentan un incidente de punta a punta), aunque se cargue
 * después y en otro orden. El paso del incidente es SIEMPRE el de su actualización más nueva; si esa
 * cierra, el fin es su hora. Nunca una hora futura ni anterior al inicio.
 */
describe('C-ESTADO-HORA-ACTUALIZACION: cada actualización con su hora real', () => {
  // El reloj se lee UNA vez: leerlo al publicar y otra vez al comparar fallaba si cambiaba el
  // segundo en medio, y esa prueba sacaba del tren a ramas buenas.
  const AHORA = Date.now();
  const hace = (min: number) => new Date(AHORA - min * 60_000).toISOString();
  const seg = (iso: string) => Math.floor(Date.parse(iso) / 1000);

  it('cargadas después y fuera de orden: el paso es el de la más nueva y el fin, su hora', async () => {
    const m = mundo();
    const token = await equipo(m);
    const r = await m.llamar(
      'POST',
      '/datos/admin/estado-publico',
      nuevo({ inicio: hace(300), en: hace(292) }),
      token,
    );
    expect(r.estado).toBe(200);
    const id = r.datos.id as string;
    const publicar = (estado: string, en: string) =>
      m.llamar(
        'POST',
        `/datos/admin/estado-publico/${id}/actualizacion`,
        { estado, en, textoEs: `Paso ${estado}.`, textoEn: `Step ${estado}.` },
        token,
      );
    expect((await publicar('identificado', hace(240))).estado).toBe(200);
    expect((await publicar('resuelto', hace(60))).estado).toBe(200);
    // Una más vieja cargada al final no cambia el paso ni reabre el incidente.
    expect((await publicar('vigilando', hace(120))).estado).toBe(200);
    await medida(m);

    const pub = await m.llamar('GET', '/datos/estado-publico');
    expect(pub.datos.general).toBe('operativo');
    expect(pub.datos.activos).toHaveLength(0);
    const h = pub.datos.historial[0];
    expect(h.estado).toBe('resuelto');
    expect(seg(h.fin)).toBe(seg(hace(60)));
    expect(h.actualizaciones.map((a: { estado: string }) => a.estado)).toEqual([
      'resuelto',
      'vigilando',
      'identificado',
      'investigando',
    ]);
    expect(seg(h.actualizaciones[3].en)).toBe(seg(hace(292)));
    expect(seg(h.actualizaciones[1].en)).toBe(seg(hace(120)));
  });

  it('una actualización vieja después de una abierta deja el incidente abierto (no lo cierra)', async () => {
    const m = mundo();
    const token = await equipo(m);
    const r = await m.llamar(
      'POST',
      '/datos/admin/estado-publico',
      nuevo({ inicio: hace(90) }),
      token,
    );
    const id = r.datos.id as string;
    await m.llamar(
      'POST',
      `/datos/admin/estado-publico/${id}/actualizacion`,
      { estado: 'resuelto', en: hace(80), textoEs: 'Paso viejo.', textoEn: 'Old step.' },
      token,
    );
    const pub = await m.llamar('GET', '/datos/estado-publico');
    expect(pub.datos.activos).toHaveLength(1);
    expect(pub.datos.activos[0].estado).toBe('investigando');
  });

  it('nunca una hora futura ni anterior al inicio', async () => {
    const m = mundo();
    const token = await equipo(m);
    const r = await m.llamar(
      'POST',
      '/datos/admin/estado-publico',
      nuevo({ inicio: hace(30) }),
      token,
    );
    const id = r.datos.id as string;
    const futura = await m.llamar(
      'POST',
      `/datos/admin/estado-publico/${id}/actualizacion`,
      { estado: 'identificado', en: hace(-30), textoEs: 'Paso futuro.', textoEn: 'Future step.' },
      token,
    );
    expect(futura.estado).toBe(400);
    expect(futura.datos.campo).toBe('en');
    const antes = await m.llamar(
      'POST',
      `/datos/admin/estado-publico/${id}/actualizacion`,
      { estado: 'identificado', en: hace(60), textoEs: 'Paso de antes.', textoEn: 'Earlier step.' },
      token,
    );
    expect(antes.estado).toBe(400);
    expect(antes.datos.campo).toBe('en');
    const alCrear = await m.llamar(
      'POST',
      '/datos/admin/estado-publico',
      nuevo({ inicio: hace(30), en: hace(40) }),
      token,
    );
    expect(alCrear.estado).toBe(400);
  });
});

/**
 * C-ESTADO-MEDIDO (16 dic 2026, Richard por Gerencia: «el estado se mide, no se declara»). Cada
 * servicio sale de su señal real con su umbral escrito (UMBRALES_MEDICION; docs/
 * CENTRO-TRANSPARENCIA-MATRIZ.md); las lecturas no recorren tablas enteras; las sondas externas
 * pintan la web; y la página llega con sus datos dentro.
 */
describe('C-ESTADO-MEDIDO: cada servicio sale de su medición', () => {
  afterEach(() => olvidarSondas());
  const sql = (m: M, q: string, ...v: unknown[]) =>
    m.DB.prepare(q)
      .bind(...v)
      .run();

  it('ofertas vencidas → despacho; conductores sin ubicación → GPS; mensajes que no salen → notificaciones', async () => {
    const m = mundo();
    await equipo(m);
    await sql(m, 'PRAGMA foreign_keys = OFF');
    for (let i = 0; i < 12; i++)
      await sql(
        m,
        `INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, expira_en, creada_en, aviso_estado)
         VALUES (?, 'c', 'v', ?, datetime('now'), datetime('now', '-2 minutes'), ?)`,
        `op${i}`,
        i < 6 ? 'vencida' : 'aceptada',
        i < 5 ? 'no_enviado' : 'enviado',
      );
    for (let i = 0; i < 6; i++)
      await sql(
        m,
        `INSERT INTO repartidores (usuario_id, conectado, ubicacion_en) VALUES (?, 1, datetime('now', ?))`,
        `r${i}`,
        i < 4 ? '-20 minutes' : '-1 minutes',
      );
    for (let i = 0; i < 6; i++)
      await sql(
        m,
        `INSERT INTO sms_enviados (id, usuario_id, tipo, estado) VALUES (?, 'u', 'codigo', ?)`,
        `s${i}`,
        i < 2 ? 'fallido' : 'enviado',
      );
    const med = await medir(m.DB);
    expect(med.niveles.despacho).toBe('degradado'); // 6 de 12 vencidas (50 %)
    expect(med.niveles.gps).toBe('degradado'); // 4 de 6 sin ubicación
    expect(med.niveles.notificaciones).toBe('degradado'); // 2 de 6 SMS y 5 de 12 avisos
    expect(med.niveles.pagos).toBe('operativo');
    expect(med.detalle.despacho).toContain('6 de 12 pedidos o viajes sin conductor');
    await guardarMedicion(m.DB, med);
    olvidarCacheEstado(m.DB);
    // El público ve el nivel, nunca los números.
    const pub = await m.llamar('GET', '/datos/estado-publico');
    expect(pub.datos.general).toBe('degradado');
    expect(JSON.stringify(pub.datos)).not.toContain('sin conductor');
  });

  it('C-ESTADO-DESPACHO-POR-VIAJE: un solo viaje que pasa por doce conductores no es caída; muchos viajes sin conductor sí', async () => {
    const m = mundo();
    await equipo(m);
    await sql(m, 'PRAGMA foreign_keys = OFF');
    // Un viaje de Moto ofrecido a doce conductores que no responden: 12 ofertas vencidas, UN viaje.
    for (let i = 0; i < 12; i++)
      await sql(
        m,
        `INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, expira_en, creada_en)
         VALUES ('opuno', ?, 'v', 'vencida', datetime('now'), datetime('now', '-2 minutes'))`,
        `c${i}`,
      );
    const uno = await medir(m.DB);
    expect(uno.niveles.despacho).toBe('operativo');
    expect(uno.detalle.despacho).toContain('1 de 1 pedidos o viajes sin conductor');
    // Doce viajes distintos, todos sin conductor: eso sí es el despacho caído.
    for (let i = 0; i < 12; i++)
      await sql(
        m,
        `INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, expira_en, creada_en)
         VALUES (?, 'c', 'v', 'vencida', datetime('now'), datetime('now', '-2 minutes'))`,
        `opx${i}`,
      );
    const muchos = await medir(m.DB);
    expect(muchos.niveles.despacho).toBe('caida');
    // Un viaje que al final aceptó el conductor doce no cuenta como sin conductor.
    await sql(m, `DELETE FROM ofertas_operacion WHERE operacion_id LIKE 'opx%'`);
    await sql(
      m,
      `INSERT INTO ofertas_operacion (operacion_id, conductor_id, vehiculo_id, estado, expira_en, creada_en)
       VALUES ('opuno', 'c13', 'v', 'aceptada', datetime('now'), datetime('now', '-1 minutes'))`,
    );
    const aceptado = await medir(m.DB);
    expect(aceptado.detalle.despacho).toContain('0 de 1 pedidos o viajes sin conductor');
  });

  it('pagos atascados y entregas de Flex atrasadas suben su servicio', async () => {
    const m = mundo();
    await equipo(m);
    await sql(m, 'PRAGMA foreign_keys = OFF');
    for (let i = 0; i < 5; i++)
      await sql(
        m,
        `INSERT INTO avisos_stripe (id, tipo, estado, recibido_en) VALUES (?, 'payment_intent.succeeded', 'procesando', datetime('now', '-9 minutes'))`,
        `ev${i}`,
      );
    for (let i = 0; i < 20; i++)
      await sql(
        m,
        `INSERT INTO flex_webhook_entregas (webhook_id, empresa_id, evento_id, estado, proximo_en)
         VALUES ('w', 'e', ?, 'pendiente', datetime('now', '-30 minutes'))`,
        `f${i}`,
      );
    const med = await medir(m.DB);
    expect(med.niveles.pagos).toBe('caida');
    expect(med.niveles.flex).toBe('degradado');
  });

  it('las sondas externas pintan la web: lenta = amarillo, dos sin respuesta = rojo; sin sondas no se inventan', async () => {
    const m = mundo();
    await equipo(m);
    expect((await medir(m.DB)).detalle.web).toContain('sin sondas externas');
    recibirSondas(
      JSON.stringify([
        { nombre: 'portada', http: 200, ms: 6000 },
        { nombre: 'api', http: 200, ms: 90 },
      ]),
    );
    expect((await medir(m.DB)).niveles.web).toBe('degradado');
    recibirSondas(
      JSON.stringify([
        { nombre: 'portada', http: 0, ms: 8000 },
        { nombre: 'estado', http: 503, ms: 40 },
        { nombre: 'api', http: 200, ms: 90 },
      ]),
    );
    expect((await medir(m.DB)).niveles.web).toBe('caida');
    // Sondas viejas (más de 90 s) no cuentan.
    expect((await medir(m.DB, Date.now() + 120_000)).niveles.web).toBe('operativo');
    // Basura en la cabecera: se ignora.
    expect(recibirSondas('{"nombre":"<script>"}')).toBe(0);
    expect(recibirSondas(JSON.stringify([{ nombre: 'X Y', http: 1, ms: 1 }]))).toBe(0);
  });

  it('el reloj manda sus sondas en la vuelta y quedan en la medición', async () => {
    const m = mundo({ RELOJ_SECRETO: 's'.repeat(48) });
    await equipo(m);
    const r = await m.llamar('POST', '/datos/reloj', undefined, undefined, {
      'x-reloj-secreto': 's'.repeat(48),
      'x-sondas': JSON.stringify([
        { nombre: 'portada', http: 0, ms: 8000 },
        { nombre: 'api', http: 0, ms: 8000 },
      ]),
    });
    expect(r.estado).toBe(200);
    expect((await medir(m.DB)).niveles.web).toBe('caida');
  });

  it('ninguna lectura de la medición recorre una tabla entera (la base no se carga por medir)', async () => {
    const vistas: string[] = [];
    let envuelta: D1Database | undefined;
    const m = mundo(
      {},
      {
        envolver: (db) =>
          (envuelta = new Proxy(db, {
            get(t, p) {
              if (p === 'prepare')
                return (q: string) => {
                  vistas.push(q);
                  return t.prepare(q);
                };
              const v = Reflect.get(t, p) as unknown;
              return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
            },
          })),
      },
    );
    await equipo(m);
    vistas.length = 0;
    await medir(envuelta!);
    expect(vistas.length).toBeGreaterThanOrEqual(8);
    for (const q of vistas) {
      const plan = (
        await m.DB.prepare(`EXPLAIN QUERY PLAN ${q.replace(/\?/g, "'-5 minutes'")}`).all<{
          detail: string;
        }>()
      ).results.map((x) => x.detail);
      const enteras = plan.filter((d) => /^SCAN \w+$/.test(d.trim()));
      expect(enteras, `${q}\n${plan.join('\n')}`).toEqual([]);
    }
  });

  it('la página /status llega con el estado dentro y sin «Cargando…»; el JSON no puede cerrar el script', async () => {
    const m = mundo();
    await equipo(m);
    await medida(m);
    const html = new Response(
      '<html><body><main><p class="est-cargando" role="status">Loading status…</p></main></body></html>',
      {
        headers: {
          'content-type': 'text/html',
          etag: '"plantilla"',
          'last-modified': 'Thu, 24 Dec 2026 12:00:00 GMT',
        },
      },
    );
    // Un reescritor mínimo (las pruebas no corren en Workers): cambia el párrafo y agrega al <body>.
    class Reescritor {
      private cambios: ((t: string) => string)[] = [];
      on(sel: string, h: { element: (e: unknown) => void }) {
        h.element({
          setInnerContent: (x: string) =>
            this.cambios.push((t) =>
              sel === 'p.est-cargando'
                ? t.replace(/(<p class="est-cargando"[^>]*>)[^<]*/, `$1${x}`)
                : t,
            ),
          after: (x: string) => this.cambios.push((t) => t.replace('</p>', '</p>' + x)),
          append: (x: string) =>
            this.cambios.push((t) => (sel === 'body' ? t.replace('</body>', `${x}</body>`) : t)),
        });
        return this;
      }
      transform(r: Response) {
        const cambios = this.cambios;
        const cuerpo = new ReadableStream({
          async start(c) {
            c.enqueue(new TextEncoder().encode(cambios.reduce((a, f) => f(a), await r.text())));
            c.close();
          },
        });
        return new Response(cuerpo, { headers: new Headers(r.headers) });
      }
    }
    vi.stubGlobal('HTMLRewriter', Reescritor);
    try {
      const r = await conEstadoInicial(html, '/status', m.DB);
      const t = await r.text();
      expect(t).toContain('<script id="estado-inicial" type="application/json">{');
      expect(t).toContain('All systems operational');
      expect(t).toContain('Last checked');
      expect(t.split('</main>')[0]).toContain('<table>');
      expect(t).toContain('Incident history');
      expect(t).not.toContain('Loading status');
      expect(r.headers.get('cache-control')).toBe('no-store');
      expect(r.headers.has('etag')).toBe(false);
      expect(r.headers.has('last-modified')).toBe(false);
      // Otra página no se toca.
      const otra = new Response('<html><body></body></html>', {
        headers: { 'content-type': 'text/html' },
      });
      expect(await (await conEstadoInicial(otra, '/privacy', m.DB)).text()).not.toContain(
        'estado-inicial',
      );
    } finally {
      vi.unstubAllGlobals();
    }
    expect(jsonEnScript({ x: '</script><script>alert(1)</script>' })).not.toContain('</script>');
  });

  it('C-ESTADO-MEDICION-10-MIN: guarda cada medición (cada 10 min) o un cambio; los minutos de en medio cuentan; la comprobación es la medición', async () => {
    const m = mundo();
    await equipo(m);
    const base = Date.parse(new Date().toISOString().slice(0, 13) + ':00:00Z');
    const en = (min: number) => base + min * 60_000;
    expect(await medicionLeToca(m.DB, en(1))).toBe(true); // sin medición, toca
    expect(await guardarMedicion(m.DB, await medir(m.DB, en(1)))).toBe(true);
    // Hasta los 10 minutos no toca medir (una sola lectura) y, si se mide igual, no escribe.
    expect(await medicionLeToca(m.DB, en(10) + 59_000)).toBe(false);
    expect(await guardarMedicion(m.DB, await medir(m.DB, en(3)))).toBe(false);
    // Un cambio se guarda aunque no hayan pasado 10 minutos, y cuenta los minutos 2 a 4 como antes.
    await errores(m, UMBRAL_COMPONENTE.caida, '/datos/repartidor/estado');
    expect(await guardarMedicion(m.DB, await medir(m.DB, en(5)))).toBe(true);
    const fila = await m.DB.prepare('SELECT datos FROM estado_dias').first<{ datos: string }>();
    const dia = JSON.parse(fila!.datos) as { m: Record<string, [number, number, number]> };
    // C-ESTADO-RAFAGA-CORTA: una sola medición en rojo cuenta como lentitud, no como interrupción.
    expect(dia.m.driver).toEqual([5, 1, 0]);
    // A los 10 minutos de la última toca otra vez y se guarda: la comprobación es esa medición, real.
    expect(await medicionLeToca(m.DB, en(15))).toBe(true);
    expect(await guardarMedicion(m.DB, await medir(m.DB, en(15)))).toBe(true);
    olvidarCacheEstado(m.DB);
    const e = await calcularEstadoPublico(m.DB, en(15) + 20_000);
    expect(e.comprobado).toBe(new Date(en(15)).toISOString());
    expect(e.componentes.find((c) => c.clave === 'driver')?.dias.at(-1)?.medidos).toBe(15);
  });

  it('C-ESTADO-MEDICION-10-MIN: un hueco de 75 minutos (el del 16 dic) pinta gris, y uno de 40 no se da por medido', async () => {
    // El 16 dic se guardó a las 10:00 y la siguiente a las 11:15: con «una por hora a minuto suelto»
    // la página quedó 75 minutos en «Sin datos» aunque todo funcionaba.
    const m = mundo();
    await equipo(m);
    const base = Date.parse(new Date().toISOString().slice(0, 13) + ':00:00Z');
    const en = (min: number) => base + min * 60_000;
    await guardarMedicion(m.DB, await medir(m.DB, en(0)));
    // Con la medición cada 10 minutos, a los 20 sigue verde.
    olvidarCacheEstado(m.DB);
    expect((await calcularEstadoPublico(m.DB, en(20))).general).toBe('operativo');
    // Sin medir 31 minutos: gris (nunca verde sin medición reciente).
    olvidarCacheEstado(m.DB);
    expect((await calcularEstadoPublico(m.DB, en(31))).general).toBe('sin_datos');
    // Un hueco de 40 minutos no se cuenta como medido: solo suma el minuto de la nueva.
    await guardarMedicion(m.DB, await medir(m.DB, en(40)));
    const fila = await m.DB.prepare('SELECT datos FROM estado_dias').first<{ datos: string }>();
    const dia = JSON.parse(fila!.datos) as { m: Record<string, [number, number, number]> };
    expect(dia.m.web?.[0]).toBe(2);
  });
});
