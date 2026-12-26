import { useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { AyudaAqui } from './AyudaAqui';
import { MenuTresPuntos } from './MenuTresPuntos';
import { pedir } from './api';

/**
 * C-ZONA-GUARDAR-SIN-PISAR (26 dic 2026) — todos los países. El estado o provincia de una ciudad, a la
 * vista en su tarjeta. Quitarlo es una acción a propósito (tres puntos y confirmación): una casilla vacía
 * en el formulario nunca lo borra. En Venezuela no se ofrece: decide dónde viven sus cuentas.
 */
const T = {
  es: {
    estado: 'Estado o provincia',
    opciones: 'Opciones del estado',
    quitar: 'Quitar el estado',
    pregunta: (r: string) =>
      `¿Quitar «${r}» de esta ciudad? En Estados Unidos, si el código de la ciudad tampoco lleva el estado, se usa la edad general para repartir. Queda anotado quién lo hizo.`,
    si: 'Sí, quitar',
    cancelar: 'Cancelar',
  },
  en: {
    estado: 'State or province',
    opciones: 'State options',
    quitar: 'Remove the state',
    pregunta: (r: string) =>
      `Remove “${r}” from this city? In the United States, if the city’s code doesn’t include the state either, the general delivery age applies. Who did it is recorded.`,
    si: 'Yes, remove',
    cancelar: 'Cancel',
  },
};

export function EstadoZona({
  zona,
  idioma,
  alGuardar,
}: {
  zona: { id: string; pais: string; region?: string };
  idioma: Idioma;
  alGuardar: () => Promise<unknown>;
}) {
  const t = enIdioma(T, idioma);
  const [preguntando, setPreguntando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  if (!zona.region) return null;

  async function quitar() {
    setError('');
    setGuardando(true);
    try {
      await pedir('PATCH', `/datos/admin/zonas/${zona.id}`, { quitarRegion: true });
      setPreguntando(false);
      await alGuardar();
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : String(e));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div
      className="lista-texto"
      style={{ flexBasis: '100%' }}
      data-testid={`zona-region-${zona.id}`}
    >
      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span>
          {t.estado}: {zona.region}
        </span>
        <AyudaAqui guia="zone-municipality" parrafo={6} idioma={idioma} />
        {zona.pais !== 'VE' && (
          <MenuTresPuntos
            etiqueta={t.opciones}
            opciones={[{ texto: t.quitar, peligro: true, alTocar: () => setPreguntando(true) }]}
          />
        )}
      </span>
      {preguntando && (
        <div role="group" aria-label={t.quitar}>
          <p>{t.pregunta(zona.region)}</p>
          <div className="fila-botones">
            <button
              type="button"
              className="boton chico"
              disabled={guardando}
              onClick={() => void quitar()}
            >
              {t.si}
            </button>
            <button
              type="button"
              className="boton secundario chico"
              disabled={guardando}
              onClick={() => setPreguntando(false)}
            >
              {t.cancelar}
            </button>
          </div>
        </div>
      )}
      {error && (
        <p className="error-general" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
