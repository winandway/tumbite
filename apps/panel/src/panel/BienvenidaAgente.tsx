import { useState } from 'react';

/**
 * C-AGENTE-SOLO-CELULAR (30 nov 2026): al nombrar a un Agente Divoox le llega por WhatsApp su
 * bienvenida con el enlace del panel. Si Meta todavía no aprobó la plantilla (o WhatsApp no está
 * encendido), el equipo la manda a mano: «Copiar mensaje para WhatsApp» y «Abrir WhatsApp» con el
 * chat de ese número y el mensaje ya escrito.
 */
export type Bienvenida = {
  enviado: boolean;
  mensaje: string;
  enlace: string;
  whatsapp: string | null;
};

export const TEXTOS_BIENVENIDA = {
  es: {
    enviado: 'Le llegó por WhatsApp su bienvenida con el enlace del panel.',
    aMano: 'Mándale este mensaje por WhatsApp para que entre a su panel (todavía no sale solo):',
    copiar: 'Copiar mensaje para WhatsApp',
    copiado: 'Mensaje copiado',
    abrir: 'Abrir WhatsApp con su número',
  },
  en: {
    enviado: 'Their welcome with the panel link went out on WhatsApp.',
    aMano:
      'Send them this message on WhatsApp so they can open their panel (it isn’t sent automatically yet):',
    copiar: 'Copy message for WhatsApp',
    copiado: 'Message copied',
    abrir: 'Open WhatsApp with their number',
  },
} as const;

export function BienvenidaAgente({ b, idioma }: { b: Bienvenida; idioma: 'es' | 'en' }) {
  const t = idioma === 'en' ? TEXTOS_BIENVENIDA.en : TEXTOS_BIENVENIDA.es;
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(b.mensaje);
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  }
  return (
    <div className="flex-tarjeta" data-testid="agente-bienvenida" data-enviado={b.enviado}>
      <p className={b.enviado ? 'texto-exito' : 'pista'}>{b.enviado ? t.enviado : t.aMano}</p>
      <p className="agente-bienvenida-texto" data-testid="agente-bienvenida-mensaje">
        {b.mensaje}
      </p>
      <div className="fila-botones">
        <button
          type="button"
          className="boton"
          data-testid="agente-bienvenida-copiar"
          onClick={() => void copiar()}
        >
          {copiado ? t.copiado : t.copiar}
        </button>
        {b.whatsapp ? (
          <a
            className="boton secundario"
            href={b.whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="agente-bienvenida-whatsapp"
          >
            {t.abrir}
          </a>
        ) : null}
      </div>
    </div>
  );
}
