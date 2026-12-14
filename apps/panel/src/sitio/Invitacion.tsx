import { useEffect, useState } from 'react';
import {
  GOOGLE_PLAY,
  type Idioma,
  cookieInvitacion,
  enIdioma,
  tiendaConInvitacion,
} from '@tumbite/compartido';
import { Enlace } from '../Enlace';

/**
 * C-REFERIDOS-EQUIPOS (17 nov 2026): la página del enlace de invitación (/join/<código>), como los
 * enlaces de invitación de Uber y DiDi. Dice quién invita (solo su nombre) y a qué equipo, y cómo
 * entrar: bajar la app y escribir el código al registrarse. El código la une a su equipo para siempre.
 *
 * C-ENLACE-INVITA-SOLO (14 dic 2026): ya nadie escribe el código. Al abrir la página la invitación queda
 * guardada en divoox.com (cookie) y el botón de Google Play la lleva a la app (Install Referrer); el
 * registro la aplica solo. El primer botón siempre es crear la cuenta en la web: sirve también en iPhone.
 */
const T = {
  es: {
    titulo: 'Te invitaron a Divoox',
    de: (n: string) => `${n} te invitó a Divoox.`,
    // C-EQUIPO-GERENTE-DIRECTO: al equipo del Gerente de Zona se entra directo.
    gerente: (n: string, c: string | null) =>
      `Te unes al equipo de ${n}, Gerente de Zona de Divoox${c ? ` en ${c}` : ''}. Entras directo, sin esperar a que nadie te acepte.`,
    pasos: 'Cómo entrar',
    paso1:
      'Crea tu cuenta aquí mismo en la web o baja la app. Si vas a manejar, Divoox Driver; si vas a pedir, Divoox.',
    paso1Equipo:
      'Crea tu cuenta de conductor: aquí mismo en la web o bajando Divoox Driver. Es para manejar, no la app de pedir.',
    web: 'Crear mi cuenta de conductor',
    paso2: 'No tienes que escribir ningún código: tu invitación ya quedó guardada.',
    webCliente: 'Crear mi cuenta',
    comercio: '¿Tienes un restaurante o un negocio? Regístralo aquí',
    paso3: 'Listo: quedas registrado con tu invitación.',
    driver: 'Bajar Divoox Driver',
    cliente: 'Bajar Divoox',
    otras: 'Otras formas de bajar las apps',
    porCiudad: 'Regístrate y elige tu ciudad. Tu Gerente de Zona es el de tu ciudad.',
    noExiste: 'Este enlace de invitación no existe o ya no está activo.',
    cargando: 'Cargando…',
    // C-REFERIDOS-CLIENTES-CONDUCTOR: el enlace que un conductor le pasa a sus pasajeros.
    clienteDe: (n: string) => `${n}, conductor de Divoox, te invitó a pedir tus viajes en Divoox.`,
    clientePaso1:
      'Crea tu cuenta aquí mismo en la web o baja la app Divoox (la de pedir viajes y comida).',
    clientePaso3: 'Listo: pide tu viaje cuando quieras. Puede tocarte el mismo conductor.',
  },
  en: {
    titulo: 'You’re invited to Divoox',
    de: (n: string) => `${n} invited you to Divoox.`,
    gerente: (n: string, c: string | null) =>
      `You join the team of ${n}, Divoox Zone Manager${c ? ` in ${c}` : ''}. You’re in right away, with no one needing to accept you.`,
    pasos: 'How to join',
    paso1:
      'Create your account right here on the web or get the app. To drive, Divoox Driver; to order, Divoox.',
    paso1Equipo:
      'Create your driver account: right here on the web or by getting Divoox Driver. It’s for driving, not the ordering app.',
    web: 'Create my driver account',
    paso2: 'You don’t have to type any code: your invitation is already saved.',
    webCliente: 'Create my account',
    comercio: 'Do you have a restaurant or a business? Sign it up here',
    paso3: 'Done: you’re signed up with your invitation.',
    driver: 'Get Divoox Driver',
    cliente: 'Get Divoox',
    otras: 'Other ways to get the apps',
    porCiudad: 'Sign up and choose your city. Your Zone Manager is the one in your city.',
    noExiste: 'This invitation link doesn’t exist or is no longer active.',
    cargando: 'Loading…',
    clienteDe: (n: string) => `${n}, a Divoox driver, invited you to book your rides on Divoox.`,
    clientePaso1:
      'Create your account right here on the web or get the Divoox app (the one for booking rides and ordering food).',
    clientePaso3: 'Done: book your ride whenever you want. You may even get the same driver.',
  },
};

type Invitacion = {
  codigo: string;
  nombre: string;
  equipo: string | null;
  ciudad: string | null;
  linea?: boolean;
  gerente?: boolean;
  /** Código personal de un conductor (sin equipo): con `?para=cliente`, la página habla al pasajero. */
  deConductor?: boolean;
};

/** `?para=cliente`: el enlace de «Invita a tus clientes» de Driver. */
const paraCliente = () =>
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('para') === 'cliente';

/** «YUSWALDO» → «Yuswaldo»: el nombre como se escribe, aunque la cuenta lo tenga en mayúsculas. */
const comoNombre = (n: string) =>
  n
    .toLocaleLowerCase('es')
    .replace(/(^|[\s-])(\p{L})/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase('es'));

