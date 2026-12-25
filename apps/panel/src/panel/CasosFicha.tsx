import { useEffect, useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { pedir } from './api';
import { fechaSuper } from './horario';
import { usePermisos } from './permisosPanel';
import { Pastilla } from './armazon/Piezas';
import { type Caso, PALABRAS_CASO, TONO_ESTADO, numeroCaso } from './casosTipos';

type CodigoDeCuenta = {
  codigo: string;
  cargo: 'gerente_zona' | 'gerente_operaciones' | 'fleet_partner';
  ciudad: string;
};
import './casos.css';

const T = {
  es: {
    titulo: 'Casos de soporte',
    codigo: 'Código de soporte',
    pidio: 'Casos que pidió',
    sobre: 'Casos sobre esta cuenta',
    cargos: {
      gerente_zona: 'Gerente de Zona',
      gerente_operaciones: 'Gerente de Operaciones',
      fleet_partner: 'Fleet Partner',
    },
    vacio: 'Sin casos de soporte.',
    cargando: 'Cargando los casos…',
    error: 'No pudimos leer sus casos de soporte. Vuelve a intentar en un momento.',
  },
  en: {
    titulo: 'Support cases',
    codigo: 'Support code',
    pidio: 'Cases they asked for',
    sobre: 'Cases about this account',
    cargos: {
      gerente_zona: 'Zone Manager',
      gerente_operaciones: 'Operations Manager',
      fleet_partner: 'Fleet Partner',
    },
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
  const [d, setD] = useState<{ casos: Caso[]; codigos: CodigoDeCuenta[]; pedidos: Caso[] } | null>(
    null,
  );
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    if (!puede) return;
    let vivo = true;
    pedir<{ casos?: Caso[]; codigos?: CodigoDeCuenta[]; pedidos?: Caso[] }>(
      'GET',
      `/datos/admin/casos-soporte/de/${encodeURIComponent(usuarioId)}`,
    )
      .then((r) => {
        if (vivo)
          setD({ casos: r.casos ?? [], codigos: r.codigos ?? [], pedidos: r.pedidos ?? [] });
      })
      .catch(() => {
        if (vivo) setFallo(true);
      });
    return () => {
      vivo = false;
    };
  }, [puede, usuarioId]);
  if (!puede) return null;
  const lista = (casos: Caso[]) => (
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
  );
  const esGerencia = !!d && (d.codigos.length > 0 || d.pedidos.length > 0);
  return (
    <div className="tarjeta-form" data-testid="casos-de-cuenta">
      <h2>{t.titulo}</h2>
      {fallo ? (
        <p className="casos-suave">{t.error}</p>
      ) : !d ? (
        <p className="casos-suave">{t.cargando}</p>
      ) : (
        <>
          {/* Si la cuenta es de una gerencia: su código, para buscar todo lo suyo de un vistazo. */}
          {d.codigos.map((c) => (
            <p key={c.codigo} className="casos-codigo-ficha" data-testid="codigo-de-soporte">
              <span className="casos-suave">{t.codigo}: </span>
              <strong>{c.codigo}</strong>
              <span className="casos-suave">
                {' · '}
                {[t.cargos[c.cargo], c.ciudad].filter(Boolean).join(' · ')}
              </span>
            </p>
          ))}
          {d.pedidos.length > 0 ? (
            <>
              <h3>{t.pidio}</h3>
              {lista(d.pedidos)}
            </>
          ) : null}
          {d.casos.length > 0 ? (
            <>
              {esGerencia ? <h3>{t.sobre}</h3> : null}
              {lista(d.casos)}
            </>
          ) : esGerencia && d.pedidos.length > 0 ? null : (
            <p className="casos-suave">{t.vacio}</p>
          )}
        </>
      )}
    </div>
  );
}
