import { afterEach, describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import type { Env } from './env';
import { abrirCaracas } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';
import { ROBOT_ID, correrRobotIdentidad, normalizarConfigRobot } from './robotIdentidad';
import {
  type PedidoIa,
  costoMicroVerificacion,
  usarModeloVerificacion,
  veredictoSegunda,
} from './verificacionIa';
import { hacerSegundaMirada } from './verificacionSegundaMirada';

/**
 * C-SEGUNDA-MIRADA (23 dic 2026) — todos los países. Cuando la primera comparación de la cara salió
 * «dudoso» y todo lo demás está en verde, el lector mira otra vez con una pregunta más decidida. Nace en
 * «observar»: guarda lo que vio y no aprueba a nadie. Fotos y nombres de mentira; nunca al proveedor.
 */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const RASGOS = ['ojos', 'cejas', 'nariz', 'boca', 'contorno'];
const MISMA = {
  seDistingue: true,
  coinciden: RASGOS,
  difieren: [],
  resultado: 'misma',
  confianza: 92,
};
const ENTRADA = 2500;
const SALIDA = 100;

afterEach(() => usarModeloVerificacion(null));

type Segunda = {
  resultado: string;
  confianza: number | null;
  color: string;
  microdolares: number;
  primera_confianza: number | null;
};

async function escenario(o: { modo?: string; env?: Record<string, string> } = {}) {
  const pedidos: PedidoIa[] = [];
  let contesta: unknown = MISMA;
  usarModeloVerificacion(async (_env, p) => {
    pedidos.push(p);
    if (contesta === null) throw new Error('el lector no contesta');
    return { texto: JSON.stringify(contesta), entrada: ENTRADA, salida: SALIDA };
  });
  const m = mundo(
    { DEEPSEEK_API_KEY: 'llave-de-mentira-para-pruebas-000000', ...o.env },
    { host: 'staging.tumbite.com' },
  );
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.hacerDueno(admin.id);
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  expect((await abrirCaracas({ m, admin, cliente })).estado).toBe(201);
  const equipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  const configurar = (extra: Record<string, unknown> = {}) =>
    equipo('PUT', '/datos/admin/robot-identidad', {
      activo: true,
      topeHora: 20,
      muestraDia: 5,
      ...extra,
    });
  expect((await configurar(o.modo ? { segundaMirada: o.modo } : {})).estado).toBe(200);

  const foto = async (id: string, paso: 'doc_frente' | 'cara', clave: string, color = 'verde') => {
    await (m.extra.BUCKET as R2Bucket).put(clave, JPEG);
    await m.DB.prepare(
      `INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, ia_color, ia_clase, ia_confianza, ia_json)
       VALUES (?, ?, ?, ?, 'VE', ?, ?, 95, ?)`,
    )
      .bind(
        crypto.randomUUID(),
        id,
        paso,
        clave,
        color,
        paso === 'cara' ? 'cara' : 'identidad_frente',
        JSON.stringify({
          clase: paso === 'cara' ? 'cara' : 'identidad_frente',
          legible: true,
          vencido: 'no',
          numero: paso === 'cara' ? '' : `V-${id.replace(/\D/g, '').slice(0, 8).padEnd(8, '7')}`,
          confianza: 95,
        }),
      )
      .run();
  };
  /** Un conductor con todo en verde y la primera comparación en «dudoso 50», como en producción. */
  const conductor = async (
    nombre: string,
    c: {
      primera?: string;
      confianza?: number;
      cedula?: 'verde' | 'amarillo';
      permiso?: 'si' | 'no' | 'ninguno';
    } = {},
  ) => {
    const r = await m.cuenta('repartidor', nombre);
    expect(
      (await m.llamar('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id }, r.token)).estado,
    ).toBe(200);
    await m.DB.prepare("UPDATE usuarios SET fecha_nacimiento = '1990-01-01' WHERE id = ?")
      .bind(r.id)
      .run();
    const doc = `kyc/${r.id}/doc`;
    const cara = `kyc/${r.id}/cara`;
    await m.DB.prepare(
      `INSERT INTO kyc (usuario_id, estado, doc_frente, selfie, enviado_en)
       VALUES (?, 'pendiente', ?, ?, datetime('now', '-1 hour'))
       ON CONFLICT(usuario_id) DO UPDATE SET estado = 'pendiente', doc_frente = excluded.doc_frente,
         selfie = excluded.selfie, enviado_en = excluded.enviado_en`,
    )
      .bind(r.id, doc, cara)
      .run();
    await foto(r.id, 'doc_frente', doc, c.cedula ?? 'verde');
    await foto(r.id, 'cara', cara);
    const primera = c.primera ?? 'dudoso';
    await m.DB.prepare(
      'INSERT INTO verificacion_caras (conductor_id, resultado, confianza, color) VALUES (?, ?, ?, ?)',
    )
      .bind(
        r.id,
        primera,
        c.confianza ?? 50,
        { distinta: 'rojo', misma: 'verde' }[primera] ?? 'amarillo',
      )
      .run();
    if ((c.permiso ?? 'si') !== 'ninguno')
      await m.DB.prepare(
        "INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version) VALUES (?, ?, 'aviso/android/aviso')",
      )
        .bind(r.id, c.permiso === 'no' ? 0 : 1)
        .run();
    return r;
  };
  const kyc = (id: string) =>
    m.DB.prepare('SELECT estado, revisado_por AS por FROM kyc WHERE usuario_id = ?')
      .bind(id)
      .first<{ estado: string; por: string | null }>();
  const segundas = async (id: string) =>
    (
      await m.DB.prepare(
        `SELECT resultado, confianza, color, microdolares, primera_confianza
           FROM verificacion_segunda_mirada WHERE conductor_id = ? ORDER BY creado_en, rowid`,
      )
        .bind(id)
        .all<Segunda>()
    ).results;
  const vuelta = () => correrRobotIdentidad({ DB: m.DB, ...m.extra } as unknown as Env, m.DB, {});
  const resumen = async () =>
    (await equipo('GET', '/datos/admin/robot-identidad')).datos.segundaMirada;
  return {
    m,
    admin,
    equipo,
    configurar,
    conductor,
    foto,
    kyc,
    segundas,
    vuelta,
    resumen,
    pedidos,
    contestar: (x: unknown) => {
      contesta = x;
    },
  };
}

describe('C-SEGUNDA-MIRADA · el interruptor', () => {
  it('nace en «observar»; un valor raro nunca queda en «activo»', async () => {
    expect(normalizarConfigRobot({}).segundaMirada).toBe('observar');
    expect(normalizarConfigRobot({ segundaMirada: 'ACTIVO' as never }).segundaMirada).toBe(
      'observar',
    );
    expect(normalizarConfigRobot({ segundaMirada: 'apagado' }).segundaMirada).toBe('apagado');
    const e = await escenario();
    const r = await e.equipo('GET', '/datos/admin/robot-identidad');
    expect(r.datos.config.segundaMirada).toBe('observar');
  });

  it('encenderla («activo») la firma solo el dueño; apagarla o volver a observar, cualquiera del equipo', async () => {
    const e = await escenario();
    const otra = await e.m.cuenta('admin', 'Persona del equipo');
    const poner = (segundaMirada: string) =>
      e.m.llamar(
        'PUT',
        '/datos/admin/robot-identidad',
        { activo: true, topeHora: 20, muestraDia: 5, segundaMirada },
        otra.token,
      );
    const no = await poner('activo');
    expect(no.estado).toBe(403);
    expect((await e.resumen()).modo).toBe('observar');
    expect((await e.configurar({ segundaMirada: 'activo' })).estado).toBe(200);
    // Ya encendida por el dueño, guardar otra cosa no pide su firma de nuevo.
    expect((await poner('activo')).estado).toBe(200);
    expect((await poner('observar')).estado).toBe(200);
    expect((await poner('cualquiera')).estado).toBe(400);
  });

  it('apagada no mira ni guarda nada', async () => {
    const e = await escenario({ modo: 'apagado' });
    const a = await e.conductor('Conductor Uno');
    await e.vuelta();
    expect(e.pedidos).toHaveLength(0);
    expect(await e.segundas(a.id)).toEqual([]);
  });
});

describe('C-SEGUNDA-MIRADA · observar', () => {
  it('mira otra vez, guarda el resultado con su costo y NO aprueba a nadie', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Uno');
    const r = await e.vuelta();
    expect(r.aprobadas).toEqual([]);
    expect(await e.kyc(a.id)).toEqual({ estado: 'pendiente', por: null });
    expect(await e.segundas(a.id)).toEqual([
      {
        resultado: 'misma',
        confianza: 92,
        color: 'verde',
        microdolares: costoMicroVerificacion(ENTRADA, SALIDA),
        primera_confianza: 50,
      },
    ]);
    // La primera comparación no se toca: quedan las dos, una al lado de la otra.
    const primera = await e.m.DB.prepare(
      'SELECT resultado, confianza FROM verificacion_caras WHERE conductor_id = ?',
    )
      .bind(a.id)
      .first();
    expect(primera).toEqual({ resultado: 'dudoso', confianza: 50 });
    // El gasto entra en el mismo tope del día.
    const g = await e.m.DB.prepare(
      'SELECT microdolares, llamadas FROM verificacion_ia_gasto',
    ).first();
    expect(g).toEqual({ microdolares: costoMicroVerificacion(ENTRADA, SALIDA), llamadas: 1 });
  });

  it('subir la foto no espera la segunda mirada: la hace la vuelta de fondo', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Uno');
    const env = { DB: e.m.DB, ...e.m.extra } as unknown as Env;
    await correrRobotIdentidad(env, e.m.DB, { soloId: a.id, sinSegunda: true });
    expect(e.pedidos).toHaveLength(0);
    await correrRobotIdentidad(env, e.m.DB, { soloId: a.id });
    expect(e.pedidos).toHaveLength(1);
  });

  it('una sola segunda mirada por foto, aunque falle; una foto nueva sí se mira', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Uno');
    e.contestar(null);
    await e.vuelta();
    await e.vuelta();
    expect(e.pedidos).toHaveLength(1);
    expect(await e.segundas(a.id)).toMatchObject([{ resultado: 'sin_ia', color: 'sin_ia' }]);
    expect((await e.kyc(a.id))?.estado).toBe('pendiente');
    // Otra foto de su cara, con su propia primera comparación: es otra mirada.
    await e.m.DB.prepare(
      "UPDATE verificacion_fotos SET estado = 'reemplazada' WHERE conductor_id = ? AND paso = 'cara'",
    )
      .bind(a.id)
      .run();
    await e.foto(a.id, 'cara', `kyc/${a.id}/cara2`);
    await e.m.DB.batch([
      e.m.DB.prepare('UPDATE kyc SET selfie = ? WHERE usuario_id = ?').bind(
        `kyc/${a.id}/cara2`,
        a.id,
      ),
      e.m.DB.prepare(
        "UPDATE verificacion_caras SET comparado_en = datetime('now') WHERE conductor_id = ?",
      ).bind(a.id),
    ]);
    e.contestar(MISMA);
    await e.vuelta();
    expect(e.pedidos).toHaveLength(2);
    expect((await e.segundas(a.id)).map((x) => x.resultado).sort()).toEqual(['misma', 'sin_ia']);
  });

  it('solo si la primera salió «dudoso» y lo demás está en verde', async () => {
    const e = await escenario();
    await e.conductor('Cara Distinta', { primera: 'distinta', confianza: 90 });
    await e.conductor('Cedula Ambar', { cedula: 'amarillo' });
    await e.vuelta();
    expect(e.pedidos).toHaveLength(0);
  });

  it('sin el «sí» guardado del conductor la foto no sale', async () => {
    const e = await escenario();
    await e.conductor('Dijo No', { permiso: 'no' });
    await e.conductor('Sin Respuesta', { permiso: 'ninguno' });
    await e.vuelta();
    expect(e.pedidos).toHaveLength(0);
  });

  it('la propia segunda mirada exige el «sí» y no pregunta dos veces aunque se pida a la vez', async () => {
    const e = await escenario();
    const env = { DB: e.m.DB, ...e.m.extra } as unknown as Env;
    const no = await e.conductor('Dijo No', { permiso: 'no' });
    expect(await hacerSegundaMirada(env, e.m.DB, no.id)).toBe(false);
    const si = await e.conductor('Dijo Si');
    const dos = await Promise.all([
      hacerSegundaMirada(env, e.m.DB, si.id),
      hacerSegundaMirada(env, e.m.DB, si.id),
    ]);
    expect(dos.filter(Boolean)).toHaveLength(1);
    expect(e.pedidos).toHaveLength(1);
  });

  it.each([
    ['el almacén falla', true],
    ['la foto ya no está', false],
  ])(
    'no se puede leer la foto guardada (%s): se registra, no se insiste y el robot hace lo demás por esa persona',
    async (_n, lanza) => {
      const e = await escenario();
      const a = await e.conductor('Conductor Uno');
      // Su moto lleva una captura de pantalla en vez de la foto: hoy el robot se la pide otra vez.
      await e.m.DB.batch([
        e.m.DB.prepare(
          "INSERT INTO vehiculos (id, conductor_id, tipo, placa, placa_estado, anio, estado) VALUES ('moto-1', ?, 'moto', 'AA1B22C', 'VE', 2022, 'en_revision')",
        ).bind(a.id),
        e.m.DB.prepare(
          "UPDATE repartidores SET vehiculo_activo_id = 'moto-1' WHERE usuario_id = ?",
        ).bind(a.id),
        e.m.DB.prepare(
          "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, ia_que, ia_confianza) VALUES ('frente-1', 'moto-1', 'foto_frente', 'v/frente-1', 'pantalla', 95)",
        ),
      ]);
      const cubo = e.m.extra.BUCKET as R2Bucket;
      const leer = cubo.get.bind(cubo);
      let lecturas = 0;
      cubo.get = (async (clave: string) => {
        if (clave !== `kyc/${a.id}/doc`) return leer(clave);
        lecturas += 1;
        if (lanza) throw new Error('el almacén no contesta');
        return null;
      }) as typeof cubo.get;
      expect((await e.vuelta()).pedidas).toEqual([a.id]);
      await e.vuelta();
      expect(lecturas).toBe(1);
      expect(e.pedidos).toHaveLength(0);
      expect(await e.segundas(a.id)).toMatchObject([{ resultado: 'sin_ia', microdolares: 0 }]);
      expect((await e.kyc(a.id))?.estado).toBe('pendiente');
      const errores = await e.m.DB.prepare(
        "SELECT COUNT(*) AS n FROM errores_servidor WHERE ruta = 'verificacion:segunda-mirada'",
      ).first<{ n: number }>();
      expect(errores?.n).toBe(1);
    },
  );

  it('con el tope del día lleno no mira ni gasta su única mirada', async () => {
    const e = await escenario({ env: { TOPE_VERIFICACION_IA_CENTAVOS: '1' } });
    const a = await e.conductor('Conductor Uno');
    await e.m.DB.prepare(
      "INSERT INTO verificacion_ia_gasto (dia, microdolares, llamadas) VALUES (date('now'), 10000, 9)",
    ).run();
    await e.vuelta();
    expect(e.pedidos).toHaveLength(0);
    expect(await e.segundas(a.id)).toEqual([]);
  });

  it('manda las dos fotos completas y pide mirar la foto del titular, sin adelantar la respuesta', async () => {
    const e = await escenario();
    await e.conductor('Conductor Uno');
    await e.vuelta();
    const p = e.pedidos[0]!;
    expect(p.imagenes.map((i) => i.detalle)).toEqual(['high', 'high']);
    expect(p.sistema).toMatch(/recuadro/);
    expect(p.sistema).toMatch(/hermano/);
    expect(p.sistema).not.toMatch(/dudoso 50|Ante la duda, «dudoso»/);
  });
});

