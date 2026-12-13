import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCheck, MessageCircle } from 'lucide-react';
import { type Idioma, enIdioma, telefonoParaMostrar } from '@tumbite/compartido';
import { pedir } from '../panel/api';
import './bienvenidaOperador.css';

/**
 * C-OPERACIONES-BIENVENIDA (12 dic 2026, fallo real: Fernando en Valencia) — todos los países.
 * Las piezas que usan el panel del Gerente de Zona y el superadministrador:
 *  - el estado de la bienvenida por WhatsApp de cada Gerente de Operaciones (y, si no le llegó, el
 *    botón para mandársela desde el WhatsApp propio);
 *  - el aviso «Aún no ha entrado» pasadas 24 horas;
 *  - «¿Quisiste decir …?» mientras se escribe el celular (no bloquea).
 */
export const TEXTOS_BIENVENIDA_OPERADOR = {
  es: {
    bienvenida: 'Bienvenida por WhatsApp',
    estados: {
      enviado: 'enviada',
      entregado: 'entregada',
      leido: 'leída',
      fallido: 'no le llegó',
    } as Record<string, string>,
    mandarYo: 'Mandársela desde mi WhatsApp',
    sinEntrarTitulo: 'Aún no ha entrado',
    sinEntrar: (n: string) =>
      `${n} todavía no ha entrado a su panel. Revisa que su celular esté bien escrito: con un número equivocado no le llega el código.`,
    revisar: (t: string) => `Número guardado: ${t}`,
    quisiste: (t: string) => `¿Quisiste decir ${t}?`,
    quisisteAyuda: 'Hay una cuenta confirmada en esta ciudad con los mismos siete números finales.',
    usar: 'Usar este número',
  },
  en: {
    bienvenida: 'WhatsApp welcome',
    estados: {
      enviado: 'sent',
      entregado: 'delivered',
      leido: 'read',
      fallido: 'not delivered',
    } as Record<string, string>,
    mandarYo: 'Send it from my WhatsApp',
    sinEntrarTitulo: 'Hasn’t signed in yet',
    sinEntrar: (n: string) =>
      `${n} hasn’t signed in to their panel yet. Check that their mobile number is right: with a wrong number the code never reaches them.`,
    revisar: (t: string) => `Saved number: ${t}`,
    quisiste: (t: string) => `Did you mean ${t}?`,
    quisisteAyuda: 'There’s a confirmed account in this city with the same last seven digits.',
    usar: 'Use this number',
  },
};
export const textosBienvenidaOperador = (idioma: Idioma) =>
  enIdioma(TEXTOS_BIENVENIDA_OPERADOR, idioma);

export type EstadoBienvenida = { estado: string; motivo: string | null; en: string } | null;

/** «Bienvenida por WhatsApp: entregada» y, si no le llegó, el botón para mandarla uno mismo. */
export function EstadoBienvenidaOperador({
  idioma,
  bienvenida,
  whatsapp,
}: {
  idioma: Idioma;
  bienvenida: EstadoBienvenida | undefined;
  whatsapp?: string | null;
}) {
  const t = textosBienvenidaOperador(idioma);
  if (!bienvenida) return null;
  const llego = bienvenida.estado === 'entregado' || bienvenida.estado === 'leido';
  return (
    <small
      className={`agente-op-bienvenida${llego ? ' ok' : bienvenida.estado === 'fallido' ? ' mal' : ''}`}
      data-testid="op-bienvenida"
    >
      {llego ? (
        <CheckCheck size={14} aria-hidden="true" />
      ) : (
        <MessageCircle size={14} aria-hidden="true" />
      )}
      <span>{`${t.bienvenida}: ${t.estados[bienvenida.estado] ?? bienvenida.estado}`}</span>
      {!llego && whatsapp ? (
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className="agente-op-mandar"
          data-testid="op-bienvenida-mandar"
        >
          {t.mandarYo}
        </a>
      ) : null}
    </small>
  );
}

/** El aviso de arriba: quién lleva más de 24 horas sin entrar. */
export function AvisoSinEntrar({
  idioma,
  personas,
}: {
  idioma: Idioma;
  personas: { id: string; nombre: string; telefonoRevisar?: string | null }[];
}) {
  const t = textosBienvenidaOperador(idioma);
  if (!personas.length) return null;
  return (
    <div className="agente-aviso alerta" role="alert" data-testid="op-sin-entrar">
      <AlertTriangle size={18} aria-hidden="true" />
      <div>
        <strong>{t.sinEntrarTitulo}</strong>
        {personas.map((p) => (
          <p key={p.id}>
            {t.sinEntrar(p.nombre)}
            {p.telefonoRevisar ? (
              <span className="agente-op-revisar">{` ${t.revisar(telefonoParaMostrar(p.telefonoRevisar))}`}</span>
            ) : null}
          </p>
        ))}
      </div>
    </div>
  );
}

/**
 * Mientras se escribe el celular, pregunta (sin bloquear) si en la ciudad hay una cuenta confirmada
 * con los mismos siete números finales y otro prefijo. `ruta`: la de consulta del panel que la usa.
 */
export function useSugerenciaCelular(ruta: string | null, telefono: string) {
  const [sugerencia, setSugerencia] = useState<string | null>(null);
  const digitos = telefono.replace(/\D/g, '');
  useEffect(() => {
    let vivo = true;
    if (!ruta || digitos.length < 10) {
      const t0 = setTimeout(() => vivo && setSugerencia(null), 0);
      return () => {
        vivo = false;
        clearTimeout(t0);
      };
    }
    const t = setTimeout(() => {
      pedir<{ sugerencia: string | null }>('POST', ruta, { telefono })
        .then((r) => vivo && setSugerencia(r.sugerencia))
        .catch(() => vivo && setSugerencia(null));
    }, 400);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [ruta, digitos, telefono]);
  return sugerencia;
}

/** «¿Quisiste decir …?» con el botón para usar ese número. No frena el guardado. */
export function SugerenciaCelular({
  idioma,
  sugerencia,
  usar,
}: {
  idioma: Idioma;
  sugerencia: string | null;
  usar: (n: string) => void;
}) {
  const t = textosBienvenidaOperador(idioma);
  if (!sugerencia) return null;
  return (
    <div className="agente-aviso alerta sugerencia-celular" role="status" data-testid="op-quisiste">
      <div>
        <strong>{t.quisiste(telefonoParaMostrar(sugerencia))}</strong>
        <p className="pista">{t.quisisteAyuda}</p>
      </div>
      <button
        type="button"
        className="boton secundario chico"
        data-testid="op-quisiste-usar"
        onClick={() => usar(sugerencia)}
      >
        {t.usar}
      </button>
    </div>
  );
}
