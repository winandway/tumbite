import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-IA-SIN-MARCA (1 dic 2026, orden de Richard: «no considero que deba de aparecer su marca… dentro de
 * mi sistema»). Lo que lee la gente dice «inteligencia artificial» y, donde la ley pide decir que es de
 * otra empresa, «un proveedor externo»: nunca la marca del proveedor de IA (ni «Google (Gemini)» ni
 * «Gemini»). Vale para el aviso de Driver, su ajuste, el chat de ayuda, Docs, la política de privacidad
 * y lo que sabe Camila. Los comentarios del código pueden nombrar el modelo (es el equipo, no la gente).
 */
const RAIZ = join(__dirname, '..', '..', '..', '..');
const TEXTOS = [
  'apps/repartidor/src/papeles/textosAvisoIa.ts',
  'apps/repartidor/src/soporte/AjusteIaChat.tsx',
  'packages/compartido/src/permisoIaPorPlataforma.ts',
  'packages/compartido/src/camilaChat.ts',
  'apps/panel/src/sitio/legales.ts',
  'apps/panel/src/sitio/docs/guias.ts',
  'apps/servidor/src/camila/docsPublicos.ts',
];
const sinComentarios = (fuente: string) =>
  fuente
    .split('\n')
    .filter((l) => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l))
    .join('\n');

describe('C-IA-SIN-MARCA · la gente no lee la marca del proveedor de IA', () => {
  it.each(TEXTOS)('%s no nombra Gemini', (archivo) => {
    const texto = sinComentarios(readFileSync(join(RAIZ, archivo), 'utf8'));
    expect(texto).not.toMatch(/Gemini|DeepSeek/);
  });

  it('el aviso de Driver sigue diciendo que es inteligencia artificial de un proveedor externo y que nunca rechaza una máquina', () => {
    const aviso = readFileSync(join(RAIZ, 'apps/repartidor/src/papeles/textosAvisoIa.ts'), 'utf8');
    expect(aviso).toMatch(/inteligencia artificial de un proveedor externo/);
    expect(aviso).toMatch(/Nunca te rechaza una máquina/);
    expect(aviso).toMatch(/from an outside provider/);
  });

  // Gerencia (1 dic 2026): ninguna marca de IA de terceros en NINGÚN texto del producto (Driver,
  // Clientes, Merchant, el panel, la web, Docs, Camila, correos y términos). Recorre todo el código.
  it('ningún archivo del producto nombra una marca de IA en un texto (Gemini, OpenAI, ChatGPT, Anthropic, Claude)', () => {
    const CARPETAS = [
      'apps/panel/src',
      // C-DOMINIO-DIVISIONES: el panel de empresas de Divoox Flex vive aparte.
      'apps/flex/src',
      'apps/repartidor/src',
      'apps/cliente/src',
      'apps/restaurante/src',
      'packages/compartido/src',
      'packages/movil/src',
      'apps/servidor/src',
    ];
    const MARCA = /Gemini|DeepSeek|OpenAI|ChatGPT|Anthropic|\bClaude\b/;
    // Nombres de funciones y de variables del código que llama al modelo (no los lee la gente).
    const CODIGO =
      /llamarGemini|cuerpoGemini|leerRespuestaGemini|CrudoGemini|GEMINI_|Gemini respondió|gemini-|llamarDeepSeek|mensajesDeepSeek|DEEPSEEK_|DeepSeek respondió|deepseek-|api\.deepseek\.com/;
    const archivos: string[] = [];
    const recorrer = (dir: string) => {
      for (const n of readdirSync(dir)) {
        const r = join(dir, n);
        if (statSync(r).isDirectory()) {
          if (n !== 'node_modules' && !n.startsWith('.')) recorrer(r);
        } else if (/\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n)) archivos.push(r);
      }
    };
    for (const c of CARPETAS) recorrer(join(RAIZ, c));
    const malos = archivos.flatMap((a) =>
      sinComentarios(readFileSync(a, 'utf8'))
        .split('\n')
        .filter((l) => MARCA.test(l) && !CODIGO.test(l))
        .map((l) => `${a.slice(RAIZ.length + 1)}: ${l.trim().slice(0, 120)}`),
    );
    expect(malos).toEqual([]);
  });
});
