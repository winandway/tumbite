import { useEffect, useState } from 'react';
import { type Idioma, type RespuestaGrupoZona, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';

/**
 * C-GRUPOS-POR-PUBLICO (14 dic 2026, orden de Richard) — todos los países · panel del comercio. El grupo
 * de WhatsApp de restaurantes y comercios de su zona, siempre a mano en el inicio del panel. El panel
 * web no manda app: el servidor reconoce la sesión del comercio y le da SOLO ese grupo (nunca el de
 * conductores ni el de clientes). Sin grupo cargado en su zona, la tarjeta no sale.
 */
const T = {
  es: {
    titulo: 'Grupo de comercios',
    texto: (ciudad: string) =>
      `El grupo de WhatsApp de restaurantes y comercios de Divoox en ${ciudad}: ahí el Gerente de Zona te ayuda a vender más y te cuenta las novedades.`,
    entrar: 'Entrar al grupo',
  },
  en: {
    titulo: 'Business group',
    texto: (ciudad: string) =>
      `The Divoox ${ciudad} WhatsApp group for restaurants and stores: that is where the Zone Manager helps you sell more and shares what’s new.`,
    entrar: 'Join the group',
  },
};

export function GrupoComercioWeb({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [g, setG] = useState<RespuestaGrupoZona | null>(null);
  useEffect(() => {
    let vivo = true;
    pedir<RespuestaGrupoZona>('GET', '/datos/cuentas/grupo-zona')
      .then((r) => {
        if (vivo) setG(r);
      })
      // Sin red no se inventa nada: la tarjeta simplemente no sale.
      .catch((x: unknown) => console.warn('grupo de comercios', x));
    return () => {
      vivo = false;
    };
  }, []);
  if (!g?.grupoUrl || !g.zona) return null;
  const titulo = (idioma === 'en' ? g.grupoNombreEn : null) || g.grupoNombre || t.titulo;
  return (
    <div className="tarjeta-form grupo-comercio" data-testid="grupo-comercio">
      <strong>{titulo}</strong>
      <p className="pista">{t.texto(g.zona.ciudad)}</p>
      <a
        className="boton"
        href={g.grupoUrl}
        target="_blank"
        rel="noreferrer"
        data-testid="grupo-comercio-entrar"
      >
        {t.entrar}
      </a>
    </div>
  );
}
