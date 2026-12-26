import { afterEach, describe, expect, it } from 'vitest';
import { usarTransporteCorreo } from '../correo';
import type { Env } from '../env';
import { mundo } from '../pruebas/ayuda';
import { PUEDES_RESPONDER_ZH } from './canales';
import {
  SISTEMA_AL_CHINO,
  SISTEMA_AL_ESPANOL,
  SISTEMA_AL_INGLES,
  cuidarTono,
  idiomaDeLaRespuesta,
  instrucciones,
} from './cerebro';
import { idiomaDelTexto } from './correoEntrante';
import {
  COLUMNA_CORREO_EMPRESA,
  CONOCIMIENTO_FLEX,
  empresaFlexDe,
  esTemaFlex,
  marcaFlex,
  olvidarColumnaEmpresa,
} from './flex';
import { FIRMA_ZH, diceSerHumana, preguntaSiEsHumana } from './identidad';
import { esChino, idiomaDelMensaje } from './idioma';
import { abrirCaso } from './herramientas';
import { AJUSTES_CAMILA_INICIALES, personaDeCorreo } from './memoria';
import { type LlamadaModelo, hoy, usarModeloCamila } from './modelo';

/**
 * C-CAMILA-CHINO y C-CAMILA-FLEX (22 dic 2026, Gerencia por orden de Richard: la importadora Somos
 * China escribe a soporte en chino, inglés o español, y Camila tiene que contestarle sola, en el mismo
 * hilo, sabiendo Divoox Flex; lo que no resuelva va al equipo marcado «<Empresa> / Flex»).
 * Todo con correo y modelo simulados: ninguna prueba manda un correo ni llama a un modelo de verdad.
 */
const SECRETO = 's'.repeat(48);
const HILO_URL = 'https://hilo.ejemplo.com';
const RESPUESTA_ZH =
  '您好！要打印标签，请在面板中打开「Shipments」，选择包裹，然后点击「4×6 thermal PDF」。';
const VERDAD_ZH = '说实话：我是 Divoox 的虚拟助手，不是真人。';

afterEach(() => {
  usarModeloCamila(null);
  usarTransporteCorreo(null);
  olvidarColumnaEmpresa();
});

/** Una empresa Flex con su dueño (cuenta con otro correo), como la crea el equipo. */
async function empresaConDueno(db: D1Database, nombre: string, correoDueno: string) {
  const uid = `u-${Math.random().toString(36).slice(2)}`;
  const eid = `e-${Math.random().toString(36).slice(2)}`;
  await db.batch([
    db
      .prepare(
        "INSERT INTO usuarios (id, correo, nombre, rol, clave_hash) VALUES (?, ?, 'Dueño', 'cliente', 'x')",
      )
      .bind(uid, correoDueno),
    db
      .prepare(
        "INSERT INTO empresas (id, nombre, pais, moneda, dueno_id) VALUES (?, ?, 'VE', 'USD', ?)",
      )
      .bind(eid, nombre, uid),
    db
      .prepare("INSERT INTO empresa_miembros (empresa_id, usuario_id, rol) VALUES (?, ?, 'dueno')")
      .bind(eid, uid),
  ]);
  return { uid, eid };
}

