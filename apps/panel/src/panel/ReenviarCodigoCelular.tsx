import { useState } from 'react';
import { type Idioma, ErrorApi } from '@tumbite/compartido';
import { pedir } from './api';
import { usePermisos } from './permisosPanel';

/**
 * C-BONO-FALTA-CELULAR (2 dic 2026, Richard por Gerencia): el botón de Soporte para reenviarle al cliente
 * el código de confirmación de su celular, por WhatsApp (y SMS de respaldo), con los mismos topes de
 * siempre. Solo manda el código: no confirma nada ni regala nada. Se ve donde el bono dice «falta
 * confirmar su celular» (la ficha y la lista de clientes nuevos).
 */
const T = {
  es: {
    boton: 'Reenviarle el código de confirmación por WhatsApp',
    enviando: 'Enviando…',
    listo: (canal: string, ultimos: string) =>
      `Código enviado por ${canal === 'sms' ? 'SMS' : 'WhatsApp'} al celular que termina en ${ultimos}. Cuando lo escriba en la app, su bono le llega solo.`,
  },
  en: {
    boton: 'Resend the confirmation code on WhatsApp',
    enviando: 'Sending…',
    listo: (canal: string, ultimos: string) =>
      `Code sent by ${canal === 'sms' ? 'text' : 'WhatsApp'} to the phone ending in ${ultimos}. Once they enter it in the app, their bonus arrives on its own.`,
  },
};

export function ReenviarCodigoCelular({ id, idioma }: { id: string; idioma: Idioma }) {
  const t = T[idioma === 'en' ? 'en' : 'es'];
  const puede = usePermisos().puedeVer('clientes.corregir_correo');
  const [estado, setEstado] = useState<'listo' | 'enviando' | 'hecho'>('listo');
  const [texto, setTexto] = useState('');
  const [error, setError] = useState('');
  if (!puede) return null;
  return (
    <div className="reenviar-codigo" data-testid="reenviar-codigo">
      {estado !== 'hecho' ? (
        <button
          type="button"
          className="boton secundario"
          disabled={estado === 'enviando'}
          onClick={() => {
            setEstado('enviando');
            setError('');
            pedir<{ canal: string; ultimos: string }>(
              'POST',
              `/datos/admin/usuarios/${encodeURIComponent(id)}/telefono/codigo`,
            )
              .then((r) => {
                setTexto(t.listo(r.canal, r.ultimos));
                setEstado('hecho');
              })
              .catch((e: unknown) => {
                setError(e instanceof ErrorApi ? e.message : String(e));
                setEstado('listo');
              });
          }}
        >
          {estado === 'enviando' ? t.enviando : t.boton}
        </button>
      ) : (
        <p className="texto-exito" role="status">
          {texto}
        </p>
      )}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
