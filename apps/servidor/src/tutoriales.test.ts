import { VIDEO_TUTORIAL } from '@tumbite/compartido';
import { afterEach, describe, expect, it } from 'vitest';
import { olvidarCacheBanners, segunApp, destinosQueEntiende } from './banners';
import { BANNERS_DDL, bannersViejos, rehacerBanners } from './esquemaBanners';
import { mundo } from './pruebas/ayuda';
import { juzgarVideo, olvidarCacheTutoriales, revisarMp4 } from './tutoriales';

/**
 * C-TUTORIALES-VIDEO (13 dic 2026, Richard por Gerencia) — todos los países. Comprobado en ROJO
 * metiendo cada fallo a propósito: con `faststart` siempre verdadero, un video sin arranque rápido
 * entra; sin `segunApp`, la app vieja recibe un banner de video que no sabe abrir; sin `segunVideo`,
 * el banner abre un reproductor vacío en el idioma sin video; y sin el contador por evento, abrir el
 * tutorial escribe más de una vez.
 */
afterEach(() => {
  olvidarCacheBanners();
  olvidarCacheTutoriales();
});

// ───────────────────────── Un MP4 de prueba, armado caja por caja ─────────────────────────

const caja = (tipo: string, ...partes: Uint8Array[]) => {
  const largo = 8 + partes.reduce((s, p) => s + p.byteLength, 0);
  const b = new Uint8Array(largo);
  new DataView(b.buffer).setUint32(0, largo);
  b.set(
    [...tipo].map((c) => c.charCodeAt(0)),
    4,
  );
  let i = 8;
  for (const p of partes) {
    b.set(p, i);
    i += p.byteLength;
  }
  return b;
};
const bytes = (n: number, f: (v: DataView) => void = () => {}) => {
  const b = new Uint8Array(n);
  f(new DataView(b.buffer));
  return b;
};

/** Un MP4 mínimo: duración, ancho y alto, H.264 o no, y el índice antes o después de los datos. */
function mp4({
  segundos = 40,
  ancho = 480,
  alto = 854,
  h264 = true,
  faststart = true,
  relleno = 1000,
}: {
  segundos?: number;
  ancho?: number;
  alto?: number;
  h264?: boolean;
  faststart?: boolean;
  relleno?: number;
} = {}) {
  const ftyp = caja('ftyp', new TextEncoder().encode('isom\0\0\x02\0isomavc1'));
  const mvhd = caja(
    'mvhd',
    bytes(96, (v) => {
      v.setUint32(12, 1000); // escala
      v.setUint32(16, segundos * 1000); // duración
    }),
  );
  const entrada = caja(
    h264 ? 'avc1' : 'hvc1',
    bytes(78, (v) => {
      v.setUint16(24, ancho);
      v.setUint16(26, alto);
    }),
  );
  const moov = caja('moov', mvhd, caja('trak', caja('stsd', bytes(8), entrada)));
  const mdat = caja('mdat', new Uint8Array(relleno));
  const partes = faststart ? [ftyp, moov, mdat] : [ftyp, mdat, moov];
  const todo = new Uint8Array(partes.reduce((s, p) => s + p.byteLength, 0));
  let i = 0;
  for (const p of partes) {
    todo.set(p, i);
    i += p.byteLength;
  }
  return todo;
}

describe('C-TUTORIALES-VIDEO · el video se revisa antes de aceptarlo', () => {
  it('lee la duración, el tamaño, si es H.264 y si tiene el arranque rápido', () => {
    expect(revisarMp4(mp4())).toEqual({
      h264: true,
      faststart: true,
      segundos: 40,
      ancho: 480,
      alto: 854,
    });
    expect(revisarMp4(mp4({ faststart: false }))?.faststart).toBe(false);
    expect(revisarMp4(mp4({ h264: false }))?.h264).toBe(false);
    expect(revisarMp4(new TextEncoder().encode('esto no es un video, es texto'))).toBeNull();
  });

  it('sin arranque rápido, sin H.264, muy pesado o muy largo: no se acepta y dice por qué', () => {
    expect(juzgarVideo(1000, revisarMp4(mp4({ faststart: false }))).error).toMatch(
      /arranque rápido/,
    );
    expect(juzgarVideo(1000, revisarMp4(mp4({ h264: false }))).error).toMatch(/H\.264/);
    expect(juzgarVideo(VIDEO_TUTORIAL.maxBytes + 1, revisarMp4(mp4())).error).toMatch(/máximo/);
    expect(juzgarVideo(1000, revisarMp4(mp4({ segundos: 120 }))).error).toMatch(/120 segundos/);
  });

  it('por encima de la meta se acepta con aviso: más de 5 MB, más de 45 s, ancho o acostado', () => {
    expect(juzgarVideo(1000, revisarMp4(mp4()))).toEqual({ error: null, avisos: [] });
    const r = juzgarVideo(
      VIDEO_TUTORIAL.metaBytes + 1,
      revisarMp4(mp4({ segundos: 60, ancho: 1080, alto: 608 })),
    );
    expect(r.error).toBeNull();
    expect(r.avisos.join(' ')).toMatch(/Pesa/);
    expect(r.avisos.join(' ')).toMatch(/60 segundos/);
    expect(r.avisos.join(' ')).toMatch(/1080 de ancho/);
    expect(r.avisos.join(' ')).toMatch(/No es vertical/);
  });
});

