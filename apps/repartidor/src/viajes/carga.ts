/**
 * C-CARGA (8 dic 2026, orden de Richard: «que quede funcional dentro de la aplicación… todo lo de los
 * camiones») — todos los países. Lo que Driver dice de un pedido de «Carga y mudanzas», sin React
 * para probarlo en node. Por dentro Carga es un envío (foto de la carga para iniciar y PIN de quien
 * recibe); la oferta y el viaje dicen además el vehículo que pidió el cliente y cuántos ayudantes.
 */
import { esServicioDeEnvio, textoVehiculoCarga } from '@tumbite/compartido';
import pickup from '../../assets/carga/carga-pickup.png';
import van from '../../assets/carga/carga-van.png';
import camion350 from '../../assets/carga/carga-350.png';
import cava from '../../assets/carga/carga-cava.png';
import mudanza from '../../assets/carga/carga-mudanza.png';

type Idioma = 'es' | 'en';
const idiomaDe = (i: string): Idioma => (i === 'en' ? 'en' : 'es');

/** ¿Este servicio va por el circuito del envío (Envíos y Carga)? */
export const esServicioConEnvio = (servicio: string | null | undefined): boolean =>
  esServicioDeEnvio(servicio);

/** Los dibujos de cada vehículo de carga: los mismos del cliente (candado en carga.test.ts). */
export const DIBUJO_VEHICULO_CARGA: ReadonlyMap<string, number> = new Map([
  ['pickup', pickup],
  ['van', van],
  ['camion_350', camion350],
  ['camion_cerrado', cava],
  ['camion_mudanza', mudanza],
]);

const textoAyudantes = (n: number, i: Idioma) =>
  i === 'en' ? (n === 1 ? '1 helper' : `${n} helpers`) : n === 1 ? '1 ayudante' : `${n} ayudantes`;

/**
 * El vehículo pedido, su capacidad y los ayudantes («2 ayudantes»; sin ayudantes, null). Solo para
 * Carga y con un vehículo que existe; si no, null.
 */
export function detalleCarga(
  v: { servicio?: string | null; categoria?: string | null; ayudantes?: number | null },
  idioma: string,
): { vehiculo: string; nombre: string; capacidad: string; ayudantes: string | null } | null {
  if (v.servicio !== 'carga' || !v.categoria) return null;
  const i = idiomaDe(idioma);
  const texto = textoVehiculoCarga(v.categoria, i);
  if (!texto) return null;
  const n = Math.max(0, Math.floor(v.ayudantes ?? 0));
  return {
    vehiculo: v.categoria,
    nombre: texto.nombre,
    capacidad: texto.capacidad,
    ayudantes: n > 0 ? textoAyudantes(n, i) : null,
  };
}

/** La etiqueta del viaje en curso: «Carga · Camión 350», «Envío», «Viaje · Moto», «Viaje · Carro». */
export function etiquetaServicioViaje(
  v: { servicio?: string | null; categoria?: string | null },
  idioma: string,
): string {
  const en = idiomaDe(idioma) === 'en';
  if (v.servicio === 'carga') {
    const vehiculo = v.categoria ? textoVehiculoCarga(v.categoria, en ? 'en' : 'es') : null;
    const base = en ? 'Cargo' : 'Carga';
    return vehiculo ? `${base} · ${vehiculo.nombre}` : base;
  }
  if (v.servicio === 'envios') return en ? 'Package delivery' : 'Envío';
  if (v.servicio === 'moto' || !v.servicio) return en ? 'Ride · Moto' : 'Viaje · Moto';
  return en ? 'Ride · Car' : 'Viaje · Carro';
}

type TextosViaje<O, A> = {
  oferta: O;
  ofertaEnvio: Partial<O>;
  ofertaCarga: Partial<O>;
  activo: A;
  activoEnvio: Partial<A>;
  activoCarga: Partial<A>;
};

/** Los textos de la oferta según el servicio: un envío habla del paquete; una carga, de la carga. */
export function textosOfertaDe<O, A>(textos: TextosViaje<O, A>, servicio?: string | null): O {
  if (servicio === 'carga')
    return { ...textos.oferta, ...textos.ofertaEnvio, ...textos.ofertaCarga };
  if (servicio === 'envios') return { ...textos.oferta, ...textos.ofertaEnvio };
  return textos.oferta;
}

/** Los textos del viaje en curso según el servicio (mismo criterio que la oferta). */
export function textosActivoDe<O, A>(textos: TextosViaje<O, A>, servicio?: string | null): A {
  if (servicio === 'carga')
    return { ...textos.activo, ...textos.activoEnvio, ...textos.activoCarga };
  if (servicio === 'envios') return { ...textos.activo, ...textos.activoEnvio };
  return textos.activo;
}
