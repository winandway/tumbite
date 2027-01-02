import { describe, expect, it } from 'vitest';
import { app } from '../app';
import { CABECERA_CELDA, TODAS } from '../celdas';
import { carabobo } from '../pruebas/carabobo';

/**
 * C-COLAS-DE-TODOS-LOS-ESTADOS (18 dic 2026, Gerencia antes de mudar Carabobo) — Venezuela y todos ·
 * servidor y panel. «Nada se muda si el equipo pierde de vista una cola»: cada lectura del equipo
 * (las listas, las colas, los contadores del menú y la campana, el tablero en vivo) muestra después de
 * mudar Carabobo a su base EXACTAMENTE lo que mostraba antes, cuando todo vivía en la central. La prueba
 * recorre todas las lecturas sin parámetros de /datos/admin con un papel nuevo, una deuda, un ticket y un
 * conductor de Valencia, y compara las dos fotos (sin el `_celda` que el panel usa para escribir).
 */

/** Lo que cambia solo porque pasó el tiempo o porque ahora hay más bases (no es una cola). */
const DEL_RELOJ =
  /^(generadoEn|generado_en|ahora|hoy|servidor|medidoEn|calculadoEn|leidoEn|_celda|siguiente|firma)$/;
// (`firma` es la marca de cambio de Verificaciones: después de mudar junta la de cada base; el panel solo
// mira si cambió. Lo que sí se compara de esa marca es lo que hace sonar la alarma: lo último y quién.)

/**
 * Lecturas que describen las propias bases o el reloj del sistema, no una cola del equipo: después de
 * mudar, por fuerza, cuentan otra cosa. Cada una con su motivo.
 */
const DESCRIBEN_LAS_BASES: Record<string, string> = {
  '/datos/admin/celdas': 'el estado de cada base: después de mudar hay una más',
  '/datos/admin/medidor': 'mide la carga de cada base',
  '/datos/admin/bases': 'mide cada base',
  '/datos/admin/estados-pausa':
    'qué estados están encendidos y en pausa: antes de mudar no había ninguno',
  '/datos/admin/errores':
    'los errores que provocan las propias lecturas de esta prueba (sin la ciudad que piden)',
  '/datos/admin/estado-publico': 'la página de estado de la plataforma: una sola, en la central',
};

/**
 * C-GASTOS-TODOS-LOS-ESTADOS: en «Gastos» lo fijo se reparte por segundos y el periodo termina «ahora»:
 * se compara lo enviado y lo que costó (el total sin lo fijo). La lista `estados` dice qué bases sumó:
 * después de mudar, por fuerza, nombra Carabobo. Igual `porEstado` de cada límite: solo dice que ya hay
 * más de una base llevando esa cuenta. Lo usado de cada límite sí se compara.
 */
function sinElReloj(ruta: string, datos: unknown): unknown {
  if (ruta !== '/datos/admin/gastos' || !datos || typeof datos !== 'object') return datos;
  const g = structuredClone(datos) as {
    estados?: unknown;
    limites: { porEstado?: true }[];
    periodos: Record<string, { totalUsd: number; fijosUsd: number; hasta?: string }>;
  };
  delete g.estados;
  for (const l of g.limites) delete l.porEstado;
  for (const p of Object.values(g.periodos)) {
    p.totalUsd = Math.round((p.totalUsd - p.fijosUsd) * 10_000) / 10_000;
    p.fijosUsd = 0;
    delete p.hasta;
  }
  return g;
}

function normal(v: unknown): unknown {
  if (Array.isArray(v))
    return v.map(normal).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
  if (v && typeof v === 'object')
    return Object.fromEntries(
      Object.entries(v)
        .filter(([k]) => !DEL_RELOJ.test(k))
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([k, x]) => [k, normal(x)]),
    );
  return v;
}

