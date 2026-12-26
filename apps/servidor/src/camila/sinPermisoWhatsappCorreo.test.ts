import { afterEach, describe, expect, it, vi } from 'vitest';
import { VERSION_AVISO_IA, VERSION_LINEA_IA, VERSION_PERMISO_IA_CHAT } from '@tumbite/compartido';
import { usarTransporteCorreo } from '../correo';
import { darPermisoIa } from '../pruebas/ayuda';
import { type LlamadaModelo, hoy, usarModeloCamila } from './modelo';
import { CELULAR, DEL_MODELO, META, PREGUNTA, enviado, escenario } from '../pruebas/soporteCamila';
import { personaPorId, unirConCorreo } from './memoria';
import { retomarCasosDeCamila } from './retomarCasos';

/**
 * C-CAMILA-IA-SIN-PREGUNTAR (23 dic 2026) y C-CAMILA-SOPORTE-SIN-PERMISO (26 dic 2026, orden de Richard: «Esto no
 * es un permiso que se le pide a la gente») — todos los países. Por WhatsApp, por correo y en el chat de la web
 * Camila contesta con el modelo a todos y con la cuenta de quien está identificado, también a quien nunca
 * contestó o tiene un «no» guardado. Ese «no» no se toca y vale solo DENTRO de las apps: lo que la persona
 * escribió ahí sin su permiso nunca sale al proveedor desde otro canal.
 */
afterEach(() => {
  vi.unstubAllGlobals();
  usarModeloCamila(null);
  usarTransporteCorreo(null);
});

describe('C-CAMILA-IA-SIN-PREGUNTAR: WhatsApp y correo contestan con el modelo sin pedir permiso', () => {
  it('WhatsApp: quien nunca contestó recibe la respuesta del modelo, sin aviso, sin pregunta y sin guardar un «sí»', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    expect((await e.wa(PREGUNTA)).status).toBe(200);
    expect(e.llamadas.length).toBeGreaterThan(0);
    expect(e.whatsapps).toHaveLength(1);
    expect(e.whatsapps[0]).toContain('avísale a tu conductor');
    expect(e.whatsapps[0]).not.toMatch(/permiso|inteligencia artificial|asistente virtual/i);
    // WhatsApp no necesita permiso: por eso tampoco lo escribe.
    expect(await e.guardado(u.id)).toEqual({ permiso: null, version: null });
  });

  it('WhatsApp: un «sí» que venció con el texto viejo cuenta como «nunca contestó», y un número sin cuenta también se contesta', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    await e.permiso(u.id, 1, 'explicito-2026-11-21');
    await e.wa(PREGUNTA);
    expect(e.llamadas.length).toBeGreaterThan(0);
    const antes = e.llamadas.length;
    await e.wa(PREGUNTA, '584149990000');
    expect(e.llamadas.length).toBeGreaterThan(antes);
    expect(e.whatsapps).toHaveLength(2);
  });

  it('correo: quien nunca contestó recibe la respuesta del modelo', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    await e.correo(u.correo, PREGUNTA);
    expect(e.llamadas.length).toBeGreaterThan(0);
    expect(e.correos.some((c) => c.texto.includes('avísale a tu conductor'))).toBe(true);
    expect(await e.guardado(u.id)).toEqual({ permiso: null, version: null });
  });

  it('WhatsApp: con un «no» guardado también contesta el modelo, el «no» queda igual y dentro de Driver sigue sin modelo', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    const no = { permiso: 0, version: `explicito-${VERSION_PERMISO_IA_CHAT}/app` };
    await e.permiso(u.id, no.permiso, no.version);
    await e.wa(PREGUNTA);
    expect(e.llamadas.length).toBeGreaterThan(0);
    expect(e.whatsapps).toHaveLength(1);
    expect(e.whatsapps[0]).toContain('avísale a tu conductor');
    expect(e.whatsapps[0]).not.toMatch(/permiso|inteligencia artificial|asistente virtual/i);
    expect(await e.guardado(u.id)).toEqual(no);
    // La misma persona, dentro de la app: su «no» vale.
    const antes = e.llamadas.length;
    const r = await e.chat(u.token, '¿Y con dos perros?', 'app');
    expect(e.llamadas).toHaveLength(antes);
    expect(r.permisoIa).toBe(false);
    expect(r.respuesta).toMatch(/una persona de nuestro equipo/i);
  });

  it('correo: con un «no» guardado también contesta el modelo, y en el chat de la web también; el «no» queda igual', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    const no = { permiso: 0, version: `explicito-${VERSION_PERMISO_IA_CHAT}/web` };
    await e.permiso(u.id, no.permiso, no.version);
    await e.correo(u.correo, PREGUNTA);
    expect(e.llamadas.length).toBeGreaterThan(0);
    expect(e.correos.some((c) => c.texto.includes('avísale a tu conductor'))).toBe(true);
    expect(await e.guardado(u.id)).toEqual(no);
    const antes = e.llamadas.length;
    const r = await e.chat(u.token, '¿Y con dos perros?', 'web', {
      avisoIa: `${VERSION_LINEA_IA}/web`,
    });
    expect(e.llamadas.length).toBeGreaterThan(antes);
    expect(r.respuesta).toContain('avísale a tu conductor');
    expect(await e.guardado(u.id)).toEqual(no);
  });

  it('el «no» del aviso de Driver: contesta el modelo por WhatsApp y por correo, no se cambia, y su chat de Driver sigue sin modelo', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    await e.m.DB.prepare(
      'INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version) VALUES (?, 0, ?)',
    )
      .bind(u.id, `${VERSION_AVISO_IA}/android/registro`)
      .run();
    await e.wa(PREGUNTA);
    const porWhatsapp = e.llamadas.length;
    expect(porWhatsapp).toBeGreaterThan(0);
    await e.correo(u.correo, PREGUNTA);
    const antes = e.llamadas.length;
    expect(antes).toBeGreaterThan(porWhatsapp);
    await e.chat(u.token, '¿Y con dos perros?', 'app');
    expect(e.llamadas).toHaveLength(antes);
    expect(await e.guardado(u.id)).toEqual({ permiso: null, version: null });
    expect(
      await e.m.DB.prepare('SELECT acepto FROM verificacion_permiso_ia WHERE conductor_id = ?')
        .bind(u.id)
        .first<number>('acepto'),
    ).toBe(0);
  });

  it('con un «no» guardado, quien pide una persona por WhatsApp o por correo pasa al equipo, sin modelo', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    await e.permiso(u.id, 0, `explicito-${VERSION_PERMISO_IA_CHAT}/web`);
    const casos = () =>
      e.m.DB.prepare(
        "SELECT COUNT(*) AS n FROM camila_casos WHERE motivo = 'pide_persona' AND estado = 'abierto'",
      ).first<number>('n');
    await e.wa('quiero hablar con una persona');
    expect(await casos()).toBe(1);
    await e.m.DB.prepare("UPDATE camila_casos SET estado = 'cerrado'").run();
    await e.correo(u.correo, 'quiero hablar con una persona');
    expect(await casos()).toBe(1);
    expect(e.llamadas).toHaveLength(0);
  });

  it('el tope del día alcanzado: sigue contestando sin IA y el equipo recibe el aviso una vez', async () => {
    const e = await escenario();
    await e.cuenta('cliente', 'Paula Persona');
    await e.m.DB.prepare(
      'INSERT INTO camila_gasto (dia, microdolares, llamadas) VALUES (?, 99000000, 1)',
    )
      .bind(hoy())
      .run();
    await e.wa('¿Cómo pido un viaje en moto?');
    await e.wa(PREGUNTA);
    expect(e.llamadas).toHaveLength(0);
    expect(e.whatsapps).toHaveLength(2);
    expect(e.correos.filter((c) => c.para === 'equipo@windoce.com')).toHaveLength(1);
  });

  it.each([
    ['nunca contestó', null, 1],
    ['con un «no» de la app, igual', 0, 1],
  ])('el caso que quedó abierto se retoma una sola vez: %s', async (_caso, valor, contestados) => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    if (valor === 0) await e.permiso(u.id, 0, `explicito-${VERSION_PERMISO_IA_CHAT}/app`);
    const p = `p-${u.id}`;
    const { results } = await e.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(u.id)
      .all<{ id: string }>();
    const id = results[0]?.id ?? p;
    await e.m.DB.prepare("UPDATE camila_personas SET canal_ultimo = 'whatsapp' WHERE id = ?")
      .bind(id)
      .run();
    await e.m.DB.prepare(
      "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) VALUES ('m1', ?, 'whatsapp', 'persona', ?, datetime('now', '-1 hours'))",
    )
      .bind(id, PREGUNTA)
      .run();
    await e.m.DB.prepare(
      "INSERT INTO camila_casos (id, persona_id, resumen, motivo, creado_en) VALUES ('k1', ?, 'pregunta', 'sin_permiso_ia', datetime('now', '-1 hours'))",
    )
      .bind(id)
      .run();
    const env = {
      ...META,
      CAMILA_RAFAGA_MS: '0',
      DB: e.m.DB,
      DEEPSEEK_API_KEY: 'llave-de-prueba',
      SITIO_URL: 'https://divoox.com',
    } as unknown as Parameters<typeof retomarCasosDeCamila>[0];
    expect(await retomarCasosDeCamila(env, e.m.DB)).toMatchObject({ revisados: 1, contestados });
    expect(e.whatsapps).toHaveLength(contestados);
    expect(e.llamadas.length > 0).toBe(contestados === 1);
    expect(await retomarCasosDeCamila(env, e.m.DB)).toMatchObject({ revisados: 0 });
    expect(e.whatsapps).toHaveLength(contestados);
  });
});

