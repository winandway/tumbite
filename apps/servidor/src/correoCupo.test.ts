import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enviarCorreo, enviarCorreosAplazados, usarTransporteCorreo } from './correo';
import { cuentasCorreoDia, diaUtc, FILA_PROVEEDOR, tipoDeCorreo } from './correoCupo';
import type { Env } from './env';
import { detalleAviso } from './notificaciones';
import { mundo } from './pruebas/ayuda';

/**
 * C-CORREO-CUPO (11 dic 2026, Gerencia por orden de Richard; todos los países). El 11 dic el día
 * llegó a 853 de 1000 correos por las altas de conductores, y con una promoción de 500 clientes en
 * camino el cupo se iba a acabar: desde ahí no salía nada, ni el enlace para confirmar la cuenta. Y no
 * había forma de saber qué tipo de correo gastaba el cupo.
 */
const TOKEN = 'token-de-prueba-'.padEnd(40, 'x');

function proveedor(estado: {
  enviadosHoy: number;
  status?: number;
  codigo?: string;
  incluidos?: number;
}) {
  const salieron: string[] = [];
  usarTransporteCorreo(async (_url, init) => {
    const cuerpo = JSON.parse(String(init.body)) as { subject: string };
    if (estado.status && estado.status !== 200)
      return new Response(
        JSON.stringify({ success: false, error: 'Límite del día', codigo: estado.codigo }),
        { status: estado.status },
      );
    salieron.push(cuerpo.subject);
    estado.enviadosHoy += 1;
    return new Response(
      JSON.stringify({
        success: true,
        message_id: 'm',
        rebotados: [],
        enviados_hoy: estado.enviadosHoy,
        incluidos_por_dia: estado.incluidos ?? 1000,
      }),
      { status: 200 },
    );
  });
  return salieron;
}

function entorno() {
  const m = mundo({ YAD_TOKEN: TOKEN });
  const env = { ...m.extra, DB: m.DB, YAD_TOKEN: TOKEN } as unknown as Env;
  return { m, env };
}
/**
 * El cupo va por día UTC: con el reloj andando, una prueba que cruza la medianoche escribe en un día y
 * lee en otro (pasó el 26 dic 2026, corrida 52026199099). El reloj queda quieto en la hora de verdad:
 * una fecha escrita a mano sería otra bomba de tiempo, porque las cuentas viejas se borran solas.
 */
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Date.now());
});
afterEach(() => {
  vi.useRealTimers();
});
const correo = (asunto: string, extra: Record<string, unknown> = {}) => ({
  de: 'avisos' as const,
  para: 'persona@ejemplo.com',
  asunto,
  texto: 'Texto de prueba.',
  ...extra,
});

