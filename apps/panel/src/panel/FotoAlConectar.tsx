import { useCallback, useEffect, useState } from 'react';
import { type Idioma, enIdioma, nombrePais } from '@tumbite/compartido';
import { pedir } from './api';

/**
 * C-SIN-FOTO-AL-CONECTAR (15 dic 2026, Richard por Gerencia): la palanca de la foto de control al
 * conectarse. APAGADA por defecto: ningún conductor ve una pantalla de foto al conectarse. Se enciende
 * para un país (o para todos) solo si hay sospecha de fraude. La foto que el equipo pide a propósito
 * desde la ficha de un conductor sigue funcionando con la palanca apagada.
 */
const T = {
  es: {
    titulo: 'Foto de control al conectarse',
    detalle:
      'Apagada, ningún conductor ve una pantalla de foto al conectarse ni al aceptar una carrera. Enciéndela solo para un país donde se descubra un fraude. La foto que tú pides desde la ficha de un conductor funciona siempre.',
    general: 'Pedir la foto de control a quien se conecta',
    porPais: 'Por país',
    comoGeneral: 'Como la general',
    si: 'Encendida',
    no: 'Apagada',
    guardado: 'Guardado.',
    error: 'No se pudo guardar. Intenta de nuevo.',
    cargaError: 'No se pudo cargar la palanca de la foto de control.',
  },
  en: {
    titulo: 'Identity check photo when going online',
    detalle:
      'When off, no driver sees a photo screen when going online or accepting a trip. Turn it on only for a country where fraud is found. The photo you request from a driver’s file always works.',
    general: 'Ask for the identity check photo when someone goes online',
    porPais: 'By country',
    comoGeneral: 'Same as the general setting',
    si: 'On',
    no: 'Off',
    guardado: 'Saved.',
    error: 'Could not save. Try again.',
    cargaError: 'Could not load the identity check photo switch.',
  },
};

type Datos = { config: { activo: boolean; paises: Record<string, boolean> }; paises: string[] };

export function FotoAlConectar({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [d, setD] = useState<Datos | null>(null);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const x = await pedir<Partial<Datos>>('GET', '/datos/admin/foto-al-conectar');
      // Una respuesta incompleta (servidor de antes) no rompe la pantalla: valores de fábrica.
      setD({
        config: { activo: x.config?.activo === true, paises: x.config?.paises ?? {} },
        paises: Array.isArray(x.paises) ? x.paises : [],
      });
      setError('');
    } catch {
      setError(t.cargaError);
    }
  }, [t.cargaError]);
  useEffect(() => {
    const x = setTimeout(() => void cargar(), 0);
    return () => clearTimeout(x);
  }, [cargar]);

  async function guardar(cambios: { activo?: boolean; paises?: Record<string, boolean> }) {
    setOcupado(true);
    setAviso('');
    setError('');
    try {
      const r = await pedir<{ config: Datos['config'] }>(
        'PUT',
        '/datos/admin/foto-al-conectar',
        cambios,
      );
      setD((antes) => (antes ? { ...antes, config: r.config } : antes));
      setAviso(t.guardado);
    } catch {
      setError(t.error);
    } finally {
      setOcupado(false);
    }
  }

  if (!d) return error ? <p role="alert">{error}</p> : null;
  const paises = [...new Set([...d.paises, ...Object.keys(d.config.paises)])].sort();
  const valorPais = (p: string) => {
    const v = new Map(Object.entries(d.config.paises)).get(p);
    return v === true ? 'si' : v === false ? 'no' : 'general';
  };
  return (
    <section data-testid="foto-al-conectar" className="robot-identidad">
      <h3>{t.titulo}</h3>
      <p>{t.detalle}</p>
      <label>
        <input
          type="checkbox"
          data-testid="foto-al-conectar-general"
          checked={d.config.activo}
          disabled={ocupado}
          onChange={(e) => void guardar({ activo: e.target.checked })}
        />{' '}
        {t.general}
      </label>
      {paises.length ? (
        <>
          <h4>{t.porPais}</h4>
          <ul className="robot-paises" data-testid="foto-al-conectar-paises">
            {paises.map((p) => (
              <li key={p}>
                <span>{nombrePais(p, idioma)}</span>{' '}
                <select
                  aria-label={nombrePais(p, idioma)}
                  data-testid={`foto-al-conectar-${p}`}
                  value={valorPais(p)}
                  disabled={ocupado}
                  onChange={(e) => {
                    const resto = Object.fromEntries(
                      Object.entries(d.config.paises).filter(([k]) => k !== p),
                    );
                    const v = e.target.value;
                    void guardar({
                      paises: v === 'general' ? resto : { ...resto, [p]: v === 'si' },
                    });
                  }}
                >
                  <option value="general">{t.comoGeneral}</option>
                  <option value="si">{t.si}</option>
                  <option value="no">{t.no}</option>
                </select>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {aviso ? <p role="status">{aviso}</p> : null}
      {error ? <p role="alert">{error}</p> : null}
    </section>
  );
}
