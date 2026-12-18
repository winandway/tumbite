import { afterEach, describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { olvidarSegundoFactor } from './segundoFactor';
import { olvidarAnotadosRecientes } from './accesoInterno';

/**
 * C-ESPERANDO-AL-CONDUCTOR (18 dic 2026, Richard, víspera de la prueba piloto de Valencia) — todos los
 * países. Sus palabras: «cuando yo entro y acepto el documento… y salgo, sigue diciendo nuevo… los que
 * tengan un documento para aceptar, que yo tenga que hundir un botón verde… los he abierto varias veces
 * a los mismos».
 *
 * Caso real: Jesús Rodríguez (VE-VAL-000159). El seguro subido por el conductor se le PIDIÓ DE NUEVO (el
 * lector vio un certificado médico) y el carro ya estaba aprobado: no había ningún botón verde por tocar y
 * la tarjeta decía «Nuevo · Subió el seguro» y «Por decidir: Vehículo y sus fotos».
 *
 * Regla: «Nuevo» y «Por decidir» salen SOLO si hay un documento esperando la decisión del equipo. Si todo lo
 * pendiente le toca al conductor, la tarjeta va a «Esperando al conductor» (fuera de la vista normal) y el
 * número del menú no la cuenta. Cuando sube lo nuevo, vuelve sola con «Nuevo».
 */
afterEach(() => {
  olvidarSegundoFactor();
  olvidarAnotadosRecientes();
});

type Mundo = ReturnType<typeof mundo>;
const ZONA = 'VE-VAL-PRUEBA';
let serie = 0;

/** Un conductor que ya trabajaba, con su carro aprobado y un seguro subido hace `horas`. */
async function conSeguro(m: Mundo, nombre: string, horas = 3) {
  const c = await m.cuenta('repartidor', nombre);
  const v = `veh-esp-${++serie}`;
  await m.DB.batch([
    m.DB.prepare(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES (?, 'Valencia', 'VE', 'USD', 'America/Caracas', 10.2, -68, 20, 1)`,
    ).bind(ZONA),
    m.DB.prepare(
      "UPDATE usuarios SET zona_id = ?, es_prueba = 0, creado_en = datetime('now', '-3 days') WHERE id = ?",
    ).bind(ZONA, c.id),
    m.DB.prepare(
      `INSERT INTO repartidores (usuario_id, zona_id, ubicacion_en, codigo, activacion_avisada_en)
       VALUES (?, ?, datetime('now'), ?, datetime('now'))
       ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id, codigo = excluded.codigo,
         activacion_avisada_en = excluded.activacion_avisada_en`,
    ).bind(c.id, ZONA, `VE-VAL-0${serie}`),
    m.DB.prepare(
      `INSERT OR REPLACE INTO kyc (usuario_id, estado, doc_tipo, enviado_en, revisado_en)
       VALUES (?, 'aprobado', 'identificacion', datetime('now', '-2 days'), datetime('now', '-2 days'))`,
    ).bind(c.id),
    m.DB.prepare(
      `INSERT INTO vehiculos (id, conductor_id, tipo, carroceria, placa, placa_estado, anio, estado)
       VALUES (?, ?, 'carro', 'auto', ?, 'VE', 2022, 'aprobado')`,
    ).bind(v, c.id, `ES${String(1000 + serie)}`),
    m.DB.prepare(
      `INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, creado_en)
       VALUES (?, ?, 'seguro', ?, 'pendiente', datetime('now', ?))`,
    ).bind(`doc-esp-${serie}`, v, `veh/${v}/seguro`, `-${horas} hours`),
  ]);
  return { c, v, doc: `doc-esp-${serie}` };
}

/** El robot le pidió el seguro de nuevo: la foto del asistente en «repetir» (el pedido de reemplazo se cerró solo). */
async function pedirSeguro(m: Mundo, id: string, horas = 3) {
  await m.DB.batch([
    m.DB.prepare(
      `INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, estado, motivo, creado_en)
       VALUES (?, ?, 'seguro', ?, 'repetir', 'la foto muestra otra cosa', datetime('now', ?))`,
    ).bind(`foto-esp-${++serie}`, id, `verificacion/${id}/seguro-1`, `-${horas} hours`),
    m.DB.prepare(
      `INSERT INTO pedidos_reemplazo (id, conductor_id, clave, motivo, vence_en, creado_por, creado_en, resuelto_en)
       VALUES (?, ?, 'seguro', 'la foto muestra otra cosa', datetime('now', '+7 days'), NULL,
               datetime('now', ?), datetime('now', ?))`,
    ).bind(`ped-esp-${serie}`, id, `-${horas} hours`, `-${horas} hours`),
  ]);
}

async function escenario() {
  const m = mundo();
  const admin = await m.cuenta('admin', 'Soporte Esperando');
  const pide = async (estado: string) => {
    const r = await m.llamar(
      'GET',
      `/datos/admin/kyc?cuentas=reales&estado=${estado}`,
      undefined,
      admin.token,
    );
    expect(r.estado).toBe(200);
    return r.datos as {
      solicitudes: {
        id: string;
        nombre: string;
        subido?: { que: string; nuevo: boolean } | null;
        porDecidir: string[];
        esperaConductor?: string[];
      }[];
      totales: Record<string, number> | null;
    };
  };
  const menu = async () => {
    const a = await m.llamar('GET', '/datos/panel/avisos', undefined, admin.token);
    const lista = (a.datos.menu ?? a.datos.pendientesMenu ?? []) as {
      clave: string;
      cantidad: number;
    }[];
    return lista.find((x) => x.clave === 'verifications')?.cantidad ?? 0;
  };
  return { m, pide, menu };
}

describe('C-ESPERANDO-AL-CONDUCTOR: «Nuevo» y «Por decidir» solo con un botón verde por tocar', () => {
  it('el caso de Jesús: seguro pedido de nuevo y carro aprobado, sin «Nuevo», fuera de la vista normal y sin sumar al menú', async () => {
    const s = await escenario();
    const jesus = await conSeguro(s.m, 'Jesus Rodriguez');
    await pedirSeguro(s.m, jesus.c.id);

    for (const bandeja of ['cuentas_nuevas', 'por_revisar'])
      expect((await s.pide(bandeja)).solicitudes.map((x) => x.nombre)).not.toContain(
        'Jesus Rodriguez',
      );
    const espera = await s.pide('esperando_conductor');
    const fila = espera.solicitudes.find((x) => x.nombre === 'Jesus Rodriguez');
    expect(fila).toBeTruthy();
    expect(fila?.subido?.nuevo).toBe(false);
    expect(fila?.porDecidir).toEqual([]);
    expect(fila?.esperaConductor).toEqual(['doc_vehiculo:seguro']);
    // Los contadores de las pestañas y el número del menú.
    expect(espera.totales).toMatchObject({
      cuentas_nuevas: 0,
      por_revisar: 0,
      esperando_conductor: 1,
    });
    expect(await s.menu()).toBe(0);
  });

  it('cuando el conductor sube el seguro nuevo, la tarjeta vuelve sola a «Documentos por revisar» con «Nuevo»', async () => {
    const s = await escenario();
    const jesus = await conSeguro(s.m, 'Jesus Rodriguez', 3);
    await pedirSeguro(s.m, jesus.c.id, 3);
    // Lo sube de nuevo una hora después (la foto vieja se reemplaza; el documento nuevo queda pendiente).
    await s.m.DB.batch([
      s.m.DB.prepare(
        "UPDATE verificacion_fotos SET estado = 'reemplazada' WHERE conductor_id = ? AND paso = 'seguro'",
      ).bind(jesus.c.id),
      s.m.DB.prepare("UPDATE vehiculo_documentos SET estado = 'reemplazado' WHERE id = ?").bind(
        jesus.doc,
      ),
      s.m.DB.prepare(
        `INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, creado_en)
         VALUES ('doc-esp-nuevo', ?, 'seguro', 'veh/nuevo/seguro', 'pendiente', datetime('now', '-1 hours'))`,
      ).bind(jesus.v),
      s.m.DB.prepare(
        `INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, estado, creado_en)
         VALUES ('foto-esp-nueva', ?, 'seguro', 'verificacion/nueva/seguro-2', 'vigente', datetime('now', '-1 hours'))`,
      ).bind(jesus.c.id),
    ]);
    const cola = await s.pide('por_revisar');
    const fila = cola.solicitudes.find((x) => x.nombre === 'Jesus Rodriguez');
    expect(fila?.subido).toMatchObject({ que: 'doc_vehiculo:seguro', nuevo: true });
    expect(fila?.porDecidir).toEqual(['vehiculo']);
    expect((await s.pide('esperando_conductor')).solicitudes).toHaveLength(0);
    expect(await s.menu()).toBe(1);
  });

  it('un seguro subido después de lo pedido NO se esconde aunque quede una foto vieja en «repetir» (nunca se esconde un documento nuevo)', async () => {
    const s = await escenario();
    const c = await conSeguro(s.m, 'Maria Gonzalez', 1);
    // La foto pedida es de hace dos días; el documento pendiente lo subió ella hace una hora por «Tus papeles».
    await pedirSeguro(s.m, c.c.id, 48);
    const cola = await s.pide('por_revisar');
    expect(cola.solicitudes.map((x) => x.nombre)).toContain('Maria Gonzalez');
    expect(await s.menu()).toBe(1);
  });

  it('quien tiene un seguro pedido de nuevo y OTRO documento esperando al equipo sigue en la cola normal, solo por el que sí decide el equipo', async () => {
    const s = await escenario();
    const c = await conSeguro(s.m, 'Pedro Ramirez', 3);
    await pedirSeguro(s.m, c.c.id, 3);
    await s.m.DB.prepare(
      `INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, creado_en)
       VALUES ('doc-esp-insp', ?, 'inspeccion', 'veh/insp', 'pendiente', datetime('now', '-30 minutes'))`,
    )
      .bind(c.v)
      .run();
    const cola = await s.pide('por_revisar');
    const fila = cola.solicitudes.find((x) => x.nombre === 'Pedro Ramirez');
    expect(fila?.subido).toMatchObject({ que: 'doc_vehiculo:inspeccion', nuevo: true });
    expect((await s.pide('esperando_conductor')).solicitudes).toHaveLength(0);
  });
});
