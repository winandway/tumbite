import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas, subirA } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';
import { VERSION_AVISO_IA } from './avisoIaVersion';
import type { Env } from './env';
import { type DocAuto, type EntradaAuto, fechaReal, planAuto } from './kycAutoRegla';
import { leerPapelesPendientes, papelesPorLeer } from './lecturaPapeles';
import {
  CONFIG_ROBOT_DEFECTO,
  ROBOT_ID,
  correrRobotIdentidad,
  encendidoPara,
  normalizarCedula,
  normalizarConfigRobot,
  planDeConductor,
} from './robotIdentidad';

/**
 * C-KYC-AUTO (11 dic 2026, orden de Richard por Gerencia): la verificación automática de conductores
 * aprueba SOLO lo claro, pide sola la foto mala (una vez), tiene interruptor por país y por zona con
 * tope diario, y nunca aprueba sin lectura de la IA.
 */
const HOY = '2026-12-11';
const foto = (paso: string, x: Partial<DocAuto['fotos'][number]> = {}) => ({
  paso,
  color: 'verde',
  confianza: 95,
  legible: true,
  otraClase: false,
  opcional: false,
  // C-SEGURO-NO-CERTIFICADO: una lectura de hoy ya trae la marca del certificado médico (no lo es).
  conMarcaCertificado: true,
  ...x,
});
const doc = (clave: string, x: Partial<DocAuto> = {}): DocAuto => ({
  clave,
  estado: 'revision',
  opcional: false,
  decidible: true,
  ia: { color: 'verde', clase: null, numero: null, vence: null, confianza: 95 },
  fotos: [],
  ...x,
});
const cedula = (x: Partial<DocAuto> = {}) =>
  doc('cedula', {
    ia: {
      color: 'verde',
      clase: 'identidad_frente',
      numero: 'V-12.345.678',
      vence: null,
      confianza: 95,
    },
    fotos: [foto('doc_frente')],
    ...x,
  });
const cara = (x: Partial<DocAuto> = {}) =>
  doc('cara', {
    ia: { color: 'verde', clase: 'misma', numero: null, vence: null, confianza: 96 },
    fotos: [foto('cara')],
    ...x,
  });
const papel = (clave: 'licencia' | 'seguro', vence: string | null, x: Partial<DocAuto> = {}) =>
  doc(clave, {
    ia: { color: 'verde', clase: null, numero: null, vence, confianza: 93 },
    fotos: [foto(clave === 'licencia' ? 'licencia_frente' : 'seguro')],
    ...x,
  });
const entrada = (documentos: DocAuto[], x: Partial<EntradaAuto> = {}): EntradaAuto => ({
  hoy: HOY,
  documentos,
  cedulaRepetida: false,
  caraParecida: false,
  cruces: 0,
  yaPedidos: [],
  conVehiculo: true,
  ...x,
});
const claves = (p: { clave: string }[]) => p.map((x) => x.clave).sort();

