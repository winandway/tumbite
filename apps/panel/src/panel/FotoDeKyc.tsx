import { useEffect, useState } from 'react';
import { fotoEnMemoria } from './fotosEnMemoria';

/**
 * C-FOTO-RAPIDA (4 dic 2026): la tarjeta y la lupa comparten la MISMA foto en memoria. Antes cada una
 * bajaba el archivo completo porque el servidor, con razón, manda «no-store» para los documentos de
 * identidad. Ahora se baja una vez y la lupa abre al instante, sin recomprimir ni perder calidad.
 */
export function FotoDeKyc({
  url,
  alt,
  etiqueta,
  onAbrir,
}: {
  url: string;
  alt: string;
  etiqueta: string;
  onAbrir: (src: string) => void;
}) {
  const [lista, setLista] = useState<{ url: string; src: string } | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    fotoEnMemoria(url)
      .then((u) => {
        if (vivo) setLista({ url, src: u });
      })
      .catch(() => {
        if (vivo) setFallo(url);
      });
    return () => {
      vivo = false;
    };
  }, [url]);
  // La foto que se muestra es la de ESTA dirección: al cambiar de ficha no se ve la anterior.
  const src = lista?.url === url ? lista.src : null;
  return (
    <button
      type="button"
      className="kyc-foto-boton"
      aria-label={etiqueta}
      disabled={!src}
      onClick={() => {
        if (src) onAbrir(src);
      }}
    >
      {src ? (
        <img loading="lazy" decoding="async" src={src} alt={alt} />
      ) : (
        <span
          className="kyc-foto-espera"
          aria-hidden="true"
          data-fallo={fallo === url ? 'si' : 'no'}
        />
      )}
    </button>
  );
}
