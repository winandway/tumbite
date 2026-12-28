import { type PedirLugares, type SugerenciaDireccion, llanoLugar } from '@tumbite/compartido';

/**
 * Lo que ya se encontró. Vive fuera de la pantalla: si se dibuja otra vez entre la búsqueda y el toque
 * (llegó la ciudad, por ejemplo), el barrio tocado conserva su punto y su nombre.
 */
const encontrados = new Map<string, Barrio>();
/** El nombre de cada sugerencia del mapa: al elegirla no se cambia por el código postal. */
const nombres = new Map<string, string>();

/**
 * C-CAMIONES-BARRIOS (Richard, 27 dic 2026: buscó el barrio Rosa Virginia y no salía) — Venezuela,
 * visible desde cualquier país. En Camiones la casilla sugiere primero los barrios de la ciudad por su
 * nombre, después las direcciones del mapa, y al final deja usar lo que la persona escribió y marcar el pin.
 */
type Barrio = { nombre: string; punto: { lat: number; lng: number } | null };
type Punto = { punto: { lat: number; lng: number }; direccion: string };
type Sugerencias = { sugerencias: SugerenciaDireccion[]; sinServicio?: boolean };

const BARRIO = 'barrio:';
const ESCRITO = 'escrito:';

export function buscadorConBarrios({
  pedir,
  zona,
  ciudad,
  usarEscrito,
  alSinPunto,
  alTocar,
}: {
  pedir: PedirLugares;
  zona: string;
  ciudad: string;
  /** «Usar «Rosa Virginia» y marcarlo en el mapa». */
  usarEscrito: (texto: string) => string;
  /** Ese nombre no tiene punto en ningún mapa: la persona pone el pin. */
  alSinPunto: (nombre: string) => void;
  /**
   * C-CAMIONES-ASISTENTE: tocó un lugar que sí tiene punto. Se llama dentro del mismo toque, antes de
   * traer el punto: así la pregunta siguiente sale ya y Safari le deja abrir el teclado.
   */
  alTocar?: () => void;
}): PedirLugares {
  const conCiudad = (nombre: string) => (ciudad ? `${nombre}, ${ciudad}` : nombre);

  const sugerir = async (ruta: string): Promise<Sugerencias> => {
    const escrito = new URL(ruta, 'https://divoox.com').searchParams.get('q') ?? '';
    const [barrios, mapa] = await Promise.allSettled([
      pedir<{ barrios: Barrio[] }>(
        'GET',
        `/datos/camiones/barrios?${new URLSearchParams({ zona, q: escrito }).toString()}`,
      ),
      pedir<Sugerencias>('GET', ruta),
    ]);
    if (mapa.status === 'fulfilled' && mapa.value.sinServicio) return mapa.value;
    const suyos = barrios.status === 'fulfilled' ? barrios.value.barrios : [];
    if (mapa.status === 'fulfilled')
      for (const x of mapa.value.sugerencias)
        nombres.set(x.id, (x.principal ?? x.texto.split(',')[0] ?? '').trim());
    for (const b of suyos) encontrados.set(`${zona}|${BARRIO}${b.nombre}`, b);
    return {
      sugerencias: [
        ...suyos.map((b) => ({ id: `${BARRIO}${b.nombre}`, texto: conCiudad(b.nombre) })),
        ...(mapa.status === 'fulfilled' ? mapa.value.sugerencias : []),
        ...(escrito.length >= 3
          ? [{ id: `${ESCRITO}${escrito}`, texto: usarEscrito(escrito) }]
          : []),
      ],
    };
  };

  const elegir = async (ruta: string): Promise<Punto> => {
    const id = decodeURIComponent(ruta.split('?')[0]?.split('/').pop() ?? '');
    const propio = id.startsWith(BARRIO) || id.startsWith(ESCRITO);
    if (!propio || encontrados.get(`${zona}|${id}`)?.punto) alTocar?.();
    if (!propio) {
      const d = await pedir<Punto>('GET', ruta);
      const nombre = nombres.get(id) ?? '';
      const loDice = llanoLugar(d.direccion).includes(llanoLugar(nombre));
      return loDice ? d : { ...d, direccion: `${nombre}, ${d.direccion}` };
    }
    const barrio = encontrados.get(`${zona}|${id}`);
    if (barrio?.punto) return { punto: barrio.punto, direccion: conCiudad(barrio.nombre) };
    alSinPunto(barrio ? conCiudad(barrio.nombre) : id.slice(ESCRITO.length));
    throw new Error('sin punto');
  };

  return ((_metodo: 'GET', ruta: string) =>
    ruta.startsWith('/datos/lugares/sugerencias')
      ? sugerir(ruta)
      : elegir(ruta)) as unknown as PedirLugares;
}