async function preparar() {
  const m = mundo();
  const admin = await m.cuenta('admin');
  const cliente = await m.cuenta('cliente');
  const subir = (ruta: string, cuerpo: Uint8Array, token = admin.token, tipo = 'video/mp4') =>
    Promise.resolve(
      m.crudo(ruta, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': tipo },
        body: cuerpo as BodyInit,
      }),
    ).then(async (r) => ({ estado: r.status, datos: (await r.json()) as Record<string, any> }));
  return { m, admin, cliente, subir };
}

describe('C-TUTORIALES-VIDEO · subir, ver y contar', () => {
  it('el equipo sube el video y su carátula; el público lo ve; la app vieja de otro tutorial, nada', async () => {
    const { m, cliente, subir } = await preparar();
    // Sin video: el tutorial existe pero no tiene video, y su evento no cuenta.
    const antes = await m.llamar('GET', '/datos/tutoriales/request-a-moto?idioma=es');
    expect(antes.estado).toBe(200);
    expect(antes.datos.tutorial.video).toBeNull();
    expect(antes.datos.tutorial.boton).toBe('Pedir mi moto ahora');
    // Solo el equipo sube.
    expect(
      (await subir('/datos/admin/tutoriales/request-a-moto/video?idioma=es', mp4(), cliente.token))
        .estado,
    ).toBe(403);
    const r = await subir('/datos/admin/tutoriales/request-a-moto/video?idioma=es', mp4());
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.url).toMatch(/^\/media\/tutoriales\/request-a-moto-es-[0-9a-f]{8}\.mp4$/);
    expect(r.datos.avisos).toEqual([]);
    // Uno sin arranque rápido no entra, y deja el bueno como estaba.
    const malo = await subir(
      '/datos/admin/tutoriales/request-a-moto/video?idioma=es',
      mp4({ faststart: false }),
    );
    expect(malo.estado).toBe(422);
    const portada = await subir(
      '/datos/admin/tutoriales/request-a-moto/portada?idioma=es',
      new Uint8Array([
        ...new TextEncoder().encode('RIFF'),
        0,
        0,
        0,
        0,
        ...new TextEncoder().encode('WEBPVP8 '),
        0,
        0,
      ]),
      undefined,
      'image/webp',
    );
    expect(portada.estado, JSON.stringify(portada.datos)).toBe(201);
    olvidarCacheTutoriales();
    const ver = await m.llamar('GET', '/datos/tutoriales/request-a-moto?idioma=es');
    expect(ver.datos.tutorial.video.url).toBe(r.datos.url);
    expect(ver.datos.tutorial.video.portada).toBe(portada.datos.url);
    expect(ver.datos.tutorial.video.segundos).toBe(40);
    // El archivo se sirve por partes (el iPhone lo exige).
    const parte = await m.crudo(String(r.datos.url), { headers: { range: 'bytes=0-15' } });
    expect(parte.status).toBe(206);
    expect(parte.headers.get('content-type')).toBe('video/mp4');
    // En inglés todavía no hay video.
    expect(
      (await m.llamar('GET', '/datos/tutoriales/request-a-moto?idioma=en')).datos.tutorial.video,
    ).toBeNull();
  });

  it('una escritura al abrir y una al terminar; sin video no cuenta; el panel ve los números', async () => {
    const { m, admin, subir } = await preparar();
    const evento = (evento: string, idioma = 'es') =>
      m.llamar('POST', '/datos/tutoriales/request-a-moto/evento', { evento, idioma });
    expect((await evento('abrio')).estado).toBe(409);
    await subir('/datos/admin/tutoriales/request-a-moto/video?idioma=es', mp4());
    olvidarCacheTutoriales();
    expect((await evento('abrio')).estado).toBe(200);
    expect((await evento('abrio')).estado).toBe(200);
    expect((await evento('termino')).estado).toBe(200);
    expect((await evento('abrio', 'en')).estado).toBe(409);
    expect((await evento('vio-un-segundo')).estado).toBe(400);
    const filas = await m.DB.prepare('SELECT abiertos, terminados FROM tutoriales_vistas').all();
    expect(filas.results).toEqual([{ abiertos: 2, terminados: 1 }]);
    const panel = await m.llamar('GET', '/datos/admin/tutoriales', undefined, admin.token);
    const moto = panel.datos.tutoriales.find((t: { id: string }) => t.id === 'request-a-moto');
    expect(moto.idiomas.es).toMatchObject({ abiertos: 2, terminados: 1 });
    expect(moto.idiomas.es.video.segundos).toBe(40);
    expect(moto.idiomas.en.video).toBeNull();
  });

  it('un tutorial que no existe es un 404', async () => {
    const { m } = await preparar();
    expect((await m.llamar('GET', '/datos/tutoriales/no-existe')).estado).toBe(404);
  });
});

