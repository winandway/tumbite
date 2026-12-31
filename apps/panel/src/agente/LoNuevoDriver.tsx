import { useEffect, useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './zonaPanel';

/**
 * C-LO-NUEVO-EN-TU-APP (30 dic 2026, Richard) — todos los países. Lo nuevo de Divoox Driver para el Gerente
 * de Zona, con el mismo texto que ven sus conductores, listo para copiar a su grupo. Solo lee; si no hay
 * nada nuevo o no se pudo leer, no ocupa lugar.
 */
type Novedad = { version: string; texto: string };

const T = {
  es: {
    ayuda: 'Lo mismo que ven tus conductores al actualizar. Cópialo y pégalo en tu grupo.',
    copiar: 'Copiar para mi grupo',
    copiado: 'Copiado',
    fallo: 'No se pudo copiar. Mantén presionado el texto para copiarlo.',
  },
  en: {
    ayuda: 'The same text your drivers see after updating. Copy it and paste it in your group.',
    copiar: 'Copy for my group',
    copiado: 'Copied',
    fallo: 'Couldn’t copy. Press and hold the text to copy it.',
  },
};

export function LoNuevoDriver({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [novedad, setNovedad] = useState<Novedad | null>(null);
  const [copia, setCopia] = useState<'' | 'copiado' | 'fallo'>('');
  useEffect(() => {
    let vivo = true;
    pedir<{ novedad: Novedad | null }>('GET', '/datos/agent/driver-news').then(
      (r) => {
        if (!vivo) return;
        setNovedad(r.novedad);
        setCopia('');
      },
      // Es un extra del Inicio: sin red no se le pone un error encima de su trabajo.
      () => undefined,
    );
    return () => {
      vivo = false;
    };
  }, [idioma]);
  if (!novedad) return null;
  const [titulo, ...resto] = novedad.texto.split('\n\n');
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(novedad.texto);
      setCopia('copiado');
    } catch {
      setCopia('fallo');
    }
  };
  return (
    <section className="tarjeta" data-testid="gerente-lo-nuevo-driver">
      <h2>{titulo}</h2>
      <p className="suave">{t.ayuda}</p>
      <p style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{resto.join('\n\n')}</p>
      <button type="button" className="boton secundario" onClick={() => void copiar()}>
        {copia === 'copiado' ? t.copiado : t.copiar}
      </button>
      {copia === 'fallo' && <p role="alert">{t.fallo}</p>}
    </section>
  );
}
