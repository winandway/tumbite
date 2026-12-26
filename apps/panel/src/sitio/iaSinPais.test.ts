import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { textosLineaIa } from '@tumbite/compartido';
import { describe, expect, it } from 'vitest';
import { PRIVACIDAD } from './legales';

/**
 * C-IA-SIN-PAIS-NI-PROVEEDOR (26 dic 2026, regla permanente de Richard: «esto no se tiene que poner en los
 * contratos… las APIs cambian») — todos los países. Ningún texto que lee la gente dice en qué país está el
 * proveedor de inteligencia artificial ni cómo se llama. Es solo para proveedores de IA: no toca Stripe, Twilio,
 * los mapas ni las guías de Divoox Flex sobre envíos desde China.
 */
const RAIZ = join(__dirname, '..', '..', '..', '..');
const CARPETAS = [
  'apps/panel/src',
  'apps/flex/src',
  'apps/repartidor/src',
  'apps/cliente/src',
  'apps/restaurante/src',
  'packages/compartido/src',
  'packages/movil/src',
  'apps/servidor/src',
];
/**
 * Permisos que las apps ya publicadas enseñan palabra por palabra, con cuántos textos lo dicen. Hoy son ciertos.
 * Cambiarlos exige subir su versión y volver a pedir el permiso, así que van con la compilación de cada app.
 */
const EXCEPCIONES: Record<string, { textos: number; motivo: string }> = {
  'apps/repartidor/src/papeles/textosAvisoIa.ts': {
    textos: 4,
    motivo:
      'El aviso de Driver en iPhone (en Android ya no lo dice). Lo cambia un dictamen propio de Apple.',
  },
  'packages/compartido/src/camilaChat.ts': {
    textos: 4,
    motivo: 'El permiso explícito del chat, para el iPhone. Mismo dictamen de Apple.',
  },
  'packages/compartido/src/permisoIaComercio.ts': {
    textos: 2,
    motivo:
      'El permiso de las fotos del catálogo: Divoox Merchant ya compilada y su panel, con la misma versión.',
  },
};
const IA =
  /inteligencia artificial|artificial intelligence|proveedor externo|(outside|external) (artificial intelligence )?provider|asistente virtual|virtual assistant|\bIA\b/i;
const PAIS =
  /\bChina\b|Singapur|Singapore|\bIndia\b|Irlanda|Ireland|Jap[oó]n\b|Hong Kong|\bCorea\b|\bKorea\b|(fuera de (tu|mi) país|países distintos del tuyo),? (inclu\S+|como|por ejemplo)|(outside (your|my) country|countries other than yours),? (includ\S+|such as|like)/;
const MARCA =
  /DeepSeek|Gemini|OpenAI|ChatGPT|Anthropic|\bClaude\b|Mistral|Qwen|Alibaba|Moonshot|\bGrok\b|Perplexity|Cohere/i;

/** Las frases de un texto que hablan de la IA y además dicen un país. */
const dicenPais = (texto: string) =>
  texto.split(/(?<=[.;:])\s+/).filter((f) => PAIS.test(f) && (IA.test(f) || IA.test(texto)));

const archivos = () => {
  const lista: string[] = [];
  const recorrer = (dir: string) => {
    for (const n of readdirSync(dir)) {
      const r = join(dir, n);
      if (statSync(r).isDirectory()) {
        if (n !== 'node_modules' && !n.startsWith('.')) recorrer(r);
      } else if (/\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n)) lista.push(r);
    }
  };
  for (const c of CARPETAS) recorrer(join(RAIZ, c));
  return lista;
};

