import { afterEach, describe, expect, it, vi } from 'vitest';
import { MOTIVOS_RECHAZO_CONEXION } from '@tumbite/compartido';
import {
  anotarIntentoRechazado,
  conMotivo,
  logroConectarseDesde,
  motivoDelRechazo,
  motivoDeServicio,
} from './conexionIntentos';
import { errorSinComida } from './despachoCatalogo';
import {
  contadorDesconexiones,
  leerHistorialConexion,
  logroConectarseEntre,
  rechazosEntre,
  TOPE_RECHAZOS,
  ultimoRechazoAntesDe,
} from './historialConexion';
import { DESDE_OBLIGATORIO } from './instaladorViejo';
import { pasaLaMadrugada } from './pruebas/madrugada';
import { contarFilas } from './presupuestoFilas';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { ErrorDatos } from './validar';

/**
 * C-CONEXION-INTENTOS (26 dic 2026, Richard por Gerencia) — todos los países. Se anota cuándo un
 * conductor LOGRA conectarse (una fila por conexión real) y el motivo exacto cuando el servidor le dice
 * que no (una fila por motivo cada diez minutos). Antes nadie podía comprobar que quien escribió «no
 * puedo conectarme» lo logró después.
 */
type M = ReturnType<typeof mundo>;
const NOVI = { lat: 42.48, lng: -83.47 };
const DRIVER = { 'x-tumbite-app': 'repartidor/0.1.170 android', 'x-idioma': 'es' };

const conectar = (
  m: M,
  token: string,
  cuerpo: Record<string, unknown> = {},
  cabeceras: Record<string, string> = DRIVER,
) =>
  m.llamar(
    'POST',
    '/datos/repartidor/conectar',
    { conectado: true, ...NOVI, ...cuerpo },
    token,
    cabeceras,
  );

type Fila = {
  evento: string;
  motivo: string;
  detalle: string | null;
  veces: number;
  origen: string;
  plataforma: string | null;
  version: string | null;
  zona_id: string | null;
};
const filas = async (m: M, id: string) =>
  (
    await m.DB.prepare(
      'SELECT evento, motivo, detalle, veces, origen, plataforma, version, zona_id FROM conexion_intentos WHERE conductor_id = ? ORDER BY id',
    )
      .bind(id)
      .all<Fila>()
  ).results;

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('C-CONEXION-INTENTOS: lograr conectarse deja UNA fila', () => {
  it('conectarse la deja, con versión y plataforma; reintentos, latidos y desconectarse no dejan más', async () => {
    const m = mundo();
    const c = await m.cuenta('repartidor');
    await m.DB.prepare(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, activo, app, version) VALUES (?, ?, 'android', 1, 'repartidor', '0.1.170')",
    )
      .bind(`ExponentPushToken[${c.id}]`, c.id)
      .run();
    expect((await conectar(m, c.token)).estado).toBe(200);
    const una = await filas(m, c.id);
    expect(una).toHaveLength(1);
    expect(una[0]).toMatchObject({
      evento: 'conectado',
      motivo: 'ok',
      detalle: null,
      veces: 1,
      origen: 'conductor',
      plataforma: 'android',
      version: '0.1.170',
    });
    expect(una[0]?.zona_id).toBeTruthy();

    // Reintento de la app estando conectado, y latidos.
    expect((await conectar(m, c.token)).estado).toBe(200);
    await m.DB.prepare(
      "UPDATE repartidores SET conectado = 1, ubicacion_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(c.id)
      .run();
    expect(
      (await m.llamar('POST', '/datos/repartidor/ubicacion', { ...NOVI, lat: 42.49 }, c.token))
        .estado,
    ).toBeLessThan(300);
    expect(await filas(m, c.id)).toHaveLength(1);

    // Se desconecta (no deja fila aquí) y vuelve: esa sí es otra conexión.
    expect((await conectar(m, c.token, { conectado: false })).estado).toBe(200);
    expect(await filas(m, c.id)).toHaveLength(1);
    expect((await conectar(m, c.token)).estado).toBe(200);
    expect((await filas(m, c.id)).map((f) => f.evento)).toEqual(['conectado', 'conectado']);
  });
});

