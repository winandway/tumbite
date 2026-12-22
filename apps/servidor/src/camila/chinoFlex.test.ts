import { afterEach, describe, expect, it } from 'vitest';
import { usarTransporteCorreo } from '../correo';
import { mundo } from '../pruebas/ayuda';
import { PUEDES_RESPONDER_ZH } from './canales';
import { SISTEMA_AL_CHINO, cuidarTono, instrucciones } from './cerebro';
import { idiomaDelTexto } from './correoEntrante';
import { CLAVE_CORREOS_EMPRESA, CONOCIMIENTO_FLEX, esTemaFlex, marcaFlex } from './flex';
import { FIRMA_ZH, diceSerHumana, preguntaSiEsHumana } from './identidad';
import { esChino, idiomaDelMensaje } from './idioma';
import { type LlamadaModelo, usarModeloCamila } from './modelo';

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
});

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

  it('el correo de la empresa (lista del equipo en config) marca el caso «<Empresa> / Flex» y el aviso al equipo', async () => {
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
    await e.m.DB.prepare('INSERT INTO config (clave, valor) VALUES (?, ?)')
      .bind(
        CLAVE_CORREOS_EMPRESA,
        JSON.stringify({ 'Pedidos@Importadora.test': 'Importadora Ejemplo' }),
      )
      .run();
    await e.llega({ de: 'pedidos@importadora.test', texto: '海关那边的手续怎么办？' });
    const caso = await e.m.DB.prepare('SELECT resumen FROM camila_casos').first<{
      resumen: string;
    }>();
    expect(caso?.resumen).toBe('Importadora Ejemplo / Flex · pregunta por la aduana del embarque');
    const aviso = e.enviados.find((x) => x.para === 'equipo@windoce.com');
    expect(aviso?.texto).toMatch(/Importadora Ejemplo \/ Flex/);
    expect(marcaFlex(null)).toBe('Flex');
  });
});
