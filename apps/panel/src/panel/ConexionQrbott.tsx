import { useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma, nombreTipoComercio } from '@tumbite/compartido';
import { pedir } from './api';
import { Insignia } from './diseno/Insignia';

/**
 * C-QRBOTT-SYNC (29 nov 2026, Richard; caso Villa Recarga) — todos los países. Perfil de la tienda →
 * Conexiones. «Conectar QRBott» crea la llave de socio de Divoox (se muestra UNA vez, se copia y se
 * pega en QRBott); después se ve el estado, la última sincronización y cuántos productos llegaron.
 * También dice si la tienda ya tiene su cuenta de pago móvil para cobrar los pedidos.
 */
type Conexion = {
  estado: 'esperando' | 'conectada' | 'desconectada';
  prefijo: string;
  productos: number;
  ultimaSyncEn: string | null;
  ultimoError: string;
  desde: string;
};
type Datos = {
  tieneTienda: boolean;
  tipo: string | null;
  tiposTienda: string[];
  qrbott: Conexion | null;
  pagoMovil: { banco: string; titular: string; verificacion: string } | null;
  pais: string;
};

const T = {
  es: {
    titulo: 'QRBott',
    explica:
      'Si la tienda usa QRBott para su caja y su catálogo, sus productos, precios y existencias llegan solos a Divoox, y los pedidos de Divoox le entran a su QRBott.',
    estados: {
      esperando: 'Esperando a QRBott',
      conectada: 'Conectada',
      desconectada: 'Desconectada',
    } as Record<string, string>,
    conectar: 'Conectar QRBott',
    reconectar: 'Crear una llave nueva',
    tipo: 'Tipo de negocio',
    elegirTipo: 'Elige el tipo',
    sinTienda: 'Al conectar, se crea la tienda por aprobar con el nombre y la zona del negocio.',
    llaveTitulo: 'Llave de conexión',
    llaveAviso: 'Cópiala ahora: por seguridad no se vuelve a mostrar.',
    copiar: 'Copiar la llave',
    copiada: 'Copiada',
    pasos: [
      'En QRBott, entra a Configuración.',
      'Toca Conexiones y luego Divoox.',
      'Pega la llave y toca Conectar.',
    ],
    ultima: 'Última sincronización',
    nunca: 'Todavía no sincroniza',
    productos: (n: number) => `${n} productos de QRBott`,
    llave: 'Llave',
    desconectar: 'Desconectar',
    confirmar: '¿Desconectar QRBott? Sus productos se quedan, pero dejan de actualizarse.',
    pagoTitulo: 'Cobro por pago móvil',
    pagoListo: (b: string, t: string) => `Cuenta de pago móvil: ${b} · ${t}`,
    pagoConfirmada: 'Revisada por el equipo',
    pagoDeclarada: 'Escrita por la tienda',
    pagoFalta:
      'La tienda todavía no escribe su cuenta de pago móvil. La pone en Divoox Merchant, en Datos del comercio, para que el cliente le pague directo.',
    error: 'No pudimos cargar las conexiones de la tienda.',
    cargando: 'Cargando…',
  },
  en: {
    titulo: 'QRBott',
    explica:
      'If the store uses QRBott for its checkout and catalog, its products, prices and stock reach Divoox on their own, and Divoox orders reach its QRBott.',
    estados: {
      esperando: 'Waiting for QRBott',
      conectada: 'Connected',
      desconectada: 'Disconnected',
    } as Record<string, string>,
    conectar: 'Connect QRBott',
    reconectar: 'Create a new key',
    tipo: 'Business type',
    elegirTipo: 'Choose the type',
    sinTienda: 'Connecting creates the store, to approve, with the business name and area.',
    llaveTitulo: 'Connection key',
    llaveAviso: 'Copy it now: for security it isn’t shown again.',
    copiar: 'Copy the key',
    copiada: 'Copied',
    pasos: [
      'In QRBott, open Settings.',
      'Tap Connections, then Divoox.',
      'Paste the key and tap Connect.',
    ],
    ultima: 'Last sync',
    nunca: 'Not synced yet',
    productos: (n: number) => `${n} products from QRBott`,
    llave: 'Key',
    desconectar: 'Disconnect',
    confirmar: 'Disconnect QRBott? Its products stay, but stop updating.',
    pagoTitulo: 'Pago móvil payments',
    pagoListo: (b: string, t: string) => `Pago móvil account: ${b} · ${t}`,
    pagoConfirmada: 'Reviewed by the team',
    pagoDeclarada: 'Written by the store',
    pagoFalta:
      'The store hasn’t written its pago móvil account yet. It adds it in Divoox Merchant, in Business details, so customers pay it directly.',
    error: 'We couldn’t load the store connections.',
    cargando: 'Loading…',
  },
};