describe('C-CAMILA-IA-SIN-PREGUNTAR: lo de dentro de las apps no se mezcla', () => {
  const EN_LA_APP = 'SECRETO-DE-LA-APP mi clave del portón es azul';

  it.each([
    ['nunca contestó', null],
    ['dijo que no', 0],
  ])(
    'lo que escribió en la app sin su permiso (%s) no sale al proveedor desde WhatsApp ni desde el correo',
    async (_caso, valor) => {
      const e = await escenario();
      const u = await e.cuenta('repartidor', 'Marina Ejemplo');
      if (valor === 0) await e.permiso(u.id, 0, `explicito-${VERSION_PERMISO_IA_CHAT}/app`);
      await e.chat(u.token, EN_LA_APP, 'app');
      await e.m.DB.prepare('UPDATE camila_personas SET resumen = ? WHERE usuario_id = ?')
        .bind(EN_LA_APP, u.id)
        .run();
      expect(e.llamadas).toHaveLength(0);
      await e.wa(PREGUNTA);
      await e.correo(u.correo, PREGUNTA);
      expect(e.llamadas.length).toBeGreaterThan(1);
      expect(enviado(e.llamadas)).toContain('perro grande');
      expect(enviado(e.llamadas)).not.toContain('SECRETO-DE-LA-APP');
    },
  );

  /**
   * Todo lo que la persona dejó escrito dentro de la app, por cada puerta por la que podría llegar al
   * proveedor: el hilo, el resumen, un fallo ya reportado, uno a medias, la respuesta que lo repite y el
   * formulario terminado por WhatsApp. Cada texto lleva su marca.
   */
  const DE_LA_APP = /DE-LA-APP/;
  async function conRastroDeLaApp(e: Awaited<ReturnType<typeof escenario>>, usuarioId: string) {
    const id = await e.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(usuarioId)
      .first<string>('id');
    const mensaje = (m: string, canal: string, autor: string, texto: string, h: string | null) =>
      e.m.DB.prepare(
        "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, herramienta, creado_en) VALUES (?, ?, ?, ?, ?, ?, datetime('now', '-5 minutes'))",
      ).bind(m, id, canal, autor, texto, h);
    await e.m.DB.batch([
      mensaje('a1', 'app', 'persona', 'HILO-DE-LA-APP', null),
      mensaje('a2', 'app', 'camila', 'RESPUESTA-DE-LA-APP', null),
      mensaje('a3', 'whatsapp', 'camila', 'Quedó guardado: FICHA-DE-LA-APP', 'ficha_lista'),
      e.m.DB.prepare('UPDATE camila_personas SET resumen = ? WHERE id = ?').bind(
        'RESUMEN-DE-LA-APP',
        id,
      ),
      e.m.DB.prepare(
        "INSERT INTO camila_fallos (id, huella, codigo, tipo, titulo) VALUES ('f1', 'h1', 'F-UNO', 'otro', 'x')",
      ),
      e.m.DB.prepare(
        "INSERT INTO camila_reportes_fallo (id, persona_id, fallo_id, tipo, estado, inicial, resumen, creado_en, completo_en) VALUES ('r2', ?, 'f1', 'otro', 'completo', 'x', 'CASO-DE-LA-APP', datetime('now', '-5 minutes'), datetime('now', '-4 minutes'))",
      ).bind(id),
      e.m.DB.prepare(
        "INSERT INTO camila_reportes_fallo (id, persona_id, tipo, inicial, campos_json, captura_lectura, contexto_json, turnos, creado_en) VALUES ('r1', ?, 'otro', 'INICIAL-DE-LA-APP', ?, 'CAPTURA-DE-LA-APP', ?, 1, datetime('now', '-5 minutes'))",
      ).bind(
        id,
        JSON.stringify({
          que_paso: 'CAMPO-DE-LA-APP',
          entendido: 'ENTENDIDO-DE-LA-APP',
          ultimo: 'donde',
        }),
        JSON.stringify({ aparato: 'CONTEXTO-DE-LA-APP' }),
      ),
    ]);
  }
  /** El proveedor simulado pide todas las herramientas de lectura antes de contestar. */
  const conHerramientas = (llamadas: Parameters<LlamadaModelo>[1][]) => {
    const pedir = (...nombres: string[]) => ({
      partes: nombres.map((name) => ({ functionCall: { name, args: { tema: 'saldo' } } })),
      entrada: 1,
      salida: 1,
    });
    usarModeloCamila(async (_env, p) => {
      // Una copia: el cerebro sigue agregando turnos a la misma lista.
      llamadas.push(structuredClone(p));
      const vueltas = JSON.stringify(p.turnos).split('functionResponse').length - 1;
      if (!p.herramientas?.some((h) => h.name === 'buscar_respuesta') || vueltas >= 5)
        return { partes: [{ text: DEL_MODELO }], entrada: 1, salida: 1 };
      return vueltas === 0
        ? pedir('estado_cuenta', 'explicar_saldo', 'buscar_respuesta')
        : pedir('mi_equipo', 'mi_saldo_divoox');
    });
  };

  describe.each([
    ['nunca contestado', null],
    ['vencido por versión', 'vencido'],
    ['negado', 'no'],
    ['retirado', 'retiro'],
  ])('contenido completo de lo que se envía, con el permiso de la app %s', (_caso, permiso) => {
    async function preparar() {
      const e = await escenario();
      const u = await e.cuenta('repartidor', 'Marina Ejemplo');
      const contestar = (acepto: boolean) =>
        e.m.llamar(
          'POST',
          '/datos/camila/permiso-ia',
          { acepto, version: VERSION_PERMISO_IA_CHAT },
          u.token,
          { 'x-tumbite-app': 'repartidor/0.1.165' },
        );
      if (permiso === 'retiro') await contestar(true);
      await conRastroDeLaApp(e, u.id);
      await e.m.DB.prepare(
        "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) SELECT 'w0', id, 'whatsapp', 'persona', 'ANTES-POR-WHATSAPP', datetime('now', '-6 minutes') FROM camila_personas WHERE usuario_id = ?",
      )
        .bind(u.id)
        .run();
      if (permiso === 'vencido') await e.permiso(u.id, 1, 'explicito-2026-11-21');
      else if (permiso) await contestar(false);
      conHerramientas(e.llamadas);
      return { e, u };
    }
    /** Va su cuenta y lo que escribió por WhatsApp y correo; nunca nada de lo que dejó en la app. */
    const comprobar = (llamadas: Parameters<LlamadaModelo>[1][]) => {
      const todo = enviado(llamadas);
      expect(todo).not.toMatch(DE_LA_APP);
      expect(todo).toContain('perro grande');
      expect(todo).toContain('Ficha de la persona');
      expect(todo).toContain('Marina');
      expect(todo).toContain('functionResponse');
      expect(todo).toContain('ANTES-POR-WHATSAPP');
    };

    it('por WhatsApp', async () => {
      const { e } = await preparar();
      await e.wa(PREGUNTA);
      comprobar(e.llamadas);
    });

    it('por correo, con el reporte a medias de la app que sigue ahí y después otra pregunta', async () => {
      const { e, u } = await preparar();
      // Sigue con las preguntas del código y se cierra: el cierre repite lo de la app, y no sale.
      await e.correo(u.correo, 'En la pantalla de recargar');
      expect(e.llamadas).toHaveLength(0);
      expect(e.correos.some((c) => c.texto.includes('ENTENDIDO-DE-LA-APP'))).toBe(true);
      await e.correo(u.correo, PREGUNTA);
      comprobar(e.llamadas);
    });
  });

  describe.each([
    ['con un «no» guardado', 0],
    ['sin haber contestado nunca', null],
  ])('%s, lo de su cuenta lo contesta Camila con su cuenta delante', (_caso, valor) => {
    const conNo = async (rol: 'cliente' | 'repartidor', herramienta: string) => {
      const e = await escenario();
      const u = await e.cuenta(rol, 'Marina Ejemplo');
      if (valor === 0) await e.permiso(u.id, 0, `explicito-${VERSION_PERMISO_IA_CHAT}/app`);
      usarModeloCamila(async (_env, p) => {
        e.llamadas.push(structuredClone(p));
        const ya = JSON.stringify(p.turnos.at(-1)).includes('functionResponse');
        const parte = ya
          ? { text: DEL_MODELO }
          : { functionCall: { name: herramienta, args: { tema: 'retirar ganancias pago móvil' } } };
        return { partes: [parte], entrada: 1, salida: 1 };
      });
      return { e, u };
    };

    it.each([
      ['cliente', '¿Cuánto saldo tengo?', 'mi_saldo_divoox', /Saldo Divoox hoy/],
      ['repartidor', '¿Cuánto saldo tengo?', 'explicar_saldo', /billeteras|comisiones/i],
      ['repartidor', '¿Cuál es el estado de mi cuenta?', 'estado_cuenta', /servicios|activado/i],
      ['repartidor', '¿Cómo va mi equipo?', 'mi_equipo', /equipo/i],
      ['repartidor', '¿Cuándo puedo hacer mi retiro?', 'explicar_saldo', /./],
      ['repartidor', '¿Cómo retiro mis ganancias a mi pago móvil?', 'buscar_respuesta', /withdraw/],
      ['cliente', 'Quiero retirar lo que tengo ahí', 'mi_saldo_divoox', /Saldo Divoox hoy/],
    ] as const)(
      '%s: «%s» recibe respuesta por los dos canales, con el dato de SU cuenta',
      async (rol, q, herramienta, dato) => {
        const { e, u } = await conNo(rol, herramienta);
        for (const escribir of [() => e.wa(q), () => e.correo(u.correo, q)]) {
          e.llamadas.length = 0;
          await escribir();
          expect(e.llamadas).toHaveLength(2);
          expect(enviado(e.llamadas)).toContain('Marina');
          expect(JSON.stringify(e.llamadas[1]?.turnos.at(-1))).toMatch(dato);
        }
        expect(e.whatsapps).toHaveLength(1);
        expect(e.whatsapps[0]).toContain('avísale a tu conductor');
        expect(
          e.correos.filter(
            (c) => c.para === u.correo && c.texto.includes('avísale a tu conductor'),
          ),
        ).toHaveLength(1);
      },
    );

    it('en chino: también con su cuenta, y la respuesta del modelo se traduce', async () => {
      const { e } = await conNo('cliente', 'mi_saldo_divoox');
      await e.wa('我的账户 saldo balance 是多少？');
      expect(e.whatsapps).toHaveLength(1);
      expect(enviado(e.llamadas)).toMatch(/Balance today/);
      expect(e.llamadas.some((l) => (l.herramientas ?? []).length === 0)).toBe(true);
    });
  });

  describe.each([
    ['con un «no»', 0],
    ['sin haber contestado', null],
  ])('%s: su viaje, su documento y su estado los contesta el código', (_caso, valor) => {
    const conRol = async (rol: 'cliente' | 'repartidor') => {
      const e = await escenario();
      const u = await e.cuenta(rol, 'Marina Ejemplo');
      if (valor === 0) await e.permiso(u.id, 0, `explicito-${VERSION_PERMISO_IA_CHAT}/app`);
      return e;
    };

    it.each(['cliente', 'repartidor'] as const)(
      '%s: las frases conocidas ni siquiera le llegan',
      async (rol) => {
        const e = await conRol(rol);
        const alModelo: string[] = [];
        const sinEntender: string[] = [];
        for (const q of [
          '¿Dónde está mi conductor?',
          '¿Cómo va mi viaje?',
          '¿Dónde viene mi carrera?',
          'Where is my driver?',
          '¿Qué documento me falta?',
          '¿Qué documentos me pidieron de nuevo?',
          'What documents am I missing?',
          '¿Mi cuenta está activa?',
          '¿Está suspendida mi cuenta?',
          '¿Por qué me suspendieron?',
          '¿Por qué pausaron mi cuenta?',
          'Is my account paused?',
          'Why was my account suspended?',
        ]) {
          await e.m.DB.prepare(
            "UPDATE camila_mensajes SET creado_en = datetime('now', '-2 days')",
          ).run();
          await e.m.DB.prepare('DELETE FROM camila_reportes_fallo').run();
          const antes = e.llamadas.length;
          await e.wa(q);
          if (e.llamadas.length > antes) alModelo.push(q);
          if (/no te entendí|did not quite get/i.test(e.whatsapps.at(-1) ?? ''))
            sinEntender.push(q);
        }
        expect(alModelo).toEqual([]);
        expect(sinEntender).toEqual([]);
        expect(e.whatsapps).toHaveLength(13);
        expect(e.whatsapps[0]).toMatch(/No veo un viaje en curso|no veo un viaje en curso/);
      },
    );

    // Lo que ninguna lista de frases reconoce: el modelo solo dice DE QUÉ dato se trata.
    const FRASE = 'Oye, échame una mano con lo que hablamos ayer en la oficina';
    it.each([
      ['viaje', /no veo un viaje en curso/, 0],
      // Fuera de la lista no es un dato: se contesta como lo que Camila no supo (la primera vez, sin caso).
      ['saldo', /Te puedo ayudar con esto/, 0],
      ['otro', /Te puedo ayudar con esto/, 0],
      ['cuenta:clave_secreta', /Te puedo ayudar con esto/, 0],
    ])(
      'el modelo marca «%s»: contesta el código y el dato no vuelve al modelo',
      async (tema, dice, casos) => {
        const e = await conRol('cliente');
        usarModeloCamila(async (_env, p) => {
          e.llamadas.push(structuredClone(p));
          return {
            partes: [
              { text: 'dato_de_su_cuenta' },
              { functionCall: { name: 'dato_de_su_cuenta', args: { tema } } },
            ],
            entrada: 1,
            salida: 1,
          };
        });
        await e.wa(FRASE);
        expect(e.llamadas).toHaveLength(1);
        expect(e.whatsapps).toHaveLength(1);
        expect(e.whatsapps[0]).toMatch(dice);
        expect(e.whatsapps[0]).not.toMatch(/dato_de_su_cuenta|clave_secreta/);
        expect(
          await e.m.DB.prepare(
            "SELECT COUNT(*) AS n FROM camila_casos WHERE estado = 'abierto'",
          ).first<number>('n'),
        ).toBe(casos);
        // Un mensaje después, el dato tampoco sale con el historial.
        await e.wa(PREGUNTA);
        if (tema === 'viaje') {
          expect(enviado(e.llamadas)).toContain('[respuesta omitida]');
          expect(enviado(e.llamadas)).not.toContain('viaje en curso en tu cuenta');
        }
      },
    );

    it('la marca escrita como texto nunca se le enseña a la persona', async () => {
      const e = await conRol('cliente');
      usarModeloCamila(async (_env, p) => {
        e.llamadas.push(structuredClone(p));
        return { partes: [{ text: 'dato_de_su_cuenta: viaje' }], entrada: 1, salida: 1 };
      });
      await e.wa(FRASE);
      expect(e.whatsapps[0]).toMatch(/no veo un viaje en curso/);
    });

    const contesta = (e: Awaited<ReturnType<typeof escenario>>, parte: object) =>
      usarModeloCamila(async (_env, p) => {
        e.llamadas.push(structuredClone(p));
        return { partes: [parte as { text: string }], entrada: 1, salida: 1 };
      });
    const marca = (tema?: string) => ({
      functionCall: { name: 'dato_de_su_cuenta', args: tema ? { tema } : {} },
    });

    it.each([
      ['cuenta: viaje', /no veo un viaje en curso/],
      ['Voy a revisarlo.\n[cuenta:estado]', /Tu cuenta está activa/],
    ])('la señal corta escrita en su propio renglón tampoco se enseña: %s', async (texto, dice) => {
      const e = await conRol('cliente');
      contesta(e, { text: texto });
      await e.wa(FRASE);
      expect(e.whatsapps[0]).toMatch(dice);
      expect(e.whatsapps[0]).not.toMatch(/cuenta:/);
    });

    it.each([
      'Para crear tu cuenta: abre la app y toca Registrarme.',
      'Lo ves en tu cuenta: saldo, viajes y recibos están en el menú.',
      'Tu cuenta: estado y papeles se miran en Perfil.',
      'En el menú verás:\n- Cuenta: estado\n- Ayuda',
    ])('una respuesta normal con «cuenta:» se entrega y no abre un caso: %s', async (texto) => {
      const e = await conRol('cliente');
      contesta(e, { text: texto });
      await e.wa(FRASE);
      expect(e.whatsapps[0]).toContain(texto);
      expect(
        await e.m.DB.prepare('SELECT COUNT(*) AS n FROM camila_casos').first<number>('n'),
      ).toBe(0);
    });

    it('«me han…» solo es de su cuenta cuando pregunta si se la pausaron', async () => {
      const e = await conRol('cliente');
      await e.wa('Me han dicho que ustedes llevan mascotas, ¿es cierto?');
      expect(e.llamadas).toHaveLength(1);
      expect(e.whatsapps[0]).toContain('avísale a tu conductor');
      for (const q of [
        '¿Por qué me han suspendido?',
        '¿Me han bloqueado?',
        'Me suspendieron la cuenta',
      ]) {
        await e.m.DB.prepare(
          "UPDATE camila_mensajes SET creado_en = datetime('now', '-2 days')",
        ).run();
        await e.wa(q);
      }
      expect(e.llamadas).toHaveLength(1);
    });

    describe('por un correo sin confirmar', () => {
      const sinConfirmar = async () => {
        const e = await conRol('cliente');
        const u = await e.m.DB.prepare(
          "SELECT p.id, u.correo FROM camila_personas p JOIN usuarios u ON u.id = p.usuario_id WHERE u.nombre = 'Marina Ejemplo'",
        ).first<{ id: string; correo: string }>();
        await e.m.DB.batch([
          e.m.DB.prepare('UPDATE usuarios SET correo_confirmado_en = NULL WHERE correo = ?').bind(
            u!.correo,
          ),
          e.m.DB.prepare(
            "INSERT INTO camila_fallos (id, huella, codigo, tipo, titulo) VALUES ('f1', 'h1', 'F-UNO', 'otro', 'x')",
          ),
          e.m.DB.prepare(
            "INSERT INTO camila_reportes_fallo (id, persona_id, fallo_id, tipo, estado, inicial, resumen, creado_en, completo_en) VALUES ('r2', ?, 'f1', 'otro', 'completo', 'x', 'x', datetime('now', '-2 days'), datetime('now', '-2 days'))",
          ).bind(u!.id),
        ]);
        return { e, correo: u!.correo };
      };

      it('no recibe el número ni el estado de un caso (C-CAMILA-CORREO-HILO)', async () => {
        const { e, correo } = await sinConfirmar();
        contesta(e, marca('caso'));
        await e.correo(correo, FRASE);
        expect(e.llamadas[0]?.herramientas?.map((h) => h.name)).not.toContain('dato_de_su_cuenta');
        expect(enviado(e.correos)).not.toMatch(/F-UNO|equipo técnico lo está revisando/);
      });

      it.each([['viaje'], ['estado'], ['cuenta:clave_secreta'], [undefined]])(
        'aunque el modelo pida un dato (%s), no recibe nada de la cuenta',
        async (tema) => {
          const { e, correo } = await sinConfirmar();
          contesta(e, marca(tema));
          await e.correo(correo, FRASE);
          expect(e.correos.length).toBeGreaterThan(0);
          expect(enviado(e.correos)).not.toMatch(
            /clave_secreta|en curso en tu cuenta|Tu cuenta está activa/,
          );
          expect(enviado(e.llamadas)).not.toMatch(/en curso en tu cuenta|Tu cuenta está activa/);
        },
      );
    });

    it('en chino: el dato que marcó el modelo sale del código y no pasa por la traducción', async () => {
      const e = await conRol('cliente');
      usarModeloCamila(async (_env, p) => {
        e.llamadas.push(structuredClone(p));
        return {
          partes: [{ functionCall: { name: 'dato_de_su_cuenta', args: { tema: 'viaje' } } }],
          entrada: 1,
          salida: 1,
        };
      });
      await e.wa('请帮我看一下昨天说的那件事');
      expect(e.llamadas).toHaveLength(1);
      expect(e.whatsapps[0]).toMatch(/I do not see a ride in progress/);
    });
  });

  it('la ficha que se enlaza a su cuenta en ESE mensaje se atiende con ella aunque dijo que no en Driver, por WhatsApp y por correo', async () => {
    const porCanal = async (canal: 'wa' | 'correo') => {
      const e = await escenario();
      const buzon = 'zutano@ejemplo.com';
      const escribir = (t: string) => (canal === 'wa' ? e.wa(t) : e.correo(buzon, t));
      await escribir('Hola, quiero manejar con ustedes ZUTANO-SECRETO');
      const u = await e.m.cuenta('repartidor', 'Marina Ejemplo');
      await e.m.DB.prepare(
        'UPDATE usuarios SET correo = ?, correo_canonico = ?, telefono = ?, telefono_canonico = ?, telefono_verificado_en = CURRENT_TIMESTAMP WHERE id = ?',
      )
        .bind(buzon, buzon, `+${CELULAR}`, CELULAR, u.id)
        .run();
      await e.m.confirmarCorreo(u.id);
      await darPermisoIa(e.m.DB, u.id, false);
      await e.m.DB.prepare('DELETE FROM camila_personas WHERE usuario_id = ?').bind(u.id).run();
      const antes = e.llamadas.length;
      await escribir(PREGUNTA);
      const nuevas = e.llamadas.slice(antes);
      expect(nuevas).toHaveLength(1);
      expect(enviado(nuevas)).toContain('Ficha de la persona');
      expect(enviado(nuevas)).toContain('cuenta_verificada\\":true');
      expect(enviado(nuevas)).toContain('ZUTANO-SECRETO');
    };
    await porCanal('wa');
    await porCanal('correo');
  });

  it('por correo, una ficha suelta de una cuenta que tiene otra: el «no» de su cuenta no frena el correo', async () => {
    const e = await escenario();
    const buzon = 'zutano@ejemplo.com';
    await e.correo(buzon, 'Hola, quiero manejar con ustedes ZUTANO-SECRETO');
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    await e.m.DB.prepare('UPDATE usuarios SET correo = ?, correo_canonico = ? WHERE id = ?')
      .bind(buzon, buzon, u.id)
      .run();
    await darPermisoIa(e.m.DB, u.id, false);
    const antes = e.llamadas.length;
    await e.correo(buzon, PREGUNTA);
    expect(e.llamadas.length).toBe(antes + 1);
    // Lo que no ve es por seguridad, no por permiso: esa ficha no es la confirmada de la cuenta (C-CAMILA-CORREO-HILO).
    expect(enviado(e.llamadas.slice(antes))).not.toMatch(/ZUTANO-SECRETO|Marina/);
  });

  it('aceptó la línea de la web y dijo que no en Driver: por WhatsApp la conversación sigue entera', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    await darPermisoIa(e.m.DB, u.id, false);
    await e.permiso(u.id, 1, `${VERSION_LINEA_IA}/web`);
    await e.wa('ANTES-POR-WHATSAPP');
    const antes = e.llamadas.length;
    await e.wa(PREGUNTA);
    expect(e.llamadas.length).toBe(antes + 1);
    expect(enviado(e.llamadas.slice(antes))).toContain('ANTES-POR-WHATSAPP');
    expect(enviado(e.llamadas.slice(antes))).toContain('Marina');
  });

  it('con un «no», lo que escribió en la app hace un momento no se junta con su WhatsApp', async () => {
    const { e, u } = await cuentaCon(0, `explicito-${VERSION_PERMISO_IA_CHAT}/app`);
    await e.m.DB.prepare(
      "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto) SELECT 'app1', id, 'app', 'persona', 'RECIEN-EN-LA-APP' FROM camila_personas WHERE usuario_id = ?",
    )
      .bind(u.id)
      .run();
    await e.wa(PREGUNTA);
    expect(e.llamadas).toHaveLength(1);
    expect(enviado(e.llamadas)).toContain('perro grande');
    expect(enviado(e.llamadas)).not.toContain('RECIEN-EN-LA-APP');
  });

  describe.each([
    ['con el permiso del chat', 'cliente'],
    ['Driver, con el interruptor de Perfil', 'repartidor'],
  ] as const)('retira su permiso en la app de iPhone (%s)', (_caso, rol) => {
    /** Dio el permiso en la app, escribió por los tres canales y Camila guardó su resumen. */
    const conPermiso = async (extra: Record<string, string> = {}) => {
      const e = await escenario(extra);
      const u = await e.cuenta(rol, 'Marina Ejemplo');
      const enLaApp = (ruta: string, cuerpo: object) =>
        e.m.crudo(ruta, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${u.token}`,
            'x-tumbite-app': `${rol}/0.1.174 ios`,
          },
          body: JSON.stringify(cuerpo),
        });
      const contesta = async (acepto: boolean) => {
        const r =
          rol === 'cliente'
            ? await enLaApp('/datos/camila/permiso-ia', {
                acepto,
                version: VERSION_PERMISO_IA_CHAT,
              })
            : await enLaApp('/datos/conductor/aviso-ia', {
                acepto,
                plataforma: 'ios',
                desde: 'perfil',
                aviso: VERSION_AVISO_IA,
              });
        expect(r.status).toBe(200);
      };
      await contesta(true);
      await enLaApp('/datos/camila/mensaje', {
        texto: `${PREGUNTA} ANTES-EN-LA-APP`,
        canal: 'app',
      });
      await e.wa(`${PREGUNTA} ANTES-POR-WHATSAPP`);
      await e.m.DB.prepare(
        "UPDATE camila_personas SET resumen = 'RESUMEN-DE-ANTES' WHERE usuario_id = ?",
      )
        .bind(u.id)
        .run();
      // Hace un rato: no son parte de la ráfaga de ahora.
      await e.m.DB.prepare(
        "UPDATE camila_mensajes SET creado_en = datetime('now', '-10 minutes')",
      ).run();
      // Con el permiso sí salían: así se ve que lo que los corta es el retiro.
      expect(enviado(e.llamadas)).toMatch(/Marina/);
      expect(enviado(e.llamadas)).toContain('ANTES-EN-LA-APP');
      e.llamadas.length = 0;
      return { e, u, enLaApp, contesta };
    };
    /** Lo de la app deja de salir; lo de WhatsApp y su cuenta, no. */
    const DE_AHI = /EN-LA-APP|RESUMEN-DE-ANTES/;

    it('lo siguiente que escribe en la app no va al proveedor, ni desde ahí ni desde WhatsApp o correo; su cuenta sigue atendida', async () => {
      const { e, u, enLaApp, contesta } = await conPermiso();
      await contesta(false);
      await enLaApp('/datos/camila/mensaje', {
        texto: `${PREGUNTA} DESPUES-EN-LA-APP`,
        canal: 'app',
      });
      expect(e.llamadas).toHaveLength(0);
      await e.wa(PREGUNTA);
      await e.correo(u.correo, PREGUNTA);
      expect(e.llamadas).toHaveLength(2);
      expect(e.llamadas.every((l) => enviado([l]).includes('Marina'))).toBe(true);
      expect(enviado(e.llamadas)).toContain('ANTES-POR-WHATSAPP');
      expect(enviado(e.llamadas)).not.toMatch(DE_AHI);
    });

    it('un WhatsApp que ya esperaba su turno (ráfaga) sale con el permiso de ahora', async () => {
      const { e, contesta } = await conPermiso({ CAMILA_RAFAGA_MS: '400' });
      const enCola = e.wa(PREGUNTA);
      await new Promise((r) => setTimeout(r, 100));
      await contesta(false);
      await enCola;
      expect(e.llamadas).toHaveLength(1);
      expect(enviado(e.llamadas)).toContain('Marina');
      expect(enviado(e.llamadas)).not.toMatch(DE_AHI);
    });

    it('un caso que esperaba la retoma se contesta, sin lo de la app', async () => {
      const { e, u, contesta } = await conPermiso();
      await e.m.DB.prepare(
        "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto) SELECT 'cola1', id, 'whatsapp', 'persona', ? FROM camila_personas WHERE usuario_id = ?",
      )
        .bind(PREGUNTA, u.id)
        .run();
      await e.m.DB.prepare(
        "INSERT INTO camila_casos (id, persona_id, resumen, motivo) SELECT 'k9', id, 'pregunta', 'no_supo' FROM camila_personas WHERE usuario_id = ?",
      )
        .bind(u.id)
        .run();
      await contesta(false);
      const env = {
        ...META,
        CAMILA_RAFAGA_MS: '0',
        DB: e.m.DB,
        DEEPSEEK_API_KEY: 'llave-de-prueba',
        SITIO_URL: 'https://divoox.com',
      } as unknown as Parameters<typeof retomarCasosDeCamila>[0];
      expect(await retomarCasosDeCamila(env, e.m.DB)).toMatchObject({
        revisados: 1,
        contestados: 1,
      });
      expect(enviado(e.llamadas)).toContain('ANTES-POR-WHATSAPP');
      expect(enviado(e.llamadas)).not.toMatch(DE_AHI);
    });
  });

  const cuentaCon = async (valor: number | null, version: string | null) => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Marina Ejemplo');
    if (valor !== null) await e.permiso(u.id, valor, version);
    return { e, u };
  };
  const conNo = () => cuentaCon(0, `explicito-${VERSION_PERMISO_IA_CHAT}/app`);

  it('con un «no», un reporte de fallo por correo también lo lleva el modelo', async () => {
    const { e, u } = await conNo();
    await e.correo(u.correo, 'La app se cierra sola cuando abro el mapa');
    await e.correo(u.correo, 'En la pantalla de pedir');
    expect(
      e.correos.filter(
        (c) => c.para === u.correo && c.texto.includes('del equipo de soporte de Divoox'),
      ),
    ).toHaveLength(2);
    expect(e.llamadas.length).toBeGreaterThan(1);
    expect(enviado(e.llamadas)).toContain('se cierra sola');
  });

  it('con un «no», dos preguntas seguidas: la segunda lleva la primera', async () => {
    const { e } = await conNo();
    await e.wa(`${PREGUNTA} PRIMERA-PREGUNTA`);
    const antes = e.llamadas.length;
    await e.wa('¿Y puedo llevar una planta alta en el asiento?');
    expect(e.llamadas.length).toBeGreaterThan(antes);
    expect(enviado(e.llamadas.slice(antes))).toContain('planta alta');
    expect(enviado(e.llamadas.slice(antes))).toContain('PRIMERA-PREGUNTA');
    expect(enviado(e.llamadas.slice(antes))).toContain('avísale');
  });

  it('nunca contestó: la conversación sigue entera, menos el dato que escribió el código', async () => {
    const { e, u } = await cuentaCon(null, null);
    await e.wa('hola');
    await e.wa(`${PREGUNTA} PRIMERA-PREGUNTA`);
    await e.wa('¿Cómo va mi viaje?');
    expect(e.whatsapps.at(-1)).toMatch(/no veo un viaje en curso/);
    await e.m.DB.prepare(
      "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto) SELECT 'eq', id, 'whatsapp', 'equipo', 'NOTA-DEL-EQUIPO' FROM camila_personas WHERE usuario_id = ?",
    )
      .bind(u.id)
      .run();
    const antes = e.llamadas.length;
    await e.wa('¿Y con eso alcanza para la bicicleta plegable?');
    const ultima = enviado(e.llamadas.slice(antes));
    expect(ultima).toContain('PRIMERA-PREGUNTA');
    expect(ultima).toContain('avísale a tu conductor');
    expect(ultima).toContain('¿En qué te puedo ayudar?');
    expect(ultima).toContain('[respuesta omitida]');
    expect(ultima).toContain('NOTA-DEL-EQUIPO');
    expect(ultima).toContain('Marina');
    expect(ultima).not.toContain('viaje en curso en tu cuenta');
  });

  it('por WhatsApp va lo mismo con un «sí» de la web, con uno de la app, con un «no» y sin contestar', async () => {
    for (const [valor, version] of [
      [1, `${VERSION_LINEA_IA}/web`],
      [1, `explicito-${VERSION_PERMISO_IA_CHAT}/app`],
      [0, `explicito-${VERSION_PERMISO_IA_CHAT}/app`],
      [null, null],
    ] as const) {
      const { e } = await cuentaCon(valor, version);
      conHerramientas(e.llamadas);
      await e.wa(PREGUNTA);
      expect(enviado(e.llamadas)).toMatch(/Marina/);
      expect(enviado(e.llamadas)).toMatch(/pais[^a-z]+VE/);
      expect(enviado(e.llamadas)).toContain('functionResponse');
    }
  });

  it('nunca contestó: el reporte de fallo por correo lo lleva el modelo, que ya sabe quién es', async () => {
    const { e, u } = await cuentaCon(null, null);
    await e.correo(u.correo, 'La app se cierra sola cuando abro el mapa');
    await e.correo(u.correo, 'En la pantalla de pedir');
    expect(e.llamadas.length).toBeGreaterThan(1);
    expect(enviado(e.llamadas)).toContain('se cierra sola');
    expect(enviado(e.llamadas)).toContain('Marina');
    // La pregunta que hizo Camila en el reporte sí va: «En la pantalla de pedir» le contesta a ella.
    expect(enviado(e.llamadas.slice(-1))).toMatch(/quien[^a-z]+camila[^a-z]+texto[^a-z]+(?!\[)/);
    expect(enviado(e.llamadas.slice(-1))).not.toContain('[respuesta omitida]');
  });

  it('nunca contestó: si el modelo no sabe, pide otra forma y a la segunda pasa al equipo', async () => {
    const { e } = await cuentaCon(null, null);
    usarModeloCamila(async (_env, p) => {
      e.llamadas.push(structuredClone(p));
      return {
        partes: [{ functionCall: { name: 'no_se', args: { pregunta: 'x' } } }],
        entrada: 1,
        salida: 1,
      };
    });
    await e.wa(PREGUNTA);
    await e.wa(`${PREGUNTA} Es urgente`);
    expect(e.whatsapps[0]).toMatch(/¿Cuál necesitas\?/);
    expect(e.whatsapps[1]).toMatch(/lo vea alguien del equipo/);
  });

  it('«quiero hablar con una persona» vale también mientras se piden sus documentos o en un formulario', async () => {
    const e = await escenario();
    await e.cuenta('repartidor', 'Marina Ejemplo');
    await e.wa('quiero mandar mi cedula');
    expect(e.whatsapps.at(-1)).toMatch(/Mándame por aquí/);
    await e.wa('quiero hablar con una persona');
    expect(e.whatsapps.at(-1)).toMatch(/le pasé tu conversación a una persona/);
    expect(
      await e.m.DB.prepare(
        "SELECT COUNT(*) AS n FROM camila_casos WHERE motivo = 'pide_persona' AND estado = 'abierto'",
      ).first<number>('n'),
    ).toBe(1);
    expect(e.llamadas).toHaveLength(0);
  });

  it('en el chat de la web, un fallo contado por correo sí lleva de qué trata: consta que nació en un canal permitido', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    const id = await e.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(u.id)
      .first<string>('id');
    await e.m.DB.batch([
      e.m.DB.prepare(
        "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) VALUES ('c1', ?, 'correo', 'persona', 'no carga', datetime('now', '-1 hours'))",
      ).bind(id),
      e.m.DB.prepare(
        "INSERT INTO camila_fallos (id, huella, codigo, tipo, titulo) VALUES ('f1', 'h1', 'F-UNO', 'otro', 'x')",
      ),
      e.m.DB.prepare(
        "INSERT INTO camila_reportes_fallo (id, persona_id, fallo_id, tipo, estado, inicial, resumen, creado_en, completo_en) VALUES ('r2', ?, 'f1', 'otro', 'completo', 'x', 'CONTADO-POR-CORREO', datetime('now', '-1 hours'), datetime('now', '-1 hours'))",
      ).bind(id),
    ]);
    await e.chat(u.token, PREGUNTA, 'web', { avisoIa: `${VERSION_LINEA_IA}/web` });
    expect(enviado(e.llamadas)).toContain('CONTADO-POR-CORREO');
  });

  it.each(['iPhone; CPU iPhone OS 18_0', 'iPad; CPU OS 18_0', 'Macintosh; Intel Mac OS X 10_15_7'])(
    'la página abierta dentro de la app (%s) sin su «sí»: ninguna llamada, y lo escrito ahí no sale después',
    async (equipo) => {
      for (const valor of [null, 0]) {
        const e = await escenario();
        const u = await e.cuenta('cliente', 'Paula Persona');
        if (valor === 0) await e.permiso(u.id, 0, `explicito-${VERSION_PERMISO_IA_CHAT}/app`);
        const r = await e.m.crudo('/datos/camila/mensaje', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${u.token}`,
            'user-agent': `Mozilla/5.0 (${equipo}) DivooxApp`,
          },
          body: JSON.stringify({
            texto: 'No me carga la app, PAGINA-DE-LA-APP',
            canal: 'web',
            avisoIa: `${VERSION_LINEA_IA}/web`,
          }),
        });
        expect(r.status).toBe(200);
        expect(e.llamadas).toHaveLength(0);
        await e.wa(PREGUNTA);
        await e.correo(u.correo, PREGUNTA);
        expect(e.llamadas.length).toBeGreaterThan(1);
        expect(enviado(e.llamadas)).not.toMatch(DE_LA_APP);
      }
    },
  );

  it('tampoco sale al juntar mensajes seguidos ni al retomar un caso', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    const id = await e.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
      .bind(u.id)
      .first<string>('id');
    const enLaApp = (m: string, hace: string) =>
      e.m.DB.prepare(
        "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) VALUES (?, ?, 'app', 'persona', ?, datetime('now', ?))",
      )
        .bind(m, id, EN_LA_APP, hace)
        .run();
    // Dos mensajes seguidos: uno en la app y otro por WhatsApp.
    await enLaApp('a1', '-1 minutes');
    await e.wa(PREGUNTA);
    expect(e.llamadas.length).toBeGreaterThan(0);
    // Y una repregunta corta después de haber escrito en la app.
    await enLaApp('a2', '-20 seconds');
    await e.wa('¿y eso?');
    expect(enviado(e.llamadas)).not.toContain('SECRETO-DE-LA-APP');
    // Un caso viejo con lo de la app y lo de WhatsApp.
    await e.m.DB.batch([
      e.m.DB.prepare('DELETE FROM camila_mensajes WHERE persona_id = ?').bind(id),
      e.m.DB.prepare("UPDATE camila_personas SET canal_ultimo = 'whatsapp' WHERE id = ?").bind(id),
      e.m.DB.prepare(
        "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) VALUES ('w1', ?, 'whatsapp', 'persona', ?, datetime('now', '-1 hours'))",
      ).bind(id, PREGUNTA),
      e.m.DB.prepare(
        "INSERT INTO camila_casos (id, persona_id, resumen, motivo, creado_en) VALUES ('k9', ?, 'pregunta', 'no_supo', datetime('now', '-1 hours'))",
      ).bind(id),
    ]);
    await enLaApp('a3', '-59 minutes');
    const antes = e.llamadas.length;
    await retomarCasosDeCamila(
      {
        ...META,
        CAMILA_RAFAGA_MS: '0',
        DB: e.m.DB,
        DEEPSEEK_API_KEY: 'llave-de-prueba',
        SITIO_URL: 'https://divoox.com',
      } as unknown as Parameters<typeof retomarCasosDeCamila>[0],
      e.m.DB,
    );
    expect(e.llamadas.length).toBeGreaterThan(antes);
    expect(enviado(e.llamadas)).not.toContain('SECRETO-DE-LA-APP');
  });

  it.each([
    ['el caso es de WhatsApp', 'whatsapp'],
    ['el caso es de la web', 'web'],
  ])(
    'al retomar, sin permiso de la app, va lo de la web y lo de WhatsApp: %s',
    async (_c, ultimo) => {
      const e = await escenario();
      const u = await e.cuenta('cliente', 'Marina Ejemplo');
      await e.permiso(u.id, 1, `${VERSION_LINEA_IA}/web`);
      const id = await e.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
        .bind(u.id)
        .first<string>('id');
      const mensaje = (m: string, canal: string, texto: string, hace: string) =>
        e.m.DB.prepare(
          "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) VALUES (?, ?, ?, 'persona', ?, datetime('now', ?))",
        ).bind(m, id, canal, texto, hace);
      await e.m.DB.batch([
        e.m.DB.prepare('UPDATE camila_personas SET canal_ultimo = ? WHERE id = ?').bind(ultimo, id),
        mensaje('t1', 'web', `${PREGUNTA} ESCRITO-EN-LA-WEB`, '-59 minutes'),
        mensaje('t2', 'whatsapp', `${PREGUNTA} POR-WHATSAPP`, '-58 minutes'),
        // Lo que Camila dijo al pasar el caso queda de último: el texto retomado va como mensaje aparte.
        e.m.DB.prepare(
          "INSERT INTO camila_mensajes (id, persona_id, canal, autor, texto, creado_en) VALUES ('t3', ?, ?, 'camila', 'Se lo paso al equipo.', datetime('now', '-57 minutes'))",
        ).bind(id, ultimo),
        e.m.DB.prepare(
          "INSERT INTO camila_casos (id, persona_id, resumen, motivo, creado_en) VALUES ('k9', ?, 'pregunta', 'no_supo', datetime('now', '-1 hours'))",
        ).bind(id),
      ]);
      const env = {
        ...META,
        CAMILA_RAFAGA_MS: '0',
        DB: e.m.DB,
        DEEPSEEK_API_KEY: 'llave-de-prueba',
        SITIO_URL: 'https://divoox.com',
      } as unknown as Parameters<typeof retomarCasosDeCamila>[0];
      expect(await retomarCasosDeCamila(env, e.m.DB)).toMatchObject({ revisados: 1 });
      expect(e.llamadas).toHaveLength(1);
      expect(enviado(e.llamadas)).toContain('POR-WHATSAPP');
      expect(enviado(e.llamadas)).toContain('ESCRITO-EN-LA-WEB');
    },
  );

  it('el «no» de un visitante de la web va con él al confirmar su correo: vale solo dentro de las apps', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    await e.m.DB.prepare(
      "INSERT INTO camila_personas (id, visitante_hash, permiso_ia, permiso_ia_version) VALUES ('anon', 'h', 0, ?)",
    )
      .bind(`explicito-${VERSION_PERMISO_IA_CHAT}/web`)
      .run();
    const anonima = (await personaPorId(e.m.DB, 'anon'))!;
    expect(Number((await unirConCorreo(e.m.DB, anonima, u.correo)).permiso_ia)).toBe(0);
    await e.chat(u.token, PREGUNTA, 'app');
    expect(e.llamadas).toHaveLength(0);
    await e.chat(u.token, PREGUNTA, 'web', { avisoIa: `${VERSION_LINEA_IA}/web` });
    expect(e.llamadas.length).toBeGreaterThan(0);
    // El modelo de prueba dice siempre lo mismo, y por WhatsApp no se repite un texto dicho hace un momento.
    await e.m.DB.prepare(
      "UPDATE camila_mensajes SET creado_en = datetime('now', '-1 hours')",
    ).run();
    await e.wa('¿Y con un gato en su jaula?');
    expect(e.whatsapps).toHaveLength(1);
    expect((await e.guardado(u.id))?.permiso).toBe(0);
  });

  it('un «sí» de la web (la línea o el explícito) no abre la IA en el chat de Driver', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    await e.permiso(u.id, 1, `${VERSION_LINEA_IA}/web`);
    const r = await e.chat(u.token, PREGUNTA, 'app');
    expect(e.llamadas).toHaveLength(0);
    expect(r.respuesta).toMatch(/una persona de nuestro equipo/i);
    // Lo que una página vieja de la web todavía mande no se guarda: ahí no hay permiso que dar.
    await e.permiso(u.id, null, null);
    await e.m.llamar(
      'POST',
      '/datos/camila/permiso-ia',
      { acepto: true, version: VERSION_PERMISO_IA_CHAT },
      u.token,
    );
    expect(await e.guardado(u.id)).toEqual({ permiso: null, version: null });
    await e.chat(u.token, 'Otra pregunta distinta', 'app');
    // Una app que dijera «web» en el mensaje sigue siendo la app.
    await e.m.crudo('/datos/camila/mensaje', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${u.token}`,
        'x-tumbite-app': 'repartidor/0.1.165',
      },
      body: JSON.stringify({ texto: 'Y otra más', canal: 'web' }),
    });
    expect(e.llamadas).toHaveLength(0);
  });

  it('el chat de una página abierta dentro del iPhone pide el permiso de la app; en Android vale la línea', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    const desde = (agente: string, texto: string) =>
      e.m.crudo('/datos/camila/mensaje', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${u.token}`,
          'user-agent': agente,
        },
        body: JSON.stringify({ texto, canal: 'web', avisoIa: `${VERSION_LINEA_IA}/web` }),
      });
    for (const equipo of ['iPhone; CPU iPhone OS 18_0', 'Macintosh; Intel Mac OS X 10_15_7'])
      expect((await desde(`Mozilla/5.0 (${equipo}) DivooxApp`, PREGUNTA)).status).toBe(200);
    expect(e.llamadas).toHaveLength(0);
    expect(await e.guardado(u.id)).toEqual({ permiso: null, version: null });
    await desde('Mozilla/5.0 (Linux; Android 15) DivooxApp', '¿Y con dos perros?');
    expect(e.llamadas.length).toBeGreaterThan(0);
  });

  it('el permiso dado en la app y el aviso de Driver siguen abriendo el chat de Driver', async () => {
    const e = await escenario();
    const u = await e.cuenta('repartidor', 'Marina Ejemplo');
    await e.m.crudo('/datos/camila/permiso-ia', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${u.token}`,
        'x-tumbite-app': 'repartidor/0.1.165',
      },
      body: JSON.stringify({ acepto: true, version: VERSION_PERMISO_IA_CHAT }),
    });
    await e.chat(u.token, PREGUNTA, 'app');
    const conExplicito = e.llamadas.length;
    expect(conExplicito).toBeGreaterThan(0);
    // Con la línea de la web guardada, vale el aviso de Driver.
    await e.permiso(u.id, 1, `${VERSION_LINEA_IA}/web`);
    await e.m.DB.prepare(
      'INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version) VALUES (?, 1, ?)',
    )
      .bind(u.id, `${VERSION_AVISO_IA}/android/registro`)
      .run();
    await e.chat(u.token, '¿Y con dos perros?', 'app');
    expect(e.llamadas.length).toBeGreaterThan(conExplicito);
  });

  it('un «sí» de la web no abre la IA en un caso abierto desde la app; en uno de la web, sí', async () => {
    const e = await escenario();
    const u = await e.cuenta('cliente', 'Paula Persona');
    await e.permiso(u.id, 1, `${VERSION_LINEA_IA}/web`);
    const texto = 'Buenas, vendo empanadas en el centro, me interesa lo de ustedes';
    const caso = (app: boolean) =>
      e.m.crudo('/datos/quejas', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${u.token}`,
          ...(app ? { 'x-tumbite-app': 'cliente/0.1.104' } : {}),
        },
        body: JSON.stringify({ texto }),
      });
    expect((await caso(true)).status).toBe(201);
    expect(e.llamadas).toHaveLength(0);
    expect((await caso(false)).status).toBe(201);
    expect(e.llamadas).toHaveLength(1);
  });
});
