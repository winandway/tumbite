import { useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  type Idioma,
  ErrorApi,
  almacenNavegador,
  enIdioma,
  useBorrador,
} from '@tumbite/compartido';
import { SesionArmazon } from './armazon/Armazon';
import { pedir } from './api';
import { Campo, CampoClave } from './CampoClave';

/**
 * C-COMERCIO-CONTACTOS (21 dic 2026, Richard; caso de un comercio de El Vigía que entró sin confirmar
 * ni su correo ni su celular) — todos los países. En la web, el comercio no pasa a su panel hasta
 * confirmar su correo (después del celular, que pide `PuertaCelular`). Es la misma regla que la app
 * Merchant (`PuertaCorreo`): la decide el servidor con `debeConfirmarCorreo` de `GET /datos/cuentas/perfil`.
 *
 * - La pantalla avanza sola: mira el correo cada pocos segundos y al volver a la pestaña.
 * - «Mandar el enlace otra vez», «Ya lo confirmé» y «¿Correo equivocado? Cámbialo» (con la contraseña).
 * - Si el servidor no responde, no se bloquea a nadie.
 */
export const CADA_MS_CORREO_WEB = 5000;

const T = {
  es: {
    titulo: 'Confirma tu correo',
    porQue:
      'Por este correo te llegan los recibos, los pagos y los avisos importantes de tu negocio.',
    enviamos: 'Te mandamos un enlace a',
    abrelo: 'Ábrelo para confirmar tu correo. Esta pantalla avanza sola.',
    spam: '¿No te llegó? Mira en la carpeta de correo no deseado (spam) y revisa que el correo esté bien escrito.',
    rebotado:
      'No pudimos entregar el correo a esta dirección: no existe o no recibe mensajes. Cámbiala aquí abajo.',
    reenviar: 'Mandar el enlace otra vez',
    reenviando: 'Mandando…',
    reenviado: 'Te lo mandamos otra vez. Puede tardar un minuto.',
    yaLoHice: 'Ya lo confirmé',
    todavia: 'Todavía no vemos tu correo confirmado. Toca el enlace del correo y vuelve aquí.',
    cambiar: '¿Correo equivocado? Cámbialo',
    correoNuevo: 'Correo nuevo',
    clave: 'Tu contraseña, para confirmar',
    ver: 'Ver',
    ocultar: 'Ocultar',
    guardar: 'Cambiar el correo y mandar el enlace',
    guardando: 'Guardando…',
    cancelar: 'Cancelar',
    cambiado: 'Listo. Te mandamos el enlace a tu correo nuevo.',
    listo: 'Tu correo quedó confirmado.',
    seguir: 'Continuar',
  },
  en: {
    titulo: 'Confirm your email',
    porQue: 'This is where your receipts, payouts and important updates for your business arrive.',
    enviamos: 'We sent a link to',
    abrelo: 'Open it to confirm your email. This screen moves on by itself.',
    spam: 'Don’t see it? Check your spam or junk folder, and make sure the email is spelled right.',
    rebotado:
      'We couldn’t deliver the email to this address: it doesn’t exist or can’t receive mail. Change it below.',
    reenviar: 'Send the link again',
    reenviando: 'Sending…',
    reenviado: 'We sent it again. It can take a minute.',
    yaLoHice: 'I already confirmed it',
    todavia: 'We don’t see your email confirmed yet. Tap the link in the email and come back here.',
    cambiar: 'Wrong email? Change it',
    correoNuevo: 'New email',
    clave: 'Your password, to confirm',
    ver: 'Show',
    ocultar: 'Hide',
    guardar: 'Change email and send the link',
    guardando: 'Saving…',
    cancelar: 'Cancel',
    cambiado: 'Done. We sent the link to your new email.',
    listo: 'Your email is confirmed.',
    seguir: 'Continue',
  },
};

type Perfil = { correo: string; correoRebotado?: boolean; debeConfirmarCorreo?: boolean };
type Paso = 'leyendo' | 'falta' | 'listo' | 'libre';

const mensajeDe = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));