describe('C-SEGUNDA-MIRADA · activo', () => {
  it('aprueba con la segunda mirada clara, por el camino de siempre', async () => {
    const e = await escenario({ modo: 'activo' });
    const a = await e.conductor('Conductor Uno');
    const r = await e.vuelta();
    expect(r.aprobadas).toEqual([a.id]);
    expect(await e.kyc(a.id)).toEqual({ estado: 'aprobado', por: ROBOT_ID });
    const d = await e.m.DB.prepare(
      "SELECT detalle FROM kyc_auto_decisiones WHERE conductor_id = ? AND que = 'aprobo'",
    )
      .bind(a.id)
      .first<{ detalle: string }>();
    expect(d?.detalle).toBe('cedula,cara,segunda_mirada');
    expect((await e.resumen()).habriaAprobado).toMatchObject({ total: 1, aproboSola: 1 });
  });

  it('lo que se miró en «observar» vale al encenderla, sin volver a mirar', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Uno');
    await e.vuelta();
    expect((await e.configurar({ segundaMirada: 'activo' })).datos.aprobadas).toBe(1);
    expect((await e.kyc(a.id))?.estado).toBe('aprobado');
    expect(e.pedidos).toHaveLength(1);
  });

  it.each([
    ['sigue dudosa', { ...MISMA, resultado: 'dudoso', confianza: 95 }],
    ['es otra persona', { ...MISMA, resultado: 'distinta', confianza: 95 }],
    ['poca confianza', { ...MISMA, confianza: 79 }],
    ['un rasgo no cuadra', { ...MISMA, difieren: ['nariz'] }],
    ['no se distingue la cara', { ...MISMA, seDistingue: false }],
    ['dice que sí sin decir en qué', { ...MISMA, coinciden: ['ojos'] }],
    ['respuesta sin forma', { hola: 1 }],
    ['el lector falla', null],
  ])('%s: a una persona, y nunca rechaza', async (_n, contesta) => {
    const e = await escenario({ modo: 'activo' });
    const a = await e.conductor('Conductor Uno');
    e.contestar(contesta);
    expect((await e.vuelta()).aprobadas).toEqual([]);
    expect(await e.kyc(a.id)).toEqual({ estado: 'pendiente', por: null });
  });

  it('una cara «distinta» en la primera nunca se aprueba, aunque haya una segunda mirada a favor', async () => {
    const e = await escenario({ modo: 'activo' });
    const a = await e.conductor('Conductor Uno', { primera: 'distinta', confianza: 60 });
    await e.m.DB.prepare(
      `INSERT INTO verificacion_segunda_mirada (conductor_id, cara_id, doc_id, resultado, confianza, color)
       SELECT ?1, (SELECT id FROM verificacion_fotos WHERE conductor_id = ?1 AND paso = 'cara'),
              (SELECT id FROM verificacion_fotos WHERE conductor_id = ?1 AND paso = 'doc_frente'), 'misma', 99, 'verde'`,
    )
      .bind(a.id)
      .run();
    expect((await e.vuelta()).aprobadas).toEqual([]);
    expect((await e.kyc(a.id))?.estado).toBe('pendiente');
  });

  it('una mirada hecha antes de la última comparación no aprueba ni sale en la ficha', async () => {
    const e = await escenario({ modo: 'activo' });
    const a = await e.conductor('Conductor Uno');
    // Las mismas dos fotos, miradas hace dos horas; la primera comparación se rehízo después.
    await e.m.DB.prepare(
      `INSERT INTO verificacion_segunda_mirada (conductor_id, cara_id, doc_id, resultado, confianza, color, creado_en)
       SELECT ?1, (SELECT id FROM verificacion_fotos WHERE conductor_id = ?1 AND paso = 'cara'),
              (SELECT id FROM verificacion_fotos WHERE conductor_id = ?1 AND paso = 'doc_frente'),
              'misma', 99, 'verde', datetime('now', '-2 hours')`,
    )
      .bind(a.id)
      .run();
    expect((await e.vuelta()).aprobadas).toEqual([]);
    expect((await e.kyc(a.id))?.estado).toBe('pendiente');
    const f = await e.equipo('GET', `/datos/admin/conductores/${a.id}/kyc`);
    const cara = f.datos.documentos.find((d: { clave: string }) => d.clave === 'cara');
    expect(cara.segunda).toBeUndefined();
  });

  it('la mirada de una foto anterior no aprueba la foto nueva', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Uno');
    await e.vuelta();
    await e.m.DB.prepare(
      "UPDATE verificacion_fotos SET estado = 'reemplazada' WHERE conductor_id = ? AND paso = 'cara'",
    )
      .bind(a.id)
      .run();
    await e.foto(a.id, 'cara', `kyc/${a.id}/otra`);
    e.contestar({ ...MISMA, resultado: 'dudoso' });
    expect((await e.configurar({ segundaMirada: 'activo' })).datos.aprobadas).toBe(0);
    await e.vuelta();
    expect((await e.kyc(a.id))?.estado).toBe('pendiente');
  });
});