export function Invitacion({ idioma, codigo }: { idioma: Idioma; codigo: string }) {
  const t = enIdioma(T, idioma);
  const [inv, setInv] = useState<Invitacion | null | undefined>(undefined);
  const [cliente] = useState(paraCliente);
  // C-GERENTE-POR-CIUDAD: un enlace viejo de un Gerente no pide nada: manda la ciudad.
  const [porCiudad, setPorCiudad] = useState(false);
  useEffect(() => {
    let vivo = true;
    fetch(`/datos/publico/invitacion/${encodeURIComponent(codigo)}`)
      .then(async (r) => {
        if (!r.ok) return null;
        const d = (await r.json()) as { invitacion: Invitacion | null; porCiudad?: boolean };
        if (vivo) setPorCiudad(Boolean(d.porCiudad));
        return d.invitacion;
      })
      .then((x) => {
        if (!vivo) return;
        setInv(x);
        // C-ENLACE-INVITA-SOLO: la invitación queda guardada; el registro en la web la aplica solo.
        const galleta = x
          ? cookieInvitacion(x.codigo, window.location.protocol === 'https:')
          : null;
        if (galleta) document.cookie = galleta;
      })
      .catch(() => {
        if (vivo) setInv(null);
      });
    return () => {
      vivo = false;
    };
  }, [codigo]);
  return (
    <section className="descargas-cabeza invitacion" data-testid="invitacion">
      <h1>{t.titulo}</h1>
      {inv === undefined ? <p className="pista">{t.cargando}</p> : null}
      {inv === null && !porCiudad ? <p role="alert">{t.noExiste}</p> : null}
      {porCiudad ? (
        <>
          <p style={{ fontSize: 20 }} data-testid="invitacion-ciudad">
            {t.porCiudad}
          </p>
          <div className="fila-botones">
            <a className="boton" href="/driver/">
              {t.web}
            </a>
            <a
              className="boton secundario"
              href={GOOGLE_PLAY.cliente}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t.cliente}
            </a>
          </div>
          <p>
            <Enlace a="/download">{t.otras}</Enlace>
          </p>
        </>
      ) : null}
      {inv ? (
        <>
          <p style={{ fontSize: 20 }} data-testid="invitacion-de">
            {cliente && inv.deConductor
              ? t.clienteDe(comoNombre(inv.nombre))
              : t.de(comoNombre(inv.nombre))}
          </p>
          {inv.equipo ? (
            <p style={{ fontSize: 18 }} data-testid="invitacion-equipo">
              {inv.gerente
                ? t.gerente(comoNombre(inv.nombre), inv.ciudad)
                : // C-SIN-EQUIPOS-DE-LINEA (14 dic 2026, Richard): ningún enlace dice «vas a entrar al
                  // equipo…» ni «a la línea…»: fuera del Gerente de Zona, el equipo es el de la ciudad.
                  t.porCiudad}
            </p>
          ) : null}
          <h2>{t.pasos}</h2>
          <ol>
            <li>
              {inv.equipo ? t.paso1Equipo : cliente && inv.deConductor ? t.clientePaso1 : t.paso1}
            </li>
            <li data-testid="invitacion-guardada">{t.paso2}</li>
            <li>{cliente && inv.deConductor ? t.clientePaso3 : t.paso3}</li>
          </ol>
          {/* C-EQUIPO-JOIN-WEB (29 nov 2026): el código de un equipo es para manejar. Con el botón
              de la app de pedir, la gente del líder se registraba como cliente y su código se perdía.
              Ahora: crear la cuenta de conductor en la web (con el código ya puesto) o bajar Driver. */}
          {inv.equipo ? (
            <div className="fila-botones">
              <a
                className="boton"
                href={`/driver/?equipo=${encodeURIComponent(inv.codigo)}`}
                data-testid="invitacion-web"
              >
                {t.web}
              </a>
              <a
                className="boton secundario"
                href={tiendaConInvitacion(GOOGLE_PLAY.driver, inv.codigo)}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="invitacion-bajar-driver"
              >
                {t.driver}
              </a>
            </div>
          ) : cliente && inv.deConductor ? (
            <div className="fila-botones">
              <a className="boton" href="/app/" data-testid="invitacion-web-cliente">
                {t.webCliente}
              </a>
              <a
                className="boton secundario"
                href={tiendaConInvitacion(GOOGLE_PLAY.cliente, inv.codigo)}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="invitacion-bajar-cliente"
              >
                {t.cliente}
              </a>
            </div>
          ) : (
            <div className="fila-botones">
              <a className="boton" href="/app/" data-testid="invitacion-web-cliente">
                {t.webCliente}
              </a>
              <a
                className="boton secundario"
                href="/driver/"
                data-testid="invitacion-web-conductor"
              >
                {t.web}
              </a>
              <a
                className="boton secundario"
                href={tiendaConInvitacion(GOOGLE_PLAY.driver, inv.codigo)}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="invitacion-bajar-driver"
              >
                {t.driver}
              </a>
              <a
                className="boton secundario"
                href={tiendaConInvitacion(GOOGLE_PLAY.cliente, inv.codigo)}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="invitacion-bajar-cliente"
              >
                {t.cliente}
              </a>
            </div>
          )}
          {/* C-ENLACE-INVITA-SOLO: el comercio de la ciudad entra al equipo de su Gerente igual de solo. */}
          {inv.equipo ? (
            <p>
              <a href="/panel?registro=restaurante" data-testid="invitacion-comercio">
                {t.comercio}
              </a>
            </p>
          ) : null}
          <p>
            <Enlace a="/download">{t.otras}</Enlace>
          </p>
        </>
      ) : null}
    </section>
  );
}
