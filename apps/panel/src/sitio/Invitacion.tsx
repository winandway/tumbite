import { useEffect, useState } from 'react';
import { GOOGLE_PLAY, type Idioma, enIdioma } from '@tumbite/compartido';
import { Enlace } from '../Enlace';

/**
 * C-REFERIDOS-EQUIPOS (17 nov 2026): la página del enlace de invitación (/join/<código>), como los
 * enlaces de invitación de Uber y DiDi. Dice quién invita (solo su nombre) y a qué equipo, y cómo
 * entrar: bajar la app y escribir el código al registrarse. El código la une a su equipo para siempre.
 */
const T = {
  es: {
    titulo: 'Te invitaron a Divoox',
    de: (n: string) => `${n} te invitó a Divoox.`,
    equipo: (e: string, c: string | null) => `Vas a entrar al equipo «${e}»${c ? ` de ${c}` : ''}.`,
    linea: (e: string, c: string | null) =>
      `Vas a pedir entrar a la línea «${e}»${c ? ` de ${c}` : ''}. Su líder te acepta con un toque.`,
    // C-EQUIPO-GERENTE-DIRECTO: al equipo del Gerente de Zona se entra directo.
    gerente: (n: string, c: string | null) =>
      `Te unes al equipo de ${n}, Gerente de Zona de Divoox${c ? ` en ${c}` : ''}. Entras directo, sin esperar a que nadie te acepte.`,
    // C-SOCIO-FLOTA: el enlace de un Socio de Flota.
    flota: (n: string, c: string | null) =>
      `Entras a la flota de ${n}, Fleet Partner de Divoox${c ? ` en ${c}` : ''}. Sirve cualquier vehículo: moto, moto de carga, carro o camión.`,
    pasos: 'Cómo entrar',
    paso1: 'Baja la app. Si vas a manejar, baja Divoox Driver; si vas a pedir, baja Divoox.',
    paso1Equipo:
      'Crea tu cuenta de conductor: aquí mismo en la web o bajando Divoox Driver. Es para manejar, no la app de pedir.',
    web: 'Crear mi cuenta de conductor',
    paso2: 'Al crear tu cuenta, escribe este código en «Código de invitación»:',
    paso3: 'Listo: quedas registrado con tu invitación.',
    driver: 'Bajar Divoox Driver',
    cliente: 'Bajar Divoox',
    otras: 'Otras formas de bajar las apps',
    porCiudad: 'Regístrate y elige tu ciudad. Tu Gerente de Zona es el de tu ciudad.',
    noExiste: 'Este enlace de invitación no existe o ya no está activo.',
    cargando: 'Cargando…',
    // C-REFERIDOS-CLIENTES-CONDUCTOR: el enlace que un conductor le pasa a sus pasajeros.
    clienteDe: (n: string) => `${n}, conductor de Divoox, te invitó a pedir tus viajes en Divoox.`,
    clientePaso1: 'Baja la app Divoox (la de pedir viajes y comida).',
    clientePaso3: 'Listo: pide tu viaje cuando quieras. Puede tocarte el mismo conductor.',
  },
  en: {
    titulo: 'You’re invited to Divoox',
    de: (n: string) => `${n} invited you to Divoox.`,
    equipo: (e: string, c: string | null) => `You’ll join the “${e}” team${c ? ` in ${c}` : ''}.`,
    linea: (e: string, c: string | null) =>
      `You’ll ask to join the “${e}” line${c ? ` in ${c}` : ''}. Its leader accepts you with one tap.`,
    gerente: (n: string, c: string | null) =>
      `You join the team of ${n}, Divoox Zone Manager${c ? ` in ${c}` : ''}. You’re in right away, with no one needing to accept you.`,
    flota: (n: string, c: string | null) =>
      `You join the fleet of ${n}, Fleet Partner of Divoox${c ? ` in ${c}` : ''}. Any vehicle works: motorcycle, cargo motorcycle, car or truck.`,
    pasos: 'How to join',
    paso1: 'Get the app. If you’ll drive, get Divoox Driver; if you’ll order, get Divoox.',
    paso1Equipo:
      'Create your driver account: right here on the web or by getting Divoox Driver. It’s for driving, not the ordering app.',
    web: 'Create my driver account',
    paso2: 'When you create your account, enter this code in “Invitation code”:',
    paso3: 'Done: you’re signed up with your invitation.',
    driver: 'Get Divoox Driver',
    cliente: 'Get Divoox',
    otras: 'Other ways to get the apps',
    porCiudad: 'Sign up and choose your city. Your Zone Manager is the one in your city.',
    noExiste: 'This invitation link doesn’t exist or is no longer active.',
    cargando: 'Loading…',
    clienteDe: (n: string) => `${n}, a Divoox driver, invited you to book your rides on Divoox.`,
    clientePaso1: 'Get the Divoox app (the one for booking rides and ordering food).',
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
  /** C-SOCIO-FLOTA: el código de un Socio de Flota (es para manejar, como el de un equipo). */
  flota?: boolean;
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
        if (vivo) setInv(x);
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
          {inv.flota ? (
            <p style={{ fontSize: 18 }} data-testid="invitacion-flota">
              {t.flota(comoNombre(inv.nombre), inv.ciudad)}
            </p>
          ) : inv.equipo ? (
            <p style={{ fontSize: 18 }} data-testid="invitacion-equipo">
              {inv.gerente
                ? t.gerente(comoNombre(inv.nombre), inv.ciudad)
                : (inv.linea ? t.linea : t.equipo)(inv.equipo, inv.ciudad)}
            </p>
          ) : null}
          <h2>{t.pasos}</h2>
          <ol>
            <li>
              {inv.equipo || inv.flota
                ? t.paso1Equipo
                : cliente && inv.deConductor
                  ? t.clientePaso1
                  : t.paso1}
            </li>
            <li>
              {t.paso2}
              <p
                data-testid="invitacion-codigo"
                style={{ fontSize: 32, fontWeight: 800, letterSpacing: 2, margin: '8px 0' }}
              >
                {inv.codigo}
              </p>
            </li>
            <li>{cliente && inv.deConductor ? t.clientePaso3 : t.paso3}</li>
          </ol>
          {/* C-EQUIPO-JOIN-WEB (29 nov 2026): el código de un equipo es para manejar. Con el botón
              de la app de pedir, la gente del líder se registraba como cliente y su código se perdía.
              Ahora: crear la cuenta de conductor en la web (con el código ya puesto) o bajar Driver. */}
          {inv.equipo || inv.flota ? (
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
                href={GOOGLE_PLAY.driver}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t.driver}
              </a>
            </div>
          ) : cliente && inv.deConductor ? (
            <div className="fila-botones">
              <a
                className="boton"
                href={GOOGLE_PLAY.cliente}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="invitacion-bajar-cliente"
              >
                {t.cliente}
              </a>
            </div>
          ) : (
            <div className="fila-botones">
              <a
                className="boton"
                href={GOOGLE_PLAY.driver}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t.driver}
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
          )}
          <p>
            <Enlace a="/download">{t.otras}</Enlace>
          </p>
        </>
      ) : null}
    </section>
  );
}
