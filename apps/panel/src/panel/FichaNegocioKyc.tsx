import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { pedir } from './api';
import { SelectorCiudad, zonasConPais } from './SelectorCiudad';
import { Insignia } from './diseno/Insignia';
import { MarcaVerificado } from './MarcaVerificado';
import type { Tono } from './diseno/estados';
import { FotoGrande, enlaceFicha } from './KycPiezas';

/**
 * C-MERCHANT-POR-FOTO (29 nov 2026, Richard; caso Villa Recarga) — todos los países. La ficha de un
 * negocio en Verificaciones → «Divoox Merchant», como un KYC de tienda de verdad:
 * - arriba, los pasos para aceptar la tienda, con quién los hace (el equipo o el negocio);
 * - la ZONA, obligatoria: sin ella no se aprueba;
 * - cada foto (documento del dueño, reverso, cara y local) con «Aprobar» y «Pedir de nuevo» (con su
 *   motivo, que le llega al dueño). Nada «a mano» sin botón. Con la última foto aprobada y la zona
 *   puesta, la verificación queda aprobada sola;
 * - después, la tienda (menú y datos) se aprueba en su ficha.
 * Lee `GET /datos/admin/kyc/negocio/:id`; decide con `POST …/pieza` y `PUT …/zona`.
 */
type Pieza = 'doc_frente' | 'doc_reverso' | 'selfie' | 'local';
type Ficha = {
  negocio: {
    id: string;
    nombre: string;
    zona: { id: string; nombre: string } | null;
    tipoComercio: string;
    tienda: { id: string; estado: string; direccion: string } | null;
    dueno: {
      id: string;
      nombre: string;
      telefono: string;
      verificado: boolean;
      /** C-CELULAR-VERIFICADO: si su celular está verificado con el código. */
      telefonoVerificado?: boolean;
    } | null;
  };
  verificacion: {
    estado: string;
    motivo: string;
    revisado: string | null;
    revisadoPor: string | null;
    distanciaLocalM: number | null;
    localConUbicacion: boolean;
  };
  piezas: { pieza: Pieza; estado: 'aprobado' | 'repetir' | 'revision' | 'falta'; motivo: string }[];
  pasos: { clave: string; hecho: boolean; quien: 'equipo' | 'negocio' }[];
  aprobadoAhora?: boolean;
};
type Ciudad = { id: string; nombre: string; pais: string };

