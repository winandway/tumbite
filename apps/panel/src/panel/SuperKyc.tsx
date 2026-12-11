import { useCallback, useEffect, useRef, useState } from 'react';
import { CrucesDocumento } from './CrucesDocumento';
import { CambiosFoto } from './CambiosFoto';
import type { BonoBienvenida, CruceDocumento } from '@tumbite/compartido';
import { Settings } from 'lucide-react';
import { type Idioma, enIdioma, tramoCoincidente } from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { AvisoFiltrosGuardados } from './AvisoFiltrosGuardados';
import { EtiquetaPrueba, FiltroCuentas } from './CuentasPrueba';
import { ChuloGerente } from './ChuloGerente';
import { EncabezadoPagina } from './armazon/Piezas';
import { pedir } from './api';
import { SelectorCiudad, zonasConPais } from './SelectorCiudad';
import { HORAS_URGENTE, horasDesde } from './diseno/estados';
import { MarcaVerificado } from './MarcaVerificado';
import { Insignia } from './diseno/Insignia';
import { BonoBienvenidaLinea } from './BonoBienvenida';
import { fechaSuper } from './horario';
import {
  type Comprobacion,
  FotoGrande,
  InsigniasComprobacion,
  type ResumenCara,
  T_VERIFICACIONES,
  deTabla,
  enlaceFicha,
  minutosDesde,
  queSubio,
} from './KycPiezas';
import { RevisarKyc, aprobarIdentidad, guardarMiniatura } from './SuperKycFicha';
import {
  type LugarFiltro,
  FiltroLugarVerificaciones,
  lugarDeLaDireccion,
  parametrosLugar,
} from './FiltroLugarVerificaciones';
import { usePreferencias } from './usePreferencias';
import { ControlesAvisos } from './avisosEnVivo';
import { EVENTO_CAMBIO } from './sonarEvento';
import { T_VEHICULOS, VerificacionesVehiculos, useTotalVehiculos } from './VerificacionesVehiculos';
import { LuzTrabajo, useLuces } from './KycSimple';
import { AsignarEquipo, textoAsignarEquipo, textosListaEquipo } from './AsignarEquipo';
import { MenuTresPuntos } from './MenuTresPuntos';
import { usePermisos as usePermisosEquipo } from './permisosPanel';
import './verificaciones.css';

/** Las iniciales de un nombre («María José Pérez» → «MP»), para el círculo sin foto. */
export function inicialesDe(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  const primera = partes[0]?.charAt(0) ?? '';
  const ultima = partes.length > 1 ? (partes.at(-1)?.charAt(0) ?? '') : '';
  return `${primera}${ultima}`.toUpperCase() || '?';
}

const enPalabras = (tabla: Record<string, string>, clave: string) =>
  new Map(Object.entries(tabla)).get(clave) ?? clave;

/**
 * C-VERIFICACIONES-BANDEJA (22 nov 2026, Gerencia: «está mal organizada… un arreglo serio,
 * profesional») — todos los países. Verificaciones del superadmin:
 * - ARRIBA, lo primero, la lista de personas por verificar: miniatura (se abre en grande), nombre,
 *   ID, zona, cuánto lleva esperando y lo que dijo la comprobación automática de CADA foto.
 * - Pestañas Por revisar / Pueden trabajar / No pueden trabajar todavía / Rechazados / Sin enviar
 *   (C-KYC-UN-SOLO-LUGAR: cada persona en UN solo lugar, con la regla del servidor que decide si
 *   puede trabajar; C-VERIFICACIONES-SIN-ENVIAR), buscador por todo desde la primera letra y filtros
 *   de zona y de cuentas reales o de prueba (se recuerdan por empleado).
 * - Las reglas y el gasto de la comprobación automática viven en «Configuración de verificaciones».
 * La comprobación automática nunca aprueba ni rechaza aquí: decide una persona.
 */

