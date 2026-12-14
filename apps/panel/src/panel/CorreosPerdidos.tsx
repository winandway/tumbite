import { useEffect, useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';

/**
 * C-CORREO-REENVIAR-PERDIDOS (13 dic 2026): si el cupo de correo del día tiró correos indispensables
 * que todavía sirven (confirmar el correo de una cuenta sin confirmar, aviso de cambio de cuenta de
 * cobro), el Resumen lo dice con su número y un botón que los reenvía una vez cada uno. Sin nada
 * pendiente no se muestra.
 */
type Perdidos = { total: number; confirmar: number; cobro: number };

const T = {
  es: {
    titulo: 'Correos que no salieron',
    texto: (p: Perdidos) =>
      `${p.total} ${p.total === 1 ? 'correo importante no salió' : 'correos importantes no salieron'} porque se llenó el cupo del día: ${p.confirmar} para confirmar una cuenta y ${p.cobro} de cambio de cuenta de cobro. Todavía sirven.`,
    boton: 'Reenviar lo que no salió',
    enviando: 'Reenviando…',
    listo: (n: number, quedan: number) =>
      quedan
        ? `Se reenviaron ${n}. Quedan ${quedan}: salen solos cuando el cupo se reinicie.`
        : `Se reenviaron ${n}.`,
    error: 'No se pudo reenviar ahora. Vuelve a intentarlo en unos minutos.',
  },
  en: {
    titulo: 'Emails that did not go out',
    texto: (p: Perdidos) =>
      `${p.total} important ${p.total === 1 ? 'email' : 'emails'} did not go out because the daily quota ran out: ${p.confirmar} to confirm an account and ${p.cobro} about a changed payout account. They are still useful.`,
    boton: 'Resend what did not go out',
    enviando: 'Resending…',
    listo: (n: number, quedan: number) =>
      quedan
        ? `${n} resent. ${quedan} left: they go out on their own when the quota resets.`
        : `${n} resent.`,
    error: 'Could not resend right now. Try again in a few minutes.',
  },
};

export function CorreosPerdidos({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [p, setP] = useState<Perdidos | null>(null);
  const [estado, setEstado] = useState<'quieto' | 'enviando' | 'error'>('quieto');
  const [aviso, setAviso] = useState('');
  useEffect(() => {
    let vivo = true;
    pedir<Perdidos>('GET', '/datos/admin/correo/perdidos')
      .then((r) => {
        if (vivo) setP(r);
      })
      .catch(() => {
        if (vivo) setP(null);
      });
    return () => {
      vivo = false;
    };
  }, []);
  if (!p?.total && !aviso) return null;
  async function reenviar() {
    setEstado('enviando');
    try {
      const r = await pedir<Perdidos & { enviados: number; quedan: number }>(
        'POST',
        '/datos/admin/correo/perdidos/reenviar',
        {},
      );
      setAviso(t.listo(r.enviados, r.total));
      setP(r);
      setEstado('quieto');
    } catch {
      setEstado('error');
    }
  }
  return (
    <section className="tarjeta" aria-label={t.titulo}>
      <h2>{t.titulo}</h2>
      {p?.total ? <p>{t.texto(p)}</p> : null}
      {aviso ? <p className="ok">{aviso}</p> : null}
      {estado === 'error' ? <p className="error">{t.error}</p> : null}
      {p?.total ? (
        <button
          type="button"
          className="boton"
          disabled={estado === 'enviando'}
          onClick={() => void reenviar()}
        >
          {estado === 'enviando' ? t.enviando : t.boton}
        </button>
      ) : null}
    </section>
  );
}