function escenario(responder?: LlamadaModelo) {
  const enviados: { para: string; texto: string }[] = [];
  usarTransporteCorreo(
    async (u, init) => {
      const b = JSON.parse(String(init.body)) as {
        para?: string;
        texto?: string;
        to?: { address: string }[];
        text?: string;
      };
      if (u.startsWith(HILO_URL)) enviados.push({ para: b.para!, texto: b.texto! });
      else enviados.push({ para: b.to![0]!.address, texto: b.text! });
      return new Response(JSON.stringify({ success: true, ok: true, message_id: 'm1', id: 'h1' }));
    },
    { omitirDePrueba: false },
  );
  const llamadas: Parameters<LlamadaModelo>[1][] = [];
  usarModeloCamila(async (env, p) => {
    llamadas.push(p);
    if (responder) return responder(env, p);
    // Lo fijo que se pasa al chino vuelve en chino; lo demás, la respuesta del modelo en chino.
    if (p.sistema === SISTEMA_AL_CHINO)
      return { partes: [{ text: VERDAD_ZH }], entrada: 300, salida: 80 };
    return { partes: [{ text: RESPUESTA_ZH }], entrada: 900, salida: 200 };
  });
  const m = mundo({
    YAD_TOKEN: 'tok_prueba',
    ADMIN_CORREOS: 'equipo@windoce.com',
    DEEPSEEK_API_KEY: 'llave-de-prueba-de-gemini-1234',
    GERENTE_SECRETO: SECRETO,
    SITIO_URL: 'https://divoox.com',
    CORREO_HILO_URL: HILO_URL,
    CAMILA_FALLOS_TOKEN: 'f'.repeat(40),
  });
  let n = 0;
  const llega = async (correo: Record<string, unknown>) => {
    n++;
    const res = await m.crudo('/datos/gerente/camila/correo', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${SECRETO}`,
        'content-type': 'application/json',
        'cf-connecting-ip': `10.8.${Math.floor(Math.random() * 250)}.${n}`,
      },
      body: JSON.stringify({
        asunto: 'Re: Bienvenido a Divoox Flex',
        messageId: `<zh-${n}-${Math.random().toString(36).slice(2)}@buzon.test>`,
        autenticado: true,
        ...correo,
      }),
    });
    return {
      estado: res.status,
      datos: (await res.json().catch(() => ({}))) as { atendido?: boolean; persona?: string },
    };
  };
  return { m, enviados, llamadas, llega };
}

describe('C-CAMILA-CHINO: un mensaje en chino se contesta en chino', () => {
  it('reconoce el chino, también con palabras sueltas en inglés, y no lo confunde con un «Divoox» suelto', () => {
    expect(idiomaDelMensaje('你好，我想问一下标签怎么打印？')).toBe('zh');
    expect(idiomaDelMensaje('Divoox Flex 的清单怎么上传？')).toBe('zh');
    expect(idiomaDelTexto('请问包裹到了吗')).toBe('zh');
    expect(esChino('Hola, ¿cómo imprimo las etiquetas?')).toBe(false);
    expect(esChino('How do I print the labels? 谢谢')).toBe(false);
    // Lo de antes no cambia.
    expect(idiomaDelMensaje('¿Cómo imprimo las etiquetas?')).toBe('es');
    expect(idiomaDelMensaje('How do I print the labels?')).toBe('en');
  });

  it('por correo: el modelo recibe la orden de contestar en chino, la respuesta sale en el hilo con la firma y el pie en chino', async () => {
    const e = escenario();
    const r = await e.llega({
      de: 'contacto@importadora.test',
      nombre: 'Importadora',
      texto: '你好，请问怎么打印包裹的标签？',
    });
    expect(r.estado).toBe(200);
    expect(r.datos.atendido).toBe(true);
    const pedido = e.llamadas.find((p) => p.sistema !== SISTEMA_AL_CHINO)!;
    expect(pedido.sistema).toMatch(/chino simplificado \(简体中文\)/);
    // Es una pregunta de Flex: Camila recibe lo que sabe de Flex.
    expect(pedido.sistema).toContain(CONOCIMIENTO_FLEX.trim());
    expect(e.enviados).toHaveLength(1);
    const salida = e.enviados[0]!;
    expect(salida.para).toBe('contacto@importadora.test');
    expect(salida.texto).toContain(RESPUESTA_ZH);
    expect(salida.texto).toContain(FIRMA_ZH);
    expect(salida.texto.trim().endsWith(PUEDES_RESPONDER_ZH)).toBe(true);
    expect(salida.texto).not.toMatch(/del equipo de soporte de Divoox|asistente virtual|虚拟助手/);
    const persona = await e.m.DB.prepare('SELECT idioma FROM camila_personas WHERE id = ?')
      .bind(r.datos.persona!)
      .first<{ idioma: string }>();
    expect(persona?.idioma).toBe('zh');
  });

  it('si el modelo contesta en español a un correo en chino (el hilo de antes iba en español), la respuesta se pasa al chino antes de salir', async () => {
    const ESPANOL =
      'Ya quedó abierto el caso para que el equipo les responda por este mismo correo.';
    const TRADUCIDA = '我们已经为您开好了工单，团队会通过这封邮件回复您。';
    const e = escenario(async (_env, p) =>
      p.sistema === SISTEMA_AL_CHINO
        ? { partes: [{ text: TRADUCIDA }], entrada: 300, salida: 80 }
        : { partes: [{ text: ESPANOL }], entrada: 900, salida: 200 },
    );
    const r = await e.llega({
      de: 'contacto@importadora.test',
      nombre: 'Importadora',
      texto: '您好，我们有一批货在海关被扣了三天，需要你们团队帮忙跟进。',
    });
    expect(r.estado).toBe(200);
    const pedido = e.llamadas.find((p) => p.sistema !== SISTEMA_AL_CHINO)!;
    expect(pedido.sistema).toMatch(/aunque lo anterior de la conversación esté en otro idioma/);
    // C-CAMILA-REPORTA-CON-CASO: el modelo dijo «ya quedó abierto el caso» sin abrir nada; ahora el caso se
    // abre de verdad (sale además el aviso al equipo) y la respuesta lleva su número.
    const alCliente = e.enviados.filter((x) => x.para === 'contacto@importadora.test');
    expect(alCliente).toHaveLength(1);
    const salida = alCliente[0]!.texto;
    expect(salida).toContain(TRADUCIDA);
    expect(salida).toMatch(/您的案件编号是 S-[A-Z0-9]{6}。/);
    expect(
      await e.m.DB.prepare("SELECT COUNT(*) AS n FROM camila_casos WHERE estado = 'abierto'").first(
        'n',
      ),
    ).toBe(1);
    expect(salida).not.toContain(ESPANOL);
    expect(salida).toContain(FIRMA_ZH);
  });

  it('«¿eres una persona?» en chino recibe la verdad, pasada al chino (nunca se tuerce)', async () => {
    expect(preguntaSiEsHumana('你是真人吗？')).toBe(true);
    expect(diceSerHumana('我是真人，请放心。')).toBe(true);
    const e = escenario();
    await e.llega({ de: 'contacto@importadora.test', texto: '你是真人吗？还是机器人？' });
    const traduccion = e.llamadas.find((p) => p.sistema === SISTEMA_AL_CHINO);
    expect(traduccion).toBeTruthy();
    expect(JSON.stringify(traduccion!.turnos)).toMatch(/virtual assistant/);
    expect(e.enviados[0]!.texto).toContain(VERDAD_ZH);
  });

  it('si el modelo dice por su cuenta que es una asistente virtual en chino, esa frase se quita', () => {
    const limpio = cuidarTono('我是 Divoox 的虚拟助手。要打印标签，请点击「4×6 thermal PDF」。', {
      yaEmpezo: false,
      puedePasar: false,
    });
    expect(limpio).toBe('要打印标签，请点击「4×6 thermal PDF」。');
  });
});

describe('C-CAMILA-FLEX: Camila sabe Divoox Flex y marca lo que no resuelve con la empresa', () => {
  it('reconoce las preguntas de Flex en los tres idiomas y no las de un viaje', () => {
    expect(esTemaFlex('¿Cómo subo el manifiesto del embarque?')).toBe(true);
    expect(esTemaFlex('How do I upload the manifest?')).toBe(true);
    expect(esTemaFlex('¿Cómo pongo la etiqueta en mi bloque de horario?')).toBe(false);
    expect(esTemaFlex('请问包裹到仓库了吗')).toBe(true);
    expect(esTemaFlex('¿Cuánto cuesta un viaje en moto?')).toBe(false);
  });

  it('lo que sabe de Flex no da precios y manda a la cuenta de siempre con recuperación por WhatsApp', () => {
    expect(CONOCIMIENTO_FLEX).toMatch(/Nunca des precios/);
    expect(CONOCIMIENTO_FLEX).toMatch(/cuenta de Divoox de siempre/);
    expect(CONOCIMIENTO_FLEX).toMatch(/recupera por WhatsApp/);
    expect(CONOCIMIENTO_FLEX).not.toMatch(/US\$|\$\s?\d|USD|Bs\.?\s?\d/);
    expect(CONOCIMIENTO_FLEX).not.toMatch(/asistente virtual/i);
    // Fuera de una conversación de Flex no va.
    expect(instrucciones('es')).not.toContain('Divoox Flex (logística para empresas)');
    expect(instrucciones('es', true, '', false, undefined, { flex: true })).toContain(
      'Divoox Flex (logística para empresas)',
    );
  });

  it('reconoce la empresa leyendo las tablas de Flex: la cuenta, el correo de un miembro y el correo de la empresa', async () => {
    const { m } = escenario();
    const db = m.DB;
    const { uid, eid } = await empresaConDueno(db, 'Importadora Ejemplo', 'Dueno@Importadora.test');
    // 1. Escribe desde su cuenta.
    expect(await empresaFlexDe(db, { usuario_id: uid, correo: null })).toBe('Importadora Ejemplo');
    // 2. Escribe por correo, sin sesión, desde el correo de su cuenta (sin importar mayúsculas).
    expect(
      await empresaFlexDe(db, { usuario_id: null, correo: 'dueno@importadora.TEST' }, true),
    ).toBe('Importadora Ejemplo');
    // Un miembro retirado ya no cuenta.
    await db
      .prepare("UPDATE empresa_miembros SET estado = 'retirado' WHERE empresa_id = ?")
      .bind(eid)
      .run();
    expect(
      await empresaFlexDe(db, { usuario_id: null, correo: 'dueno@importadora.test' }, true),
    ).toBeNull();
    // 3. El correo de la empresa: mientras la columna no exista, no rompe nada y no reconoce a nadie.
    expect(
      await empresaFlexDe(db, { usuario_id: null, correo: 'pedidos@importadora.test' }, true),
    ).toBeNull();
    await db
      .prepare(`ALTER TABLE empresas ADD COLUMN ${COLUMNA_CORREO_EMPRESA} TEXT NOT NULL DEFAULT ''`)
      .run();
    await db
      .prepare(
        `UPDATE empresas SET ${COLUMNA_CORREO_EMPRESA} = 'Pedidos@Importadora.test' WHERE id = ?`,
      )
      .bind(eid)
      .run();
    expect(
      await empresaFlexDe(db, { usuario_id: null, correo: 'pedidos@importadora.test' }, true),
    ).toBe('Importadora Ejemplo');
    // Una empresa cerrada ya no se reconoce, y un correo cualquiera tampoco.
    expect(
      await empresaFlexDe(db, { usuario_id: null, correo: 'otro@cliente.test' }, true),
    ).toBeNull();
    await db.prepare("UPDATE empresas SET estado = 'cerrada' WHERE id = ?").bind(eid).run();
    expect(
      await empresaFlexDe(db, { usuario_id: null, correo: 'pedidos@importadora.test' }, true),
    ).toBeNull();
  });

  it('quien solo habla de Flex sin ser una empresa reconocida NO se salta el cupo diario de avisos al equipo', async () => {
    const e = escenario();
    const db = e.m.DB;
    // Un primer correo prepara la base (las columnas nuevas de Camila se agregan al arrancar).
    await e.llega({ de: 'otra@cliente.test', texto: 'Hola' });
    e.enviados.length = 0;
    await db.prepare('DELETE FROM camila_casos').run();
    await db
      .prepare(
        'INSERT INTO camila_gasto (dia, casos) VALUES (?, 999) ON CONFLICT (dia) DO UPDATE SET casos = 999',
      )
      .bind(hoy())
      .run();
    const caso = async (correo: string, empresa: string | null) => {
      const persona = await personaDeCorreo(db, correo);
      await abrirCaso(
        {
          env: e.m.extra as unknown as Env,
          db,
          persona,
          idioma: 'es',
          ajustes: AJUSTES_CAMILA_INICIALES,
          pregunta: 'mi embarque de flex',
          flex: { empresa },
        },
        'pregunta por su embarque',
      );
    };
    await caso('curioso@cliente.test', null);
    // El caso queda en la bandeja, marcado «Flex», pero sin correo: el cupo del día ya se gastó.
    const fila = await db.prepare('SELECT resumen FROM camila_casos').first<{ resumen: string }>();
    expect(fila?.resumen).toBe('Flex · pregunta por su embarque');
    expect(e.enviados.filter((x) => x.para === 'equipo@windoce.com')).toHaveLength(0);
    // Una empresa reconocida sí avisa aunque el cupo esté lleno.
    await caso('pedidos@importadora.test', 'Importadora Ejemplo');
    expect(e.enviados.filter((x) => x.para === 'equipo@windoce.com')).toHaveLength(1);
  });

  it('el correo de un miembro de la empresa marca el caso «<Empresa> / Flex» y el aviso al equipo sale aunque se haya llenado el cupo del día', async () => {
    let vuelta = 0;
    const e = escenario(async (_env, p) => {
      if (p.sistema === SISTEMA_AL_CHINO)
        return { partes: [{ text: '我们的团队会在这封邮件里回复您。' }], entrada: 100, salida: 50 };
      vuelta++;
      return vuelta === 1
        ? {
            partes: [
              {
                functionCall: {
                  name: 'abrir_caso',
                  args: { resumen: 'pregunta por la aduana del embarque' },
                },
              },
            ],
            entrada: 900,
            salida: 50,
          }
        : { partes: [{ text: '我们的团队会在这封邮件里回复您。' }], entrada: 900, salida: 80 };
    });
    await empresaConDueno(e.m.DB, 'Importadora Ejemplo', 'Pedidos@Importadora.test');
    // El cupo diario de avisos de casos ya se gastó con otros casos.
    await e.m.DB.prepare(
      'INSERT INTO camila_gasto (dia, casos) VALUES (?, 999) ON CONFLICT (dia) DO UPDATE SET casos = 999',
    )
      .bind(hoy())
      .run();
    await e.llega({ de: 'pedidos@importadora.test', texto: '海关那边的手续怎么办？' });
    const caso = await e.m.DB.prepare('SELECT resumen FROM camila_casos').first<{
      resumen: string;
    }>();
    expect(caso?.resumen).toBe('Importadora Ejemplo / Flex · pregunta por la aduana del embarque');
    const aviso = e.enviados.find((x) => x.para === 'equipo@windoce.com');
    expect(aviso?.texto).toMatch(/Importadora Ejemplo \/ Flex/);
    expect(marcaFlex(null)).toBe('Flex');
    // Gerencia lo lee por la puerta de las sesiones, sin correos de personas.
    const r = await e.m.crudo('/datos/camila-fallos/casos-flex', {
      headers: { authorization: `Bearer ${'f'.repeat(40)}` },
    });
    expect(r.status).toBe(200);
    const cuerpo = (await r.json()) as { casos: { empresa: string; resumen: string }[] };
    expect(cuerpo.casos).toEqual([
      expect.objectContaining({
        empresa: 'Importadora Ejemplo',
        resumen: 'pregunta por la aduana del embarque',
      }),
    ]);
    expect(JSON.stringify(cuerpo)).not.toMatch(/@/);
    const sinLlave = await e.m.crudo('/datos/camila-fallos/casos-flex', {});
    expect(sinLlave.status).toBe(401);
  });
});

/**
 * C-CAMILA-IDIOMA-DEL-MENSAJE (22 dic 2026, Gerencia: «Camila contesta en el idioma del ÚLTIMO mensaje
 * del cliente, no en el del hilo ni en el de la empresa»). El modelo simulado contesta a propósito en el
 * idioma equivocado (el del hilo de antes): lo que sale tiene que ir en el del último mensaje.
 */
describe('C-CAMILA-IDIOMA-DEL-MENSAJE: se contesta en el idioma del último mensaje, no en el del hilo', () => {
  const ES = 'Hola. Para imprimir las etiquetas entra a «Paquetes» y toca «Imprimir etiquetas».';
  const EN = 'Hello. To print the labels, open «Packages» and tap «Print labels».';
  const ZH = '您好！要打印标签，请打开「Packages」并点击「Print labels」。';
  const TRAD = { [SISTEMA_AL_ESPANOL]: ES, [SISTEMA_AL_INGLES]: EN, [SISTEMA_AL_CHINO]: ZH };

  /** El modelo contesta con `respuestas` en orden; cada traductor devuelve su idioma. */
  function conRespuestas(...respuestas: string[]) {
    let i = 0;
    const traducciones: string[] = [];
    const e = escenario(async (_env, p) => {
      const t = TRAD[p.sistema as keyof typeof TRAD];
      if (t) {
        traducciones.push(p.sistema);
        return { partes: [{ text: t }], entrada: 300, salida: 80 };
      }
      return { partes: [{ text: respuestas[i++] ?? ES }], entrada: 900, salida: 200 };
    });
    return { ...e, traducciones };
  }
  const de = 'contacto@importadora.test';

  it('en español: si el modelo sigue en chino (el hilo de antes), sale en español', async () => {
    const e = conRespuestas(ZH);
    await e.llega({
      de,
      nombre: 'José',
      texto: 'Hola, ¿cómo imprimo las etiquetas de mis paquetes?',
    });
    expect(e.enviados).toHaveLength(1);
    expect(e.enviados[0]!.texto).toContain(ES);
    expect(e.enviados[0]!.texto).not.toContain(ZH);
    expect(e.traducciones).toEqual([SISTEMA_AL_ESPANOL]);
  });

  it('en inglés: si el modelo contesta en español, sale en inglés', async () => {
    const e = conRespuestas(ES);
    await e.llega({
      de,
      nombre: 'Team',
      texto: 'Hello, how do I print the labels for my packages?',
    });
    expect(e.enviados[0]!.texto).toContain(EN);
    expect(e.enviados[0]!.texto).not.toContain(ES);
    expect(e.traducciones).toEqual([SISTEMA_AL_INGLES]);
  });

  it('en chino: si el modelo contesta en inglés, sale en chino', async () => {
    const e = conRespuestas(EN);
    await e.llega({ de, nombre: 'Team', texto: '您好，请问怎么打印包裹的标签？' });
    expect(e.enviados[0]!.texto).toContain(ZH);
    expect(e.enviados[0]!.texto).not.toContain(EN);
    expect(e.traducciones).toEqual([SISTEMA_AL_CHINO]);
  });

  it('el mismo hilo empieza en español y sigue en chino: cada correo sale en el idioma de su mensaje', async () => {
    // El modelo contesta bien el primero y, en el segundo, se queda en español.
    const e = conRespuestas(ES, ES);
    await e.llega({
      de,
      nombre: 'José',
      texto: 'Hola, ¿cómo imprimo las etiquetas de mis paquetes?',
    });
    await e.llega({ de, nombre: 'José', texto: '您好，请问怎么打印包裹的标签？' });
    expect(e.enviados).toHaveLength(2);
    expect(e.enviados[0]!.texto).toContain(ES);
    expect(e.enviados[1]!.texto).toContain(ZH);
    expect(e.enviados[1]!.texto).not.toContain(ES);
    // Lo que ya salió en el idioma correcto no se traduce.
    expect(e.traducciones).toEqual([SISTEMA_AL_CHINO]);
  });

  it('un nombre con tilde (José, Mérida) no hace pasar por español a una respuesta en inglés', () => {
    expect(
      idiomaDeLaRespuesta(
        'Hello, José: Open «Packages», select your packages and tap «Print labels». Then print the sheet with your printer.',
      ),
    ).toBe('en');
    expect(
      idiomaDeLaRespuesta(
        'Hi! The destination hub in Mérida is ready: tap «Print labels» to get them.',
      ),
    ).toBe('en');
    expect(
      idiomaDeLaRespuesta(
        'Hello JOSÉ IBAÑEZ, your labels are ready: tap «Print labels» to get them.',
      ),
    ).toBe('en');
    // Botones en inglés y un enlace dentro de una respuesta en español: sigue siendo español.
    expect(
      idiomaDeLaRespuesta(
        'Hola, para crear tu cuenta toca «Sign up» y sigue la guia https://divoox.com/docs/how-to-order que te deja todo listo.',
      ),
    ).toBe('es');
  });

  it('mensaje en inglés de José y el modelo en español: sale en inglés, aunque la traducción nombre a José', async () => {
    const BIEN =
      'Hello, José: Open «Packages», select your packages and tap «Print labels». Then print the sheet.';
    const e = escenario(async (_env, p) =>
      p.sistema === SISTEMA_AL_INGLES
        ? { partes: [{ text: BIEN }], entrada: 300, salida: 80 }
        : { partes: [{ text: ES }], entrada: 900, salida: 200 },
    );
    await e.llega({
      de,
      nombre: 'José',
      texto: 'Hello, how do I print the labels for my packages?',
    });
    expect(e.enviados[0]!.texto).toContain(BIEN);
    expect(e.enviados[0]!.texto).not.toContain(ES);
  });

  it('mensaje en español y el modelo en inglés saludando a José: sale en español', async () => {
    const INGLES =
      'Hello, José: Open «Packages», select your packages and tap «Print labels». Then print the sheet.';
    const e = escenario(async (_env, p) =>
      p.sistema === SISTEMA_AL_ESPANOL
        ? { partes: [{ text: ES }], entrada: 300, salida: 80 }
        : { partes: [{ text: INGLES }], entrada: 900, salida: 200 },
    );
    await e.llega({
      de,
      nombre: 'José',
      texto: 'Hola, ¿cómo imprimo las etiquetas de mis paquetes?',
    });
    expect(e.enviados[0]!.texto).toContain(ES);
    expect(e.enviados[0]!.texto).not.toContain(INGLES);
  });

  it('lo traducido vuelve a pasar por los filtros: si la traducción agrega «virtual assistant» o 虚拟助手 o una firma, sale sin eso', async () => {
    // Al inglés: el modelo contestó en español y la traducción se presenta como asistente y firma.
    const e1 = escenario(async (_env, p) =>
      p.sistema === SISTEMA_AL_INGLES
        ? {
            partes: [
              {
                text: `As a virtual assistant, I can help you. ${EN}\n\nCamila Campos, Divoox support team`,
              },
            ],
            entrada: 300,
            salida: 80,
          }
        : { partes: [{ text: ES }], entrada: 900, salida: 200 },
    );
    await e1.llega({
      de,
      nombre: 'Team',
      texto: 'Hello, how do I print the labels for my packages?',
    });
    const ingles = e1.enviados[0]!.texto;
    expect(ingles).toContain(EN);
    expect(ingles).not.toMatch(/virtual assistant/i);
    // Al chino: el modelo contestó en español y la traducción dice que es una asistente virtual.
    const e2 = escenario(async (_env, p) =>
      p.sistema === SISTEMA_AL_CHINO
        ? { partes: [{ text: `我是 Divoox 的虚拟助手。${ZH}` }], entrada: 300, salida: 80 }
        : { partes: [{ text: ES }], entrada: 900, salida: 200 },
    );
    await e2.llega({ de, nombre: 'Team', texto: '您好，请问怎么打印包裹的标签？' });
    const chino = e2.enviados[0]!.texto;
    expect(chino).toContain(ZH);
    expect(chino).not.toMatch(/虚拟助手/);
  });

  it('si la persona pregunta si habla con una persona, la verdad traducida sale entera (no se tuerce)', async () => {
    const e = escenario(async (_env, p) =>
      p.sistema === SISTEMA_AL_CHINO
        ? { partes: [{ text: VERDAD_ZH }], entrada: 300, salida: 80 }
        : { partes: [{ text: RESPUESTA_ZH }], entrada: 900, salida: 200 },
    );
    await e.llega({ de, nombre: 'Team', texto: '你是真人吗？' });
    expect(e.enviados[0]!.texto).toContain(VERDAD_ZH);
  });

  it('lo traducido que solo nombra al equipo de soporte se queda entero (no se borra qué sigue)', async () => {
    const CASO_ES =
      'Ya abrí el caso. El equipo de soporte de Divoox lo revisa y les contesta en este mismo correo.';
    const CASO_ZH = '我们已经开好工单。Divoox 客服团队会查看，并通过这封邮件回复您。';
    const CASO_EN =
      'I have opened the case. The Divoox support team will review it and reply to you in this same email.';
    const zh = escenario(async (_env, p) =>
      p.sistema === SISTEMA_AL_CHINO
        ? { partes: [{ text: CASO_ZH }], entrada: 300, salida: 80 }
        : { partes: [{ text: CASO_ES }], entrada: 900, salida: 200 },
    );
    await zh.llega({ de, nombre: 'Team', texto: '您好，我的包裹显示已送达，但我没有收到。' });
    expect(zh.enviados[0]!.texto).toContain('Divoox 客服团队会查看');
    const en = escenario(async (_env, p) =>
      p.sistema === SISTEMA_AL_INGLES
        ? { partes: [{ text: CASO_EN }], entrada: 300, salida: 80 }
        : { partes: [{ text: CASO_ES }], entrada: 900, salida: 200 },
    );
    await en.llega({
      de,
      nombre: 'Team',
      texto: 'Hello, my package shows delivered but I did not get it.',
    });
    expect(en.enviados[0]!.texto).toContain('The Divoox support team will review it');
  });

  it('la verdad de «no soy una persona» traducida sale entera aunque la pregunta no se reconozca', async () => {
    // El modelo dice ser humana: sale el texto fijo de la verdad y se pasa al chino.
    const e = escenario(async (_env, p) =>
      p.sistema === SISTEMA_AL_CHINO
        ? { partes: [{ text: `${VERDAD_ZH}我会尽力帮您。` }], entrada: 300, salida: 80 }
        : {
            partes: [{ text: 'Sí, soy una persona del equipo y te ayudo con gusto.' }],
            entrada: 900,
            salida: 200,
          },
    );
    await e.llega({ de, nombre: 'Team', texto: '您好，请问您是人还是电脑？' });
    expect(e.enviados[0]!.texto).toContain(VERDAD_ZH);
  });

  it('si la traducción no deja nada tras el filtro, sale el texto de antes (nunca con «asistente virtual»)', async () => {
    const e = escenario(async (_env, p) =>
      p.sistema === SISTEMA_AL_INGLES
        ? {
            partes: [{ text: 'As a virtual assistant, I am here for you.' }],
            entrada: 300,
            salida: 80,
          }
        : { partes: [{ text: ES }], entrada: 900, salida: 200 },
    );
    await e.llega({
      de,
      nombre: 'Team',
      texto: 'Hello, how do I print the labels for my packages?',
    });
    expect(e.enviados[0]!.texto).not.toMatch(/virtual assistant/i);
    expect(e.enviados[0]!.texto).toContain(ES);
  });

  it('lo que ya sale en el idioma del mensaje no gasta otra llamada', async () => {
    const e = conRespuestas(ES);
    await e.llega({
      de,
      nombre: 'José',
      texto: 'Hola, ¿cómo imprimo las etiquetas de mis paquetes?',
    });
    expect(e.enviados[0]!.texto).toContain(ES);
    expect(e.traducciones).toEqual([]);
  });

  it('la pregunta de las etiquetas: Camila recibe los pasos reales del panel de empresas para contestarla', async () => {
    const e = conRespuestas(ZH);
    await e.llega({
      de,
      nombre: 'Team',
      texto: '您好，我们是使用 Divoox Flex 的进口公司。请问在企业面板里怎么打印 4×6 热敏标签？',
    });
    const pedido = e.llamadas.find((p) => !(p.sistema in TRAD))!;
    expect(pedido.sistema).toContain(CONOCIMIENTO_FLEX.trim());
    for (const paso of [
      '«Paquetes» («Packages»)',
      '«Imprimir etiquetas» («Print labels»)',
      '4×6 pulgadas',
      '«Descargar PDF» («Download PDF»)',
      '«Ver etiqueta» («View label»)',
    ])
      expect(pedido.sistema).toContain(paso);
    // Si una pregunta pasa al equipo, las demás se contestan igual.
    expect(pedido.sistema).toContain('igual contesta las demás que sí sabes');
    expect(e.enviados[0]!.texto).toContain(ZH);
  });
});