describe('C-KYC-AUTO: la regla (solo lo claro)', () => {
  it('todo claro: aprueba la cédula, la cara, la licencia y el seguro, con su vencimiento leído', () => {
    const p = planAuto(
      entrada([cedula(), cara(), papel('licencia', '2029-04-08'), papel('seguro', '2027-01-15')]),
    );
    expect(claves(p.aprobar)).toEqual(['cara', 'cedula', 'licencia', 'seguro']);
    expect(p.aprobar.find((a) => a.clave === 'licencia')?.venceEn).toBe('2029-04-08');
    expect(p.pedir).toEqual([]);
    expect(p.motivos).toEqual([]);
  });

  it('sin lectura de la IA nunca aprueba', () => {
    const p = planAuto(
      entrada([
        cedula({
          ia: null,
          fotos: [foto('doc_frente', { color: 'sin_ia', confianza: null, legible: null })],
        }),
        cara({
          ia: { color: 'sin_ia', clase: 'sin_ia', numero: null, vence: null, confianza: null },
        }),
      ]),
    );
    expect(p.aprobar).toEqual([]);
    expect(p.motivos.map((m) => m.motivo)).toEqual(['sin_lectura', 'sin_lectura']);
  });

  it.each([
    [
      'la cédula en amarillo',
      [cedula({ fotos: [foto('doc_frente', { color: 'amarillo' })] }), cara()],
      'no_verde',
    ],
    [
      'la cédula con confianza baja',
      [cedula({ fotos: [foto('doc_frente', { confianza: 70 })] }), cara()],
      'no_verde',
    ],
    [
      'la cédula sin su número leído',
      [
        cedula({ ia: { color: 'verde', clase: null, numero: '', vence: null, confianza: 95 } }),
        cara(),
      ],
      'sin_numero',
    ],
    [
      'la cara dudosa',
      [
        cedula(),
        cara({
          ia: { color: 'amarillo', clase: 'dudoso', numero: null, vence: null, confianza: 60 },
        }),
      ],
      'cara_no_coincide',
    ],
    [
      'la cara distinta',
      [
        cedula(),
        cara({
          ia: { color: 'rojo', clase: 'distinta', numero: null, vence: null, confianza: 95 },
        }),
      ],
      'cara_no_coincide',
    ],
    [
      'la licencia sin fecha de vencimiento',
      [cedula(), cara(), papel('licencia', '')],
      'sin_fecha',
    ],
    ['la licencia vencida', [cedula(), cara(), papel('licencia', '2026-12-01')], 'vencido'],
    ['el seguro que vence hoy', [cedula(), cara(), papel('seguro', HOY)], 'vencido'],
    [
      'el seguro con una fecha imposible',
      [cedula(), cara(), papel('seguro', '2029-02-31')],
      'sin_fecha',
    ],
  ] as const)('%s: no aprueba NADA de esa persona y dice por qué', (_n, docs, motivo) => {
    const p = planAuto(entrada([...docs]));
    expect(p.aprobar).toEqual([]);
    expect(p.motivos.map((m) => m.motivo)).toContain(motivo);
  });

  it('otra cuenta con la misma cédula o una cara parecida: a revisión', () => {
    expect(planAuto(entrada([cedula(), cara()], { cedulaRepetida: true })).aprobar).toEqual([]);
    expect(planAuto(entrada([cedula(), cara()], { caraParecida: true })).aprobar).toEqual([]);
    expect(planAuto(entrada([cedula(), cara()], { cruces: 1 })).aprobar).toEqual([]);
    expect(
      planAuto(entrada([cedula(), cara()], { cedulaRepetida: true })).motivos.map((m) => m.motivo),
    ).toEqual(['cedula_repetida']);
  });

  it('la foto roja ilegible con alta confianza se pide otra vez, y lo demás claro se aprueba', () => {
    const p = planAuto(
      entrada([
        cedula(),
        cara(),
        papel('licencia', '2029-04-08', {
          fotos: [foto('licencia_frente', { color: 'rojo', legible: false })],
        }),
      ]),
    );
    expect(p.pedir).toEqual([{ clave: 'licencia', motivo: 'ilegible' }]);
    expect(claves(p.aprobar)).toEqual(['cara', 'cedula']);
  });

  it('otro documento en la casilla, con la IA segura: se pide; con la IA dudosa, lo mira una persona', () => {
    const otra = (confianza: number) =>
      planAuto(
        entrada([
          cedula({ fotos: [foto('doc_frente', { color: 'rojo', otraClase: true, confianza })] }),
          cara(),
        ]),
      );
    expect(otra(95).pedir).toEqual([{ clave: 'cedula', motivo: 'otro_documento' }]);
    expect(otra(95).aprobar).toEqual([]);
    expect(otra(65).pedir).toEqual([]);
    expect(otra(65).aprobar).toEqual([]);
  });

  it('una foto mala que ya se pidió una vez no se pide de nuevo: la mira una persona', () => {
    const p = planAuto(
      entrada(
        [cedula({ fotos: [foto('doc_frente', { color: 'rojo', legible: false })] }), cara()],
        { yaPedidos: ['cedula'] },
      ),
    );
    expect(p.pedir).toEqual([]);
    expect(p.aprobar).toEqual([]);
    expect(p.motivos).toEqual([{ clave: 'cedula', motivo: 'foto_mala_otra_vez' }]);
  });

  it('una foto «de otra foto» o vencida NO se pide sola (eso lo decide una persona)', () => {
    const p = planAuto(
      entrada([cedula({ fotos: [foto('doc_frente', { color: 'amarillo' })] }), cara()]),
    );
    expect(p.pedir).toEqual([]);
  });

  it('con la identidad ya aprobada, cada documento claro se aprueba por su cuenta', () => {
    const ok = { estado: 'aprobado' as const };
    const p = planAuto(
      entrada([
        cedula(ok),
        cara(ok),
        papel('licencia', '2029-04-08'),
        doc('foto_frente', {
          ia: { color: 'verde', clase: 'veh_moto', numero: null, vence: null, confianza: 100 },
        }),
        doc('foto_placa', { ia: null, placa: { estado: 'igual' } }),
        doc('foto_interior', { ia: null }),
      ]),
    );
    expect(claves(p.aprobar)).toEqual(['foto_frente', 'foto_placa', 'licencia']);
    expect(p.motivos).toEqual([{ clave: 'foto_interior', motivo: 'sin_lectura' }]);
  });

  it('la placa leída distinta de la escrita, o sin con qué cruzarla, va al equipo', () => {
    const ok = { estado: 'aprobado' as const };
    for (const estado of ['distinta', 'unica'] as const)
      expect(
        planAuto(
          entrada([cedula(ok), cara(ok), doc('foto_placa', { ia: null, placa: { estado } })]),
        ).aprobar,
      ).toEqual([]);
  });

  it('sin la identidad aprobada ni aprobable, no se aprueba nada suelto', () => {
    const p = planAuto(
      entrada([
        cedula({ fotos: [foto('doc_frente', { color: 'amarillo' })] }),
        cara(),
        papel('licencia', '2029-04-08'),
      ]),
    );
    expect(p.aprobar).toEqual([]);
    expect(p.motivos).toContainEqual({ clave: 'licencia', motivo: 'identidad_pendiente' });
  });

  it('con las fotos del vehículo apagadas, no las toca', () => {
    const ok = { estado: 'aprobado' as const };
    const p = planAuto(
      entrada([cedula(ok), cara(ok), doc('foto_placa', { ia: null, placa: { estado: 'igual' } })], {
        conVehiculo: false,
      }),
    );
    expect(p.aprobar).toEqual([]);
  });

  it('lo que no se le pide (la licencia del otro vehículo) lo mira una persona y no frena lo demás', () => {
    const p = planAuto(
      entrada([cedula(), cara(), papel('licencia', '', { opcional: true, ia: null, fotos: [] })]),
    );
    expect(claves(p.aprobar)).toEqual(['cara', 'cedula']);
  });

  it('las fechas: solo AAAA-MM-DD de verdad', () => {
    expect(fechaReal('2029-04-08')).toBe('2029-04-08');
    expect(fechaReal('2029-02-31')).toBeNull();
    expect(fechaReal('08/04/2029')).toBeNull();
    expect(fechaReal(null)).toBeNull();
  });
});