describe('C-TUTORIALES-VIDEO · banners con video, pantalla o guía', () => {
  it('la app vieja no recibe destinos que no sabe abrir; cada app recibe solo los suyos', () => {
    const l = [
      { id: 'a', app: 'cliente' as const, destinoTipo: 'servicio' as const },
      { id: 'b', app: 'cliente' as const, destinoTipo: 'video' as const },
      { id: 'c', app: 'conductor' as const, destinoTipo: 'pantalla' as const },
    ];
    expect(segunApp(l, 'cliente', destinosQueEntiende(undefined)).map((b) => b.id)).toEqual(['a']);
    expect(
      segunApp(l, 'cliente', destinosQueEntiende('video,pantalla,guia')).map((b) => b.id),
    ).toEqual(['a', 'b']);
    expect(
      segunApp(l, 'conductor', destinosQueEntiende('video,pantalla,guia')).map((b) => b.id),
    ).toEqual(['c']);
    expect([...destinosQueEntiende('video,javascript,https')]).toEqual(['video']);
  });

  it('un banner de video no se publica sin video, y sale solo en el idioma que lo tiene', async () => {
    const { m, admin, subir } = await preparar();
    const img = await m.foto('/datos/admin/banners/imagen', admin.token);
    const banner = {
      lugar: 'promociones',
      imagen: img.datos.url,
      tituloEs: 'Pide tu moto en segundos',
      tituloEn: 'Get a ride in seconds',
      textoEs: 'Mira cómo en 40 segundos',
      textoEn: 'See how in 40 seconds',
      destinoTipo: 'video',
      destinoValor: 'request-a-moto',
      codigo: '',
      zonas: [],
      paises: [],
      inicio: null,
      fin: null,
      peso: 1,
      orden: 0,
    };
    const c = await m.llamar('POST', '/datos/admin/banners', banner, admin.token);
    expect(c.estado, JSON.stringify(c.datos)).toBe(201);
    const id = c.datos.banner.id as string;
    expect(c.datos.banner.app).toBe('cliente');
    const pub = await m.llamar('POST', `/datos/admin/banners/${id}/publicar`, {}, admin.token);
    expect(pub.estado).toBe(422);
    expect(pub.datos.error).toMatch(/doesn’t have a video yet/);
    await subir('/datos/admin/tutoriales/request-a-moto/video?idioma=es', mp4());
    olvidarCacheTutoriales();
    expect(
      (await m.llamar('POST', `/datos/admin/banners/${id}/publicar`, {}, admin.token)).estado,
    ).toBe(200);
    const ver = (q: string) => m.llamar('GET', `/datos/banners?lugar=promociones&${q}`);
    const nuevo = 'destinos=video,pantalla,guia';
    expect(
      (await ver(`idioma=es&${nuevo}`)).datos.banners.map((b: { id: string }) => b.id),
    ).toEqual([id]);
    expect((await ver(`idioma=es&${nuevo}`)).datos.banners[0].destino).toEqual({
      tipo: 'video',
      valor: 'request-a-moto',
    });
    // La app de antes no lo recibe; en inglés no hay video; en Driver no sale.
    expect((await ver('idioma=es')).datos.banners).toEqual([]);
    expect((await ver(`idioma=en&${nuevo}`)).datos.banners).toEqual([]);
    expect((await ver(`idioma=es&app=conductor&${nuevo}`)).datos.banners).toEqual([]);
  });

  it('solo destinos nuestros: pantalla de la lista, guía que existe; Driver sin servicios ni cupones', async () => {
    const { m, admin } = await preparar();
    const img = await m.foto('/datos/admin/banners/imagen', admin.token);
    const intentar = async (cambios: Record<string, unknown>) => {
      const c = await m.llamar(
        'POST',
        '/datos/admin/banners',
        {
          lugar: 'promociones',
          imagen: img.datos.url,
          tituloEs: 'Titular',
          tituloEn: 'Headline',
          textoEs: '',
          textoEn: '',
          codigo: '',
          zonas: [],
          paises: [],
          inicio: null,
          fin: null,
          peso: 1,
          orden: 0,
          ...cambios,
        },
        admin.token,
      );
      expect(c.estado, JSON.stringify(c.datos)).toBe(201);
      return m.llamar(
        'POST',
        `/datos/admin/banners/${c.datos.banner.id}/publicar`,
        {},
        admin.token,
      );
    };
    expect((await intentar({ destinoTipo: 'pantalla', destinoValor: 'billetera' })).estado).toBe(
      200,
    );
    expect(
      (await intentar({ destinoTipo: 'pantalla', destinoValor: 'https://otro.com' })).estado,
    ).toBe(422);
    expect(
      (await intentar({ destinoTipo: 'guia', destinoValor: 'ordering/where-divoox-works' })).estado,
    ).toBe(200);
    expect(
      (await intentar({ destinoTipo: 'guia', destinoValor: 'ordering/no-existe' })).estado,
    ).toBe(422);
    expect(
      (await intentar({ app: 'conductor', destinoTipo: 'servicio', destinoValor: 'moto' })).estado,
    ).toBe(422);
    expect(
      (await intentar({ app: 'conductor', destinoTipo: 'pantalla', destinoValor: 'ganancias' }))
        .estado,
    ).toBe(200);
    expect(
      (
        await intentar({
          app: 'conductor',
          lugar: 'cabecera',
          destinoTipo: 'pantalla',
          destinoValor: 'ganancias',
        })
      ).estado,
    ).toBe(422);
    // El de Driver sale en Driver (con su pantalla) y no en el cliente.
    const ver = (app: string) =>
      m.llamar('GET', `/datos/banners?lugar=promociones&app=${app}&destinos=video,pantalla,guia`);
    expect(
      (await ver('conductor')).datos.banners.map((b: { destino: unknown }) => b.destino),
    ).toEqual([{ tipo: 'pantalla', valor: 'ganancias' }]);
    expect(
      (await ver('cliente')).datos.banners.some(
        (b: { destino: { valor: string } }) => b.destino.valor === 'ganancias',
      ),
    ).toBe(false);
  });
});