describe('C-SEGUNDA-MIRADA · lo que ve el equipo', () => {
  it('la ficha trae la segunda mirada junto a la primera', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Uno');
    await e.vuelta();
    const f = await e.equipo('GET', `/datos/admin/conductores/${a.id}/kyc`);
    const cara = f.datos.documentos.find((d: { clave: string }) => d.clave === 'cara');
    expect(cara.ia).toMatchObject({ clase: 'dudoso', confianza: 50, color: 'amarillo' });
    expect(cara.segunda).toEqual({ resultado: 'misma', confianza: 92, color: 'verde' });
    // Mirar la ficha no vuelve a preguntar.
    expect(e.pedidos).toHaveLength(1);
  });

  it('el resumen cruza lo que habría aprobado con lo que decidió el equipo', async () => {
    const e = await escenario();
    const bien = await e.conductor('Conductor Uno');
    const mal = await e.conductor('Conductor Dos');
    const espera = await e.conductor('Conductor Tres');
    await e.vuelta();
    e.contestar({ ...MISMA, resultado: 'dudoso', confianza: 60 });
    const duda = await e.conductor('Conductor Cuatro');
    await e.vuelta();
    const decidir = (id: string, estado: string) =>
      e.equipo('PATCH', `/datos/admin/kyc/${id}`, { estado, motivo: 'La cara es de otra persona' });
    expect((await decidir(bien.id, 'aprobado')).estado).toBe(200);
    expect((await decidir(mal.id, 'rechazado')).estado).toBe(200);
    expect((await decidir(duda.id, 'aprobado')).estado).toBe(200);
    expect(await e.kyc(espera.id)).toMatchObject({ estado: 'pendiente' });
    const s = await e.resumen();
    expect(s).toMatchObject({
      modo: 'observar',
      dias: 30,
      miradas: 4,
      habriaAprobado: { total: 3, equipoAprobo: 1, equipoRechazo: 1, otraFoto: 0, sinDecidir: 1 },
      noHabriaAprobado: { total: 1, equipoAprobo: 1, equipoRechazo: 0, otraFoto: 0, sinDecidir: 0 },
      sinRespuesta: 0,
      costoPorMiradaMicro: costoMicroVerificacion(ENTRADA, SALIDA),
    });
    expect(s.rechazadas.map((x: { id: string }) => x.id)).toEqual([mal.id]);
  });

  it('mirar el resumen no escribe', async () => {
    const e = await escenario();
    await e.conductor('Conductor Uno');
    await e.vuelta();
    await e.m.sesionLista(e.admin.token);
    const total = () =>
      e.m.DB.prepare('SELECT total_changes() AS n')
        .first<{ n: number }>()
        .then((x) => x?.n);
    const antes = await total();
    await e.resumen();
    expect(await total()).toBe(antes);
  });

  it('borrar la cuenta borra su segunda mirada', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Uno');
    await e.vuelta();
    expect(await e.segundas(a.id)).toHaveLength(1);
    expect((await e.m.llamar('DELETE', '/datos/cuentas/yo', undefined, a.token)).estado).toBe(200);
    expect(await e.segundas(a.id)).toEqual([]);
  });
});

describe('C-SEGUNDA-MIRADA · el veredicto (puro)', () => {
  it('verde solo con «misma», 80 o más, cara visible, cuatro rasgos iguales y ninguno distinto', () => {
    const base = { seDistingue: true, coinciden: RASGOS, difieren: [] as string[] };
    expect(veredictoSegunda({ ...base, resultado: 'misma', confianza: 80 }).color).toBe('verde');
    expect(veredictoSegunda({ ...base, resultado: 'misma', confianza: 79 }).color).toBe('amarillo');
    expect(
      veredictoSegunda({ ...base, resultado: 'misma', confianza: 99, difieren: ['orejas'] }),
    ).toEqual({ resultado: 'dudoso', confianza: 99, color: 'amarillo' });
    expect(veredictoSegunda({ ...base, resultado: 'distinta', confianza: 99 }).color).toBe('rojo');
  });
});
