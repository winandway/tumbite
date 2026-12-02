import type { Idioma } from '@tumbite/compartido';
import { Insignia } from './diseno/Insignia';

/**
 * C-LISTAS-MAS-NUEVO-ARRIBA (1 dic 2026, Richard por Gerencia): en Clientes y Repartidores, la cuenta
 * que se creó HOY (en la hora de quien mira) lleva «Nuevo hoy». `alta` viene de la base, en UTC
 * («2026-12-02 01:48:16»).
 */
export function esDeHoy(alta: string | null | undefined, ahora = new Date()): boolean {
  if (!alta) return false;
  const d = new Date(`${alta.replace(' ', 'T')}${/Z|[+-]\d\d:?\d\d$/.test(alta) ? '' : 'Z'}`);
  if (Number.isNaN(d.getTime())) return false;
  return (
    d.getFullYear() === ahora.getFullYear() &&
    d.getMonth() === ahora.getMonth() &&
    d.getDate() === ahora.getDate()
  );
}

export function NuevoHoy({ alta, idioma }: { alta?: string | null; idioma: Idioma }) {
  if (!esDeHoy(alta)) return null;
  return (
    <Insignia tono="hecho" testId="nuevo-hoy">
      {idioma === 'en' ? 'New today' : 'Nuevo hoy'}
    </Insignia>
  );
}