describe('C-TUTORIALES-VIDEO · la tabla vieja se rehace sin perder banners', () => {
  it('rehace una sola vez, conserva las filas y las deja en el cliente', async () => {
    const m = mundo();
    await m.cuenta('cliente'); // arma el esquema
    const db = m.DB;
    const vieja = BANNERS_DDL.replace(
      "  app TEXT NOT NULL DEFAULT 'cliente' CHECK (app IN ('cliente', 'conductor')),\n",
      '',
    ).replace(", 'video', 'pantalla', 'guia'", '');
    await db.prepare('DROP TABLE banners').run();
    await db.prepare(vieja).run();
    await db
      .prepare(
        "INSERT INTO banners (id, lugar, estado, titulo_es, destino_tipo, destino_valor) VALUES ('viejo', 'cabecera', 'publicado', 'Hola', 'servicio', 'moto')",
      )
      .run();
    const sql = await db
      .prepare("SELECT sql FROM sqlite_master WHERE name = 'banners'")
      .first<{ sql: string }>();
    expect(bannersViejos(sql?.sql ?? null)).toBe(true);
    expect(await rehacerBanners(db)).toBe(true);
    expect(await rehacerBanners(db)).toBe(false);
    expect(
      await db.prepare("SELECT id, app, estado, titulo_es FROM banners WHERE id = 'viejo'").first(),
    ).toEqual({ id: 'viejo', app: 'cliente', estado: 'publicado', titulo_es: 'Hola' });
    await db
      .prepare(
        "INSERT INTO banners (id, app, lugar, destino_tipo, destino_valor) VALUES ('nuevo', 'conductor', 'promociones', 'video', 'driver-first-trip')",
      )
      .run();
  });
});
