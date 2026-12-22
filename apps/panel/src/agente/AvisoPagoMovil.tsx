import { type Idioma, enIdioma } from '@tumbite/compartido';

/**
 * C-PAGO-MOVIL-QUIEN-ATIENDE (22 dic 2026, Gerencia por orden de Richard) — Venezuela (todo país con pago
 * móvil). Cuando los conductores de la ciudad no tienen a quién pagarle (ni quien los atiende ni el
 * Gerente de Zona cargaron su pago móvil), el panel se lo dice arriba, con lo que tiene que hacer:
 * - «zona»: el Gerente de Zona lo carga en «Datos para mi equipo».
 * - «operador_atiende»: el Gerente de Operaciones que atiende lo carga en «Mi perfil».
 * - «operador»: otro del equipo se lo pide a su Gerente de Zona.
 * Lo decide el servidor (`avisoPagoMovil` en `/agent/me`); sin aviso, no se dibuja nada.
 */
export type AvisoPagoMovil = 'zona' | 'operador_atiende' | 'operador';

export const TEXTOS_AVISO_PAGO_MOVIL = {
  es: {
    titulo: 'Tus conductores no pueden recargar por pago móvil',
    zona: 'Todavía no cargaste tu pago móvil. Sin él, tus conductores no ven a quién pagarle ni el botón «Ya pagué» en Divoox Driver.',
    operador_atiende:
      'Tú atiendes a los conductores, pero no hay ningún pago móvil cargado: ni el tuyo ni el de tu Gerente de Zona. Carga el tuyo y les aparece a todos al momento.',
    operador:
      'Ni quien atiende a los conductores ni tu Gerente de Zona cargaron su pago móvil. Pídele a tu Gerente de Zona que lo cargue en «Datos para mi equipo».',
    botonZona: 'Cargar mi pago móvil',
    botonPerfil: 'Cargar mi pago móvil en «Mi perfil»',
  },
  en: {
    titulo: 'Your drivers cannot top up by mobile payment',
    zona: 'You have not added your mobile payment yet. Without it, your drivers do not see who to pay or the “I paid” button in Divoox Driver.',
    operador_atiende:
      'You look after the drivers, but no mobile payment is set up: neither yours nor your Zone Manager’s. Add yours and every driver sees it right away.',
    operador:
      'Neither the person who looks after the drivers nor your Zone Manager has added a mobile payment. Ask your Zone Manager to add it in “Details for my team.”',
    botonZona: 'Add my mobile payment',
    botonPerfil: 'Add my mobile payment in “My profile”',
  },
};

/** «Datos para mi equipo» del Gerente de Zona (su cuenta de siempre en el panel). */
export const RUTA_DATOS_EQUIPO = '/panel/team-details';

export function AvisoPagoMovilPanel({
  idioma,
  aviso,
  alAbrirPerfil,
}: {
  idioma: Idioma;
  aviso: AvisoPagoMovil | null | undefined;
  alAbrirPerfil?: () => void;
}) {
  if (!aviso) return null;
  const t = enIdioma(TEXTOS_AVISO_PAGO_MOVIL, idioma);
  return (
    <section className="agente-aviso peligro" role="alert" data-testid="agente-aviso-pago-movil">
      <strong>{t.titulo}</strong>
      <p>
        {aviso === 'zona' ? t.zona : aviso === 'operador_atiende' ? t.operador_atiende : t.operador}
      </p>
      {aviso === 'zona' ? (
        <a className="boton" href={RUTA_DATOS_EQUIPO} data-testid="agente-aviso-pago-movil-cargar">
          {t.botonZona}
        </a>
      ) : aviso === 'operador_atiende' && alAbrirPerfil ? (
        <button
          type="button"
          className="boton"
          onClick={alAbrirPerfil}
          data-testid="agente-aviso-pago-movil-perfil"
        >
          {t.botonPerfil}
        </button>
      ) : null}
    </section>
  );
}
