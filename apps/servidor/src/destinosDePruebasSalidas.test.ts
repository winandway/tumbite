import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';

/**
 * C-PRUEBAS-SOLO-AUTORIZADOS (27 dic 2026, Gerencia). Ninguna salida nueva a un proveedor de avisos se
 * escapa de la pieza única (`destinosDePruebas.ts`). Si esta prueba falla por un cambio tuyo:
 *  - si mandas algo a una PERSONA (aviso, SMS, WhatsApp, voz, correo), consulta la pieza justo antes de
 *    llamar al proveedor (`exigirAutorizado` o `puedeSalir`) y suma el archivo a `AVISAN`;
 *  - si tu `fetch` no le avisa a nadie (mapas, pagos, IA), suma el archivo a `NO_AVISAN` con su motivo.
 * Comprobada en ROJO: quitando la consulta de cada salida, y con un archivo nuevo que llama a Meta.
 */
const RAIZ = import.meta.dirname;

/** Los que mandan avisos a personas y cuántos puntos de salida tiene cada uno. */
const AVISAN = new Map<string, number>([
  ['agentesEntrada.ts', 1],
  ['avisosWeb.ts', 1],
  ['avisosWhatsapp.ts', 1],
  ['candidatoMensajes.ts', 1],
  ['notificaciones.ts', 2],
  ['operacionesBienvenida.ts', 1],
  ['panicoAlertasZona.ts', 1],
  ['recibo/reciboWhatsapp.ts', 1],
  ['rutas/operacion.ts', 1],
  ['sms.ts', 3],
  ['smsMasivo.ts', 1],
  ['verificarCelularEnlace.ts', 1],
  ['whatsapp.ts', 2],
  ['whatsappFalta.ts', 1],
]);

/**
 * EXCEPCIÓN ABIERTA, a la vista: el correo TODAVÍA NO pasa por la pieza. `correo.ts` es dependencia del
 * módulo congelado «camila» y su cambio va con su propio papel. Hoy, en el sitio de pruebas, `correo.ts`
 * solo omite las direcciones de prueba (`esCorreoDePrueba`): una cuenta con un correo real sí lo recibe.
 * El día que pase por la pieza, se mueve a `AVISAN` y se quita «correo» de `CANALES_SIN_FILTRO`.
 */
const SIN_FILTRO_TODAVIA = new Map([
  ['correo.ts', 'módulo congelado camila: va con su propio papel'],
]);

/** Salidas a internet que no le avisan a ninguna persona. */
const NO_AVISAN = new Map([
  ['antecedentes.ts', 'Checkr: consulta de antecedentes'],
  ['app.ts', 'archivos del propio sitio (ASSETS)'],
  ['banners.ts', 'dibujos con IA'],
  ['bolivarConnect.ts', 'pasarela de pagos'],
  ['camila/modelo.ts', 'modelo de IA'],
  ['camila/percepcion/transcriptor.ts', 'transcribe audios'],
  ['camiones/barrios.ts', 'archivos del propio sitio (ASSETS): la lista de barrios'],
  ['celdas.ts', 'entrada del propio servidor'],
  ['destinoEnElPais.ts', 'mapas'],
  ['dominioCorreo.ts', 'consulta DNS'],
  ['esperaLugar.ts', 'archivos del propio sitio (ASSETS)'],
  ['flex/etapas.ts', 'mapas'],
  ['flex/integraciones.ts', 'sistemas de las empresas (webhooks firmados), no personas'],
  ['flex/rutaCalles.ts', 'mapas'],
  ['gastosMeta.ts', 'lee gastos de Meta'],
  ['llegadaEstimada.ts', 'mapas'],
  ['medicionMeta.ts', 'medición de anuncios'],
  ['municipioDeZona.ts', 'archivos del propio sitio (ASSETS)'],
  ['oidcGithub.ts', 'llaves públicas de GitHub'],
  ['one/rutas.ts', 'archivos del propio sitio'],
  ['operaciones.ts', 'reloj y tiempo real propios'],
  ['piloto/colombia.worker.ts', 'ensayo entre servidores propios'],
  ['piloto/global.worker.ts', 'ensayo entre servidores propios'],
  ['piloto/servidores.ts', 'ensayo entre servidores propios'],
  ['rutaMapaConductor.ts', 'mapas'],
  ['rutaPorCalles.ts', 'mapas'],
  ['rutas/interno.ts', 'servicios propios'],
  ['rutas/lugares.ts', 'mapas'],
  ['rutas/puenteKycZona.ts', 'entrada del propio servidor'],
  ['rutas/tasasReferencia.ts', 'tasa del bolívar'],
  ['rutas/tiendas.ts', 'catálogo de productos'],
  ['sectorPunto.ts', 'mapas'],
  ['stripe.ts', 'pasarela de pagos'],
  ['tabuladorSectores.ts', 'mapas'],
  ['turnstile.ts', 'escudo anti-robots'],
  ['verificacionAuto.ts', 'lector de documentos propio'],
  ['verificacionIa.ts', 'modelo de IA'],
  ['whatsappMedia.ts', 'descarga lo que la persona mandó'],
]);

/** Las líneas de código, sin comentarios (los de bloque del repositorio empiezan la línea con «*»). */
const sinComentarios = (s: string) =>
  s
    .split('\n')
    .map((l) => (/^\s*(\/\/|\*|\/\*)/.test(l) ? '' : l))
    .join('\n');

const FUENTES = new Map(
  (readdirSync(RAIZ, { recursive: true, encoding: 'utf8' }) as string[])
    .filter(
      (f) =>
        f.endsWith('.ts') &&
        !f.endsWith('.test.ts') &&
        !/(^|\/)pruebas\//.test(f) &&
        !f.endsWith('.d.ts'),
    )
    .map((f) => [f, sinComentarios(readFileSync(join(RAIZ, f), 'utf8'))] as const),
);

