import {
  type OneOpcion,
  type OnePunto,
  esAqui,
  esCasa,
  esTrabajo,
  lugarBloqueado,
  lugarLlano,
  lugarParaBuscar,
} from '@tumbite/compartido';

/**
 * C-DIVOOX-ONE-LUGARES (13 dic 2026) — todos los países. Cómo Divoox One entiende un lugar dicho con
 * palabras, en este orden:
 * 1. «aquí» (o nada): donde está la persona ahora (la ubicación que manda la app).
 * 2. Sus lugares guardados: «casa» y «trabajo» (y los que nombró ella). Si falta casa o trabajo, se le
 *    pide UNA vez.
 * 3. La búsqueda de siempre de la app (la MISMA ruta): primero la lista propia de su ciudad y los
 *    sectores de precio fijo; al final, el buscador de mapas, centrado en su ciudad.
 * 4. Con duda (varios lugares posibles), botones para tocar uno, sin volver a hablar.
 */
export type Subpedido = (
  metodo: 'GET' | 'POST',
  ruta: string,
  cuerpo?: unknown,
  cabeceras?: Record<string, string>,
) => Promise<{ estado: number; datos: Record<string, unknown> }>;

export type Ubicacion = { lat: number; lng: number } | null;

export type LugarResuelto =
  | { tipo: 'punto'; punto: OnePunto }
  | { tipo: 'duda'; opciones: OneOpcion[] }
  | { tipo: 'falta'; cual: 'casa' | 'trabajo' }
  | { tipo: 'sin_ubicacion' }
  | { tipo: 'no_encontrado'; texto: string };

type Guardado = { etiqueta: string; direccion: string; lat: number | null; lng: number | null };
type Sugerencia = { id: string; texto: string; principal?: string; secundario?: string };

/** Botones como mucho, cuando hay duda. */
export const OPCIONES_MAX = 4;

export async function lugaresGuardadosDe(db: D1Database, usuarioId: string): Promise<Guardado[]> {
  const { results } = await db
    .prepare(
      'SELECT etiqueta, direccion, lat, lng FROM direcciones_cliente WHERE usuario_id = ? ORDER BY usada_en DESC LIMIT 10',
    )
    .bind(usuarioId)
    .all<Guardado>();
  // C-LUGARES-SANCIONADOS: igual que en «Mis direcciones».
  return results.filter((g) => !lugarBloqueado(g));
}

const conPunto = (g: Guardado) => g.lat != null && g.lng != null && Boolean(g.direccion.trim());

/** El punto de una sugerencia elegida (un botón o la única que hubo), por la ruta de siempre. */
export async function puntoDeOpcion(
  sub: Subpedido,
  id: string,
  nombre: string,
): Promise<OnePunto | null> {
  const r = await sub('GET', `/datos/lugares/punto/${encodeURIComponent(id)}`);
  const p = r.datos.punto as { lat?: number; lng?: number } | undefined;
  if (r.estado !== 200 || typeof p?.lat !== 'number' || typeof p.lng !== 'number') return null;
  const direccion = String(r.datos.direccion ?? nombre);
  return { nombre: nombre || direccion, lat: p.lat, lng: p.lng, direccion };
}

export async function resolverLugar(
  sub: Subpedido,
  guardados: Guardado[],
  texto: string,
  ubicacion: Ubicacion,
  idioma: 'es' | 'en',
): Promise<LugarResuelto> {
  if (esAqui(texto)) {
    if (!ubicacion) return { tipo: 'sin_ubicacion' };
    return {
      tipo: 'punto',
      punto: {
        nombre: idioma === 'en' ? 'Your location' : 'Tu ubicación',
        ...ubicacion,
        direccion: idioma === 'en' ? 'Your current location' : 'Tu ubicación actual',
      },
    };
  }
  const llano = lugarLlano(texto);
  const cual = esCasa({ etiqueta: llano })
    ? 'casa'
    : esTrabajo({ etiqueta: llano })
      ? 'trabajo'
      : null;
  const propio =
    guardados.find((g) =>
      cual === 'casa'
        ? esCasa(g)
        : cual === 'trabajo'
          ? esTrabajo(g)
          : lugarLlano(g.etiqueta) === llano,
    ) ?? null;
  if (propio && conPunto(propio))
    return {
      tipo: 'punto',
      punto: {
        // Casa y Trabajo se dicen en el idioma de la persona, como en la fila de lugares de la app.
        nombre: esCasa(propio)
          ? idioma === 'en'
            ? 'Home'
            : 'Casa'
          : esTrabajo(propio)
            ? idioma === 'en'
              ? 'Work'
              : 'Trabajo'
            : propio.etiqueta,
        lat: Number(propio.lat),
        lng: Number(propio.lng),
        direccion: propio.direccion,
      },
    };
  if (cual) return { tipo: 'falta', cual };
  // La búsqueda de siempre de la app: lista propia de la ciudad, sectores y buscador de mapas.
  // C-DIRECCION-LARGA: va entero; la ruta recorta, y necesita el final para ver el país.
  const q = new URLSearchParams({ q: lugarParaBuscar(texto) });
  if (ubicacion) {
    q.set('lat', String(ubicacion.lat));
    q.set('lng', String(ubicacion.lng));
  }
  const r = await sub('GET', `/datos/lugares/sugerencias?${q.toString()}`);
  const lista = r.estado === 200 ? ((r.datos.sugerencias as Sugerencia[] | undefined) ?? []) : [];
  if (!lista.length) return { tipo: 'no_encontrado', texto };
  const nombre = (s: Sugerencia) => s.principal ?? s.texto;
  const iguales = lista.filter((s) => lugarLlano(nombre(s)) === llano);
  const unica = lista.length === 1 ? lista[0] : iguales.length === 1 ? iguales[0] : null;
  if (unica) {
    const punto = await puntoDeOpcion(sub, unica.id, nombre(unica));
    return punto ? { tipo: 'punto', punto } : { tipo: 'no_encontrado', texto };
  }
  return {
    tipo: 'duda',
    opciones: lista.slice(0, OPCIONES_MAX).map((s) => ({
      id: s.id,
      texto: nombre(s),
      ...(s.principal && s.secundario ? { detalle: s.secundario } : {}),
    })),
  };
}
