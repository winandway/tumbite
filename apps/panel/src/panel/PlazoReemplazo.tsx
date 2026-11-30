import { useEffect, useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';

const T = {
  es: {
    titulo: 'Plazo para mandar lo pedido de nuevo',
    detalle:
      'Cuando el equipo pide de nuevo una foto o un documento, el conductor sigue trabajando durante estos días. Si vence sin mandarlo, queda en pausa hasta que lo mande.',
    dias: 'Días',
    guardar: 'Guardar',
    guardado: 'Guardado.',
    error: 'No se pudo guardar. Escribe un número de 1 a 30.',
  },
  en: {
    titulo: 'Deadline to send what was asked again',
    detalle:
      'When the team asks again for a photo or a document, the driver keeps working for these days. If it expires without it, they are paused until they send it.',
    dias: 'Days',
    guardar: 'Save',
    guardado: 'Saved.',
    error: 'Could not save. Enter a number from 1 to 30.',
  },
};

/** C-PEDIR-NO-QUITA-VERDE: el plazo de reemplazo (7 días de fábrica), para todo el equipo. */
export function PlazoReemplazo({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [dias, setDias] = useState('');
  const [aviso, setAviso] = useState('');
  useEffect(() => {
    pedir<{ dias: number }>('GET', '/datos/admin/reemplazo-plazo')
      .then((r) => setDias(String(r.dias)))
      .catch((e: unknown) => console.error('plazo de reemplazo', e));
  }, []);
  async function guardar() {
    const n = Number(dias);
    if (!Number.isInteger(n) || n < 1 || n > 30) return setAviso(t.error);
    try {
      await pedir('PUT', '/datos/admin/reemplazo-plazo', { dias: n });
      setAviso(t.guardado);
    } catch {
      setAviso(t.error);
    }
  }
  return (
    <div className="tarjeta" data-testid="plazo-reemplazo">
      <h3>{t.titulo}</h3>
      <p className="suave">{t.detalle}</p>
      <div className="fila-botones">
        <label className="campo">
          <span>{t.dias}</span>
          <input
            type="number"
            min={1}
            max={30}
            inputMode="numeric"
            value={dias}
            onChange={(e) => {
              setDias(e.target.value);
              setAviso('');
            }}
            data-testid="plazo-reemplazo-dias"
          />
        </label>
        <button type="button" className="boton" onClick={() => void guardar()}>
          {t.guardar}
        </button>
      </div>
      {aviso ? (
        <p role="status" className="suave">
          {aviso}
        </p>
      ) : null}
    </div>
  );
}