export function ConexionQrbott({
  id,
  idioma,
  alSincronizar,
}: {
  id: string;
  idioma: Idioma;
  alSincronizar?: () => void;
}) {
  const t = enIdioma(T, idioma);
  const [d, setD] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  const [tipo, setTipo] = useState('');
  const [llave, setLlave] = useState('');
  const [copiada, setCopiada] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    let vivo = true;
    pedir<Datos>('GET', `/datos/admin/kyc/negocio/${id}/conexiones`)
      .then((r) => {
        if (!vivo) return;
        if (!r || !Array.isArray(r.tiposTienda)) throw new Error(t.error);
        setD(r);
      })
      .catch(() => vivo && setError(t.error));
    return () => {
      vivo = false;
    };
  }, [id, vuelta, t.error]);
  async function conectar() {
    setOcupado(true);
    setError('');
    try {
      const r = await pedir<{ llave: string }>(
        'POST',
        `/datos/admin/kyc/negocio/${id}/conexiones/qrbott`,
        tipo ? { tipo } : {},
      );
      setLlave(r.llave);
      setCopiada(false);
      setVuelta((v) => v + 1);
      alSincronizar?.();
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }
  async function desconectar() {
    if (!window.confirm(t.confirmar)) return;
    setOcupado(true);
    try {
      await pedir('POST', `/datos/admin/kyc/negocio/${id}/conexiones/qrbott/desconectar`, {});
      setLlave('');
      setVuelta((v) => v + 1);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }
  async function copiar() {
    try {
      await navigator.clipboard.writeText(llave);
      setCopiada(true);
    } catch {
      // Sin permiso del portapapeles, la llave sigue a la vista para copiarla a mano.
      setCopiada(false);
    }
  }
  if (!d && !error) return <p role="status">{t.cargando}</p>;
  const x = d?.qrbott ?? null;
  const activa = x && x.estado !== 'desconectada';
  const lengua = idioma === 'en' ? 'en' : 'es';
  return (
    <div className="perfil-tienda-conexiones" data-testid="conexion-qrbott">
      <section className="perfil-tienda-datos">
        <h3>
          {t.titulo}{' '}
          {x ? (
            <Insignia
              tono={
                x.estado === 'conectada'
                  ? 'hecho'
                  : x.estado === 'esperando'
                    ? 'pendiente'
                    : 'apagado'
              }
            >
              {t.estados[x.estado]}
            </Insignia>
          ) : null}
        </h3>
        <p className="suave">{t.explica}</p>
        {activa ? (
          <dl>
            <dt>{t.ultima}</dt>
            <dd>{x.ultimaSyncEn ? x.ultimaSyncEn.slice(0, 16) : t.nunca}</dd>
            <dt>{t.llave}</dt>
            <dd>
              <code>{x.prefijo}…</code>
            </dd>
          </dl>
        ) : null}
        {activa && x.productos ? <p>{t.productos(x.productos)}</p> : null}
        {activa && x.ultimoError ? <p className="error-general">{x.ultimoError}</p> : null}
        {d && !d.tieneTienda ? (
          <div className="fila-botones">
            <label className="campo">
              <span>{t.tipo}</span>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value)}
                data-testid="conexion-tipo"
              >
                <option value="">{t.elegirTipo}</option>
                {d.tiposTienda.map((x) => (
                  <option key={x} value={x}>
                    {nombreTipoComercio(x, lengua)}
                  </option>
                ))}
              </select>
            </label>
            <p className="suave">{t.sinTienda}</p>
          </div>
        ) : null}
        {llave ? (
          <div className="perfil-tienda-llave" data-testid="conexion-llave">
            <p>
              <strong>{t.llaveTitulo}</strong>
            </p>
            <code>{llave}</code>
            <p className="suave">{t.llaveAviso}</p>
            <button type="button" className="boton chico" onClick={() => void copiar()}>
              {copiada ? t.copiada : t.copiar}
            </button>
            <ol>
              {t.pasos.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ol>
          </div>
        ) : null}
        <div className="fila-botones">
          <button
            type="button"
            className={activa ? 'boton secundario chico' : 'boton chico'}
            disabled={ocupado || (d ? !d.tieneTienda && !tipo : true)}
            onClick={() => void conectar()}
            data-testid="conectar-qrbott"
          >
            {activa ? t.reconectar : t.conectar}
          </button>
          {activa ? (
            <button
              type="button"
              className="boton terciario chico"
              disabled={ocupado}
              onClick={() => void desconectar()}
            >
              {t.desconectar}
            </button>
          ) : null}
        </div>
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : null}
      </section>
      {d?.pais === 'VE' ? (
        <section className="perfil-tienda-datos" data-testid="conexion-pago-movil">
          <h3>{t.pagoTitulo}</h3>
          {d.pagoMovil ? (
            <p>
              {t.pagoListo(d.pagoMovil.banco, d.pagoMovil.titular)}{' '}
              <Insignia tono={d.pagoMovil.verificacion === 'confirmada' ? 'hecho' : 'pendiente'}>
                {d.pagoMovil.verificacion === 'confirmada' ? t.pagoConfirmada : t.pagoDeclarada}
              </Insignia>
            </p>
          ) : (
            <p className="suave">{t.pagoFalta}</p>
          )}
        </section>
      ) : null}
    </div>
  );
}
