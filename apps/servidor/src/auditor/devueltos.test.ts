import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Env } from '../env';
import { AHORA, escenario } from '../pruebas/auditor';
import { conductorDeMoto } from '../pruebas/conductorMoto';
import { decidirPapelConductor } from '../rutas/conductorPapeles';
import { asuntosDe, resumenAuditor } from './lecturas';
import { aSql } from './reglas';
import { diceQueYa } from './temas';
import { vueltaAuditor } from './vuelta';

/**
 * C-CAMILA-AUDITOR (26 dic 2026) — todos los países. Los nueve bloqueos y los menores con los que el
 * revisor devolvió la etapa uno. Equivocarse a favor de Camila es el fallo grave: si no se puede saber,
 * «Sin evidencia suficiente». Todo es inventado.
 */
const NO_CONECTA = 'No me puedo conectar';
const RECARGA = 'Hice una recarga';
const LICENCIA = 'Es por mi licencia';
const CLAVE = 'Perdí mi contraseña';
const CARRERAS = 'No me llega ninguna carrera';
type Escenario = Awaited<ReturnType<typeof escenario>>;

/** La misma base, avisando de cada consulta antes de prepararla. */
const conAviso = (db: D1Database, alPreparar: (sql: string) => void): D1Database =>
  new Proxy(db, {
    get(t, prop) {
      if (prop === 'prepare')
        return (sql: string) => {
          alPreparar(sql);
          return t.prepare(sql);
        };
      const v = Reflect.get(t, prop, t) as unknown;
      return typeof v === 'function' ? (v as (...x: unknown[]) => unknown).bind(t) : v;
    },
  });

/** Un conductor que pregunta hace 100 horas, Camila le contesta hace 99, y lo que pase después. */
const conductor = async (e: Escenario, texto: string) => {
  const p = await e.persona({ rol: 'repartidor' });
  return { ...p, asunto: await e.pregunta(p, texto, 100) };
};