describe('C-IA-SIN-PAIS-NI-PROVEEDOR', () => {
  it('ningún texto del producto dice el país del proveedor de IA; los permisos ya compilados, contados', () => {
    const cuenta: Record<string, number> = {};
    for (const a of archivos()) {
      const n = readFileSync(a, 'utf8')
        .split('\n')
        .filter((l) => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l))
        .filter((l) => dicenPais(l).length).length;
      if (n) cuenta[a.slice(RAIZ.length + 1)] = n;
    }
    expect(cuenta).toEqual(
      Object.fromEntries(Object.entries(EXCEPCIONES).map(([a, x]) => [a, x.textos])),
    );
    for (const x of Object.values(EXCEPCIONES)) expect(x.motivo).not.toBe('');
  });

  it('el detector ve lo que hay que ver y no toca lo demás', () => {
    expect(dicenPais('Un proveedor externo puede guardarlos en China.')).toHaveLength(1);
    expect(
      dicenPais('An outside provider may store it outside your country, including in Peru.'),
    ).toHaveLength(1);
    expect(dicenPais('Envía tus paquetes desde China con Divoox Flex.')).toHaveLength(0);
    expect(
      dicenPais('Mensajes de texto a celulares de Venezuela, y la IA que te responde.'),
    ).toHaveLength(0);
  });

  it.each(['es', 'en'] as const)('la política y la línea no dicen país ni proveedor (%s)', (i) => {
    const politica = PRIVACIDAD[i].secciones.flatMap((s) => s.parrafos).join(' ');
    for (const t of [politica, textosLineaIa(i).linea]) {
      expect(t).not.toMatch(/\bChina\b/);
      expect(t).not.toMatch(MARCA);
    }
  });

  it('la política conserva lo que importa: es IA, qué recibe, para qué, otros países y el uso según sus condiciones', () => {
    const es = PRIVACIDAD.es.secciones.flatMap((s) => s.parrafos).join(' ');
    const en = PRIVACIDAD.en.secciones.flatMap((s) => s.parrafos).join(' ');
    expect(es).toContain(
      'Usamos proveedores externos de inteligencia artificial que procesan estos datos automáticamente por cuenta de Divoox. Pueden operar y guardar datos en países distintos del tuyo, con leyes de protección de datos diferentes, y podemos cambiar de proveedor.',
    );
    expect(en).toContain(
      'We use outside artificial intelligence providers that process this data automatically on behalf of Divoox. They may operate and store data in countries other than yours, with different data protection laws, and we may change providers.',
    );
    // El uso para mejorar su servicio: verificación, chat, voz, catálogo y lista de proveedores (la carta
    // remite al catálogo; la traducción lo dice sin repetir que revisamos las condiciones).
    expect(
      es.match(
        /para mejorar su servicio, según sus condiciones, y revisamos esas condiciones antes de encender un proveedor/g,
      ),
    ).toHaveLength(5);
    expect(
      en.match(
        /to improve its service, under its own terms, and we review those terms before turning on a provider/g,
      ),
    ).toHaveLength(5);
    // Voz, verificación, catálogo y carta: cada una dice que puede salir del país.
    expect(es.match(/países distintos del tuyo/g)?.length).toBeGreaterThanOrEqual(6);
    expect(en.match(/countries other than yours/g)?.length).toBeGreaterThanOrEqual(6);
  });

  it.each(['es', 'en'] as const)(
    'no promete por el proveedor lo que hace con lo que recibe (%s)',
    (i) => {
      // Solo los párrafos que hablan de la inteligencia artificial: los nuestros («contamos sin identificar a
      // nadie» en el registro) dicen lo que hacemos nosotros.
      const p = PRIVACIDAD[i].secciones
        .flatMap((s) => s.parrafos)
        .filter((x) => /inteligencia artificial|artificial intelligence/i.test(x));
      expect(p.length).toBeGreaterThanOrEqual(5);
      for (const t of [...p, textosLineaIa(i).linea])
        expect(t).not.toMatch(
          /sin (poder )?identificar|desidentificad|solo en ese momento|without identifying|cannot identify|de-identified|only at that moment/i,
        );
    },
  );

  it('la lista de cinco preguntas antes de encender un proveedor está en la ayuda interna, en los dos idiomas', () => {
    const guias = readFileSync(join(RAIZ, 'apps/servidor/src/ayudaInterna/guias.ts'), 'utf8');
    for (const inicio of [
      'Antes de encender un proveedor nuevo de inteligencia artificial',
      'Before turning on a new artificial intelligence provider',
    ]) {
      const l = guias.split('\n').find((x) => x.includes(inicio)) ?? '';
      for (const n of ['1)', '2)', '3)', '4)', '5)']) expect(l).toContain(n);
      expect(l).toMatch(
        /relee la línea del chat y la política contra las condiciones nuevas|reread the chat line and the policy against the new terms/,
      );
    }
  });
});
