import { useEffect, useState } from 'react';
import { type FilaPenetracion, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from '../panel/api';
import { TablaPenetracion } from '../panel/TablaPenetracion';

/**
 * C-CIUDADES-MUNICIPIOS (8 dic 2026, orden de Richard) — Venezuela. Debajo de «En vivo», el Gerente de
 * Zona ve la MISMA tabla del superadmin, solo con las ciudades de SUS zonas (`GET /datos/agent/cities`):
 * habitantes estimados, clientes, conductores y comercios que viven en cada municipio, el porcentaje,
 * verificados y pendientes. Solo lee. Sin ciudades cargadas para su zona no muestra nada.
 */
const T = {
  es: {
    titulo: 'Tus ciudades',
    pista: 'Cuántas personas de cada ciudad de tu zona ya tienen cuenta en Divoox.',
  },
  en: {
    titulo: 'Your cities',
    pista: 'How many people in each city of your zone already have a Divoox account.',
  },
};

export function CiudadesGerente({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [filas, setFilas] = useState<FilaPenetracion[] | null>(null);
  useEffect(() => {
    let vivo = true;
    pedir<{ ciudades: FilaPenetracion[] }>('GET', '/datos/agent/cities')
      .then((r) => vivo && setFilas(Array.isArray(r.ciudades) ? r.ciudades : []))
      // Un servidor sin la ruta todavía o un agente que no es Gerente: la sección no aparece.
      .catch(() => vivo && setFilas([]));
    return () => {
      vivo = false;
    };
  }, []);
  if (!filas?.length) return null;
  return (
    <section className="agente-ciudades" data-testid="ciudades-gerente">
      <h2>{t.titulo}</h2>
      <p className="pista">{t.pista}</p>
      <TablaPenetracion filas={filas} idioma={idioma} conZona={false} />
    </section>
  );
}
