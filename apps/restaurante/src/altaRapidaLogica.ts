import { TIPOS_COMERCIO, type TipoComercio, esquemaMiRestaurante } from '@tumbite/compartido';

/**
 * C-ALTA-NATIVA (14 dic 2026) — todos los países. Lo único que pide el alta del negocio en la app:
 * qué vende, el nombre y la dirección. El teléfono es opcional; el horario y la portada, después.
 */
export type FormAlta = {
  tipo: string;
  nombre: string;
  direccion: string;
  lat: string;
  lng: string;
  telefono: string;
};

/**
 * C-MERCHANT-SIN-DORMIDOS (14 dic 2026): `abiertos` son los tipos que se pueden registrar hoy (los
 * da el servidor, `GET /datos/mi-restaurante/tipos`). Un tipo de tienda con su servicio apagado en
 * todas partes da `tipoCerrado`, con su motivo en pantalla.
 */
export function faltaEnAlta(
  v: FormAlta,
  abiertos: readonly string[] = TIPOS_COMERCIO,
): 'tipo' | 'tipoCerrado' | 'nombre' | 'direccion' | 'punto' | null {
  if (!(TIPOS_COMERCIO as readonly string[]).includes(v.tipo)) return 'tipo';
  if (!abiertos.includes(v.tipo)) return 'tipoCerrado';
  if (v.nombre.trim().length < 2) return 'nombre';
  if (v.direccion.trim().length < 5) return 'direccion';
  // C-ALTA-CON-PUNTO (14 dic 2026): sin el punto de una sugerencia, el negocio caía en la ciudad por
  // defecto (Miami): una recargadora de Guayana veía los tamaños, la moneda y los modos de EE. UU.
  if (!(v.lat.trim() && v.lng.trim())) return 'punto';
  return null;
}

const numero = (x: string) => (x.trim() && Number.isFinite(Number(x)) ? Number(x) : null);

/** Los tipos que se pintan en el alta, en el orden de siempre. Sin respuesta del servidor, el restaurante. */
export function tiposDelAlta(abiertos: readonly string[] | null | undefined): TipoComercio[] {
  const lista = Array.isArray(abiertos) ? abiertos : ['restaurante'];
  return TIPOS_COMERCIO.filter((t) => t === 'restaurante' || lista.includes(t));
}

/** El cuerpo de `PUT /datos/mi-restaurante`, validado con el mismo esquema del servidor. */
export function datosAltaRapida(v: FormAlta) {
  const lat = numero(v.lat);
  const lng = numero(v.lng);
  return esquemaMiRestaurante.parse({
    nombre: v.nombre.trim(),
    direccion: v.direccion.trim(),
    telefono: v.telefono.trim(),
    lat: lat != null && lng != null ? lat : null,
    lng: lat != null && lng != null ? lng : null,
    tipoComercio: v.tipo,
  });
}