describe('C-CAMILA-AUDITOR · devuelto por el revisor: los nueve bloqueos', () => {
  it('B1 · si falla la segunda tanda, la vuelta siguiente recoge a todos y no duplica a nadie', async () => {
    const e = await escenario();
    const primera = await e.persona();
    const ids = [await e.pregunta(primera, NO_CONECTA, 100)];
    for (let i = 0; i < 59; i++) ids.push(await e.pregunta(await e.persona(), NO_CONECTA, 99));
    // La primera persona, que entra en la primera tanda, escribió también el último mensaje.
    await e.dice(primera, 'persona', 'Hola', 98);
    let tandas = 0;
    const roto = conAviso(e.DB, (sql) => {
      if (sql.includes('FROM camila_personas') && (tandas += 1) === 2) throw new Error('cortada');
    });
    await expect(vueltaAuditor(roto, { ahora: AHORA })).rejects.toThrow('cortada');
    expect(await e.vuelta()).toMatchObject({ leidos: 61, faltan: false, avanzo: true });
    for (const id of ids) {
      expect(await e.asunto(id), id).not.toBeNull();
      expect(await e.historial(id), id).toHaveLength(1);
    }
    expect(await e.vuelta()).toMatchObject({ leidos: 0, cambiados: 0 });
  });

  it('B2 · cuentan todos los temas: confirmado uno y sin saber del otro, «Parcialmente resuelto»', async () => {
    const e = await escenario();
    const p = await conductor(e, 'No me pagan el bono, les mandé mi clave');
    await e.confirmarCorreo(p.cuenta, 90);
    await e.vuelta();
    expect(await e.asunto(p.asunto)).toMatchObject({
      estado: 'parcial',
      razon: 'un_tema_de_varios',
    });
  });

  it('B3 · «ya quedó» solo con frases claras y enteras, sin pregunta, negación, «pero» ni condición', async () => {
    const dudosas = [
      'Dígame si ya quedó',
      'No sé si ya se resolvió',
      'Nunca quedó resuelto',
      'Ya me llegó otro descuento',
      'Ya me llegó el código pero da error',
      'Si ya quedó me avisas',
      'Ya quedó?',
      'Ya puedo entrar pero no conectarme',
      'Tell me if it is fixed',
      'I do not know if it is fixed',
      'It was never solved',
      'I can now see another charge',
      'It works now but it shows an error',
      'Is it fixed now?',
    ];
    for (const x of dudosas) expect(diceQueYa(x), x).toBe(false);
    for (const x of ['Ya pude entrar, gracias', 'Ya quedó resuelto', '¡Listo, ya funciona!'])
      expect(diceQueYa(x), x).toBe(true);
    for (const x of ['It works now', 'It is fixed, thank you']) expect(diceQueYa(x), x).toBe(true);
    const e = await escenario();
    const p = await conductor(e, NO_CONECTA);
    await e.dice(p, 'persona', 'Dígame si ya quedó', 98);
    await e.vuelta();
    expect(await e.asunto(p.asunto)).toMatchObject({ estado: 'sin_evidencia' });
  });

  it('B4 · entrar a la cuenta no confirma nada; confirmar el correo por primera vez, sí', async () => {
    const e = await escenario();
    const entro = await conductor(e, CLAVE);
    await e.q(
      "INSERT INTO sesiones (id, usuario_id, creada_en, expira_en) VALUES ('sesion-1', ?, ?, '2030-01-01 00:00:00')",
      entro.cuenta,
      e.hace(98.5),
    );
    const confirmo = await conductor(e, CLAVE);
    await e.confirmarCorreo(confirmo.cuenta, 90);
    // Este ya lo había confirmado y tocó otro enlace: la hora de la cuenta se reescribe.
    const otraVez = await conductor(e, CLAVE);
    await e.confirmarCorreo(otraVez.cuenta, 90);
    await e.q(
      `INSERT INTO confirmaciones (id, usuario_id, creada_en, expira_en, usada_en)
       VALUES ('enlace-1', ?, ?, '2030-01-01 00:00:00', ?)`,
      otraVez.cuenta,
      e.hace(300),
      e.hace(290),
    );
    await e.vuelta();
    expect(await e.asunto(entro.asunto)).toMatchObject({ estado: 'sin_evidencia' });
    expect(await e.asunto(confirmo.asunto)).toMatchObject({ estado: 'resuelto_confirmado' });
    expect(await e.asunto(otraVez.asunto)).toMatchObject({ estado: 'sin_evidencia' });
  });

  it('B5 · actualizar la app se queda sin señal', async () => {
    const e = await escenario();
    const p = await conductor(e, '¿De dónde la descargo?');
    await e.q(
      "INSERT OR REPLACE INTO versiones_app (app, ultima, minima) VALUES ('repartidor', '0.2.0', '0.2.0')",
    );
    await e.q(
      `INSERT INTO dispositivos (token, usuario_id, app, version, creado_en, visto_en)
       VALUES ('equipo-1', ?, 'repartidor', '0.2.0', ?, ?)`,
      p.cuenta,
      e.hace(90),
      e.hace(90),
    );
    await e.vuelta();
    expect(await e.asunto(p.asunto)).toMatchObject({
      estado: 'sin_evidencia',
      razon: 'tema_sin_senal',
    });
  });

  it('B6 · un bloqueo levantado no confirma si queda otro puesto', async () => {
    const e = await escenario();
    const sigue = await conductor(e, LICENCIA);
    await e.bloqueo(sigue.cuenta, 200, 90);
    await e.bloqueo(sigue.cuenta, 90, null);
    const libre = await conductor(e, LICENCIA);
    await e.bloqueo(libre.cuenta, 200, 90);
    // Este ya se venció solo: no lo tiene frenado.
    await e.bloqueo(libre.cuenta, 200, null, 150);
    await e.vuelta();
    expect(await e.asunto(sigue.asunto)).toMatchObject({ estado: 'sin_evidencia' });
    expect(await e.asunto(libre.asunto)).toMatchObject({ estado: 'resuelto_confirmado' });
  });

  it('B6 · tampoco si le pusieron otro después de haberlo dado por resuelto', async () => {
    const e = await escenario();
    const p = await conductor(e, LICENCIA);
    await e.bloqueo(p.cuenta, 200, 95);
    await e.vuelta({ horas: 94 });
    expect(await e.asunto(p.asunto)).toMatchObject({ estado: 'resuelto_confirmado' });
    await e.bloqueo(p.cuenta, 93, null);
    await e.vuelta({ horas: 80 });
    expect(await e.asunto(p.asunto)).toMatchObject({ estado: 'pendiente', razon: 'plazo_corre' });
  });

  it('B7 · un vehículo cuenta solo si consta que antes no estaba aprobado', async () => {
    const e = await escenario();
    const aprobado = await conductor(e, LICENCIA);
    await e.aprobarVehiculo(aprobado.cuenta, 90, 'en_revision');
    const sinConstancia = await conductor(e, LICENCIA);
    await e.aprobarVehiculo(sinConstancia.cuenta, 90, null);
    await e.vuelta();
    expect(await e.asunto(aprobado.asunto)).toMatchObject({ estado: 'resuelto_confirmado' });
    expect(await e.asunto(sinConstancia.asunto)).toMatchObject({ estado: 'sin_evidencia' });
  });

  it('B7 · un documento aprobado otra vez tampoco cuenta, ni el que no dice cómo estaba', async () => {
    const e = await escenario();
    const primera = await conductor(e, LICENCIA);
    await e.aprobarLicencia(primera.cuenta, 200, [{ horas: 90, antes: 'pendiente' }]);
    const otraVez = await conductor(e, LICENCIA);
    await e.aprobarLicencia(otraVez.cuenta, 300, [
      { horas: 250, antes: 'pendiente' },
      { horas: 90, antes: 'aprobado' },
    ]);
    const noConsta = await conductor(e, LICENCIA);
    await e.aprobarLicencia(noConsta.cuenta, 200, [{ horas: 90, antes: null }]);
    await e.vuelta();
    expect(await e.asunto(primera.asunto)).toMatchObject({ estado: 'resuelto_confirmado' });
    expect(await e.asunto(otraVez.asunto)).toMatchObject({ estado: 'sin_evidencia' });
    expect(await e.asunto(noConsta.asunto)).toMatchObject({ estado: 'sin_evidencia' });
  });

  it('B7 · al decidir un papel queda anotado cómo estaba antes', async () => {
    const e = await escenario();
    const p = await conductorDeMoto(e.m, { lat: 25.7617, lng: -80.1918 });
    await e.documento(p.id, 'pendiente', 200, null);
    const d = await e.DB.prepare(
      "SELECT id FROM conductor_documentos WHERE conductor_id = ? AND estado = 'pendiente'",
    )
      .bind(p.id)
      .first<{ id: string }>();
    const env = { DB: e.DB, ...e.m.extra } as unknown as Env;
    await decidirPapelConductor(env, e.DB, p.id, d?.id ?? '', {
      estado: 'aprobado',
      motivo: '',
    });
    const f = await e.DB.prepare('SELECT antes_json FROM auditoria_admin WHERE objeto = ?')
      .bind(`conductor:${p.id}:${d?.id ?? ''}`)
      .first<{ antes_json: string }>();
    expect(JSON.parse(f?.antes_json ?? '{}')).toMatchObject({ estado: 'pendiente' });
  });

  it('B8 · una oferta cuenta si la vio o la contestó, y a esa hora', async () => {
    const e = await escenario();
    const noLaVio = await conductor(e, CARRERAS);
    // La que vence sola también guarda una hora de respuesta: no es suya.
    await e.oferta(noLaVio.cuenta, 90, { estado: 'vencida', respondida: 90 });
    const laVio = await conductor(e, CARRERAS);
    await e.oferta(laVio.cuenta, 90, { vista: 89.5 });
    const contesto = await conductor(e, CARRERAS);
    await e.oferta(contesto.cuenta, 90, { estado: 'aceptada', respondida: 89 });
    await e.vuelta();
    expect(await e.asunto(noLaVio.asunto)).toMatchObject({ estado: 'sin_evidencia' });
    const horaDe = async (id: string) => {
      const f = await e.asunto(id);
      expect(f, id).toMatchObject({ estado: 'resuelto_confirmado' });
      return (JSON.parse(f?.evidencia ?? '[]') as { en: string }[]).map((x) => x.en);
    };
    expect(await horaDe(laVio.asunto)).toEqual([e.hace(89.5)]);
    expect(await horaDe(contesto.asunto)).toEqual([e.hace(89)]);
  });

  it('B9 · si ya pasó entre el primer mensaje y la respuesta, no confirma', async () => {
    const e = await escenario();
    const con = async (texto: string) => {
      const p = await e.persona({ rol: 'repartidor' });
      const asunto = await e.dice(p, 'persona', texto, 100);
      await e.dice(p, 'camila', 'Te explico cómo se hace.', 90);
      return { ...p, asunto };
    };
    const conecta = await con(NO_CONECTA);
    await e.conexion(conecta.cuenta, 95);
    await e.conexion(conecta.cuenta, 85);
    const recarga = await con(RECARGA);
    await e.recarga(recarga.cuenta, 101, 95, 'aprobada');
    await e.recarga(recarga.cuenta, 101, 85, 'aprobada');
    await e.vuelta();
    expect(await e.asunto(conecta.asunto)).toMatchObject({
      estado: 'sin_evidencia',
      razon: 'ya_estaba',
    });
    expect(await e.asunto(recarga.asunto)).toMatchObject({
      estado: 'sin_evidencia',
      razon: 'ya_estaba',
    });
  });
});

