import { type BonoBienvenida, type Idioma, partesBono } from '@tumbite/compartido';
import { Insignia } from './diseno/Insignia';

/**
 * C-BONO-VISIBLE (1 dic 2026, pedido de Richard): el bono de bienvenida del conductor, donde se aprueba
 * (cada fila de Verificaciones) y en su ficha. Verde entregado con la fecha, ámbar pendiente con el
 * motivo, gris si no le toca. Una sola pieza; las palabras viven en `partesBono` (compartido).
 */
export function BonoBienvenidaLinea({
  bono,
  idioma,
}: {
  bono?: BonoBienvenida | null;
  idioma: Idioma;
}) {
  if (!bono) return null;
  const p = partesBono(bono, idioma === 'en' ? 'en' : 'es');
  return (
    <p className="bono-bienvenida" data-testid="bono-bienvenida" data-estado={bono.estado}>
      <Insignia tono={p.tono}>{p.cabeza}</Insignia>{' '}
      <span className="bono-detalle">{p.detalle}</span>
    </p>
  );
}