describe('C-CONEXION-INTENTOS: cada «no» del servidor deja su motivo', () => {
  async function rechazado(
    preparar: (m: M, id: string) => Promise<unknown>,
    o: { extra?: Record<string, unknown>; cuerpo?: Record<string, unknown> } = {},
  ) {
    const m = mundo(o.extra as never);
    const c = await m.cuenta('repartidor');
    await m.llamar('GET', '/datos/repartidor/estado', undefined, c.token);
    await preparar(m, c.id);
    const r = await conectar(m, c.token, o.cuerpo);
    expect(r.estado).toBeGreaterThanOrEqual(400);
    const f = await filas(m, c.id);
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({
      evento: 'rechazado',
      origen: 'servidor',
      veces: 1,
      plataforma: 'android',
      version: '0.1.170',
    });
    return { m, c, r, motivo: f[0]!.motivo, detalle: f[0]!.detalle };
  }

  it('ubicación vieja', async () => {
    expect(await rechazado(async () => {}, { cuerpo: { edadMs: 86_400_000 } })).toMatchObject({
      motivo: 'ubicacion_vieja',
    });
  });

  it('identidad sin aprobar', async () => {
    expect(await rechazado(async () => {}, { extra: { KYC_OBLIGATORIO: '1' } })).toMatchObject({
      motivo: 'cuenta_sin_aprobar',
      detalle: 'kyc',
    });
  });

  it('licencia o seguro: el que falta y el vencido son motivos distintos, y la respuesta a la app no cambia', async () => {
    const papeles = (licencia: string, vence: string | null) => async (m: M, id: string) => {
      await m.DB.prepare(
        "INSERT INTO config (clave, valor) VALUES ('papeles_vehiculo_obligatorios', '1') ON CONFLICT(clave) DO UPDATE SET valor = '1'",
      ).run();
      await m.DB.prepare(
        "INSERT INTO repartidor_datos (usuario_id, vehiculo_tipo, licencia_numero, licencia_vence) VALUES (?, 'carro', ?, ?)",
      )
        .bind(id, licencia, vence)
        .run();
    };
    const falta = await rechazado(papeles('', null));
    expect(falta).toMatchObject({ motivo: 'documento_pendiente', detalle: 'licencia' });
    expect(falta.r.datos.campo).toBe('papeles');
    expect(falta.r.datos.codigo).toBeUndefined();
    expect(await rechazado(papeles('L-1', '2020-01-01'))).toMatchObject({
      motivo: 'documento_vencido',
      detalle: 'licencia_vencida',
    });
  });

  it('en un bloque de Flex', async () => {
    expect(
      await rechazado(async (m, id) => {
        await m.DB.batch([
          m.DB.prepare(
            "INSERT INTO empresas (id, nombre, pais, moneda, dueno_id) VALUES ('e1', 'Empresa', 'US', 'USD', ?)",
          ).bind(id),
          m.DB.prepare(
            "INSERT INTO rutas_flex (id, empresa_id, nombre, estado) VALUES ('r1', 'e1', 'Ruta', 'borrador')",
          ),
        ]);
        await m.DB.prepare(
          "UPDATE rutas_flex SET estado = 'ofrecida', conductor_id = ? WHERE id = 'r1'",
        )
          .bind(id)
          .run();
        await m.DB.prepare("UPDATE rutas_flex SET estado = 'aceptada' WHERE id = 'r1'").run();
      }),
    ).toMatchObject({ motivo: 'bloque_flex' });
  });

  it('su ciudad todavía no abre: sin inventarle la zona de Miami', async () => {
    const m = mundo();
    const c = await m.cuenta('repartidor');
    await m.llamar('GET', '/datos/repartidor/estado', undefined, c.token);
    await m.DB.prepare(
      "UPDATE usuarios SET zona_id = NULL, lugar_id = 'lugar-lejos', lugar_pais = 'VE' WHERE id = ?",
    )
      .bind(c.id)
      .run();
    const r = await conectar(m, c.token, { lat: null, lng: null });
    expect(r.estado).toBe(409);
    expect(await filas(m, c.id)).toMatchObject([
      { evento: 'rechazado', motivo: 'zona_sin_servicio', zona_id: null },
    ]);
  });

  it('versión vieja de Driver en la puerta', async () => {
    expect(
      await rechazado(async (m) => {
        const admin = await m.cuenta('admin');
        const r = await m.llamar(
          'PUT',
          '/datos/admin/versiones-app',
          {
            app: 'repartidor',
            ultima: '0.1.200',
            minima: '0.1.200',
            critica: false,
            confirmar: true,
          },
          admin.token,
        );
        expect(r.estado).toBe(200);
        await pasaLaMadrugada(m.DB);
      }),
    ).toMatchObject({ motivo: 'version_vieja', detalle: 'actualizar_app' });
  });

  it('las compuertas de versión de toda la API (antes de la ruta) también lo dejan anotado', async () => {
    // La variable de versión mínima.
    const m = mundo({ APP_VERSION_MINIMA: 'repartidor=0.2.0' } as never);
    const c = await m.cuenta('repartidor');
    expect((await conectar(m, c.token)).estado).toBe(426);
    expect(await filas(m, c.id)).toMatchObject([
      { evento: 'rechazado', motivo: 'version_vieja', version: '0.1.170' },
    ]);
    // Pedir desconectarse, u otra ruta, no es un intento de conectarse.
    const otro = await m.cuenta('repartidor');
    expect((await conectar(m, otro.token, { conectado: false })).estado).toBe(426);
    expect(
      (await m.llamar('GET', '/datos/repartidor/estado', undefined, otro.token, DRIVER)).estado,
    ).toBe(426);
    expect(await filas(m, otro.id)).toEqual([]);

    // El instalador directo viejo, en producción.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(Date.parse(DESDE_OBLIGATORIO) + 60_000));
    const p = mundo({}, { host: 'divoox.com' });
    const v = await p.cuenta('repartidor');
    expect(
      (await conectar(p, v.token, {}, { 'x-tumbite-app': 'repartidor/0.1.0 android' })).estado,
    ).toBe(426);
    expect(await filas(p, v.id)).toMatchObject([{ motivo: 'version_vieja', version: '0.1.0' }]);
  });

  it('conectar UN servicio que no tiene aprobado pasa por el mismo anotador', async () => {
    const m = mundo();
    const c = await m.cuenta('repartidor');
    const r = await m.llamar(
      'POST',
      '/datos/conductor/servicios/moto/conexion',
      { conectado: true, ...NOVI },
      c.token,
      DRIVER,
    );
    expect(r.estado).toBe(409);
    const f = await filas(m, c.id);
    expect(f).toHaveLength(1);
    expect(f[0]?.evento).toBe('rechazado');
    expect(['servicio_sin_aprobar', 'zona_sin_servicio']).toContain(f[0]?.motivo);
    expect(f[0]?.detalle).toBeTruthy();
  });

  it('en el catálogo de servicios, un papel vencido no es un papel que falta (un servicio y el encendido general)', async () => {
    const MIAMI = { lat: 25.7617, lng: -80.1918 };
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const admin = await m.cuenta('admin');
    for (const ruta of ['envios', 'envios/zonas/US-FL-MIAMI'])
      expect(
        (
          await m.llamar(
            'PUT',
            `/datos/admin/servicios/${ruta}`,
            { estado: 'disponible' },
            admin.token,
          )
        ).estado,
      ).toBe(200);
    const c = await conductorDeMoto(m, MIAMI, 'US-FL-MIAMI', 'envios');
    await m.DB.batch([
      m.DB.prepare(
        "INSERT INTO cumplimientos (conductor_id, vehiculo_id, requisito, estado, fuente, aprobado_por) VALUES (?, ?, 'seguro_vehiculo', 'aprobado', 'revision_manual', ?)",
      ).bind(c.id, c.vehiculo, admin.id),
      m.DB.prepare('UPDATE repartidores SET conectado = 0 WHERE usuario_id = ?').bind(c.id),
      m.DB.prepare(
        "INSERT INTO despacho_catalogo_zonas (zona_id, activo) VALUES ('US-FL-MIAMI', 1) ON CONFLICT(zona_id) DO UPDATE SET activo = 1",
      ),
    ]);
    const enviosYGeneral = async () => {
      const uno = await m.llamar(
        'POST',
        '/datos/conductor/servicios/envios/conexion',
        { conectado: true, ...MIAMI },
        c.token,
        DRIVER,
      );
      const general = await conectar(m, c.token, MIAMI);
      const f = await filas(m, c.id);
      await m.DB.prepare('DELETE FROM conexion_intentos').run();
      return { uno, general, f };
    };
    // Nunca subió la licencia: falta.
    const falta = await enviosYGeneral();
    expect([falta.uno.estado, falta.general.estado]).toEqual([409, 409]);
    expect(falta.f).toMatchObject([
      { motivo: 'documento_pendiente', detalle: 'requisitos_faltantes', veces: 2 },
    ]);
    // La tuvo aprobada y se le venció. A la app se le responde exactamente lo mismo.
    await m.DB.prepare(
      "INSERT INTO cumplimientos (conductor_id, vehiculo_id, requisito, estado, fuente, vence_en, aprobado_por) VALUES (?, '', 'licencia_moto', 'aprobado', 'revision_manual', '2020-01-01', ?)",
    )
      .bind(c.id, admin.id)
      .run();
    const vencida = await enviosYGeneral();
    expect(vencida.f).toMatchObject([
      { motivo: 'documento_vencido', detalle: 'vencido_licencia_moto', veces: 2 },
    ]);
    expect(vencida.uno.datos).toEqual(falta.uno.datos);
    expect(vencida.general.datos).toEqual(falta.general.datos);
    // Con la licencia rechazada (no vencida) vuelve a ser un papel que falta.
    await m.DB.prepare(
      "UPDATE cumplimientos SET estado = 'rechazado' WHERE requisito = 'licencia_moto'",
    ).run();
    expect((await enviosYGeneral()).f).toMatchObject([{ motivo: 'documento_pendiente' }]);
  });

  it('cada puerta tiene su motivo; lo desconocido es «otro» con un código corto, nunca un texto', () => {
    const de = (campo?: string, codigo?: string) =>
      motivoDelRechazo(new ErrorDatos('Texto con el nombre de la persona', campo, 409, codigo));
    expect(de('cara').motivo).toBe('cara');
    expect(de('documento')).toEqual({ motivo: 'documento_pendiente', detalle: 'documento' });
    expect(de('foto_vehiculo').motivo).toBe('foto_vehiculo');
    expect(de('terminos').motivo).toBe('terminos_sin_aceptar');
    expect(de('telefono').motivo).toBe('celular_sin_confirmar');
    expect(de('selfie').motivo).toBe('foto_de_control');
    expect(de('sin_restaurantes').motivo).toBe('sin_restaurantes');
    expect(de('algo_nuevo')).toEqual({ motivo: 'otro', detalle: 'algo_nuevo' });
    expect(de('Juan Pérez 0414-555')).toEqual({ motivo: 'otro', detalle: 'http_409' });
    expect(de()).toEqual({ motivo: 'otro', detalle: 'http_409' });
    expect(motivoDelRechazo(new Error('D1 overloaded'))).toEqual({
      motivo: 'fallo_servidor',
      detalle: 'excepcion',
    });
    expect(motivoDelRechazo(new ErrorDatos('Ocupada', undefined, 503))).toEqual({
      motivo: 'fallo_servidor',
      detalle: 'http_503',
    });
    // Lo que el catálogo de servicios dice, por su propio nombre.
    expect(motivoDelRechazo(errorSinComida('bloqueado')).motivo).toBe('cuenta_bloqueada');
    expect(motivoDelRechazo(errorSinComida('vehiculo_incompatible')).motivo).toBe(
      'vehiculo_sin_aprobar',
    );
    expect(motivoDelRechazo(errorSinComida('requisitos_faltantes')).motivo).toBe(
      'documento_pendiente',
    );
    expect(motivoDelRechazo(errorSinComida('en_pausa')).motivo).toBe('zona_sin_servicio');
    expect(motivoDeServicio('actualizar_app')).toBe('version_vieja');
    for (const m of Object.values(MOTIVOS_RECHAZO_CONEXION)) {
      expect(m.es).toBeTruthy();
      expect(m.en).toBeTruthy();
    }
  });
});

