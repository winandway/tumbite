import { useEffect, useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';

/**
 * C-PANICO-ANTES-DE-ACTIVAR (6 dic 2026, Gerencia) — todos los países. Los textos únicos del aviso de
 * «zona sin responsable de pánico», para que el equipo lo vea ANTES de activar conductores (en Zonas,
 * al abrir un servicio en una ciudad, al cambiar a alguien de ciudad y en la ficha del conductor que se
 * va a aprobar). Si a la zona se le copió el responsable de otra ciudad, se pide confirmarlo.
 */
export const T_PANICO = {
  es: {
    sinResponsable: 'Esta zona no tiene responsable de pánico: ponlo antes de activar conductores.',
    sinResponsableCiudad: (zona: string) =>
      `${zona} no tiene responsable de pánico: ponlo antes de activar conductores.`,
    pideTelefono:
      'Escribe su celular en «Responsable de la zona», aquí abajo, y vuelve a activarla.',
    irAZonas: 'Cárgalo en Zonas (Responsable de la zona).',
    siSigues:
      'Si sigues, su pánico le llega al equipo central hasta que su equipo local acepte ser el contacto.',
    atiendeLocal: (zona: string, plazo: number) =>
      `${zona} todavía no tiene contacto de pánico. Lo está resolviendo su equipo local desde su panel; si en ${plazo} horas nadie lo hace, te llega en el Resumen.`,
    heredado: (de: string) =>
      `El responsable de pánico se copió de ${de} para que nadie quede sin ayuda. Confírmalo o pon el de esta zona.`,
    heredadoCiudad: (zona: string, de: string) =>
      `${zona}: el responsable de pánico se copió de ${de}. Confírmalo o pon el de esta zona en Zonas.`,
    heredadas: 'Zonas con el responsable de pánico copiado de otra ciudad (por confirmar)',
  },
  en: {
    sinResponsable: 'This zone has no panic contact: add one before activating drivers.',
    sinResponsableCiudad: (zona: string) =>
      `${zona} has no panic contact: add one before activating drivers.`,
    pideTelefono: 'Enter their cell phone in “Zone lead” below, then turn it on again.',
    irAZonas: 'Add it in Zones (Zone lead).',
    siSigues:
      'If you continue, its panic alerts go to the central team until its local team agrees to be the contact.',
    atiendeLocal: (zona: string, plazo: number) =>
      `${zona} has no panic contact yet. Its local team is handling it from their panel; if no one does within ${plazo} hours, it shows up in your Summary.`,
    heredado: (de: string) =>
      `The panic contact was copied from ${de} so no one is left without help. Confirm it or add this zone’s own.`,
    heredadoCiudad: (zona: string, de: string) =>
      `${zona}: the panic contact was copied from ${de}. Confirm it or add this zone’s own in Zones.`,
    heredadas: 'Zones with a panic contact copied from another city (to confirm)',
  },
};

type PanicoZona =
  | { zona: null }
  | {
      zona: { id: string; nombre: string };
      sinResponsable: boolean;
      heredadoDe: string;
      /** C-AVISOS-ZONA-LOCALES: lo tiene el equipo de la zona, dentro de su plazo. */
      atiendeLocal?: boolean;
    };

/**
 * En la ficha del conductor (Verificaciones y su ficha): avisa ANTES de aprobarlo si su zona no tiene
 * responsable de pánico, o si el que tiene se copió de otra zona. Solo lee; `vuelta` lo vuelve a mirar
 * después de cada decisión.
 */
export function AvisoPanicoConductor({
  id,
  idioma,
  vuelta,
}: {
  id: string;
  idioma: Idioma;
  vuelta?: number;
}) {
  const t = enIdioma(T_PANICO, idioma);
  const [d, setD] = useState<PanicoZona | null>(null);
  useEffect(() => {
    let vivo = true;
    pedir<PanicoZona>('GET', `/datos/admin/conductores/${id}/panico-zona`)
      .then((r) => vivo && setD(r))
      // Sin permiso o sin red no se inventa nada: el aviso simplemente no sale.
      .catch(() => vivo && setD(null));
    return () => {
      vivo = false;
    };
  }, [id, vuelta]);
  if (!d?.zona) return null;
  // C-AVISOS-ZONA-LOCALES: mientras el equipo de la zona lo tiene en su plazo, aquí solo se informa.
  if (d.sinResponsable && d.atiendeLocal)
    return (
      <p className="pista" role="status" data-testid="aviso-panico-conductor">
        {t.atiendeLocal(d.zona.nombre, 24)}
      </p>
    );
  if (d.sinResponsable)
    return (
      <p className="error-general" role="alert" data-testid="aviso-panico-conductor">
        {t.sinResponsableCiudad(d.zona.nombre)} {t.irAZonas}
      </p>
    );
  if (d.heredadoDe)
    return (
      <p className="pista" role="status" data-testid="aviso-panico-conductor">
        {t.heredadoCiudad(d.zona.nombre, d.heredadoDe)}
      </p>
    );
  return null;
}
