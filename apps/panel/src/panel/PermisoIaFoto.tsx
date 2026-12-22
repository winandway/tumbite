import { type ReactNode, useEffect, useRef, useState } from 'react';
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
  /** Sube con cada respuesta guardada: `<FilaPermisoIaFoto key={ia.version} …/>` vuelve a leerla. */
  version: number;
} {
  const t = textosPermisoIaComercio(idioma);
  const [abierto, setAbierto] = useState(false);
  const [version, setVersion] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  async function asegurar(): Promise<boolean> {
    // C-PERMISO-IA-COMERCIO-QUITAR: se pregunta al servidor en CADA lectura; un «sí» quitado no puede
    // seguir valiendo en una pantalla que ya estaba abierta.
    let permiso: boolean | null = null;
    try {
      permiso = (await pedir<{ permisoIa: boolean | null }>('GET', RUTA)).permisoIa;
    } catch (x) {
      // Sin poder leer la respuesta guardada, se pregunta: nunca se manda la foto sin el «sí».
      console.warn('permiso de IA: no se pudo leer; se pregunta', x);
    }
    if (!hayQuePedirPermisoIaComercio(permiso)) return true;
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
      setVersion((v) => v + 1);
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

  return { asegurar, aviso, aMano: t.aMano, version };
}

/**
 * C-PERMISO-IA-COMERCIO-QUITAR (22 dic 2026, auditor de tiendas; Apple 5.1.1(ii)) — todos los países. En
 * Productos del panel: si el comercio dio su permiso, lo puede quitar con un clic.
 */
export function FilaPermisoIaFoto({ idioma }: { idioma: Idioma }) {
  const t = textosPermisoIaComercio(idioma);
  const [permiso, setPermiso] = useState<boolean | null | undefined>(undefined);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let vivo = true;
    pedir<{ permisoIa: boolean | null }>('GET', RUTA)
      .then((r) => vivo && setPermiso(r.permisoIa))
      .catch((x: unknown) => {
        console.warn('permiso de IA: no se pudo leer en Productos', x);
        if (vivo) setError(x instanceof Error ? x.message : String(x));
      });
    return () => {
      vivo = false;
    };
  }, []);

  async function quitar() {
    setGuardando(true);
    setError('');
    try {
      await pedir('POST', RUTA, { acepto: false });
      setPermiso(false);
      setAviso(t.quitado);
    } catch (x) {
      setError(x instanceof Error ? x.message : String(x));
    } finally {
      setGuardando(false);
    }
  }

  if (permiso === undefined && !error) return null;
  return (
    <div className="tarjeta" data-testid="fila-permiso-ia" style={{ marginBottom: 16 }}>
      <strong>{t.filaTitulo}</strong>
      <p className="ayuda" role="status">
        {aviso || (permiso === true ? t.filaDado : t.filaSinDar)}
      </p>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {permiso === true ? (
        <button
          type="button"
          className="boton secundario"
          disabled={guardando}
          data-testid="permiso-ia-quitar"
          onClick={() => void quitar()}
        >
          {t.quitar}
        </button>
      ) : null}
    </div>
  );
}
