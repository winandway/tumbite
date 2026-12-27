import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contarFilas } from '../presupuestoFilas';
import { AHORA, escenario } from '../pruebas/auditor';
import { TAREAS_RELOJ } from '../rutas/operacion';
import { armarAsuntos, type Mensaje } from './asuntos';
import { CLAVE_INTERRUPTOR } from './avance';
import { asuntosDe, resumenAuditor } from './lecturas';
import { aSql, ESTADOS, type Estado, HORA } from './reglas';
import { diceQueSigue, diceQueYa, temasDe } from './temas';
import { PRESUPUESTO_AUDITOR, vueltaAuditor } from './vuelta';

/**
 * C-CAMILA-AUDITOR (26 dic 2026) — todos los países. Las doce pruebas de aceptación del diseño
 * (docs/CAMILA-AUDITOR.md), con su número, y las de armar asuntos, avanzar por partes y no gastar.
 * Todo es inventado: aquí no va ningún texto ni dato real de nadie.
 */
const NO_CONECTA = 'No me puedo conectar';
const RECARGA = 'No me cae la recarga';
const LICENCIA = 'No me han aprobado la licencia';

describe('C-CAMILA-AUDITOR · cuándo un asunto está resuelto', () => {
  it('1 · el silencio nunca es «Resuelto y confirmado», tampoco si el caso lo cerró un robot', async () => {
    const e = await escenario();
    const callada = await e.persona({ rol: 'repartidor' });
    const a = await e.pregunta(callada, NO_CONECTA, 100);
    const conCaso = await e.persona({ rol: 'repartidor' });
    const b = await e.pregunta(conCaso, NO_CONECTA, 100);
    await e.caso(conCaso, 100, 'robot');
    const sinCuenta = await e.persona();
    const c = await e.pregunta(sinCuenta, NO_CONECTA, 100);
    const sinSenal = await e.persona({ rol: 'cliente' });
    const d = await e.pregunta(sinSenal, '¿Están en mi ciudad?', 100);
    await e.vuelta();
    expect(await e.asunto(a)).toMatchObject({ estado: 'sin_evidencia', razon: 'sin_antes' });
    expect(await e.asunto(b)).toMatchObject({ estado: 'sin_evidencia', razon: 'sin_antes' });
    expect(await e.asunto(c)).toMatchObject({ estado: 'sin_evidencia', razon: 'sin_cuenta' });
    expect(await e.asunto(d)).toMatchObject({ estado: 'sin_evidencia', razon: 'tema_sin_senal' });
  });

  it('2 · rechazado antes y conectado después, dentro del plazo, confirma; fuera del plazo, no', async () => {
    const e = await escenario();
    const aTiempo = await e.persona({ rol: 'repartidor' });
    await e.conexion(aTiempo.cuenta, 101, 'rechazado');
    const a = await e.pregunta(aTiempo, NO_CONECTA, 100);
    await e.conexion(aTiempo.cuenta, 99 - 47);
    const tarde = await e.persona({ rol: 'repartidor' });
    await e.conexion(tarde.cuenta, 101, 'rechazado');
    const b = await e.pregunta(tarde, NO_CONECTA, 100);
    await e.conexion(tarde.cuenta, 99 - 49);
    await e.vuelta();
    const bien = await e.asunto(a);
    expect(bien).toMatchObject({
      estado: 'resuelto_confirmado',
      razon: 'con_constancia',
      contesto: 'camila',
    });
    // La evidencia es clase, tabla y hora: nada de lo que escribió la persona.
    expect(JSON.parse(bien?.evidencia ?? '[]')).toEqual([
      {
        tema: 'conectarse',
        uso: 'antes',
        clase: 'rechazo_conexion',
        tabla: 'conexion_intentos',
        en: e.hace(101),
      },
      {
        tema: 'conectarse',
        uso: 'buena',
        clase: 'conexion',
        tabla: 'conexion_intentos',
        en: e.hace(52),
      },
    ]);
    expect(await e.asunto(b)).toMatchObject({ estado: 'sin_evidencia', razon: 'sin_despues' });
  });

  it('3 · una señal que ya venía de antes no confirma', async () => {
    const e = await escenario();
    const p = await e.persona({ rol: 'repartidor' });
    await e.conexion(p.cuenta, 110);
    const a = await e.pregunta(p, NO_CONECTA, 100);
    await e.conexion(p.cuenta, 90);
    await e.vuelta();
    expect(await e.asunto(a)).toMatchObject({ estado: 'sin_evidencia', razon: 'sin_antes' });
  });

  it('4 · sin un rechazo anotado antes, conectarse después no confirma', async () => {
    const e = await escenario();
    const p = await e.persona({ rol: 'repartidor' });
    const a = await e.pregunta(p, NO_CONECTA, 100);
    await e.conexion(p.cuenta, 90);
    await e.vuelta();
    expect(await e.asunto(a)).toMatchObject({ estado: 'sin_evidencia', razon: 'sin_antes' });
  });

  it('5 · si contestó una persona del equipo queda «Resuelto por una persona»', async () => {
    const e = await escenario();
    const p = await e.persona({ rol: 'repartidor' });
    await e.conexion(p.cuenta, 101, 'rechazado');
    const a = await e.pregunta(p, NO_CONECTA, 100);
    await e.dice(p, 'equipo', 'Ya lo revisé.', 98, { autorId: 'equipo-1' });
    await e.conexion(p.cuenta, 90);
    await e.vuelta();
    expect(await e.asunto(a)).toMatchObject({ estado: 'resuelto_persona', contesto: 'ambos' });
  });

  it('6 · un segundo reclamo con el mismo tema pasa el primero a «Reabierto»', async () => {
    const e = await escenario();
    const p = await e.persona({ rol: 'repartidor' });
    await e.conexion(p.cuenta, 221, 'rechazado');
    const a = await e.pregunta(p, NO_CONECTA, 220);
    await e.conexion(p.cuenta, 215);
    await e.vuelta({ horas: 150 });
    expect(await e.asunto(a)).toMatchObject({ estado: 'resuelto_confirmado' });
    // «Ya quedó» otra vez no es volver con el problema.
    await e.dice(p, 'persona', 'Gracias, ya pude', 140);
    await e.vuelta({ horas: 130 });
    expect(await e.asunto(a)).toMatchObject({ estado: 'resuelto_confirmado' });
    await e.dice(p, 'persona', NO_CONECTA, 100);
    await e.vuelta();
    expect(await e.asunto(a)).toMatchObject({ estado: 'reabierto', razon: 'volvio_mismo_tema' });
    expect(await e.historial(a)).toEqual([
      { antes: '', estado: 'resuelto_confirmado', reglas: 8 },
      { antes: 'resuelto_confirmado', estado: 'reabierto', reglas: 8 },
    ]);
  });

  it('7 · «Gracias» no resuelve; «ya pude» solo no confirma; y «sigue igual» lo deja en «Fallido»', async () => {
    const e = await escenario();
    const con = async (texto: string) => {
      const p = await e.persona({ rol: 'repartidor' });
      const id = await e.pregunta(p, NO_CONECTA, 100);
      await e.dice(p, 'persona', texto, 98);
      return id;
    };
    const gracias = await con('Gracias');
    const yaPude = await con('Ya pude');
    const duda = await con('¿Ya quedó?');
    const igual = await con('Sigue igual');
    await e.vuelta();
    expect(await e.asunto(gracias)).toMatchObject({ estado: 'sin_evidencia' });
    expect(await e.asunto(duda)).toMatchObject({ estado: 'sin_evidencia' });
    expect(await e.asunto(yaPude)).toMatchObject({
      estado: 'parcial',
      razon: 'dice_que_ya',
    });
    expect(await e.asunto(igual)).toMatchObject({ estado: 'fallido', razon: 'dice_que_sigue' });
  });

  it('los demás estados: fallido por lo contrario, parcial y pendiente', async () => {
    const e = await escenario();
    const rechazado = await e.persona({ rol: 'repartidor' });
    const a = await e.pregunta(rechazado, RECARGA, 100);
    await e.recarga(rechazado.cuenta, 101, 90, 'rechazada');
    const aprobado = await e.persona({ rol: 'repartidor' });
    const b = await e.pregunta(aprobado, RECARGA, 100);
    await e.recarga(aprobado.cuenta, 101, 90, 'aprobada');
    const aMedias = await e.persona({ rol: 'repartidor' });
    const c = await e.pregunta(aMedias, `${RECARGA} y ${NO_CONECTA}`, 100);
    await e.recarga(aMedias.cuenta, 101, 90, 'aprobada');
    const espera = await e.persona({ rol: 'repartidor' });
    const d = await e.pregunta(espera, LICENCIA, 100);
    await e.documento(espera.cuenta, 'pendiente', 50, null);
    const conCaso = await e.persona({ rol: 'repartidor' });
    const f = await e.pregunta(conCaso, NO_CONECTA, 100);
    await e.caso(conCaso, 99, null);
    const reciente = await e.persona({ rol: 'repartidor' });
    await e.conexion(reciente.cuenta, 11, 'rechazado');
    const g = await e.pregunta(reciente, NO_CONECTA, 10);
    await e.vuelta();
    expect(await e.asunto(a)).toMatchObject({ estado: 'fallido', razon: 'senal_contraria' });
    expect(await e.asunto(b)).toMatchObject({ estado: 'resuelto_confirmado' });
    expect(await e.asunto(c)).toMatchObject({ estado: 'parcial', razon: 'un_tema_de_varios' });
    expect(await e.asunto(d)).toMatchObject({ estado: 'parcial', razon: 'falta_aprobacion' });
    expect(await e.asunto(f)).toMatchObject({ estado: 'pendiente', razon: 'caso_abierto' });
    expect(await e.asunto(g)).toMatchObject({ estado: 'pendiente', razon: 'plazo_corre' });
  });
});