/** Dónde difieren dos respuestas: el camino de cada dato distinto. */
function diferencias(a: unknown, b: unknown, camino = '', fuera: string[] = []): string[] {
  if (fuera.length > 6) return fuera;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) fuera.push(`${camino}: ${a.length} filas → ${b.length}`);
    else a.forEach((x, i) => diferencias(x, b[i], `${camino}[${i}]`, fuera));
  } else if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)]))
      diferencias(Reflect.get(a, k), Reflect.get(b, k), `${camino}.${k}`, fuera);
  } else if (JSON.stringify(a) !== JSON.stringify(b))
    fuera.push(
      `${camino}: ${JSON.stringify(a)?.slice(0, 60)} → ${JSON.stringify(b)?.slice(0, 60)}`,
    );
  return fuera;
}

/** Las filas que salen dos veces (la de la central y su copia en el estado). */
function repetidas(v: unknown, hondo = 0, fuera: string[] = []): string[] {
  if (hondo > 6) return fuera;
  if (Array.isArray(v)) {
    const vistos = new Set<string>();
    for (const x of v) {
      const id =
        x && typeof x === 'object' && !Array.isArray(x) ? (x as { id?: unknown }).id : undefined;
      if (typeof id === 'string' || typeof id === 'number') {
        if (vistos.has(String(id))) fuera.push(String(id));
        vistos.add(String(id));
      }
      repetidas(x, hondo + 1, fuera);
    }
  } else if (v && typeof v === 'object')
    for (const x of Object.values(v)) repetidas(x, hondo + 1, fuera);
  return fuera;
}

const LECTURAS = [
  '/datos/panel/avisos',
  // Con su filtro, como las pide el panel.
  '/datos/admin/repartidores?zona=VE-CAR-VALENCIA',
  '/datos/admin/avisos-conductores/alcance?pais=VE',
  '/datos/admin/avisos-conductores/alcance?zona=VE-CAR-VALENCIA',
  ...new Set(
    app.routes
      .filter((r) => r.method === 'GET')
      .map((r) => r.path)
      .filter((p) => /^\/datos\/admin\/[a-z0-9/_-]+$/.test(p) && !(p in DESCRIBEN_LAS_BASES)),
  ),
].sort();

