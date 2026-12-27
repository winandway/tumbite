import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * C-LIMITES-D1 (16 dic 2026) · todos los países. D1 rechaza un patrón LIKE de más de 50 bytes y
 * unas veinte búsquedas armaban el suyo con lo que escribió la persona («`%${q}%`»): con un texto
 * largo respondían 500. Este candado lee el servidor: todo patrón armado con texto tiene que salir de
 * `patronLike` o `textoParaLike` (limitesD1.ts), que nunca pasan de 50 bytes, o estar en la lista de
 * revisados con su medida (también un texto con «%» que no sea un patrón LIKE, con su porqué). Una
 * búsqueda nueva sin medida se pone en rojo aquí, antes de responder 500 en producción.
 */
const RAIZ = fileURLToPath(new URL('.', import.meta.url).href);

/** Patrones armados con texto, revisados uno por uno: lo que miden como mucho. */
const REVISADOS: Record<string, { marca: string; porque: string; exacta?: boolean }[]> = {
  'lugaresPropios.ts': [
    {
      marca: '? `+${op.porcentaje}%`',
      porque: 'etiqueta de aumento en la sugerencia de precio, sin uso en SQL',
      exacta: true,
    },
  ],
  'cuentaDelTicket.ts': [{ marca: 'slice(-4)', porque: 'los últimos cuatro dígitos' }],
  'gerentesOperaciones.ts': [{ marca: 'slice(-7)', porque: 'los últimos siete dígitos' }],
  'gerentePanel.ts': [{ marca: 'slice(-7)', porque: 'los últimos siete dígitos' }],
  'operacionesBienvenida.ts': [{ marca: 'slice(-7)', porque: 'los últimos siete dígitos' }],
  'panicoZona.ts': [{ marca: 'slice(-8)', porque: 'los últimos ocho dígitos' }],
  'flex/ubicacion.ts': [{ marca: 'slice(-7)', porque: 'los últimos siete dígitos' }],
  'flexComprador/contexto.ts': [
    { marca: 'slice(-7)', porque: 'los últimos siete dígitos' },
    { marca: 'substr(?2, -7)', porque: 'los últimos siete dígitos, cortados en la consulta' },
  ],
  'rutas/agentes.ts': [{ marca: 'slice(-7)', porque: 'los últimos siete dígitos' }],
  'whatsapp.ts': [{ marca: 'ERROR_META_PAGO', porque: 'un código fijo de seis letras' }],
  'camiones/documentos.ts': [
    {
      marca: 'content-disposition',
      porque: 'el nombre del archivo en la cabecera, sin uso en SQL',
    },
  ],
  'rutas/diagnostico.ts': [
    { marca: '${s}', porque: 'el sufijo del diagnóstico, de 24 letras como mucho' },
  ],
};

/** Un patrón LIKE armado con texto: «`%${…}`», «`…${…}%`», «'%' || ?» o «? || '%'». */
const ARMADO = /`%\$\{|\}%`|'%' \|\||\|\| '%'/;
const CON_MEDIDA = /patronLike\(|textoParaLike\(/;
const VENTANA = 12;

function archivos(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const ruta = join(dir, e.name);
    if (e.isDirectory()) return e.name === 'pruebas' ? [] : archivos(ruta);
    return e.name.endsWith('.ts') && !e.name.endsWith('.test.ts') ? [ruta] : [];
  });
}

describe('C-LIMITES-D1 · ninguna búsqueda arma su patrón LIKE sin medida', () => {
  it('todo patrón armado con texto sale de limitesD1.ts o está revisado', () => {
    const sinMedida: string[] = [];
    for (const ruta of archivos(RAIZ)) {
      const nombre = relative(RAIZ, ruta).split('\\').join('/');
      if (nombre === 'limitesD1.ts') continue;
      const lineas = readFileSync(ruta, 'utf8').split('\n');
      const revisados = REVISADOS[nombre] ?? [];
      lineas.forEach((linea, i) => {
        if (!ARMADO.test(linea)) return;
        const cerca = lineas.slice(Math.max(0, i - VENTANA), i + VENTANA + 1).join('\n');
        if (CON_MEDIDA.test(cerca)) return;
        if (revisados.some((r) => (r.exacta ? linea.trim() === r.marca : cerca.includes(r.marca))))
          return;
        sinMedida.push(`${nombre}:${i + 1}  ${linea.trim()}`);
      });
    }
    expect(
      sinMedida,
      'Arma el patrón con patronLike o textoParaLike (limitesD1.ts): D1 rechaza más de 50 bytes. Si no es un patrón LIKE, anótalo en REVISADOS con su porqué.',
    ).toEqual([]);
  });

  it('cada revisado sigue existiendo (si se borra el código, se borra de la lista)', () => {
    for (const [nombre, revisados] of Object.entries(REVISADOS)) {
      const texto = readFileSync(join(RAIZ, nombre), 'utf8');
      for (const r of revisados) expect(texto, `${nombre}: ${r.porque}`).toContain(r.marca);
    }
  });
});