describe('C-CONEXION-INTENTOS: presupuesto y fallos', () => {
  it('el mismo motivo suma `veces` en su fila durante diez minutos; otro motivo u otra ventana, fila nueva', async () => {
    const m = mundo();
    const c = await m.cuenta('repartidor');
    const viejo = { edadMs: 86_400_000 };
    for (let i = 0; i < 3; i++) await conectar(m, c.token, viejo);
    expect(await filas(m, c.id)).toMatchObject([{ motivo: 'ubicacion_vieja', veces: 3 }]);
    await anotarIntentoRechazado(m.DB, c.id, new ErrorDatos('x', 'terminos', 409));
    expect(await filas(m, c.id)).toHaveLength(2);
    await m.DB.prepare("UPDATE conexion_intentos SET en = datetime('now', '-11 minutes')").run();
    await conectar(m, c.token, viejo);
    expect((await filas(m, c.id)).map((f) => [f.motivo, f.veces])).toEqual([
      ['ubicacion_vieja', 3],
      ['terminos_sin_aceptar', 1],
      ['ubicacion_vieja', 1],
    ]);
  });

  it('un rechazo escribe como mucho una fila y sus dos índices; el reintento, una', async () => {
    const m = mundo();
    const c = await m.cuenta('repartidor');
    await m.llamar('GET', '/datos/repartidor/estado', undefined, c.token);
    const e = new ErrorDatos('x', 'terminos', 409);
    const primera = contarFilas(m.DB);
    await anotarIntentoRechazado(primera.db, c.id, e);
    expect(primera.cuenta.escritas).toBeGreaterThan(0);
    expect(primera.cuenta.escritas).toBeLessThanOrEqual(3);
    const segunda = contarFilas(m.DB);
    await anotarIntentoRechazado(segunda.db, c.id, e);
    expect(segunda.cuenta.escritas).toBe(1);
  });

  it('si la anotación falla, la respuesta de conectarse es la misma y el error queda en el registro', async () => {
    const registro = vi.spyOn(console, 'error').mockImplementation(() => {});
    const m = mundo();
    const c = await m.cuenta('repartidor');
    await m.llamar('GET', '/datos/repartidor/estado', undefined, c.token);
    await m.DB.prepare('ALTER TABLE conexion_intentos RENAME COLUMN veces TO otra').run();
    const r = await conectar(m, c.token, { edadMs: 86_400_000 });
    expect(r.estado).toBe(409);
    expect(r.datos.campo).toBe('ubicacion');
    expect(registro.mock.calls.flat().join(' ')).toContain(
      'conexión: no se pudo anotar el rechazo',
    );
  });

  it('borrar la cuenta borra sus intentos', async () => {
    const m = mundo();
    const c = await m.cuenta('repartidor');
    expect((await conectar(m, c.token)).estado).toBe(200);
    expect(await filas(m, c.id)).toHaveLength(1);
    const { borrarCuenta } = await import('./borrarCuenta');
    const u = await m.DB.prepare('SELECT * FROM usuarios WHERE id = ?').bind(c.id).first();
    await borrarCuenta({ DB: m.DB, ...m.extra } as never, m.DB, u as never);
    expect(await filas(m, c.id)).toEqual([]);
  });
});

