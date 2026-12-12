/* eslint-disable security/detect-object-injection -- las claves son estados del caso e idiomas (es/en) de listas propias del código */
import { useCallback, useEffect, useState } from 'react';
import {
  arregloTrabada,
  detalleCasoTrabada,
  ErrorApi,
  ESTADO_CASO_TRABADA,
  type EstadoCasoTrabada,
  type Idioma,
  textoMotivoTrabada,
  type MotivoTrabada,
  type PorqueNecesitaPersona,
  UMBRAL_OFERTAS_MAX,
  UMBRAL_OFERTAS_MIN,
  type ViaAvisoTrabada,
  enIdioma,
  mensajeConductorTrabado,
} from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import { HistorialDesconexiones } from './HistorialDesconexiones';
import { haceCuanto } from './armazon/Campana';
import {
  EncabezadoPagina,
  EsqueletoTabla,
  EstadoVacio,
  Metricas,
  Pastilla,
  TarjetaMetrica,
  type Tono,
} from './armazon/Piezas';
import { usePermisos } from './permisosPanel';

/**
 * C-CUENTAS-TRABADAS (8 dic 2026, emergencia de Fabián en Guayana) — todos los países. Los
 * conductores que el sistema da por «Puede trabajar» y que en la práctica no trabajan, cada uno con
 * el motivo exacto en palabras, desde cuándo y el botón de lo que lo arregla. La llena el reloj cada
 * hora; mirarla no escribe nada. La usan el superadmin (Operación → Cuentas trabadas) y, con su
 * ciudad, el Gerente de Zona (`soloLeer` sin las acciones del equipo, solo WhatsApp).
 */
export type CuentaTrabada = {
  conductorId: string;
  nombre: string;
  codigo: string | null;
  zonaId: string | null;
  zona: string;
  conectado: boolean;
  motivos: { motivo: MotivoTrabada; desde: string; referencia: string | null }[];
  desde: string;
  /** C-TRABADAS-AUTO: en qué va su caso. Una respuesta vieja sin él cuenta como «en espera». */
  caso?: CasoTrabada;
};
export type CasoTrabada = {
  estado: EstadoCasoTrabada;
  avisos: number;
  via: ViaAvisoTrabada | null;
  porque: PorqueNecesitaPersona | null;
  ultimoAvisoEn: string | null;
};
type Destrabada = {
  conductorId: string;
  nombre: string;
  zona: string;
  cerradoEn: string;
  avisos: number;
  via: ViaAvisoTrabada | null;
};
type Ajustes = { avisos: boolean; desconectar: boolean; ofertasSeguidas: number };
type Comprobacion = { total: number; porWhatsapp: number; porApp: number; aPersona: number };

const EN_FILA: CasoTrabada = {
  estado: 'en_espera',
  avisos: 0,
  via: null,
  porque: null,
  ultimoAvisoEn: null,
};
const casoDe = (c: CuentaTrabada) => c.caso ?? EN_FILA;
const TONO_CASO: Record<EstadoCasoTrabada, Tono> = {
  necesita_persona: 'problema',
  avisado: 'espera',
  en_espera: 'neutro',
  destrabado: 'exito',
};

/** C-TRABADAS-AUTO: en qué va el caso (avisado, en espera, necesita a una persona), con su porqué. */
export function EstadoCaso({ c, idioma }: { c: CuentaTrabada; idioma: Idioma }) {
  const caso = casoDe(c);
  return (
    <span className="trabadas-caso" data-testid={`trabada-caso-${c.conductorId}`}>
      <span>
        <Pastilla tono={TONO_CASO[caso.estado]}>
          {ESTADO_CASO_TRABADA[caso.estado][idioma]}
        </Pastilla>
      </span>
      <small className="suave">{detalleCasoTrabada(caso, idioma)}</small>
    </span>
  );
}

