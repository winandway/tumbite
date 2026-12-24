import { useState } from 'react';
import type { Idioma } from '@tumbite/compartido';
import { ir } from '../ruta';
import { pedir } from './api';
import { usePermisos } from './permisosPanel';

export function ChatOficial({
  id,
  nombre,
  idioma,
}: {
  id: string;
  nombre: string;
  idioma: Idioma;
}) {
  const { puedeVer } = usePermisos();
  const [estado, cambiar] = useState('');
  const en = idioma === 'en';
  if (!puedeVer('tickets.ver'))
    return <small>{en ? 'Support access required' : 'Se requiere acceso a soporte'}</small>;
  async function abrir() {
    cambiar('...');
    try {
      const r = await pedir<{ persona: string | null }>(
        'GET',
        '/datos/admin/camila/hilos?conductor=' + encodeURIComponent(id),
      );
      if (!r.persona) {
        cambiar(
          en
            ? 'No conversation available. Nothing was sent.'
            : 'Sin conversación disponible. No se envió nada.',
        );
        return;
      }
      const url = new URL(
        'camila',
        window.location.origin + window.location.pathname.replace(/\/$/, ''),
      );
      url.search = new URLSearchParams({ view: 'conversacion', person: r.persona }).toString();
      ir(url.pathname + url.search);
    } catch {
      cambiar(
        en ? 'Could not open support. Try again.' : 'No se pudo abrir soporte. Vuelve a intentar.',
      );
    }
  }
  return (
    <>
      <button
        type="button"
        className="boton secundario chico"
        disabled={estado === '...'}
        aria-label={(en ? 'Open Camila for ' : 'Abrir Camila para ') + nombre}
        onClick={() => void abrir()}
      >
        {en ? 'Open Camila' : 'Abrir Camila'}
      </button>
      {estado && <small role="status">{estado}</small>}
    </>
  );
}
