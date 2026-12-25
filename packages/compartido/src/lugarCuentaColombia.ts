import { datosPais } from './pais/paises';
import { type EstadoDelPais, sinAcentos } from './lugarCuenta';
import { santaMarta } from './pilotoSantaMarta';

/**
 * C-COLOMBIA-APAGADA-HASTA-LA-ORDEN (24 dic 2026) — Colombia. El lugar de residencia de una cuenta
 * colombiana: País → Departamento → Ciudad, con los códigos oficiales DIVIPOLA. Es la pieza del
 * selector para el piloto privado de Santa Marta y está APAGADA: nada de este archivo entra al
 * registro público mientras `colombiaEncendida` no reciba la orden escrita en la configuración.
 *
 * Reglas del piloto: la cuenta se crea con su residencia tal cual; una ciudad sin datos queda
 * «pendiente» y jamás se cambia por otra ciudad ni por otro país.
 */

/** Los 32 departamentos y Bogotá D. C. (código DIVIPOLA de dos cifras). */
export const DEPARTAMENTOS_CO: readonly EstadoDelPais[] = [
  { codigo: '05', nombre: 'Antioquia' },
  { codigo: '08', nombre: 'Atlántico' },
  { codigo: '11', nombre: 'Bogotá D. C.' },
  { codigo: '13', nombre: 'Bolívar' },
  { codigo: '15', nombre: 'Boyacá' },
  { codigo: '17', nombre: 'Caldas' },
  { codigo: '18', nombre: 'Caquetá' },
  { codigo: '19', nombre: 'Cauca' },
  { codigo: '20', nombre: 'Cesar' },
  { codigo: '23', nombre: 'Córdoba' },
  { codigo: '25', nombre: 'Cundinamarca' },
  { codigo: '27', nombre: 'Chocó' },
  { codigo: '41', nombre: 'Huila' },
  { codigo: '44', nombre: 'La Guajira' },
  { codigo: '47', nombre: 'Magdalena' },
  { codigo: '50', nombre: 'Meta' },
  { codigo: '52', nombre: 'Nariño' },
  { codigo: '54', nombre: 'Norte de Santander' },
  { codigo: '63', nombre: 'Quindío' },
  { codigo: '66', nombre: 'Risaralda' },
  { codigo: '68', nombre: 'Santander' },
  { codigo: '70', nombre: 'Sucre' },
  { codigo: '73', nombre: 'Tolima' },
  { codigo: '76', nombre: 'Valle del Cauca' },
  { codigo: '81', nombre: 'Arauca' },
  { codigo: '85', nombre: 'Casanare' },
  { codigo: '86', nombre: 'Putumayo' },
  { codigo: '88', nombre: 'Archipiélago de San Andrés, Providencia y Santa Catalina' },
  { codigo: '91', nombre: 'Amazonas' },
  { codigo: '94', nombre: 'Guainía' },
  { codigo: '95', nombre: 'Guaviare' },
  { codigo: '97', nombre: 'Vaupés' },
  { codigo: '99', nombre: 'Vichada' },
];

/** Ciudades del piloto con datos completos. Las demás existen, pero quedan pendientes. */
export const CIUDADES_CO_CON_DATOS = [
  {
    divipola: santaMarta.divipola,
    departamento: santaMarta.divipola.slice(0, 2),
    nombre: santaMarta.nombre,
    zonaId: santaMarta.id,
    lat: santaMarta.lat,
    lng: santaMarta.lng,
  },
] as const;

/** La orden vive en la configuración del servidor: solo el valor exacto «si» enciende Colombia. */
export const CLAVE_COLOMBIA_ENCENDIDA = 'colombia_piloto_encendido';
export const colombiaEncendida = (valor: string | null | undefined): boolean => valor === 'si';

export function departamentosDeColombia(encendida: boolean): readonly EstadoDelPais[] {
  return encendida ? DEPARTAMENTOS_CO : [];
}

export type LugarColombia = {
  pais: 'CO';
  departamento: string;
  ciudad: string;
  /** Código DIVIPOLA de cinco cifras: las dos primeras son el departamento. */
  divipola: string;
  moneda: string;
  zonaHoraria: string;
  prefijo: string;
  /** La zona del piloto si la ciudad tiene datos; null = pendiente (nunca otra ciudad). */
  zonaId: string | null;
  estado: 'piloto' | 'pendiente';
};

/**
 * Lee un lugar colombiano que llegó de fuera. Devuelve null con Colombia apagada, con un
 * departamento que no existe o con un código que no es de ese departamento.
 */
export function leerLugarColombia(x: unknown, encendida: boolean): LugarColombia | null {
  if (!encendida || !x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  if (String(o.pais ?? '').toUpperCase() !== 'CO') return null;
  const pais = datosPais('CO');
  if (!pais) return null;
  const departamento = String(o.departamento ?? '');
  if (!DEPARTAMENTOS_CO.some((d) => d.codigo === departamento)) return null;
  const divipola = String(o.divipola ?? '');
  if (!/^\d{5}$/.test(divipola) || !divipola.startsWith(departamento)) return null;
  const ciudad = typeof o.ciudad === 'string' ? o.ciudad.trim().slice(0, 80) : '';
  if (ciudad.length < 2) return null;
  const conDatos = CIUDADES_CO_CON_DATOS.find((c) => c.divipola === divipola);
  // Un código con datos tiene que llegar con SU nombre: nadie se cuela en el piloto con otro.
  if (conDatos && sinAcentos(conDatos.nombre) !== sinAcentos(ciudad)) return null;
  return {
    pais: 'CO',
    departamento,
    ciudad: conDatos?.nombre ?? ciudad,
    divipola,
    moneda: pais.monedaCobro,
    zonaHoraria: pais.zonaHoraria,
    prefijo: pais.prefijo,
    zonaId: conDatos?.zonaId ?? null,
    estado: conDatos ? 'piloto' : 'pendiente',
  };
}

/** «Santa Marta, Magdalena»: como se le muestra a la persona y al equipo. */
export function lugarColombiaEscrito(l: Pick<LugarColombia, 'departamento' | 'ciudad'>): string {
  const d = DEPARTAMENTOS_CO.find((x) => x.codigo === l.departamento);
  return d ? `${l.ciudad}, ${d.nombre}` : l.ciudad;
}