describe('C-KYC-AUTO: el interruptor por país y por zona', () => {
  const c = (x: Parameters<typeof normalizarConfigRobot>[0]) =>
    normalizarConfigRobot({ activo: true, ...x });

  it('nace con Venezuela encendida y los demás países apagados', () => {
    expect(CONFIG_ROBOT_DEFECTO.paises).toEqual({ VE: true });
    expect(encendidoPara(c({}), 've', 'VE-MER-ELVIGIA')).toBe(true);
    expect(encendidoPara(c({}), 'US', 'US-FL-MIAMI')).toBe(false);
    expect(encendidoPara(c({}), null, null)).toBe(false);
  });

  it('con el interruptor general apagado, nada', () => {
    expect(encendidoPara(normalizarConfigRobot({ activo: false }), 'VE', 'x')).toBe(false);
  });

  it('una zona manda sobre su país, para apagar o para encender', () => {
    const cfg = c({
      paises: { VE: true, US: false },
      zonas: { 'VE-CAR-VALENCIA': false, 'US-MI-NOVI': true },
    });
    expect(encendidoPara(cfg, 'VE', 'VE-CAR-VALENCIA')).toBe(false);
    expect(encendidoPara(cfg, 'VE', 'VE-MER-ELVIGIA')).toBe(true);
    expect(encendidoPara(cfg, 'US', 'US-MI-NOVI')).toBe(true);
    expect(encendidoPara(cfg, 'US', 'US-FL-MIAMI')).toBe(false);
  });

  it('una configuración guardada de antes (sin países) queda con Venezuela encendida y su tope diario', () => {
    const cfg = normalizarConfigRobot(JSON.parse('{"activo":true,"topeHora":10,"muestraDia":5}'));
    expect(cfg).toMatchObject({ activo: true, topeHora: 10, topeDia: 100, paises: { VE: true } });
  });

  it('la misma cédula escrita de dos formas es la misma', () => {
    expect(normalizarCedula('V-12.345.678')).toBe(normalizarCedula('v12345678'));
  });
});

