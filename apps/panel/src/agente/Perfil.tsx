import { useCallback, useEffect, useState } from 'react';
import { Camera, CircleCheck, IdCard, UserRound } from 'lucide-react';
import {
  BANCOS_VENEZUELA,
  ErrorApi,
  type Idioma,
  almacenNavegador,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from '../panel/AvisoBorrador';
import { Campo } from '../panel/CampoClave';
import { api, pedir } from '../panel/api';
import { BotonCamara } from '../panel/camara';
import { CampoDireccion } from '../sitio/CampoDireccion';
import { type AvancePerfil, type PiezaPerfil, nombrePieza, textosPerfil } from './textosPerfil';

/**
 * C-OPERACIONES-PERFIL (8 dic 2026, Richard): «Mi perfil» del Gerente de Operaciones. El alta pidió
 * solo nombre, WhatsApp y ciudad; aquí él llena lo demás cuando pueda, con su avance (3 de 7). Nada
 * de esto le impide entrar ni trabajar; sin pago móvil (Venezuela) no vende saldo. Lo escrito se
 * guarda solo mientras escribe (reglas-formularios) y cada foto ofrece la cámara.
 */

type FotoPerfil = 'foto' | 'cedula' | 'rif';
export type VistaPerfil = {
  ciudad: { id: string; nombre: string };
  pais: string;
  pagoMovilDelPais: boolean;
  datos: {
    fotos: Record<FotoPerfil, boolean>;
    correo: string | null;
    direccion: string | null;
    lat: number | null;
    lng: number | null;
    horario: string | null;
    pagoMovil: {
      banco: string;
      bancoNombre: string;
      telefono: string | null;
      documento: string | null;
      titular: string | null;
    } | null;
  };
  avance: AvancePerfil;
};

const tieneFoto = (fotos: Record<FotoPerfil, boolean>, f: FotoPerfil) =>
  new Map(Object.entries(fotos)).get(f) === true;

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));

const desdeServidor = (d: VistaPerfil['datos']) => ({
  correo: d.correo ?? '',
  direccion: d.direccion ?? '',
  lat: d.lat == null ? '' : String(d.lat),
  lng: d.lng == null ? '' : String(d.lng),
  horario: d.horario ?? '',
  banco: d.pagoMovil?.banco ?? '',
  pmTelefono: d.pagoMovil?.telefono ?? '',
  pmDocumento: d.pagoMovil?.documento ?? '',
  pmTitular: d.pagoMovil?.titular ?? '',
});
const VACIO = desdeServidor({
  fotos: { foto: false, cedula: false, rif: false },
  correo: null,
  direccion: null,
  lat: null,
  lng: null,
  horario: null,
  pagoMovil: null,
});

/** La barra y lo que falta: en «Mi perfil», en su inicio y en la ficha que ve el Gerente. */
export function AvanceDelPerfil({
  idioma,
  avance,
  quien = 'yo',
}: {
  idioma: Idioma;
  avance: AvancePerfil;
  quien?: 'yo' | 'gerente';
}) {
  const t = textosPerfil(idioma);
  const lleno = avance.hechos >= avance.total;
  const pct = avance.total ? Math.round((avance.hechos / avance.total) * 100) : 0;
  return (
    <div className="agente-perfil-avance" data-testid="agente-perfil-avance">
      <div className="agente-perfil-avance-fila">
        <strong>
          {quien === 'yo'
            ? lleno
              ? t.completo
              : t.completa
            : lleno
              ? t.perfilCompleto
              : t.perfilPorCompletar}
        </strong>
        <span data-testid="agente-perfil-cuenta">{t.deTotal(avance.hechos, avance.total)}</span>
      </div>
      <div
        className={`agente-perfil-barra${lleno ? ' llena' : ''}`}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={avance.total}
        aria-valuenow={avance.hechos}
        aria-label={t.avanceLabel(avance.hechos, avance.total)}
      >
        <span style={{ width: `${pct}%` }} />
      </div>
      {lleno ? (
        quien === 'yo' ? (
          <small>{t.completoAyuda}</small>
        ) : null
      ) : (
        <p className="agente-perfil-faltan">
          <span>{quien === 'yo' ? t.faltan : t.leFalta}</span>{' '}
          {avance.faltan
            .map((p) => nombrePieza(quien === 'yo' ? t.piezas : t.piezasDe, p))
            .join(' · ')}
        </p>
      )}
    </div>
  );
}

