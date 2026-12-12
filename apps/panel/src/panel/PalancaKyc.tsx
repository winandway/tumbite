import { useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';

/**
 * C-PALANCA-KYC (11 dic 2026, Richard: «yo necesito autorizar desde aquí quién sí y quién no») —
 * todos los países. La palanca «Puede verificar conductores (KYC)» de UNA persona: un Gerente de Zona
 * (sin `operadorId`) o uno de sus gerentes de operaciones. Se guarda al tocarla y queda en la
 * auditoría con quién la cambió. Apagada, esa persona no registra ni verifica conductores (el
 * servidor lo rechaza); vender saldo, pagar, «En vivo» y su equipo siguen igual.
 */
const T = {
  es: {
    etiqueta: 'Puede verificar conductores (KYC)',
    para: (n: string) => `Puede verificar conductores (KYC): ${n}`,
    si: 'Sí',
    no: 'No',
    encendida: (n: string) => `${n} ya puede registrar y verificar conductores.`,
    apagada: (n: string) =>
      `${n} ya no registra ni verifica conductores. Lo demás de su panel sigue igual.`,
    fallo: 'No se pudo guardar. Inténtalo otra vez.',
  },
  en: {
    etiqueta: 'Can verify drivers (KYC)',
    para: (n: string) => `Can verify drivers (KYC): ${n}`,
    si: 'Yes',
    no: 'No',
    encendida: (n: string) => `${n} can now register and verify drivers.`,
    apagada: (n: string) =>
      `${n} no longer registers or verifies drivers. The rest of their panel stays the same.`,
    fallo: 'It couldn’t be saved. Try again.',
  },
};

export const textoPalancaKyc = (idioma: Idioma) => enIdioma(T, idioma).etiqueta;

export function PalancaKyc({
  idioma,
  agenteId,
  operadorId,
  nombre,
  valor,
  compacta = false,
  alCambiar,
}: {
  idioma: Idioma;
  agenteId: string;
  /** Con él, la palanca es la de ese gerente de operaciones; sin él, la del Gerente de Zona. */
  operadorId?: string;
  nombre: string;
  valor: boolean;
  /** Dentro de una tabla: solo la casilla con «Sí / No» (el título va en la cabecera). */
  compacta?: boolean;
  alCambiar?: (puede: boolean) => void;
}) {
  const t = enIdioma(T, idioma);
  const [puede, setPuede] = useState(valor);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  async function cambiar(nuevo: boolean) {
    setEnviando(true);
    setAviso(null);
    try {
      const ruta = operadorId
        ? `/datos/admin/agentes/${encodeURIComponent(agenteId)}/operaciones/${encodeURIComponent(operadorId)}/kyc`
        : `/datos/admin/agentes/${encodeURIComponent(agenteId)}/kyc`;
      await pedir('PUT', ruta, { puede: nuevo });
      setPuede(nuevo);
      setAviso({ ok: true, texto: nuevo ? t.encendida(nombre) : t.apagada(nombre) });
      alCambiar?.(nuevo);
    } catch (e) {
      setAviso({ ok: false, texto: e instanceof Error && e.message ? e.message : t.fallo });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className={`palanca-kyc${compacta ? ' compacta' : ''}`}>
      <label className="casilla-fila">
        <input
          type="checkbox"
          role="switch"
          checked={puede}
          disabled={enviando}
          aria-label={t.para(nombre)}
          onChange={(e) => void cambiar(e.target.checked)}
          data-testid={operadorId ? `palanca-kyc-${operadorId}` : 'palanca-kyc-gerente'}
        />{' '}
        {compacta ? (puede ? t.si : t.no) : t.etiqueta}
      </label>
      {aviso ? (
        <p
          className={aviso.ok ? 'texto-exito' : 'error-general'}
          role={aviso.ok ? 'status' : 'alert'}
        >
          {aviso.texto}
        </p>
      ) : null}
    </div>
  );
}
