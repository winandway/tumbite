import { existsSync, readdirSync, readFileSync } from 'node:fs';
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
 * C-CAMILA-AUDITOR (26 dic 2026) — todos los países. Lo que el revisor devolvió de la etapa uno, dos
 * veces: los nueve bloqueos, los menores y las frases de la segunda. Equivocarse a favor de Camila es el fallo grave: si no se puede saber,
 * «Sin evidencia suficiente». Todo es inventado.
 */
const NO_CONECTA = 'No me puedo conectar';
const RECARGA = 'No me cae la recarga';
const LICENCIA = 'No me han aprobado la licencia';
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
/** El mismo, con un rechazo anotado una hora antes de escribir: lo que hace falta para confirmar. */
const rechazado = async (e: Escenario, texto = NO_CONECTA) => {
  const p = await e.persona({ rol: 'repartidor' });
  await e.conexion(p.cuenta, 101, 'rechazado');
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
    const p = await rechazado(e, 'No me puedo conectar y no me pagan el bono');
    await e.conexion(p.cuenta, 90);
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
      'Ya funciona',
      '¡Listo, ya funciona!',
    ];
    for (const x of dudosas) expect(diceQueYa(x), x).toBe(false);
    for (const x of ['Ya pude entrar, gracias', 'Ya quedó resuelto', '¡Listo, ya me funciona!'])
      expect(diceQueYa(x), x).toBe(true);
    for (const x of ['It works now', 'It is fixed, thank you']) expect(diceQueYa(x), x).toBe(true);
    const e = await escenario();
    const p = await conductor(e, NO_CONECTA);
    await e.dice(p, 'persona', 'Dígame si ya quedó', 98);
    await e.vuelta();
    expect(await e.asunto(p.asunto)).toMatchObject({ estado: 'sin_evidencia' });
  });

  it('B4 · entrar a la cuenta o confirmar el correo no confirma nada: de eso no queda constancia', async () => {
    const e = await escenario();
    const entro = await conductor(e, CLAVE);
    await e.q(
      "INSERT INTO sesiones (id, usuario_id, creada_en, expira_en) VALUES ('sesion-1', ?, ?, '2030-01-01 00:00:00')",
      entro.cuenta,
      e.hace(98.5),
    );
    const confirmo = await conductor(e, CLAVE);
    await e.confirmarCorreo(confirmo.cuenta, 90);
    await e.vuelta();
    for (const { asunto } of [entro, confirmo])
      expect(await e.asunto(asunto)).toMatchObject({
        estado: 'sin_evidencia',
        razon: 'tema_sin_senal',
      });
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

  it('B6 · que levanten un bloqueo o aprueben un vehículo no dice que se arregló lo que reclamó', async () => {
    const e = await escenario();
    const libre = await conductor(e, LICENCIA);
    await e.bloqueo(libre.cuenta, 200, 90);
    const vehiculo = await conductor(e, LICENCIA);
    await e.aprobarVehiculo(vehiculo.cuenta, 90, 'en_revision');
    await e.vuelta();
    for (const { asunto } of [libre, vehiculo])
      expect(await e.asunto(asunto)).toMatchObject({ estado: 'sin_evidencia' });
  });

  it('B6 · con un bloqueo puesto o un papel pedido de nuevo no se confirma, aunque ya lo estuviera', async () => {
    const e = await escenario();
    const bloqueado = await rechazado(e);
    const pedido = await rechazado(e);
    const vencido = await rechazado(e);
    const entregado = await rechazado(e);
    for (const { cuenta } of [bloqueado, pedido, vencido, entregado]) await e.conexion(cuenta, 95);
    await e.vuelta({ horas: 94 });
    for (const { asunto } of [bloqueado, pedido, vencido, entregado])
      expect(await e.asunto(asunto)).toMatchObject({ estado: 'resuelto_confirmado' });
    await e.bloqueo(bloqueado.cuenta, 93, null);
    await e.pedirDeNuevo(pedido.cuenta, 93, null);
    // Este bloqueo ya se venció solo y este pedido ya se entregó: no frenan a nadie.
    await e.bloqueo(vencido.cuenta, 200, null, 150);
    await e.pedirDeNuevo(entregado.cuenta, 93, 90);
    await e.vuelta({ horas: 80 });
    for (const { asunto } of [bloqueado, pedido])
      expect(await e.asunto(asunto)).toMatchObject({ estado: 'parcial', razon: 'queda_algo' });
    for (const { asunto } of [vencido, entregado])
      expect(await e.asunto(asunto)).toMatchObject({ estado: 'resuelto_confirmado' });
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
    expect(await e.asunto(noConsta.asunto)).toMatchObject({
      estado: 'sin_evidencia',
      razon: 'otra_cosa',
    });
  });

  it('B7 · tiene que ser el mismo papel que reclamó, y que no le quede otro sin aprobar', async () => {
    const e = await escenario();
    const otro = await conductor(e, LICENCIA);
    await e.aprobarLicencia(
      otro.cuenta,
      200,
      [{ horas: 90, antes: 'pendiente' }],
      'antecedentes_penales',
    );
    const quedaUno = await conductor(e, 'No me han aprobado los documentos');
    await e.aprobarLicencia(quedaUno.cuenta, 200, [{ horas: 90, antes: 'pendiente' }]);
    await e.documento(quedaUno.cuenta, 'pendiente', 200, null);
    await e.vuelta();
    expect(await e.asunto(otro.asunto)).toMatchObject({
      estado: 'sin_evidencia',
      razon: 'otra_cosa',
    });
    expect(await e.asunto(quedaUno.asunto)).toMatchObject({
      estado: 'parcial',
      razon: 'queda_algo',
    });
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

  it('B8 · una oferta, vista o aceptada, no confirma: que antes no le llegaran no consta', async () => {
    const e = await escenario();
    const laVio = await conductor(e, CARRERAS);
    await e.oferta(laVio.cuenta, 90, { estado: 'aceptada', vista: 89.5, respondida: 89 });
    await e.vuelta();
    expect(await e.asunto(laVio.asunto)).toMatchObject({
      estado: 'sin_evidencia',
      razon: 'tema_sin_senal',
    });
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
    await e.conexion(conecta.cuenta, 101, 'rechazado');
    await e.conexion(conecta.cuenta, 95);
    await e.conexion(conecta.cuenta, 85);
    const recarga = await con(RECARGA);
    await e.recarga(recarga.cuenta, 101, 95, 'aprobada');
    await e.vuelta();
    expect(await e.asunto(conecta.asunto)).toMatchObject({
      estado: 'sin_evidencia',
      razon: 'sin_antes',
    });
    expect(await e.asunto(recarga.asunto)).toMatchObject({
      estado: 'sin_evidencia',
      razon: 'sin_antes',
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
    await e.conexion(p.cuenta, 24 * 12 + 1, 'rechazado');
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
    // `soloLeer.ts` nombra esos verbos para prohibirlos; su prueba comprueba que no deja pasar ninguno.
    const suyos = codigo(import.meta.dirname, (n) => n !== 'soloLeer.ts');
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

  it('M4 · Camila no puede leer al auditor: ni ella, ni sus rutas, ni nada de lo que usa', () => {
    const src = join(import.meta.dirname, '..');
    /** Los archivos de aquí que importa ese, con la ruta entera. */
    const importa = (ruta: string) =>
      [...readFileSync(ruta, 'utf8').matchAll(/(?:from|import\()\s*'(\.{1,2}\/[^']+)'/g)].flatMap(
        (x) => {
          const base = join(ruta, '..', x[1] ?? '');
          return [`${base}.ts`, join(base, 'index.ts')].filter((r) => existsSync(r));
        },
      );
    const rutas = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
      .filter((f) => /^camila\/|^rutas\/camila[^/]*$/.test(f))
      .map((f) => join(src, f));
    expect(rutas.length).toBeGreaterThan(12);
    // «Auditoría» y «auditar» son otra cosa, y el auditor de tiendas es una persona.
    const limpio = (t: string) =>
      t.toLowerCase().replace(/auditor de tiendas|auditor[ií]a\w*|auditar\w*|auditiv\w*/g, '');
    const leido = (ruta: string) => readFileSync(ruta, 'utf8');
    expect(rutas.filter((f) => /audit/.test(limpio(leido(f))))).toEqual([]);
    // Un nombre armado por partes solo podría entrar por aquí.
    const raros = rutas.filter((f) =>
      [...leido(f).matchAll(/\bimport\(\s*([^)]*)\)/g)].some(
        (x) => !/^'[^']+'$/.test(x[1]?.trim() ?? ''),
      ),
    );
    expect(raros).toEqual([]);
    // Lo que usa directamente tampoco lee sus tablas ni pide sus rutas.
    const usadas = new Set(rutas.flatMap(importa));
    expect(usadas.size).toBeGreaterThan(20);
    const leen = [...usadas].filter(
      (f) =>
        /\/auditor\//.test(f) ||
        /\b(?:from|join)\s+auditor_|camila\/auditor|'\.[./\w]*\/auditor['/]/i.test(leido(f)),
    );
    expect(leen).toEqual([]);
  });

  it('las tres rutas del auditor son del equipo: ninguna puerta con llave ni herramienta las sirve', () => {
    const src = join(import.meta.dirname, '..');
    const quien = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
      .filter((f) => !f.startsWith('auditor/') && !f.startsWith('pruebas/'))
      .filter((f) =>
        /\b(?:from|join)\s+auditor_|\/auditor\/(?!\w*\.test)/i.test(
          readFileSync(join(src, f), 'utf8'),
        ),
      )
      .sort();
    // La ruta de la pantalla, la tarea del reloj y el borrado de la cuenta.
    expect(quien).toEqual(['borrarCuenta.ts', 'rutas/auditor.ts', 'rutas/operacion.ts']);
  });

  it('M5 · las conexiones se piden acotadas por fecha, y las ofertas no se leen', async () => {
    const e = await escenario();
    await conductor(e, `${NO_CONECTA}. ${CARRERAS}`);
    const vistas: string[] = [];
    await vueltaAuditor(
      conAviso(e.DB, (sql) => vistas.push(sql)),
      { ahora: AHORA },
    );
    const conexiones = vistas.filter((sql) => sql.includes('conexion_intentos'));
    expect(conexiones).toHaveLength(1);
    expect(conexiones[0]).toMatch(/x\.en >= .*x\.en <= /s);
    expect(vistas.filter((sql) => sql.includes('ofertas_operacion'))).toEqual([]);
  });
});

describe('C-CAMILA-AUDITOR · devuelto por segunda vez: las frases del revisor', () => {
  it('«ya pude» no tapa lo que quedó sin resolver', async () => {
    const e = await escenario();
    const dos = await conductor(e, 'No puedo entrar y no me han pagado el bono');
    await e.dice(dos, 'persona', 'ya pude entrar', 98);
    const pero = await conductor(e, NO_CONECTA);
    await e.dice(pero, 'persona', 'ya pude entrar', 98);
    await e.dice(pero, 'persona', 'pero ahora no me cae la recarga', 97);
    const cayo = await conductor(e, NO_CONECTA);
    await e.dice(cayo, 'persona', 'ya pude', 98);
    await e.dice(cayo, 'persona', 'otra vez se cayó y no conecta', 97);
    await e.vuelta();
    expect(await e.asunto(dos.asunto)).toMatchObject({ estado: 'parcial', razon: 'dice_que_ya' });
    expect(await e.asunto(pero.asunto)).toMatchObject({ estado: 'parcial', razon: 'dice_que_ya' });
    expect(await e.asunto(cayo.asunto)).toMatchObject({
      estado: 'fallido',
      razon: 'volvio_a_reclamar',
    });
  });

  it('un reclamo posterior anula la señal; «gracias», un saludo y «con gusto» no la tocan', async () => {
    const e = await escenario();
    const reclama = await rechazado(e);
    await e.conexion(reclama.cuenta, 95);
    await e.dice(reclama, 'persona', 'otra vez se cayó y no conecta', 94);
    const agradece = await rechazado(e);
    await e.conexion(agradece.cuenta, 95);
    await e.dice(agradece, 'persona', 'gracias', 94);
    await e.dice(agradece, 'camila', 'con gusto', 93);
    await e.vuelta();
    // Y como a ese reclamo nadie le contestó, no se sabe.
    expect(await e.asunto(reclama.asunto)).toMatchObject({
      estado: 'sin_evidencia',
      razon: 'sin_respuesta',
    });
    expect(await e.asunto(agradece.asunto)).toMatchObject({ estado: 'resuelto_confirmado' });
  });

  it('una conexión anterior a la respuesta de verdad no confirma, aunque antes hubiera otra respuesta', async () => {
    const e = await escenario();
    const p = await rechazado(e);
    await e.conexion(p.cuenta, 95);
    await e.dice(p, 'persona', NO_CONECTA, 90);
    await e.dice(p, 'camila', 'Te explico cómo se hace.', 89);
    await e.vuelta();
    expect(await e.asunto(p.asunto)).toMatchObject({ estado: 'sin_evidencia', razon: 'sin_antes' });
  });

  it('si después de la señal dice algo que no se entiende, no se confirma', async () => {
    const e = await escenario();
    const p = await rechazado(e);
    await e.conexion(p.cuenta, 95);
    await e.dice(p, 'persona', '(audio)', 94);
    await e.vuelta();
    expect(await e.asunto(p.asunto)).toMatchObject({
      estado: 'sin_evidencia',
      razon: 'sin_respuesta',
    });
  });

  it('rechazos agrupados en diez minutos y una venta anulada: esa hora no sirve de constancia', async () => {
    const e = await escenario();
    const agrupado = await conductor(e, NO_CONECTA);
    await e.conexion(agrupado.cuenta, 99.05, 'rechazado', 3);
    await e.conexion(agrupado.cuenta, 98.95);
    const anulada = await conductor(e, RECARGA);
    const id = await e.recarga(anulada.cuenta, 101, 90, 'aprobada');
    await e.anularVenta(anulada.cuenta, id, 95);
    await e.vuelta();
    expect(await e.asunto(agrupado.asunto)).toMatchObject({
      estado: 'parcial',
      razon: 'queda_algo',
    });
    expect(await e.asunto(anulada.asunto)).toMatchObject({
      estado: 'sin_evidencia',
      razon: 'otra_cosa',
    });
  });

  it('una recarga que sigue esperando no se confirma con la aprobación de otra', async () => {
    const e = await escenario();
    const p = await conductor(e, RECARGA);
    await e.recarga(p.cuenta, 102, null, 'pendiente');
    await e.recarga(p.cuenta, 101, 90, 'aprobada');
    await e.vuelta();
    expect(await e.asunto(p.asunto)).toMatchObject({ estado: 'parcial', razon: 'queda_algo' });
  });
});

describe('C-CAMILA-AUDITOR · lo que llega de otra ficha o de otra base', () => {
  it('un mensaje con fecha más vieja se suma a su asunto, también si ya estaba cerrado', async () => {
    const e = await escenario();
    const p = await rechazado(e);
    await e.conexion(p.cuenta, 95);
    await e.vuelta();
    expect(await e.asunto(p.asunto)).toMatchObject({ estado: 'resuelto_confirmado' });
    // Al unir dos fichas aparece lo que había escrito por otro canal: un reclamo de antes de aquel.
    await e.dice(p, 'persona', 'No me han pagado el bono', 105);
    await e.vuelta();
    expect(await e.asunto(p.asunto)).toMatchObject({
      estado: 'parcial',
      razon: 'un_tema_de_varios',
      inicio_en: e.hace(105),
    });
    // Sigue siendo el mismo asunto: no hay otro.
    const n = await e.DB.prepare('SELECT COUNT(*) AS n FROM auditor_asuntos').first<number>('n');
    expect(n).toBe(1);
    expect(await e.vuelta()).toMatchObject({ leidos: 0, cambiados: 0 });
  });

  it('y el que llega con fecha de otra semana abre su propio asunto', async () => {
    const e = await escenario();
    const p = await conductor(e, NO_CONECTA);
    await e.vuelta();
    const viejo = await e.dice(p, 'persona', RECARGA, 400);
    await e.vuelta();
    expect(await e.asunto(viejo)).not.toBeNull();
    expect(await e.asunto(p.asunto)).not.toBeNull();
  });

  it('si el último mensaje leído cambió de lugar en la tabla, vuelve a leer y no se salta a nadie', async () => {
    const e = await escenario();
    const primera = await e.pregunta(await e.persona(), NO_CONECTA, 100);
    await e.vuelta();
    const saltado = await e.pregunta(await e.persona(), NO_CONECTA, 90);
    // Una mudanza reescribe el último leído y queda detrás de uno que nadie leyó.
    await e.q(
      'UPDATE camila_mensajes SET rowid = (SELECT MAX(rowid) + 1 FROM camila_mensajes) WHERE id = ?',
      primera,
    );
    await e.vuelta();
    expect(await e.asunto(saltado)).not.toBeNull();
    expect(await e.vuelta()).toMatchObject({ leidos: 0, cambiados: 0 });
  });

  it('si los mensajes no están en esta base, el asunto y su historial se quedan como estaban', async () => {
    const e = await escenario();
    const cerrado = await conductor(e, NO_CONECTA);
    const vivo = await e.persona({ rol: 'repartidor' });
    await e.conexion(vivo.cuenta, 11, 'rechazado');
    const id = await e.pregunta(vivo, NO_CONECTA, 10);
    await e.vuelta();
    const antes = [await e.asunto(cerrado.asunto), await e.asunto(id)];
    await e.q('DELETE FROM camila_mensajes');
    for (let i = 0; i < 3; i++) await e.vuelta();
    expect(await e.asunto(cerrado.asunto)).toEqual(antes[0]);
    expect(await e.asunto(id)).toEqual({ ...antes[1], revisar_hasta: null });
    expect(await e.historial(cerrado.asunto)).toHaveLength(1);
    expect(await e.historial(id)).toHaveLength(1);
  });
});
