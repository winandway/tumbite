import { useEffect, useState } from 'react';
import { type IdiomaFlex, langHtmlFlex } from '@tumbite/compartido';
import { guardarIdioma, idiomaElegido, leerIdioma } from '../../panel/src/idioma';

/** La misma llave que usa todo el sitio para recordar el idioma elegido. */
const LLAVE = 'tumbite.idioma';

/**
 * C-FLEX-IDIOMA-CHINO (22 dic 2026, Richard por Gerencia): el idioma del panel de empresas, con el
 * chino como tercera opción. Se guarda igual que hoy (misma llave del navegador); un «?idioma=zh» en la
 * dirección también lo elige. Si la persona nunca eligió y su navegador está en chino, arranca en chino.
 */
export function leerIdiomaFlex(): IdiomaFlex {
  try {
    if (new URLSearchParams(window.location.search).get('idioma') === 'zh') {
      guardarIdioma('zh');
      return 'zh';
    }
    if (localStorage.getItem(LLAVE) === 'zh') return 'zh';
  } catch {
    // Almacenamiento bloqueado (ventana privada): se sigue con lo de siempre.
  }
  if (!idiomaElegido() && navigator.language?.toLowerCase().startsWith('zh')) return 'zh';
  return leerIdioma();
}

export function useIdiomaFlex(): [IdiomaFlex, (i: IdiomaFlex) => void] {
  const [idioma, setIdioma] = useState<IdiomaFlex>(leerIdiomaFlex);
  useEffect(() => {
    // La API del panel aparte lee esto: con 'zh-CN' le habla al servidor en inglés.
    document.documentElement.lang = langHtmlFlex(idioma);
  }, [idioma]);
  return [
    idioma,
    (nuevo: IdiomaFlex) => {
      setIdioma(nuevo);
      guardarIdioma(nuevo);
    },
  ];
}
