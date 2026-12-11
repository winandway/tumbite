import { useEffect, useState } from 'react';
import { type Idioma, formatearMonto } from '@tumbite/compartido';

/**
 * C-PROMOCIONES-PANEL (C-FIN-BONO-12DIC): la fecha de fin del regalo de bienvenida de los clientes que
 * Richard fija en el panel. La web la lee del servidor (`/datos/publico`) para anunciar el regalo solo
 * mientras sigue: la misma fecha con que el servidor corta la entrega, nunca una constante.
 * `undefined` mientras carga (se usa la de fábrica); `null` = sin corte.
 */
export type CiudadConRegalo = {
  ciudad: string;
  monto: number;
  moneda: string;
  personas: number;
  vigenciaDias: number;
};
type Publico = {
  bonoBienvenida?: { fin: string | null } | null;
  bienvenidaCiudades?: CiudadConRegalo[];
} | null;

let enCamino: Promise<Publico> | null = null;

function leerPublico(): Promise<Publico> {
  enCamino ??= fetch('/datos/publico')
    .then((r) => (r.ok ? (r.json() as Promise<Publico>) : null))
    .catch(() => null);
  return enCamino;
}

export function leerFinBono(): Promise<string | null | undefined> {
  return leerPublico().then((d) => (d?.bonoBienvenida ? d.bonoBienvenida.fin : undefined));
}

export function useFinBono(): string | null | undefined {
  const [fin, setFin] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let vivo = true;
    void leerFinBono().then((f) => {
      if (vivo) setFin(f);
    });
    return () => {
      vivo = false;
    };
  }, []);
  return fin;
}

/**
 * C-REGALO-ANUNCIO-VIVO: las ciudades donde hoy se regala la bienvenida. Vacía mientras carga o si
 * falla: la web nunca promete un regalo que no le confirmó el servidor.
 */
export function useCiudadesConRegalo(): CiudadConRegalo[] {
  const [ciudades, setCiudades] = useState<CiudadConRegalo[]>([]);
  useEffect(() => {
    let vivo = true;
    void leerPublico().then((d) => {
      if (vivo && Array.isArray(d?.bienvenidaCiudades)) setCiudades(d.bienvenidaCiudades);
    });
    return () => {
      vivo = false;
    };
  }, []);
  return ciudades;
}

/** La frase pública de una ciudad con regalo (la misma en la portada y en las condiciones). */
export function fraseCiudadConRegalo(c: CiudadConRegalo, idioma: Idioma): string {
  const monto = formatearMonto(c.monto, c.moneda, idioma);
  return idioma === 'en'
    ? `In ${c.ciudad}, the first ${c.personas} new customer accounts get ${monto} of Divoox Balance when they confirm their phone number, while spots last.`
    : `En ${c.ciudad}, las primeras ${c.personas} cuentas nuevas de clientes reciben ${monto} de Saldo Divoox al confirmar su celular, hasta agotar el cupo.`;
}
