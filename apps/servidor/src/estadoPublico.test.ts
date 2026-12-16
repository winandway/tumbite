import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import {
  UMBRAL_COMPONENTE,
  UMBRAL_SATURACION,
  calcularEstadoPublico,
  componenteDeRuta,
  diasDe,
  estadoPublicoToca,
  olvidarCacheEstado,
  palabraProhibida,
  vueltaEstadoPublico,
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
  });

  it('verde sin nada; amarillo y rojo por ráfagas; la base ocupada pinta todo', async () => {
    const m = mundo();
    await equipo(m);
    let e = await calcularEstadoPublico(m.DB);
    expect(e.general).toBe('operativo');
    expect(e.desde).toBeNull();
    expect(e.componentes.map((c) => c.clave)).toEqual([
      'clientes',
      'driver',
      'restaurantes',
      'pagos',
      'web',
      'notificaciones',
    ]);

    await errores(m, UMBRAL_COMPONENTE.degradado, '/datos/repartidor/estado');
    e = await calcularEstadoPublico(m.DB);
    expect(e.general).toBe('degradado');
    expect(e.componentes.find((c) => c.clave === 'driver')?.nivel).toBe('degradado');
    expect(e.componentes.find((c) => c.clave === 'pagos')?.nivel).toBe('operativo');
    expect(e.desde).not.toBeNull();

    await errores(m, UMBRAL_COMPONENTE.caida, '/datos/repartidor/estado');
    e = await calcularEstadoPublico(m.DB);
    expect(e.general).toBe('caida');
    expect(e.componentes.find((c) => c.clave === 'driver')?.nivel).toBe('caida');

    const m2 = mundo();
    await equipo(m2);
    await errores(m2, UMBRAL_SATURACION.degradado, '/datos/admin/resumen', 'D1 DB is overloaded');
    e = await calcularEstadoPublico(m2.DB);
    expect(e.componentes.every((c) => c.nivel === 'degradado')).toBe(true);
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
    expect(e.general).toBe('degradado');
  });

  it('un incidente del equipo pone la franja en rojo con su hora y al resolverlo vuelve a verde', async () => {
    const m = mundo();
    const token = await equipo(m);
    const inicio = new Date(Date.now() - 6 * 60_000).toISOString();
    const r = await m.llamar('POST', '/datos/admin/estado-publico', nuevo({ inicio }), token);
    expect(r.estado).toBe(200);
    const id = r.datos.id as string;

    let pub = await m.llamar('GET', '/datos/estado-publico');
    expect(pub.estado).toBe(200);
    expect(pub.datos.general).toBe('caida');
    expect(Date.parse(pub.datos.desde)).toBe(Date.parse(inicio.slice(0, 19) + 'Z'));
    expect(pub.datos.activos).toHaveLength(1);
    expect(pub.res.headers.get('cache-control')).toContain('s-maxage');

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
    // La barra de hoy de Pagos queda roja; la de Driver, verde.
    const pagos = pub.datos.componentes.find((c: { clave: string }) => c.clave === 'pagos');
    expect(pagos.dias.at(-1).nivel).toBe('caida');
    expect(pagos.disponibilidad).toBeLessThan(100);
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

  it('las barras: gris antes del primer día con registro, nunca verde inventado', () => {
    const { dias } = diasDe('web', [], Date.parse('2026-12-20T12:00:00Z'));
    expect(dias).toHaveLength(90);
    expect(dias.find((d) => d.fecha === '2026-12-14')?.nivel).toBe('sin_datos');
    expect(dias.find((d) => d.fecha === '2026-12-15')?.nivel).toBe('operativo');
    expect(dias.at(-1)?.fecha).toBe('2026-12-20');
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
  it('el reloj abre el incidente ante una caída, lo pasa a Vigilando y lo resuelve solo', async () => {
    const m = mundo();
    await equipo(m);
    expect((await vueltaEstadoPublico(m.DB)).cambios).toEqual([]);
    await errores(m, UMBRAL_COMPONENTE.caida, '/datos/conductor/panel-servicios');
    const v = await vueltaEstadoPublico(m.DB);
    expect(v.cambios[0]).toContain('incidente automático abierto');
    // Una segunda vuelta con la ráfaga no abre otro.
    expect((await vueltaEstadoPublico(m.DB)).cambios).toEqual([]);
    // La ráfaga pasa (los errores envejecen).
    await m.DB.prepare("UPDATE errores_servidor SET creado_en = datetime('now', '-2 hours')").run();
    expect((await vueltaEstadoPublico(m.DB)).cambios[0]).toContain('vigilando');
    await m.DB.prepare(
      "UPDATE estado_actualizaciones SET creado_en = datetime('now', '-25 minutes') WHERE estado = 'vigilando'",
    ).run();
    expect((await vueltaEstadoPublico(m.DB)).cambios[0]).toContain('resuelto');
    olvidarCacheEstado(m.DB);
    const e = await calcularEstadoPublico(m.DB);
    expect(e.general).toBe('operativo');
    expect(e.historial[0]?.estado).toBe('resuelto');
  });

  it('si el equipo ya tomó el incidente automático, el reloj no lo cierra', async () => {
    const m = mundo();
    const token = await equipo(m);
    await errores(m, UMBRAL_COMPONENTE.caida, '/datos/conductor/panel-servicios');
    await vueltaEstadoPublico(m.DB);
    const id = (await m.DB.prepare('SELECT id FROM estado_incidentes').first<{ id: string }>())!.id;
    await m.llamar(
      'POST',
      `/datos/admin/estado-publico/${id}/actualizacion`,
      { estado: 'identificado', textoEs: 'Encontramos la causa.', textoEn: 'We found the cause.' },
      token,
    );
    await m.DB.prepare("UPDATE errores_servidor SET creado_en = datetime('now', '-2 hours')").run();
    expect((await vueltaEstadoPublico(m.DB)).cambios).toEqual([]);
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

  it('firmada desde main abre el mantenimiento una vez y el reloj lo cierra al llegar la versión', async () => {
    const m = mundo();
    await equipo(m);
    const token = await firmar(claims());
    const r = await m.llamar(
      'POST',
      '/datos/estado-publico/publicacion',
      { version: 'abc1234' },
      undefined,
      {
        authorization: `Bearer ${token}`,
      },
    );
    expect(r.estado).toBe(200);
    expect(r.datos.nuevo).toBe(true);
    const otra = await m.llamar(
      'POST',
      '/datos/estado-publico/publicacion',
      { version: 'abc1234' },
      undefined,
      {
        authorization: `Bearer ${token}`,
      },
    );
    expect(otra.datos.nuevo).toBe(false);
    olvidarCacheEstado(m.DB);
    expect((await calcularEstadoPublico(m.DB)).general).toBe('mantenimiento');
    // Todavía corre la versión vieja: sigue abierto.
    expect((await vueltaEstadoPublico(m.DB, Date.now(), 'fff0000')).cambios).toEqual([]);
    // Llega la nueva: se completa, y como fue rápida no queda en el historial público.
    expect((await vueltaEstadoPublico(m.DB, Date.now(), 'abc1234')).cambios[0]).toContain(
      'publicacion completada',
    );
    olvidarCacheEstado(m.DB);
    const e = await calcularEstadoPublico(m.DB);
    expect(e.general).toBe('operativo');
    expect(e.historial).toHaveLength(0);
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
  const hace = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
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