const T = {
  es: {
    pasosTitulo: 'Para aceptar esta tienda',
    pasos: {
      zona: 'Tiene su zona',
      fotos_enviadas: 'El negocio envió sus fotos',
      fotos_aprobadas: 'Cada foto aprobada',
      tienda: 'El negocio llenó su tienda (nombre, dirección y menú)',
      tienda_aprobada: 'La tienda quedó aprobada',
    } as Record<string, string>,
    quien: { equipo: 'lo hace el equipo', negocio: 'lo hace el negocio' } as Record<string, string>,
    zona: 'Zona',
    sinZona: 'Sin zona: elige la zona antes de aprobar.',
    elegirZona: 'Elige la zona',
    motivoZona: 'Por qué esta zona (queda en el registro)',
    guardarZona: 'Guardar la zona',
    cambiarZona: 'Cambiar la zona',
    fotos: 'Fotos',
    piezas: {
      doc_frente: 'Documento del dueño (frente)',
      doc_reverso: 'Documento del dueño (reverso)',
      selfie: 'Cara del dueño',
      local: 'Foto del local',
    } as Record<string, string>,
    estados: {
      aprobado: 'Aprobada',
      repetir: 'Pedida de nuevo',
      revision: 'Por revisar',
      falta: 'Todavía no la envía',
    } as Record<string, string>,
    aprobar: 'Aprobar',
    pedirDeNuevo: 'Pedir de nuevo',
    motivo: 'Motivo (le llega al dueño)',
    enviarPedido: 'Pedir de nuevo con este motivo',
    cancelar: 'Cancelar',
    faltaMotivo: 'Escribe el motivo (al menos 3 letras).',
    motivos: [
      'La foto está borrosa',
      'No se ve el documento completo',
      'No se ve la cara de frente',
      'No se ve el letrero del local',
    ],
    ampliar: (n: string) => `Ver ${n} en grande`,
    lejos: (m: number) => `La foto del local se tomó a ${m} m de la dirección de la tienda`,
    cerca: (m: number) => `La foto del local se tomó a ${m} m de la dirección de la tienda`,
    sinUbicacion: 'La foto del local llegó sin ubicación del celular.',
    dueno: 'Dueño',
    duenoVerificado: 'Identidad del dueño verificada',
    duenoSinVerificar: 'Identidad del dueño sin verificar',
    tienda: 'Ver la tienda',
    sinTienda: 'El negocio todavía no llena su tienda.',
    aprobadoAhora:
      'Listo: todas las fotos están aprobadas y la verificación del negocio quedó aprobada.',
    error: 'No pudimos cargar la verificación del negocio.',
    reintentar: 'Reintentar',
    cargando: 'Cargando…',
  },
  en: {
    pasosTitulo: 'To accept this store',
    pasos: {
      zona: 'It has its area',
      fotos_enviadas: 'The business sent its photos',
      fotos_aprobadas: 'Every photo approved',
      tienda: 'The business filled in its store (name, address and menu)',
      tienda_aprobada: 'The store was approved',
    } as Record<string, string>,
    quien: { equipo: 'done by the team', negocio: 'done by the business' } as Record<
      string,
      string
    >,
    zona: 'Area',
    sinZona: 'No area: choose the area before approving.',
    elegirZona: 'Choose the area',
    motivoZona: 'Why this area (kept in the log)',
    guardarZona: 'Save the area',
    cambiarZona: 'Change the area',
    fotos: 'Photos',
    piezas: {
      doc_frente: 'Owner ID (front)',
      doc_reverso: 'Owner ID (back)',
      selfie: 'Owner face',
      local: 'Storefront photo',
    } as Record<string, string>,
    estados: {
      aprobado: 'Approved',
      repetir: 'Requested again',
      revision: 'To review',
      falta: 'Not sent yet',
    } as Record<string, string>,
    aprobar: 'Approve',
    pedirDeNuevo: 'Request again',
    motivo: 'Reason (sent to the owner)',
    enviarPedido: 'Request again with this reason',
    cancelar: 'Cancel',
    faltaMotivo: 'Write the reason (at least 3 letters).',
    motivos: [
      'The photo is blurry',
      'The whole ID isn’t visible',
      'The face isn’t seen from the front',
      'The store sign isn’t visible',
    ],
    ampliar: (n: string) => `See ${n} larger`,
    lejos: (m: number) => `The storefront photo was taken ${m} m from the store address`,
    cerca: (m: number) => `The storefront photo was taken ${m} m from the store address`,
    sinUbicacion: 'The storefront photo arrived without the phone location.',
    dueno: 'Owner',
    duenoVerificado: 'Owner identity verified',
    duenoSinVerificar: 'Owner identity not verified',
    tienda: 'See the store',
    sinTienda: 'The business hasn’t filled in its store yet.',
    aprobadoAhora: 'Done: every photo is approved and the business verification was approved.',
    error: 'We couldn’t load the business verification.',
    reintentar: 'Try again',
    cargando: 'Loading…',
  },
};
type TT = (typeof T)['es'];
const palabra = (tabla: Record<string, string>, clave: string) =>
  new Map(Object.entries(tabla)).get(clave) ?? clave;
const TONO: Record<string, Tono> = {
  aprobado: 'hecho',
  repetir: 'pendiente',
  revision: 'problema',
  falta: 'apagado',
};
/** A más de esto, el local no está donde dice la tienda (la misma regla del servidor). */
const DISTANCIA_MAXIMA_M = 300;