/** La tarjeta «Completa tu perfil» de su inicio (se va sola cuando está completo). */
export function TarjetaPerfil({
  idioma,
  avance,
  alAbrir,
}: {
  idioma: Idioma;
  avance: AvancePerfil | undefined;
  alAbrir: () => void;
}) {
  const t = textosPerfil(idioma);
  if (!avance || avance.hechos >= avance.total) return null;
  return (
    <section className="agente-perfil-tarjeta" data-testid="agente-perfil-tarjeta">
      <AvanceDelPerfil idioma={idioma} avance={avance} />
      {avance.faltan.includes('pagoMovil') ? <p className="pista">{t.venderNecesita}</p> : null}
      <button
        type="button"
        className="boton"
        onClick={alAbrir}
        data-testid="agente-perfil-completar"
      >
        {t.completar}
      </button>
    </section>
  );
}

function FilaFoto({
  idioma,
  tipo,
  cargada,
  alSubir,
}: {
  idioma: Idioma;
  tipo: FotoPerfil;
  cargada: boolean;
  alSubir: (v: VistaPerfil) => void;
}) {
  const t = textosPerfil(idioma);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState('');
  const [imagen, setImagen] = useState('');
  const ruta = `/datos/agent/profile/photo/${tipo}`;
  useEffect(() => {
    if (!cargada) return;
    let vivo = true;
    let url = '';
    api
      .verFoto(ruta)
      .then((u) => {
        url = u;
        if (vivo) setImagen(u);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [cargada, ruta]);
  async function subir(archivo: File | undefined) {
    if (!archivo) return;
    setError('');
    setSubiendo(true);
    try {
      alSubir(await api.subirFotoCon<VistaPerfil>(archivo, ruta));
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setSubiendo(false);
    }
  }
  const Icono = tipo === 'foto' ? UserRound : IdCard;
  const ayuda = tipo === 'foto' ? t.ayudaFoto : tipo === 'cedula' ? t.ayudaCedula : t.ayudaRif;
  return (
    <div className="agente-perfil-foto" data-testid={`agente-perfil-foto-${tipo}`}>
      <div className={`agente-perfil-miniatura${tipo === 'foto' ? ' redonda' : ''}`}>
        {cargada && imagen ? (
          <img loading="lazy" decoding="async" src={imagen} alt={nombrePieza(t.piezas, tipo)} />
        ) : (
          <Icono size={28} aria-hidden="true" />
        )}
      </div>
      <div className="agente-perfil-foto-texto">
        <strong>{nombrePieza(t.piezas, tipo)}</strong>
        {cargada ? (
          <small className="agente-perfil-ok">
            <CircleCheck size={14} aria-hidden="true" /> {t.cargada}
          </small>
        ) : (
          <small>{ayuda}</small>
        )}
        <div className="agente-botones">
          <BotonCamara
            idioma={idioma}
            camara={tipo === 'foto' ? 'user' : 'environment'}
            deshabilitado={subiendo}
            alTomar={(f) => void subir(f)}
            alFallar={setError}
          />
          <label className="boton secundario agente-escanear">
            {subiendo ? t.subiendo : cargada ? t.cambiar : t.subir}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={subiendo}
              data-testid={`agente-perfil-subir-${tipo}`}
              onChange={(e) => {
                void subir(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
        </div>
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function MiPerfil({
  idioma,
  cuenta,
  alCambiar,
}: {
  idioma: Idioma;
  /** Para que el borrador sea de esta persona (en una computadora compartida). */
  cuenta: string;
  /** El avance cambió: el inicio refresca su tarjeta. */
  alCambiar?: () => void;
}) {
  const t = textosPerfil(idioma);
  const [vista, setVista] = useState<VistaPerfil | null>(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [guardando, setGuardando] = useState(false);
  const b = useBorrador({
    formulario: 'agente-op-perfil',
    cuenta,
    inicial: VACIO,
    almacen: almacenNavegador,
    noBastan: ['banco'],
  });
  const v = b.valores;
  const { cargarBase, cargar: cargarGuardado } = b;
  const cargar = useCallback(
    () =>
      pedir<VistaPerfil>('GET', '/datos/agent/profile')
        .then((d) => {
          setVista(d);
          cargarBase(desdeServidor(d.datos));
        })
        .catch(() => setError(t.error)),
    [cargarBase, t.error],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);

  const conFoto = (d: VistaPerfil) => {
    setVista(d);
    alCambiar?.();
  };

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!vista) return;
    setGuardando(true);
    setAviso('');
    setError('');
    const pm =
      v.banco || v.pmTelefono.trim() || v.pmDocumento.trim() || v.pmTitular.trim()
        ? {
            banco: v.banco,
            telefono: v.pmTelefono.trim(),
            documento: v.pmDocumento.trim(),
            titular: v.pmTitular.trim(),
          }
        : null;
    try {
      const d = await pedir<VistaPerfil>('PUT', '/datos/agent/profile', {
        correo: v.correo.trim() || null,
        direccion: v.direccion.trim() || null,
        lat: v.lat ? Number(v.lat) : null,
        lng: v.lng ? Number(v.lng) : null,
        horario: v.horario.trim() || null,
        ...(vista.pagoMovilDelPais ? { pagoMovil: pm } : {}),
      });
      setVista(d);
      cargarGuardado(desdeServidor(d.datos));
      setAviso(t.guardado);
      alCambiar?.();
    } catch (x) {
      // Lo escrito se queda en pantalla (y en el borrador) hasta que se guarde de verdad.
      setError(mensaje(x));
    } finally {
      setGuardando(false);
    }
  }

  if (!vista)
    return error ? (
      <p className="error-general" role="alert">
        {error}
      </p>
    ) : (
      <p className="pista">…</p>
    );
  const fotos: FotoPerfil[] = vista.pagoMovilDelPais
    ? ['foto', 'cedula', 'rif']
    : ['foto', 'cedula'];
  return (
    <section className="agente-flujo agente-perfil" data-testid="agente-perfil">
      <h1>{t.titulo}</h1>
      <p className="pista">{t.ayuda}</p>
      <AvanceDelPerfil idioma={idioma} avance={vista.avance} />

      <h2>
        <Camera size={18} aria-hidden="true" /> {t.fotosTitulo}
      </h2>
      <p className="pista">{t.fotosAyuda}</p>
      {fotos.map((f) => (
        <FilaFoto
          key={f}
          idioma={idioma}
          tipo={f}
          cargada={tieneFoto(vista.datos.fotos, f)}
          alSubir={conFoto}
        />
      ))}

      <form onSubmit={(e) => void guardar(e)} noValidate>
        <AvisoBorrador
          visible={b.recuperado}
          idioma={idioma}
          empezar={() => void b.empezarDeNuevo()}
        />
        <h2>{t.datosTitulo}</h2>
        <div className="campo">
          <label htmlFor="agente-perfil-ciudad">{t.ciudad}</label>
          <input id="agente-perfil-ciudad" value={vista.ciudad.nombre} readOnly disabled />
        </div>
        <Campo
          casilla="correo"
          tipo="email"
          etiqueta={t.correo}
          valor={v.correo}
          cambiar={(x) => b.cambiar('correo', x)}
          placeholder={t.correoEjemplo}
          autoComplete="email"
          idioma={idioma}
        />
        <div className="campo">
          <CampoDireccion
            id="agente-perfil-direccion"
            etiqueta={t.direccion}
            placeholder={t.direccionEjemplo}
            valor={v.direccion}
            pais={vista.pais}
            cambiar={(x) => b.setValores((o) => ({ ...o, direccion: x, lat: '', lng: '' }))}
            alElegir={(d) =>
              b.setValores((o) => ({
                ...o,
                direccion: d.direccion,
                lat: String(d.punto.lat),
                lng: String(d.punto.lng),
              }))
            }
          />
        </div>
        <small className="campo-ayuda">{t.direccionAyuda}</small>
        <div className="campo">
          <label htmlFor="agente-perfil-horario">{t.horario}</label>
          <input
            id="agente-perfil-horario"
            value={v.horario}
            placeholder={t.horarioEjemplo}
            maxLength={120}
            onChange={(e) => b.cambiar('horario', e.target.value)}
            data-testid="agente-perfil-horario"
          />
        </div>
        {vista.pagoMovilDelPais ? (
          <>
            <h2>{t.pagoMovilTitulo}</h2>
            <p className="pista">{t.pagoMovilAyuda}</p>
            <div className="campo">
              <label htmlFor="agente-perfil-banco">{t.banco}</label>
              <select
                id="agente-perfil-banco"
                value={v.banco}
                onChange={(e) => b.cambiar('banco', e.target.value)}
                data-testid="agente-perfil-banco"
              >
                <option value="">{t.elegirBanco}</option>
                {BANCOS_VENEZUELA.map((x) => (
                  <option key={x.codigo} value={x.codigo}>
                    {x.nombre} ({x.codigo})
                  </option>
                ))}
              </select>
            </div>
            <Campo
              casilla="celular"
              pais={vista.pais}
              tipo="tel"
              etiqueta={t.pmTelefono}
              valor={v.pmTelefono}
              cambiar={(x) => b.cambiar('pmTelefono', x)}
              idioma={idioma}
            />
            <Campo
              casilla="documento"
              pais={vista.pais}
              etiqueta={t.pmDocumento}
              valor={v.pmDocumento}
              cambiar={(x) => b.cambiar('pmDocumento', x)}
              placeholder="V-12345678"
              idioma={idioma}
            />
            <Campo
              casilla="nombreCompleto"
              etiqueta={t.pmTitular}
              valor={v.pmTitular}
              cambiar={(x) => b.cambiar('pmTitular', x)}
              placeholder={t.pmTitularEjemplo}
              idioma={idioma}
            />
          </>
        ) : null}
        {aviso ? (
          <p className="exito" role="status" data-testid="agente-perfil-guardado">
            {aviso}
          </p>
        ) : null}
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : null}
        <div className="agente-botones">
          <button
            type="submit"
            className="boton"
            disabled={guardando}
            data-testid="agente-perfil-guardar"
          >
            {guardando ? t.guardando : t.guardar}
          </button>
        </div>
      </form>
    </section>
  );
}

/** Lo que el Gerente de Zona ve del perfil de uno de los suyos, en su ficha. */
export function PerfilEnFicha({
  idioma,
  operadorId,
  perfil,
}: {
  idioma: Idioma;
  operadorId: string;
  perfil: VistaPerfil;
}) {
  const t = textosPerfil(idioma);
  const [imagen, setImagen] = useState<{ tipo: FotoPerfil; url: string } | null>(null);
  const d = perfil.datos;
  const fotos: FotoPerfil[] = perfil.pagoMovilDelPais
    ? ['foto', 'cedula', 'rif']
    : ['foto', 'cedula'];
  const dato = (x: string | null | undefined) => x || <span className="pista">{t.sinDato}</span>;
  const pm = d.pagoMovil;
  const filas: [PiezaPerfil, React.ReactNode][] = [
    ['correo', dato(d.correo)],
    ['direccion', dato(d.direccion)],
    ['horario', dato(d.horario)],
    ...(perfil.pagoMovilDelPais
      ? ([
          [
            'pagoMovil',
            pm ? (
              <span className="agente-perfil-pm">
                {[pm.bancoNombre, pm.telefono, pm.documento, pm.titular]
                  .filter(Boolean)
                  .map((x) => (
                    <span key={x}>{x}</span>
                  ))}
              </span>
            ) : (
              dato(null)
            ),
          ],
        ] as [PiezaPerfil, React.ReactNode][])
      : []),
  ];
  return (
    <section className="agente-op-seccion" data-testid="agente-op-ficha-perfil">
      <h2>{t.perfilDe}</h2>
      <AvanceDelPerfil idioma={idioma} avance={perfil.avance} quien="gerente" />
      <dl className="agente-op-datos agente-perfil-datos">
        {filas.map(([p, valor]) => (
          <div key={p}>
            <dt>{nombrePieza(t.piezasDe, p)}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
        {fotos.map((f) => (
          <div key={f}>
            <dt>{nombrePieza(t.piezasDe, f)}</dt>
            <dd>
              {tieneFoto(d.fotos, f) ? (
                <button
                  type="button"
                  className="enlace"
                  data-testid={`agente-op-ver-foto-${f}`}
                  onClick={() => {
                    api
                      .verFoto(`/datos/agent/operations/${operadorId}/photo/${f}`)
                      .then((url) => setImagen({ tipo: f, url }))
                      .catch(() => undefined);
                  }}
                >
                  {t.verFoto}
                </button>
              ) : (
                <span className="pista">{t.sinFoto}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {imagen ? (
        <figure className="agente-perfil-ver">
          <img
            loading="lazy"
            decoding="async"
            src={imagen.url}
            alt={nombrePieza(t.piezasDe, imagen.tipo)}
          />
          <figcaption>{nombrePieza(t.piezasDe, imagen.tipo)}</figcaption>
        </figure>
      ) : null}
    </section>
  );
}
