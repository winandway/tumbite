import { afterEach, describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { olvidarSegundoFactor } from './segundoFactor';
import { olvidarAnotadosRecientes } from './accesoInterno';
import { leerEstadoBandeja, leerOrdenBandeja } from './rutas/kycBandeja';

/**
 * C-DOS-BANDEJAS (17 dic 2026, Richard, víspera de la prueba piloto de Valencia) — todos los países.
 *
 * Al juntar todo en «Documentos por revisar», las cuentas recién creadas quedaron mezcladas con los
 * documentos sueltos de gente vieja, y las nuevas al final de la cola: cuando alguien llamaba diciendo
 * «verifica a la persona que se acaba de registrar», no la encontraba. Ahora son dos bandejas, cada una
 * con su contador exacto, y una persona NUNCA sale en las dos:
 *   1. «Cuentas nuevas» (primera pestaña, por defecto): se registró, envió su verificación y su identidad
 *      todavía no está decidida. Lo más nuevo arriba.
 *   2. «Documentos por revisar»: la identidad ya decidida (aprobada o rechazada) o nunca enviada, y subió
 *      un documento suelto después (inspección, seguro, foto de la moto). Lo más nuevo arriba, con su fecha.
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
};

async function persona(m: Mundo, p: Persona) {
  const c = await m.cuenta('repartidor', p.nombre);
  const ops = [
    m.DB.prepare(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
       VALUES (?, 'Valencia', 'VE', 'USD', 'America/Caracas', 10.2, -68, 20, 1)`,
    ).bind(ZONA),
    m.DB.prepare('UPDATE usuarios SET zona_id = ?, telefono = ?, es_prueba = 0 WHERE id = ?').bind(
      ZONA,
      p.telefono ?? null,
      c.id,
    ),
    m.DB.prepare(
      `INSERT INTO repartidores (usuario_id, zona_id, ubicacion_en, codigo) VALUES (?, ?, datetime('now'), ?)
       ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id, codigo = excluded.codigo`,
    ).bind(c.id, ZONA, p.codigo ?? null),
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
      solicitudes: { id: string; nombre: string; subido?: { en?: string; que: string } | null }[];
      totales: Record<string, number> | null;
    };
  };
  const nombres = (d: { solicitudes: { nombre: string }[] }) => d.solicitudes.map((s) => s.nombre);
  return { m, admin, pide, nombres };
}

describe('C-DOS-BANDEJAS: cada persona en UNA sola bandeja', () => {
  it('«Cuentas nuevas» trae a quien envió su identidad y espera; «Documentos por revisar», a quien ya estaba decidido o nunca la envió y subió algo suelto', async () => {
    const s = await escenario();
    // Dos nuevas (la segunda llegó después) y una de ellas con un papel del vehículo también por revisar.
    await persona(s.m, { nombre: 'Nueva Uno', kyc: 'pendiente', horasKyc: 5 });
    await persona(s.m, { nombre: 'Nueva Dos', kyc: 'pendiente', horasKyc: 1, inspeccionHace: 1 });
    // Tres con algo suelto: identidad aprobada, rechazada y nunca enviada.
    await persona(s.m, { nombre: 'Vieja Aprobada', kyc: 'aprobado', inspeccionHace: 72 });
    await persona(s.m, { nombre: 'Vieja Rechazada', kyc: 'rechazado', inspeccionHace: 48 });
    await persona(s.m, { nombre: 'Sin Identidad', inspeccionHace: 30 });
    // Una decidida y sin nada pendiente: no sale en ninguna.
    await persona(s.m, { nombre: 'Todo Listo', kyc: 'aprobado' });

    const nuevas = await s.pide('&estado=cuentas_nuevas');
    expect(s.nombres(nuevas)).toEqual(['Nueva Dos', 'Nueva Uno']);
    const docs = await s.pide('&estado=por_revisar');
    // Lo más nuevo arriba: Sin Identidad (30 h) antes que Vieja Rechazada (48 h) y Vieja Aprobada (72 h).
    expect(s.nombres(docs)).toEqual(['Sin Identidad', 'Vieja Rechazada', 'Vieja Aprobada']);
    // Cada fila de documentos trae la fecha de lo que subió.
    for (const f of docs.solicitudes) expect(f.subido?.en, f.nombre).toBeTruthy();

    // Nunca en las dos a la vez.
    const enNuevas = new Set(s.nombres(nuevas));
    expect(s.nombres(docs).filter((n) => enNuevas.has(n))).toEqual([]);
    // Los dos contadores son exactos y se ven desde cualquiera de las dos pestañas.
    for (const t of [nuevas.totales, docs.totales])
      expect(t).toMatchObject({ cuentas_nuevas: 2, por_revisar: 3 });
  });

  it('abrir sin pestaña es «Cuentas nuevas»; un enlace viejo «pendiente» cae ahí y «le_falta_algo» en los documentos', async () => {
    expect(leerEstadoBandeja(undefined)).toBe('cuentas_nuevas');
    expect(leerEstadoBandeja('')).toBe('cuentas_nuevas');
    expect(leerEstadoBandeja('pendiente')).toBe('cuentas_nuevas');
    expect(leerEstadoBandeja('le_falta_algo')).toBe('por_revisar');
    const s = await escenario();
    await persona(s.m, { nombre: 'Nueva Uno', kyc: 'pendiente' });
    await persona(s.m, { nombre: 'Vieja Aprobada', kyc: 'aprobado', inspeccionHace: 72 });
    expect(s.nombres(await s.pide(''))).toEqual(['Nueva Uno']);
  });

  it('al decidir su identidad, la cuenta nueva pasa a «Documentos» solo si le queda algo, y sale de la cola si no', async () => {
    const s = await escenario();
    const conPapel = await persona(s.m, {
      nombre: 'Con Papel',
      kyc: 'pendiente',
      inspeccionHace: 2,
    });
    const sinPapel = await persona(s.m, { nombre: 'Sin Papel', kyc: 'pendiente' });
    expect(s.nombres(await s.pide('&estado=cuentas_nuevas'))).toEqual(['Con Papel', 'Sin Papel']);
    for (const id of [conPapel.id, sinPapel.id])
      await s.m.DB.prepare(
        "UPDATE kyc SET estado = 'aprobado', revisado_en = datetime('now') WHERE usuario_id = ?",
      )
        .bind(id)
        .run();
    const nuevas = await s.pide('&estado=cuentas_nuevas');
    expect(s.nombres(nuevas)).toEqual([]);
    const docs = await s.pide('&estado=por_revisar');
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
    await persona(s.m, { nombre: 'Papel Viejo', kyc: 'aprobado', inspeccionHace: 200 });
    await persona(s.m, { nombre: 'Papel Nuevo', kyc: 'aprobado', inspeccionHace: 3 });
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