export function FichaNegocioKyc({
  id,
  base,
  idioma,
  alCambiar,
  vista = 'todo',
}: {
  id: string;
  base: string;
  idioma: Idioma;
  alCambiar?: () => void;
  /** C-PERFIL-TIENDA: en el perfil, «resumen» (pasos, zona y dueño) y «documentos» (las fotos). */
  vista?: 'todo' | 'resumen' | 'documentos';
}) {
  const t = enIdioma(T, idioma);
  const [f, setF] = useState<Ficha | null>(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [vuelta, setVuelta] = useState(0);
  const [grande, setGrande] = useState<{ src: string; titulo: string } | null>(null);
  useEffect(() => {
    let vivo = true;
    pedir<Ficha>('GET', `/datos/admin/kyc/negocio/${id}`)
      .then((r) => {
        if (!vivo) return;
        if (!r?.negocio || !Array.isArray(r.piezas)) throw new Error(t.error);
        setF(r);
        setError('');
      })
      .catch(() => vivo && setError(t.error));
    return () => {
      vivo = false;
    };
  }, [id, vuelta, t.error]);
  const decidido = useCallback(
    (r: Ficha) => {
      setF(r);
      setAviso(r.aprobadoAhora ? t.aprobadoAhora : '');
      alCambiar?.();
    },
    [alCambiar, t.aprobadoAhora],
  );

  if (error)
    return (
      <p className="error-general" role="alert">
        {error}{' '}
        <button type="button" className="enlace" onClick={() => setVuelta((v) => v + 1)}>
          {t.reintentar}
        </button>
      </p>
    );
  if (!f) return <p role="status">{t.cargando}</p>;
  const n = f.negocio;
  const tienda = n.tienda
    ? enlaceFicha(base, { id, rol: 'restaurante', restauranteId: n.tienda.id })
    : null;
  const m = f.verificacion.distanciaLocalM;
  const verResumen = vista !== 'documentos';
  const verFotos = vista !== 'resumen';
  return (
    <section className="kyc-simple kyc-negocio" data-testid="ficha-negocio">
      {verResumen ? (
        <>
          <h2>{t.pasosTitulo}</h2>
          <ol className="kyc-pasos" data-testid="negocio-pasos">
            {f.pasos.map((p) => (
              <li key={p.clave} data-hecho={p.hecho ? '1' : '0'}>
                <Insignia tono={p.hecho ? 'hecho' : 'pendiente'}>
                  {p.hecho ? '✓' : '•'} {palabra(t.pasos, p.clave)}
                </Insignia>{' '}
                {p.hecho ? null : <small className="suave">({palabra(t.quien, p.quien)})</small>}
              </li>
            ))}
          </ol>
          {aviso ? (
            <p className="texto-exito" role="status">
              {aviso}
            </p>
          ) : null}
        </>
      ) : null}
      {verResumen ? (
        <>
          <ZonaNegocio id={id} zona={n.zona} t={t} idioma={idioma} alGuardar={decidido} />

          {n.dueno ? (
            <p className="kyc-ficha-datos">
              <span className="suave">{t.dueno}:</span> {n.dueno.nombre}
              {n.dueno.telefono ? (
                <>
                  {` · ${n.dueno.telefono}`}
                  <MarcaVerificado
                    tipo="celular"
                    verificado={n.dueno.telefonoVerificado}
                    idioma={idioma}
                  />
                </>
              ) : null}{' '}
              <Insignia tono={n.dueno.verificado ? 'hecho' : 'pendiente'}>
                {n.dueno.verificado ? t.duenoVerificado : t.duenoSinVerificar}
              </Insignia>
            </p>
          ) : null}
        </>
      ) : null}
      {verFotos ? (
        <>
          {vista === 'documentos' && aviso ? (
            <p className="texto-exito" role="status">
              {aviso}
            </p>
          ) : null}
          <h2>{t.fotos}</h2>
          <ol className="kyc-docs" data-testid="negocio-fotos">
            {f.piezas.map((p) => (
              <TarjetaFoto
                key={`${p.pieza}-${p.estado}`}
                id={id}
                p={p}
                t={t}
                ampliar={(src, titulo) => setGrande({ src, titulo })}
                alDecidir={decidido}
              />
            ))}
          </ol>
          {f.piezas.some((p) => p.pieza === 'local' && p.estado !== 'falta') ? (
            <p>
              {m != null ? (
                <Insignia tono={m > DISTANCIA_MAXIMA_M ? 'pendiente' : 'hecho'}>
                  {(m > DISTANCIA_MAXIMA_M ? t.lejos : t.cerca)(m)}
                </Insignia>
              ) : !f.verificacion.localConUbicacion ? (
                <span className="suave">{t.sinUbicacion}</span>
              ) : null}
            </p>
          ) : null}
        </>
      ) : null}

      {verResumen ? (
        <p>
          {tienda ? (
            <Enlace a={tienda} className="boton secundario chico">
              {t.tienda}
            </Enlace>
          ) : (
            <span className="suave">{t.sinTienda}</span>
          )}
        </p>
      ) : null}
      <FotoGrande foto={grande} cerrar={() => setGrande(null)} idioma={idioma} />
    </section>
  );
}

function ZonaNegocio({
  id,
  zona,
  t,
  idioma,
  alGuardar,
}: {
  id: string;
  zona: { id: string; nombre: string } | null;
  t: TT;
  idioma: Idioma;
  alGuardar: (f: Ficha) => void;
}) {
  const [abierta, setAbierta] = useState(!zona);
  const [ciudades, setCiudades] = useState<Ciudad[]>([]);
  const [elegida, setElegida] = useState('');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    if (!abierta || ciudades.length) return;
    pedir<{ ciudades: Ciudad[] }>('GET', '/datos/admin/horario/ciudades')
      .then((x) => setCiudades(Array.isArray(x?.ciudades) ? x.ciudades : []))
      .catch(() => setError(t.error));
  }, [abierta, ciudades.length, t.error]);
  async function guardar() {
    if (!elegida) return setError(t.elegirZona);
    setOcupado(true);
    setError('');
    try {
      alGuardar(
        await pedir<Ficha>('PUT', `/datos/admin/kyc/negocio/${id}/zona`, {
          zonaId: elegida,
          motivo,
        }),
      );
      setAbierta(false);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <div className="kyc-negocio-zona" data-testid="negocio-zona">
      <p>
        <span className="suave">{t.zona}:</span>{' '}
        {zona ? <strong>{zona.nombre}</strong> : <Insignia tono="problema">{t.sinZona}</Insignia>}{' '}
        {zona && !abierta ? (
          <button type="button" className="enlace" onClick={() => setAbierta(true)}>
            {t.cambiarZona}
          </button>
        ) : null}
      </p>
      {abierta ? (
        <div className="fila-botones">
          <div data-testid="negocio-elegir-zona">
            <SelectorCiudad
              zonas={zonasConPais(ciudades)}
              valor={elegida || null}
              alCambiar={(id) => setElegida(id ?? '')}
              idioma={idioma}
              pantalla="negocio-kyc"
              recordar={false}
            />
          </div>
          <input
            type="text"
            value={motivo}
            maxLength={200}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder={t.motivoZona}
            aria-label={t.motivoZona}
          />
          <button
            type="button"
            className="boton chico"
            disabled={ocupado}
            onClick={() => void guardar()}
          >
            {t.guardarZona}
          </button>
          {zona ? (
            <button
              type="button"
              className="boton terciario chico"
              onClick={() => setAbierta(false)}
            >
              {t.cancelar}
            </button>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function TarjetaFoto({
  id,
  p,
  t,
  ampliar,
  alDecidir,
}: {
  id: string;
  p: Ficha['piezas'][number];
  t: TT;
  ampliar: (src: string, titulo: string) => void;
  alDecidir: (f: Ficha) => void;
}) {
  const [pidiendo, setPidiendo] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const titulo = palabra(t.piezas, p.pieza);
  const src = `/datos/admin/kyc/${id}/foto/${p.pieza}`;
  const conFoto = p.estado === 'aprobado' || p.estado === 'revision';
  async function decidir(decision: 'aprobado' | 'repetir') {
    if (decision === 'repetir' && motivo.trim().length < 3) return setError(t.faltaMotivo);
    setOcupado(true);
    setError('');
    try {
      alDecidir(
        await pedir<Ficha>('POST', `/datos/admin/kyc/negocio/${id}/pieza`, {
          pieza: p.pieza,
          decision,
          motivo: decision === 'repetir' ? motivo.trim() : '',
        }),
      );
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <li className="kyc-doc" data-testid={`negocio-foto-${p.pieza}`} data-estado={p.estado}>
      {conFoto ? (
        <button
          type="button"
          className="kyc-foto-boton"
          aria-label={t.ampliar(titulo)}
          onClick={() => ampliar(src, titulo)}
        >
          <img src={src} alt={titulo} loading="lazy" />
        </button>
      ) : null}
      <div className="kyc-doc-cuerpo">
        <p>
          <strong>{titulo}</strong>{' '}
          <Insignia tono={TONO[p.estado] ?? 'apagado'}>{palabra(t.estados, p.estado)}</Insignia>
        </p>
        {p.estado === 'repetir' && p.motivo ? <p className="suave">{p.motivo}</p> : null}
        {conFoto ? (
          pidiendo ? (
            <div className="kyc-rechazo">
              <div className="kyc-motivos">
                {t.motivos.map((x) => (
                  <button
                    key={x}
                    type="button"
                    className={`kyc-motivo${motivo === x ? ' activo' : ''}`}
                    aria-pressed={motivo === x}
                    onClick={() => setMotivo(x)}
                  >
                    {x}
                  </button>
                ))}
              </div>
              <label className="campo">
                <span>{t.motivo}</span>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                />
              </label>
              <div className="fila-botones">
                <button
                  type="button"
                  className="boton secundario chico"
                  disabled={ocupado}
                  onClick={() => void decidir('repetir')}
                >
                  {t.enviarPedido}
                </button>
                <button
                  type="button"
                  className="boton terciario chico"
                  onClick={() => setPidiendo(false)}
                >
                  {t.cancelar}
                </button>
              </div>
            </div>
          ) : (
            <div className="fila-botones">
              {p.estado === 'aprobado' ? null : (
                <button
                  type="button"
                  className="boton exito chico"
                  disabled={ocupado}
                  onClick={() => void decidir('aprobado')}
                  data-testid={`aprobar-${p.pieza}`}
                >
                  {t.aprobar}
                </button>
              )}
              <button
                type="button"
                className="boton secundario chico"
                onClick={() => setPidiendo(true)}
                data-testid={`pedir-${p.pieza}`}
              >
                {t.pedirDeNuevo}
              </button>
            </div>
          )
        ) : null}
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </li>
  );
}