// ───────────────────────── Con el servidor entero ─────────────────────────

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  expect((await abrirCaracas({ m, admin, cliente })).estado).toBe(201);
  const env = { DB: m.DB, ...m.extra } as unknown as Env;
  const equipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  let n = 0;
  const conductor = async (
    nombre: string,
    o: {
      numero?: string;
      frente?: { color: string; legible?: boolean; confianza?: number; clase?: string };
    } = {},
  ) => {
    n += 1;
    const r = await m.cuenta('repartidor', nombre);
    await m.DB.prepare(
      'INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version) VALUES (?, 1, ?)',
    )
      .bind(r.id, `${VERSION_AVISO_IA}/android/aviso`)
      .run();
    expect(
      (await m.llamar('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id }, r.token)).estado,
    ).toBe(200);
    await m.DB.prepare("UPDATE usuarios SET fecha_nacimiento = '1990-01-01' WHERE id = ?")
      .bind(r.id)
      .run();
    await m.DB.prepare(
      `INSERT INTO kyc (usuario_id, estado, doc_frente, selfie, enviado_en)
       VALUES (?, 'pendiente', ?, ?, datetime('now', '-1 hour'))
       ON CONFLICT(usuario_id) DO UPDATE SET estado = 'pendiente', doc_frente = excluded.doc_frente,
         selfie = excluded.selfie, enviado_en = excluded.enviado_en`,
    )
      .bind(r.id, `kyc/${r.id}/doc`, `kyc/${r.id}/cara`)
      .run();
    const numero = o.numero ?? `V-2${String(n).padStart(7, '0')}`;
    for (const [paso, clave] of [
      ['doc_frente', `kyc/${r.id}/doc`],
      ['cara', `kyc/${r.id}/cara`],
    ] as const) {
      const f = paso === 'doc_frente' ? o.frente : undefined;
      const clase = f?.clase ?? (paso === 'cara' ? 'cara' : 'identidad_frente');
      await m.DB.prepare(
        `INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, ia_color, ia_clase, ia_confianza, ia_json)
         VALUES (?, ?, ?, ?, 'VE', ?, ?, ?, ?)`,
      )
        .bind(
          crypto.randomUUID(),
          r.id,
          paso,
          clave,
          f?.color ?? 'verde',
          clase,
          f?.confianza ?? 95,
          JSON.stringify({
            clase,
            legible: f?.legible ?? true,
            vencido: 'no',
            numero: paso === 'cara' ? '' : numero,
            confianza: f?.confianza ?? 95,
          }),
        )
        .run();
    }
    await m.DB.prepare(
      "INSERT INTO verificacion_caras (conductor_id, resultado, confianza, color) VALUES (?, 'misma', 95, 'verde')",
    )
      .bind(r.id)
      .run();
    return r;
  };
  const kyc = (id: string) =>
    m.DB.prepare('SELECT estado, revisado_por, motivo FROM kyc WHERE usuario_id = ?')
      .bind(id)
      .first<{ estado: string; revisado_por: string | null; motivo: string }>();
  const config = (x: Record<string, unknown> = {}) =>
    equipo('PUT', '/datos/admin/robot-identidad', {
      activo: true,
      topeHora: 20,
      muestraDia: 5,
      ...x,
    });
  return { m, env, admin, cliente, equipo, conductor, kyc, config };
}

describe('C-KYC-AUTO: con el servidor entero', () => {
  it('aprueba lo claro y deja la marca del sistema en la identidad, en cada foto y en la auditoría', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Claro');
    const r = await e.config();
    expect(r.datos.aprobadas).toBe(1);
    expect(await e.kyc(a.id)).toMatchObject({ estado: 'aprobado', revisado_por: ROBOT_ID });
    const { results: fotos } = await e.m.DB.prepare(
      'SELECT decision, decidido_por FROM verificacion_fotos WHERE conductor_id = ?',
    )
      .bind(a.id)
      .all<{ decision: string; decidido_por: string }>();
    expect(fotos).toHaveLength(2);
    for (const f of fotos) expect(f).toEqual({ decision: 'aprobado', decidido_por: ROBOT_ID });
    const auditoria = await e.m.DB.prepare(
      "SELECT actor_id FROM auditoria_admin WHERE accion = 'kyc.decision' AND objeto = ?",
    )
      .bind(`usuario:${a.id}`)
      .first<{ actor_id: string }>();
    expect(auditoria?.actor_id).toBe(ROBOT_ID);
    const propia = await e.m.DB.prepare(
      "SELECT detalle FROM kyc_auto_decisiones WHERE conductor_id = ? AND que = 'aprobo'",
    )
      .bind(a.id)
      .first<{ detalle: string }>();
    expect(propia?.detalle.split(',').sort()).toEqual(['cara', 'cedula']);
  });

  it('con el país apagado no aprueba; con su zona encendida, sí', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Claro');
    expect((await e.config({ paises: { VE: false } })).datos.aprobadas).toBe(0);
    expect((await e.kyc(a.id))?.estado).toBe('pendiente');
    expect(
      (await e.config({ paises: { VE: false }, zonas: { [CCS.id]: true } })).datos.aprobadas,
    ).toBe(1);
    expect((await e.kyc(a.id))?.estado).toBe('aprobado');
  });

  it('con el país encendido y su zona apagada no aprueba', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Claro');
    expect((await e.config({ zonas: { [CCS.id]: false } })).datos.aprobadas).toBe(0);
    expect((await e.kyc(a.id))?.estado).toBe('pendiente');
  });

  it('el tope diario frena: lo que no cupo espera al equipo o al día siguiente', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Uno');
    const b = await e.conductor('Conductor Dos');
    expect((await e.config({ topeDia: 1 })).datos.aprobadas).toBe(1);
    const estados = [(await e.kyc(a.id))?.estado, (await e.kyc(b.id))?.estado].sort();
    expect(estados).toEqual(['aprobado', 'pendiente']);
    const otra = await correrRobotIdentidad(e.env, e.m.DB);
    expect(otra).toMatchObject({ aprobadas: [], tope: true });
  });

  it('otra cuenta con la misma cédula: no la aprueba sola', async () => {
    const e = await escenario();
    const otro = await e.m.cuenta('repartidor', 'Cuenta Anterior');
    await e.m.DB.prepare(
      "INSERT INTO datos_documento (usuario_id, numero) VALUES (?, 'v 12.345.678')",
    )
      .bind(otro.id)
      .run();
    const a = await e.conductor('Conductor Repetido', { numero: 'V-12345678' });
    expect((await e.config()).datos.aprobadas).toBe(0);
    expect((await e.kyc(a.id))?.estado).toBe('pendiente');
  });

  it('la cédula que no se lee se le pide otra vez, sola, con el motivo en su idioma, y una sola vez', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Borroso', {
      frente: { color: 'rojo', legible: false },
    });
    const r = await e.config();
    expect(r.datos).toMatchObject({ aprobadas: 0, pedidas: 1 });
    const k = await e.kyc(a.id);
    // Pedir la foto NO es rechazar: una máquina nunca rechaza (C-AVISO-IA). La verificación sigue
    // como estaba y nadie del sistema figura decidiendo nada.
    expect(k).toMatchObject({ estado: 'pendiente', revisado_por: null });
    const rechazos = await e.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM verificacion_fotos WHERE conductor_id = ? AND decision = 'rechazado'",
    )
      .bind(a.id)
      .first<{ n: number }>();
    expect(rechazos?.n).toBe(0);
    const f = await e.m.DB.prepare(
      "SELECT estado, motivo FROM verificacion_fotos WHERE conductor_id = ? AND paso = 'doc_frente'",
    )
      .bind(a.id)
      .first<{ estado: string; motivo: string }>();
    expect(f?.estado).toBe('repetir');
    // El motivo guardado va en el idioma de su cuenta; el aviso, en el de cada aparato.
    expect(f?.motivo).toMatch(/no se lee bien|hard to read/);
    const aviso = await e.m.DB.prepare(
      "SELECT cuerpo_es, cuerpo_en FROM avisos_enviados WHERE usuario_id = ? AND titulo_es = 'Necesitamos algo otra vez'",
    )
      .bind(a.id)
      .first<{ cuerpo_es: string; cuerpo_en: string }>();
    expect(aviso?.cuerpo_es).toContain('la foto no se lee bien');
    expect(aviso?.cuerpo_en).toContain('the photo is hard to read');
    // Vuelve a mandarla igual de mala: ya no se le pide sola, la mira una persona.
    await e.m.DB.prepare(
      "UPDATE verificacion_fotos SET estado = 'vigente' WHERE conductor_id = ? AND paso = 'doc_frente'",
    )
      .bind(a.id)
      .run();
    await e.m.DB.prepare("UPDATE kyc SET estado = 'pendiente' WHERE usuario_id = ?")
      .bind(a.id)
      .run();
    const otra = await correrRobotIdentidad(e.env, e.m.DB);
    expect(otra).toMatchObject({ aprobadas: [], pedidas: [] });
    expect((await e.kyc(a.id))?.estado).toBe('pendiente');
  });

  it('C-PEDIDO-SE-SUBE: lo que mandó porque se lo pidió el equipo no se lo vuelve a pedir el robot', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Que Contestó', {
      frente: { color: 'rojo', legible: false },
    });
    await e.m.DB.prepare(
      "INSERT INTO pedidos_reemplazo (id, conductor_id, clave, motivo, vence_en, resuelto_en) VALUES ('p-1', ?, 'cedula', 'Borrosa', datetime('now', '+5 days'), datetime('now'))",
    )
      .bind(a.id)
      .run();
    expect((await e.config()).datos).toMatchObject({ aprobadas: 0, pedidas: 0 });
  });

  it('con «pedir fotos» apagado no le pide nada y lo deja al equipo', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Borroso', {
      frente: { color: 'rojo', legible: false },
    });
    expect((await e.config({ pedirFotos: false })).datos).toMatchObject({
      aprobadas: 0,
      pedidas: 0,
    });
    expect((await e.kyc(a.id))?.estado).toBe('pendiente');
  });

  it('el panel recibe las zonas, el estado de la IA y la configuración completa', async () => {
    const e = await escenario();
    await e.config({ topeDia: 7, zonas: { [CCS.id]: false } });
    const r = await e.equipo('GET', '/datos/admin/robot-identidad');
    expect(r.datos.config).toMatchObject({
      activo: true,
      topeDia: 7,
      paises: { VE: true },
      zonas: { [CCS.id]: false },
    });
    expect(r.datos.zonas.some((z: { id: string }) => z.id === CCS.id)).toBe(true);
    expect(['ok', 'tope', 'atrasado', 'error']).toContain(r.datos.ia);
  });
});

