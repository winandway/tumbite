import { useEffect, useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { pedir } from './api';
import { fechaSuper } from './horario';
import { usePermisos } from './permisosPanel';
import { Pastilla } from './armazon/Piezas';
import { type Caso, PALABRAS_CASO, TONO_ESTADO, numeroCaso } from './casosTipos';
import './casos.css';

const T = {
  es: {
    titulo: 'Casos de soporte',
    vacio: 'Sin casos de soporte.',
    cargando: 'Cargando los casos…',
    error: 'No pudimos leer sus casos de soporte. Vuelve a intentar en un momento.',
  },
  en: {
    titulo: 'Support cases',
    vacio: 'No support cases.',
    cargando: 'Loading cases…',
    error: 'We couldn’t load their support cases. Try again in a moment.',
  },
};

/** C-CASOS-SOPORTE: los casos que ha tenido una cuenta, dentro de su ficha del superadmin. */
export function CasosDeCuenta({
  base,
  usuarioId,
  idioma,
}: {
  base: string;
  usuarioId: string;
  idioma: Idioma;
}) {
  const t = enIdioma(T, idioma);
  const p = enIdioma(PALABRAS_CASO, idioma);
  const puede = usePermisos().puedeVer('tickets.ver');
  const [casos, setCasos] = useState<Caso[] | null>(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    if (!puede) return;
    let vivo = true;
    pedir<{ casos?: Caso[] }>(
      'GET',
      `/datos/admin/casos-soporte/de/${encodeURIComponent(usuarioId)}`,
    )
      .then((r) => {
        if (vivo) setCasos(r.casos ?? []);
      })
      .catch(() => {
        if (vivo) setFallo(true);
      });
    return () => {
      vivo = false;
    };
  }, [puede, usuarioId]);
  if (!puede) return null;
  return (
    <div className="tarjeta-form" data-testid="casos-de-cuenta">
      <h2>{t.titulo}</h2>
      {fallo ? (
        <p className="casos-suave">{t.error}</p>
      ) : !casos ? (
        <p className="casos-suave">{t.cargando}</p>
      ) : casos.length === 0 ? (
        <p className="casos-suave">{t.vacio}</p>
      ) : (
        <ul className="casos-fichas">
          {casos.map((c) => (
            <li key={c.id}>
              <span className="casos-marcas">
                <Enlace a={`${base}/cases/${numeroCaso(c.numero)}`}>{numeroCaso(c.numero)}</Enlace>
                <Pastilla tono={TONO_ESTADO[c.estado]}>{p.estados[c.estado]}</Pastilla>
                <small className="casos-suave">{fechaSuper(c.creado_en, idioma)}</small>
              </span>
              <span>{c.resumen}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
