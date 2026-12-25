import { useEffect, useState } from 'react';
import { Gift } from 'lucide-react';
import {
  type Idioma,
  type QuienRegalo,
  type RegaloCuenta,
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
export function TarjetaRegaloWeb({ quien, idioma }: { quien: QuienRegalo; idioma: Idioma }) {
  const [regalo, setRegalo] = useState<RegaloCuenta | null>(null);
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
  return <TarjetaRegaloVista regalo={regalo} quien={quien} idioma={idioma} />;
}

export function TarjetaRegaloVista({
  regalo,
  quien,
  idioma,
}: {
  regalo: RegaloCuenta | null;
  quien: QuienRegalo;
  idioma: Idioma;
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
      <div className="tregalo-tarjeta">
        <span className="tregalo-brillo" aria-hidden="true" />
        <span className="tregalo-brillo dos" aria-hidden="true" />
        <div className="tregalo-arriba">
          <img
            loading="lazy"
            decoding="async"
            src="/marca/divoox-logo-oscuro.svg"
            alt="Divoox"
            className="tregalo-logo"
          />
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