// ───────────── C-LECTURA-PAPELES: el título del vehículo y lo de «Tus papeles» ─────────────

/**
 * C-LECTURA-PAPELES (16 dic 2026, decisión de Gerencia dentro de la orden de Richard): el robot decide
 * el título del vehículo (placa igual a la escrita y a la de la foto, dueño = conductor) y la licencia
 * subida por «Tus papeles» con la misma regla de la licencia del asistente.
 */
const titulo = (x: Partial<DocAuto> = {}) =>
  doc('registro', {
    ia: { color: 'verde', clase: 'registro', numero: null, vence: null, confianza: 92 },
    fotos: [foto('registro')],
    titular: 'si',
    placaTitulo: { escrita: true, foto: true },
    ...x,
  });

describe('C-LECTURA-PAPELES: la regla del título y de la otra licencia', () => {
  const conIdentidad = (d: DocAuto[]) =>
    planAuto(entrada([cedula({ estado: 'aprobado' }), cara({ estado: 'aprobado' }), ...d]));

  it('el título claro, con la placa igual a la escrita y a la de la foto y el dueño = conductor, se aprueba solo', () => {
    const p = conIdentidad([titulo()]);
    expect(claves(p.aprobar)).toEqual(['registro']);
    expect(p.motivos).toEqual([]);
  });

  it('dueño distinto: NO se aprueba solo, va a una persona con la marca «dueno_distinto»', () => {
    const p = conIdentidad([titulo({ titular: 'no' })]);
    expect(p.aprobar).toEqual([]);
    expect(p.motivos).toEqual([{ clave: 'registro', motivo: 'dueno_distinto' }]);
  });

  it('sin dueño leído, o la placa distinta de la escrita o de la foto: a una persona', () => {
    expect(conIdentidad([titulo({ titular: 'sin_titular' })]).motivos).toEqual([
      { clave: 'registro', motivo: 'sin_titular' },
    ]);
    for (const placaTitulo of [
      { escrita: false, foto: true },
      { escrita: true, foto: false },
      null,
    ]) {
      const p = conIdentidad([titulo({ placaTitulo })]);
      expect(p.aprobar).toEqual([]);
      expect(p.motivos).toEqual([{ clave: 'registro', motivo: 'placa' }]);
    }
  });

  it('el título que no se lee se pide otra vez; con confianza baja lo mira una persona', () => {
    const p = conIdentidad([
      titulo({ fotos: [foto('registro', { color: 'rojo', legible: false })] }),
    ]);
    expect(p.pedir).toEqual([{ clave: 'registro', motivo: 'ilegible' }]);
    const baja = conIdentidad([titulo({ fotos: [foto('registro', { confianza: 60 })] })]);
    expect(baja.aprobar).toEqual([]);
    expect(baja.motivos).toEqual([{ clave: 'registro', motivo: 'no_verde' }]);
  });

  it('sin lectura del título nunca lo aprueba', () => {
    const p = conIdentidad([titulo({ ia: null, fotos: [] })]);
    expect(p.aprobar).toEqual([]);
    expect(p.motivos).toEqual([{ clave: 'registro', motivo: 'sin_lectura' }]);
  });

  it('con las fotos del vehículo apagadas, el título tampoco se toca', () => {
    const p = planAuto(
      entrada([cedula({ estado: 'aprobado' }), cara({ estado: 'aprobado' }), titulo()], {
        conVehiculo: false,
      }),
    );
    expect(p.aprobar).toEqual([]);
  });

  it('la otra licencia (subida por «Tus papeles») vigente y en verde se aprueba con su fecha; vencida, a una persona; nunca se pide sola', () => {
    const otra = (vence: string, x: Partial<DocAuto> = {}) =>
      doc('licencia_otra', {
        ia: { color: 'verde', clase: null, numero: null, vence, confianza: 93 },
        fotos: [foto('licencia_frente')],
        ...x,
      });
    const p = conIdentidad([otra('2029-04-08')]);
    expect(p.aprobar).toEqual([{ clave: 'licencia_otra', venceEn: '2029-04-08' }]);
    expect(conIdentidad([otra('2026-01-01')]).motivos).toEqual([
      { clave: 'licencia_otra', motivo: 'vencido' },
    ]);
    const borrosa = conIdentidad([
      otra('2029-04-08', { fotos: [foto('licencia_frente', { color: 'rojo', legible: false })] }),
    ]);
    expect(borrosa.pedir).toEqual([]);
    expect(borrosa.aprobar).toEqual([]);
  });
});

