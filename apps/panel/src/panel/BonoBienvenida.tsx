import { type BonoBienvenida, type Idioma, partesBono } from '@tumbite/compartido';
import { Insignia } from './diseno/Insignia';
import './bonoBienvenida.css';

/**
 * C-BONO-VISIBLE (1 dic 2026, pedido de Richard): el bono de bienvenida del conductor, donde se aprueba
 * (cada fila de Verificaciones) y en su ficha. Verde entregado con la fecha, ámbar pendiente con el
 * motivo, gris si no le toca. Una sola pieza; las palabras viven en `partesBono` (compartido).
 */
export function BonoBienvenidaLinea({
  bono,
  idioma,
  falta,
}: {
  bono?: BonoBienvenida | null;
  idioma: Idioma;
  /** Lo que le falta para quedar listo, en palabras (de la luz): «pendiente: falta …». */
  falta?: string;
}) {
  if (!bono) return null;
  const p = partesBono(bono, idioma === 'en' ? 'en' : 'es');
  if (bono.estado === 'pendiente' && bono.motivo === 'falta_listo' && falta)
    p.detalle =
      idioma === 'en'
        ? `Missing: ${falta}. It arrives on its own once that’s done, or when they go online.`
        : `Falta: ${falta}. Le llega solo al completarlo o al conectarse.`;
  return (
    <p className="bono-bienvenida" data-testid="bono-bienvenida" data-estado={bono.estado}>
      <Insignia tono={p.tono}>{p.cabeza}</Insignia>{' '}
      <span className="bono-detalle">{p.detalle}</span>
    </p>
  );
}