type Solicitud = {
  id: string;
  estado: string;
  nombre: string;
  correo: string;
  telefono: string;
  rol: string;
  codigo: string | null;
  restaurante: string | null;
  restauranteId?: string | null;
  /** C-MERCHANT-PESTANA: restaurante, supermercado, farmacia, ferretería… */
  tipoComercio?: string | null;
  enviado: string;
  revisado: string | null;
  motivo: string;
  lejos: boolean;
  zonaId: string;
  zona: string;
  esPrueba: boolean;
  /** C-ROBOT-IDENTIDAD: la aprobó el robot (todo en verde), no una persona. */
  porRobot?: boolean;
  /** C-GERENTE-ZONA: cargo activo de Gerente de Zona (chulito azul). */
  esGerente?: boolean;
  /** C-BONO-VISIBLE: el bono de bienvenida de su ciudad (solo conductores). */
  bono?: BonoBienvenida | null;
  miniatura: 'mini' | 'selfie' | null;
  comprobaciones: Comprobacion[];
  cara: ResumenCara;
  /** Solo en «Sin enviar»: cuándo creó la cuenta y qué le falta. */
  creado?: string;
  correoConfirmado?: boolean;
  /** C-CELULAR-VERIFICADO: si la cuenta verificó su celular con el código. */
  telefonoVerificado?: boolean;
  fotosSubidas?: number;
  /** C-LLEGA-SOLO-A-REVISION: lo que le falta («Sin enviar»), con la misma lista del servidor. */
  falta?: string[];
  /** C-VERIFICACION-UNICA: lo que espera una decisión de esa persona y si está toda en verde. */
  porDecidir?: string[];
  enVerde?: boolean;
  /** C-CRUCES-DOCUMENTO: lo que no cuadra entre lo leído y la cuenta. */
  cruces?: CruceDocumento[];
  /** C-KYC-UN-SOLO-LUGAR: lo último que subió y si es «Nuevo» (solo en «Por revisar»). */
  subido?: { que: string; en: string; nuevo: boolean } | null;
  /** El estado de su comercio (negocios). */
  estadoComercio?: string | null;
};
type Respuesta = {
  solicitudes: Solicitud[];
  siguiente: string | null;
  totales: Record<string, number> | null;
};
type Ciudad = { id: string; nombre: string; pais: string };

// C-KYC-UN-SOLO-LUGAR (6 dic 2026, Richard): cada persona en UNA sola pestaña, según su estado real. Lo
// decide el servidor con la misma regla de la luz de la ficha. «Por revisar» es la cola de trabajo y va
// primero; «Sin enviar» son las cuentas que todavía no mandan sus fotos (C-VERIFICACIONES-SIN-ENVIAR).
const ESTADOS = ['por_revisar', 'pueden_trabajar', 'no_pueden', 'rechazado', 'sin_enviar'] as const;
/** El contador de «Sin enviar» se detiene en 100 en el servidor: se muestra «99+». */
const TOPE_SIN_ENVIAR = 100;
type Estado = (typeof ESTADOS)[number];
/** C-VERIFICACIONES-VEHICULOS: la quinta pestaña, los vehículos (otra fuente que las de identidad). */
const PESTANAS = [...ESTADOS, 'vehiculos'] as const;
type Pestana = (typeof PESTANAS)[number];
/** Una preferencia guardada con el nombre viejo cae en su pestaña nueva. */
const VIEJAS: Readonly<Record<string, Pestana>> = {
  pendiente: 'por_revisar',
  le_falta_algo: 'por_revisar',
  aprobado: 'pueden_trabajar',
};
export const leerEstado = (v: string | undefined): Pestana =>
  (PESTANAS as readonly string[]).includes(v ?? '')
    ? (v as Pestana)
    : (new Map(Object.entries(VIEJAS)).get(v ?? '') ?? 'por_revisar');

/** El nombre con lo que coincidió con la búsqueda resaltado. */
function Resaltado({ texto, q }: { texto: string; q: string }) {
  const tramo = q ? tramoCoincidente(texto, q) : null;
  if (!tramo) return <>{texto}</>;
  return (
    <>
      {texto.slice(0, tramo[0])}
      <mark>{texto.slice(tramo[0], tramo[1])}</mark>
      {texto.slice(tramo[1])}
    </>
  );
}

/** Lo que tarda la búsqueda en salir mientras se escribe (sugiere desde la primera letra). */
export const ESPERA_BUSQUEDA_MS = 250;

/** Verificaciones: la bandeja y, con id, la ficha de una persona. */
export function SuperKyc({
  base,
  idioma,
  id,
}: {
  base: string;
  idioma: Idioma;
  id: string | null;
}) {
  if (id) return <RevisarKyc base={base} idioma={idioma} id={id} />;
  return <Bandeja base={base} idioma={idioma} />;
}

/** C-VERIFICACIONES-EN-VIVO: cuánto se queda resaltada una fila que acaba de entrar. */
export const RESALTE_MS = 6_000;

/**
 * C-FOTO-CONDUCTOR-SE-VE (24 nov 2026) — todos los países. Las verificaciones aprobadas sin miniatura
 * (la foto que ve el pasajero) se reparan solas desde el navegador del equipo: el servidor da como
 * mucho diez por vuelta y cada una se hace y se sube una vez. Si el navegador no sabe hacer WebP o
 * falla una, se deja para la próxima vez sin estorbar la bandeja.
 */
