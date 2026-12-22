import { type ReactNode, useRef, useState } from 'react';
import {
  type Idioma,
  enlacePrivacidad,
  hayQuePedirPermisoIaComercio,
  textosPermisoIaComercio,
} from '@tumbite/compartido';
import { pedir } from './api';
import { Dialogo } from './SuperRezagados';
import './rezagados.css';

const RUTA = '/datos/mi-restaurante/permiso-ia';

/**
 * C-PERMISO-IA-COMERCIO (22 dic 2026) — todos los países. El mismo aviso de Divoox Merchant en el panel
 * de comercios: antes de mandar la foto a la IA, «sí» o «no». Solo un «sí» guardado en el servidor
 * deja pasar sin preguntar; el servidor tampoco lee la foto sin él.
 */
export function usePermisoIaFoto(idioma: Idioma): {
  asegurar: () => Promise<boolean>;
  aviso: ReactNode;
  aMano: string;
} {
  const t = textosPermisoIaComercio(idioma);
  const [abierto, setAbierto] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const permiso = useRef<boolean | null | undefined>(undefined);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  async function asegurar(): Promise<boolean> {
    if (permiso.current === undefined) {
      try {
        permiso.current = (await pedir<{ permisoIa: boolean | null }>('GET', RUTA)).permisoIa;
      } catch (x) {
        // Sin poder leer la respuesta guardada, se pregunta: nunca se manda la foto sin el «sí».
        console.warn('permiso de IA: no se pudo leer; se pregunta', x);
        permiso.current = null;
      }
    }
    if (!hayQuePedirPermisoIaComercio(permiso.current)) return true;
    setError('');
    setAbierto(true);
    return new Promise<boolean>((r) => {
      resolver.current = r;
    });
  }

  function cerrar(ok: boolean) {
    setAbierto(false);
    resolver.current?.(ok);
    resolver.current = null;
  }

  async function decidir(acepto: boolean) {
    setGuardando(true);
    setError('');
    try {
      await pedir('POST', RUTA, { acepto });
      permiso.current = acepto;
      cerrar(acepto);
    } catch (x) {
      setError(x instanceof Error ? x.message : String(x));
    } finally {
      setGuardando(false);
    }
  }

  const aviso = abierto ? (
    <Dialogo titulo={t.titulo} alCerrar={() => cerrar(false)} testId="permiso-ia-foto">
      <p>{t.texto}</p>
      <p>
        <a href={enlacePrivacidad(idioma)} target="_blank" rel="noreferrer">
          {t.politica}
        </a>
      </p>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
        <button
          type="button"
          className="boton"
          disabled={guardando}
          data-testid="permiso-ia-si"
          onClick={() => void decidir(true)}
        >
          {t.acepto}
        </button>
        <button
          type="button"
          className="boton secundario"
          disabled={guardando}
          data-testid="permiso-ia-no"
          onClick={() => void decidir(false)}
        >
          {t.noAcepto}
        </button>
      </div>
    </Dialogo>
  ) : null;

  return { asegurar, aviso, aMano: t.aMano };
}
