import {
  type IdiomaFlex,
  TEXTO_CONSENTIMIENTO_SMS,
  enIdioma,
  enIdiomaDireccion,
  idiomaBase,
} from '@tumbite/compartido';

/**
 * C-SMS-CONSENTIMIENTO: la casilla de mensajes de texto, la ÚNICA pieza de la web. Va aparte de la
 * de términos (Twilio lo exige), arranca sin marcar y no es obligatoria para registrarse.
 */
export function CasillaSms({
  idioma,
  marcada,
  cambiar,
}: {
  idioma: IdiomaFlex;
  marcada: boolean;
  cambiar: (v: boolean) => void;
}) {
  // C-FLEX-IDIOMA-CHINO: el consentimiento de SMS es un texto legal de EE. UU. (Twilio y la TCPA). En el
  // panel de empresas en chino va en inglés, su versión válida, hasta que Richard apruebe una traducción.
  const base = idiomaBase(idioma);
  const t = enIdioma(TEXTO_CONSENTIMIENTO_SMS, base);
  return (
    <label className="nota-legal casilla-acepto casilla-sms" data-testid="casilla-sms">
      <input
        type="checkbox"
        name="smsConsentimiento"
        checked={marcada}
        onChange={(x) => cambiar(x.target.checked)}
      />{' '}
      <strong>{t.titulo}.</strong> {t.antes}{' '}
      <a href={enIdiomaDireccion('/privacy', base)} target="_blank" rel="noopener noreferrer">
        {t.privacidad}
      </a>{' '}
      {t.y}{' '}
      <a href={enIdiomaDireccion('/terms', base)} target="_blank" rel="noopener noreferrer">
        {t.terminos}
      </a>
      .
    </label>
  );
}