const T = {
  es: {
    titulo: 'Cuentas trabadas',
    detalle:
      'Conductores que pueden trabajar y no trabajan, con el motivo y lo que lo arregla. Se revisa sola cada hora.',
    vacio: 'Ninguna cuenta trabada. Todos los que pueden trabajar están recibiendo viajes.',
    cargando: 'Cargando las cuentas trabadas',
    error: 'No pudimos leer la lista. Vuelve a intentar en un momento.',
    desde: 'Desde',
    conectado: 'Conectado',
    revisar: 'Volver a revisar',
    desconectar: 'Desconectarlo',
    cerrarViaje: 'Cerrar el viaje trabado',
    whatsapp: 'WhatsApp',
    whatsappA: (n: string) => `Escribir por WhatsApp a ${n}`,
    sinPermisoTel: 'Tu acceso no incluye su número.',
    confirmarCerrar:
      '¿Cerrar este viaje? Se cancela sin cargo para nadie y el conductor queda libre. Hazlo solo si el viaje no se hizo.',
    hecho: 'Listo. La lista ya se actualizó.',
    sinCiudad: 'Sin ciudad',
    persona: 'Necesitan a una persona',
    personaDetalle:
      'Lo único que hay que mirar: ya se les avisó dos veces, no hay por dónde avisarles o solo el equipo lo puede arreglar.',
    personaVacio: 'Nadie necesita a una persona ahora. El sistema está siguiendo los demás casos.',
    solos: 'El sistema los sigue solo',
    solosDetalle:
      'Se les avisa por el WhatsApp oficial de Divoox (o por la app), una vez al día y dos veces como mucho. Si se destraban, el caso se cierra solo.',
    destrabados: 'Se destrabaron solos esta semana',
    mAvisados: 'Avisados',
    mEspera: 'En espera',
    mDestrabados: 'Destrabados esta semana',
    cerrado: 'Se cerró',
    conAvisos: (n: number) => (n === 1 ? 'con un aviso' : n ? `con ${n} avisos` : 'sin avisos'),
    ajustes: 'Ajustes del automático',
    aAvisos: 'Avisar solo al conductor (WhatsApp oficial de Divoox o la app)',
    aDesconectar: 'Desconectar solo a quien deja vencer varias ofertas seguidas',
    aUmbral: 'Ofertas seguidas sin respuesta que desconectan',
    guardar: 'Guardar ajustes',
    guardado: 'Ajustes guardados.',
    comprobar: 'Comprobar ahora',
    comprobado: (k: Comprobacion) =>
      `De ${k.total} conductores con algo abierto hoy: a ${k.porWhatsapp} les llega el aviso solo por WhatsApp, a ${k.porApp} por la app, y ${k.aPersona} van directo a una persona.`,
  },
  en: {
    titulo: 'Stuck accounts',
    detalle:
      'Drivers who can work but aren’t working, with the reason and what fixes it. Checked automatically every hour.',
    vacio: 'No stuck accounts. Everyone who can work is getting trips.',
    cargando: 'Loading stuck accounts',
    error: 'We couldn’t load the list. Try again in a moment.',
    desde: 'Since',
    conectado: 'Online',
    revisar: 'Check again',
    desconectar: 'Take offline',
    cerrarViaje: 'Close the stuck trip',
    whatsapp: 'WhatsApp',
    whatsappA: (n: string) => `WhatsApp ${n}`,
    sinPermisoTel: 'Your access doesn’t include their number.',
    confirmarCerrar:
      'Close this trip? It’s canceled at no charge for anyone and the driver is free. Only do it if the trip didn’t happen.',
    hecho: 'Done. The list is up to date.',
    sinCiudad: 'No city',
    persona: 'Need a person',
    personaDetalle:
      'The only ones to look at: already notified twice, no way to notify them, or only the team can fix it.',
    personaVacio: 'Nobody needs a person right now. The system is following the other cases.',
    solos: 'Followed automatically',
    solosDetalle:
      'They are notified from Divoox’s official WhatsApp (or the app), once a day and twice at most. When they’re unstuck, the case closes by itself.',
    destrabados: 'Unstuck by themselves this week',
    mAvisados: 'Notified',
    mEspera: 'Waiting',
    mDestrabados: 'Unstuck this week',
    cerrado: 'Closed',
    conAvisos: (n: number) =>
      n === 1 ? 'with one notice' : n ? `with ${n} notices` : 'with no notices',
    ajustes: 'Automation settings',
    aAvisos: 'Notify the driver automatically (Divoox’s official WhatsApp or the app)',
    aDesconectar: 'Take offline automatically whoever lets several requests in a row expire',
    aUmbral: 'Unanswered requests in a row that take a driver offline',
    guardar: 'Save settings',
    guardado: 'Settings saved.',
    comprobar: 'Check now',
    comprobado: (k: Comprobacion) =>
      `Of ${k.total} drivers with something open today: ${k.porWhatsapp} get the notice automatically on WhatsApp, ${k.porApp} in the app, and ${k.aPersona} go straight to a person.`,
  },
};

