import { afterEach, describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { olvidarSegundoFactor } from './segundoFactor';
import { olvidarAnotadosRecientes } from './accesoInterno';
import {
  consultaPagina,
  leerDiasSubio,
  leerEstadoBandeja,
  leerOrdenBandeja,
} from './rutas/kycBandeja';

/**
 * C-DOS-BANDEJAS (17 dic 2026, Richard, víspera de la prueba piloto de Valencia) — todos los países.
 *
 * Al juntar todo en «Documentos por revisar», las cuentas recién creadas quedaron mezcladas con los
 * documentos sueltos de gente vieja, y las nuevas al final de la cola: cuando alguien llamaba diciendo
 * «verifica a la persona que se acaba de registrar», no la encontraba. Ahora son dos bandejas, cada una
 * con su contador exacto, y una persona NUNCA sale en las dos:
 *   1. «Cuentas nuevas» (primera pestaña, por defecto): quien todavía NO ha tenido su primera habilitación
 *      completa para trabajar. CUALQUIER pendiente suyo va aquí (su identidad, un papel dudoso que el robot
 *      dejó, la inspección): lo que Richard busca cuando lo llaman es «el que se acaba de registrar».
 *   2. «Documentos por revisar»: solo quien YA trabajaba (ya se le avisó «tu cuenta fue activada») y subió
 *      un documento suelto después (inspección, seguro, foto nueva de la moto). Lo más nuevo arriba, con fecha.
 */
afterEach(() => {
  olvidarSegundoFactor();
  olvidarAnotadosRecientes();
});

type Mundo = ReturnType<typeof mundo>;
const ZONA = 'VE-VAL-PRUEBA';
let serie = 0;

type Persona = {
  nombre: string;
  /** Su identidad: sin fila (nunca la envió), pendiente, aprobada o rechazada. */
  kyc?: 'pendiente' | 'aprobado' | 'rechazado';
  /** Hace cuántas horas envió su identidad. */
  horasKyc?: number;
  /** Un documento de su vehículo subido y sin revisar, hace tantas horas. */
  inspeccionHace?: number;
  codigo?: string;
  telefono?: string;
  correo?: string;
  /** Ya tuvo su primera habilitación completa (se le avisó «tu cuenta fue activada»): ya trabajaba. */
  activada?: boolean;
  /** Hace cuántas horas creó su cuenta (por defecto, una hora antes de lo primero que subió). */
  registradoHace?: number;
};

async function persona(m: Mundo, p: Persona) {
  const c = await m.cuenta('repartidor', p.nombre);
  const ops = [
    m.DB.prepare(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES (?, 'Valencia', 'VE', 'USD', 'America/Caracas', 10.2, -68, 20, 1)`,
    ).bind(ZONA),
    m.DB.prepare(
      "UPDATE usuarios SET zona_id = ?, telefono = ?, es_prueba = 0, creado_en = datetime('now', ?) WHERE id = ?",
    ).bind(
      ZONA,
      p.telefono ?? null,
      `-${p.registradoHace ?? (p.horasKyc ?? p.inspeccionHace ?? 1) + 1} hours`,
      c.id,
    ),
    m.DB.prepare(
      `INSERT INTO repartidores (usuario_id, zona_id, ubicacion_en, codigo, activacion_avisada_en)
       VALUES (?, ?, datetime('now'), ?, CASE WHEN ? = 1 THEN datetime('now') END)
       ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id, codigo = excluded.codigo,
         activacion_avisada_en = excluded.activacion_avisada_en`,
    ).bind(c.id, ZONA, p.codigo ?? null, p.activada ? 1 : 0),
  ];
  if (p.correo)
    ops.push(m.DB.prepare('UPDATE usuarios SET correo = ? WHERE id = ?').bind(p.correo, c.id));
  if (p.kyc)
    ops.push(
      m.DB.prepare(
        `INSERT OR REPLACE INTO kyc (usuario_id, estado, doc_tipo, doc_frente, doc_reverso, selfie, enviado_en, revisado_en)
         VALUES (?, ?, 'identificacion', ?, ?, ?, datetime('now', ?), CASE WHEN ? != 'pendiente' THEN datetime('now') END)`,
      ).bind(
        c.id,
        p.kyc,
        `verificacion/${c.id}/doc_frente-1`,
        `verificacion/${c.id}/doc_reverso-1`,
        `verificacion/${c.id}/cara-1`,
        `-${p.horasKyc ?? 1} hours`,
        p.kyc,
      ),
    );
  if (p.inspeccionHace !== undefined) {
    const v = `veh-dos-${++serie}`;
    ops.push(
      m.DB.prepare(
        `INSERT INTO vehiculos (id, conductor_id, tipo, carroceria, placa, placa_estado, anio, estado)
         VALUES (?, ?, 'carro', 'auto', ?, 'VE', 2022, 'aprobado')`,
      ).bind(v, c.id, `DB${String(1000 + serie)}`),
      m.DB.prepare(
        `INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, creado_en)
         VALUES (?, ?, 'inspeccion', ?, 'pendiente', datetime('now', ?))`,
      ).bind(`doc-dos-${serie}`, v, `veh/${v}/inspeccion`, `-${p.inspeccionHace} hours`),
    );
  }
  await m.DB.batch(ops);
  return c;
}

async function escenario() {
  const m = mundo();
  const admin = await m.cuenta('admin', 'Soporte Bandejas');
  const pide = async (consulta: string) => {
    const r = await m.llamar(
      'GET',
      `/datos/admin/kyc?cuentas=reales${consulta}`,
      undefined,
      admin.token,
    );
    expect(r.estado).toBe(200);
    return r.datos as {
      solicitudes: {
        id: string;
        nombre: string;
        subido?: { en?: string; que: string } | null;
        registrado?: string | null;
      }[];
      totales: Record<string, number> | null;
    };
  };
  const nombres = (d: { solicitudes: { nombre: string }[] }) => d.solicitudes.map((s) => s.nombre);
  return { m, admin, pide, nombres };
}

describe('C-DOS-BANDEJAS: cada persona en UNA sola bandeja', () => {
  it('«Cuentas nuevas» trae a quien aún no tuvo su primera habilitación, con CUALQUIER pendiente; «Documentos por revisar», solo a quien ya trabajaba', async () => {
    const s = await escenario();
    // Nuevas (ninguna se ha activado): identidad esperando, identidad más papel, y una sin identidad enviada.
    await persona(s.m, { nombre: 'Nueva Uno', kyc: 'pendiente', horasKyc: 5 });
    await persona(s.m, { nombre: 'Nueva Dos', kyc: 'pendiente', horasKyc: 1, inspeccionHace: 1 });
    await persona(s.m, { nombre: 'Sin Identidad', inspeccionHace: 30 });
    // Ya trabajaban (se les avisó «tu cuenta fue activada») y subieron un papel suelto después.
    await persona(s.m, {
      nombre: 'Vieja Aprobada',
      kyc: 'aprobado',
      activada: true,
      inspeccionHace: 72,
    });
    await persona(s.m, {
      nombre: 'Vieja Rechazada',
      kyc: 'rechazado',
      activada: true,
      inspeccionHace: 48,
    });
    // Ya trabajaba y no tiene nada por revisar: no sale en ninguna.
    await persona(s.m, { nombre: 'Todo Listo', kyc: 'aprobado', activada: true });

    const nuevas = await s.pide('&estado=cuentas_nuevas');
    // Lo más nuevo arriba: Nueva Dos (1 h) antes que Nueva Uno (5 h); Sin Identidad (30 h) al final.
    expect(s.nombres(nuevas)).toEqual(['Nueva Dos', 'Nueva Uno', 'Sin Identidad']);
    const docs = await s.pide('&estado=por_revisar');
    expect(s.nombres(docs)).toEqual(['Vieja Rechazada', 'Vieja Aprobada']);
    // Cada fila de documentos trae la fecha de lo que subió.
    for (const f of docs.solicitudes) expect(f.subido?.en, f.nombre).toBeTruthy();

    // Nunca en las dos a la vez.
    const enNuevas = new Set(s.nombres(nuevas));
    expect(s.nombres(docs).filter((n) => enNuevas.has(n))).toEqual([]);
    // Los dos contadores son exactos y se ven desde cualquiera de las dos pestañas.
    for (const t of [nuevas.totales, docs.totales])
      expect(t).toMatchObject({ cuentas_nuevas: 3, por_revisar: 2 });
  });

  it('el robot aprobó la identidad de una cuenta nueva pero dejó un papel dudoso: sigue en «Cuentas nuevas»; pasa a «Documentos» solo cuando se activa', async () => {
    const s = await escenario();
    // La identidad ya la decidió el robot (aprobada) y el equipo aún no activa la cuenta: la inspección
    // quedó por revisar. Es «el que se acaba de registrar».
    const c = await persona(s.m, {
      nombre: 'Recién Registrado',
      kyc: 'aprobado',
      horasKyc: 1,
      inspeccionHace: 1,
    });
    await s.m.DB.prepare("UPDATE kyc SET revisado_por = 'robot-verificacion' WHERE usuario_id = ?")
      .bind(c.id)
      .run();
    expect(s.nombres(await s.pide('&estado=cuentas_nuevas'))).toEqual(['Recién Registrado']);
    expect(s.nombres(await s.pide('&estado=por_revisar'))).toEqual([]);
    // Cuando se le activa la cuenta por primera vez, ya «trabaja»: lo que suba después es un papel suelto.
    await s.m.DB.prepare(
      "UPDATE repartidores SET activacion_avisada_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(c.id)
      .run();
    expect(s.nombres(await s.pide('&estado=cuentas_nuevas'))).toEqual([]);
    expect(s.nombres(await s.pide('&estado=por_revisar'))).toEqual(['Recién Registrado']);
  });

  it('abrir sin pestaña es «Cuentas nuevas»; un enlace viejo «pendiente» cae ahí y «le_falta_algo» en los documentos', async () => {
    expect(leerEstadoBandeja(undefined)).toBe('cuentas_nuevas');
    expect(leerEstadoBandeja('')).toBe('cuentas_nuevas');
    expect(leerEstadoBandeja('pendiente')).toBe('cuentas_nuevas');
    expect(leerEstadoBandeja('le_falta_algo')).toBe('por_revisar');
    const s = await escenario();
    await persona(s.m, { nombre: 'Nueva Uno', kyc: 'pendiente' });
    await persona(s.m, {
      nombre: 'Vieja Aprobada',
      kyc: 'aprobado',
      activada: true,
      inspeccionHace: 72,
    });
    expect(s.nombres(await s.pide(''))).toEqual(['Nueva Uno']);
  });

  it('al activarse, la cuenta nueva pasa a «Documentos» solo si le queda un papel suelto, y sale de la cola si no', async () => {
    const s = await escenario();
    const conPapel = await persona(s.m, {
      nombre: 'Con Papel',
      kyc: 'pendiente',
      inspeccionHace: 2,
    });
    const sinPapel = await persona(s.m, { nombre: 'Sin Papel', kyc: 'pendiente', horasKyc: 3 });
    expect(s.nombres(await s.pide('&estado=cuentas_nuevas'))).toEqual(['Con Papel', 'Sin Papel']);
    // Se decide su identidad (aún no se activan): quien no tiene más pendientes sale de la cola; la otra sigue siendo nueva.
    for (const id of [conPapel.id, sinPapel.id])
      await s.m.DB.prepare(
        "UPDATE kyc SET estado = 'aprobado', revisado_en = datetime('now') WHERE usuario_id = ?",
      )
        .bind(id)
        .run();
    expect(s.nombres(await s.pide('&estado=cuentas_nuevas'))).toEqual(['Con Papel']);
    // Se activa la cuenta: el papel que le queda ya es un papel suelto.
    await s.m.DB.prepare(
      "UPDATE repartidores SET activacion_avisada_en = datetime('now') WHERE usuario_id = ?",
    )
      .bind(conPapel.id)
      .run();
    const docs = await s.pide('&estado=por_revisar');
    expect(s.nombres(await s.pide('&estado=cuentas_nuevas'))).toEqual([]);
    expect(s.nombres(docs)).toEqual(['Con Papel']);
    expect(docs.totales).toMatchObject({ cuentas_nuevas: 0, por_revisar: 1 });
  });
});

describe('C-DOS-BANDEJAS: lo más nuevo arriba y el buscador encuentra a quien acaba de registrarse', () => {
  it('el orden de las dos bandejas es «lo más nuevo primero»; «espera» (el que más lleva) se pide aparte', async () => {
    expect(leerOrdenBandeja(undefined)).toBe('nuevo');
    expect(leerOrdenBandeja('llegada')).toBe('nuevo');
    expect(leerOrdenBandeja('espera')).toBe('espera');
    const s = await escenario();
    await persona(s.m, { nombre: 'Llegó Ayer', kyc: 'pendiente', horasKyc: 30 });
    await persona(s.m, { nombre: 'Llegó Hoy', kyc: 'pendiente', horasKyc: 1 });
    await persona(s.m, {
      nombre: 'Papel Viejo',
      kyc: 'aprobado',
      activada: true,
      inspeccionHace: 200,
    });
    await persona(s.m, {
      nombre: 'Papel Nuevo',
      kyc: 'aprobado',
      activada: true,
      inspeccionHace: 3,
    });
    expect(s.nombres(await s.pide('&estado=cuentas_nuevas'))).toEqual(['Llegó Hoy', 'Llegó Ayer']);
    expect(s.nombres(await s.pide('&estado=por_revisar'))).toEqual(['Papel Nuevo', 'Papel Viejo']);
    expect(s.nombres(await s.pide('&estado=cuentas_nuevas&orden=espera'))).toEqual([
      'Llegó Ayer',
      'Llegó Hoy',
    ]);
    expect(s.nombres(await s.pide('&estado=por_revisar&orden=espera'))).toEqual([
      'Papel Viejo',
      'Papel Nuevo',
    ]);
  });

  it('quien se acaba de registrar se encuentra por nombre, celular, correo o código, esté en la pestaña que esté', async () => {
    const s = await escenario();
    // Recién registrada: ni siquiera envió su verificación (Sin enviar).
    await persona(s.m, {
      nombre: 'Rosa Recién',
      codigo: 'VE-VAL-000321',
      telefono: '+58 424 555 0199',
      correo: 'rosa.recien@ejemplo.com',
    });
    // Y otra que ya envió (Cuentas nuevas).
    await persona(s.m, {
      nombre: 'Pedro Envió',
      kyc: 'pendiente',
      codigo: 'VE-VAL-000322',
      telefono: '+58 414 555 0188',
      correo: 'pedro.envio@ejemplo.com',
    });
    for (const [q, nombre, pestana] of [
      ['Rosa', 'Rosa Recién', 'sin_enviar'],
      ['0199', 'Rosa Recién', 'sin_enviar'],
      ['rosa.recien@', 'Rosa Recién', 'sin_enviar'],
      ['VE-VAL-000321', 'Rosa Recién', 'sin_enviar'],
      ['Pedro', 'Pedro Envió', 'cuentas_nuevas'],
      ['0188', 'Pedro Envió', 'cuentas_nuevas'],
      ['pedro.envio@', 'Pedro Envió', 'cuentas_nuevas'],
      ['VE-VAL-000322', 'Pedro Envió', 'cuentas_nuevas'],
    ] as const) {
      const r = await s.pide(`&estado=${pestana}&q=${encodeURIComponent(q)}`);
      expect(s.nombres(r), q).toEqual([nombre]);
      // El contador de esa pestaña dice que está ahí (la búsqueda cuenta también las demás).
      expect(r.totales?.[pestana], q).toBe(1);
    }
  });
});

/**
 * C-BANDEJAS-ORDEN-REGISTRO (17 dic 2026, Richard: «están todos revueltos, no sé dónde están los que se
 * registraron hoy ni los que subieron un documento; muevo el orden y no cambia»):
 *  - «Cuentas nuevas» va por el día en que SE REGISTRÓ la persona (la más reciente arriba), y cada fila trae
 *    su fecha de registro. Antes iba por la última subida: quien se registró hoy se hundía si otra persona
 *    subía una foto después.
 *  - «Documentos por revisar» se puede acotar a «subió algo en los últimos N días».
 */
describe('C-BANDEJAS-ORDEN-REGISTRO: quien se registró hoy queda arriba y se ve cuándo', () => {
  it('«Cuentas nuevas» ordena por el registro (no por la última subida) y cada fila trae su fecha de registro', async () => {
    const s = await escenario();
    // Se registró hace dos días, pero subió una foto hace 10 minutos: antes subía al primer lugar.
    await persona(s.m, {
      nombre: 'Vieja Que Subió',
      registradoHace: 48,
      kyc: 'pendiente',
      horasKyc: 0.2,
    });
    // Se registró hoy hace 3 horas y su identidad llegó hace 2.
    await persona(s.m, {
      nombre: 'Registrada Hoy',
      registradoHace: 3,
      kyc: 'pendiente',
      horasKyc: 2,
    });
    // Se registró ayer.
    await persona(s.m, {
      nombre: 'Registrada Ayer',
      registradoHace: 20,
      kyc: 'pendiente',
      horasKyc: 6,
    });
    const r = await s.pide('&estado=cuentas_nuevas');
    expect(s.nombres(r)).toEqual(['Registrada Hoy', 'Registrada Ayer', 'Vieja Que Subió']);
    for (const f of r.solicitudes) expect(f.registrado, f.nombre).toBeTruthy();
    // «Más tiempo esperando» sigue por lo último que subió.
    expect(s.nombres(await s.pide('&estado=cuentas_nuevas&orden=espera'))).toEqual([
      'Registrada Ayer',
      'Registrada Hoy',
      'Vieja Que Subió',
    ]);
  });

  it('el cursor de la página siguiente usa lo MISMO que ordena: el registro en «Cuentas nuevas», la última subida en «Documentos»', () => {
    const filtros = { zona: '', cuentas: 'reales', q: '', alcance: { sql: '', valores: [] } };
    const fila = {
      registrado: '2026-12-17 14:00:00',
      subida: '2026-12-17 16:00:00|licencia',
    } as never;
    expect(consultaPagina({ ...filtros, estado: 'cuentas_nuevas' }, '').fecha(fila)).toBe(
      '2026-12-17 14:00:00',
    );
    expect(consultaPagina({ ...filtros, estado: 'por_revisar' }, '').fecha(fila)).toBe(
      '2026-12-17 16:00:00|licencia',
    );
    expect(
      consultaPagina({ ...filtros, estado: 'cuentas_nuevas', orden: 'espera' }, '').fecha(fila),
    ).toBe('2026-12-17 16:00:00|licencia');
  });

  it('«Documentos por revisar» se acota a quien subió algo en los últimos 1, 3, 10 o 30 días; otro plazo no filtra', async () => {
    expect(leerDiasSubio('10')).toBe(10);
    expect(leerDiasSubio(3)).toBe(3);
    expect(leerDiasSubio('7')).toBeUndefined();
    expect(leerDiasSubio(undefined)).toBeUndefined();
    expect(leerDiasSubio('10; DROP TABLE kyc')).toBeUndefined();
    const s = await escenario();
    await persona(s.m, {
      nombre: 'Papel De Hoy',
      kyc: 'aprobado',
      activada: true,
      inspeccionHace: 3,
    });
    await persona(s.m, {
      nombre: 'Hace Una Semana',
      kyc: 'aprobado',
      activada: true,
      inspeccionHace: 24 * 7,
    });
    await persona(s.m, {
      nombre: 'Hace Veinte Días',
      kyc: 'aprobado',
      activada: true,
      inspeccionHace: 24 * 20,
    });
    await persona(s.m, {
      nombre: 'Hace Dos Meses',
      kyc: 'aprobado',
      activada: true,
      inspeccionHace: 24 * 60,
    });
    expect(s.nombres(await s.pide('&estado=por_revisar'))).toHaveLength(4);
    expect(s.nombres(await s.pide('&estado=por_revisar&subioDias=1'))).toEqual(['Papel De Hoy']);
    expect(s.nombres(await s.pide('&estado=por_revisar&subioDias=10'))).toEqual([
      'Papel De Hoy',
      'Hace Una Semana',
    ]);
    expect(s.nombres(await s.pide('&estado=por_revisar&subioDias=30'))).toEqual([
      'Papel De Hoy',
      'Hace Una Semana',
      'Hace Veinte Días',
    ]);
    // Un plazo que no está en la lista no esconde a nadie.
    expect(s.nombres(await s.pide('&estado=por_revisar&subioDias=7'))).toHaveLength(4);
    // El contador de la pestaña sigue siendo el de toda la cola (el filtro no lo cambia).
    expect((await s.pide('&estado=por_revisar&subioDias=1')).totales).toMatchObject({
      por_revisar: 4,
    });
  });
});