/** Cómo se reconoce una llamada que manda algo a una persona. */
const SALIDAS = [
  // Meta (`…/messages`) y SMS Masivo Venezuela (`/api/v1/messages`).
  /\/messages[`'"]/g,
  // Twilio: SMS, voz y WhatsApp; y el puente, que marca la segunda pierna.
  /\/Accounts\/\$\{/g,
  /(?<!export const )\btwimlPuente\(/g,
  // LabsMobile.
  /\/json\/send[`'"]/g,
  // Navegador.
  /transporte\(s\.endpoint/g,
  // Expo: la única función que habla con su envío.
  /(?<!function )\bpedirTandaExpo\(/g,
  // La segunda pierna viaja en el pase del puente.
  /(?<!function )\bpaseDePuente\(/g,
];
const CONSULTA = /\b(exigirAutorizado|puedeSalir|puedenSalir)\(/;

/** El código de la función (o de la ruta) desde su comienzo hasta la salida. */
function antesDeSalir(s: string, hasta: number) {
  const inicio =
    /^(?:export )?(?:async )?function |^(?:export )?const |^\w+\.(?:on|get|post|put)\(/gm;
  let desde = 0;
  for (const m of s.slice(0, hasta).matchAll(inicio)) desde = m.index;
  return s.slice(desde, hasta);
}

function salidasDe(s: string) {
  return SALIDAS.flatMap((re) => [...s.matchAll(re)]).map((m) => ({
    texto: m[0],
    filtrada: CONSULTA.test(antesDeSalir(s, m.index)),
  }));
}

describe('C-PRUEBAS-SOLO-AUTORIZADOS · ninguna salida se escapa de la pieza', () => {
  it('cada salida a un proveedor de avisos consulta la pieza justo antes', () => {
    const vistas = new Map<string, number>();
    const escapan: string[] = [];
    for (const [f, s] of FUENTES) {
      const salidas = salidasDe(s);
      if (salidas.length) vistas.set(f, salidas.length);
      for (const x of salidas) if (!x.filtrada) escapan.push(`${f}: ${x.texto}`);
    }
    expect(escapan).toEqual([]);
    expect([...vistas].sort()).toEqual([...AVISAN].sort());
  });

  it('el envío de Expo vive en un solo sitio', () => {
    const con = [...FUENTES].filter(([, s]) => s.includes('/push/send')).map(([f]) => f);
    expect(con).toEqual(['notificaciones.ts']);
    expect(FUENTES.get('notificaciones.ts')?.match(/transporte\(ENDPOINT/g)).toHaveLength(1);
  });

  it('ningún archivo nuevo sale a internet sin decir si le avisa a alguien', () => {
    const nuevos = [...FUENTES]
      .filter(([, s]) => /\bfetch\s*[(,;)]/.test(s))
      .map(([f]) => f)
      .filter((f) => !AVISAN.has(f) && !SIN_FILTRO_TODAVIA.has(f) && !NO_AVISAN.has(f));
    expect(nuevos).toEqual([]);
  });

  it('la excepción del correo sigue escrita: la pieza la declara y nadie la da por cubierta', async () => {
    const { CANALES_SIN_FILTRO } = await import('./destinosDePruebas');
    const cubierto = CONSULTA.test(FUENTES.get('correo.ts') ?? '');
    expect(cubierto).toBe(false);
    expect([...CANALES_SIN_FILTRO]).toEqual(['correo']);
    expect([...SIN_FILTRO_TODAVIA.keys()]).toEqual(['correo.ts']);
  });

  it('el detector ve una salida nueva sin filtro y reconoce una con filtro', () => {
    const mala =
      'export async function x(env) {\n  await fetch(`${base}/v25.0/1/messages`, {});\n}';
    const buena = mala.replace(
      '  await',
      "  await exigirAutorizado(env, 'numero', para);\n  await",
    );
    expect(salidasDe(mala)).toMatchObject([{ filtrada: false }]);
    expect(salidasDe(buena)).toMatchObject([{ filtrada: true }]);
  });
});

describe('C-PRUEBAS-SOLO-AUTORIZADOS · el gancho de las pruebas no existe en lo publicado', () => {
  it('ningún archivo del sitio lo nombra', () => {
    const con = [...FUENTES]
      .filter(([, s]) => s.includes('autorizarTodoEnPruebasAutomaticas'))
      .map(([f]) => f);
    expect(con).toEqual(['destinosDePruebas.ts']);
  });

  it('el empaquetado real (como `wrangler deploy --minify`) no lo trae', async () => {
    const r = await build({
      entryPoints: [join(RAIZ, 'index.ts')],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'neutral',
      mainFields: ['workerd', 'worker', 'browser', 'module', 'main'],
      conditions: ['workerd', 'worker', 'browser'],
      external: ['node:*', 'cloudflare:*'],
      loader: { '.sql': 'text', '.html': 'text', '.wasm': 'binary', '.ttf': 'binary' },
      logLevel: 'silent',
    });
    const js = r.outputFiles[0]!.text;
    // Sí trae la pieza; no trae la función que la abre.
    expect(js).toContain('avisos_autorizados_pruebas');
    expect(js).not.toMatch(/function autorizarTodoEnPruebasAutomaticas/);
    // La variable queda en «false» y nadie le escribe otra cosa.
    expect(js.match(/todoEnPruebasAutomaticas\s*=(?!=)/g)).toHaveLength(1);
  }, 60_000);
});
