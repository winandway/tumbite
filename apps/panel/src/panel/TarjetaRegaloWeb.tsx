import { useEffect, useState } from 'react';
import { Gift, X } from 'lucide-react';
import {
  type Idioma,
  type QuienRegalo,
  type RegaloCuenta,
  lineaSaldoRegalo,
  textosRegalo,
} from '@tumbite/compartido';
import { pedir } from './api';
import './tarjetaRegalo.css';

/**
 * C-TARJETA-VIRTUAL (1 dic 2026, Richard: «una tarjeta… como una tarjeta de crédito… con los $5
 * cargados, con su loguito»). La versión web de la tarjeta regalo de las apps (`TarjetaRegalo` de
 * @tumbite/movil): la misma forma, los mismos colores y las mismas palabras (`textosRegalo`). Va en el
 * panel web de comercios (tablero y «Mi restaurante»). Sin regalo, no se dibuja.
 */
export function TarjetaRegaloWeb({
  quien,
  idioma,
  modo = 'inicio',
}: {
  quien: QuienRegalo;
  idioma: Idioma;
  /**
   * C-REGALO-COMERCIO-TARJETA-UNA-VEZ (14 dic 2026, Richard por Gerencia): «inicio» pinta la tarjeta
   * grande solo si todavía no salió (y la marca vista al pintarla; se puede cerrar); «linea» es la
   * línea discreta del saldo («Saldo de regalo: 5 USD, cubre tus comisiones»).
   */
  modo?: 'inicio' | 'linea';
}) {
  const [regalo, setRegalo] = useState<RegaloCuenta | null>(null);
  const [cerrada, setCerrada] = useState(false);
  useEffect(() => {
    let vivo = true;
    pedir<{ regalo: RegaloCuenta | null }>('GET', '/datos/cuentas/yo/regalo')
      .then((r) => {
        if (vivo) setRegalo(r.regalo ?? null);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);
  const grande = modo === 'inicio' && regalo !== null && regalo.vista !== true && !cerrada;
  const comercio = quien === 'comercio';
  useEffect(() => {
    // Solo la del comercio sale una vez; la marca no mueve dinero. Si falla, sale otra vez: sin daño.
    if (grande && comercio)
      pedir('POST', '/datos/cuentas/yo/regalo/vista', {}).catch(() => undefined);
  }, [grande, comercio]);
  if (modo === 'linea') {
    if (!regalo) return null;
    return (
      <p className="tregalo-linea" data-testid="saldo-regalo-linea">
        {lineaSaldoRegalo(regalo, idioma === 'en' ? 'en' : 'es')}
      </p>
    );
  }
  if (!grande) return null;
  return (
    <TarjetaRegaloVista
      regalo={regalo}
      quien={quien}
      idioma={idioma}
      onCerrar={comercio ? () => setCerrada(true) : undefined}
    />
  );
}

export function TarjetaRegaloVista({
  regalo,
  quien,
  idioma,
  onCerrar,
}: {
  regalo: RegaloCuenta | null;
  quien: QuienRegalo;
  idioma: Idioma;
  onCerrar?: () => void;
}) {
  if (!regalo) return null;
  const t = textosRegalo(regalo, idioma === 'en' ? 'en' : 'es', quien);
  const [entero, resto] = t.valor.split(' ');
  return (
    <section
      className="tregalo"
      data-testid="tarjeta-regalo"
      aria-label={`${t.etiqueta} Divoox. ${t.titulo}`}
    >
      {onCerrar ? (
        <button
          type="button"
          className="tregalo-cerrar"
          aria-label={idioma === 'en' ? 'Close the gift card' : 'Cerrar la tarjeta regalo'}
          onClick={onCerrar}
        >
          <X size={18} aria-hidden="true" />
        </button>
      ) : null}
      <div className="tregalo-tarjeta">
        <span className="tregalo-brillo" aria-hidden="true" />
        <span className="tregalo-brillo dos" aria-hidden="true" />
        <div className="tregalo-arriba">
          <img src="/marca/divoox-logo-oscuro.svg" alt="Divoox" className="tregalo-logo" />
          <span className="tregalo-etiqueta">{t.etiqueta}</span>
        </div>
        <div>
          <p className="tregalo-saldo">{t.saldo}</p>
          <p className="tregalo-monto" data-testid="tarjeta-regalo-monto">
            {entero} <span>{resto}</span>
          </p>
        </div>
        <div className="tregalo-abajo">
          <span className="tregalo-nombre">{regalo.nombre ?? ''}</span>
          <Gift size={28} aria-hidden="true" />
        </div>
      </div>
      <p className="tregalo-uso" data-testid="tarjeta-regalo-uso">
        {t.uso}
      </p>
      {t.estado ? (
        <p className="tregalo-falta" data-testid="tarjeta-regalo-falta">
          {t.estado}
        </p>
      ) : null}
    </section>
  );
}