/** El botón de WhatsApp con el mensaje ya escrito para su motivo principal. */
export function BotonWhatsappTrabado({
  c,
  idioma,
  rutaTelefono,
}: {
  c: CuentaTrabada;
  idioma: Idioma;
  /** De dónde sale el número completo (el superadmin: datos personales; el Gerente: su equipo). */
  rutaTelefono: string;
}) {
  const t = enIdioma(T, idioma);
  const [error, setError] = useState('');
  const motivo = c.motivos[0]?.motivo ?? 'nunca_conectado';
  async function abrir() {
    setError('');
    // La ventana se abre en el mismo toque (si no, el navegador la bloquea) y luego se le da la dirección.
    const ventana = window.open('', '_blank');
    try {
      const r = await pedir<{ valor: string }>('GET', rutaTelefono);
      const digitos = r.valor.replace(/\D/g, '');
      // El conductor lee en el idioma de su país: Venezuela y el resto de habla hispana, en español.
      const suIdioma = c.zonaId?.startsWith('US-') ? 'en' : 'es';
      const texto = encodeURIComponent(mensajeConductorTrabado(motivo, c.nombre, suIdioma));
      if (ventana) ventana.location.href = `https://wa.me/${digitos}?text=${texto}`;
    } catch (x) {
      ventana?.close();
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }
  return (
    <>
      <button
        type="button"
        className="boton secundario chico"
        aria-label={t.whatsappA(c.nombre)}
        onClick={() => void abrir()}
      >
        {t.whatsapp}
      </button>
      {error ? (
        <span className="error-campo" role="alert">
          {error}
        </span>
      ) : null}
    </>
  );
}

/** Motivos en palabras, uno por renglón, con lo que lo arregla debajo. */
export function MotivosTrabada({ c, idioma }: { c: CuentaTrabada; idioma: Idioma }) {
  return (
    <span className="trabadas-motivos" data-testid={`trabada-motivos-${c.conductorId}`}>
      {c.motivos.map((m) => (
        <span key={m.motivo} className="trabadas-motivo">
          <strong>{textoMotivoTrabada(m.motivo, idioma)}</strong>
          <small className="suave">{arregloTrabada(m.motivo, idioma)}</small>
        </span>
      ))}
    </span>
  );
}

function Acciones({
  c,
  idioma,
  alCambiar,
}: {
  c: CuentaTrabada;
  idioma: Idioma;
  alCambiar: (aviso: string) => void;
}) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const motivos = new Set(c.motivos.map((m) => m.motivo));
  async function hacer(accion: 'revisar' | 'desconectar' | 'cerrar-viaje') {
    if (accion === 'cerrar-viaje' && !window.confirm(t.confirmarCerrar)) return;
    setOcupado(true);
    setError('');
    try {
      await pedir(
        'POST',
        `/datos/admin/repartidores/${encodeURIComponent(c.conductorId)}/trabada/${accion}`,
      );
      alCambiar(t.hecho);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <span className="trabadas-acciones">
      {motivos.has('viaje_trabado') && puedeVer('pedidos.reasignar') ? (
        <button
          type="button"
          className="boton chico"
          disabled={ocupado}
          onClick={() => void hacer('cerrar-viaje')}
        >
          {t.cerrarViaje}
        </button>
      ) : null}
      {motivos.has('ofertas_sin_respuesta') && c.conectado && puedeVer('repartidores.editar') ? (
        <button
          type="button"
          className="boton chico"
          disabled={ocupado}
          onClick={() => void hacer('desconectar')}
        >
          {t.desconectar}
        </button>
      ) : null}
      {puedeVer('clientes.datos_personales') ? (
        <BotonWhatsappTrabado
          c={c}
          idioma={idioma}
          rutaTelefono={`/datos/admin/datos-personales/repartidor/${encodeURIComponent(c.conductorId)}/telefono`}
        />
      ) : (
        <small className="suave">{t.sinPermisoTel}</small>
      )}
      <button
        type="button"
        className="boton secundario chico"
        disabled={ocupado}
        hidden={!puedeVer('repartidores.editar')}
        onClick={() => void hacer('revisar')}
      >
        {t.revisar}
      </button>
      {error ? (
        <span className="error-campo" role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}

/** C-TRABADAS-AUTO: los ajustes del automático y la comprobación («a cuántos les llega solo»). */
function AjustesAutomatico({ inicial, idioma }: { inicial: Ajustes; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const [a, setA] = useState(inicial);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  const [comprobacion, setComprobacion] = useState<Comprobacion | null>(null);
  const puede = puedeVer('viajes.configurar');
  async function guardar() {
    setOcupado(true);
    setAviso('');
    setError('');
    try {
      await pedir('PUT', '/datos/admin/viajes/trabadas-ajustes', a);
      setAviso(t.guardado);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }
  async function comprobar() {
    setError('');
    try {
      setComprobacion(
        await pedir<Comprobacion>('GET', '/datos/admin/cuentas-trabadas/comprobacion'),
      );
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }
  return (
    <details className="trabadas-ajustes" data-testid="trabadas-ajustes">
      <summary>{t.ajustes}</summary>
      <label className="trabadas-ajuste">
        <input
          type="checkbox"
          checked={a.avisos}
          disabled={!puede}
          onChange={(e) => setA({ ...a, avisos: e.target.checked })}
        />
        <span>{t.aAvisos}</span>
      </label>
      <label className="trabadas-ajuste">
        <input
          type="checkbox"
          checked={a.desconectar}
          disabled={!puede}
          onChange={(e) => setA({ ...a, desconectar: e.target.checked })}
        />
        <span>{t.aDesconectar}</span>
      </label>
      <label className="trabadas-ajuste">
        <span>{t.aUmbral}</span>
        <input
          type="number"
          inputMode="numeric"
          min={UMBRAL_OFERTAS_MIN}
          max={UMBRAL_OFERTAS_MAX}
          value={a.ofertasSeguidas}
          disabled={!puede}
          onChange={(e) =>
            setA({
              ...a,
              ofertasSeguidas: Math.min(
                UMBRAL_OFERTAS_MAX,
                Math.max(UMBRAL_OFERTAS_MIN, Math.round(Number(e.target.value) || 0)),
              ),
            })
          }
        />
      </label>
      <span className="trabadas-acciones">
        <button type="button" className="boton secundario chico" onClick={() => void comprobar()}>
          {t.comprobar}
        </button>
        {puede ? (
          <button
            type="button"
            className="boton chico"
            disabled={ocupado}
            onClick={() => void guardar()}
          >
            {t.guardar}
          </button>
        ) : null}
      </span>
      {comprobacion ? (
        <p className="suave" data-testid="trabadas-comprobacion">
          {t.comprobado(comprobacion)}
        </p>
      ) : null}
      {aviso ? (
        <p className="exito-general" role="status">
          {aviso}
        </p>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
    </details>
  );
}

export function CuentasTrabadas({ base, idioma }: { base: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [lista, setLista] = useState<CuentaTrabada[] | null>(null);
  const [destrabadas, setDestrabadas] = useState<Destrabada[]>([]);
  const [ajustes, setAjustes] = useState<Ajustes | null>(null);
  const [fallo, setFallo] = useState(false);
  const [aviso, setAviso] = useState('');
  const leer = useCallback(() => {
    pedir<{ cuentas: CuentaTrabada[]; destrabadas?: Destrabada[]; ajustes?: Ajustes }>(
      'GET',
      '/datos/admin/cuentas-trabadas',
    )
      .then((r) => {
        setLista(r.cuentas);
        setDestrabadas(r.destrabadas ?? []);
        setAjustes(r.ajustes ?? null);
        setFallo(false);
      })
      .catch(() => setFallo(true));
  }, []);
  useEffect(() => leer(), [leer]);
  const persona = (lista ?? []).filter((c) => casoDe(c).estado === 'necesita_persona');
  const solos = (lista ?? []).filter((c) => casoDe(c).estado !== 'necesita_persona');
  const fila = (c: CuentaTrabada) => (
    <li key={c.conductorId} className="trabadas-fila" data-testid="cuenta-trabada">
      <div className="trabadas-quien">
        <Enlace a={`${base}/drivers/${c.conductorId}`}>
          <strong>{c.nombre}</strong>
        </Enlace>
        <small className="suave">
          {[c.codigo, c.zona || t.sinCiudad].filter(Boolean).join(' · ')}
        </small>
        <small className="suave">
          {t.desde}: {haceCuanto(c.desde, idioma)}
        </small>
        {c.conectado ? (
          <span>
            <Pastilla tono="exito">{t.conectado}</Pastilla>
          </span>
        ) : null}
        <EstadoCaso c={c} idioma={idioma} />
      </div>
      <MotivosTrabada c={c} idioma={idioma} />
      <Acciones
        c={c}
        idioma={idioma}
        alCambiar={(a) => {
          setAviso(a);
          leer();
        }}
      />
    </li>
  );
  return (
    <section className="super cuentas-trabadas" data-testid="cuentas-trabadas">
      <EncabezadoPagina titulo={t.titulo} detalle={t.detalle}>
        <AyudaAqui guia="stuck-accounts" idioma={idioma} />
      </EncabezadoPagina>
      {fallo ? (
        <p className="error-general" role="alert">
          {t.error}
        </p>
      ) : null}
      {aviso ? (
        <p className="exito-general" role="status">
          {aviso}
        </p>
      ) : null}
      {lista === null ? (
        fallo ? null : (
          <EsqueletoTabla filas={5} etiqueta={t.cargando} />
        )
      ) : lista.length === 0 && destrabadas.length === 0 ? (
        <EstadoVacio titulo={t.vacio} />
      ) : (
        <>
          <Metricas>
            <TarjetaMetrica
              icono="stuck-accounts"
              etiqueta={t.persona}
              valor={String(persona.length)}
              tono={persona.length ? 'problema' : 'exito'}
            />
            <TarjetaMetrica
              icono="signup-reminders"
              etiqueta={t.mAvisados}
              valor={String(solos.filter((c) => casoDe(c).estado === 'avisado').length)}
            />
            <TarjetaMetrica
              icono="waitlist"
              etiqueta={t.mEspera}
              valor={String(solos.filter((c) => casoDe(c).estado === 'en_espera').length)}
            />
            <TarjetaMetrica
              icono="verifications"
              etiqueta={t.mDestrabados}
              valor={String(destrabadas.length)}
              tono="exito"
            />
          </Metricas>
          <h2 className="trabadas-titulo">
            {t.persona} ({persona.length})
          </h2>
          <p className="suave">{t.personaDetalle}</p>
          {persona.length ? (
            <ul className="trabadas-lista" data-testid="trabadas-persona">
              {persona.map(fila)}
            </ul>
          ) : (
            <p className="exito-general" data-testid="trabadas-persona-vacio">
              {t.personaVacio}
            </p>
          )}
          {solos.length ? (
            <>
              <h2 className="trabadas-titulo">
                {t.solos} ({solos.length})
              </h2>
              <p className="suave">{t.solosDetalle}</p>
              <ul className="trabadas-lista" data-testid="trabadas-solos">
                {solos.map(fila)}
              </ul>
            </>
          ) : null}
          {destrabadas.length ? (
            <>
              <h2 className="trabadas-titulo">
                {t.destrabados} ({destrabadas.length})
              </h2>
              <ul className="trabadas-destrabadas" data-testid="trabadas-destrabadas">
                {destrabadas.map((d) => (
                  <li key={`${d.conductorId}-${d.cerradoEn}`}>
                    <Enlace a={`${base}/drivers/${d.conductorId}`}>
                      <strong>{d.nombre}</strong>
                    </Enlace>
                    <small className="suave">
                      {[
                        d.zona || t.sinCiudad,
                        `${t.cerrado} ${haceCuanto(d.cerradoEn, idioma)}`,
                        t.conAvisos(d.avisos),
                      ].join(' · ')}
                    </small>
                    <span>
                      <Pastilla tono="exito">{ESTADO_CASO_TRABADA.destrabado[idioma]}</Pastilla>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      )}
      {ajustes ? <AjustesAutomatico inicial={ajustes} idioma={idioma} /> : null}
      <HistorialDesconexiones ruta="/datos/admin/historial-conexion" idioma={idioma} />
    </section>
  );
}
