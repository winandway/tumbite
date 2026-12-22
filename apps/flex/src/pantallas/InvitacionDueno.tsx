import { useContext, useEffect, useState } from 'react';
import { ErrorApi, type IdiomaFlex, type Usuario, enIdiomaFlex } from '@tumbite/compartido';
import { ir } from '../../../panel/src/ruta';
import { Acceso } from '../../../panel/src/panel/Acceso';
import { SesionArmazon } from '../../../panel/src/panel/armazon/Armazon';
import { pedir } from '../../../panel/src/panel/api';
import { BASE_FLEX, mensajeDe } from './PanelEmpresa';

/**
 * C-FLEX-ALTA-POR-EQUIPO (21 dic 2026, importadora de China) — todos los países. La página del enlace que le
 * llega al dueño de una empresa que creó el equipo: /panel/business/owner/<token>.
 * - Sin sesión: dice qué empresa le entregan y abre «Crear cuenta» (o «Entrar» si ya tiene cuenta)
 *   con su correo ya escrito. El correo del enlace prueba que es suyo: no le pedimos un código por
 *   SMS (un celular de China no recibe el SMS de Divoox).
 * - Con sesión: un botón que dice a quién afecta, «Aceptar la propiedad de importadora de China».
 * Va fuera de la puerta del celular: aceptar confirma el correo y con eso la puerta ya no frena.
 */

export const TEXTOS_INVITACION_DUENO = {
  es: {
    titulo: 'Tu cuenta de Divoox Flex',
    alta: (e: string) => `Divoox creó la cuenta de ${e} en Divoox Flex y te la entrega como dueño.`,
    traspaso: (e: string) => `Te nombraron el nuevo dueño de ${e} en Divoox Flex.`,
    paraCorreo: (c: string) => `La invitación es para ${c}.`,
    pasoNuevo:
      'Crea tu cuenta con ese correo y una clave. Después aceptas la propiedad con un toque.',
    pasoEntrar: 'Ya tienes una cuenta con ese correo: entra con tu clave y acepta la propiedad.',
    aceptarPropiedad: (e: string) => `Aceptar la propiedad de ${e}`,
    aceptando: 'Aceptando…',
    otroCorreo: (c: string) =>
      `Entraste con otra cuenta. Esta invitación es para ${c}: cierra la sesión y entra con ese correo.`,
    cerrarSesion: 'Cerrar sesión',
    estados: {
      aceptada:
        'Esta invitación ya se usó. Si eres el dueño, entra a tu empresa desde «Mis empresas».',
      revocada: 'Esta invitación se revocó. Pide a Divoox que te mande una nueva.',
      vencida: 'Esta invitación venció. Pide a Divoox que te mande una nueva.',
    } as Record<string, string>,
    noExiste: 'Este enlace no existe. Revisa que lo copiaste completo.',
    cargando: 'Cargando…',
  },
  en: {
    titulo: 'Your Divoox Flex account',
    alta: (e: string) =>
      `Divoox set up ${e}’s Divoox Flex account and is handing it to you as owner.`,
    traspaso: (e: string) => `You were named the new owner of ${e} on Divoox Flex.`,
    paraCorreo: (c: string) => `The invitation is for ${c}.`,
    pasoNuevo:
      'Create your account with that email and a password. Then accept ownership in one tap.',
    pasoEntrar: 'You already have an account with that email: sign in and accept ownership.',
    aceptarPropiedad: (e: string) => `Accept ownership of ${e}`,
    aceptando: 'Accepting…',
    otroCorreo: (c: string) =>
      `You’re signed in with a different account. This invitation is for ${c}: sign out and sign in with that email.`,
    cerrarSesion: 'Sign out',
    estados: {
      aceptada:
        'This invitation was already used. If you’re the owner, open your company from “My companies”.',
      revocada: 'This invitation was revoked. Ask Divoox to send you a new one.',
      vencida: 'This invitation expired. Ask Divoox to send you a new one.',
    } as Record<string, string>,
    noExiste: 'This link doesn’t exist. Check that you copied all of it.',
    cargando: 'Loading…',
  },
  zh: {
    titulo: '您的 Divoox Flex 账户',
    alta: (e: string) => `Divoox 已为 ${e} 开通 Divoox Flex 账户，并将其移交给您作为所有者。`,
    traspaso: (e: string) => `您已被指定为 ${e} 在 Divoox Flex 上的新所有者。`,
    paraCorreo: (c: string) => `此邀请发送给 ${c}。`,
    pasoNuevo: '请使用该邮箱设置密码并创建账户，然后一键接受所有权。',
    pasoEntrar: '该邮箱已有账户：请登录并接受所有权。',
    aceptarPropiedad: (e: string) => `接受 ${e} 的所有权`,
    aceptando: '处理中…',
    otroCorreo: (c: string) =>
      `您当前登录的是其他账户。此邀请发送给 ${c}：请退出登录，再用该邮箱登录。`,
    cerrarSesion: '退出登录',
    estados: {
      aceptada: '此邀请已被使用。如果您是所有者，请在“我的公司”中进入您的公司。',
      revocada: '此邀请已被撤销。请联系 Divoox 重新发送。',
      vencida: '此邀请已过期。请联系 Divoox 重新发送。',
    } as Record<string, string>,
    noExiste: '该链接不存在，请确认已完整复制。',
    cargando: '加载中…',
  },
};
const T = TEXTOS_INVITACION_DUENO;