describe('C-LECTURA-PAPELES: con el servidor entero (el caso de Gustavo Torres)', () => {
  const licenciaPorPapeles = async (m: Awaited<ReturnType<typeof escenario>>['m'], id: string) => {
    await m.DB.prepare(
      `INSERT INTO conductor_documentos (id, conductor_id, tipo, clave, estado)
       VALUES (?, ?, 'licencia_moto', ?, 'pendiente')`,
    )
      .bind(`lic-${id}`, id, `conductores/${id}/lic.jpg`)
      .run();
    return `lic-${id}`;
  };

  it('la licencia subida por «Tus papeles» queda por leer y, leída clara y vigente, el robot la aprueba', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Papeles');
    expect((await e.config()).datos.aprobadas).toBe(1);
    const lic = await licenciaPorPapeles(e.m, a.id);
    expect((await papelesPorLeer(e.m.DB, [a.id])).map((p) => p.id)).toEqual([lic]);
    await e.m.DB.prepare(
      `INSERT INTO lecturas_papeles (doc_id, conductor_id, tipo, color, clase, confianza, legible, json)
       VALUES (?, ?, 'licencia', 'verde', 'licencia', 94, 1, ?)`,
    )
      .bind(lic, a.id, JSON.stringify({ vence: '2029-04-08', legible: true }))
      .run();
    expect(await papelesPorLeer(e.m.DB, [a.id])).toEqual([]);
    // Sin moto ni carro, la licencia de su tipo tiene su tarjeta en la ficha (antes no aparecía).
    const { ficha } = await planDeConductor(e.env, e.m.DB, a.id, { cruces: 0, conVehiculo: true });
    expect(ficha.documentos.find((d) => d.clave === 'licencia')).toMatchObject({
      tipoLicencia: 'licencia_moto',
      estado: 'revision',
      accion: { tipo: 'papel', id: lic },
    });
    await e.config();
    const f = await e.m.DB.prepare(
      'SELECT estado, revisado_por, vence_en FROM conductor_documentos WHERE id = ?',
    )
      .bind(lic)
      .first<{ estado: string; revisado_por: string; vence_en: string }>();
    expect(f).toEqual({ estado: 'aprobado', revisado_por: ROBOT_ID, vence_en: '2029-04-08' });
  });

  it('sin lectura, o con la lectura en amarillo, la licencia se queda para una persona', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Papeles Duda');
    await e.config();
    const lic = await licenciaPorPapeles(e.m, a.id);
    await e.config();
    const estado = async () =>
      (
        await e.m.DB.prepare('SELECT estado FROM conductor_documentos WHERE id = ?')
          .bind(lic)
          .first<{ estado: string }>()
      )?.estado;
    expect(await estado()).toBe('pendiente');
    // La vuelta del robot ya la miró (aquí sin archivo de verdad): queda anotada y no se repite.
    expect(await papelesPorLeer(e.m.DB, [a.id])).toEqual([]);
    await e.m.DB.prepare(
      `INSERT OR REPLACE INTO lecturas_papeles (doc_id, conductor_id, tipo, color, clase, confianza, legible, json)
       VALUES (?, ?, 'licencia', 'amarillo', 'licencia', 70, 1, ?)`,
    )
      .bind(lic, a.id, JSON.stringify({ vence: '2029-04-08' }))
      .run();
    await e.config();
    expect(await estado()).toBe('pendiente');
    await e.m.DB.prepare(
      "UPDATE repartidores SET activacion_avisada_en=datetime('now') WHERE usuario_id=?",
    )
      .bind(a.id)
      .run();
    const cola = await e.equipo(
      'GET',
      '/datos/admin/kyc?cuentas=todas&estado=por_revisar&revision=dudas',
    );
    expect(cola.datos.solicitudes).toContainEqual(expect.objectContaining({ id: a.id }));
  });

  it('un PDF no pasa por la IA: queda anotado para una persona y no se vuelve a intentar', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor PDF');
    const lic = await licenciaPorPapeles(e.m, a.id);
    let llamadas = 0;
    const env = {
      ...e.env,
      BUCKET: {
        get: () => {
          llamadas += 1;
          return Promise.resolve({
            httpMetadata: { contentType: 'application/pdf' },
            arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)),
          });
        },
      },
    } as unknown as Env;
    expect(await leerPapelesPendientes(env, e.m.DB, [a.id])).toEqual({ leidos: 0, tope: false });
    const fila = await e.m.DB.prepare('SELECT color, motivo FROM lecturas_papeles WHERE doc_id = ?')
      .bind(lic)
      .first<{ color: string; motivo: string }>();
    expect(fila).toEqual({ color: 'sin_ia', motivo: 'pdf' });
    await leerPapelesPendientes(env, e.m.DB, [a.id]);
    expect(llamadas).toBe(1);
  });
});

