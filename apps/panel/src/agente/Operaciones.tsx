import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Banknote, ImageIcon, Lock, Plus, Wallet } from 'lucide-react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  formatearMonto,
  rutaPanelGerente,
  useBorrador,
} from '@tumbite/compartido';
import { Campo } from '../panel/CampoClave';
import { pedir } from '../panel/api';
import { CampoPin } from './Caja';
import { TEXTOS_OPERACIONES } from './textosOperaciones';
import {
  AvisoSinEntrar,
  type EstadoBienvenida,
  EstadoBienvenidaOperador,
  SugerenciaCelular,
  useSugerenciaCelular,
} from './BienvenidaOperador';
import { PerfilEnFicha, type VistaPerfil } from './Perfil';
import { HerramientasEquipo } from './HerramientasEquipo';
import { type AvancePerfil, nombrePieza, textosPerfil } from './textosPerfil';

/**
 * C-GERENTE-OPERACIONES (8 dic 2026, orden de Richard) — todos los países.
 * - El Gerente de Zona: la pestaña «Operaciones» (agregar, pausar, quitar, su parte, sus topes, su
 *   efectivo en mano y lo que le entrega).
 * - El Gerente de Operaciones: su inicio, «Mi caja» y su ayuda. Nunca ve el dinero del Gerente.
 */
export type TO = (typeof TEXTOS_OPERACIONES)['es'];
export const textosOperaciones = (idioma: Idioma): TO =>
  TEXTOS_OPERACIONES[idioma === 'en' ? 'en' : 'es'];

const mensaje = (x: unknown) => (x instanceof ErrorApi ? x.message : String(x));

/** Lo que el servidor manda del Gerente de Operaciones en «/agent/me». */
export type DatosOperaciones = {
  gerente: string;
  efectivoEnMano: number;
  topeVentaDia: number | null;
  topePagoDia: number | null;
  tuParte: { monto: number; moneda: string };
  /** C-OPERACIONES-PERFIL: la tarjeta «Completa tu perfil». */
  perfil?: AvancePerfil;
};

type Persona = {
  id: string;
  nombre: string;
  nombreCorto: string;
  telefonoFinal: string;
  estado: 'activo' | 'pausado';
  bloqueado: boolean;
  conPin: boolean;
  parteBp: number;
  vehiculo: '' | 'moto' | 'carro' | 'camion';
  topeVentaDia: number | null;
  topePagoDia: number | null;
  hoy: { vendido: number; pagado: number };
  efectivoEnMano: number;
  parteSemana: number;
  conectado: boolean;
  ultimaVez: string | null;
  perfil?: AvancePerfil;
  /** C-OPERACIONES-BIENVENIDA: su bienvenida por WhatsApp y si ya entró alguna vez. */
  bienvenida?: EstadoBienvenida;
  nuncaEntro?: boolean;
  sinEntrarAviso?: boolean;
  telefonoRevisar?: string | null;
  whatsapp?: string | null;
};
type Lista = {
  /** C-OPERACIONES-BIENVENIDA: quién lleva más de 24 horas sin entrar. */
  sinEntrar?: { id: string; nombre: string; telefonoRevisar?: string | null }[];
  /** C-OPERACIONES-PERFIL: las ciudades donde puede atender (la de la zona del Gerente). */
  ciudades?: { id: string; nombre: string }[];
  moneda: string;
  gananciasSemana: number;
  partesSemana: number;
  maximo: number;
  personas: Persona[];
};

/** «10 %», «7,5 %» o «7.5%» según el idioma. */
const porcentaje = (bp: number, idioma: Idioma) =>
  idioma === 'es'
    ? `${(bp / 100).toLocaleString('es', { maximumFractionDigits: 2 })} %`
    : `${(bp / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`;

/** Dólares escritos («300», «12,50» o «12.50») a centavos; vacío = null. */
const aCentavos = (x: string): number | null => {
  const limpio = x.trim().replace(/\s/g, '').replace(',', '.');
  if (!limpio) return null;
  const n = Number(limpio);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : Number.NaN;
};
const aBp = (x: string) => {
  const n = Number(x.trim().replace(',', '.').replace('%', ''));
  return Number.isFinite(n) ? Math.round(n * 100) : Number.NaN;
};
const aDolares = (c: number | null) => (c == null ? '' : String(c / 100));

const lugar = (idioma: Idioma) => (idioma === 'en' ? 'en-US' : 'es');
/** Una hora guardada en UTC («2026-12-08 14:05:00») en la hora del aparato. */
const fechaDe = (sql: string) => new Date(`${sql.replace(' ', 'T')}Z`);
const hora = (sql: string, idioma: Idioma) =>
  fechaDe(sql).toLocaleTimeString(lugar(idioma), { hour: 'numeric', minute: '2-digit' });
/** «3:05 p. m.» si fue hoy; si no, «lun 7 dic, 3:05 p. m.». */
const cuando = (sql: string, idioma: Idioma) => {
  const f = fechaDe(sql);
  if (f.toDateString() === new Date().toDateString()) return hora(sql, idioma);
  return f.toLocaleString(lugar(idioma), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
};
/** «lunes, 7 de diciembre» para un día «2026-12-07». */
const tituloDia = (dia: string, idioma: Idioma) =>
  new Date(`${dia}T12:00:00Z`).toLocaleDateString(lugar(idioma), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });

/** Moto, carro o camión: cada Gerente de Operaciones atiende a los conductores de uno. */
function SelectorTipo({
  idioma,
  id,
  valor,
  cambiar,
}: {
  idioma: Idioma;
  id: string;
  valor: string;
  cambiar: (v: string) => void;
}) {
  const t = textosOperaciones(idioma);
  return (
    <div className="campo">
      <label htmlFor={id}>{t.tipoVehiculo}</label>
      <select id={id} data-testid={id} value={valor} onChange={(e) => cambiar(e.target.value)}>
        <option value="">{t.elegirTipo}</option>
        {(['moto', 'carro', 'camion'] as const).map((x) => (
          <option key={x} value={x}>
            {x === 'moto'
              ? t.tiposVehiculo.moto
              : x === 'carro'
                ? t.tiposVehiculo.carro
                : t.tiposVehiculo.camion}
          </option>
        ))}
      </select>
    </div>
  );
}

function Conexion({
  idioma,
  conectado,
  ultimaVez,
}: {
  idioma: Idioma;
  conectado: boolean;
  ultimaVez: string | null;
}) {
  const t = textosOperaciones(idioma);
  return (
    <small className="agente-op-conexion" data-testid="agente-op-conexion">
      <span className={`agente-op-punto${conectado ? ' ok' : ''}`} aria-hidden="true" />
      {conectado
        ? t.conectadoAhora
        : ultimaVez
          ? t.ultimaVez(cuando(ultimaVez, idioma))
          : t.nuncaEntro}
    </small>
  );
}

// ───────────────────────────── La pestaña del Gerente de Zona ─────────────────────────────

export function PestanaOperaciones({ idioma }: { idioma: Idioma }) {
  const t = textosOperaciones(idioma);
  const [lista, setLista] = useState<Lista | null>(null);
  const [error, setError] = useState('');
  const [agregando, setAgregando] = useState(false);
  const [aviso, setAviso] = useState('');
  const [ficha, setFicha] = useState<string | null>(null);
  const cargar = useCallback(() => {
    pedir<Lista>('GET', '/datos/agent/operations')
      .then((r) => {
        setLista(r);
        setError('');
      })
      .catch((x: unknown) => setError(mensaje(x)));
  }, []);
  useEffect(() => cargar(), [cargar]);
  const dinero = (c: number) => formatearMonto(c, lista?.moneda ?? 'USD', idioma);
  if (ficha)
    return (
      <FichaOperador
        idioma={idioma}
        id={ficha}
        alVolver={() => {
          setFicha(null);
          cargar();
        }}
      />
    );
  if (agregando)
    return (
      <AgregarOperador
        idioma={idioma}
        ciudades={lista?.ciudades ?? []}
        alVolver={() => setAgregando(false)}
        alListo={(r, nombre) => {
          setLista(r);
          setAgregando(false);
          setAviso(
            t.agregado(nombre, `divoox.com${rutaPanelGerente(idioma === 'en' ? 'en' : 'es')}`),
          );
        }}
      />
    );
  return (
    <section data-testid="agente-operaciones">
      <h1>{t.titulo}</h1>
      <p className="pista">{t.intro}</p>
      {aviso ? (
        <p className="agente-aviso exito" role="status" data-testid="agente-op-aviso">
          {aviso}
        </p>
      ) : null}
      {lista ? <AvisoSinEntrar idioma={idioma} personas={lista.sinEntrar ?? []} /> : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : !lista ? (
        <p className="pista">…</p>
      ) : (
        <>
          <div className="agente-tarjetas">
            <div className="agente-tarjeta fondo" data-testid="agente-op-ganancias">
              <span>{t.tusGanancias}</span>
              <strong>{dinero(lista.gananciasSemana)}</strong>
            </div>
            <div className="agente-tarjeta" data-testid="agente-op-partes">
              <span>{t.partes}</span>
              <strong>{dinero(lista.partesSemana)}</strong>
              <small>{t.partesAyuda}</small>
            </div>
          </div>
          {lista.personas.length === 0 ? <p className="agente-aviso">{t.vacio}</p> : null}
          <ul className="agente-op-lista">
            {lista.personas.map((p) => (
              <TarjetaOperador
                key={p.id}
                idioma={idioma}
                p={p}
                dinero={dinero}
                alCambiar={setLista}
                alAbrir={() => setFicha(p.id)}
              />
            ))}
          </ul>
          <button
            type="button"
            className="boton ancho"
            data-testid="agente-op-agregar"
            disabled={lista.personas.length >= lista.maximo}
            onClick={() => {
              setAviso('');
              setAgregando(true);
            }}
          >
            <Plus size={18} aria-hidden="true" /> {t.agregar}
          </button>
          {lista.personas.length >= lista.maximo ? (
            <p className="pista">{t.maximo(lista.maximo)}</p>
          ) : null}
          <p className="pista agente-op-nota">
            <Lock size={14} aria-hidden="true" /> {t.firmado}
          </p>
          {lista.personas.length > 0 ? <HerramientasEquipo idioma={idioma} /> : null}
          {lista.personas.length > 0 ? (
            <ActividadEquipo idioma={idioma} lista={lista} alAbrir={setFicha} />
          ) : null}
        </>
      )}
    </section>
  );
}

type Accion = 'recibi' | 'leDi' | 'cambiar' | 'pausar' | 'reanudar' | 'quitar' | 'nuevoPin';