type DatosInvitacion = {
  empresa: string;
  correo: string;
  nombre: string;
  motivo: 'alta' | 'traspaso';
  idioma: string;
  estado: 'pendiente' | 'aceptada' | 'revocada' | 'vencida';
  cuentaExiste: boolean;
  correoCoincide: boolean | null;
};

/** El token de la ruta /panel/business/owner/<token>, o null si la ruta es otra. */
export function tokenDueno(ruta: string): string | null {
  return /^\/panel\/business\/owner\/([A-Za-z0-9_-]+)$/.exec(ruta)?.[1] ?? null;
}

function useInvitacion(token: string, idioma: IdiomaFlex) {
  const t = enIdiomaFlex(T, idioma);
  const [inv, setInv] = useState<DatosInvitacion | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    pedir<{ invitacion: DatosInvitacion }>('GET', `${BASE_FLEX}/invitacion-dueno/${token}`)
      .then((r) => setInv(r.invitacion))
      .catch((x: unknown) =>
        setError(x instanceof ErrorApi && x.estado === 404 ? t.noExiste : mensajeDe(x)),
      );
  }, [token, t.noExiste]);
  return { inv, error, setError };
}

function Encabezado({ inv, idioma }: { inv: DatosInvitacion; idioma: IdiomaFlex }) {
  const t = enIdiomaFlex(T, idioma);
  return (
    <>
      <p>{inv.motivo === 'traspaso' ? t.traspaso(inv.empresa) : t.alta(inv.empresa)}</p>
      <p className="pista">{t.paraCorreo(inv.correo)}</p>
    </>
  );
}

/** Sin sesión: qué le entregan y el registro (o la entrada) con su correo ya escrito. */
export function InvitacionDuenoSinSesion({
  token,
  idioma,
  alEntrar,
}: {
  token: string;
  idioma: IdiomaFlex;
  alEntrar: (u: Usuario) => void;
}) {
  const t = enIdiomaFlex(T, idioma);
  const { inv, error } = useInvitacion(token, idioma);
  return (
    <main className="contenido" data-testid="invitacion-dueno">
      <section className="super flex-panel">
        <h1>{t.titulo}</h1>
        {error && (
          <p className="error-general" role="alert">
            {error}
          </p>
        )}
        {inv ? (
          <>
            <Encabezado inv={inv} idioma={idioma} />
            {inv.estado !== 'pendiente' ? (
              <p className="pista">{t.estados[inv.estado]}</p>
            ) : (
              <p>{inv.cuentaExiste ? t.pasoEntrar : t.pasoNuevo}</p>
            )}
          </>
        ) : (
          !error && <p>{t.cargando}</p>
        )}
      </section>
      {inv?.estado === 'pendiente' && (
        <Acceso
          idioma={idioma}
          tipo="empresa"
          correoInicial={inv.correo}
          modoInicial={inv.cuentaExiste ? 'entrar' : 'registro'}
          alEntrar={alEntrar}
        />
      )}
    </main>
  );
}

/** Con sesión: el botón que entrega la propiedad, con el nombre de la empresa. */
export function AceptarPropiedad({ token, idioma }: { token: string; idioma: IdiomaFlex }) {
  const t = enIdiomaFlex(T, idioma);
  const { inv, error, setError } = useInvitacion(token, idioma);
  const sesion = useContext(SesionArmazon);
  const [aceptando, setAceptando] = useState(false);
  async function aceptar() {
    setError('');
    setAceptando(true);
    try {
      const r = await pedir<{ empresaId: string }>(
        'POST',
        `${BASE_FLEX}/invitacion-dueno/${token}/aceptar`,
        {},
      );
      ir(`/panel/business/${r.empresaId}`);
    } catch (x) {
      setError(mensajeDe(x));
      setAceptando(false);
    }
  }
  return (
    <section className="super flex-panel" data-testid="aceptar-propiedad">
      <h1>{t.titulo}</h1>
      {error && (
        <p className="error-general" role="alert">
          {error}
        </p>
      )}
      {inv ? (
        <>
          <Encabezado inv={inv} idioma={idioma} />
          {inv.estado !== 'pendiente' ? (
            <p className="pista">{t.estados[inv.estado]}</p>
          ) : inv.correoCoincide === false ? (
            <p className="pista">
              {t.otroCorreo(inv.correo)}{' '}
              <button type="button" className="enlace" onClick={() => sesion.salir()}>
                {t.cerrarSesion}
              </button>
            </p>
          ) : (
            <button
              type="button"
              className="boton"
              disabled={aceptando}
              onClick={() => void aceptar()}
            >
              {aceptando ? t.aceptando : t.aceptarPropiedad(inv.empresa)}
            </button>
          )}
        </>
      ) : (
        !error && <p>{t.cargando}</p>
      )}
    </section>
  );
}