describe('C-CONEXION-INTENTOS: la lectura', () => {
  it('el historial une los eventos nuevos por fecha, sin tocar los contadores ni la última desconexión', async () => {
    const m = mundo();
    const admin = await m.cuenta('admin');
    const c = await m.cuenta('repartidor');
    await m.DB.prepare("UPDATE usuarios SET zona_id = 'US-FL-MIAMI' WHERE id = ?").bind(c.id).run();
    const sinPunto = { lat: null, lng: null };
    await conectar(m, c.token, { ...sinPunto, edadMs: 86_400_000 });
    await conectar(m, c.token, sinPunto);
    await conectar(m, c.token, { conectado: false });
    await m.DB.batch([
      m.DB.prepare(
        "UPDATE conexion_intentos SET en = datetime('now', '-30 minutes') WHERE evento = 'rechazado'",
      ),
      m.DB.prepare(
        "UPDATE conexion_intentos SET en = datetime('now', '-20 minutes') WHERE evento = 'conectado'",
      ),
    ]);
    const { eventos } = (
      await m.llamar('GET', '/datos/admin/historial-conexion', undefined, admin.token)
    ).datos as { eventos: { evento: string; motivo: string; en: string }[] };
    expect(eventos.map((e) => [e.evento, e.motivo])).toEqual([
      ['desconectado', 'conductor'],
      ['conectado', 'ok'],
      ['rechazado', 'ubicacion_vieja'],
    ]);
    expect(await contadorDesconexiones(m.DB)).toMatchObject({
      noVoluntarias24h: 0,
      voluntarias24h: 1,
      avisosSenal24h: 0,
    });
    expect(await leerHistorialConexion(m.DB, { zonas: ['US-FL-MIAMI'] })).toHaveLength(3);
    expect(await leerHistorialConexion(m.DB, { zonas: ['VE-OTRA'] })).toEqual([]);
  });

  it('muchas conexiones nunca sacan una desconexión de la lista', async () => {
    const m = mundo();
    const c = await m.cuenta('repartidor');
    await m.DB.batch([
      m.DB.prepare(
        "INSERT INTO historial_conexion (conductor_id, evento, motivo, origen, en) VALUES (?, 'desconectado', 'sin_senal', 'servidor', datetime('now', '-2 days'))",
      ).bind(c.id),
      m.DB.prepare(
        `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 400)
         INSERT INTO conexion_intentos (conductor_id, evento, motivo, origen) SELECT ?, 'conectado', 'ok', 'conductor' FROM n`,
      ).bind(c.id),
    ]);
    const lista = await leerHistorialConexion(m.DB);
    expect(lista.filter((e) => e.evento === 'desconectado')).toHaveLength(1);
    expect(lista).toHaveLength(301);
  });

  it('«¿logró conectarse después de tal fecha?»: la primera conexión desde entonces, o null', async () => {
    const m = mundo();
    const c = await m.cuenta('repartidor');
    const antes = new Date(Date.now() - 3600_000).toISOString();
    await conectar(m, c.token, { edadMs: 86_400_000 });
    expect(await logroConectarseDesde(m.DB, c.id, antes)).toBeNull();
    await conectar(m, c.token);
    const si = await logroConectarseDesde(m.DB, c.id, antes);
    expect(Date.parse(si?.en ?? '')).toBeGreaterThan(Date.parse(antes));
    // La hora también se acepta como la guarda la base, y es UTC.
    expect(
      await logroConectarseDesde(m.DB, c.id, antes.slice(0, 19).replace('T', ' ')),
    ).not.toBeNull();
    const luego = new Date(Date.now() + 3600_000).toISOString();
    expect(await logroConectarseDesde(m.DB, c.id, luego)).toBeNull();
    await expect(logroConectarseDesde(m.DB, c.id, 'ayer')).rejects.toThrow(/fecha/);
  });
});

