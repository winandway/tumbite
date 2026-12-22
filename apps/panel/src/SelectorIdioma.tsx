import { useEffect, useId, useRef, useState } from 'react';
import { IDIOMAS, type Idioma, type IdiomaFlex, enIdiomaFlex } from '@tumbite/compartido';

/**
 * Selector de idioma estilo Amazon (pedido de Richard, regla global):
 * botón con bandera + código + flechita, y una ventanita con «Cambiar idioma»
 * y las opciones con círculo de selección, separadas por una línea.
 * El español lleva la bandera de España; el inglés, la de EE.UU.
 */
const TITULO: Record<IdiomaFlex, string> = {
  es: 'Cambiar idioma',
  en: 'Change language',
  zh: '切换语言',
};

type OpcionIdioma<I extends IdiomaFlex> = { codigo: I; bandera: string; etiqueta: string };

/** Las dos opciones de siempre (inglés arriba, español abajo), para todo el sitio. */
const DOS_IDIOMAS: readonly OpcionIdioma<Idioma>[] = [...IDIOMAS].reverse().map((i) => ({
  codigo: i.codigo,
  bandera: i.bandera,
  etiqueta: `${i.codigo === 'en' ? 'English' : 'español'} - ${i.codigo.toUpperCase()}`,
}));

/**
 * C-FLEX-IDIOMA-CHINO: `opciones` deja que el panel de empresas de Divoox Flex ofrezca un tercer idioma
 * (IDIOMAS_FLEX, con el chino). Sin `opciones`, el selector se ve y se comporta como siempre.
 */
export function SelectorIdioma<I extends IdiomaFlex = Idioma>({
  idioma,
  cambiar,
  opciones,
}: {
  idioma: I;
  cambiar: (i: I) => void;
  opciones?: readonly OpcionIdioma<I>[];
}) {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const id = useId();
  // Sin opciones, `I` es el `Idioma` de dos (su valor por defecto): las dos de siempre.
  const lista = opciones ?? (DOS_IDIOMAS as readonly OpcionIdioma<I>[]);
  const actual = lista.find((i) => i.codigo === idioma) ?? lista[0];
  const titulo = enIdiomaFlex(TITULO, idioma);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAbierto(false);
    };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('mousedown', fuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierto]);

  return (
    <div className="selector-idioma" ref={caja}>
      <button
        type="button"
        className="selector-idioma-boton"
        aria-haspopup="true"
        aria-expanded={abierto}
        aria-controls={id}
        // C-ACCESIBILIDAD-WEB: el nombre empieza por lo que se ve («EN»), como pide WCAG 2.5.3.
        aria-label={`${actual?.codigo.toUpperCase() ?? ''} · ${titulo}`}
        onClick={() => setAbierto((a) => !a)}
      >
        <span aria-hidden="true">{actual?.bandera}</span> {actual?.codigo.toUpperCase()}{' '}
        <span className="flechita" aria-hidden="true">
          ▾
        </span>
      </button>
      {abierto && (
        <div id={id} className="selector-idioma-caja" role="dialog" aria-label={titulo}>
          <span className="selector-idioma-pico" aria-hidden="true" />
          <p className="selector-idioma-titulo">{titulo}</p>
          <div role="radiogroup" aria-label={titulo}>
            {lista.map((i, n) => (
              <label key={i.codigo} className={n > 0 ? 'con-linea' : undefined}>
                <input
                  type="radio"
                  name={`${id}-idioma`}
                  checked={idioma === i.codigo}
                  onChange={() => {
                    cambiar(i.codigo);
                    setAbierto(false);
                  }}
                />
                <span aria-hidden="true">{i.bandera}</span> {i.etiqueta}
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