describe('C-CAMILA-AUDITOR · es independiente y no gasta', () => {
  it('8 · Camila no escribe en las tablas del auditor y el auditor no escribe en las de nadie', () => {
    const archivos = (carpeta: string): [string, string][] =>
      readdirSync(carpeta, { withFileTypes: true }).flatMap((f) => {
        const ruta = join(carpeta, f.name);
        if (f.isDirectory()) return archivos(ruta);
        return f.name.endsWith('.ts') && !f.name.endsWith('.test.ts')
          ? [[f.name, readFileSync(ruta, 'utf8')] as [string, string]]
          : [];
      });
    const deCamila = archivos(join(import.meta.dirname, '..', 'camila'));
    expect(deCamila.length).toBeGreaterThan(10);
    expect(deCamila.filter(([, t]) => /\bauditor_|\/auditor\//.test(t)).map(([f]) => f)).toEqual(
      [],
    );
    const delAuditor = archivos(import.meta.dirname);
    const escribe = delAuditor
      .flatMap(([, t]) => [
        ...t.matchAll(/\b(?:INSERT INTO|OR IGNORE INTO|OR REPLACE INTO|DELETE FROM|UPDATE) (\S+)/g),
      ])
      .map((x) => x[1])
      // «DO UPDATE SET» es del mismo INSERT.
      .filter((x) => x !== 'SET');
    expect(escribe.length).toBeGreaterThan(0);
    expect(
      escribe.filter(
        (t) => !['auditor_asuntos', 'auditor_historial', 'auditor_avance'].includes(t ?? ''),
      ),
    ).toEqual([]);
    // Ni usa piezas de Camila (o de otro módulo) para decidir.
    expect(delAuditor.filter(([, t]) => /from '\.\.\//.test(t)).map(([f]) => f)).toEqual([]);
  });

  it('9 · una segunda vuelta sin cambios no escribe ninguna fila', async () => {
    const e = await escenario();
    for (const horas of [100, 60, 5]) {
      const p = await e.persona({ rol: 'repartidor' });
      await e.conexion(p.cuenta, horas + 1, 'rechazado');
      await e.pregunta(p, NO_CONECTA, horas);
      await e.conexion(p.cuenta, horas - 2);
    }
    const primera = contarFilas(e.DB);
    expect(await vueltaAuditor(primera.db, { ahora: AHORA })).toMatchObject({
      leidos: 3,
      cambiados: 3,
      avanzo: true,
    });
    expect(primera.cuenta.escritas).toBeGreaterThan(0);
    const segunda = contarFilas(e.DB);
    expect(await vueltaAuditor(segunda.db, { ahora: AHORA })).toMatchObject({
      leidos: 0,
      cambiados: 0,
      avanzo: true,
    });
    expect(segunda.cuenta.escritas).toBe(0);
  });

  it('una vuelta llena cabe en lo que declara al reloj, y su tarea corre en su minuto', async () => {
    const e = await escenario();
    for (let i = 0; i < 100; i++) {
      const p = await e.persona({ rol: 'repartidor' });
      await e.pregunta(p, NO_CONECTA, 400);
      await e.pregunta(p, NO_CONECTA, 200);
    }
    const { db, cuenta } = contarFilas(e.DB);
    const r = await vueltaAuditor(db, { ahora: AHORA });
    expect(r).toMatchObject({ personas: 75, asuntos: 150, faltan: true, avanzo: true });
    expect(cuenta.escritas).toBeLessThanOrEqual(PRESUPUESTO_AUDITOR);
    expect(TAREAS_RELOJ.find((t) => t.nombre === 'auditor_camila')).toMatchObject({
      critica: false,
      cada: 'hora',
      minuto: 36,
      escriturasEsperadas: PRESUPUESTO_AUDITOR,
    });
  });

  it('avanza por partes, sigue donde quedó y apagado no lee ni escribe', async () => {
    const e = await escenario();
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) ids.push(await e.pregunta(await e.persona(), NO_CONECTA, 100 - i));
    expect(await e.vuelta({ tope: 1 })).toMatchObject({ leidos: 1, faltan: true, avanzo: true });
    expect(await e.asunto(ids[0] ?? '')).not.toBeNull();
    expect(await e.asunto(ids[1] ?? '')).toBeNull();
    await e.q("INSERT INTO config (clave, valor) VALUES (?, 'apagado')", CLAVE_INTERRUPTOR);
    expect(await e.vuelta()).toMatchObject({ apagado: true, leidos: 0 });
    expect(await e.asunto(ids[1] ?? '')).toBeNull();
    await e.q('DELETE FROM config WHERE clave = ?', CLAVE_INTERRUPTOR);
    expect(await e.vuelta({ tope: 1 })).toMatchObject({ leidos: 1, faltan: true });
    expect(await e.vuelta({ tope: 1 })).toMatchObject({ leidos: 1, faltan: false });
    expect(await e.asunto(ids[2] ?? '')).not.toBeNull();
    expect(await e.vuelta({ tope: 1 })).toMatchObject({ leidos: 0, avanzo: true });
  });

  it('la primera vez repasa solo los últimos 30 días', async () => {
    const e = await escenario();
    const vieja = await e.pregunta(await e.persona(), NO_CONECTA, 24 * 40);
    const nueva = await e.pregunta(await e.persona(), NO_CONECTA, 24 * 20);
    expect(await e.vuelta()).toMatchObject({ leidos: 1 });
    expect(await e.asunto(vieja)).toBeNull();
    expect(await e.asunto(nueva)).not.toBeNull();
  });

  it('10 · el historial no se puede cambiar', async () => {
    const e = await escenario();
    const a = await e.pregunta(await e.persona(), NO_CONECTA, 100);
    await e.vuelta();
    expect(await e.historial(a)).toHaveLength(1);
    await expect(
      e.q("UPDATE auditor_historial SET estado = 'resuelto_confirmado' WHERE asunto_id = ?", a),
    ).rejects.toThrow();
    expect(await e.historial(a)).toMatchObject([{ estado: 'sin_evidencia' }]);
  });
});

describe('C-CAMILA-AUDITOR · lo que ve el equipo', () => {
  /** Un asunto ya medido, de hace `horas`, para mirar solo la pantalla. */
  const poner = (
    e: Awaited<ReturnType<typeof escenario>>,
    persona: string,
    id: string,
    estado: Estado,
    ahora: number,
    horas: number,
  ) => {
    const en = aSql(ahora - horas * HORA);
    return e.q(
      `INSERT INTO auditor_asuntos
         (id, persona_id, canal, tema, temas, estado, razon, comprobable, contesto, inicio_en, fin_en, ultimo_id, ultimo_en, reglas)
       VALUES (?1, ?2, 'web', 'conectarse', 'conectarse', ?3, 'sin_antes', 1, 'camila', ?4, ?4, ?1, ?4, 1)`,
      id,
      persona,
      estado,
      en,
    );
  };

  it('11 · cada número es igual a la cantidad de asuntos que abre, sin las cuentas de prueba', async () => {
    const e = await escenario();
    const ahora = Date.now();
    const p = await e.persona({ rol: 'repartidor' });
    const dePrueba = await e.persona({ rol: 'repartidor', prueba: true });
    const cuantos = new Map<Estado, number>(ESTADOS.map((x, i) => [x, i === 4 ? 65 : i]));
    for (const [estado, n] of cuantos)
      for (let i = 0; i < n; i++)
        await poner(e, p.id, `${estado}-${i}`, estado, ahora, 1 + Math.floor(i / 2));
    await poner(e, dePrueba.id, 'de-prueba', 'fallido', ahora, 2);
    await poner(e, p.id, 'de-otra-semana', 'fallido', ahora, 24 * 8);
    const admin = await e.m.cuenta('admin');
    const ver = (ruta = '') =>
      e.m.llamar('GET', `/datos/admin/camila/auditor${ruta}`, undefined, admin.token);
    const r = await ver();
    expect(r.estado).toBe(200);
    // Los tres números, siempre juntos, suman el total de asuntos.
    const numeros = r.datos.numeros as { clave: string; cuantos: number }[];
    expect(numeros).toEqual([
      { clave: 'con_prueba', cuantos: 1 },
      { clave: 'no_resuelto', cuantos: 11 },
      { clave: 'no_se_sabe', cuantos: 70 },
    ]);
    expect(numeros.reduce((t, x) => t + x.cuantos, 0)).toBe(r.datos.totales.asuntos);
    expect(r.datos).toMatchObject({ reglas: 8, enObservacion: true });
    // Y debajo de cada uno, de dónde sale: cada lista suma su número.
    const suma = (xs: { cuantos: number }[]) => xs.reduce((t, x) => t + x.cuantos, 0);
    expect([suma(r.datos.constancia), suma(r.datos.dependen), suma(r.datos.porques)]).toEqual([
      11, 11, 70,
    ]);
    expect(r.datos.estados.map((x: { clave: string }) => x.clave)).toEqual([...ESTADOS]);
    for (const { clave: estado, cuantos: n } of r.datos.estados as {
      clave: Estado;
      cuantos: number;
    }[]) {
      expect(n, estado).toBe(cuantos.get(estado));
      const vistos = new Set<string>();
      let sigue: string | null = null;
      do {
        const d = new URLSearchParams({ estado, hasta: r.datos.calculadoEn });
        if (sigue) d.set('sigue', sigue);
        const pagina: {
          estado: number;
          datos: { asuntos: { id: string }[]; siguiente: string | null };
        } = await ver(`/asuntos?${d.toString()}`);
        expect(pagina.estado).toBe(200);
        for (const a of pagina.datos.asuntos) vistos.add(a.id);
        sigue = pagina.datos.siguiente;
      } while (sigue);
      expect(vistos.size, estado).toBe(n);
    }
    expect((await ver('/asuntos?estado=otro')).estado).toBe(400);
    const cliente = await e.m.cuenta('cliente');
    expect(
      (await e.m.llamar('GET', '/datos/admin/camila/auditor', undefined, cliente.token)).estado,
    ).toBe(403);
  });

  it('quien trabaja una ciudad ve solo los de su ciudad, en el número y en la lista', async () => {
    const e = await escenario();
    const aqui = await e.persona({ rol: 'cliente', zona: 'ZZ-AQUI' });
    const alla = await e.persona({ rol: 'cliente', zona: 'ZZ-ALLA' });
    await poner(e, aqui.id, 'aqui', 'fallido', AHORA, 2);
    await poner(e, alla.id, 'alla', 'fallido', AHORA, 2);
    const alcance = { sql: ' AND p.zona_id IN (?)', valores: ['ZZ-AQUI'] };
    const r = await resumenAuditor(e.DB, alcance, AHORA);
    expect(r).toMatchObject({ totales: { asuntos: 1, comprobables: 1 } });
    const l = await asuntosDe(e.DB, alcance, { hasta: aSql(AHORA), estado: 'fallido' });
    expect(l.asuntos.map((a) => a.id)).toEqual(['aqui']);
  });

  it('el interruptor lo apaga desde la pantalla y mirar no escribe', async () => {
    const e = await escenario();
    const admin = await e.m.cuenta('admin');
    const cambiar = (encendido: boolean) =>
      e.m.llamar('PUT', '/datos/admin/camila/auditor/interruptor', { encendido }, admin.token);
    expect((await cambiar(false)).estado).toBe(200);
    expect(await e.vuelta()).toMatchObject({ apagado: true });
    const { db, cuenta } = contarFilas(e.DB);
    expect(await resumenAuditor(db, { sql: '', valores: [] })).toMatchObject({ encendido: false });
    expect(cuenta.escritas).toBe(0);
    expect((await cambiar(true)).estado).toBe(200);
    expect(await e.vuelta()).toMatchObject({ apagado: false });
  });

  it('si hay mensajes por leer y no avanza, lo dice', async () => {
    const e = await escenario();
    await e.pregunta(await e.persona(), NO_CONECTA, 10);
    expect(await resumenAuditor(e.DB, { sql: '', valores: [] }, AHORA)).toMatchObject({
      faltan: 1,
      bases: [{ faltanDesde: e.hace(10), detenido: true }],
    });
    await e.vuelta();
    expect(await resumenAuditor(e.DB, { sql: '', valores: [] }, AHORA)).toMatchObject({
      faltan: 0,
      bases: [{ detenido: false, leidoHasta: e.hace(10) }],
    });
  });

  it('12 · borrar la cuenta borra sus asuntos y su historial, y no los de otra persona', async () => {
    const e = await escenario();
    const rep = await e.m.cuenta('repartidor');
    await e.q(
      `INSERT INTO camila_personas (id, usuario_id, nombre) SELECT 'ficha-rep', ?1, 'Persona'
        WHERE NOT EXISTS (SELECT 1 FROM camila_personas WHERE usuario_id = ?1)`,
      rep.id,
    );
    const ficha = await e.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(rep.id)
      .first<{ id: string }>();
    const suyo = await e.pregunta({ id: ficha?.id ?? '' }, NO_CONECTA, 100);
    const ajeno = await e.pregunta(await e.persona({ rol: 'repartidor' }), NO_CONECTA, 100);
    await e.vuelta();
    expect(await e.historial(suyo)).toHaveLength(1);
    expect((await e.m.llamar('DELETE', '/datos/cuentas/yo', undefined, rep.token)).estado).toBe(
      200,
    );
    expect(await e.asunto(suyo)).toBeNull();
    expect(await e.historial(suyo)).toEqual([]);
    expect(await e.asunto(ajeno)).not.toBeNull();
    expect(await e.historial(ajeno)).toHaveLength(1);
  });
});

describe('C-CAMILA-AUDITOR · armar un asunto y reconocer el tema', () => {
  let r = 0;
  const mensaje = (
    autor: Mensaje['autor'],
    texto: string,
    horas: number,
    extra: Partial<Mensaje> = {},
  ): Mensaje => {
    r += 1;
    return {
      r,
      id: `m-${r}`,
      persona_id: 'p',
      canal: 'whatsapp',
      autor,
      autor_id: null,
      texto,
      herramienta: null,
      creado_en: aSql(AHORA + horas * HORA),
      ...extra,
    };
  };

  it('24 horas sin mensajes parten el asunto; menos, no', () => {
    const uno = [
      mensaje('persona', NO_CONECTA, 0),
      mensaje('camila', 'Así se hace.', 1),
      mensaje('persona', 'Ok', 24.9),
    ];
    expect(armarAsuntos(uno)).toHaveLength(1);
    const dos = armarAsuntos([...uno, mensaje('persona', 'Hice una recarga', 49)]);
    expect(dos.map((a) => a.temas[0])).toEqual(['conectarse', 'saldo_recarga']);
    expect(dos[0]?.id).toBe(uno[0]?.id);
  });

  it('un aviso que salió solo ni abre ni alarga un asunto, y explica un mensaje suelto', () => {
    const aviso = (horas: number) =>
      mensaje('camila', 'Aviso.', horas, { herramienta: 'aviso_trabada' });
    expect(armarAsuntos([aviso(0)])).toEqual([]);
    expect(armarAsuntos([aviso(0), mensaje('persona', '(audio)', 5)])[0]?.temas).toEqual([
      'respuesta_a_aviso',
    ]);
    expect(
      armarAsuntos([
        mensaje('persona', NO_CONECTA, 0),
        aviso(20),
        mensaje('persona', NO_CONECTA, 30),
      ]),
    ).toHaveLength(2);
  });

  it('el equipo con su nombre es una persona; lo que sale solo en su nombre, no', () => {
    const con = (autor_id: string | null) =>
      armarAsuntos([
        mensaje('persona', NO_CONECTA, 0),
        mensaje('equipo', 'Listo.', 1, { autor_id }),
      ])[0];
    expect(con('equipo-1')).toMatchObject({ equipo: true, camila: false });
    expect(con(null)).toMatchObject({ equipo: false, camila: true });
  });

  it('reconoce los temas que se pueden comprobar, y actualizar la app, que no', () => {
    expect(temasDe([NO_CONECTA])[0]).toBe('conectarse');
    expect(temasDe(['No me llega ninguna carrera'])[0]).toBe('carreras_viajes');
    expect(temasDe(['Me rechazaron la cédula'])[0]).toBe('documentos_aprobacion');
    expect(temasDe(['No veo mi recarga'])[0]).toBe('saldo_recarga');
    expect(temasDe([RECARGA])).toEqual(['saldo_recarga']);
    expect(temasDe(['No me llega el código'])[0]).toBe('acceso_codigo');
    expect(temasDe(['¿De dónde la descargo?'])[0]).toBe('actualizar_instalar');
    expect(temasDe(['Hola', 'Buenas tardes'])).toEqual(['saludo']);
    expect(temasDe([])).toEqual(['audio_o_foto']);
  });

  it('«ya funcionó» se reconoce; «gracias», una pregunta o «todavía no» no', () => {
    for (const x of ['Ya funcionó', 'Listo, ya pude entrar', 'Quedó resuelto', 'It works now'])
      expect(diceQueYa(x), x).toBe(true);
    for (const x of [
      'Gracias',
      'Ok',
      '¿Ya quedó?',
      'Todavía no está resuelto',
      'No se ha resuelto',
      // Sin signo puede ser una pregunta.
      'Ya funciona',
    ])
      expect(diceQueYa(x), x).toBe(false);
    for (const x of ['Sigue igual', 'No pude', 'Still not working'])
      expect(diceQueSigue(x), x).toBe(true);
    // Suelto no dice nada: solo si le acaban de preguntar si se resolvió.
    expect([diceQueSigue('Todavía no'), diceQueSigue('Todavía no', true)]).toEqual([false, true]);
  });
});