export function PuertaCorreoWeb({
  activa,
  idioma,
  children,
}: {
  /** Solo para cuentas de comercio. */
  activa: boolean;
  idioma: Idioma;
  children: ReactNode;
}) {
  const t = enIdioma(T, idioma);
  const [paso, setPaso] = useState<Paso>(activa ? 'leyendo' : 'libre');
  const [correo, setCorreo] = useState('');
  const [rebotado, setRebotado] = useState(false);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState<'' | 'reenviar' | 'mirar' | 'cambiar'>('');
  const [cambiando, setCambiando] = useState(false);
  // C-BORRADOR-TODOS: el correo nuevo escrito no se pierde al recargar (la contraseña nunca se guarda).
  const cuenta = useContext(SesionArmazon).usuario?.id ?? 'sin-sesion';
  const b = useBorrador({
    formulario: 'puerta-correo-web',
    cuenta,
    inicial: { correo: '' },
    almacen: almacenNavegador,
  });
  const correoNuevo = b.valores.correo;
  const [clave, setClave] = useState('');
  const pasoRef = useRef(paso);
  useEffect(() => {
    pasoRef.current = paso;
  }, [paso]);

  /** Mira el correo. true si ya no hace falta confirmarlo. */
  const comprobar = useCallback(async (): Promise<boolean> => {
    try {
      const r = await pedir<{ perfil: Perfil }>('GET', '/datos/cuentas/perfil');
      setCorreo(r.perfil.correo);
      setRebotado(r.perfil.correoRebotado === true);
      const debe = r.perfil.debeConfirmarCorreo === true;
      setPaso((p) =>
        debe
          ? p === 'libre'
            ? p
            : 'falta'
          : p === 'falta'
            ? 'listo'
            : p === 'leyendo'
              ? 'libre'
              : p,
      );
      return !debe;
    } catch (e) {
      console.warn('correo de la cuenta: no se pudo leer', e);
      // Nunca se bloquea a nadie por no poder leer: el servidor frena lo que haga falta.
      setPaso((p) => (p === 'leyendo' ? 'libre' : p));
      return false;
    }
  }, []);

  useEffect(() => {
    if (!activa) return;
    const primero = setTimeout(() => void comprobar(), 0);
    const reloj = setInterval(() => {
      if (pasoRef.current === 'falta' && !document.hidden) void comprobar();
    }, CADA_MS_CORREO_WEB);
    const alVolver = () => {
      if (!document.hidden && pasoRef.current === 'falta') void comprobar();
    };
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      clearTimeout(primero);
      clearInterval(reloj);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [activa, comprobar]);

  if (paso === 'leyendo') return null;
  if (paso === 'libre') return <>{children}</>;
  if (paso === 'listo')
    return (
      <section className="super puerta-celular" data-testid="correo-confirmado">
        <div className="tarjeta-form">
          <h1>{t.listo}</h1>
          <button
            type="button"
            className="boton"
            data-testid="correo-continuar"
            onClick={() => setPaso('libre')}
          >
            {t.seguir}
          </button>
        </div>
      </section>
    );

  async function reenviar() {
    setOcupado('reenviar');
    setError('');
    setAviso('');
    try {
      await pedir('POST', '/datos/cuentas/confirmar/reenviar', {});
      setAviso(t.reenviado);
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setOcupado('');
    }
  }

  async function mirar() {
    setOcupado('mirar');
    setError('');
    setAviso('');
    const ya = await comprobar();
    if (!ya) setAviso(t.todavia);
    setOcupado('');
  }

  async function cambiar() {
    setOcupado('cambiar');
    setError('');
    setAviso('');
    try {
      await pedir('POST', '/datos/cuentas/correo', {
        correo: correoNuevo.trim().toLowerCase(),
        clave,
      });
      setCambiando(false);
      setClave('');
      await b.limpiar();
      setAviso(t.cambiado);
      await comprobar();
    } catch (x) {
      setError(mensajeDe(x));
    } finally {
      setOcupado('');
    }
  }

  return (
    <section className="super puerta-celular" data-testid="puerta-correo">
      <form
        className="tarjeta-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (cambiando) void cambiar();
          else void mirar();
        }}
      >
        <h1>{t.titulo}</h1>
        <p data-testid="correo-para-comercio">{t.porQue}</p>
        {rebotado ? (
          <p className="error-general" role="alert" data-testid="correo-rebotado">
            {t.rebotado}
          </p>
        ) : (
          <>
            <p className="pista">
              {t.enviamos} <strong>{correo}</strong>
            </p>
            <p className="pista">{t.abrelo}</p>
            <p className="pista">{t.spam}</p>
          </>
        )}
        {aviso ? (
          <p className="texto-exito" role="status">
            {aviso}
          </p>
        ) : null}
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : null}
        {cambiando || rebotado ? (
          <>
            <Campo
              etiqueta={t.correoNuevo}
              tipo="email"
              modoTeclado="email"
              autoComplete="email"
              valor={correoNuevo}
              cambiar={(x) => b.cambiar('correo', x)}
            />
            <CampoClave
              etiqueta={t.clave}
              valor={clave}
              cambiar={setClave}
              textoVer={t.ver}
              textoOcultar={t.ocultar}
              autoComplete="current-password"
            />
            <button
              type="submit"
              className="boton"
              data-testid="correo-cambiar-guardar"
              disabled={ocupado === 'cambiar' || !correoNuevo.trim() || !clave}
            >
              {ocupado === 'cambiar' ? t.guardando : t.guardar}
            </button>
            {cambiando ? (
              <button type="button" className="boton terciario" onClick={() => setCambiando(false)}>
                {t.cancelar}
              </button>
            ) : null}
          </>
        ) : (
          <>
            <button
              type="submit"
              className="boton"
              data-testid="correo-ya-lo-hice"
              disabled={ocupado === 'mirar'}
            >
              {t.yaLoHice}
            </button>
            <button
              type="button"
              className="boton secundario"
              data-testid="correo-reenviar"
              disabled={ocupado === 'reenviar'}
              onClick={() => void reenviar()}
            >
              {ocupado === 'reenviar' ? t.reenviando : t.reenviar}
            </button>
            <button type="button" className="boton terciario" onClick={() => setCambiando(true)}>
              {t.cambiar}
            </button>
          </>
        )}
      </form>
    </section>
  );
}