describe('C-COLAS-DE-TODOS-LOS-ESTADOS: el equipo ve lo mismo antes y después de mudar Carabobo', () => {
  it('cada lista, cola y contador del equipo muestra lo de Carabobo, sin perder ni repetir nada', async () => {
    const c = await carabobo();
    const { m, admin, valencia } = c;
    // Un papel nuevo de Valencia por revisar, como el que sube un conductor recién registrado.
    await m.DB.prepare(
      `INSERT INTO conductor_documentos (id, conductor_id, tipo, clave, estado)
         VALUES ('doc-nuevo-valencia', ?, 'certificado_medico', 'docs/doc-nuevo-valencia.jpg', 'pendiente')`,
    )
      .bind(valencia.rep.id)
      .run();
    // Y lo que sigue en la central (otra ciudad): un cliente con su ticket y un conductor nuevo, para que
    // cada conteo junte de verdad las dos bases.
    const otro = await m.cuenta('cliente', 'Cliente de la central');
    await m.cuenta('repartidor', 'Conductor de la central');
    await m.DB.prepare(
      `INSERT INTO tickets (id, codigo, tipo, nombre, correo, pais, ciudad, idioma, asunto, datos_json, usuario_id)
       VALUES ('t-central', 'tcen0001', 'soporte', 'Cliente de la central', 'otro@prueba.invalid', 'US', 'Miami', 'en',
               'Where is my order', '{}', ?)`,
    )
      .bind(otro.id)
      .run();
    // C-GASTOS-TODOS-LOS-ESTADOS: lo que costó escribirle a una cuenta de Valencia (un código por
    // WhatsApp entregado, un SMS y un correo) y a una de la central (un SMS). «Gastos» suma todo igual
    // antes y después de mudar.
    for (const [id, quien, proveedor, entrega] of [
      ['sms-valencia-wa', valencia.rep.id, 'whatsapp', 'delivered'],
      ['sms-valencia-sms', valencia.rep.id, 'sms_masivo', null],
      ['sms-central', otro.id, 'twilio', null],
    ] as const)
      await m.DB.prepare(
        `INSERT INTO sms_enviados (id, usuario_id, tipo, estado, proveedor, entrega, prefijo_destino)
         VALUES (?, ?, 'codigo', 'enviado', ?, ?, ?)`,
      )
        .bind(id, quien, proveedor, entrega, quien === otro.id ? '1305' : '5841')
        .run();
    await m.DB.prepare(
      `INSERT INTO comunicaciones (usuario_id, id, canal, asunto, estado) VALUES (?, 'correo-valencia', 'correo', 'Tu código', 'enviado')`,
    )
      .bind(valencia.rep.id)
      .run();
    const foto = async (cabeceras: Record<string, string>) => {
      const r = new Map<string, { estado: number; datos: unknown }>();
      for (const ruta of LECTURAS) {
        const { estado, datos } = await m.llamar('GET', ruta, undefined, admin.token, cabeceras);
        r.set(ruta, { estado, datos });
      }
      return r;
    };
    // Algunas lecturas arreglan algo la primera vez (la ciudad de un conductor que no la tenía): la foto de
    // «antes» es la segunda, ya quieta.
    await foto({});
    const antes = await foto({});
    // Las colas que Gerencia nombró tienen que traer lo de Valencia ya antes de mudar (si no, la
    // comparación no prueba nada).
    const texto = (ruta: string) => JSON.stringify(antes.get(ruta)?.datos ?? null);
    expect(texto('/datos/admin/repartidores')).toContain('Conductor Valencia');
    expect(texto('/datos/admin/tickets')).toContain('"t-car"');
    await c.mudar();
    const despues = await foto({ [CABECERA_CELDA]: TODAS });
    const distintas: string[] = [];
    const conRepetidas: string[] = [];
    for (const ruta of LECTURAS) {
      const a0 = antes.get(ruta)!;
      const d0 = despues.get(ruta)!;
      const a = { ...a0, datos: sinElReloj(ruta, a0.datos) };
      const d = { ...d0, datos: sinElReloj(ruta, d0.datos) };
      const rep = repetidas(d.datos);
      if (rep.length) conRepetidas.push(`${ruta}: ${rep.slice(0, 3).join(', ')}`);
      if (
        a.estado !== d.estado ||
        JSON.stringify(normal(a.datos)) !== JSON.stringify(normal(d.datos))
      )
        distintas.push(
          `${ruta} (${a.estado} → ${d.estado})\n    ${diferencias(normal(a.datos), normal(d.datos)).join('\n    ')}`,
        );
    }
    expect(conRepetidas).toEqual([]);
    expect(distintas.join('\n')).toBe('');
    // Lo de Carabobo y lo de la central, sumados: el menú cuenta los dos tickets.
    const { menu } = despues.get('/datos/panel/avisos')!.datos as {
      menu?: { clave: string; cantidad: number }[];
    };
    expect(menu?.find((x) => x.clave === 'tickets')?.cantidad).toBe(2);
    // «Gastos» sumó Carabobo: lo dice, y no falta ninguna base.
    const gastos = despues.get('/datos/admin/gastos')!.datos as {
      estados: string[];
      faltan: string[];
      periodos: { hoy: { lineas: { canal: string; cantidad: number }[] } };
    };
    expect(gastos.estados).toEqual(['Carabobo']);
    expect(gastos.faltan).toEqual([]);
    const enviados = (canal: string) =>
      gastos.periodos.hoy.lineas
        .filter((l) => l.canal === canal)
        .reduce((s, l) => s + l.cantidad, 0);
    expect([enviados('whatsapp'), enviados('sms'), enviados('correo')]).toEqual([1, 2, 1]);
  }, 240_000);
});