describe('C-KYC-PLAZO: una fecha sin leer no es una identidad dudosa', () => {
  const claros = [cedula(), cara()];
  const licencia = papel('licencia', null);
  const comparar = (docs: DocAuto[], extra: Partial<EntradaAuto> = {}) =>
    planAuto(entrada(docs, { aplazables: ['licencia', 'seguro'], ...extra }));
  it('resuelve la identidad clara y deja el papel sin fecha a una persona', () => {
    const p = comparar([...claros, licencia]);
    expect(claves(p.aprobar)).toEqual(['cara', 'cedula']);
    expect(p.motivos).toContainEqual({ clave: 'licencia', motivo: 'sin_fecha' });
    expect(comparar([...claros, licencia], { aplazables: ['seguro'] }).aprobar).toEqual([]);
  });
  it('conserva el control de vencimiento, calidad, duplicados e identidad', () => {
    for (const docs of [
      [...claros, papel('licencia', '2020-01-01')],
      [...claros, papel('licencia', '2029-02-31')],
      [cedula(), cara({ ia: null }), licencia],
      [...claros, papel('seguro', null, { fotos: [foto('seguro', { color: 'amarillo' })] })],
    ]) {
      expect(comparar(docs).aprobar).toEqual([]);
    }
    expect(comparar([...claros, licencia], { cruces: 1 }).aprobar).toEqual([]);
    expect(comparar([...claros, licencia], { caraParecida: true }).aprobar).toEqual([]);
  });
});