describe('C-CONEXION-INTENTOS: las tres lecturas por conductor', () => {
  /** Rechazos a las 10:00:00, 10:20:00 y 10:40:00; conexiones a las 10:30:00 y 11:00:00. */
  async function conHistoria() {
    const m = mundo();
    const c = await m.cuenta('repartidor');
    const otro = await m.cuenta('repartidor');
    const fila = (id: string, evento: string, motivo: string, hora: string, veces = 1) =>
      m.DB.prepare(
        "INSERT INTO conexion_intentos (conductor_id, evento, motivo, detalle, veces, origen, en) VALUES (?, ?, ?, ?, ?, 'servidor', ?)",
      ).bind(
        id,
        evento,
        motivo,
        motivo === 'ok' ? null : `d_${motivo}`,
        veces,
        `2026-12-20 ${hora}`,
      );
    await m.DB.batch([
      // Desordenadas a propósito: manda la hora, no el orden en que se escribieron.
      fila(c.id, 'rechazado', 'cara', '10:40:00'),
      fila(c.id, 'rechazado', 'documento_vencido', '10:00:00', 3),
      fila(c.id, 'conectado', 'ok', '11:00:00'),
      fila(c.id, 'rechazado', 'version_vieja', '10:20:00'),
      fila(c.id, 'conectado', 'ok', '10:30:00'),
      fila(otro.id, 'rechazado', 'terminos_sin_aceptar', '10:10:00'),
      fila(otro.id, 'conectado', 'ok', '10:05:00'),
    ]);
    return { m, id: c.id };
  }
  const h = (hora: string) => `2026-12-20 ${hora}`;

  it('ultimoRechazoAntesDe: el más cercano hacia atrás, con su mismo segundo incluido; sin ninguno, null', async () => {
    const { m, id } = await conHistoria();
    const de = (hora: string) => ultimoRechazoAntesDe(m.DB, id, hora);
    expect(await de(h('10:19:59'))).toEqual({
      motivo: 'documento_vencido',
      detalle: 'd_documento_vencido',
      veces: 3,
      en: h('10:00:00'),
    });
    expect((await de(h('10:20:00')))?.motivo).toBe('version_vieja');
    // ISO con milésimas: se corta al segundo y sigue siendo UTC.
    expect((await de('2026-12-20T10:20:00.900Z'))?.motivo).toBe('version_vieja');
    expect((await de('2026-12-20T06:20:00-04:00'))?.motivo).toBe('version_vieja');
    // Una conexión no es un rechazo.
    expect((await de(h('10:35:00')))?.motivo).toBe('version_vieja');
    expect(await de(h('09:59:59'))).toBeNull();
    expect(await ultimoRechazoAntesDe(m.DB, 'sin-filas', h('23:00:00'))).toBeNull();
  });

  it('rechazosEntre: `desde` entra, `hasta` no; por hora y con tope', async () => {
    const { m, id } = await conHistoria();
    const en = async (a: string, b: string) =>
      (await rechazosEntre(m.DB, id, h(a), h(b))).map((r) => r.motivo);
    expect(await rechazosEntre(m.DB, id, h('10:00:00'), h('10:20:00'))).toEqual([
      { motivo: 'documento_vencido', detalle: 'd_documento_vencido', veces: 3, en: h('10:00:00') },
    ]);
    expect(await en('10:00:00', '10:40:01')).toEqual([
      'documento_vencido',
      'version_vieja',
      'cara',
    ]);
    expect(await en('10:00:01', '10:40:00')).toEqual(['version_vieja']);
    expect(await en('10:40:00', '10:00:00')).toEqual([]);
    expect(await rechazosEntre(m.DB, 'sin-filas', h('00:00:00'), h('23:00:00'))).toEqual([]);
    await m.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 250)
       INSERT INTO conexion_intentos (conductor_id, evento, motivo, origen, en)
       SELECT ?, 'rechazado', 'otro', 'servidor', '2026-12-20 12:00:00' FROM n`,
    )
      .bind(id)
      .run();
    const muchos = await rechazosEntre(m.DB, id, h('00:00:00'), h('23:00:00'));
    expect(muchos).toHaveLength(TOPE_RECHAZOS);
    expect(muchos[0]?.motivo).toBe('documento_vencido');
  });

  it('logroConectarseEntre: sí o no, con la hora de la primera; `desde` entra, `hasta` no', async () => {
    const { m, id } = await conHistoria();
    const en = (a: string, b: string) => logroConectarseEntre(m.DB, id, h(a), h(b));
    const no = { logro: false, en: null };
    expect(await en('10:00:00', '12:00:00')).toEqual({ logro: true, en: h('10:30:00') });
    expect(await en('10:30:00', '10:30:01')).toEqual({ logro: true, en: h('10:30:00') });
    expect(await en('10:30:01', '12:00:00')).toEqual({ logro: true, en: h('11:00:00') });
    expect(await en('10:00:00', '10:30:00')).toEqual(no);
    expect(await logroConectarseEntre(m.DB, 'sin-filas', h('00:00:00'), h('23:00:00'))).toEqual(no);
  });

  it('ninguna escribe, y una hora que no se entiende se dice en vez de contestar que no', async () => {
    const { m, id } = await conHistoria();
    const todo = () => m.DB.prepare('SELECT * FROM conexion_intentos ORDER BY id').all();
    const antes = (await todo()).results;
    const { db, cuenta } = contarFilas(m.DB, { conFirst: true });
    await ultimoRechazoAntesDe(db, id, h('12:00:00'));
    await rechazosEntre(db, id, h('00:00:00'), h('12:00:00'));
    await logroConectarseEntre(db, id, h('00:00:00'), h('12:00:00'));
    expect(cuenta.escritas).toBe(0);
    expect((await todo()).results).toEqual(antes);
    await expect(ultimoRechazoAntesDe(m.DB, id, 'ayer')).rejects.toThrow(/fecha/);
    await expect(rechazosEntre(m.DB, id, h('10:00:00'), '')).rejects.toThrow(/fecha/);
    await expect(logroConectarseEntre(m.DB, id, 'ayer', h('10:00:00'))).rejects.toThrow(/fecha/);
  });
});

describe('C-CONEXION-INTENTOS: la respuesta a la app', () => {
  it('conMotivo no cambia el error que ve la app', () => {
    const e = new ErrorDatos('Mensaje', 'papeles', 409);
    expect(conMotivo(e, 'documento_vencido', 'seguro_vencido')).toBe(e);
    expect(e.codigo).toBeUndefined();
    expect(motivoDelRechazo(e)).toEqual({ motivo: 'documento_vencido', detalle: 'seguro_vencido' });
  });
});