describe('C-CORREO-CUPO: quién gasta el cupo y qué sale cuando va alto', () => {
  afterEach(() => usarTransporteCorreo(null));

  it('el tipo sale del comienzo del asunto, sin nombres, números ni direcciones', () => {
    expect(tipoDeCorreo({ asunto: 'Tienda sin señal: Pizzería Ejemplo' })).toBe('tienda sin señal');
    expect(tipoDeCorreo({ asunto: 'Cuentas trabadas: 3 conductores nuevos' })).toBe(
      'cuentas trabadas',
    );
    expect(tipoDeCorreo({ asunto: 'Nueva respuesta · Mi pedido no llegó' })).toBe(
      'nueva respuesta',
    );
    expect(tipoDeCorreo({ asunto: 'Tu código de Divoox 123456' })).toBe('tu código de divoox');
    expect(tipoDeCorreo({ asunto: 'Hola ana@ejemplo.com' })).toBe('hola');
    expect(tipoDeCorreo({ asunto: '12345' })).toBe('otro');
    expect(tipoDeCorreo({ asunto: 'Lo que escribió la persona', tipo: 'ticket recibido' })).toBe(
      'ticket recibido',
    );
  });

  it('cada correo que sale queda contado por tipo, con lo que dice el servicio del día', async () => {
    proveedor({ enviadosHoy: 10 });
    const { m, env } = entorno();
    await enviarCorreo(env, correo('Ya puedes trabajar'));
    await enviarCorreo(env, correo('Ya puedes trabajar'));
    await enviarCorreo(env, correo('Confirm your Divoox email', { tipo: 'confirmar correo' }));
    const c = await cuentasCorreoDia(m.DB);
    expect(c.proveedor).toEqual({ enviados: 13, incluidos: 1000 });
    expect(c.porTipo).toEqual([
      { tipo: 'ya puedes trabajar', enviados: 2, aplazados: 0, omitidos: 0 },
      { tipo: 'confirmar correo', enviados: 1, aplazados: 0, omitidos: 0 },
    ]);
    expect(c.enviados).toBe(3);
  });

  it('sobre el 80 %: lo indispensable sale, lo normal espera a mañana y lo del momento se omite', async () => {
    const salieron = proveedor({ enviadosHoy: 849 });
    const { m, env } = entorno();
    await enviarCorreo(env, correo('Verificamos tus documentos')); // llega a 850: el 85 %
    expect(salieron).toHaveLength(1);

    const normal = await enviarCorreo(env, correo('Verificamos tus documentos'));
    const momento = await enviarCorreo(
      env,
      correo('Tienda sin señal: Pizzería Ejemplo', { prioridad: 'momento' }),
    );
    const confirmar = await enviarCorreo(
      env,
      correo('Confirma tu correo de Divoox', {
        prioridad: 'indispensable',
        tipo: 'confirmar correo',
      }),
    );
    expect(normal).toMatchObject({ ok: false, porCupo: 'aplazado', rebotado: false });
    expect(momento).toMatchObject({ ok: false, porCupo: 'omitido', rebotado: false });
    expect(confirmar.ok && confirmar.id).toBe('m');
    expect(salieron).toEqual(['Verificamos tus documentos', 'Confirma tu correo de Divoox']);

    const c = await cuentasCorreoDia(m.DB);
    expect(c).toMatchObject({ enviados: 2, aplazados: 1, omitidos: 1, pendientes: 1 });
    const fila = await m.DB.prepare('SELECT para, tipo FROM correos_aplazados').first();
    expect(fila).toEqual({ para: 'persona@ejemplo.com', tipo: 'verificamos tus documentos' });
  });

  // C-CORREO-REENVIAR-PERDIDOS (13 dic 2026): lo indispensable ya no se pierde: se dice como fallo
  // (canario en rojo) Y queda en la fila de aplazados, para salir primero cuando el cupo se reinicie.
  it('cupo acabado (429): lo normal espera; lo indispensable se dice como fallo y también espera, nunca se pierde', async () => {
    proveedor({ enviadosHoy: 0, status: 429, codigo: 'limite_alcanzado' });
    const { m, env } = entorno();
    const normal = await enviarCorreo(env, correo('Ya puedes trabajar'));
    const codigo = await enviarCorreo(
      env,
      correo('Tu código', { prioridad: 'indispensable', tipo: 'codigo para recuperar' }),
    );
    expect(normal).toMatchObject({ ok: false, porCupo: 'aplazado', rebotado: false });
    expect(codigo).toMatchObject({ ok: false, porCupo: 'aplazado' });
    expect(await cuentasCorreoDia(m.DB)).toMatchObject({ aplazados: 2, omitidos: 0 });
    const salud = await m.llamar('GET', '/datos/salud');
    expect(salud.datos.piezas.correo).toBe('error');
  });

  it('el reloj manda los aplazados cuando el día baja de la mitad y vence los de más de 3 días', async () => {
    const estado = { enviadosHoy: 849 };
    const salieron = proveedor(estado);
    const { m, env } = entorno();
    await enviarCorreo(env, correo('Ya puedes trabajar'));
    await enviarCorreo(env, correo('Identidad verificada'));
    await m.DB.prepare(
      `INSERT INTO correos_aplazados (para, tipo, correo_json, creado_en)
       VALUES ('vieja@ejemplo.com', 'aviso viejo', '{}', datetime('now', '-4 days'))`,
    ).run();
    expect(salieron).toEqual(['Ya puedes trabajar']);

    // Con el día alto, el reloj no manda nada (pero sí vence lo viejo).
    expect(await enviarCorreosAplazados(env, m.DB)).toEqual({ enviados: 0, vencidos: 1 });
    // Día nuevo: el servicio cuenta desde cero.
    await m.DB.prepare('UPDATE correo_cuentas SET enviados = 40 WHERE dia = ? AND tipo = ?')
      .bind(diaUtc(), FILA_PROVEEDOR)
      .run();
    estado.enviadosHoy = 40;
    expect(await enviarCorreosAplazados(env, m.DB)).toEqual({ enviados: 1, vencidos: 0 });
    expect(salieron).toEqual(['Ya puedes trabajar', 'Identidad verificada']);
    const c = await cuentasCorreoDia(m.DB);
    expect(c.pendientes).toBe(0);
    expect(c.porTipo.find((t) => t.tipo === 'aviso viejo (vencido)')?.omitidos).toBe(1);
  });

  it('la salud pública da los totales; el detalle por tipo es solo del equipo', async () => {
    proveedor({ enviadosHoy: 5 });
    const { m, env } = entorno();
    await enviarCorreo(env, correo('Ya puedes trabajar'));
    const salud = await m.llamar('GET', '/datos/salud');
    expect(salud.datos.correo.hoy).toMatchObject({
      enviados: 1,
      aplazados: 0,
      omitidos: 0,
      proveedor: { enviados: 6, incluidos: 1000 },
    });
    expect(salud.datos.correo.hoy.porTipo).toBeUndefined();
    expect(JSON.stringify(salud.datos)).not.toMatch(/ya puedes trabajar/);

    expect((await m.llamar('GET', '/datos/admin/correo/cuentas')).estado).toBe(401);
    const admin = await m.cuenta('admin');
    const r = await m.llamar('GET', '/datos/admin/correo/cuentas', undefined, admin.token);
    expect(r.estado).toBe(200);
    // Crear la cuenta del equipo también mandó su enlace de confirmación: los dos quedan contados.
    const tipos = r.datos.porTipo as { tipo: string; enviados: number }[];
    expect(tipos.find((t) => t.tipo === 'ya puedes trabajar')?.enviados).toBe(1);
    expect(tipos.find((t) => t.tipo === 'confirmar correo')?.enviados).toBe(1);
  });

  it('los correos indispensables llevan su marca en el código', () => {
    // Cada uno: el archivo y el tipo con que se cuenta. Si alguien quita la marca, esto falla.
    const indispensables: [string, string][] = [
      ['avisos.ts', 'confirmar correo'],
      ['recuperarCodigo.ts', 'codigo para recuperar'],
      ['recuperarCodigo.ts', 'contrasena cambiada'],
      ['segundoFactor.ts', 'segundo factor'],
      ['rutas/camila.ts', 'codigo de camila'],
      ['camila/canales.ts', 'respuesta de camila'],
      ['rutas/tickets.ts', 'ticket recibido'],
      ['rutas/tickets.ts', 'respuesta a ticket'],
      ['internacional/cuentasCobro.ts', 'cuenta de cobro cambiada'],
    ];
    for (const [archivo, tipo] of indispensables) {
      // Sin espacios ni saltos, la marca va pegada a su tipo.
      const fuente = readFileSync(join(__dirname, archivo), 'utf8').replace(/\s+/g, '');
      expect(fuente, `${archivo}: ${tipo}`).toContain(
        `prioridad:'indispensable',tipo:'${tipo.replace(/\s+/g, '')}'`,
      );
    }
    const emergencia = readFileSync(join(__dirname, 'avisos.ts'), 'utf8');
    expect(emergencia).toMatch(/EMERGENCIA en un viaje[\s\S]{0,200}prioridad: 'indispensable'/);
  });

  it('toda respuesta a un ticket sale como indispensable, también la del reloj de Camila', () => {
    // Pasó el 12 dic: el reloj de Camila mandaba «Nueva respuesta» sin marca y, con el día sobre el
    // 80 %, su respuesta habría esperado a mañana. Se revisa cada envío de todo el servidor.
    const archivos = (readdirSync(__dirname, { recursive: true }) as string[]).filter(
      (f) => f.endsWith('.ts') && !f.endsWith('.test.ts'),
    );
    let revisados = 0;
    for (const archivo of archivos) {
      const partes = readFileSync(join(__dirname, archivo), 'utf8').split(
        /(?:enviar|entregar)Correo\(/,
      );
      for (const envio of partes.slice(1)) {
        const llamada = envio.slice(0, envio.indexOf('});') + 1 || 900);
        if (!llamada.includes('Nueva respuesta')) continue;
        revisados++;
        expect(llamada, `${archivo}: ${llamada.slice(0, 160)}`).toContain(
          "prioridad: 'indispensable'",
        );
      }
    }
    expect(revisados).toBeGreaterThanOrEqual(3);
  });
});

describe('C-AVISOS-DICE-LA-CAUSA: la salud dice por qué fallan los avisos al celular', () => {
  it('el motivo sale sin la llave del teléfono y con el lado del problema', () => {
    const d = detalleAviso({
      cuando: '2026-12-11T22:31:00Z',
      motivo:
        'Unable to retrieve the FCM server key for the recipient\'s app. "ExponentPushToken[abcDEF123]" InvalidCredentials',
    });
    expect(d.motivo).not.toMatch(/abcDEF123/);
    expect(d.causa).toBe('credencial');
    expect(detalleAviso({ cuando: '', motivo: 'Expo respondió 401' }).causa).toBe('llave_expo');
    expect(detalleAviso({ cuando: '', motivo: 'Expo respondió 429' }).causa).toBe('limite');
    expect(detalleAviso({ cuando: '', motivo: 'TimeoutError: aborted' }).causa).toBe('red');
    expect(detalleAviso({ cuando: '', motivo: 'algo raro' }).causa).toBe('proveedor');
  });

  it('C-CORREO-CUPO-DEL-PROVEEDOR: el freno sigue el cupo que dice el proveedor, sin un número escrito a mano', async () => {
    // 13 dic 2026: el plan subió de 1.000 a 10.000 correos al día. El freno no tiene un número propio:
    // la primera respuesta con el cupo nuevo lo reemplaza y lo normal vuelve a salir al momento.
    const estado = { enviadosHoy: 900, incluidos: 1000 };
    const salieron = proveedor(estado);
    const { env } = entorno();
    await enviarCorreo(env, correo('Confirma tu correo', { prioridad: 'indispensable' }));
    expect((await enviarCorreo(env, correo('Ya puedes trabajar'))).ok).toBe(false);
    estado.incluidos = 10_000;
    await enviarCorreo(env, correo('Confirma tu correo', { prioridad: 'indispensable' }));
    expect((await enviarCorreo(env, correo('Ya puedes trabajar'))).ok).toBe(true);
    expect(salieron).toEqual(['Confirma tu correo', 'Confirma tu correo', 'Ya puedes trabajar']);
    // Ningún cupo escrito a mano en el código del correo (los comentarios no cuentan).
    for (const f of ['correo.ts', 'correoCupo.ts']) {
      const codigo = readFileSync(join(import.meta.dirname, f), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      const conCupo = codigo
        .split('\n')
        .filter((l) => /cupo|incluidos/i.test(l) && /\b\d[\d_]{2,}\b/.test(l));
      expect(conCupo, f).toEqual([]);
    }
  });
});

describe('C-CORREO-CUPO-NACIONAL: el cupo del día es uno, aunque el estado tenga su base', () => {
  afterEach(() => usarTransporteCorreo(null));

  it('un correo normal pedido desde un estado se frena con el cupo de la central y espera allí', async () => {
    const { m, env } = entorno();
    const { crearBasePruebas } = await import('./pruebas/d1');
    const delEstado = crearBasePruebas();
    const salieron = proveedor({ enviadosHoy: 900 });
    // El día ya va por 900 de 1000 en la central; la base del estado no sabe nada de eso.
    await m.DB.prepare(
      'INSERT INTO correo_cuentas (dia, tipo, enviados, incluidos) VALUES (?, ?, 900, 1000)',
    )
      .bind(diaUtc(), FILA_PROVEEDOR)
      .run();
    const envEstado = { ...env, DB: delEstado, DB_CENTRAL: m.DB } as unknown as Env;
    const r = await enviarCorreo(envEstado, correo('Tu resumen de la semana'));
    expect(r.ok, JSON.stringify(r)).toBe(false);
    expect(salieron).toEqual([]);
    const n = (db: D1Database) =>
      db.prepare('SELECT count(*) AS n FROM correos_aplazados').first<number>('n');
    expect(await n(m.DB)).toBe(1);
    expect(await n(delEstado)).toBe(0);
  });

  it('lo que sale desde un estado se cuenta en la central, y el corte del proveedor (429) también aplaza allí', async () => {
    const { m, env } = entorno();
    const { crearBasePruebas } = await import('./pruebas/d1');
    const { asegurarEsquema } = await import('./esquema');
    const delEstado = crearBasePruebas();
    await asegurarEsquema(delEstado, null, 'VE-CAR');
    const envEstado = { ...env, DB: delEstado, DB_CENTRAL: m.DB } as unknown as Env;
    const filas = (db: D1Database, tabla: string) =>
      db.prepare(`SELECT count(*) AS n FROM ${tabla}`).first<number>('n');
    const estado: { enviadosHoy: number; status?: number; codigo?: string } = { enviadosHoy: 10 };
    proveedor(estado);
    expect((await enviarCorreo(envEstado, correo('Tu resumen de la semana'))).ok).toBe(true);
    expect(await filas(m.DB, 'correo_cuentas')).toBeGreaterThan(0);
    expect(await filas(delEstado, 'correo_cuentas')).toBe(0);
    // El proveedor corta: lo normal queda en la fila de la central, y allí se anota el cupo agotado.
    estado.status = 429;
    estado.codigo = 'limite_alcanzado';
    expect((await enviarCorreo(envEstado, correo('Tu resumen del mes'))).ok).toBe(false);
    expect(await filas(m.DB, 'correos_aplazados')).toBe(1);
    // Lo indispensable cortado por el proveedor también espera en la central, nunca en la del estado.
    const codigo = await enviarCorreo(
      envEstado,
      correo('Tu código', { prioridad: 'indispensable', tipo: 'codigo para recuperar' }),
    );
    expect(codigo).toMatchObject({ ok: false, porCupo: 'aplazado' });
    expect(await filas(m.DB, 'correos_aplazados')).toBe(2);
    expect(await filas(delEstado, 'correos_aplazados')).toBe(0);
    expect(await filas(delEstado, 'correo_cuentas')).toBe(0);
    // El reenvío de correos fallidos de un estado respeta el cupo del país, no uno vacío de su base.
    const { TAREA_CORREOS_PERDIDOS } = await import('./correosPerdidos');
    await m.DB.prepare('DELETE FROM correo_cuentas').run();
    await m.DB.prepare(
      'INSERT INTO correo_cuentas (dia, tipo, enviados, incluidos) VALUES (?, ?, 900, 1000)',
    )
      .bind(diaUtc(), FILA_PROVEEDOR)
      .run();
    expect(await TAREA_CORREOS_PERDIDOS.correr(envEstado, delEstado)).toMatchObject({ quedan: -1 });
  });

  it('al borrar una cuenta de un estado, sus correos en espera se van también de la central', async () => {
    const { m } = entorno();
    const { borrarCuenta } = await import('./borrarCuenta');
    const { asegurarEsquema } = await import('./esquema');
    const delEstado = mundo().DB;
    await asegurarEsquema(delEstado, null, 'VE-CAR');
    await asegurarEsquema(m.DB);
    const u = { id: 'u-borrar-1', correo: 'se.va@ejemplo.com' };
    await delEstado
      .prepare(
        "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'Persona', 'cliente', 'x')",
      )
      .bind(u.id, u.correo)
      .run();
    await m.DB.prepare(
      "INSERT INTO correos_aplazados (para, tipo, correo_json) VALUES (?, 'aviso', '{}')",
    )
      .bind(u.correo)
      .run();
    await borrarCuenta(
      { BUCKET: m.extra.BUCKET, DB: delEstado, DB_CENTRAL: m.DB } as unknown as Env,
      delEstado,
      u,
      { saldoAceptado: true },
    );
    expect(
      await m.DB.prepare('SELECT count(*) AS n FROM correos_aplazados').first<number>('n'),
    ).toBe(0);
  });
});