it('C-KYC-PLAZO compara decisiones del país, excluye al robot y deja la licencia pendiente', async () => {
  const e = await escenario();
  const a = await e.conductor('Cuenta en revisión');
  await e.m.DB.prepare("INSERT INTO vehiculos(id,conductor_id,tipo) VALUES('v',?,'moto')")
    .bind(a.id)
    .run();
  const db = e.m.DB;
  await db
    .prepare(
      "INSERT OR REPLACE INTO plazo_papeles(conductor_id,pais,vence_en) VALUES(?,'VE',datetime('now','+30 days'))",
    )
    .bind(a.id)
    .run();
  await db
    .prepare(
      "INSERT INTO conductor_documentos(id,conductor_id,tipo,clave) VALUES('papel',?,'licencia_moto','doc.jpg')",
    )
    .bind(a.id)
    .run();
  await db
    .prepare(
      "INSERT INTO lecturas_papeles(doc_id,conductor_id,tipo,color,clase,confianza,legible,json) VALUES('papel',?,'licencia','verde','licencia_frente',94,1,?)",
    )
    .bind(a.id, JSON.stringify({ legible: true }))
    .run();
  const revisar = async () =>
    (await planDeConductor(e.env, db, a.id, { cruces: 0, conVehiculo: true })).plan;
  expect((await revisar()).aprobar).toEqual([]);
  await db.batch([
    db.prepare(
      "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<30) INSERT INTO usuarios(id,nombre,rol,correo,clave_hash) SELECT 'h-'||i,'Local','repartidor',i||'@example.invalid','-' FROM n",
    ),
    db.prepare(
      "INSERT INTO verificacion_permiso_ia(conductor_id,acepto,texto_version) SELECT id,1,'prueba' FROM usuarios WHERE id LIKE 'h-%'",
    ),
    db.prepare(
      "INSERT INTO verificacion_caras(conductor_id,resultado,confianza,color) SELECT id,'misma',94,'verde' FROM usuarios WHERE id LIKE 'h-%'",
    ),
    ...['doc_frente', 'cara'].map((p) =>
      db
        .prepare(
          "INSERT INTO verificacion_fotos(id,conductor_id,paso,clave,pais,ia_color,ia_confianza) SELECT id||?,id,?,id||?,'VE','verde',94 FROM usuarios WHERE id LIKE 'h-%'",
        )
        .bind(p, p, p),
    ),
    db
      .prepare(
        "INSERT INTO kyc(usuario_id,estado,doc_frente,selfie,revisado_por,revisado_en) SELECT id,'aprobado',id||'doc_frente',id||'cara',?,datetime('now','+1 second') FROM usuarios WHERE id LIKE 'h-%'",
      )
      .bind(e.admin.id),
  ]);
  const plan = await revisar();
  expect(claves(plan.aprobar), JSON.stringify(plan)).toEqual(['cara', 'cedula']);
  await db
    .prepare(
      "UPDATE verificacion_caras SET comparado_en=datetime('now','-1 day') WHERE conductor_id=?",
    )
    .bind(a.id)
    .run();
  expect((await revisar()).aprobar).toEqual([]);
  await db
    .prepare("UPDATE verificacion_caras SET comparado_en=datetime('now') WHERE conductor_id=?")
    .bind(a.id)
    .run();
  await db.prepare("UPDATE kyc SET estado='rechazado' WHERE usuario_id='h-1'").run();
  expect((await revisar()).aprobar).toEqual([]);
  await db
    .prepare("UPDATE kyc SET estado='aprobado', revisado_por=? WHERE usuario_id='h-1'")
    .bind(ROBOT_ID)
    .run();
  expect((await revisar()).aprobar).toEqual([]);
  await db.prepare("UPDATE kyc SET revisado_por=? WHERE usuario_id='h-1'").bind(e.admin.id).run();
  await db
    .prepare("UPDATE plazo_papeles SET vence_en=datetime('now','-1 day') WHERE conductor_id=?")
    .bind(a.id)
    .run();
  expect((await revisar()).aprobar).toEqual([]);
});
it('C-KYC-PLAZO mira al subir por Tus papeles, sin esperar la hora ni heredar lecturas', async () => {
  const e = await escenario();
  await e.config();
  const a = await e.conductor('Carga directa');
  const db = e.m.DB;
  await db
    .prepare("INSERT INTO vehiculos(id,conductor_id,tipo) VALUES('v',?,'moto')")
    .bind(a.id)
    .run();
  await db
    .prepare(
      "INSERT INTO verificacion_fotos (id,conductor_id,paso,clave,pais,ia_color,ia_clase,ia_confianza,ia_json) VALUES ('anterior',?,'licencia_frente','vieja.jpg','VE','verde','licencia_frente',96,?)",
    )
    .bind(a.id, JSON.stringify({ legible: true, vence: '2030-01-01' }))
    .run();
  const r = await subirA(e, '/datos/conductor/papeles?tipo=licencia_moto', a.token);
  expect(r.estado).toBe(201);
  expect(
    await db.prepare('SELECT color FROM lecturas_papeles WHERE doc_id=?').bind(r.datos.id).first(),
  ).toMatchObject({ color: 'sin_ia' });
  const { plan } = await planDeConductor(e.env, db, a.id, { cruces: 0, conVehiculo: true });
  expect(plan.aprobar).toEqual([]);
  expect(plan.motivos).toContainEqual({ clave: 'licencia', motivo: 'sin_lectura' });
  const b = await e.conductor('Revisión inmediata');
  const subida = await subirA(e, '/datos/conductor/papeles?tipo=licencia_conducir', b.token);
  expect(subida.estado).toBe(201);
  expect(await e.kyc(b.id)).toMatchObject({ estado: 'aprobado', revisado_por: ROBOT_ID });
});

it.each(['amarillo', 'rojo'] as const)(
  'una lectura incierta %s mantiene la foto y la envía al equipo',
  async (color) => {
    const e = await escenario();
    const a = await e.conductor('Perfil en revisión', {
      frente: { color, legible: false, confianza: color === 'amarillo' ? 95 : 40 },
    });
    expect((await e.config()).datos).toMatchObject({ aprobadas: 0, pedidas: 0 });
    expect((await e.kyc(a.id))?.estado).toBe('pendiente');
  },
);
