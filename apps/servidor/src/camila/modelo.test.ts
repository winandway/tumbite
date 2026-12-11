// C-CAMILA-DEEPSEEK (10 dic 2026, orden de Richard) — todos los países. El TEXTO de Camila va a
// DeepSeek V4.1 Flash. Nunca se llama de verdad en una prueba: se simula la red.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../env';
import { mundo } from '../pruebas/ayuda';
import { instrucciones } from './cerebro';
import { gastoDeHoy, iaDisponible, preguntarAlModelo, type PedidoModelo } from './modelo';

const LLAVE = 'sk-prueba-0000000000000000';
const pedido = (mas: Partial<PedidoModelo> = {}): PedidoModelo => ({
  nivel: 'normal',
  sistema: 'Eres Camila.',
  turnos: [{ role: 'user', parts: [{ text: 'hola' }] }],
  herramientas: [],
  ...mas,
});

function simular(mensaje: Record<string, unknown>, estado = 200) {
  const red = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () =>
    estado === 200
      ? Response.json({
          choices: [{ message: mensaje }],
          usage: { prompt_tokens: 1000, completion_tokens: 100 },
        })
      : new Response('Insufficient Balance', { status: estado }),
  );
  vi.stubGlobal('fetch', red);
  return red;
}
const cuerpoDe = (red: ReturnType<typeof simular>) =>
  JSON.parse(String(red.mock.calls[0]?.[1]?.body)) as {
    model: string;
    thinking: { type: string };
    messages: Record<string, unknown>[];
    tools?: unknown[];
    response_format?: { type: string };
    max_tokens: number;
  };

afterEach(() => vi.unstubAllGlobals());

async function montar() {
  const m = mundo();
  return { env: { DB: m.DB, DEEPSEEK_API_KEY: LLAVE } as unknown as Env, db: m.DB };
}

describe('C-CAMILA-DEEPSEEK: el texto de Camila va a DeepSeek', () => {
  it('sin llave no hay IA (aunque quede la de Gemini) y con llave sí', async () => {
    const { env, db } = await montar();
    const sin = { ...env, DEEPSEEK_API_KEY: undefined, GEMINI_API_KEY: LLAVE };
    expect(await iaDisponible(sin, db, 100, true)).toMatchObject({ ok: false, motivo: 'sin_ia' });
    expect(await iaDisponible(env, db, 100, true)).toMatchObject({ ok: true });
  });

  it('llama a deepseek-flash sin razonamiento y cuenta el costo a precio de hora pico', async () => {
    const { env, db } = await montar();
    const red = simular({ content: 'Hola, soy Camila.' });
    const r = await preguntarAlModelo(env, db, 100, pedido({ nivel: 'dificil' }));
    expect(r?.partes).toEqual([{ text: 'Hola, soy Camila.' }]);
    expect(red.mock.calls[0]?.[0]).toBe('https://api.deepseek.com/chat/completions');
    expect(red.mock.calls[0]?.[1]?.headers).toMatchObject({ authorization: `Bearer ${LLAVE}` });
    const c = cuerpoDe(red);
    expect(c.model).toBe('deepseek-flash');
    expect(c.thinking).toEqual({ type: 'disabled' });
    expect(c.max_tokens).toBe(700);
    expect(c.messages[0]).toEqual({ role: 'system', content: 'Eres Camila.' });
    // 1000 de entrada a 0,30 y 100 de salida a 1,20 por millón = 420 millonésimas.
    expect((await gastoDeHoy(db)).microdolares).toBe(420);
  });

  it('traduce las herramientas de ida y vuelta', async () => {
    const { env, db } = await montar();
    const red = simular({
      content: null,
      tool_calls: [
        { id: 'a1', type: 'function', function: { name: 'buscar', arguments: '{"q":"moto"}' } },
      ],
    });
    const r = await preguntarAlModelo(
      env,
      db,
      100,
      pedido({
        herramientas: [{ name: 'buscar', description: 'Busca.' }],
        turnos: [
          { role: 'user', parts: [{ text: 'moto' }] },
          { role: 'model', parts: [{ functionCall: { name: 'buscar', args: { q: 'x' } } }] },
          { role: 'user', parts: [{ functionResponse: { name: 'buscar', response: { ok: 1 } } }] },
        ],
      }),
    );
    expect(r?.partes).toEqual([
      { functionCall: { name: 'buscar', args: { q: 'moto' }, id: 'a1' } },
    ]);
    const c = cuerpoDe(red);
    expect(c.tools).toEqual([
      {
        type: 'function',
        function: {
          name: 'buscar',
          description: 'Busca.',
          parameters: { type: 'object', properties: {} },
        },
      },
    ]);
    const [, , llamada, respuesta] = c.messages;
    const id = (llamada?.tool_calls as { id: string }[])[0]?.id;
    expect(id).toBeTruthy();
    expect(respuesta).toEqual({ role: 'tool', tool_call_id: id, content: '{"ok":1}' });
  });

  it('el reporte pide JSON y la captura que recibe viaja como imagen', async () => {
    const { env, db } = await montar();
    const red = simular({ content: '{"ok":true}' });
    await preguntarAlModelo(
      env,
      db,
      100,
      pedido({
        json: { type: 'object' },
        turnos: [
          {
            role: 'user',
            parts: [{ text: 'falla' }, { inlineData: { mimeType: 'image/png', data: 'QUJD' } }],
          },
        ],
      }),
    );
    const c = cuerpoDe(red);
    expect(c.response_format).toEqual({ type: 'json_object' });
    expect(String(c.messages[0]?.content)).toContain('JSON');
    expect(JSON.stringify(c.messages[1])).toContain('data:image/png;base64,QUJD');
  });

  it('un fallo del proveedor (sin saldo) se lanza con su código, para que quede anotado', async () => {
    const { env, db } = await montar();
    simular({}, 402);
    await expect(preguntarAlModelo(env, db, 100, pedido())).rejects.toThrow('402');
  });
});

describe('C-CAMILA-DEEPSEEK: hechos de la empresa', () => {
  it('Divoox no se presenta como empresa venezolana', () => {
    expect(instrucciones('es')).toContain('NUNCA digas que Divoox es una empresa venezolana');
  });
});