function TarjetaOperador({
  idioma,
  p,
  dinero,
  alCambiar,
  alAbrir,
}: {
  idioma: Idioma;
  p: Persona;
  dinero: (c: number) => string;
  alCambiar: (l: Lista) => void;
  alAbrir: () => void;
}) {
  const t = textosOperaciones(idioma);
  const tp = textosPerfil(idioma);
  const [accion, setAccion] = useState<Accion | null>(null);
  const estado = p.bloqueado
    ? { texto: t.bloqueado, clase: 'peligro' }
    : p.estado === 'pausado'
      ? { texto: t.pausado, clase: 'pausa' }
      : !p.conPin
        ? { texto: t.sinPin, clase: 'pausa' }
        : { texto: t.activo, clase: 'ok' };
  const topes =
    p.topeVentaDia == null && p.topePagoDia == null
      ? t.sinTope
      : t.topesTexto(
          p.topeVentaDia == null ? '—' : dinero(p.topeVentaDia),
          p.topePagoDia == null ? '—' : dinero(p.topePagoDia),
        );
  const botones: [Accion, string][] = [
    ['recibi', t.recibi],
    ['leDi', t.leDi],
    ['cambiar', t.cambiar],
    p.estado === 'pausado' || p.bloqueado ? ['reanudar', t.reanudar] : ['pausar', t.pausar],
    ['nuevoPin', t.nuevoPin],
    ['quitar', t.quitar],
  ];
  return (
    <li className="agente-op-tarjeta" data-testid="agente-op-persona">
      <div className="agente-op-cabeza">
        <div>
          <button
            type="button"
            className="agente-op-nombre"
            data-testid="agente-op-abrir"
            aria-label={t.verFicha(p.nombreCorto)}
            onClick={alAbrir}
          >
            {p.nombreCorto}
          </button>
          <small>{t.celularFinal(p.telefonoFinal)}</small>
          <Conexion idioma={idioma} conectado={p.conectado} ultimaVez={p.ultimaVez} />
          <EstadoBienvenidaOperador
            idioma={idioma}
            bienvenida={p.bienvenida}
            whatsapp={p.whatsapp}
          />
          {p.perfil ? (
            <small
              className={`agente-op-perfil${p.perfil.hechos >= p.perfil.total ? ' completo' : ''}`}
              data-testid="agente-op-perfil"
              title={
                p.perfil.faltan.length
                  ? `${tp.leFalta} ${p.perfil.faltan.map((x) => nombrePieza(tp.piezasDe, x)).join(', ')}`
                  : undefined
              }
            >
              {p.perfil.hechos >= p.perfil.total
                ? tp.perfilCompleto
                : tp.perfilChip(p.perfil.hechos, p.perfil.total)}
            </small>
          ) : null}
        </div>
        <em className={`agente-op-estado ${estado.clase}`}>{estado.texto}</em>
      </div>
      <dl className="agente-op-datos">
        <div>
          <dt>{t.atiende}</dt>
          <dd data-testid="agente-op-tipo">
            {p.vehiculo === 'moto'
              ? t.tiposVehiculo.moto
              : p.vehiculo === 'carro'
                ? t.tiposVehiculo.carro
                : p.vehiculo === 'camion'
                  ? t.tiposVehiculo.camion
                  : t.tiposVehiculo.todos}
          </dd>
        </div>
        <div>
          <dt>{t.suParte}</dt>
          <dd>{porcentaje(p.parteBp, idioma)}</dd>
        </div>
        <div>
          <dt>{t.hoyVendioPago}</dt>
          <dd>{`${dinero(p.hoy.vendido)} / ${dinero(p.hoy.pagado)}`}</dd>
        </div>
        <div>
          <dt>{t.enMano}</dt>
          <dd data-testid="agente-op-en-mano">{dinero(p.efectivoEnMano)}</dd>
        </div>
        <div>
          <dt>{t.parteSemana}</dt>
          <dd className="verde">{dinero(p.parteSemana)}</dd>
        </div>
        <div>
          <dt>{t.topes}</dt>
          <dd>{topes}</dd>
        </div>
      </dl>
      {accion ? (
        <AccionOperador
          idioma={idioma}
          p={p}
          accion={accion}
          dinero={dinero}
          alVolver={() => setAccion(null)}
          alListo={(l) => {
            setAccion(null);
            alCambiar(l);
          }}
        />
      ) : (
        <div className="agente-op-botones">
          {botones.map(([clave, texto]) => (
            <button
              key={clave}
              type="button"
              className={`boton secundario chico${clave === 'quitar' ? ' peligro' : ''}`}
              data-testid={`agente-op-${clave}`}
              onClick={() => setAccion(clave)}
            >
              {texto}
            </button>
          ))}
        </div>
      )}
    </li>
  );
}

function textoDeAccion(
  t: ReturnType<typeof textosOperaciones>,
  accion: Accion,
  nombre: string,
  enMano: string,
): [string, string] {
  switch (accion) {
    case 'recibi':
      return [t.recibiTitulo(nombre), t.recibiAyuda(enMano)];
    case 'leDi':
      return [t.leDiTitulo(nombre), t.leDiAyuda];
    case 'cambiar':
      return [t.cambiarTitulo(nombre), t.parteAyuda];
    case 'pausar':
      return [t.pausarTitulo(nombre), t.pausarAyuda];
    case 'reanudar':
      return [t.reanudar, ''];
    case 'quitar':
      return [t.quitarTitulo(nombre), t.quitarAyuda];
    case 'nuevoPin':
      return [t.nuevoPinTitulo(nombre), `${t.nuevoPinAyuda} ${t.nuevoPinAyudaOlvido}`];
  }
}