describe('C-CAMILA-AUDITOR · devuelto por el revisor: los menores', () => {
  it('M1 · lo contrario no se pierde por una señal buena que no es nueva', async () => {
    const e = await escenario();
    const p = await conductor(e, RECARGA);
    await e.recarga(p.cuenta, 111, 110, 'aprobada');
    await e.recarga(p.cuenta, 101, 95, 'rechazada');
    await e.recarga(p.cuenta, 92, 90, 'aprobada');
    await e.vuelta();
    expect(await e.asunto(p.asunto)).toMatchObject({ estado: 'fallido', razon: 'senal_contraria' });
  });

  it('M2 · con cuenta, también cuenta el ticket abierto que entró solo por correo', async () => {
    const e = await escenario();
    const p = await conductor(e, NO_CONECTA);
    await e.ticketPorCorreo(`${p.cuenta}@ejemplo.com`, 99);
    await e.vuelta();
    expect(await e.asunto(p.asunto)).toMatchObject({
      estado: 'pendiente',
      razon: 'ticket_abierto',
    });
  });

  it('M3 · un asunto viejo que se reabrió esta semana sale en el número y en la lista', async () => {
    const e = await escenario();
    const p = await e.persona({ rol: 'repartidor' });
    const viejo = await e.pregunta(p, NO_CONECTA, 24 * 12);
    await e.conexion(p.cuenta, 24 * 12 - 5);
    await e.vuelta({ horas: 24 * 9 });
    expect(await e.asunto(viejo)).toMatchObject({ estado: 'resuelto_confirmado' });
    const todos = { sql: '', valores: [] };
    const reabiertos = async () =>
      (await resumenAuditor(e.DB, todos, AHORA)).estados.find((x) => x.clave === 'reabierto')
        ?.cuantos;
    expect(await reabiertos()).toBe(0);
    await e.pregunta(p, NO_CONECTA, 10);
    await e.vuelta();
    expect(await reabiertos()).toBe(1);
    const l = await asuntosDe(e.DB, todos, { hasta: aSql(AHORA), estado: 'reabierto' });
    expect(l.asuntos.map((a) => a.id)).toEqual([viejo]);
  });

  it('M3 · repasar un asunto viejo por primera vez no lo mete en la semana', async () => {
    const e = await escenario();
    await e.pregunta(await e.persona(), NO_CONECTA, 24 * 12);
    await e.vuelta();
    expect(await resumenAuditor(e.DB, { sql: '', valores: [] }, AHORA)).toMatchObject({
      totales: { asuntos: 0 },
    });
  });

  const TABLAS = ['auditor_asuntos', 'auditor_historial', 'auditor_avance'];
  /** Cada verbo que escribe, con la tabla que nombra detrás (vacía si no se reconoce). */
  const escrituras = (codigo: string) => {
    const junto = codigo.replace(/\s+/g, ' ').toLowerCase();
    return [...junto.matchAll(/\b(?:insert|update|delete|replace into|drop|alter)\b/g)].map((x) => {
      const resto = junto.slice(x.index);
      // «do update set» es del mismo insert.
      if (resto.startsWith('update set') && junto.slice(0, x.index).endsWith(' do ')) return '';
      const partes = resto.split(' ');
      const hasta = partes.indexOf('into');
      if (partes[0] === 'insert')
        return hasta === 1 || hasta === 3 ? (partes[hasta + 1] ?? '?') : '?';
      if (partes[0] === 'update') return partes[1] ?? '?';
      return partes[0] === 'delete' && partes[1] === 'from' ? (partes[2] ?? '?') : '?';
    });
  };
  const codigo = (carpeta: string, sirve: (nombre: string) => boolean): [string, string][] =>
    readdirSync(carpeta, { withFileTypes: true }).flatMap((f) => {
      const ruta = join(carpeta, f.name);
      if (f.isDirectory()) return codigo(ruta, sirve);
      return f.name.endsWith('.ts') && !f.name.endsWith('.test.ts') && sirve(f.name)
        ? [[f.name, readFileSync(ruta, 'utf8')] as [string, string]]
        : [];
    });

  it('M4 · la prueba de las escrituras las ve partidas, en minúsculas y con el nombre armado', () => {
    expect(escrituras('INSERT\n  INTO\n  otra (a)')).toEqual(['otra']);
    expect(escrituras('update otra set a = 1')).toEqual(['otra']);
    expect(escrituras('DELETE FROM ${tabla} WHERE')).toEqual(['${tabla}']);
    expect(escrituras('insert or ignore into otra')).toEqual(['otra']);
    expect(escrituras("'INSERT ' + 'INTO x'")).toEqual(['?']);
  });

  it('M4 · el auditor escribe desde un solo archivo, con sus tablas escritas enteras', () => {
    const suyos = codigo(import.meta.dirname, () => true);
    const conEscrituras = suyos.filter(([, t]) => escrituras(t).length);
    expect(conEscrituras.map(([f]) => f)).toEqual(['escrituras.ts']);
    const tocadas = conEscrituras.flatMap(([, t]) => escrituras(t)).filter(Boolean);
    expect(new Set(tocadas)).toEqual(new Set(TABLAS));
  });

  it('M4 · lo que de verdad manda a la base: leer, o escribir en lo suyo', async () => {
    const e = await escenario();
    const p = await conductor(e, `${NO_CONECTA}. ${RECARGA}. ${LICENCIA}. ${CARRERAS}`);
    await e.conexion(p.cuenta, 90);
    const vistas: string[] = [];
    await vueltaAuditor(
      conAviso(e.DB, (sql) => vistas.push(sql)),
      { ahora: AHORA },
    );
    const escriben = vistas.filter((sql) => !/^\s*select\b/i.test(sql));
    expect(escriben.length).toBeGreaterThan(0);
    for (const sql of escriben)
      for (const t of escrituras(sql).filter(Boolean)) expect(TABLAS, sql).toContain(t);
  });

  it('M4 · en Camila no aparece el auditor de ninguna forma, ni un import que no se pueda leer', () => {
    const deCamila = [
      ...codigo(join(import.meta.dirname, '..', 'camila'), () => true),
      ...codigo(join(import.meta.dirname, '..', 'rutas'), (n) => n.startsWith('camila')),
    ];
    expect(deCamila.length).toBeGreaterThan(12);
    // «Auditoría» y «auditar» son otra cosa, y el auditor de tiendas es una persona.
    const limpio = (t: string) =>
      t.toLowerCase().replace(/auditor de tiendas|auditor[ií]a\w*|auditar\w*|auditiv\w*/g, '');
    expect(deCamila.filter(([, t]) => /audit/.test(limpio(t))).map(([f]) => f)).toEqual([]);
    // Un nombre armado por partes solo podría entrar por aquí.
    const raros = deCamila.filter(([, t]) =>
      [...t.matchAll(/\bimport\(\s*([^)]*)\)/g)].some((x) => !/^'[^']+'$/.test(x[1]?.trim() ?? '')),
    );
    expect(raros.map(([f]) => f)).toEqual([]);
  });

  it('M5 · sus ofertas se piden acotadas por fecha', async () => {
    const e = await escenario();
    await conductor(e, CARRERAS);
    const vistas: string[] = [];
    await vueltaAuditor(
      conAviso(e.DB, (sql) => vistas.push(sql)),
      { ahora: AHORA },
    );
    const ofertas = vistas.filter((sql) => sql.includes('ofertas_operacion'));
    expect(ofertas).toHaveLength(1);
    expect(ofertas[0]).toMatch(/creada_en >= .*creada_en <= /s);
    expect(ofertas[0]).toContain('vista_en');
  });
});
