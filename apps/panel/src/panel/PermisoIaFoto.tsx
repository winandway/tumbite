import { type Idioma, enlacePrivacidad, textosLineaFotoComercio } from '@tumbite/compartido';

/**
 * C-COMERCIO-FOTO-SIN-PERMISO (26 dic 2026, orden de Richard) — todos los países. En el panel de
 * comercios (web) ya no hay ventana de permiso, ni «sí», ni «no», ni fila para quitarlo: la foto se lee
 * de una vez y esta línea, junto al botón, dice cómo se procesa, con el enlace a la política. La
 * ventana queda solo en el iPhone de Divoox Merchant (Apple 5.1.2(i)).
 */
export function LineaFotoIa({ idioma }: { idioma: Idioma }) {
  const t = textosLineaFotoComercio(idioma);
  return (
    <p className="pista" data-testid="linea-foto-ia">
      {t.linea}{' '}
      <a href={enlacePrivacidad(idioma)} target="_blank" rel="noreferrer">
        {t.privacidad}
      </a>
    </p>
  );
}
