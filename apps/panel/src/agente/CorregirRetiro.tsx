import { useState } from 'react';
import { BANCOS_VENEZUELA, ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { Campo } from '../panel/CampoClave';
import { CampoPin, textosCaja } from './Caja';
import { pedir } from './zonaPanel';

/**
 * C-RETIRO-CORREGIR-DATOS (25 dic 2026, Gerencia; caso real de Valencia) — países donde el Gerente paga
 * el retiro (hoy Venezuela). En un retiro por pagar con los datos mal escritos, el Gerente de Zona o su
 * Gerente de Operaciones corrige el banco, la cédula o el celular, o se lo devuelve al conductor con el
 * motivo. Las dos piden el PIN: mueven el dinero de otra persona. El monto no se toca.
 */
const T = {
  es: {
    corregir: 'Corregir datos',
    devolver: 'Devolver al conductor',
    tituloCorregir: 'Corregir los datos del pago móvil',
    ayudaCorregir:
      'Confirma los datos con el conductor antes de guardarlos. Le llega un aviso y queda anotado quién los cambió. El monto no cambia.',
    tituloDevolver: 'Devolver el retiro al conductor',
    ayudaDevolver:
      'El dinero vuelve a sus ganancias y él puede pedirlo otra vez. Si ya le transferiste, no lo devuelvas: márcalo como pagado.',
    banco: 'Banco',
    elegirBanco: 'Elige el banco',
    cedula: 'Cédula del titular',
    telefono: 'Celular del pago móvil',
    motivo: 'Motivo (lo verá el conductor)',
    motivoAyuda: 'Por ejemplo: la cédula tiene un número de más.',
    guardar: 'Guardar los datos',
    confirmarDevolver: 'Devolver el retiro',
    guardando: 'Guardando…',
    volver: 'Volver',
    corregido: (n: string) => `Los datos de ${n} quedaron corregidos. Ya le llegó el aviso.`,
    devuelto: (n: string) => `El retiro volvió a ${n} con tu motivo. Ya puede pedirlo otra vez.`,
  },
  en: {
    corregir: 'Correct details',
    devolver: 'Return to the driver',
    tituloCorregir: 'Correct the payment details',
    ayudaCorregir:
      'Confirm the details with the driver before you save them. They get a notification, and we record who made the change. The amount stays the same.',
    tituloDevolver: 'Return the payout to the driver',
    ayudaDevolver:
      'The money goes back to their earnings and they can request it again. If you already sent the transfer, don’t return it: mark it as paid.',
    banco: 'Bank',
    elegirBanco: 'Choose the bank',
    cedula: 'Account holder ID',
    telefono: 'Phone number',
    motivo: 'Reason (the driver will see it)',
    motivoAyuda: 'For example: the ID number has one digit too many.',
    guardar: 'Save the details',
    confirmarDevolver: 'Return the payout',
    guardando: 'Saving…',
    volver: 'Back',
    corregido: (n: string) => `${n}’s details were corrected. They’ve been notified.`,
    devuelto: (n: string) =>
      `The payout went back to ${n} with your reason. They can request it again.`,
  },
};

type Retiro = {
  id: string;
  pais: string;
  banco: string;
  cedula: string;
  telefono: string;
  conductor: string;
};

export function CorregirRetiro({
  r,
  idioma,
  alListo,
}: {
  r: Retiro;
  idioma: Idioma;
  /** Quedó hecho: el aviso para mostrar arriba; la lista se vuelve a leer. */
  alListo: (aviso: string) => void;
}) {
  const t = enIdioma(T, idioma);
  const [abierto, setAbierto] = useState<'' | 'corregir' | 'devolver'>('');
  const [datos, setDatos] = useState({ banco: '', cedula: '', telefono: '' });
  const [motivo, setMotivo] = useState('');
  const [pin, setPin] = useState('');
  const [fallo, setFallo] = useState<{ texto: string; campo?: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  function abrir(cual: 'corregir' | 'devolver') {
    setDatos({ banco: r.banco, cedula: r.cedula, telefono: r.telefono });
    setMotivo('');
    setPin('');
    setFallo(null);
    setAbierto(cual);
  }
  async function enviar() {
    setFallo(null);
    setOcupado(true);
    try {
      const ruta = `/datos/agent/withdrawals/${encodeURIComponent(r.id)}`;
      if (abierto === 'corregir') await pedir('POST', `${ruta}/fix`, { ...datos, pin });
      else await pedir('POST', `${ruta}/return`, { motivo: motivo.trim(), pin });
      setAbierto('');
      alListo(abierto === 'corregir' ? t.corregido(r.conductor) : t.devuelto(r.conductor));
    } catch (x) {
      setFallo(x instanceof ErrorApi ? { texto: x.message, campo: x.campo } : { texto: String(x) });
    } finally {
      setOcupado(false);
    }
  }
  const de = (campo: string) => (fallo?.campo === campo ? fallo.texto : undefined);
  const enCasilla = ['banco', 'cedula', 'telefono'].includes(fallo?.campo ?? '');

  if (!abierto)
    return (
      <div className="agente-botones">
        <button
          type="button"
          className="boton secundario"
          data-testid="retiro-corregir"
          onClick={() => abrir('corregir')}
        >
          {t.corregir}
        </button>
        <button
          type="button"
          className="enlace"
          data-testid="retiro-devolver"
          onClick={() => abrir('devolver')}
        >
          {t.devolver}
        </button>
      </div>
    );
  const corrige = abierto === 'corregir';
  const cambio =
    datos.banco !== r.banco || datos.cedula !== r.cedula || datos.telefono !== r.telefono;
  const listo =
    pin.length === 4 &&
    (corrige
      ? cambio && Boolean(datos.banco.trim() && datos.cedula.trim() && datos.telefono.trim())
      : motivo.trim().length >= 5);
  return (
    <div className="agente-confirmar" data-testid={`retiro-${abierto}-formulario`}>
      <strong>{corrige ? t.tituloCorregir : t.tituloDevolver}</strong>
      <p className="pista">{corrige ? t.ayudaCorregir : t.ayudaDevolver}</p>
      {corrige ? (
        <>
          {r.pais === 'VE' ? (
            <div className="campo">
              <label htmlFor={`fix-banco-${r.id}`}>{t.banco}</label>
              <select
                id={`fix-banco-${r.id}`}
                value={datos.banco}
                aria-invalid={Boolean(de('banco'))}
                onChange={(e) => setDatos({ ...datos, banco: e.target.value })}
              >
                <option value="">{t.elegirBanco}</option>
                {BANCOS_VENEZUELA.map((b) => (
                  <option key={b.codigo} value={b.codigo}>
                    {b.codigo} · {b.nombre}
                  </option>
                ))}
              </select>
              {de('banco') ? <small className="peligro">{de('banco')}</small> : null}
            </div>
          ) : (
            <Campo
              etiqueta={t.banco}
              valor={datos.banco}
              cambiar={(banco) => setDatos({ ...datos, banco })}
              error={de('banco')}
              idioma={idioma}
            />
          )}
          <Campo
            casilla="documento"
            pais={r.pais}
            etiqueta={t.cedula}
            valor={datos.cedula}
            cambiar={(cedula) => setDatos({ ...datos, cedula })}
            error={de('cedula')}
            idioma={idioma}
          />
          <Campo
            casilla="celular"
            tipo="tel"
            pais={r.pais}
            etiqueta={t.telefono}
            valor={datos.telefono}
            cambiar={(telefono) => setDatos({ ...datos, telefono })}
            error={de('telefono')}
            idioma={idioma}
          />
        </>
      ) : (
        <div className="campo">
          <label htmlFor={`devolver-motivo-${r.id}`}>{t.motivo}</label>
          <input
            id={`devolver-motivo-${r.id}`}
            value={motivo}
            maxLength={200}
            onChange={(e) => setMotivo(e.target.value)}
          />
          <small className="pista">{t.motivoAyuda}</small>
        </div>
      )}
      <CampoPin
        id={`retiro-pin-${r.id}`}
        etiqueta={textosCaja(idioma).pinConfirma}
        valor={pin}
        cambiar={setPin}
      />
      {fallo && !enCasilla ? (
        <p className="error-general" role="alert">
          {fallo.texto}
        </p>
      ) : null}
      <div className="agente-botones">
        <button
          type="button"
          className="boton"
          data-testid="retiro-cambio-confirmar"
          disabled={!listo || ocupado}
          onClick={() => void enviar()}
        >
          {ocupado ? t.guardando : corrige ? t.guardar : t.confirmarDevolver}
        </button>
        <button type="button" className="enlace" onClick={() => setAbierto('')}>
          {t.volver}
        </button>
      </div>
    </div>
  );
}