export async function repararMiniaturas(): Promise<number> {
  const r = await pedir<{ ids: string[] }>('GET', '/datos/admin/kyc/miniaturas-faltantes').catch(
    () => null,
  );
  let hechas = 0;
  for (const id of Array.isArray(r?.ids) ? r.ids : []) if (await guardarMiniatura(id)) hechas++;
  return hechas;
}

function Bandeja({ base, idioma }: { base: string; idioma: Idioma }) {
  const t = enIdioma(T_VERIFICACIONES, idioma);
  const pref = usePreferencias(
    'verificaciones',
    {
      // C-MERCHANT-PESTANA: «Divoox Driver» (conductores) o «Divoox Merchant» (negocios).
      tipo: 'conductores',
      estado: 'por_revisar',
      zona: '',
      cuentas: 'reales',
      orden: 'llegada',
      lista: 'en_revision',
      revision: '',
    },
    // C-FILTROS-AL-ENTRAR: la ciudad arranca siempre en «Todas las ciudades» (no se recuerda), y la
    // revisión automática en «Todas»: un filtro olvidado escondería gente por revisar.
    { alEntrar: ['zona', 'revision'] },
  );
  const orden = pref.valores.orden === 'cerca' ? 'cerca' : 'llegada';
  const [elegidos, setElegidos] = useState<Set<string>>(new Set());
  const [aprobando, setAprobando] = useState(false);
  const [avisoVerde, setAvisoVerde] = useState<{ ok: boolean; texto: string } | null>(null);
  // C-ASIGNAR-EQUIPO: asignar al equipo de un Gerente de Zona desde la tarjeta o a los marcados.
  const puedeEquipo = usePermisosEquipo().puedeVer('repartidores.editar');
  const [asignando, setAsignando] = useState<string[] | null>(null);
  const tipo = pref.valores.tipo === 'negocios' ? 'negocios' : 'conductores';
  const pestanaGuardada = leerEstado(pref.valores.estado);
  // Los negocios no tienen vehículos: en Merchant esa pestaña no existe.
  const pestana =
    tipo === 'negocios' && pestanaGuardada === 'vehiculos' ? 'por_revisar' : pestanaGuardada;
  const enVehiculos = pestana === 'vehiculos';
  // En «Vehículos» la consulta de identidad sigue trayendo los totales de las otras pestañas.
  const estado: Estado = enVehiculos ? 'por_revisar' : pestana;
  const tv = enIdioma(T_VEHICULOS, idioma);
  const zona = pref.valores.zona ?? '';
  const cuentas = pref.valores.cuentas || 'reales';
  // C-REVISION-AUTOMATICA-A-LA-VISTA: lo que decidió sola o lo que marcó, junto y a la vista.
  const revision =
    pref.valores.revision === 'aprobo' || pref.valores.revision === 'dudas'
      ? pref.valores.revision
      : '';
  const [texto, setTexto] = useState('');
  const [q, setQ] = useState('');
  const [resultado, setResultado] = useState<{
    clave: string;
    r: Respuesta | null;
    error: boolean;
  } | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [grande, setGrande] = useState<{ src: string; titulo: string } | null>(null);
  const [ciudades, setCiudades] = useState<Ciudad[]>([]);
  // C-CIUDADES-MUNICIPIOS: dónde vive la persona (estado y ciudad del catálogo), desde la dirección.
  const [lugar, setLugar] = useState<LugarFiltro>(() => lugarDeLaDireccion());

  // La búsqueda sale mientras se escribe, con un respiro corto (desde la primera letra).
  useEffect(() => {
    const reloj = setTimeout(() => setQ(texto.trim()), ESPERA_BUSQUEDA_MS);
    return () => clearTimeout(reloj);
  }, [texto]);

  // C-FOTO-CONDUCTOR-SE-VE: al abrir Verificaciones, el panel repara la foto que ve el pasajero de
  // los aprobados sin miniatura (un Worker no reduce fotos). Una escritura por conductor, una vez.
  useEffect(() => {
    void repararMiniaturas();
  }, []);

  useEffect(() => {
    pedir<{ ciudades: Ciudad[] }>('GET', '/datos/admin/horario/ciudades')
      .then((x) => setCiudades(Array.isArray(x?.ciudades) ? x.ciudades : []))
      .catch(() => setCiudades([]));
  }, []);

  const parametros = useCallback(
    (despues?: string) => {
      const p = new URLSearchParams({ estado, cuentas, tipo });
      if (estado === 'por_revisar' && orden === 'cerca') p.set('orden', 'cerca');
      if (zona) p.set('zona', zona);
      if (revision) p.set('revision', revision);
      parametrosLugar(lugar, p);
      if (q) p.set('q', q);
      if (despues) p.set('despues', despues);
      return p.toString();
    },
    [estado, cuentas, zona, q, orden, tipo, lugar, revision],
  );

  const consulta = parametros();
  const clave = `${consulta}#${vuelta}`;
  // C-VERIFICACIONES-EN-VIVO: cuando la marca cambia, la lista se vuelve a traer sola (sin recargar) y
  // lo que entró se resalta unos segundos.
  const [nuevas, setNuevas] = useState<ReadonlySet<string>>(new Set());
  const enVivo = useRef(false);
  const idsAntes = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => {
    const alCambiar = () => {
      enVivo.current = true;
      setVuelta((v) => v + 1);
    };
    window.addEventListener(EVENTO_CAMBIO, alCambiar);
    return () => window.removeEventListener(EVENTO_CAMBIO, alCambiar);
  }, []);
  useEffect(() => {
    if (!nuevas.size) return;
    const reloj = setTimeout(() => setNuevas(new Set()), RESALTE_MS);
    return () => clearTimeout(reloj);
  }, [nuevas]);
  useEffect(() => {
    let vivo = true; // una respuesta vieja (otra búsqueda) no pisa la última
    pedir<Respuesta>('GET', `/datos/admin/kyc?${consulta}`)
      .then((x) => {
        if (!vivo) return;
        const ids = new Set((x?.solicitudes ?? []).map((s) => s.id));
        if (enVivo.current) {
          enVivo.current = false;
          setNuevas(new Set([...ids].filter((id) => !idsAntes.current.has(id))));
        }
        idsAntes.current = ids;
        setResultado({
          clave,
          error: false,
          r: {
            solicitudes: Array.isArray(x?.solicitudes) ? x.solicitudes : [],
            siguiente: x?.siguiente ?? null,
            totales: x?.totales ?? null,
          },
        });
      })
      .catch(() => {
        if (vivo) setResultado((ant) => ({ clave, error: true, r: ant?.r ?? null }));
      });
    return () => {
      vivo = false;
    };
  }, [consulta, clave]);
  const r = resultado?.r ?? null;
  const cargando = resultado?.clave !== clave;
  const error = resultado?.clave === clave && resultado.error;

  const verMas = () => {
    if (!r?.siguiente) return;
    pedir<Respuesta>('GET', `/datos/admin/kyc?${parametros(r.siguiente)}`)
      .then((x) =>
        setResultado((ant) =>
          ant?.r
            ? {
                ...ant,
                r: {
                  ...ant.r,
                  solicitudes: [...ant.r.solicitudes, ...(x?.solicitudes ?? [])],
                  siguiente: x?.siguiente ?? null,
                },
              }
            : ant,
        ),
      )
      .catch(() => setResultado((ant) => (ant ? { ...ant, error: true } : ant)));
  };

  const nombreDe = (e: Estado) =>
    e === 'por_revisar'
      ? t.porRevisar
      : e === 'pueden_trabajar'
        ? t.puedenTrabajar
        : e === 'no_pueden'
          ? t.noPueden
          : e === 'rechazado'
            ? t.rechazadas
            : t.sinEnviar;
  const cuantas = (e: Estado) => {
    const n = totales.get(e) ?? 0;
    return e === 'sin_enviar' && n >= TOPE_SIN_ENVIAR ? `${TOPE_SIN_ENVIAR - 1}+` : String(n);
  };
  const totales = new Map(Object.entries(r?.totales ?? {}));
  const lista = r?.solicitudes ?? [];
  // C-KYC-SIMPLE: la luz «Puede trabajar» / «Le falta» de cada conductor de la página (una petición).
  const luces = useLuces(lista.filter((s) => s.rol === 'repartidor').map((s) => s.id));
  const verdes = lista.filter((s) => s.enVerde && elegidos.has(s.id));
  // C-VERIFICACION-UNICA: aprobar varias identidades en verde sin entrar una por una (decide una
  // persona, con su confirmación; la IA nunca aprueba). Lo que falla se dice y lo demás queda.
  async function aprobarVerdes() {
    if (!verdes.length || aprobando) return;
    if (!window.confirm(t.confirmarVerdes(verdes.length))) return;
    setAprobando(true);
    setAvisoVerde(null);
    let hechas = 0;
    try {
      for (const s of verdes) {
        await aprobarIdentidad(s.id);
        hechas += 1;
      }
      setAvisoVerde({ ok: true, texto: t.verdesHechas(hechas) });
    } catch (x) {
      setAvisoVerde({
        ok: false,
        texto: t.verdesFallo(hechas, x instanceof Error ? x.message : String(x)),
      });
    } finally {
      setAprobando(false);
      setElegidos(new Set());
      setVuelta((v) => v + 1);
    }
  }
  // C-REGALO-ARRANQUE-LOTE (roadmap 0.45): el regalo de arranque a los conductores marcados.
  const conductoresElegidos = lista.filter((s) => s.rol === 'repartidor' && elegidos.has(s.id));
  async function darRegaloLote() {
    if (!conductoresElegidos.length || aprobando) return;
    if (!window.confirm(t.confirmarRegalo(conductoresElegidos.length))) return;
    setAprobando(true);
    setAvisoVerde(null);
    try {
      const r = await pedir<{ resultados: { motivo: string }[] }>(
        'POST',
        '/datos/admin/regalo-arranque/lote',
        { ids: conductoresElegidos.map((s) => s.id) },
      );
      const cuenta = (m: string) => r.resultados.filter((x) => x.motivo === m).length;
      setAvisoVerde({
        ok: cuenta('dado') > 0,
        texto: t.regaloHecho(
          cuenta('dado'),
          cuenta('ya_lo_tenia'),
          cuenta('sin_regalo_en_su_ciudad') + cuenta('no_es_conductor'),
        ),
      });
    } catch (x) {
      setAvisoVerde({
        ok: false,
        texto: t.regaloFallo(x instanceof Error ? x.message : String(x)),
      });
    } finally {
      setAprobando(false);
      setElegidos(new Set());
      setVuelta((v) => v + 1);
    }
  }
  const otras = ESTADOS.filter((e) => e !== estado && (totales.get(e) ?? 0) > 0);
  const totalVehiculos = useTotalVehiculos(cuentas, zona, vuelta);

  return (
    <section className="super kyc-bandeja-pantalla">
      <EncabezadoPagina titulo={t.titulo} detalle={t.detalle}>
        <ControlesAvisos idioma={idioma} />
        <Enlace a={`${base}/verifications/settings`} className="boton secundario chico">
          <Settings size={16} aria-hidden="true" /> {t.configuracion}
        </Enlace>
      </EncabezadoPagina>

      {/* C-CAMBIAR-FOTO-PERFIL: arriba, porque es corto y alguien está esperando. */}
      <CambiosFoto idioma={idioma} vuelta={vuelta} alCambiar={() => setVuelta((v) => v + 1)} />
      <div className="super-filtros kyc-tipos" role="tablist" aria-label={t.titulo}>
        {(['conductores', 'negocios'] as const).map((x) => (
          <button
            key={x}
            type="button"
            role="tab"
            aria-selected={tipo === x}
            className={tipo === x ? 'activa' : undefined}
            onClick={() => pref.cambiar('tipo', x)}
            data-testid={`tipo-${x}`}
          >
            {enPalabras(t.tipos, x)}
          </button>
        ))}
      </div>
      <p className="suave">{enPalabras(t.tipoDetalle, tipo)}</p>

      <div className="super-filtros" role="tablist" aria-label={t.titulo}>
        {ESTADOS.map((e) => (
          <button
            key={e}
            type="button"
            role="tab"
            aria-selected={pestana === e}
            className={pestana === e ? 'activa' : undefined}
            onClick={() => pref.cambiar('estado', e)}
            data-testid={`pestana-${e}`}
          >
            {nombreDe(e)}
            {totales.has(e) ? ` (${cuantas(e)})` : ''}
          </button>
        ))}
        {tipo === 'negocios' ? null : (
          <button
            type="button"
            role="tab"
            aria-selected={enVehiculos}
            className={enVehiculos ? 'activa' : undefined}
            onClick={() => pref.cambiar('estado', 'vehiculos')}
            data-testid="pestana-vehiculos"
          >
            {tv.pestana}
            {totalVehiculos !== null ? ` (${totalVehiculos})` : ''}
          </button>
        )}
      </div>

      {pestana === 'sin_enviar' ? <p className="suave">{t.sinEnviarDetalle}</p> : null}
      {pestana === 'por_revisar' ? <p className="suave">{t.porRevisarDetalle}</p> : null}
      {pestana === 'pueden_trabajar' ? <p className="suave">{t.puedenTrabajarDetalle}</p> : null}
      {pestana === 'no_pueden' ? <p className="suave">{t.noPuedenDetalle}</p> : null}

      <div className="super-busqueda kyc-busqueda" role="search">
        <input
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder={t.buscar}
          aria-label={t.buscar}
          autoComplete="off"
        />
        <div data-testid="filtro-zona">
          <SelectorCiudad
            zonas={zonasConPais(ciudades)}
            valor={zona || null}
            alCambiar={(id) => pref.cambiar('zona', id ?? '')}
            idioma={idioma}
            pantalla="kyc"
            todas
          />
        </div>
        <FiltroLugarVerificaciones valor={lugar} alCambiar={setLugar} idioma={idioma} />
        <FiltroCuentas
          valor={cuentas}
          cambiar={(v) => pref.cambiar('cuentas', v)}
          idioma={idioma}
        />
        {tipo === 'conductores' && !enVehiculos ? (
          <select
            value={revision}
            onChange={(e) => pref.cambiar('revision', e.target.value)}
            aria-label={t.revision}
          >
            <option value="">
              {t.revision}: {t.revisionTodas}
            </option>
            <option value="aprobo">
              {t.revision}: {t.revisionAprobo}
            </option>
            <option value="dudas">
              {t.revision}: {t.revisionDudas}
            </option>
          </select>
        ) : null}
      </div>
      {revision && !enVehiculos ? (
        <p className="pista">
          {revision === 'aprobo' ? t.revisionAproboAyuda : t.revisionDudasAyuda}
        </p>
      ) : null}
      {pestana === 'por_revisar' ? (
        <div className="fila-botones kyc-verdes">
          <label>
            {t.orden}{' '}
            <select
              value={orden}
              onChange={(e) => pref.cambiar('orden', e.target.value)}
              data-testid="orden-bandeja"
            >
              <option value="llegada">{t.ordenLlegada}</option>
              <option value="cerca">{t.ordenCerca}</option>
            </select>
          </label>
          <button
            type="button"
            className="boton exito chico"
            disabled={!verdes.length || aprobando}
            onClick={() => void aprobarVerdes()}
            data-testid="aprobar-verdes"
          >
            {t.aprobarVerdes(verdes.length)}
          </button>
        </div>
      ) : null}
      {!enVehiculos && lista.some((s) => s.rol === 'repartidor') ? (
        <div className="fila-botones kyc-verdes">
          <button
            type="button"
            className="boton secundario chico"
            disabled={!conductoresElegidos.length || aprobando}
            onClick={() => void darRegaloLote()}
            data-testid="regalo-lote"
          >
            {t.darRegalo(conductoresElegidos.length)}
          </button>
          {puedeEquipo ? (
            <button
              type="button"
              className="boton secundario chico"
              disabled={!conductoresElegidos.length}
              onClick={() => setAsignando(conductoresElegidos.map((s) => s.id))}
              data-testid="kyc-equipo-lote"
            >
              {textosListaEquipo(idioma).lote(conductoresElegidos.length)}
            </button>
          ) : null}
        </div>
      ) : null}
      {asignando ? (
        <AsignarEquipo
          ids={asignando}
          idioma={idioma}
          alCerrar={() => setAsignando(null)}
          alCambiar={(texto) => {
            setAvisoVerde({ ok: true, texto });
            setElegidos(new Set());
            setVuelta((v) => v + 1);
          }}
        />
      ) : null}
      {pestana === 'por_revisar' && lista.some((s) => s.enVerde) ? (
        <p className="pista">{t.aprobarVerdesAyuda}</p>
      ) : null}
      {avisoVerde ? (
        <p className={avisoVerde.ok ? 'texto-exito' : 'error-general'} role="status">
          {avisoVerde.texto}
        </p>
      ) : null}
      <AvisoFiltrosGuardados
        visible={pref.guardados}
        idioma={idioma}
        restablecer={pref.restablecer}
      />

      {enVehiculos ? (
        <VerificacionesVehiculos
          base={base}
          idioma={idioma}
          q={q}
          zona={zona}
          cuentas={cuentas}
          lista={pref.valores.lista ?? 'en_revision'}
          cambiarLista={(l) => pref.cambiar('lista', l)}
          alCambiar={() => setVuelta((v) => v + 1)}
        />
      ) : null}
      {!enVehiculos && error ? (
        <p className="error-general" role="alert">
          {t.error}{' '}
          <button type="button" className="enlace" onClick={() => setVuelta((v) => v + 1)}>
            {t.reintentar}
          </button>
        </p>
      ) : null}
      {!enVehiculos && !r && cargando ? <p role="status">{t.cargando}</p> : null}
      {!enVehiculos && r && q ? (
        <p className="suave" role="status" aria-live="polite">
          {t.resultados(lista.length, Boolean(r.siguiente))}
        </p>
      ) : null}
      {!enVehiculos && r && lista.length === 0 ? (
        <div className="kyc-vacio">
          <p>{q ? t.sinResultados : deTabla(t.vacio, estado)}</p>
          {otras.map((e) => (
            <p key={e}>
              {t.enOtra(totales.get(e) ?? 0, nombreDe(e))}{' '}
              <button type="button" className="enlace" onClick={() => pref.cambiar('estado', e)}>
                {t.verEn(nombreDe(e))}
              </button>
            </p>
          ))}
        </div>
      ) : null}

      <ul className="kyc-lista" data-testid="kyc-lista" hidden={enVehiculos}>
        {(enVehiculos ? [] : lista).map((s) => {
          const ficha = enlaceFicha(base, s);
          const sinEnviar = s.estado === 'sin_enviar';
          // C-KYC-UN-SOLO-LUGAR: en «Por revisar» la espera cuenta desde lo que subió (no desde su identidad).
          const horas = horasDesde(
            sinEnviar
              ? (s.creado ?? '')
              : estado === 'por_revisar' && s.subido
                ? s.subido.en
                : s.enviado,
          );
          // Quien no ha enviado no tiene fotos que revisar: su nombre lleva a su ficha completa.
          const destino = sinEnviar && ficha ? ficha : `${base}/verifications/${s.id}`;
          const src =
            s.miniatura === 'mini'
              ? `/datos/admin/kyc/${s.id}/foto/selfie?mini=1`
              : s.miniatura === 'selfie'
                ? `/datos/admin/kyc/${s.id}/foto/selfie`
                : null;
          return (
            <li
              key={s.id}
              className={nuevas.has(s.id) ? 'kyc-fila kyc-fila-nueva' : 'kyc-fila'}
              data-testid="kyc-fila"
            >
              {(estado === 'por_revisar' && s.enVerde) || s.rol === 'repartidor' ? (
                <input
                  type="checkbox"
                  className="kyc-elegir"
                  checked={elegidos.has(s.id)}
                  aria-label={t.elegir(s.nombre)}
                  onChange={(e) => {
                    const marcado = e.target.checked;
                    setElegidos((antes) => {
                      const nuevo = new Set(antes);
                      if (marcado) nuevo.add(s.id);
                      else nuevo.delete(s.id);
                      return nuevo;
                    });
                  }}
                />
              ) : null}
              {src ? (
                <button
                  type="button"
                  className="kyc-mini"
                  aria-label={t.verFoto(s.nombre)}
                  onClick={() =>
                    setGrande({ src: `/datos/admin/kyc/${s.id}/foto/selfie`, titulo: s.nombre })
                  }
                >
                  <img src={src} alt="" loading="lazy" />
                </button>
              ) : (
                // C-MINIATURA-SIEMPRE: sin foto (o sin permiso para verla), sus iniciales; nunca vacío.
                <span
                  className="kyc-mini kyc-mini-vacia"
                  aria-label={t.sinFoto}
                  role="img"
                  data-testid="kyc-iniciales"
                >
                  {inicialesDe(s.nombre)}
                </span>
              )}
              <div className="kyc-fila-cuerpo">
                {estado === 'por_revisar' && s.subido ? (
                  <p className="kyc-subido" data-testid="kyc-subido">
                    {s.subido.nuevo ? (
                      <Insignia tono="pendiente" testId="kyc-nuevo">
                        {t.nuevo}
                      </Insignia>
                    ) : null}{' '}
                    <span>
                      {t.subio(queSubio(t, s.subido.que), t.hace(minutosDesde(s.subido.en)))}
                    </span>
                  </p>
                ) : null}
                <p className="kyc-fila-nombre">
                  <Enlace a={destino}>
                    <strong>
                      <Resaltado texto={s.nombre} q={q} />
                    </strong>
                  </Enlace>{' '}
                  <ChuloGerente si={s.esGerente} idioma={idioma} />{' '}
                  <EtiquetaPrueba si={s.esPrueba} idioma={idioma} />
                  {s.porRobot && s.estado === 'aprobado' ? (
                    <Insignia tono="hecho">{t.porRobot}</Insignia>
                  ) : null}
                </p>
                <p className="kyc-fila-datos">
                  {s.codigo ? (
                    <span className="super-id">
                      <Resaltado texto={s.codigo} q={q} />
                    </span>
                  ) : null}
                  <span>
                    {s.rol === 'restaurante'
                      ? enPalabras(t.comercios, s.tipoComercio ?? 'restaurante')
                      : t.repartidor}
                  </span>
                  <span>{s.zona || s.zonaId || t.sinZona}</span>
                  {s.restaurante ? <span>{s.restaurante}</span> : null}
                  <span className="kyc-fila-correo">
                    {s.correo}
                    {/* C-CELULAR-VERIFICADO: la marca única (reemplaza la vieja «Correo sin confirmar»). */}
                    <MarcaVerificado
                      tipo="correo"
                      verificado={s.correoConfirmado}
                      idioma={idioma}
                    />
                  </span>
                  {s.telefono ? (
                    <span className="kyc-fila-correo">
                      {s.telefono}
                      <MarcaVerificado
                        tipo="celular"
                        verificado={s.telefonoVerificado}
                        idioma={idioma}
                      />
                    </span>
                  ) : null}
                </p>
                {s.rol === 'repartidor' ? (
                  <LuzTrabajo luz={luces.get(s.id)} idioma={idioma} chica />
                ) : null}
                {s.rol === 'restaurante' && estado === 'no_pueden' ? (
                  <Insignia tono="pendiente">{t.comercioSinAprobar}</Insignia>
                ) : null}
                {s.rol === 'repartidor' ? (
                  <BonoBienvenidaLinea bono={s.bono} idioma={idioma} />
                ) : null}
                <InsigniasComprobacion
                  comprobaciones={s.comprobaciones ?? []}
                  cara={s.cara ?? null}
                  idioma={idioma}
                />
                {estado === 'por_revisar' && s.porDecidir?.length ? (
                  <ul className="kyc-comprobaciones" aria-label={t.porDecidir}>
                    {s.porDecidir.map((x) => (
                      <li key={x}>
                        <Insignia tono="pendiente">
                          {t.porDecidir}: {enPalabras(t.decidir, x)}
                        </Insignia>
                      </li>
                    ))}
                    {s.enVerde ? (
                      <li>
                        <Insignia tono="hecho">{t.enVerde}</Insignia>
                      </li>
                    ) : null}
                  </ul>
                ) : null}
                <CrucesDocumento cruces={s.cruces} idioma={idioma} />
                {sinEnviar ? (
                  <ul className="kyc-comprobaciones">
                    {s.falta?.length ? (
                      s.falta.map((f) => (
                        <li key={f}>
                          <Insignia tono="pendiente">{enPalabras(t.falta, f)}</Insignia>
                        </li>
                      ))
                    ) : (
                      <li>
                        <Insignia tono="pendiente">
                          {s.fotosSubidas ? t.fotosSinEnviar(s.fotosSubidas) : t.sinFotos}
                        </Insignia>
                      </li>
                    )}
                  </ul>
                ) : null}
                {s.estado === 'rechazado' && s.motivo ? (
                  <p className="suave">
                    {t.motivoRechazo}: {s.motivo}
                  </p>
                ) : null}
              </div>
              <div className="kyc-fila-lado">
                {sinEnviar ? (
                  <Insignia tono="apagado" testId="kyc-registro">
                    {t.registro(horas)}
                  </Insignia>
                ) : s.estado === 'pendiente' || estado === 'por_revisar' ? (
                  <Insignia
                    tono={horas >= HORAS_URGENTE ? 'problema' : 'pendiente'}
                    testId="kyc-espera"
                  >
                    {t.espera(horas)}
                  </Insignia>
                ) : (
                  <Insignia estado={s.estado}>
                    {(s.estado === 'aprobado' ? t.aprobadaEl : t.rechazadaEl)(
                      fechaSuper(s.revisado ?? s.enviado, idioma, { estilo: 'fecha' }),
                    )}
                  </Insignia>
                )}
                <div className="kyc-fila-acciones">
                  {sinEnviar ? null : (
                    <Enlace a={`${base}/verifications/${s.id}`} className="boton secundario chico">
                      {t.revisar}
                    </Enlace>
                  )}
                  {ficha ? (
                    <Enlace
                      a={ficha}
                      className={sinEnviar ? 'boton secundario chico' : 'boton terciario chico'}
                    >
                      {t.ficha}
                    </Enlace>
                  ) : null}
                  {puedeEquipo && s.rol === 'repartidor' ? (
                    <MenuTresPuntos
                      etiqueta={textosListaEquipo(idioma).opciones(s.nombre)}
                      opciones={[
                        { texto: textoAsignarEquipo(idioma), alTocar: () => setAsignando([s.id]) },
                      ]}
                    />
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {!enVehiculos && r?.siguiente ? (
        <button type="button" className="boton secundario" onClick={verMas}>
          {t.verMas}
        </button>
      ) : null}
      <FotoGrande foto={grande} cerrar={() => setGrande(null)} idioma={idioma} />
    </section>
  );
}
