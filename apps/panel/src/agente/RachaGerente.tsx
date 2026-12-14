import { useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import {
  type CostoRacha,
  type FilaRanking,
  TablaCostoRacha,
  TablaRankingRacha,
} from '../panel/SuperRacha';
import { pedir } from './zonaPanel';

/**
 * C-RACHA-DIVOOX (14 dic 2026, Richard por Gerencia) — el panel del Gerente de Zona. La pestaña
 * «Racha» muestra el ranking de racha de su equipo (los conductores de su ciudad) y lo que costó la
 * racha este mes en su ciudad. Solo se mira: los números se fijan en el superadmin.
 */
export const TEXTOS_RACHA_GERENTE = {
  es: {
    pestana: 'Racha',
    titulo: 'Racha Divoox de tu equipo',
    ayuda:
      'Tus conductores ganan centavos de descuento en la comisión de Divoox por cada hora conectados en tu ciudad. Anímalos a cuidar su racha: los días seguidos suben su multiplicador.',
    apagada: 'La Racha Divoox no está encendida en tu ciudad.',
    ranking: 'Ranking de tu equipo',
    costo: 'Lo que costó este mes',
    cargando: 'Cargando…',
  },
  en: {
    pestana: 'Streak',
    titulo: 'Your team’s Divoox Streak',
    ayuda:
      'Your drivers earn cents off the Divoox fee for every hour online in your city. Encourage them to keep their streak: days in a row raise their multiplier.',
    apagada: 'Divoox Streak isn’t on in your city.',
    ranking: 'Your team’s ranking',
    costo: 'This month’s cost',
    cargando: 'Loading…',
  },
};

type Datos = { activa: boolean; costo: CostoRacha[]; ranking: FilaRanking[] };

export function RachaGerente({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(TEXTOS_RACHA_GERENTE, idioma);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    pedir<Datos>('GET', '/datos/agent/streak')
      .then(setDatos)
      .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x)));
  }, []);
  const ciudad = () => (idioma === 'en' ? 'Your city' : 'Tu ciudad');
  return (
    <section className="agente-tarjeta" data-testid="racha-gerente">
      <h2>{t.titulo}</h2>
      <p className="pista">{t.ayuda}</p>
      {error ? (
        <p className="texto-error" role="alert">
          {error}
        </p>
      ) : null}
      {!datos && !error ? <p className="pista">{t.cargando}</p> : null}
      {datos && !datos.activa ? <p className="pista">{t.apagada}</p> : null}
      {datos ? (
        <>
          <h3>{t.ranking}</h3>
          <TablaRankingRacha
            ranking={datos.ranking}
            nombre={ciudad}
            idioma={idioma}
            conCiudad={false}
          />
          <h3>{t.costo}</h3>
          <TablaCostoRacha costo={datos.costo} nombre={ciudad} idioma={idioma} />
        </>
      ) : null}
    </section>
  );
}