function AccionOperador({
  idioma,
  p,
  accion,
  dinero,
  alVolver,
  alListo,
}: {
  idioma: Idioma;
  p: Persona;
  accion: Accion;
  dinero: (c: number) => string;
  alVolver: () => void;
  alListo: (l: Lista) => void;
}) {
  const t = textosOperaciones(idioma);
  const [monto, setMonto] = useState('');
  const [parte, setParte] = useState(String(p.parteBp / 100));
  const [nombre, setNombre] = useState(p.nombre);
  const [vehiculo, setVehiculo] = useState<string>(p.vehiculo);
  const [celular, setCelular] = useState('');
  const sugerenciaCambio = useSugerenciaCelular(
    accion === 'cambiar' ? '/datos/agent/operations/phone-check' : null,
    celular,
  );
  const [topeVenta, setTopeVenta] = useState(aDolares(p.topeVentaDia));
  const [topePago, setTopePago] = useState(aDolares(p.topePagoDia));
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [titulo, ayuda] = textoDeAccion(t, accion, p.nombreCorto, dinero(p.efectivoEnMano));
  async function confirmar() {
    setError('');
    setOcupado(true);
    try {
      let r: Lista;
      if (accion === 'recibi' || accion === 'leDi') {
        const c = aCentavos(monto);
        if (c == null || Number.isNaN(c)) throw new Error(t.monto);
        r = await pedir<Lista>('POST', `/datos/agent/operations/${p.id}/cash`, {
          tipo: accion === 'recibi' ? 'entrega' : 'adelanto',
          monto: c,
          pin,
        });
      } else {
        const cuerpo: Record<string, unknown> = { pin };
        if (accion === 'pausar') cuerpo.estado = 'pausado';
        if (accion === 'reanudar') cuerpo.estado = 'activo';
        if (accion === 'quitar') cuerpo.estado = 'quitado';
        if (accion === 'nuevoPin') cuerpo.nuevoPin = true;
        if (accion === 'cambiar') {
          const bp = aBp(parte);
          const v = aCentavos(topeVenta);
          const pg = aCentavos(topePago);
          if (Number.isNaN(bp) || Number.isNaN(v) || Number.isNaN(pg)) throw new Error(t.parte);
          Object.assign(cuerpo, { parteBp: bp, topeVentaDia: v, topePagoDia: pg, vehiculo });
          if (nombre.trim() && nombre.trim() !== p.nombre) cuerpo.nombre = nombre.trim();
          if (celular.trim()) cuerpo.telefono = celular.trim();
        }
        r = await pedir<Lista>('PATCH', `/datos/agent/operations/${p.id}`, cuerpo);
      }
      alListo(r);
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <div className="agente-op-accion" data-testid="agente-op-accion">
      <h2>{titulo}</h2>
      {ayuda ? <p className="pista">{ayuda}</p> : null}
      {accion === 'recibi' || accion === 'leDi' ? (
        <Campo
          casilla="monto"
          etiqueta={t.monto}
          valor={monto}
          cambiar={setMonto}
          modoTeclado="numeric"
          idioma={idioma}
        />
      ) : null}
      {accion === 'cambiar' ? (
        <>
          <Campo
            casilla="nombreCompleto"
            etiqueta={t.nombreNuevo}
            valor={nombre}
            cambiar={setNombre}
            idioma={idioma}
          />
          <Campo
            casilla="celular"
            pais={idioma === 'en' ? 'US' : 'VE'}
            etiqueta={t.celularNuevo}
            tipo="tel"
            modoTeclado="tel"
            valor={celular}
            cambiar={setCelular}
            placeholder={t.celularFinal(p.telefonoFinal)}
            idioma={idioma}
          />
          <SugerenciaCelular idioma={idioma} sugerencia={sugerenciaCambio} usar={setCelular} />
          <p className="pista">{t.celularNuevoAyuda}</p>
          <SelectorTipo
            idioma={idioma}
            id="agente-op-tipo-nuevo"
            valor={vehiculo}
            cambiar={setVehiculo}
          />
          <Campo etiqueta={t.parte} valor={parte} cambiar={setParte} modoTeclado="numeric" />
          <Campo
            casilla="monto"
            etiqueta={t.topeVenta}
            valor={topeVenta}
            cambiar={setTopeVenta}
            modoTeclado="numeric"
            idioma={idioma}
          />
          <Campo
            casilla="monto"
            etiqueta={t.topePago}
            valor={topePago}
            cambiar={setTopePago}
            modoTeclado="numeric"
            idioma={idioma}
          />
          <p className="pista">{t.topeAyuda}</p>
        </>
      ) : null}
      <CampoPin
        id={`agente-pin-op-${accion}`}
        etiqueta={t.pinConfirma}
        valor={pin}
        cambiar={setPin}
      />
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <div className="agente-botones">
        <button
          type="button"
          className={`boton${accion === 'quitar' ? ' peligro' : ''}`}
          data-testid="agente-op-confirmar"
          disabled={ocupado || pin.length !== 4}
          onClick={() => void confirmar()}
        >
          {ocupado ? t.guardando : accion === 'cambiar' ? t.guardarCambios : t.confirmar}
        </button>
        <button type="button" className="boton secundario" onClick={alVolver}>
          {t.cancelar}
        </button>
      </div>
    </div>
  );
}

// ───────────────────────────── Actividad y ficha (solo el Gerente de Zona) ─────────────────────────────

type TipoFirma =
  | 'venta'
  | 'venta_comercio'
  | 'pago'
  | 'retiro'
  | 'promo'
  | 'registro'
  | 'verificacion'
  | 'anulacion'
  | 'entrega'
  | 'adelanto';
type FilaActividad = {
  id: string;
  operadorId: string | null;
  quien: string;
  tipo: TipoFirma;
  persona: string;
  monto: number;
  efectivo: number;
  cuando: string;
  captura: string | null;
};
type Actividad = { personas: { id: string; nombreCorto: string }[]; actividad: FilaActividad[] };
type SumasDia = {
  vendido: number;
  pagado: number;
  retiros: number;
  entregado: number;
  adelantos: number;
  efectivo: number;
};
type Ficha = {
  moneda: string;
  pagoMovil: boolean;
  persona: {
    id: string;
    nombre: string;
    nombreCorto: string;
    estado: 'activo' | 'pausado';
    bloqueado: boolean;
    conPin: boolean;
  };
  conexion: { conectado: boolean; ultimaVez: string | null };
  dinero: {
    efectivoEnMano: number;
    leDebe: number;
    parteSemana: number;
    hoy: SumasDia;
    semana: SumasDia;
  };
  dias: {
    dia: string;
    dinero: SumasDia;
    conexiones: {
      entrada: string;
      ultima: string;
      salida: string | null;
      motivo: string;
      abierta: boolean;
    }[];
  }[];
  actividad: FilaActividad[];
  perfil?: VistaPerfil;
};

function ListaActividad({
  idioma,
  filas,
  dinero,
  alAbrir,
}: {
  idioma: Idioma;
  filas: FilaActividad[];
  dinero: (c: number) => string;
  alAbrir?: (id: string) => void;
}) {
  const t = textosOperaciones(idioma);
  if (filas.length === 0) return <p className="pista">{t.sinActividad}</p>;
  return (
    <ul className="agente-op-actividad" data-testid="agente-op-actividad">
      {filas.map((f) => (
        <li key={f.id}>
          <div className="agente-op-act-cabeza">
            {alAbrir && f.operadorId ? (
              <button
                type="button"
                className="agente-op-nombre"
                aria-label={t.verFicha(f.quien)}
                onClick={() => f.operadorId && alAbrir(f.operadorId)}
              >
                {f.quien}
              </button>
            ) : (
              <strong>{f.quien}</strong>
            )}
            <time dateTime={fechaDe(f.cuando).toISOString()}>{cuando(f.cuando, idioma)}</time>
          </div>
          <div className="agente-op-act-cuerpo">
            <span>
              {t.accionesFirma[f.tipo] ?? f.tipo}
              {f.persona && f.tipo !== 'entrega' && f.tipo !== 'adelanto' ? ` · ${f.persona}` : ''}
            </span>
            {f.monto > 0 ? <strong>{dinero(f.monto)}</strong> : null}
          </div>
          {f.captura ? (
            <a
              className="agente-op-captura"
              href={`/datos/agent/withdrawals/${encodeURIComponent(f.captura)}/proof`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ImageIcon size={14} aria-hidden="true" /> {t.verCaptura}
            </a>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function ActividadEquipo({
  idioma,
  lista,
  alAbrir,
}: {
  idioma: Idioma;
  lista: Lista;
  alAbrir: (id: string) => void;
}) {
  const t = textosOperaciones(idioma);
  const [quien, setQuien] = useState('');
  const [datos, setDatos] = useState<Actividad | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const q = quien ? `?operador=${encodeURIComponent(quien)}` : '';
    pedir<Actividad>('GET', `/datos/agent/operations/activity${q}`)
      .then((r) => {
        setDatos(r);
        setError('');
      })
      .catch((x: unknown) => setError(mensaje(x)));
  }, [quien, lista]);
  const dinero = (c: number) => formatearMonto(c, lista.moneda, idioma);
  return (
    <section className="agente-op-seccion" data-testid="agente-op-equipo-actividad">
      <h2>{t.actividad}</h2>
      <p className="pista">{t.actividadAyuda}</p>
      <div className="campo">
        <label htmlFor="agente-op-filtro">{t.filtro}</label>
        <select id="agente-op-filtro" value={quien} onChange={(e) => setQuien(e.target.value)}>
          <option value="">{t.todos}</option>
          {lista.personas.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombreCorto}
            </option>
          ))}
        </select>
      </div>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : !datos ? (
        <p className="pista">…</p>
      ) : (
        <ListaActividad idioma={idioma} filas={datos.actividad} dinero={dinero} alAbrir={alAbrir} />
      )}
    </section>
  );
}

const hayDinero = (s: SumasDia) =>
  s.vendido !== 0 || s.pagado !== 0 || s.retiros !== 0 || s.entregado !== 0 || s.adelantos !== 0;

function Sumas({
  idioma,
  s,
  dinero,
  pagoMovil = true,
}: {
  idioma: Idioma;
  s: SumasDia;
  dinero: (c: number) => string;
  pagoMovil?: boolean;
}) {
  const t = textosOperaciones(idioma);
  const filas: [string, number][] = [
    [t.vendio, s.vendido],
    [t.pago, s.pagado],
    ...(pagoMovil || s.retiros ? ([[t.retirosPagados, s.retiros]] as [string, number][]) : []),
    [t.teEntrego, s.entregado],
    [t.leDiste, s.adelantos],
  ];
  return (
    <dl className="agente-op-datos">
      {filas.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{dinero(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

function FichaOperador({
  idioma,
  id,
  alVolver,
}: {
  idioma: Idioma;
  id: string;
  alVolver: () => void;
}) {
  const t = textosOperaciones(idioma);
  const [f, setF] = useState<Ficha | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    pedir<Ficha>('GET', `/datos/agent/operations/${encodeURIComponent(id)}`)
      .then(setF)
      .catch((x: unknown) => setError(mensaje(x)));
  }, [id]);
  const dinero = (c: number) => formatearMonto(c, f?.moneda ?? 'USD', idioma);
  const pagoMovil = f?.pagoMovil ?? false;
  return (
    <section className="agente-flujo" data-testid="agente-op-ficha">
      <button type="button" className="boton secundario chico" onClick={alVolver}>
        <ArrowLeft size={16} aria-hidden="true" /> {t.volver}
      </button>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : !f ? (
        <p className="pista">…</p>
      ) : (
        <>
          <h1>{f.persona.nombre}</h1>
          <Conexion
            idioma={idioma}
            conectado={f.conexion.conectado}
            ultimaVez={f.conexion.ultimaVez}
          />
          <div className="agente-tarjetas">
            <div className="agente-tarjeta" data-testid="agente-op-ficha-mano">
              <span>{t.fichaEnMano}</span>
              <strong>{dinero(f.dinero.efectivoEnMano)}</strong>
            </div>
            <div className="agente-tarjeta" data-testid="agente-op-ficha-debe">
              <span>{t.leDebe}</span>
              <strong>{dinero(f.dinero.leDebe)}</strong>
              <small>{t.leDebeAyuda}</small>
            </div>
            <div className="agente-tarjeta">
              <span>{t.parteSemana}</span>
              <strong className="verde">{dinero(f.dinero.parteSemana)}</strong>
            </div>
          </div>
          <h2>{t.fichaHoy}</h2>
          <Sumas idioma={idioma} s={f.dinero.hoy} dinero={dinero} pagoMovil={pagoMovil} />
          <h2>{t.fichaSemana}</h2>
          <Sumas idioma={idioma} s={f.dinero.semana} dinero={dinero} pagoMovil={pagoMovil} />
          <h2>{t.porDia}</h2>
          <ul className="agente-op-dias" data-testid="agente-op-dias">
            {f.dias.map((d) => (
              <li key={d.dia}>
                <strong className="agente-op-dia">{tituloDia(d.dia, idioma)}</strong>
                {d.conexiones.length === 0 && !hayDinero(d.dinero) ? (
                  <p className="pista">{t.sinEntradas}</p>
                ) : null}
                {d.conexiones.length > 0 ? <span className="pista">{t.entradas}</span> : null}
                {d.conexiones.length === 0 ? null : (
                  <ul className="agente-op-horas">
                    {d.conexiones.map((c) => (
                      <li key={c.entrada}>
                        {`${hora(c.entrada, idioma)} – `}
                        {c.abierta
                          ? `${t.sigueDentro} (${t.sinUso(hora(c.ultima, idioma))})`
                          : `${hora(c.salida ?? c.ultima, idioma)} · ${t.motivos[c.motivo] ?? ''}`}
                      </li>
                    ))}
                  </ul>
                )}
                {hayDinero(d.dinero) ? (
                  <Sumas idioma={idioma} s={d.dinero} dinero={dinero} pagoMovil={pagoMovil} />
                ) : null}
              </li>
            ))}
          </ul>
          {f.perfil ? (
            <PerfilEnFicha idioma={idioma} operadorId={f.persona.id} perfil={f.perfil} />
          ) : null}
          <h2>{t.actividadDe(f.persona.nombreCorto)}</h2>
          <ListaActividad idioma={idioma} filas={f.actividad} dinero={dinero} />
        </>
      )}
    </section>
  );
}

function AgregarOperador({
  idioma,
  ciudades,
  alVolver,
  alListo,
}: {
  idioma: Idioma;
  ciudades: { id: string; nombre: string }[];
  alVolver: () => void;
  alListo: (l: Lista, nombre: string) => void;
}) {
  const t = textosOperaciones(idioma);
  // C-OPERACIONES-PERFIL: el alta pide SOLO nombre y apellido, su WhatsApp de siempre y la ciudad.
  // La parte y los topes se ponen después en «Cambiar»; lo demás lo llena él en «Mi perfil».
  // reglas-formularios: lo escrito se guarda solo (el PIN nunca).
  const b = useBorrador({
    formulario: 'agente-operaciones-agregar',
    inicial: {
      nombre: '',
      telefono: '',
      vehiculo: '',
      zonaId: ciudades.length === 1 ? (ciudades[0]?.id ?? '') : '',
    },
    almacen: almacenNavegador,
    noBastan: ['zonaId'],
  });
  const v = b.valores;
  const sugerencia = useSugerenciaCelular('/datos/agent/operations/phone-check', v.telefono);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setOcupado(true);
    try {
      const r = await pedir<Lista>('POST', '/datos/agent/operations', {
        nombre: v.nombre,
        telefono: v.telefono,
        zonaId: v.zonaId,
        vehiculo: v.vehiculo,
        idioma: idioma === 'en' ? 'en' : 'es',
        pin,
      });
      const nombre = v.nombre.trim().split(/\s+/)[0] ?? v.nombre;
      await b.limpiar();
      alListo(r, nombre);
    } catch (x) {
      setError(mensaje(x));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <section className="agente-flujo" data-testid="agente-op-formulario">
      <h1>{t.agregarTitulo}</h1>
      <p className="pista">{t.agregarAyuda}</p>
      <form onSubmit={guardar} noValidate>
        <Campo
          casilla="nombreCompleto"
          etiqueta={t.nombre}
          valor={v.nombre}
          cambiar={(x) => b.cambiar('nombre', x)}
          placeholder={t.nombreEjemplo}
          idioma={idioma}
          obligatorio
        />
        <Campo
          casilla="celular"
          pais={idioma === 'en' ? 'US' : 'VE'}
          etiqueta={t.whatsapp}
          tipo="tel"
          modoTeclado="tel"
          valor={v.telefono}
          cambiar={(x) => b.cambiar('telefono', x)}
          placeholder={t.celularEjemplo}
          idioma={idioma}
          obligatorio
        />
        <SugerenciaCelular
          idioma={idioma}
          sugerencia={sugerencia}
          usar={(n) => b.cambiar('telefono', n)}
        />
        <p className="pista">{t.whatsappAyuda}</p>
        <div className="campo">
          <label htmlFor="agente-op-ciudad">{t.ciudad}</label>
          <select
            id="agente-op-ciudad"
            value={v.zonaId}
            onChange={(e) => b.cambiar('zonaId', e.target.value)}
            data-testid="agente-op-ciudad"
          >
            {ciudades.length === 1 ? null : <option value="">{t.elegirCiudad}</option>}
            {ciudades.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </div>
        <SelectorTipo
          idioma={idioma}
          id="agente-op-vehiculo"
          valor={v.vehiculo}
          cambiar={(x) => b.cambiar('vehiculo', x)}
        />
        <p className="pista">{t.agregarDespues}</p>
        <CampoPin
          id="agente-pin-op-agregar"
          etiqueta={t.pinConfirma}
          valor={pin}
          cambiar={setPin}
        />
        {error ? (
          <p className="error-general" role="alert">
            {error}
          </p>
        ) : null}
        <div className="agente-botones">
          <button
            type="submit"
            className="boton"
            data-testid="agente-op-guardar"
            disabled={
              ocupado ||
              pin.length !== 4 ||
              !v.nombre.trim() ||
              !v.telefono.trim() ||
              !v.zonaId ||
              !v.vehiculo
            }
          >
            {ocupado ? t.guardando : t.guardar}
          </button>
          <button type="button" className="boton secundario" onClick={alVolver}>
            {t.cancelar}
          </button>
        </div>
      </form>
    </section>
  );
}

// ───────────────────────────── Lo que ve el Gerente de Operaciones ─────────────────────────────

export function InicioOperador({
  idioma,
  nombre,
  op,
  dinero,
  servicioActivo,
  pagosBloqueados,
  hayFondo,
  vendidoHoy,
  pagadoHoy,
  retirosPorPagar,
  alPagar,
  alVender,
  arriba,
  abajo,
  etiquetas,
}: {
  idioma: Idioma;
  nombre: string;
  op: DatosOperaciones;
  dinero: (c: number) => string;
  servicioActivo: boolean;
  pagosBloqueados: boolean;
  hayFondo: boolean;
  vendidoHoy: number;
  pagadoHoy: number;
  retirosPorPagar: number;
  alPagar: () => void;
  alVender: () => void;
  /** El equipo en vivo (igual que el Gerente). */
  arriba?: React.ReactNode;
  /** El saldo promocional (igual que el Gerente). */
  abajo?: React.ReactNode;
  /** Las mismas palabras del panel del Gerente. */
  etiquetas: { vender: string; pagar: string; vendidoHoy: string; pagadoHoy: string };
}) {
  const t = textosOperaciones(idioma);
  const primero = nombre.trim().split(/\s+/)[0] ?? nombre;
  return (
    <section data-testid="agente-inicio-operador">
      <h1>{t.hola(primero)}</h1>
      <p className="pista">{t.atiendes(op.gerente)}</p>
      {arriba}
      {!hayFondo && servicioActivo ? (
        <p className="agente-aviso" role="status">
          {t.sinFondoGerente(op.gerente)}
        </p>
      ) : null}
      <div className="agente-trabajos">
        <button
          type="button"
          className="agente-trabajo vender"
          data-testid="agente-ir-vender"
          disabled={!servicioActivo}
          onClick={alVender}
        >
          <Wallet size={34} aria-hidden="true" />
          <strong>{etiquetas.vender}</strong>
        </button>
        <button
          type="button"
          className="agente-trabajo pagar"
          data-testid="agente-ir-pagar"
          disabled={!servicioActivo || pagosBloqueados || !hayFondo}
          onClick={alPagar}
        >
          <Banknote size={34} aria-hidden="true" />
          <strong>{etiquetas.pagar}</strong>
        </button>
      </div>
      <div className="agente-tarjetas">
        <div className="agente-tarjeta" data-testid="agente-op-vendido-hoy">
          <span>{etiquetas.vendidoHoy}</span>
          <strong>{dinero(vendidoHoy)}</strong>
          {op.topeVentaDia != null ? <small>{t.deTope(dinero(op.topeVentaDia))}</small> : null}
        </div>
        <div className="agente-tarjeta" data-testid="agente-op-pagado-hoy">
          <span>{etiquetas.pagadoHoy}</span>
          <strong>{dinero(pagadoHoy)}</strong>
          {op.topePagoDia != null ? <small>{t.deTope(dinero(op.topePagoDia))}</small> : null}
        </div>
        <div className="agente-tarjeta" data-testid="agente-op-en-mano">
          <span>{t.efectivoMano}</span>
          <strong>{dinero(op.efectivoEnMano)}</strong>
          <small>{t.entregaloA(op.gerente)}</small>
        </div>
        <div className="agente-tarjeta">
          <span>{t.retirosPorPagar}</span>
          <strong>{retirosPorPagar}</strong>
          <small>{t.enTuZona}</small>
        </div>
      </div>
      <div className="agente-op-parte" data-testid="agente-op-tu-parte">
        <div>
          <strong>{t.tuParte}</strong>
          <small>{t.tuParteAyuda(op.gerente)}</small>
        </div>
        <span>{formatearMonto(op.tuParte.monto, op.tuParte.moneda, idioma)}</span>
      </div>
      {abajo}
      <p className="pista agente-op-nota">
        <Lock size={14} aria-hidden="true" /> {t.noVes(op.gerente)}
      </p>
    </section>
  );
}

type SumasOp = { vendido: number; ventas: number; pagado: number; pagos: number; retiros: number };
type CajaOp = {
  moneda: string;
  gerente: string;
  efectivoEnMano: number;
  hoy: SumasOp;
  semana: SumasOp;
  tuParte: { monto: number; moneda: string };
  movimientos: { tipo: 'entrega' | 'adelanto'; monto: number; cuando: string }[];
};

/** «Mi caja» del Gerente de Operaciones: su efectivo, lo de hoy y la semana, y su parte. */
export function CajaOperador({ idioma, pagoMovil }: { idioma: Idioma; pagoMovil: boolean }) {
  const t = textosOperaciones(idioma);
  const [caja, setCaja] = useState<CajaOp | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    pedir<{ caja: CajaOp }>('GET', '/datos/agent/cash')
      .then((r) => setCaja(r.caja))
      .catch((x: unknown) => setError(mensaje(x)));
  }, []);
  if (error)
    return (
      <p className="error-general" role="alert">
        {error}
      </p>
    );
  if (!caja) return <p className="pista">…</p>;
  const dinero = (c: number) => formatearMonto(c, caja.moneda, idioma);
  const fecha = (sql: string) =>
    new Date(`${sql.replace(' ', 'T')}Z`).toLocaleString(idioma === 'es' ? 'es' : 'en-US', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    });
  const bloque = (titulo: string, s: SumasOp, prueba: string) => (
    <article className="agente-op-bloque" data-testid={prueba}>
      <h2>{titulo}</h2>
      <dl className="agente-op-datos">
        <div>
          <dt>
            {t.vendido} ({s.ventas})
          </dt>
          <dd>{dinero(s.vendido)}</dd>
        </div>
        <div>
          <dt>
            {t.pagado} ({s.pagos})
          </dt>
          <dd>{dinero(s.pagado)}</dd>
        </div>
        {pagoMovil || s.retiros > 0 ? (
          <div>
            <dt>{t.retiros}</dt>
            <dd>{dinero(s.retiros)}</dd>
          </div>
        ) : null}
      </dl>
    </article>
  );
  return (
    <section data-testid="agente-caja-operador">
      <h1>{t.cajaTitulo}</h1>
      <p className="pista">
        {idioma === 'en'
          ? 'Pending requests are not payments. Your cash can be zero even with open requests. Sales show collections, payments show what you paid out and your weekly share is separate.'
          : 'Las solicitudes pendientes todavía no son pagos. Tu caja puede estar en cero aunque haya retiros pendientes. El saldo vendido muestra lo cobrado, las ganancias pagadas muestran lo entregado y tu parte semanal se calcula por separado.'}
      </p>
      <div className="agente-tarjetas">
        <div className="agente-tarjeta" data-testid="agente-op-caja-en-mano">
          <span>{t.efectivoMano}</span>
          <strong>{dinero(caja.efectivoEnMano)}</strong>
          <small>{t.entregaloA(caja.gerente)}</small>
        </div>
        <div className="agente-tarjeta fondo" data-testid="agente-op-caja-parte">
          <span>{t.tuParte}</span>
          <strong>{formatearMonto(caja.tuParte.monto, caja.tuParte.moneda, idioma)}</strong>
          <small>{t.tuParteAyuda(caja.gerente)}</small>
        </div>
      </div>
      {bloque(t.hoy, caja.hoy, 'agente-op-caja-hoy')}
      {bloque(t.semana, caja.semana, 'agente-op-caja-semana')}
      <article className="agente-op-bloque" data-testid="agente-op-caja-movimientos">
        <h2>{t.conTuGerente(caja.gerente)}</h2>
        {caja.movimientos.length === 0 ? (
          <p className="pista">{t.sinMovimientos}</p>
        ) : (
          <ul className="agente-op-movs">
            {caja.movimientos.map((m, i) => (
              <li key={`${m.cuando}-${i}`}>
                <span>{m.tipo === 'entrega' ? t.entregaste : t.teDio}</span>
                <small>{fecha(m.cuando)}</small>
                <strong>{dinero(m.monto)}</strong>
              </li>
            ))}
          </ul>
        )}
      </article>
    </section>
  );
}

/** La ayuda del Gerente de Operaciones (sin nada del dinero del Gerente). */
export function AyudaOperador({ idioma }: { idioma: Idioma }) {
  const t = textosOperaciones(idioma);
  return (
    <section className="agente-ayuda" data-testid="agente-ayuda">
      <h1>{idioma === 'en' ? 'How your panel works' : 'Cómo se usa tu panel'}</h1>
      {t.guia.map((bloque) => (
        <article key={bloque.titulo}>
          <h2>{bloque.titulo}</h2>
          <ol>
            {bloque.pasos.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ol>
        </article>
      ))}
    </section>
  );
}
