/* eslint-disable security/detect-object-injection -- índices sobre los textos fijos de la pantalla */
import { comoLlegar } from '../comoLlegar';
import {
  enlaceRutaGoogle,
  errorCasilla,
  medidasReducidas,
  posicionFrescaWeb,
  contar,
  tecladoDe,
} from '@tumbite/compartido';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  type AccionFlex,
  ErrorApi,
  type Idioma,
  METODOS_COBRO,
  METODOS_CON_REFERENCIA,
  MOTIVOS_INCIDENCIA,
  type MetodoCobro,
  PROXIMAS_ACCIONES,
  crearColaFlex,
  distanciaKm,
  faltanPorEscanear,
  paqueteDeEscaneo,
  textoDistancia,
  textoDistanciaCorta,
  efectivoEnMano,
  enIdioma,
  formatearMonto,
  leerCodigoEscaneado,
  pruebasFaltantes,
  sePuedeReintentar,
  validarCobro,
  cumpleFiltro,
} from '@tumbite/compartido';
import {
  Boton as BotonBase,
  C,
  FOTO_EVIDENCIA,
  fijarCierreAbierto,
  Icono,
  MontoEnMano,
  e,
  Modal,
  useSondeo,
  ChatPedido,
  TarjetaChatViaje,
} from '@tumbite/movil';
import { LlamadaPorApp } from '@tumbite/movil/src/LlamadaPorApp';
import type { LlamadaAppDelViaje } from '@tumbite/movil/src/llamadaApp';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';

/** Botón de «Mi ruta»: los secundarios van en la versión para fondo oscuro (C-FLEX-OSCURO). */
const Boton = (p: Parameters<typeof BotonBase>[0]) => <BotonBase oscuro {...p} />;
import { AccionFija } from '../piezas/AccionFija';
import type { Punto } from '../piezas/mapaWeb';
import { Firma } from './Firma';
import { MapaRuta, type PuntoRuta } from './MapaRuta';
import {
  Atras,
  Banner,
  Barra,
  Deslizar,
  BORDE,
  Caja,
  Camara,
  Fila,
  GRIS,
  Listo,
  Numero,
  Pastilla,
  Pestanas,
  RESALTE,
  SUAVE,
  FONDO,
  TEXTO,
  Texto as Text,
  VERDE,
  type TonoParada,
  tarjeta,
  tonoPaquete,
  tonoRuta,
} from './piezas';
import { TEXTOS_RUTA } from './textos';
import { COLOR_TEXTO_DE_FONDO, conVentanaPrecision } from '@tumbite/movil';

/** C-FLEX-COMPRADOR: lo que Driver sabe del chat y la llamada de una parada cuyo cliente tiene la app. */
type ContactoParada = { noLeidos: number; llamada: LlamadaAppDelViaje };
type ContactoRuta = Record<string, ContactoParada>;

type Api = {
  pedir<T>(
    metodo: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    ruta: string,
    cuerpo?: unknown,
    extra?: { cabeceras?: Record<string, string> },
  ): Promise<T>;
  subirArchivo<T>(archivo: Blob, ruta: string, cabeceras?: Record<string, string>): Promise<T>;
  verFoto(ruta: string): Promise<string>;
};

type Paquete = {
  id: string;
  codigoSeguimiento: string;
  codigoEtiqueta: string;
  estado: string;
  descripcion?: string | null;
  cargado: boolean;
  excluido: boolean;
  entregadoAlCentro: boolean;
};
type Parada = {
  id: string;
  orden: number;
  estado: string;
  llegadaEn?: string | null;
  resueltaEn?: string | null;
  direccion: string;
  instrucciones: string;
  lat: number | null;
  lng: number | null;
  sinCoordenadas: boolean;
  /** C-FLEX-ENCUENTRO: «domicilio», «punto» (retiro en centro) o «encuentro» (punto de la vía). */
  entrega?: string;
  puntoEncuentro?: string;
  destinatarioNombre: string | null;
  destinatarioTelefono: string | null;
  ventanaDesde: string | null;
  ventanaHasta: string | null;
  referenciaExterna: string | null;
  pruebas: {
    foto: boolean;
    pin: boolean;
    firma: boolean;
    sinContacto: boolean;
    reintentoEnRuta: boolean;
  };
  /** Fase 6 (C-FLEX-COBRO): cobro contra entrega de esta parada (Venezuela). */
  cobro?: {
    monto: number;
    moneda: string;
    estado: string;
    metodo: string | null;
    montoRecibido?: number | null;
    monedaRecibida?: string | null;
  } | null;
  paquetes: Paquete[];
};
type Ruta = {
  id: string;
  nombre: string;
  estado: string;
  empresa: string;
  /** País de la empresa (millas o kilómetros). */
  pais?: string | null;
  ofertaVenceEn: string | null;
  /** C-FLEX-PAGO-BLOQUE: el bloque (horario y pago que fijó la empresa, en centavos). */
  bloqueDesde?: string | null;
  bloqueHasta?: string | null;
  pagoBloque?: number | null;
  moneda?: string;
  iniciadaEn: string | null;
  cerradaEn: string | null;
  centro: { nombre: string; direccion: string; lat: number | null; lng: number | null } | null;
  resumen: Record<string, number | string | null> | null;
  progreso: {
    total: number;
    cargados: number;
    entregados: number;
    excluidos: number;
    paradas?: number;
    paradasResueltas?: number;
  };
  paradas: Parada[];
};
type Fila = {
  id: string;
  nombre: string;
  empresa: string;
  estado: string;
  ofertaVenceEn: string | null;
  bloqueDesde?: string | null;
  bloqueHasta?: string | null;
  pagoBloque?: number | null;
  moneda?: string;
  cerradaEn?: string | null;
  paradas: number;
  paquetes: number;
};
type Textos = (typeof TEXTOS_RUTA)['es'];
type Encolar = (a: Omit<AccionFlex, 'id' | 'capturadoEn' | 'estado' | 'intentos'>) => Promise<void>;

const B = '/datos/v1/flex/conductor/rutas';
/** Pestañas de «Mis rutas»: solo con lo que devuelve el servidor (activas y cerradas en 7 días). */
const ACTUAL = ['aceptada', 'en_carga', 'en_curso'];
const PROXIMAS = ['ofrecida', 'asignada'];
const PARADA_RESUELTA = ['entregada', 'fallida', 'omitida'];
const nuevoId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 10)}`;

/** `edadS`: segundos que tiene la lectura (la última conocida puede ser vieja; el servidor decide). */
async function ubicacion(): Promise<{ lat: number; lng: number; edadS?: number } | null> {
  try {
    const permiso = await Location.requestForegroundPermissionsAsync();
    if (!permiso.granted) return null;
    // C-FLEX-UBICACION-FRESCA: en la web, una posición nueva (no la primera que guardó el navegador).
    if (Platform.OS === 'web')
      return await posicionFrescaWeb(
        (globalThis as { navigator?: { geolocation?: Parameters<typeof posicionFrescaWeb>[0] } })
          .navigator?.geolocation,
      );
    const tope = new Promise<null>((ok) => setTimeout(() => ok(null), 10000));
    const p = await Promise.race([
      Location.getCurrentPositionAsync(conVentanaPrecision({ accuracy: Location.Accuracy.High })),
      tope,
    ]);
    const q = p ?? (await Location.getLastKnownPositionAsync());
    return q
      ? {
          lat: q.coords.latitude,
          lng: q.coords.longitude,
          edadS: Math.max(0, Math.round((Date.now() - q.timestamp) / 1000)),
        }
      : null;
  } catch {
    return null;
  }
}

/** C-FLEX-MAPAS / C-ELEGIR-MAPAS: el repartidor elige su app de mapas (pieza única comoLlegar). */
function navegar(lat: number | null, lng: number | null, direccion: string, t?: Textos) {
  void comoLlegar(
    { lat, lng, direccion },
    t ? { titulo: t.elegirMapa, cancelar: t.cancelar, recordamos: t.recordamosMapa } : 'es',
  );
}

const fecha = (f: string) => new Date(`${f.replace(' ', 'T')}${f.includes('Z') ? '' : 'Z'}`);
const hora = (f: string | null | undefined, idioma: Idioma) =>
  f
    ? fecha(f).toLocaleString(idioma === 'en' ? 'en-US' : 'es-US', {
        dateStyle: 'short',
        timeStyle: 'short',
      })
    : '—';
const horaSola = (f: string | null | undefined, idioma: Idioma) =>
  f
    ? fecha(f).toLocaleTimeString(idioma === 'en' ? 'en-US' : 'es-US', { timeStyle: 'short' })
    : '—';

/** C-FLEX-BLOQUE-DURACION: minutos del bloque (de su horario), o null si no tiene horario completo. */
export function minutosBloque(desde?: string | null, hasta?: string | null): number | null {
  if (!desde || !hasta) return null;
  const m = Math.round((fecha(hasta).getTime() - fecha(desde).getTime()) / 60000);
  return Number.isFinite(m) && m > 0 ? m : null;
}

/** C-FLEX-PAGO-BLOQUE: el horario, la duración y el pago del bloque, como la oferta de Amazon Flex. */
function DatosBloque({
  t,
  idioma,
  r,
}: {
  t: Textos;
  idioma: Idioma;
  r: {
    bloqueDesde?: string | null;
    bloqueHasta?: string | null;
    pagoBloque?: number | null;
    moneda?: string;
    empresa: string;
  };
}) {
  const min = minutosBloque(r.bloqueDesde, r.bloqueHasta);
  if (!r.bloqueDesde && r.pagoBloque == null) return null;
  return (
    <View testID="datos-bloque" style={{ gap: 8 }}>
      {r.bloqueDesde ? (
        <View style={{ flexDirection: 'row', gap: 16 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: GRIS, fontSize: 12, fontWeight: '700' }}>{t.horario}</Text>
            <Text style={{ color: TEXTO, fontWeight: '600' }}>
              {hora(r.bloqueDesde, idioma)}
              {r.bloqueHasta ? ` – ${horaSola(r.bloqueHasta, idioma)}` : ''}
            </Text>
          </View>
          {min != null ? (
            <View style={{ gap: 2 }}>
              <Text style={{ color: GRIS, fontSize: 12, fontWeight: '700' }}>
                {t.duracionBloque}
              </Text>
              <Text style={{ color: TEXTO, fontWeight: '600' }}>
                {t.duracion(Math.floor(min / 60), min % 60)}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
      {r.pagoBloque != null ? (
        <View style={{ gap: 2 }}>
          <Text style={{ color: GRIS, fontSize: 12, fontWeight: '700' }}>{t.pagoBloque}</Text>
          <Text testID="pago-bloque" style={{ color: VERDE, fontWeight: '800', fontSize: 22 }}>
            {formatearMonto(r.pagoBloque, r.moneda ?? 'USD', idioma)}
          </Text>
          <Text style={{ color: GRIS, fontSize: 13 }}>{t.pagaEmpresa(r.empresa)}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Punto de una parada o del centro (solo si tiene coordenadas). */
const coord = (x: { lat: number | null; lng: number | null } | null | undefined): Punto | null =>
  x && x.lat != null && x.lng != null ? { lat: x.lat, lng: x.lng } : null;

/**
 * Distancia en línea recta, dicha como aproximada (no tenemos tiempos ni distancias por calles), en
 * la unidad del país de la ruta: millas en EE. UU. (C-FLEX-DISTANCIA-PAIS).
 */
function km(
  a: Punto | null,
  b: Punto | null,
  t: Textos,
  idioma: Idioma,
  pais: string | null | undefined,
): string | null {
  if (!a || !b) return null;
  return `${textoDistancia(distanciaKm(a, b), idioma, pais)} ${t.aprox}`;
}

const nombreParada = (p: Parada) => p.destinatarioNombre || p.direccion;
const paquetesActivos = (p: Parada) => p.paquetes.filter((q) => !q.excluido);
const siguienteDe = (r: Ruta) =>
  r.paradas.find((p) => ['pendiente', 'llegada'].includes(p.estado)) ?? null;
function tonoParada(p: Parada, siguienteId: string | null): TonoParada {
  if (p.estado === 'entregada') return 'hecho';
  if (p.estado === 'fallida') return 'fallida';
  if (p.id === siguienteId) return 'actual';
  return 'pendiente';
}
const resueltas = (r: Ruta) =>
  r.progreso.paradasResueltas ?? r.paradas.filter((p) => PARADA_RESUELTA.includes(p.estado)).length;

/**
 * «Mi ruta» de Divoox Flex dentro de Divoox Driver: las rutas de paquetes que le asignan u ofrecen
 * las empresas, la carga con escáner (QR y Code 128), las paradas en orden con navegación, la
 * entrega con las pruebas que pide la empresa, las incidencias, las devoluciones y el cierre.
 * Lo que se hace sin señal queda en la cola del celular y se manda solo, sin duplicar.
 */
/** C-FLEX-GEOCERCA: el mismo radio que exige el servidor. */
const RADIO_ENTREGA_M = 200;

function MiRutaContenido({
  api,
  idioma,
  abrirRutaId = null,
  ponerPie,
  alInicio,
  contacto = {},
}: {
  api: Api;
  idioma: Idioma;
  /** C-FLEX-COMPRADOR: chat y llamada por la app de cada parada (lo lee `MiRuta`). */
  contacto?: ContactoRuta;
  /** C-FLEX-EXCLUSIVO: al cerrar el bloque, «Volver al inicio». */
  alInicio?: () => void;
  /** Fase 3: la ruta del aviso que tocó el conductor (se abre directo). */
  abrirRutaId?: string | null;
  /** C-FLEX-PARADA-ACTUAL: el botón fijo de abajo lo dibuja la pantalla, fuera de lo que se desplaza. */
  ponerPie?: (pie: React.ReactNode) => void;
}) {
  const t = enIdioma(TEXTOS_RUTA, idioma);
  const [lista, setLista] = useState<Fila[] | null>(null);
  const [pestana, setPestana] = useState<'actual' | 'proximas' | 'historial' | null>(null);
  // La ruta en curso de la lista, para mostrar su avance en la tarjeta.
  const [activa, setActiva] = useState<Ruta | null>(null);
  // La ruta del aviso abre directo; si llega otro aviso, Inicio vuelve a montar esta pantalla (key).
  const [rutaId, setRutaId] = useState<string | null>(abrirRutaId);
  const [ruta, setRuta] = useState<Ruta | null>(null);
  const [paradaId, setParadaId] = useState<string | null>(null);
  const [paqueteVer, setPaqueteVer] = useState<string | null>(null);
  const [vistaRuta, setVistaRuta] = useState<'mapa' | 'lista' | 'linea' | 'resumen'>('mapa');
  const [yo, setYo] = useState<Punto | null>(null);
  const [devoluciones, setDevoluciones] = useState<
    | {
        paqueteId: string;
        codigoSeguimiento: string;
        codigoEtiqueta: string;
        entregadoAlCentro: boolean;
      }[]
    | null
  >(null);
  const [error, setError] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const [cola, setCola] = useState<AccionFlex[]>([]);
  const [escaneando, setEscaneando] = useState<null | 'carga' | 'devolucion'>(null);
  const [escaneo, setEscaneo] = useState<{ texto: string; modo: 'carga' | 'devolucion' } | null>(
    null,
  );
  const [permisoCamara, pedirPermiso] = useCameraPermissions();
  const [codigo, setCodigo] = useState('');

  const colaFlex = useMemo(
    () =>
      crearColaFlex(
        {
          leer: () => AsyncStorage.getItem('divoox.cola-flex'),
          escribir: (v) => AsyncStorage.setItem('divoox.cola-flex', v),
        },
        nuevoId,
      ),
    [],
  );

  const cargarLista = useCallback(
    () =>
      api
        .pedir<{ rutas: Fila[] }>('GET', B)
        .then((r) => setLista(r.rutas))
        .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x))),
    [api],
  );
  const cargarRuta = useCallback(
    () =>
      rutaId
        ? api
            .pedir<{ ruta: Ruta }>('GET', `${B}/${rutaId}`)
            .then((r) => setRuta(r.ruta))
            .catch((x: unknown) => setError(x instanceof ErrorApi ? x.message : String(x)))
        : Promise.resolve(),
    [api, rutaId],
  );

  /** Manda una acción de la cola: primero sus fotos o firma (cada una con su clave), luego la acción. */
  const enviar = useCallback(
    async (a: AccionFlex) => {
      try {
        const cuerpo: Record<string, unknown> = { ...a.cuerpo, capturadoEn: a.capturadoEn };
        const prueba = async (dato: string, tipo: string) => {
          const blob = await (await fetch(dato)).blob();
          const r = await api.subirArchivo<{ pruebaId: string }>(
            blob,
            `${B}/${a.rutaId}/paradas/${a.paradaId}/prueba?tipo=${tipo}${typeof a.cuerpo.lat === 'number' ? `&lat=${a.cuerpo.lat}&lng=${a.cuerpo.lng}` : ''}`,
            { 'idempotency-key': `${a.id}:${tipo}` },
          );
          return r.pruebaId;
        };
        if (a.adjuntos?.foto)
          cuerpo[a.tipo === 'incidencia' ? 'pruebaId' : 'fotoId'] = await prueba(
            a.adjuntos.foto,
            a.tipo === 'incidencia' ? 'incidencia' : 'foto',
          );
        if (a.adjuntos?.firma) cuerpo.firmaId = await prueba(a.adjuntos.firma, 'firma');
        await api.pedir('POST', a.ruta, cuerpo, { cabeceras: { 'idempotency-key': a.id } });
        return { ok: true } as const;
      } catch (x) {
        // C-COLA-ERROR-PASAJERO: sin red o con un error pasajero del servidor, la acción se queda.
        const sinRed = sePuedeReintentar(x);
        return { ok: false, sinRed, error: x instanceof Error ? x.message : String(x) } as const;
      }
    },
    [api],
  );
  const sincronizar = useCallback(async () => {
    const r = await colaFlex.sincronizar(enviar);
    setCola(await colaFlex.listar());
    if (r.confirmadas.length || r.rechazadas.length) await cargarRuta();
  }, [colaFlex, enviar, cargarRuta]);

  useEffect(() => {
    void cargarLista();
    void colaFlex.listar().then(setCola);
  }, [cargarLista, colaFlex]);
  useEffect(() => {
    void cargarRuta();
  }, [cargarRuta]);
  // La cola se reintenta sola cada 10 s; la ubicación se manda cada 30 s mientras la ruta está activa.
  // C-SESION-TERMINADA: si falla, la cola espera cada vez más.
  useSondeo(sincronizar, 10_000, true, false);
  useEffect(() => {
    if (!ruta || !['aceptada', 'en_carga', 'en_curso'].includes(ruta.estado)) return;
    const reloj = setInterval(() => {
      void ubicacion().then((p) => {
        if (p) setYo(p);
        return p
          ? api.pedir('POST', `${B}/${ruta.id}/ubicacion`, p).catch(() => undefined)
          : undefined;
      });
    }, 30_000);
    return () => clearInterval(reloj);
  }, [api, ruta]);
  // En ruta, la posición del celular (sin mandarla) para la distancia aproximada a cada parada.
  const enCurso = ruta?.estado === 'en_curso';
  useEffect(() => {
    if (!enCurso) return;
    let vivo = true;
    void ubicacion().then((p) => {
      if (vivo && p) setYo(p);
    });
    return () => {
      vivo = false;
    };
  }, [enCurso]);

  // El avance de la ruta en curso, para su tarjeta en «Mis rutas» (el mismo detalle de siempre).
  const idActiva = !rutaId ? (lista?.find((r) => ACTUAL.includes(r.estado))?.id ?? null) : null;
  useEffect(() => {
    if (!idActiva) return;
    let vivo = true;
    api
      .pedir<{ ruta: Ruta }>('GET', `${B}/${idActiva}`)
      .then((r) => vivo && setActiva(r.ruta))
      // Sin el detalle, la tarjeta sale sin barra; el error real se ve al abrir la ruta.
      .catch(() => vivo && setActiva(null));
    return () => {
      vivo = false;
    };
  }, [api, idActiva]);

  /** Acción directa (sin cola): aceptar, llegar al centro, salir, devolución, cerrar. */
  async function accion(sub: string, cuerpo: Record<string, unknown> = {}) {
    if (!ruta) return;
    setError('');
    setTrabajando(true);
    try {
      const r = await api.pedir<{
        ruta?: Ruta;
        devoluciones?: typeof devoluciones;
        resumen?: Ruta['resumen'];
        estado?: string;
      }>('POST', `${B}/${ruta.id}/${sub}`, cuerpo, { cabeceras: { 'idempotency-key': nuevoId() } });
      if (r.ruta) setRuta(r.ruta);
      if (r.devoluciones) setDevoluciones(r.devoluciones);
      if (sub === 'cerrar' || sub === 'rechazar') {
        await cargarRuta().catch(() => undefined);
        await cargarLista();
        if (sub === 'rechazar') setRutaId(null);
      }
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setTrabajando(false);
    }
  }

  /** Acción que pasa por la cola (sirve sin señal y no se duplica). */
  const encolar: Encolar = async (a) => {
    setError('');
    await colaFlex.agregar(a);
    setCola(await colaFlex.listar());
    await sincronizar();
  };

  async function escaneado(texto: string) {
    if (!ruta) return;
    const modo = escaneando === 'devolucion' || ruta.estado === 'en_curso' ? 'devolucion' : 'carga';
    const p = await ubicacion();
    if (modo === 'devolucion') {
      await encolar({
        tipo: 'devolucion',
        rutaId: ruta.id,
        ruta: `${B}/${ruta.id}/devolucion/entregar`,
        cuerpo: { codigo: texto, ...(p ?? {}) },
      });
      // C-FLEX-DEVOLUCION-CODIGO: vale la etiqueta (el escáner) o el número de seguimiento que el
      // conductor escribe a mano (el que ve en la lista); antes solo se marcaba con la etiqueta.
      const leido = leerCodigoEscaneado(texto);
      setDevoluciones(
        (d) =>
          d?.map((x) =>
            leido &&
            (leido.tipo === 'etiqueta'
              ? x.codigoEtiqueta === leido.codigo
              : x.codigoSeguimiento === leido.codigo)
              ? { ...x, entregadoAlCentro: true }
              : x,
          ) ?? d,
      );
    } else
      await encolar({
        tipo: 'escaneo',
        rutaId: ruta.id,
        ruta: `${B}/${ruta.id}/escanear`,
        cuerpo: { codigo: texto, ...(p ?? {}) },
      });
    setEscaneo({ texto, modo });
  }

  async function abrirEscaner(modo: 'carga' | 'devolucion') {
    if (!permisoCamara?.granted && !(await pedirPermiso()).granted)
      return setError(t.permisoCamara);
    setEscaneo(null);
    setEscaneando(modo);
  }

  const salirDeRuta = () => {
    setRutaId(null);
    setRuta(null);
    setParadaId(null);
    setPaqueteVer(null);
    setEscaneo(null);
    setDevoluciones(null);
    void cargarLista();
  };

  const avisoCola = cola.length ? (
    <View style={[tarjeta, { gap: 6 }]}>
      {cola.some((a) => a.estado === 'pendiente') ? (
        <Text style={{ color: GRIS }}>
          {cola.filter((a) => a.estado === 'pendiente').length} {t.pendientesSync}
        </Text>
      ) : null}
      {cola
        .filter((a) => a.estado === 'error')
        .map((a) => (
          <View key={a.id} style={{ gap: 4 }}>
            <Text style={{ color: C.acento }}>
              {t.errorSync}: {a.error}
            </Text>
            <Text
              style={e.enlace}
              onPress={() =>
                void colaFlex.descartar(a.id).then(() => colaFlex.listar().then(setCola))
              }
            >
              {t.descartar}
            </Text>
          </View>
        ))}
      <Text style={e.enlace} onPress={() => void sincronizar()}>
        {t.reintentarSync}
      </Text>
    </View>
  ) : null;
  const avisoError = error ? (
    <Text style={[e.error, { marginBottom: 8 }]} accessibilityRole="alert">
      {error}
    </Text>
  ) : null;

  // ───────────────── Mis rutas ─────────────────
  // C-FLEX-PARADA-ACTUAL (como Amazon Flex): en la ruta en curso, abajo y fijo, «Parada actual».
  const idPie =
    ruta?.estado === 'en_curso' && !paradaId && !paqueteVer && !escaneo && !devoluciones
      ? (siguienteDe(ruta)?.id ?? null)
      : null;
  useEffect(() => {
    if (!ponerPie) return;
    ponerPie(
      idPie ? (
        // C-BOTON-SOBRE-BARRA: Inicio lo pinta fijo sobre la barra de abajo (AccionFija).
        <Boton texto={`${t.paradaActual} →`} logistica alTocar={() => setParadaId(idPie)} />
      ) : null,
    );
  }, [idPie, ponerPie, t.paradaActual]);
  useEffect(() => () => ponerPie?.(null), [ponerPie]);

  if (!rutaId || !ruta) {
    const grupos = {
      actual: (lista ?? []).filter((r) => ACTUAL.includes(r.estado)),
      proximas: (lista ?? []).filter((r) => PROXIMAS.includes(r.estado)),
      historial: (lista ?? []).filter(
        (r) => !ACTUAL.includes(r.estado) && !PROXIMAS.includes(r.estado),
      ),
    };
    const elegida =
      pestana ?? (grupos.actual.length ? 'actual' : grupos.proximas.length ? 'proximas' : 'actual');
    const filas = grupos[elegida];
    const abrir = (id: string) => {
      setRuta(null);
      setParadaId(null);
      setPaqueteVer(null);
      setEscaneo(null);
      setDevoluciones(null);
      setRutaId(id);
    };
    return (
      <View style={{ padding: 16, gap: 12 }}>
        <View style={{ gap: 2 }}>
          <Text style={{ fontSize: 28, fontWeight: '800', color: TEXTO }}>{t.tituloLista}</Text>
          <Text style={{ color: GRIS }}>{t.subtituloLista}</Text>
        </View>
        <Pestanas
          opciones={[
            { id: 'actual', texto: `${t.pestanasLista.actual} (${grupos.actual.length})` },
            { id: 'proximas', texto: `${t.pestanasLista.proximas} (${grupos.proximas.length})` },
            { id: 'historial', texto: t.pestanasLista.historial },
          ]}
          activa={elegida}
          alCambiar={setPestana}
        />
        {avisoError}
        {avisoCola}
        {elegida === 'historial' ? <Text style={{ color: GRIS }}>{t.historialAyuda}</Text> : null}
        {elegida === 'proximas' ? (
          <BloquesDisponibles
            {...{ api, t, idioma }}
            alTomar={(id) => {
              void cargarLista();
              abrir(id);
            }}
          />
        ) : null}
        {lista === null ? null : filas.length === 0 ? (
          <Text style={{ color: GRIS }}>
            {elegida === 'actual'
              ? lista.length
                ? t.sinActual
                : t.sinRutas
              : elegida === 'proximas'
                ? t.sinProximas
                : t.sinHistorial}
          </Text>
        ) : (
          filas.map((r) => (
            <TarjetaRuta
              key={r.id}
              {...{ t, idioma, r }}
              avance={activa && activa.id === r.id ? activa : null}
              alAbrir={() => abrir(r.id)}
            />
          ))
        )}
        <Boton texto={t.actualizar} secundario alTocar={() => void cargarLista()} />
      </View>
    );
  }

  const parada = ruta.paradas.find((p) => p.id === paradaId) ?? null;
  const todos = ruta.paradas.flatMap((p) => p.paquetes);
  const siguiente = siguienteDe(ruta);
  // C-FLEX-CARGA-LISTA: todo lo que va en la ruta ya está escaneado (los faltantes no cuentan).
  const cargaLista = todos.some((p) => !p.excluido) && todos.every((p) => p.excluido || p.cargado);
  const todasHechas = ruta.paradas.length > 0 && resueltas(ruta) === ruta.paradas.length;
  const salirARuta = () => ubicacion().then((p) => accion('iniciar', p ?? {}));

  const escaner = (
    <Modal
      colorBarra="#101010"
      presentationStyle="pageSheet"
      visible={escaneando !== null}
      animationType="slide"
      onRequestClose={() => setEscaneando(null)}
    >
      <View style={{ flex: 1, backgroundColor: '#101010' }}>
        <View style={{ paddingTop: 48, paddingHorizontal: 16, paddingBottom: 12 }}>
          <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 18, textAlign: 'center' }}>
            {t.escanearTitulo}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128'] }}
            onBarcodeScanned={({ data }) => {
              setEscaneando(null);
              void escaneado(data);
            }}
          />
          <View
            style={[
              StyleSheet.absoluteFill,
              { alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' },
            ]}
          >
            <Recuadro />
          </View>
        </View>
        <Text style={{ color: '#FFFFFF', textAlign: 'center', padding: 16, fontSize: 15 }}>
          {t.recuadro}
        </Text>
        <View style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
          <Boton texto={t.cerrarCamara} alTocar={() => setEscaneando(null)} secundario oscuro />
        </View>
      </View>
    </Modal>
  );
  const entradaManual = (alEnviar: (c: string) => void) => (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
      <TextInput
        placeholderTextColor={COLOR_TEXTO_DE_FONDO}
        value={codigo}
        onChangeText={setCodigo}
        placeholder={t.escribirCodigo}
        autoCapitalize="characters"
        style={[e.input, { flex: 1 }]}
        accessibilityLabel={t.escribirCodigo}
      />
      <Pressable
        onPress={() => {
          if (codigo.trim()) alEnviar(codigo.trim());
          setCodigo('');
        }}
        style={{ padding: 14, backgroundColor: C.logisticaAccion, borderRadius: 12 }}
        accessibilityRole="button"
        accessibilityLabel={t.cargar}
      >
        <Text style={{ color: C.logisticaTexto, fontWeight: '800' }}>{t.cargar}</Text>
      </Pressable>
    </View>
  );

  // ───────────────── Detalle de un paquete ─────────────────
  if (paqueteVer)
    return (
      <DetallePaquete {...{ t, ruta }} paqueteId={paqueteVer} volver={() => setPaqueteVer(null)} />
    );

  // ───────────────── Paquete escaneado ─────────────────
  if (escaneo)
    return (
      <View style={{ padding: 16, gap: 12 }}>
        {escaner}
        <Atras texto={t.volverRuta} alTocar={() => setEscaneo(null)} />
        {avisoError}
        <ResultadoEscaneo
          {...{ t, ruta, cola, devoluciones }}
          texto={escaneo.texto}
          modo={escaneo.modo}
          verPaquete={setPaqueteVer}
        />
        {escaneo.modo === 'carga' && cargaLista ? (
          // C-PASOS-DESLIZANDO: salir a la ruta se desliza.
          <Deslizar
            texto={t.deslizarSalir}
            confirmar={t.confirmarSalir}
            ocupado={trabajando}
            testID="flex-salir-ruta"
            alTerminar={() => {
              setEscaneo(null);
              return salirARuta();
            }}
          />
        ) : (
          <Boton texto={t.escanearSiguiente} alTocar={() => void abrirEscaner(escaneo.modo)} />
        )}
        {avisoCola}
      </View>
    );

  // ───────────────── Parada ─────────────────
  if (parada)
    return (
      <DetalleParada
        key={parada.id}
        {...{ t, idioma, ruta, parada, encolar, yo, api }}
        contacto={contacto[parada.id] ?? null}
        error={avisoError}
        cola={avisoCola}
        colaLista={cola}
        volver={() => setParadaId(null)}
        irA={setParadaId}
        abrirPaquete={setPaqueteVer}
      />
    );

  const cabecera = (
    <View style={{ gap: 4 }}>
      <Atras texto={t.tituloLista} alTocar={salirDeRuta} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={{ flex: 1, fontSize: 24, fontWeight: '800', color: TEXTO }}>
          {ruta.nombre || ruta.empresa}
        </Text>
        <Pastilla texto={t.estados[ruta.estado] ?? ruta.estado} tono={tonoRuta(ruta.estado)} />
      </View>
      <Text style={{ color: TEXTO, fontWeight: '600' }}>{ruta.empresa}</Text>
      <Text style={{ color: GRIS }}>
        {t.resumenCorto(ruta.progreso.total, ruta.paradas.length)}
      </Text>
    </View>
  );
  const tarjetaCentro = (conNavegar: boolean) =>
    ruta.centro ? (
      <View style={[tarjeta, { gap: 6 }]}>
        <Text style={{ color: GRIS, fontSize: 12, fontWeight: '700' }}>{t.centroDistribucion}</Text>
        <Text style={{ fontWeight: '800', color: TEXTO }}>{ruta.centro.nombre}</Text>
        <Text style={{ color: GRIS }}>{ruta.centro.direccion}</Text>
        {conNavegar ? (
          <Boton
            texto={t.navegar}
            secundario
            alTocar={() =>
              navegar(
                ruta.centro?.lat ?? null,
                ruta.centro?.lng ?? null,
                ruta.centro?.direccion ?? '',
                t,
              )
            }
          />
        ) : null}
      </View>
    ) : null;

  // ───────────────── Ruta según su estado ─────────────────
  return (
    <View style={{ padding: 16, gap: 12 }}>
      {cabecera}
      {avisoError}
      {avisoCola}
      {escaner}
      {['ofrecida', 'asignada'].includes(ruta.estado) ? (
        <>
          {ruta.estado === 'ofrecida' && ruta.ofertaVenceEn ? (
            <Text style={{ color: C.logistica, fontWeight: '700' }}>
              {t.venceA}: {hora(ruta.ofertaVenceEn, idioma)}
            </Text>
          ) : null}
          {ruta.bloqueDesde || ruta.pagoBloque != null ? (
            <View style={[tarjeta, { gap: 6 }]}>
              <DatosBloque t={t} idioma={idioma} r={ruta} />
            </View>
          ) : null}
          {tarjetaCentro(false)}
          <View style={[tarjeta, { gap: 10 }]}>
            {ruta.paradas.map((p) => (
              <View key={p.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <Numero n={p.orden} tono="pendiente" tamano={28} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: TEXTO, fontWeight: '600' }}>{p.direccion}</Text>
                  <Text style={{ color: GRIS, fontSize: 13 }}>
                    {t.nPaquetes(p.paquetes.length)}
                  </Text>
                </View>
              </View>
            ))}
          </View>
          <Text testID="aviso-exclusivo" style={{ color: TEXTO, fontWeight: '600' }}>
            {t.avisoExclusivo}
          </Text>
          <Boton
            texto={t.aceptar}
            exito
            cargando={trabajando}
            alTocar={() => void accion('aceptar')}
          />
          <Boton
            texto={t.rechazar}
            secundario
            alTocar={() =>
              Platform.OS === 'web'
                ? void accion('rechazar')
                : Alert.alert(t.confirmarRechazo, '', [
                    { text: t.no, style: 'cancel' },
                    { text: t.si, onPress: () => void accion('rechazar') },
                  ])
            }
          />
        </>
      ) : null}
      {ruta.estado === 'aceptada' ? (
        <>
          {tarjetaCentro(true)}
          {/* C-PASOS-DESLIZANDO: llegar al centro se desliza. */}
          <Deslizar
            texto={t.deslizarLlegueCentro}
            ocupado={trabajando}
            confirmar={t.confirmarLlegueCentro}
            testID="flex-llegue-centro"
            alTerminar={() => ubicacion().then((p) => accion('llegada-centro', p ?? {}))}
          />
          <Boton texto={t.rechazar} secundario alTocar={() => void accion('rechazar')} />
        </>
      ) : null}
      {ruta.estado === 'en_carga' ? (
        <>
          <View style={[tarjeta, { gap: 8 }]}>
            <Text style={{ fontWeight: '800', color: TEXTO }}>
              {t.paquetesCargados(ruta.progreso.cargados, ruta.progreso.total)}
            </Text>
            <Barra
              valor={ruta.progreso.total ? ruta.progreso.cargados / ruta.progreso.total : 0}
              etiqueta={t.paquetesCargados(ruta.progreso.cargados, ruta.progreso.total)}
            />
          </View>
          {cargaLista ? (
            <Deslizar
              texto={t.deslizarSalir}
              confirmar={t.confirmarSalir}
              ocupado={trabajando}
              testID="flex-salir-ruta"
              alTerminar={salirARuta}
            />
          ) : (
            <>
              <Boton texto={t.escanear} alTocar={() => void abrirEscaner('carga')} />
              {entradaManual((c) => void escaneado(c))}
            </>
          )}
          <View style={[tarjeta, { paddingVertical: 4 }]}>
            {todos
              .filter((p) => !p.excluido)
              .map((p, i) => (
                <View
                  key={p.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    paddingVertical: 10,
                    borderTopWidth: i ? 1 : 0,
                    borderTopColor: BORDE,
                  }}
                >
                  <Caja />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Pressable
                      style={{ gap: 4 }}
                      onPress={() => setPaqueteVer(p.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`${t.detallesPaquete} ${p.codigoSeguimiento}`}
                    >
                      <Text style={{ fontWeight: '800', color: TEXTO }}>{p.codigoSeguimiento}</Text>
                      <Pastilla
                        texto={t.estadosPaquete[p.estado] ?? p.estado}
                        tono={tonoPaquete(p.estado)}
                      />
                    </Pressable>
                    {!p.cargado ? (
                      <Text
                        style={[
                          [e.enlaceLinea, { color: C.logisticaAccion }],
                          { fontSize: 13, alignSelf: 'flex-start' },
                        ]}
                        onPress={() => void accion('faltante', { paqueteId: p.id })}
                        accessibilityRole="button"
                      >
                        {t.faltante}
                      </Text>
                    ) : null}
                  </View>
                  <Listo marcado={p.cargado} />
                </View>
              ))}
          </View>
          {cargaLista ? null : (
            <>
              <Text style={{ color: GRIS }}>{t.cargaCompleta}</Text>
              <Deslizar
                texto={t.deslizarSalir}
                confirmar={t.confirmarSalir}
                ocupado={trabajando}
                testID="flex-salir-ruta"
                alTerminar={salirARuta}
              />
            </>
          )}
        </>
      ) : null}
      {ruta.estado === 'en_curso' && !devoluciones ? (
        <>
          <View style={[tarjeta, { gap: 8 }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ color: TEXTO, fontWeight: '600', flexShrink: 1 }}>
                {t.paradasCompletadas(resueltas(ruta), ruta.paradas.length)}
              </Text>
              <Text style={{ color: VERDE, fontWeight: '800' }}>
                {ruta.paradas.length
                  ? Math.round((resueltas(ruta) / ruta.paradas.length) * 100)
                  : 0}
                %
              </Text>
            </View>
            <Barra
              valor={ruta.paradas.length ? resueltas(ruta) / ruta.paradas.length : 0}
              etiqueta={t.paradasCompletadas(resueltas(ruta), ruta.paradas.length)}
            />
          </View>
          {todasHechas ? (
            // C-FLEX-TERMINAR-A-LA-VISTA (como Amazon Flex): con todas las paradas hechas, terminar es
            // el botón principal, arriba y en verde, no uno gris al final de la lista.
            <Boton
              texto={t.devolucion}
              exito
              cargando={trabajando}
              alTocar={() => void accion('devolucion')}
            />
          ) : null}
          <Pestanas
            opciones={[
              { id: 'mapa', texto: t.vistas.mapa },
              { id: 'lista', texto: t.vistas.lista },
              { id: 'linea', texto: t.vistas.linea },
              { id: 'resumen', texto: t.vistas.resumen },
            ]}
            activa={vistaRuta}
            alCambiar={setVistaRuta}
          />
          <EfectivoEnMano {...{ t, idioma, ruta }} />
          {vistaRuta === 'mapa' ? (
            <VistaMapa {...{ t, idioma, ruta, siguiente, yo }} abrir={setParadaId} />
          ) : vistaRuta === 'linea' ? (
            <LineaRuta {...{ t, idioma, ruta, siguiente }} abrir={setParadaId} />
          ) : vistaRuta === 'resumen' ? (
            <TrabajoRestante t={t} ruta={ruta} idioma={idioma} />
          ) : (
            // C-FLEX-LISTA-UNIDA (como la lista del itinerario de Amazon Flex): las paradas van unidas
            // por una línea, para que se entienda que es un recorrido; la línea y el número se ponen en
            // verde a medida que se entrega.
            <View testID="lista-unida">
              {ruta.paradas.map((p, i) => {
                const hecha = p.estado === 'entregada';
                const anteriorHecha = i > 0 && ruta.paradas[i - 1]?.estado === 'entregada';
                const ultima = i === ruta.paradas.length - 1;
                return (
                  <View key={p.id} style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ width: 32, alignItems: 'center' }}>
                      <View
                        style={{
                          width: 3,
                          height: 18,
                          backgroundColor: i === 0 ? 'transparent' : anteriorHecha ? VERDE : BORDE,
                        }}
                      />
                      <Numero n={p.orden} tono={tonoParada(p, siguiente?.id ?? null)} />
                      <View
                        style={{
                          width: 3,
                          flex: 1,
                          backgroundColor: ultima ? 'transparent' : hecha ? VERDE : BORDE,
                        }}
                      />
                    </View>
                    <Pressable
                      onPress={() => setParadaId(p.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`${p.orden}. ${p.direccion}`}
                      style={[
                        tarjeta,
                        { gap: 6, flex: 1, marginBottom: ultima ? 0 : 12 },
                        p.id === siguiente?.id && {
                          backgroundColor: RESALTE,
                          borderColor: C.logisticaAccion,
                        },
                      ]}
                    >
                      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                        <View style={{ flex: 1 }}>
                          {p.id === siguiente?.id ? (
                            <Text style={{ color: C.logisticaAccion, fontWeight: '800' }}>
                              {t.siguienteParada}
                            </Text>
                          ) : null}
                          <Text style={{ fontWeight: '800', color: TEXTO }}>{nombreParada(p)}</Text>
                          {p.entrega === 'encuentro' && p.puntoEncuentro ? (
                            <Text style={{ color: C.logisticaAccion, fontWeight: '700' }}>
                              {t.encuentro}: {p.puntoEncuentro}
                            </Text>
                          ) : null}
                          {p.destinatarioNombre ? (
                            <Text style={{ color: GRIS }}>{p.direccion}</Text>
                          ) : null}
                        </View>
                        <Listo marcado={hecha} />
                      </View>
                      {hecha && p.resueltaEn ? (
                        <Text style={{ color: VERDE, fontWeight: '600' }}>
                          {t.entregadaA(horaLocal(p.resueltaEn, idioma))}
                        </Text>
                      ) : (
                        <Text style={{ color: p.estado === 'fallida' ? C.acento : GRIS }}>
                          {t.estadosParada[p.estado] ?? p.estado} ·{' '}
                          {t.nPaquetes(paquetesActivos(p).length)}
                        </Text>
                      )}
                      {p.ventanaDesde ? (
                        <Text style={{ color: GRIS }}>
                          {t.ventana}: {p.ventanaDesde.slice(11, 16)}–
                          {(p.ventanaHasta ?? '').slice(11, 16)}
                        </Text>
                      ) : null}
                      {p.instrucciones ? (
                        <Text style={{ color: GRIS }}>{p.instrucciones}</Text>
                      ) : null}
                      {hecha ? null : (
                        <Text
                          style={[
                            [e.enlaceLinea, { color: C.logisticaAccion }],
                            { alignSelf: 'flex-start', color: C.logisticaAccion },
                          ]}
                          onPress={() => navegar(p.lat, p.lng, p.direccion, t)}
                          accessibilityRole="button"
                        >
                          {t.navegar}
                        </Text>
                      )}
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )}
          {todasHechas ? null : (
            <Boton
              texto={t.devolucion}
              secundario
              cargando={trabajando}
              alTocar={() => void accion('devolucion')}
            />
          )}
        </>
      ) : null}
      {ruta.estado === 'en_curso' && devoluciones ? (
        <>
          <Text style={{ fontSize: 20, fontWeight: '800', color: TEXTO }}>
            {t.devolucionTitulo}
          </Text>
          {devoluciones.length ? (
            <Text style={{ color: GRIS }}>{t.devolucionAyuda}</Text>
          ) : (
            // C-FLEX-SIN-DEVOLUCIONES: sin paquetes que devolver no se muestra una caja vacía.
            <Text style={{ color: VERDE, fontWeight: '700' }}>{t.sinDevoluciones}</Text>
          )}
          {devoluciones.length ? (
            <View style={[tarjeta, { paddingVertical: 4 }]}>
              {devoluciones.map((d, i) => (
                <View
                  key={d.paqueteId}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    paddingVertical: 10,
                    borderTopWidth: i ? 1 : 0,
                    borderTopColor: BORDE,
                  }}
                >
                  <Caja />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '800', color: TEXTO }}>{d.codigoSeguimiento}</Text>
                    <Text style={{ color: d.entregadoAlCentro ? VERDE : GRIS }}>
                      {d.entregadoAlCentro ? t.entregadoCentro : t.porEntregar}
                    </Text>
                  </View>
                  <Listo marcado={d.entregadoAlCentro} />
                </View>
              ))}
            </View>
          ) : null}
          {devoluciones.length ? (
            <>
              <Boton texto={t.escanear} alTocar={() => void abrirEscaner('devolucion')} />
              {entradaManual((c) => void escaneado(c))}
            </>
          ) : null}
          {/* C-PASOS-DESLIZANDO: cerrar la ruta se desliza. */}
          <Deslizar
            texto={t.deslizarCerrar}
            confirmar={t.confirmarCerrar}
            ocupado={trabajando}
            testID="flex-cerrar-ruta"
            alTerminar={() => accion('cerrar')}
          />
          <Atras texto={t.listaParadas} alTocar={() => setDevoluciones(null)} />
        </>
      ) : null}
      {['completada', 'con_incidencias'].includes(ruta.estado) ? (
        <>
          <ResumenRuta {...{ t, idioma, ruta }} />
          <EfectivoEnMano {...{ t, idioma, ruta }} />
          {alInicio ? <Boton texto={t.volverInicio} logistica alTocar={alInicio} /> : null}
        </>
      ) : null}
    </View>
  );
}

/** Esquinas del recuadro del escáner (dibujadas). */
function Recuadro() {
  const lado = 240;
  const largo = 36;
  const grosor = 4;
  const esquina = (pos: object, bordes: object) => (
    <View
      style={[
        { position: 'absolute', width: largo, height: largo, borderColor: '#FFFFFF' },
        pos,
        bordes,
      ]}
    />
  );
  return (
    <View style={{ width: lado, height: lado }}>
      {esquina(
        { top: 0, left: 0 },
        { borderTopWidth: grosor, borderLeftWidth: grosor, borderTopLeftRadius: 12 },
      )}
      {esquina(
        { top: 0, right: 0 },
        { borderTopWidth: grosor, borderRightWidth: grosor, borderTopRightRadius: 12 },
      )}
      {esquina(
        { bottom: 0, left: 0 },
        { borderBottomWidth: grosor, borderLeftWidth: grosor, borderBottomLeftRadius: 12 },
      )}
      {esquina(
        { bottom: 0, right: 0 },
        { borderBottomWidth: grosor, borderRightWidth: grosor, borderBottomRightRadius: 12 },
      )}
    </View>
  );
}

/** Tarjeta de una ruta en «Mis rutas». */
type BloqueAbierto = {
  rutaId: string;
  empresa: string;
  nombre: string;
  bloqueDesde: string;
  bloqueHasta: string;
  pagoBloque: number;
  moneda: string;
  centro: string;
  ciudad: string;
  km: number;
  /** País de la empresa: millas en EE. UU., kilómetros en el resto (C-OFERTA-EN-MILLAS). */
  pais?: string | null;
  paradas: number;
  paquetes: number;
};

/**
 * C-FLEX-BLOQUES-ABIERTOS (21 dic 2026): los bloques abiertos de las empresas cerca del conductor de
 * moto, como la pestaña de ofertas de Amazon Flex. El primero que toma uno se lo lleva.
 */
function BloquesDisponibles({
  api,
  t,
  idioma,
  alTomar,
}: {
  api: Api;
  t: Textos;
  idioma: Idioma;
  alTomar: (rutaId: string) => void;
}) {
  const [datos, setDatos] = useState<{ bloques: BloqueAbierto[]; motivo: string | null } | null>(
    null,
  );
  const [tomando, setTomando] = useState<string | null>(null);
  const [error, setError] = useState('');
  const cargar = useCallback(
    () =>
      api
        .pedir<{ bloques: BloqueAbierto[]; motivo: string | null }>(
          'GET',
          '/datos/v1/flex/conductor/bloques',
        )
        .then(setDatos)
        .catch(() => setDatos({ bloques: [], motivo: null })),
    [api],
  );
  useEffect(() => {
    void cargar();
  }, [cargar]);
  if (!datos) return null;
  async function tomar(id: string) {
    setError('');
    setTomando(id);
    try {
      await api.pedir(
        'POST',
        `/datos/v1/flex/conductor/bloques/${id}/tomar`,
        {},
        {
          cabeceras: { 'idempotency-key': nuevoId() },
        },
      );
      alTomar(id);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
      void cargar();
    } finally {
      setTomando(null);
    }
  }
  return (
    <View testID="bloques-disponibles" style={{ gap: 10 }}>
      <Text style={{ fontSize: 20, fontWeight: '800', color: TEXTO }}>{t.bloquesTitulo}</Text>
      <Text style={{ color: GRIS }}>
        {datos.motivo === 'sin_moto'
          ? t.bloquesSinMoto
          : datos.motivo === 'sin_ubicacion'
            ? t.bloquesSinUbicacion
            : datos.bloques.length
              ? t.bloquesAyuda
              : t.bloquesNinguno}
      </Text>
      {error ? (
        <Text style={e.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      {datos.bloques.map((b) => (
        <View key={b.rutaId} style={[tarjeta, { gap: 10 }]}>
          <Text style={{ fontWeight: '800', fontSize: 18, color: TEXTO }}>
            {b.nombre || b.empresa}
          </Text>
          <Text style={{ color: GRIS }}>{t.resumenCorto(b.paquetes, b.paradas)}</Text>
          <Text style={{ color: GRIS }}>
            {t.bloqueCentro(`${b.centro}, ${b.ciudad}`, textoDistancia(b.km, idioma, b.pais))}
          </Text>
          <DatosBloque t={t} idioma={idioma} r={b} />
          <Boton
            logistica
            texto={tomando === b.rutaId ? t.tomandoBloque : t.tomarBloque}
            alTocar={() => void tomar(b.rutaId)}
          />
        </View>
      ))}
    </View>
  );
}

function TarjetaRuta({
  t,
  idioma,
  r,
  avance,
  alAbrir,
}: {
  t: Textos;
  idioma: Idioma;
  r: Fila;
  avance: Ruta | null;
  alAbrir: () => void;
}) {
  const enMarcha = ACTUAL.includes(r.estado);
  const hechas = avance ? resueltas(avance) : 0;
  const total = avance ? avance.paradas.length : r.paradas;
  return (
    <View style={[tarjeta, { gap: 10 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={{ flex: 1, fontWeight: '800', fontSize: 18, color: TEXTO }}>
          {r.nombre || r.empresa}
        </Text>
        <Pastilla texto={t.estados[r.estado] ?? r.estado} tono={tonoRuta(r.estado)} />
      </View>
      <View style={{ gap: 2 }}>
        <Text style={{ fontWeight: '700', color: TEXTO }}>{r.empresa}</Text>
        <Text style={{ color: GRIS }}>{t.resumenCorto(r.paquetes, r.paradas)}</Text>
      </View>
      <DatosBloque t={t} idioma={idioma} r={r} />
      {r.estado === 'ofrecida' && r.ofertaVenceEn ? (
        <Text style={{ color: C.logistica, fontWeight: '700' }}>
          {t.venceA}: {hora(r.ofertaVenceEn, idioma)}
        </Text>
      ) : null}
      {r.cerradaEn && !enMarcha ? (
        <Text style={{ color: GRIS }}>
          {t.cerradaEl}: {hora(r.cerradaEn, idioma)}
        </Text>
      ) : null}
      {avance && avance.estado === 'en_curso' ? (
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text style={{ color: TEXTO, flexShrink: 1 }}>
              {t.paradasCompletadas(hechas, total)}
            </Text>
            <Text style={{ color: VERDE, fontWeight: '800' }}>
              {total ? Math.round((hechas / total) * 100) : 0}%
            </Text>
          </View>
          <Barra
            valor={total ? hechas / total : 0}
            etiqueta={t.paradasCompletadas(hechas, total)}
          />
        </View>
      ) : avance && avance.estado === 'en_carga' ? (
        <View style={{ gap: 6 }}>
          <Text style={{ color: TEXTO }}>
            {t.paquetesCargados(avance.progreso.cargados, avance.progreso.total)}
          </Text>
          <Barra
            valor={avance.progreso.total ? avance.progreso.cargados / avance.progreso.total : 0}
            etiqueta={t.paquetesCargados(avance.progreso.cargados, avance.progreso.total)}
          />
        </View>
      ) : null}
      {enMarcha ? (
        <Boton logistica texto={`${t.continuar}  →`} alTocar={alAbrir} />
      ) : (
        <Boton texto={t.verDetalles} secundario alTocar={alAbrir} />
      )}
    </View>
  );
}

/** Puntos del mapa: el centro y las paradas con coordenadas, en orden. */
function puntosDe(ruta: Ruta, siguienteId: string | null, t: Textos): PuntoRuta[] {
  const centro = coord(ruta.centro);
  return [
    ...(centro
      ? [
          {
            id: 'centro',
            punto: centro,
            numero: '',
            tono: 'centro' as const,
            nombre: ruta.centro?.nombre ?? t.centroDistribucion,
          },
        ]
      : []),
    ...ruta.paradas.flatMap((p) => {
      const q = coord(p);
      return q
        ? [
            {
              id: p.id,
              punto: q,
              numero: String(p.orden),
              tono: tonoParada(p, siguienteId),
              nombre: `${p.orden}. ${p.direccion}`,
              direccion: p.direccion,
            },
          ]
        : [];
    }),
  ];
}

/** Pestaña «Mapa»: las paradas numeradas y la siguiente parada con su navegación. */
function VistaMapa({
  t,
  idioma,
  ruta,
  siguiente,
  yo,
  abrir,
}: {
  t: Textos;
  idioma: Idioma;
  ruta: Ruta;
  siguiente: Parada | null;
  yo: Punto | null;
  abrir: (id: string) => void;
}) {
  // C-FLEX-FILTROS (como Amazon Flex): todas, solo apartamentos o solo las que tienen hora límite.
  const [filtro, setFiltro] = useState<'todos' | 'apartamentos' | 'prioridad'>('todos');
  const paradasFiltradas =
    filtro === 'todos' ? ruta.paradas : ruta.paradas.filter((p) => cumpleFiltro(p, filtro));
  const puntos = puntosDe({ ...ruta, paradas: paradasFiltradas }, siguiente?.id ?? null, t);
  const distancia = siguiente ? km(yo, coord(siguiente), t, idioma, ruta.pais) : null;
  // C-FLEX-NAVEGAR-RUTA: Google Maps con las próximas paradas en orden (hasta 10 por tramo).
  const enlaceRuta = enlaceRutaGoogle(
    ruta.paradas.filter((p) => ['pendiente', 'llegada'].includes(p.estado)),
  );
  return (
    <>
      <Pestanas
        opciones={(['todos', 'apartamentos', 'prioridad'] as const).map((id) => ({
          id,
          texto: t.filtrosMapa[id],
        }))}
        activa={filtro}
        alCambiar={setFiltro}
      />
      {puntos.length ? (
        <MapaRuta
          puntos={puntos}
          yo={yo}
          etiqueta={t.vistas.mapa}
          area={
            siguiente && siguiente.lat != null && siguiente.lng != null
              ? { punto: { lat: siguiente.lat, lng: siguiente.lng }, metros: RADIO_ENTREGA_M }
              : null
          }
        />
      ) : (
        <Text style={{ color: GRIS }}>{t.sinCoordenadasMapa}</Text>
      )}
      {siguiente ? (
        <>
          <Pressable
            onPress={() => abrir(siguiente.id)}
            accessibilityRole="button"
            accessibilityLabel={`${t.siguienteParada}: ${nombreParada(siguiente)}`}
            style={[tarjeta, { gap: 8 }]}
          >
            <Text style={{ color: GRIS, fontWeight: '700' }}>{t.siguienteParada}</Text>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <Numero n={siguiente.orden} tono="actual" tamano={36} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '800', fontSize: 16, color: TEXTO }}>
                  {nombreParada(siguiente)}
                </Text>
                {siguiente.destinatarioNombre ? (
                  <Text style={{ color: GRIS }}>{siguiente.direccion}</Text>
                ) : null}
              </View>
              {distancia ? <Text style={{ color: GRIS, fontSize: 13 }}>{distancia}</Text> : null}
            </View>
          </Pressable>
          <Boton
            texto={t.iniciarNavegacion}
            alTocar={() => navegar(siguiente.lat, siguiente.lng, siguiente.direccion, t)}
          />
          {enlaceRuta && enlaceRuta.paradas > 1 ? (
            <>
              <Boton texto={t.navegarRuta} alTocar={() => void Linking.openURL(enlaceRuta.url)} />
              <Text style={{ color: GRIS, fontSize: 12 }}>
                {(enlaceRuta.quedan ? t.navegarRutaTramo : t.navegarRutaTodas).replace(
                  '{n}',
                  String(enlaceRuta.paradas),
                )}
              </Text>
            </>
          ) : null}
          {distancia ? <Text style={{ color: GRIS, fontSize: 12 }}>{t.distanciaAyuda}</Text> : null}
        </>
      ) : (
        <Text style={{ color: GRIS }}>{t.sinSiguiente}</Text>
      )}
    </>
  );
}

/** Distancia en línea recta desde el punto anterior con coordenadas (el centro para la primera). */
function distanciasEntreParadas(ruta: Ruta, t: Textos, idioma: Idioma): (string | null)[] {
  let anterior = coord(ruta.centro);
  return ruta.paradas.map((p) => {
    const q = coord(p);
    const d = km(anterior, q, t, idioma, ruta.pais);
    if (q) anterior = q;
    return d;
  });
}

/** Pestaña «Línea de ruta»: el centro y las paradas en orden, con la actual resaltada. */
function LineaRuta({
  t,
  idioma,
  ruta,
  siguiente,
  abrir,
}: {
  t: Textos;
  idioma: Idioma;
  ruta: Ruta;
  siguiente: Parada | null;
  abrir: (id: string) => void;
}) {
  const distancias = distanciasEntreParadas(ruta, t, idioma);
  const hayDistancias = distancias.some(Boolean);
  const filas: {
    id: string;
    numero: number;
    tono: TonoParada;
    titulo: string;
    sub: string;
    detalle: string | null;
    listo: boolean;
    distancia: string | null;
    actual: boolean;
    alTocar?: () => void;
  }[] = [
    ...(ruta.centro
      ? [
          {
            id: 'centro',
            numero: 0,
            tono: 'hecho' as const,
            titulo: ruta.centro.nombre || t.centroDistribucion,
            sub: ruta.centro.direccion,
            detalle: t.nPaquetes(ruta.progreso.total),
            listo: true,
            distancia: null,
            actual: false,
          },
        ]
      : []),
    ...ruta.paradas.map((p, i) => ({
      id: p.id,
      numero: p.orden,
      tono: tonoParada(p, siguiente?.id ?? null),
      titulo: nombreParada(p),
      sub: p.destinatarioNombre ? p.direccion : (t.estadosParada[p.estado] ?? p.estado),
      detalle: t.nPaquetes(paquetesActivos(p).length),
      listo: p.estado === 'entregada',
      distancia: distancias[i] ?? null,
      actual: p.id === siguiente?.id,
      alTocar: () => abrir(p.id),
    })),
  ];
  return (
    <View style={[tarjeta, { paddingHorizontal: 0, paddingVertical: 6 }]}>
      {filas.map((f, i) => (
        <Pressable
          key={f.id}
          onPress={f.alTocar}
          disabled={!f.alTocar}
          accessibilityRole={f.alTocar ? 'button' : undefined}
          accessibilityLabel={`${f.titulo}. ${f.sub}`}
          style={{
            flexDirection: 'row',
            gap: 12,
            paddingHorizontal: 14,
            backgroundColor: f.actual ? RESALTE : 'transparent',
          }}
        >
          <View style={{ alignItems: 'center', width: 32 }}>
            <View
              style={{
                width: 2,
                height: 12,
                backgroundColor: i === 0 ? 'transparent' : f.tono === 'hecho' ? VERDE : BORDE,
              }}
            />
            {f.id === 'centro' ? (
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: C.logisticaAccion,
                  borderWidth: 2,
                  borderColor: '#FFFFFF',
                }}
              />
            ) : (
              <Numero n={f.numero} tono={f.tono} />
            )}
            <View
              style={{
                width: 2,
                flex: 1,
                minHeight: 12,
                backgroundColor: i === filas.length - 1 ? 'transparent' : f.listo ? VERDE : BORDE,
              }}
            />
          </View>
          <View style={{ flex: 1, paddingVertical: 12, gap: 2 }}>
            <Text style={{ fontWeight: '800', color: TEXTO }}>{f.titulo}</Text>
            <Text style={{ color: GRIS, fontSize: 13 }}>{f.sub}</Text>
            {f.detalle ? <Text style={{ color: GRIS, fontSize: 13 }}>{f.detalle}</Text> : null}
          </View>
          <View
            style={{
              alignItems: 'flex-end',
              justifyContent: 'center',
              gap: 6,
              paddingVertical: 12,
            }}
          >
            {f.listo ? <Listo marcado /> : null}
            {f.distancia ? <Text style={{ color: GRIS, fontSize: 12 }}>{f.distancia}</Text> : null}
          </View>
        </Pressable>
      ))}
      {hayDistancias ? (
        <Text style={{ color: GRIS, fontSize: 12, paddingHorizontal: 14, paddingVertical: 8 }}>
          {t.distanciaAyuda}
        </Text>
      ) : null}
    </View>
  );
}

/** Lo que pasó con el último código escaneado (sin decir «cargado» hasta que el servidor lo confirme). */
function ResultadoEscaneo({
  t,
  ruta,
  cola,
  devoluciones,
  texto,
  modo,
  verPaquete,
}: {
  t: Textos;
  ruta: Ruta;
  cola: AccionFlex[];
  devoluciones:
    { codigoSeguimiento: string; codigoEtiqueta: string; entregadoAlCentro: boolean }[] | null;
  texto: string;
  modo: 'carga' | 'devolucion';
  verPaquete: (id: string) => void;
}) {
  const leido = leerCodigoEscaneado(texto);
  const coincide = (x: { codigoEtiqueta: string; codigoSeguimiento: string }) =>
    leido
      ? leido.tipo === 'etiqueta'
        ? x.codigoEtiqueta === leido.codigo
        : x.codigoSeguimiento === leido.codigo
      : false;
  const paradaDe = ruta.paradas.find((p) => p.paquetes.some(coincide)) ?? null;
  const paq = paradaDe?.paquetes.find(coincide) ?? null;
  const dev = devoluciones?.find(coincide) ?? null;
  const enCola = cola.find(
    (a) => (a.tipo === 'escaneo' || a.tipo === 'devolucion') && a.cuerpo.codigo === texto,
  );
  const listo =
    !enCola && (modo === 'carga' ? Boolean(paq?.cargado) : Boolean(dev?.entregadoAlCentro));
  const ajeno = !enCola && !paq && !dev;
  const titulo = listo
    ? modo === 'carga'
      ? t.paqueteCargado
      : t.devolucionRegistrada
    : enCola?.estado === 'pendiente'
      ? t.escaneoGuardado
      : enCola?.estado === 'error'
        ? t.errorSync
        : ajeno
          ? t.noEsDeRuta
          : t.codigoLeido;
  return (
    <View style={{ gap: 12 }}>
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: 8 }}>
        <Listo marcado={listo} tamano={64} />
        <Text
          style={{ fontSize: 20, fontWeight: '800', color: TEXTO, textAlign: 'center' }}
          accessibilityRole="header"
        >
          {titulo}
        </Text>
        {enCola?.estado === 'pendiente' ? (
          <Text style={{ color: GRIS, textAlign: 'center' }}>{t.escaneoGuardadoAyuda}</Text>
        ) : null}
        {enCola?.estado === 'error' && enCola.error ? (
          <Text style={{ color: C.acento, textAlign: 'center' }}>{enCola.error}</Text>
        ) : null}
        <Text style={{ fontWeight: '800', fontSize: 16, color: TEXTO }}>
          {paq?.codigoSeguimiento ?? dev?.codigoSeguimiento ?? leido?.codigo ?? texto}
        </Text>
        {paradaDe ? (
          <View style={{ alignItems: 'center' }}>
            {paradaDe.destinatarioNombre ? (
              <Text style={{ fontWeight: '700', color: TEXTO }}>{paradaDe.destinatarioNombre}</Text>
            ) : null}
            <Text style={{ color: GRIS, textAlign: 'center' }}>{paradaDe.direccion}</Text>
          </View>
        ) : null}
      </View>
      {modo === 'carga' ? (
        <View style={[tarjeta, { flexDirection: 'row', gap: 12, alignItems: 'center' }]}>
          <Caja />
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={{ fontWeight: '800', color: TEXTO }}>
              {t.paquetesCargados(ruta.progreso.cargados, ruta.progreso.total)}
            </Text>
            <Barra
              valor={ruta.progreso.total ? ruta.progreso.cargados / ruta.progreso.total : 0}
              etiqueta={t.paquetesCargados(ruta.progreso.cargados, ruta.progreso.total)}
            />
          </View>
        </View>
      ) : null}
      {paq ? <Boton texto={t.verDetalles} secundario alTocar={() => verPaquete(paq.id)} /> : null}
    </View>
  );
}

/** Detalles de un paquete: solo lo que el servidor nos da (sin peso ni medidas inventados). */
function DetallePaquete({
  t,
  ruta,
  paqueteId,
  volver,
}: {
  t: Textos;
  ruta: Ruta;
  paqueteId: string;
  volver: () => void;
}) {
  const parada = ruta.paradas.find((p) => p.paquetes.some((q) => q.id === paqueteId)) ?? null;
  const paq = parada?.paquetes.find((q) => q.id === paqueteId) ?? null;
  return (
    <View style={{ padding: 16, gap: 12 }}>
      <Atras texto={t.volverRuta} alTocar={volver} />
      <Text style={{ fontSize: 22, fontWeight: '800', color: TEXTO }}>{t.detallesPaquete}</Text>
      {paq && parada ? (
        <View style={[tarjeta, { gap: 4 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 6 }}>
            <Caja />
            <Text style={{ flex: 1, fontWeight: '800', fontSize: 16, color: TEXTO }}>
              {paq.codigoSeguimiento}
            </Text>
            <Pastilla
              texto={t.estadosPaquete[paq.estado] ?? paq.estado}
              tono={tonoPaquete(paq.estado)}
            />
          </View>
          {parada.destinatarioNombre ? (
            <Dato etiqueta={t.recibe} valor={parada.destinatarioNombre} />
          ) : null}
          <Dato etiqueta={t.direccion} valor={parada.direccion} />
          {parada.referenciaExterna ? (
            <Dato etiqueta={t.referencia} valor={parada.referenciaExterna} />
          ) : null}
          {paq.descripcion ? <Dato etiqueta={t.descripcion} valor={paq.descripcion} /> : null}
          <Dato etiqueta={t.parada} valor={`${parada.orden} / ${ruta.paradas.length}`} />
        </View>
      ) : (
        <Text style={{ color: GRIS }}>{t.noEsDeRuta}</Text>
      )}
    </View>
  );
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <View style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: BORDE, gap: 2 }}>
      <Text style={{ color: GRIS, fontSize: 12 }}>{etiqueta}</Text>
      <Text style={{ color: TEXTO, fontWeight: '600' }}>{valor}</Text>
    </View>
  );
}

/** Resumen de la ruta cerrada: totales reales del cierre, horas y las últimas paradas. */
/** Fase 6 (C-FLEX-COBRO): el efectivo cobrado en esta ruta, que se entrega en el centro. */
function EfectivoEnMano({ t, idioma, ruta }: { t: Textos; idioma: Idioma; ruta: Ruta }) {
  const mano = efectivoEnMano(
    ruta.paradas
      .filter((p) => p.cobro && p.cobro.estado !== 'pendiente')
      .map((p) => ({
        metodo: p.cobro?.metodo ?? '',
        monto: p.cobro?.montoRecibido ?? 0,
        moneda: p.cobro?.monedaRecibida ?? p.cobro?.moneda ?? 'USD',
        liquidado: p.cobro?.estado === 'liquidado',
      })),
  );
  const monedas = Object.entries(mano);
  if (!monedas.length) return null;
  return (
    <View style={[tarjeta, { gap: 4 }]} testID="efectivo-en-mano">
      <Text style={{ fontSize: 18, fontWeight: '800', color: TEXTO }}>{t.efectivoEnMano}</Text>
      {monedas.map(([moneda, monto]) => (
        <Text key={moneda} style={{ fontSize: 22, fontWeight: '800' }}>
          {formatearMonto(monto, moneda, idioma)}
        </Text>
      ))}
      <Text style={{ color: GRIS, fontSize: 13 }}>{t.efectivoAyuda}</Text>
    </View>
  );
}

function ResumenRuta({ t, idioma, ruta }: { t: Textos; idioma: Idioma; ruta: Ruta }) {
  // C-ACTUALIZAR-COMO-LOS-GRANDES: mientras ve su resumen y su pago, nada de actualizar encima.
  useEffect(() => {
    fijarCierreAbierto('ruta', true);
    return () => fijarCierreAbierto('ruta', false);
  }, []);
  const bien = ruta.estado === 'completada';
  const inicio = ruta.iniciadaEn ? fecha(ruta.iniciadaEn).getTime() : NaN;
  const fin = ruta.cerradaEn ? fecha(ruta.cerradaEn).getTime() : NaN;
  const minutos =
    Number.isFinite(inicio) && Number.isFinite(fin)
      ? Math.max(0, Math.round((fin - inicio) / 60000))
      : null;
  const ultimas = ruta.paradas
    .filter((p) => p.resueltaEn)
    .sort((a, b) => String(b.resueltaEn).localeCompare(String(a.resueltaEn)))
    .slice(0, 5);
  return (
    <>
      <Banner
        bien={bien}
        titulo={bien ? t.rutaCompletada : t.rutaConIncidencias}
        ayuda={bien ? t.rutaCompletadaAyuda : t.rutaConIncidenciasAyuda}
      />
      {/* C-FLEX-EXCLUSIVO: el bloque terminó y todo lo demás vuelve a estar disponible. */}
      <View testID="bloque-terminado" style={[tarjeta, { gap: 6 }]}>
        <Text style={{ fontSize: 18, fontWeight: '800', color: TEXTO }}>{t.bloqueTerminado}</Text>
        <Text style={{ color: GRIS }}>{t.yaPuedesConectarte}</Text>
        {ruta.pagoBloque != null ? (
          <View style={{ gap: 2, marginTop: 6 }}>
            <Text style={{ color: GRIS, fontSize: 12, fontWeight: '700' }}>{t.ganasteBloque}</Text>
            <Text testID="pago-cierre" style={{ color: VERDE, fontWeight: '800', fontSize: 26 }}>
              {formatearMonto(ruta.pagoBloque, ruta.moneda ?? 'USD', idioma)}
            </Text>
            <Text style={{ color: GRIS, fontSize: 13 }}>{t.pagaEmpresa(ruta.empresa)}</Text>
          </View>
        ) : null}
      </View>
      <View style={[tarjeta, { gap: 0 }]}>
        <Text style={{ fontSize: 18, fontWeight: '800', color: TEXTO, marginBottom: 6 }}>
          {t.resumen}
        </Text>
        <Fila
          etiqueta={t.paradasTotales}
          valor={String(ruta.resumen?.paradas ?? ruta.paradas.length)}
        />
        {Object.entries(t.resumenCampos).map(([k, texto]) => (
          <Fila
            key={k}
            etiqueta={texto}
            valor={String(ruta.resumen?.[k] ?? 0)}
            color={k === 'entregados' ? VERDE : undefined}
          />
        ))}
        <View style={{ height: 1, backgroundColor: BORDE, marginVertical: 6 }} />
        <Fila etiqueta={t.horaInicio} valor={hora(ruta.iniciadaEn, idioma)} />
        <Fila etiqueta={t.horaFin} valor={hora(ruta.cerradaEn, idioma)} />
        {minutos != null ? (
          <Fila
            etiqueta={t.tiempoTotal}
            valor={t.duracion(Math.floor(minutos / 60), minutos % 60)}
          />
        ) : null}
      </View>
      {ultimas.length ? (
        <View style={[tarjeta, { gap: 0 }]}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: TEXTO, marginBottom: 6 }}>
            {t.ultimasParadas}
          </Text>
          {ultimas.map((p, i) => (
            <View
              key={p.id}
              style={{
                flexDirection: 'row',
                gap: 10,
                alignItems: 'center',
                paddingVertical: 10,
                borderTopWidth: i ? 1 : 0,
                borderTopColor: BORDE,
              }}
            >
              <Listo marcado={p.estado === 'entregada'} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700', color: TEXTO }}>
                  {t.parada} {p.orden} ·{' '}
                  <Text style={{ color: p.estado === 'entregada' ? VERDE : C.acento }}>
                    {t.estadosParada[p.estado] ?? p.estado}
                  </Text>
                </Text>
                <Text style={{ color: GRIS, fontSize: 13 }}>{p.direccion}</Text>
              </View>
              <Text style={{ color: GRIS, fontSize: 13 }}>{horaSola(p.resueltaEn, idioma)}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </>
  );
}

/** Detalle de una parada: paquetes, datos, cliente, entrega con pruebas e incidencias. */
function DetalleParada({
  t,
  idioma,
  ruta,
  parada,
  encolar,
  yo,
  error,
  cola,
  colaLista,
  volver,
  irA,
  abrirPaquete,
  api,
  contacto,
}: {
  t: Textos;
  idioma: Idioma;
  ruta: Ruta;
  parada: Parada;
  api: Api;
  /** C-FLEX-COMPRADOR: el cliente de esta parada tiene la app (chat y llamada sin números). */
  contacto: ContactoParada | null;
  encolar: Encolar;
  yo: Punto | null;
  error: React.ReactNode;
  cola: React.ReactNode;
  colaLista: AccionFlex[];
  volver: () => void;
  irA: (id: string) => void;
  abrirPaquete: (id: string) => void;
}) {
  const [modo, setModo] = useState<'ver' | 'incidencia'>('ver');
  const [pestana, setPestana] = useState<'paquetes' | 'detalles' | 'cliente'>('paquetes');
  const [verChat, setVerChat] = useState(false);
  const nuevosCliente = contacto?.noLeidos ?? 0;
  const primerNombre = (parada.destinatarioNombre ?? '').trim().split(/\s+/)[0] || null;
  const [prueba, setPrueba] = useState<'foto' | 'pin' | 'firma' | 'sinContacto'>('foto');
  const [foto, setFoto] = useState<string | null>(null);
  // C-FLEX-LUGAR: dónde quedó el paquete (las cinco opciones de Amazon Flex).
  const [lugar, setLugar] = useState<keyof typeof t.lugares | null>(null);
  const [firma, setFirma] = useState<string | null>(null);
  const [pidiendoFirma, setPidiendoFirma] = useState(false);
  const [pin, setPin] = useState('');
  const [sinContacto, setSinContacto] = useState(false);
  const [recibio, setRecibio] = useState('');
  // Fase 6: el cobro contra entrega.
  const cobroPendiente = parada.cobro?.estado === 'pendiente' ? parada.cobro : null;
  const [metodo, setMetodo] = useState<MetodoCobro>(
    cobroPendiente?.moneda === 'VES' ? 'pago_movil' : 'efectivo_usd',
  );
  const [montoTexto, setMontoTexto] = useState(
    cobroPendiente ? (cobroPendiente.monto / 100).toFixed(2) : '',
  );
  const [referenciaPago, setReferenciaPago] = useState('');
  const [cedula, setCedula] = useState('');
  const [relacion, setRelacion] = useState<'titular' | 'familiar' | 'vecino' | 'portero'>(
    'titular',
  );
  const [motivo, setMotivo] = useState<(typeof MOTIVOS_INCIDENCIA)[number]>('ausente');
  const [obs, setObs] = useState('');
  const [proxima, setProxima] = useState<(typeof PROXIMAS_ACCIONES)[number]>('reintentar');
  const [aviso, setAviso] = useState('');
  const [hecha, setHecha] = useState<{ en: Date; foto: boolean; firma: boolean } | null>(null);
  // C-FLEX-ESCANEO-PARADA (como Amazon Flex): cada paquete se escanea en la parada antes de entregar.
  const [escaneados, setEscaneados] = useState<Set<string>>(new Set());
  const [escaneandoParada, setEscaneandoParada] = useState(false);
  const [codigoParada, setCodigoParada] = useState('');
  const [avisoEscaneo, setAvisoEscaneo] = useState('');
  const [permisoCamaraParada, pedirPermisoParada] = useCameraPermissions();
  function escaneadoEnParada(texto: string) {
    const id = paqueteDeEscaneo(texto, paquetesActivos(parada));
    if (!id) return setAvisoEscaneo(t.noEsDeParada);
    setAvisoEscaneo('');
    setEscaneados((s) => new Set(s).add(id));
  }
  async function abrirEscanerParada() {
    if (!permisoCamaraParada?.granted && !(await pedirPermisoParada()).granted)
      return setAvisoEscaneo(t.permisoCamara);
    setEscaneandoParada(true);
  }
  const base = `${B}/${ruta.id}/paradas/${parada.id}`;
  // C-FLEX-FOTO-ANTERIOR: la foto de la última entrega en esta puerta, si la hay.
  const [fotoAnterior, setFotoAnterior] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    if (ruta.estado === 'en_curso')
      api
        .verFoto(`${base}/foto-anterior`)
        .then((f) => {
          if (vivo) setFotoAnterior(f);
        })
        .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api, base, ruta.estado]);
  const activos = paquetesActivos(parada);
  const enCamino = parada.paquetes.filter((p) => p.estado === 'en_transito');
  const fallidos = parada.paquetes.filter((p) => p.estado === 'entrega_fallida');
  const exige = (['foto', 'pin', 'firma'] as const).filter((k) => parada.pruebas[k]);
  const i = ruta.paradas.findIndex((p) => p.id === parada.id);
  const previa = i > 0 ? ruta.paradas[i - 1] : undefined;
  const proximaParada = ruta.paradas[i + 1];
  const siguienteId = siguienteDe(ruta)?.id ?? null;
  const distancia = km(yo, coord(parada), t, idioma, ruta.pais);
  const pestanasPrueba = (
    [
      'foto',
      ...(parada.pruebas.pin ? (['pin'] as const) : []),
      ...(parada.pruebas.firma ? (['firma'] as const) : []),
      // Con dinero de por medio nunca se deja sin contacto (el servidor también lo impide).
      ...(parada.pruebas.sinContacto && !cobroPendiente ? (['sinContacto'] as const) : []),
    ] as const
  ).map((id) => ({ id, texto: t.pestanasPrueba[id] }));

  async function tomarFoto() {
    const permiso = await ImagePicker.requestCameraPermissionsAsync();
    if (!permiso.granted) return;
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.5 });
    const a = r.canceled ? null : r.assets[0];
    if (a) {
      // C-FOTO-EVIDENCIA-LIVIANA: la prueba de entrega viaja achicada (1280 px, JPEG 0,6), no en
      // tamaño completo dentro del mensaje.
      const { ancho, alto } = medidasReducidas(a.width, a.height, FOTO_EVIDENCIA.lado);
      const chica = await manipulateAsync(a.uri, [{ resize: { width: ancho, height: alto } }], {
        compress: FOTO_EVIDENCIA.calidad,
        format: SaveFormat.JPEG,
        base64: true,
      }).catch(() => null);
      setFoto(chica?.base64 ? `data:image/jpeg;base64,${chica.base64}` : a.uri);
      setAviso('');
    }
  }
  async function entregar() {
    const sinEscanear = faltanPorEscanear(
      enCamino.map((p) => p.id),
      escaneados,
    );
    if (sinEscanear) {
      setPestana('paquetes');
      setAvisoEscaneo(t.faltaEscanear(sinEscanear));
      return setAviso(t.faltaEscanear(sinEscanear));
    }
    // Las mismas reglas que exige el servidor, para no guardar en el celular una entrega que rechazaría.
    const faltan = pruebasFaltantes(parada.pruebas, {
      foto: Boolean(foto),
      pin: Boolean(pin),
      firma: Boolean(firma),
      sinContacto,
    });
    if (faltan.length)
      return setAviso(`${t.falta}: ${faltan.map((k) => t.pruebas[k]).join(', ')}.`);
    const cobro = cobroPendiente ? cobroDelFormulario() : null;
    if (cobroPendiente) {
      if (!cobro) return;
      if (!recibio.trim()) return setAviso(`${t.falta}: ${t.quienPaga}.`);
      // C-CASILLA-CON-SU-TIPO: quien recibe lleva nombre sin números ni @, y su documento, la regla del país.
      const malRecibe = errorCasilla('nombre', recibio, { idioma });
      if (malRecibe) return setAviso(malRecibe);
      if (cedula.replace(/[\s.-]/g, '').length < 7) return setAviso(t.faltaCedula);
      const malCedula = errorCasilla('documento', cedula, { idioma, pais: ruta.pais });
      if (malCedula) return setAviso(malCedula);
    }
    if (!lugar) return setAviso(t.faltaLugar);
    setAviso('');
    const p = await ubicacion();
    // C-FLEX-GEOCERCA: como Amazon Flex, avisa antes de intentar si está lejos de la dirección.
    if (p && parada.lat != null && parada.lng != null) {
      const metros = Math.round(distanciaKm(p, { lat: parada.lat, lng: parada.lng }) * 1000);
      if (metros > RADIO_ENTREGA_M)
        return setAviso(t.fueraDeArea(textoDistanciaCorta(metros, idioma, ruta.pais)));
    }
    await encolar({
      tipo: 'entrega',
      rutaId: ruta.id,
      paradaId: parada.id,
      ruta: `${base}/entregar`,
      cuerpo: {
        sinContacto,
        recibio,
        lugar,
        ...(pin ? { pin } : {}),
        ...(cobro ? { cobro, recibioDocumento: cedula.trim(), recibioRelacion: relacion } : {}),
        ...(p ?? {}),
      },
      adjuntos: { ...(foto ? { foto } : {}), ...(firma ? { firma } : {}) },
    });
    setHecha({ en: new Date(), foto: Boolean(foto), firma: Boolean(firma) });
    setModo('ver');
  }
  /** El cobro escrito, con las mismas reglas que el servidor (o null y el aviso de qué falta). */
  function cobroDelFormulario() {
    if (!cobroPendiente) return null;
    const monto = Math.round(Number(montoTexto.replace(',', '.')) * 100);
    const moneda =
      metodo === 'punto_venta'
        ? cobroPendiente.moneda
        : metodo === 'efectivo_usd' || metodo === 'zelle'
          ? 'USD'
          : 'VES';
    if (!Number.isFinite(monto) || monto <= 0) {
      setAviso(t.errorCobro.monto_incompleto);
      return null;
    }
    const c = { metodo, monto, moneda: moneda as 'USD' | 'VES', referencia: referenciaPago.trim() };
    const v = validarCobro(cobroPendiente, c);
    if (!v.ok) {
      setAviso(t.errorCobro[v.error]);
      return null;
    }
    return c;
  }
  async function incidencia() {
    const p = await ubicacion();
    await encolar({
      tipo: 'incidencia',
      rutaId: ruta.id,
      paradaId: parada.id,
      ruta: `${base}/incidencia`,
      cuerpo: { motivo, observaciones: obs, proximaAccion: proxima, ...(p ?? {}) },
      adjuntos: foto ? { foto } : undefined,
    });
    setModo('ver');
  }

  // ───── Entrega hecha: «completada» solo cuando el servidor la confirmó ─────
  if (hecha) {
    const pendiente = colaLista.find((a) => a.tipo === 'entrega' && a.paradaId === parada.id);
    const confirmada = !pendiente && parada.estado === 'entregada';
    const otra =
      ruta.paradas.find((p) => p.id !== parada.id && ['pendiente', 'llegada'].includes(p.estado)) ??
      null;
    const entregados = activos.filter((p) => p.estado === 'entregado').length;
    return (
      <View style={{ padding: 16, gap: 12 }}>
        <Atras texto={t.volverRuta} alTocar={volver} />
        {error}
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 8 }}>
          <Listo marcado={confirmada} tamano={64} />
          <Text
            style={{ fontSize: 22, fontWeight: '800', color: TEXTO, textAlign: 'center' }}
            accessibilityRole="header"
          >
            {confirmada
              ? t.entregaCompleta
              : pendiente?.estado === 'error'
                ? t.errorSync
                : t.entregaGuardada}
          </Text>
          {pendiente?.estado === 'pendiente' ? (
            <Text style={{ color: GRIS, textAlign: 'center' }}>{t.entregaGuardadaAyuda}</Text>
          ) : null}
          {pendiente?.estado === 'error' && pendiente.error ? (
            <Text style={{ color: C.acento, textAlign: 'center' }}>{pendiente.error}</Text>
          ) : null}
          <Text style={{ fontWeight: '800', color: TEXTO }}>{nombreParada(parada)}</Text>
          {parada.destinatarioNombre ? (
            <Text style={{ color: GRIS, textAlign: 'center' }}>{parada.direccion}</Text>
          ) : null}
        </View>
        <View style={[tarjeta, { gap: 0, backgroundColor: confirmada ? '#F1F8F3' : '#FFFFFF' }]}>
          <Fila
            etiqueta={t.hora}
            valor={hecha.en.toLocaleTimeString(idioma === 'en' ? 'en-US' : 'es-US', {
              timeStyle: 'short',
            })}
          />
          {hecha.foto ? <Fila etiqueta={t.fotoGuardada} valor="✓" color={VERDE} /> : null}
          {hecha.firma ? <Fila etiqueta={t.firmaGuardada} valor="✓" color={VERDE} /> : null}
          <Fila
            etiqueta={t.paradaDe(i + 1, ruta.paradas.length)}
            valor={t.paquetesEntregados(entregados)}
            color={entregados ? VERDE : undefined}
          />
        </View>
        {cola}
        {pendiente?.estado === 'error' ? (
          <Boton texto={t.volverRuta} secundario alTocar={() => setHecha(null)} />
        ) : otra ? (
          <Boton texto={t.siguienteParadaBoton} alTocar={() => irA(otra.id)} />
        ) : (
          <Boton logistica texto={t.volverRuta} alTocar={volver} />
        )}
      </View>
    );
  }

  const flecha = (destino: Parada | undefined, texto: string, signo: string) => (
    <Pressable
      onPress={() => destino && irA(destino.id)}
      disabled={!destino}
      accessibilityRole="button"
      accessibilityLabel={texto}
      accessibilityState={{ disabled: !destino }}
      style={{
        width: 40,
        height: 40,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: BORDE,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: destino ? 1 : 0.35,
      }}
    >
      <Text style={{ fontSize: 22, fontWeight: '700', color: TEXTO, marginTop: -2 }}>{signo}</Text>
    </Pressable>
  );

  return (
    <View style={{ padding: 16, gap: 12 }}>
      <Atras texto={t.volverRuta} alTocar={volver} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        {flecha(previa, t.paradaAnterior, '‹')}
        <Text style={{ fontWeight: '800', fontSize: 16, color: TEXTO }}>
          {t.paradaDe(i + 1, ruta.paradas.length)}
        </Text>
        {flecha(proximaParada, t.paradaSiguiente, '›')}
      </View>
      <View style={[tarjeta, { flexDirection: 'row', gap: 12, alignItems: 'center' }]}>
        <Numero n={parada.orden} tono={tonoParada(parada, siguienteId)} tamano={40} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontWeight: '800', fontSize: 17, color: TEXTO }}>
            {nombreParada(parada)}
          </Text>
          {parada.destinatarioNombre ? (
            <Text style={{ color: GRIS }}>{parada.direccion}</Text>
          ) : null}
          <Text style={{ color: parada.estado === 'fallida' ? C.acento : GRIS, fontSize: 13 }}>
            {t.estadosParada[parada.estado] ?? parada.estado}
          </Text>
        </View>
        {distancia ? <Text style={{ color: GRIS, fontSize: 12 }}>{distancia}</Text> : null}
      </View>
      {error}
      {cola}
      {parada.entrega === 'encuentro' && parada.puntoEncuentro ? (
        // C-FLEX-ENCUENTRO: se entrega en un punto de la vía; quien recibe espera ahí.
        <View
          testID="parada-encuentro"
          style={[tarjeta, { gap: 4, borderColor: C.logisticaAccion, backgroundColor: RESALTE }]}
        >
          <Text style={{ color: C.logisticaAccion, fontWeight: '800' }}>{t.encuentro}</Text>
          <Text style={{ fontWeight: '800', fontSize: 17 }}>{parada.puntoEncuentro}</Text>
          <Text style={{ color: GRIS }}>{t.encuentroAyuda}</Text>
        </View>
      ) : null}
      <Pestanas
        opciones={[
          { id: 'paquetes', texto: `${t.pestanasParada.paquetes} (${activos.length})` },
          { id: 'detalles', texto: t.pestanasParada.detalles },
          {
            id: 'cliente',
            texto:
              nuevosCliente > 0
                ? `${t.pestanasParada.cliente} (${nuevosCliente})`
                : t.pestanasParada.cliente,
          },
        ]}
        activa={pestana}
        alCambiar={setPestana}
      />
      {pestana === 'paquetes' && enCamino.length ? (
        <View style={{ gap: 8 }} testID="escaneo-parada">
          <Text style={{ fontWeight: '800', color: TEXTO }}>
            {t.escaneadosDe(
              enCamino.length -
                faltanPorEscanear(
                  enCamino.map((p) => p.id),
                  escaneados,
                ),
              enCamino.length,
            )}
          </Text>
          {avisoEscaneo ? (
            <Text style={e.error} accessibilityRole="alert">
              {avisoEscaneo}
            </Text>
          ) : null}
          {faltanPorEscanear(
            enCamino.map((p) => p.id),
            escaneados,
          ) ? (
            <>
              <Boton texto={t.escanearParada} logistica alTocar={() => void abrirEscanerParada()} />
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <TextInput
                  placeholderTextColor={COLOR_TEXTO_DE_FONDO}
                  value={codigoParada}
                  onChangeText={setCodigoParada}
                  placeholder={t.escribirCodigo}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  returnKeyType="done"
                  onSubmitEditing={() => {
                    if (codigoParada.trim()) escaneadoEnParada(codigoParada.trim());
                    setCodigoParada('');
                  }}
                  style={[e.input, { flex: 1 }]}
                  accessibilityLabel={t.escribirCodigo}
                />
                <Pressable
                  onPress={() => {
                    if (codigoParada.trim()) escaneadoEnParada(codigoParada.trim());
                    setCodigoParada('');
                  }}
                  style={{ padding: 14, backgroundColor: C.logisticaAccion, borderRadius: 12 }}
                  accessibilityRole="button"
                  accessibilityLabel={t.agregar}
                >
                  <Text style={{ color: C.logisticaTexto, fontWeight: '800' }}>{t.agregar}</Text>
                </Pressable>
              </View>
            </>
          ) : null}
          <Modal
            colorBarra="#101010"
            presentationStyle="pageSheet"
            visible={escaneandoParada}
            animationType="slide"
            onRequestClose={() => setEscaneandoParada(false)}
          >
            <View style={{ flex: 1, backgroundColor: '#101010' }}>
              <CameraView
                style={{ flex: 1 }}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128'] }}
                onBarcodeScanned={({ data }) => {
                  setEscaneandoParada(false);
                  escaneadoEnParada(data);
                }}
              />
              <View style={{ padding: 16 }}>
                <Boton
                  texto={t.cancelar}
                  secundario
                  oscuro
                  alTocar={() => setEscaneandoParada(false)}
                />
              </View>
            </View>
          </Modal>
        </View>
      ) : null}
      {pestana === 'paquetes' ? (
        <View style={[tarjeta, { paddingVertical: 4 }]}>
          {activos.map((p, n) => (
            <Pressable
              key={p.id}
              onPress={() => abrirPaquete(p.id)}
              accessibilityRole="button"
              accessibilityLabel={`${t.detallesPaquete} ${p.codigoSeguimiento}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                paddingVertical: 10,
                borderTopWidth: n ? 1 : 0,
                borderTopColor: BORDE,
              }}
            >
              <Caja />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontWeight: '800', color: TEXTO }}>{p.codigoSeguimiento}</Text>
                {p.descripcion ? (
                  <Text style={{ color: GRIS, fontSize: 13 }}>{p.descripcion}</Text>
                ) : null}
              </View>
              <Pastilla
                texto={t.estadosPaquete[p.estado] ?? p.estado}
                tono={tonoPaquete(p.estado)}
              />
              <Listo marcado={p.estado === 'entregado' || escaneados.has(p.id)} />
            </Pressable>
          ))}
        </View>
      ) : null}
      {pestana === 'detalles' ? (
        <View style={[tarjeta, { gap: 0 }]}>
          <Dato etiqueta={t.direccion} valor={parada.direccion} />
          {fotoAnterior ? (
            <View style={{ gap: 4 }} testID="foto-anterior">
              <Text style={{ color: GRIS, fontWeight: '700' }}>{t.fotoAnterior}</Text>
              <Image
                source={{ uri: fotoAnterior }}
                style={{ width: 140, height: 180, borderRadius: 10 }}
                resizeMode="cover"
                accessibilityLabel={t.fotoAnterior}
              />
            </View>
          ) : null}
          {parada.instrucciones ? (
            <Dato etiqueta={t.instrucciones} valor={parada.instrucciones} />
          ) : null}
          {parada.ventanaDesde ? (
            <Dato
              etiqueta={t.ventana}
              valor={`${hora(parada.ventanaDesde, idioma)} – ${hora(parada.ventanaHasta, idioma)}`}
            />
          ) : null}
          {parada.referenciaExterna ? (
            <Dato etiqueta={t.referencia} valor={parada.referenciaExterna} />
          ) : null}
          {parada.sinCoordenadas ? (
            <Text style={{ color: C.acento, paddingVertical: 8 }}>{t.sinCoordenadas}</Text>
          ) : null}
          <Boton
            texto={t.navegar}
            secundario
            alTocar={() => navegar(parada.lat, parada.lng, parada.direccion, t)}
          />
        </View>
      ) : null}
      {nuevosCliente > 0 && pestana !== 'cliente' ? (
        <Pressable
          testID="parada-cliente-escribio"
          accessibilityRole="button"
          onPress={() => {
            setPestana('cliente');
            setVerChat(true);
          }}
          style={[tarjeta, { borderColor: C.logisticaAccion, backgroundColor: RESALTE }]}
        >
          <Text style={{ color: C.logistica, fontWeight: '800' }}>{t.clienteEscribio}</Text>
        </Pressable>
      ) : null}
      {pestana === 'cliente' ? (
        <View style={[tarjeta, { gap: 8 }]}>
          {parada.destinatarioNombre ? (
            <Dato etiqueta={t.recibe} valor={parada.destinatarioNombre} />
          ) : null}
          {/* C-FLEX-COMPRADOR: el cliente tiene la app Divoox: mensajes y llamada sin números. */}
          {contacto ? (
            <View testID="parada-contacto-app" style={{ gap: 8 }}>
              <TarjetaChatViaje
                idioma={idioma}
                sinLeer={nuevosCliente}
                ultimo={null}
                abierto={verChat}
                alTocar={() => setVerChat((x) => !x)}
              />
              {verChat ? (
                <ChatPedido
                  pedidoId={parada.id}
                  ruta={`/datos/v1/flex/comprador/conductor/paradas/${parada.id}`}
                  titulo={t.chatCliente}
                  cerrado={t.chatClienteCerrado}
                  nombreOtro={primerNombre ?? undefined}
                />
              ) : null}
              {/* Solo el botón de llamar: la llamada que entra la atiende `MiRuta` en toda la ruta. */}
              <LlamadaPorApp
                viajeId={parada.id}
                ruta={`/datos/v1/flex/comprador/conductor/paradas/${parada.id}/llamada-app`}
                llamada={{ ...contacto.llamada, entrante: null }}
                soy="conductor"
                quienOtro={t.tuCliente}
                nombreOtro={primerNombre}
                idioma={idioma}
              />
            </View>
          ) : null}
          {parada.destinatarioTelefono ? (
            <Boton
              texto={t.llamar}
              secundario
              alTocar={() => void Linking.openURL(`tel:${parada.destinatarioTelefono}`)}
            />
          ) : null}
          {!parada.destinatarioNombre && !parada.destinatarioTelefono ? (
            <Text style={{ color: GRIS }}>{t.sinDatosCliente}</Text>
          ) : null}
        </View>
      ) : null}
      {modo === 'ver' && enCamino.length ? (
        <>
          {/* C-FLEX-COMO-LLEGAR (como «Navigate» de Amazon Flex): a la vista en cada parada, sin
              tener que abrir «Detalles». Abre la app de mapas que elija el conductor. */}
          {parada.estado === 'pendiente' && !parada.sinCoordenadas ? (
            <Boton
              texto={t.comoLlegar}
              logistica
              alTocar={() => navegar(parada.lat, parada.lng, parada.direccion, t)}
            />
          ) : null}
          {parada.estado === 'pendiente' ? (
            // C-PASOS-DESLIZANDO: «Ya estacioné» se desliza (un toque no lo marca).
            <AccionFija testID="accion-fija-flex-llegue">
              <Deslizar
                texto={t.deslizarLlegue}
                confirmar={t.confirmarLlegue}
                testID="flex-llegue-parada"
                alTerminar={() =>
                  ubicacion().then((q) =>
                    encolar({
                      tipo: 'llegada',
                      rutaId: ruta.id,
                      paradaId: parada.id,
                      ruta: `${base}/llegada`,
                      cuerpo: q ?? {},
                    }),
                  )
                }
              />
            </AccionFija>
          ) : null}
          <View style={[tarjeta, { gap: 10 }]}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: TEXTO }}>
              {t.confirmarEntrega}
            </Text>
            {exige.length ? (
              <Text style={{ color: GRIS }}>
                {t.exige}: {exige.map((k) => t.pruebas[k]).join(', ')}
              </Text>
            ) : null}
            {pestanasPrueba.length > 1 ? (
              <Pestanas opciones={pestanasPrueba} activa={prueba} alCambiar={setPrueba} />
            ) : null}
            {prueba === 'foto' ? (
              <View style={{ gap: 6 }}>
                <Pressable
                  onPress={() => void tomarFoto()}
                  accessibilityRole="button"
                  accessibilityLabel={foto ? t.tomarOtra : t.tomarFoto}
                  style={{
                    height: 190,
                    borderRadius: 14,
                    overflow: 'hidden',
                    backgroundColor: SUAVE,
                    borderWidth: 1,
                    borderColor: BORDE,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {foto ? (
                    <Image
                      source={{ uri: foto }}
                      style={StyleSheet.absoluteFill}
                      resizeMode="cover"
                      accessibilityIgnoresInvertColors
                    />
                  ) : (
                    <Text style={{ color: GRIS, paddingHorizontal: 24, textAlign: 'center' }}>
                      {t.fotoAyuda}
                    </Text>
                  )}
                  <View
                    style={{
                      position: 'absolute',
                      right: 12,
                      bottom: 12,
                      width: 48,
                      height: 48,
                      borderRadius: 24,
                      backgroundColor: 'rgba(16,16,16,0.85)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Camara />
                  </View>
                </Pressable>
                {foto ? (
                  <>
                    <Text style={{ color: VERDE, fontWeight: '700' }}>{t.fotoLista}</Text>
                    <Text style={{ color: GRIS }}>{t.fotoConsejo}</Text>
                  </>
                ) : null}
              </View>
            ) : null}
            {prueba === 'pin' ? (
              sinContacto ? (
                <Text style={{ color: GRIS }}>{t.sinContactoAyuda}</Text>
              ) : (
                <View style={{ gap: 6 }}>
                  <Text style={{ color: GRIS }}>{t.pinAyuda}</Text>
                  <TextInput
                    placeholderTextColor={COLOR_TEXTO_DE_FONDO}
                    value={pin}
                    onChangeText={(x) => setPin(x.replace(/\D/g, '').slice(0, 4))}
                    keyboardType="number-pad"
                    placeholder="0000"
                    style={[e.input, { fontSize: 22, letterSpacing: 8, textAlign: 'center' }]}
                    accessibilityLabel={t.pin}
                  />
                </View>
              )
            ) : null}
            {prueba === 'firma' ? (
              sinContacto ? (
                <Text style={{ color: GRIS }}>{t.sinContactoAyuda}</Text>
              ) : pidiendoFirma ? (
                <Firma
                  textos={t}
                  alGuardar={(d) => {
                    setFirma(d);
                    setPidiendoFirma(false);
                    // C-FLEX-AVISO-AL-DAR: con la prueba dada, el aviso de lo que faltaba se borra.
                    setAviso('');
                  }}
                />
              ) : (
                <Boton
                  texto={firma ? t.firmaLista : t.firmar}
                  secundario={!firma}
                  // Lo que ya está hecho va en verde, nunca en rojo (regla de Richard).
                  exito={Boolean(firma)}
                  alTocar={() => setPidiendoFirma(true)}
                />
              )
            ) : null}
            {prueba === 'sinContacto' ? (
              <View style={{ gap: 6 }}>
                <Pressable
                  onPress={() => setSinContacto(!sinContacto)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: sinContacto }}
                  style={{ flexDirection: 'row', gap: 8 }}
                >
                  <Marca marcada={sinContacto} cuadrada />
                  <Text style={{ flex: 1 }}>{t.sinContacto}</Text>
                </Pressable>
                <Text style={{ color: GRIS, fontSize: 13 }}>{t.sinContactoAyuda}</Text>
              </View>
            ) : null}
            <TextInput
              {...tecladoDe('nombre')}
              placeholderTextColor={COLOR_TEXTO_DE_FONDO}
              value={recibio}
              onChangeText={setRecibio}
              placeholder={cobroPendiente ? t.quienPaga : t.quienRecibio}
              style={e.input}
              accessibilityLabel={cobroPendiente ? t.quienPaga : t.quienRecibio}
            />
            {cobroPendiente ? (
              <View style={{ gap: 8 }} testID="cobro-entrega">
                <Text style={{ fontSize: 18, fontWeight: '800', color: TEXTO }}>{t.cobrar}</Text>
                {/* C-PRECIO-PROTAGONISTA: cuánto cobra en la entrega, grande, en negrita y en el
                    verde de «hecho» que se lee sobre el fondo oscuro de logística. */}
                <MontoEnMano
                  testID="cobro-entrega-monto"
                  monto={{
                    monto: cobroPendiente.monto,
                    moneda: cobroPendiente.moneda,
                    local: null,
                    sinTasa: false,
                  }}
                  idioma={idioma === 'en' ? 'en' : 'es'}
                  quien="conductor"
                  color={VERDE}
                  tamano="grande"
                />
                <Text style={{ color: GRIS, fontSize: 13 }}>{t.cobrarAyuda}</Text>
                <Text style={{ fontWeight: '800' }}>{t.metodoCobro}</Text>
                {METODOS_COBRO.map((m) => (
                  <Pressable
                    key={m}
                    onPress={() => setMetodo(m)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: metodo === m }}
                    style={{ flexDirection: 'row', gap: 8 }}
                  >
                    <Marca marcada={metodo === m} />
                    <Text style={{ flexShrink: 1 }}>{t.metodosCobro[m]}</Text>
                  </Pressable>
                ))}
                <Text style={{ fontWeight: '800' }}>{t.montoCobrado}</Text>
                <TextInput
                  placeholderTextColor={COLOR_TEXTO_DE_FONDO}
                  value={montoTexto}
                  onChangeText={setMontoTexto}
                  placeholder={t.montoCobrado}
                  keyboardType="decimal-pad"
                  style={e.input}
                  accessibilityLabel={t.montoCobrado}
                />
                {(METODOS_CON_REFERENCIA as readonly string[]).includes(metodo) ? (
                  <TextInput
                    placeholderTextColor={COLOR_TEXTO_DE_FONDO}
                    value={referenciaPago}
                    onChangeText={setReferenciaPago}
                    placeholder={t.referenciaPago}
                    keyboardType="number-pad"
                    style={e.input}
                    accessibilityLabel={t.referenciaPago}
                  />
                ) : null}
                <Text style={{ fontWeight: '800' }}>{t.cedulaRecibe}</Text>
                <TextInput
                  {...tecladoDe('documento')}
                  placeholderTextColor={COLOR_TEXTO_DE_FONDO}
                  value={cedula}
                  onChangeText={setCedula}
                  placeholder="V-12345678"
                  style={e.input}
                  accessibilityLabel={t.cedulaRecibe}
                />
                <Text style={{ fontWeight: '800' }}>{t.relacionRecibe}</Text>
                {(['titular', 'familiar', 'vecino', 'portero'] as const).map((r) => (
                  <Pressable
                    key={r}
                    onPress={() => setRelacion(r)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: relacion === r }}
                    style={{ flexDirection: 'row', gap: 8 }}
                  >
                    <Marca marcada={relacion === r} />
                    <Text style={{ flexShrink: 1 }}>{t.relaciones[r]}</Text>
                  </Pressable>
                ))}
              </View>
            ) : parada.cobro?.estado === 'cobrado' ? (
              <Text style={{ color: VERDE, fontWeight: '700' }}>{t.cobrado}</Text>
            ) : null}
            {aviso ? (
              <Text style={e.error} accessibilityRole="alert">
                {aviso}
              </Text>
            ) : null}
            <View style={{ gap: 8 }} testID="donde-lo-dejaste">
              <Text style={{ fontWeight: '800', color: TEXTO }}>{t.dondeLoDejaste}</Text>
              {(Object.keys(t.lugares) as (keyof typeof t.lugares)[]).map((k) => (
                <Pressable
                  key={k}
                  onPress={() => {
                    setLugar(k);
                    // Elegido el lugar, el aviso de «elige dónde lo dejaste» ya no aplica.
                    if (aviso === t.faltaLugar) setAviso('');
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: lugar === k }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    paddingVertical: 10,
                    borderBottomWidth: 1,
                    borderColor: BORDE,
                  }}
                >
                  <View
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 11,
                      borderWidth: 2,
                      borderColor: lugar === k ? C.logistica : '#6B7078',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {lugar === k ? (
                      <View
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: 5,
                          backgroundColor: C.logistica,
                        }}
                      />
                    ) : null}
                  </View>
                  <Text style={{ color: TEXTO, fontSize: 15, flexShrink: 1 }}>{t.lugares[k]}</Text>
                </Pressable>
              ))}
            </View>
            {/* C-BOTON-SOBRE-BARRA: una sola acción fija; antes de estacionar es «Ya estacioné». */}
            {parada.estado === 'pendiente' ? (
              <Deslizar
                texto={t.deslizarFinalizar}
                confirmar={t.confirmarFinalizar}
                alTerminar={() => void entregar()}
              />
            ) : (
              <AccionFija testID="accion-fija-flex-finalizar">
                <Deslizar
                  texto={t.deslizarFinalizar}
                  confirmar={t.confirmarFinalizar}
                  alTerminar={() => void entregar()}
                />
              </AccionFija>
            )}
            <Boton
              texto={t.registrarIncidenciaBoton}
              secundario
              alTocar={() => setModo('incidencia')}
            />
          </View>
        </>
      ) : null}
      {modo === 'ver' && fallidos.length
        ? fallidos.map((p) => (
            <Boton
              key={p.id}
              texto={`${t.reintentar} · ${p.codigoSeguimiento}`}
              secundario
              alTocar={() =>
                void encolar({
                  tipo: 'reintento',
                  rutaId: ruta.id,
                  paqueteId: p.id,
                  ruta: `${B}/${ruta.id}/paquetes/${p.id}/reintentar`,
                  cuerpo: {},
                })
              }
            />
          ))
        : null}
      {modo === 'incidencia' ? (
        <View style={[tarjeta, { gap: 10 }]}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: TEXTO }}>
            {t.registrarIncidenciaBoton}
          </Text>
          <Text style={{ fontWeight: '800' }}>{t.motivo}</Text>
          {MOTIVOS_INCIDENCIA.map((m) => (
            <Pressable
              key={m}
              onPress={() => setMotivo(m)}
              accessibilityRole="radio"
              accessibilityState={{ checked: motivo === m }}
              style={{ flexDirection: 'row', gap: 8 }}
            >
              <Marca marcada={motivo === m} />
              <Text style={{ flexShrink: 1 }}>{t.motivos[m]}</Text>
            </Pressable>
          ))}
          <TextInput
            placeholderTextColor={COLOR_TEXTO_DE_FONDO}
            value={obs}
            onChangeText={setObs}
            placeholder={t.observaciones}
            style={e.input}
            multiline
            accessibilityLabel={t.observaciones}
          />
          <Boton
            texto={foto ? t.fotoLista : t.fotoOpcional}
            secundario
            alTocar={() => void tomarFoto()}
          />
          <Text style={{ fontWeight: '800' }}>{t.proxima}</Text>
          {PROXIMAS_ACCIONES.filter(
            (a) => a !== 'reintentar' || parada.pruebas.reintentoEnRuta,
          ).map((a) => (
            <Pressable
              key={a}
              onPress={() => setProxima(a)}
              accessibilityRole="radio"
              accessibilityState={{ checked: proxima === a }}
              style={{ flexDirection: 'row', gap: 8 }}
            >
              <Marca marcada={proxima === a} />
              <Text style={{ flexShrink: 1 }}>{t.acciones[a]}</Text>
            </Pressable>
          ))}
          <Boton texto={t.registrarIncidencia} alTocar={() => void incidencia()} />
          <Atras texto={t.confirmarEntrega} alTocar={() => setModo('ver')} />
        </View>
      ) : null}
    </View>
  );
}

/** Casilla o círculo de selección dibujados (sin emojis ni símbolos: candado C-SIN-EMOJIS). */
function Marca({ marcada, cuadrada }: { marcada: boolean; cuadrada?: boolean }) {
  return (
    <View
      style={{
        width: 20,
        height: 20,
        borderRadius: cuadrada ? 4 : 10,
        borderWidth: 2,
        borderColor: marcada ? C.logistica : '#6B7078',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {marcada ? (
        <View
          style={{
            width: 10,
            height: 10,
            borderRadius: cuadrada ? 2 : 5,
            backgroundColor: C.logistica,
          }}
        />
      ) : null}
    </View>
  );
}

/**
 * C-COLOR-LOGISTICA: «Mi ruta» lleva arriba la franja de Divoox Flex en el color de logística, para
 * reconocer de un vistazo una captura de logística frente a una de comida.
 */
/**
 * C-FLEX-EXCLUSIVO (Richard, 16 nov 2026): mientras dura un bloque de Flex, una banda fija dice que
 * todo lo demás está desconectado, y cuánto falta para que termine el bloque.
 */
export function BandaBloque({
  idioma,
  bloque,
}: {
  idioma: Idioma;
  bloque: { estado: string; bloqueDesde?: string | null; bloqueHasta: string | null };
}) {
  const t = enIdioma(TEXTOS_RUTA, idioma);
  const porEmpezar = ['asignada', 'ofrecida'].includes(bloque.estado);
  // La hora de ahora se lee en el reloj (cada 30 s), nunca al dibujar.
  const [ahora, setAhora] = useState<number | null>(null);
  useEffect(() => {
    const marcar = () => setAhora(Date.now());
    const primero = setTimeout(marcar, 0);
    const reloj = setInterval(marcar, 30_000);
    return () => {
      clearTimeout(primero);
      clearInterval(reloj);
    };
  }, []);
  const fin = bloque.bloqueHasta ? fecha(bloque.bloqueHasta).getTime() : NaN;
  const quedan = Number.isFinite(fin) && ahora != null ? Math.round((fin - ahora) / 60000) : null;
  // C-SERVICIOS-CONECTADOS (pantalla 03 de DRIVER.md): arriba, en el azul de logística, la etiqueta
  // «Modo bloque · Flex», el horario y cuánto queda; debajo, la tarjeta blanca con el candado.
  return (
    <View
      testID="banda-bloque"
      accessibilityRole="summary"
      style={{ backgroundColor: C.logistica, paddingHorizontal: 16, paddingBottom: 16, gap: 10 }}
    >
      <View
        style={{
          alignSelf: 'flex-start',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingHorizontal: 12,
          paddingVertical: 6,
          borderRadius: 999,
          backgroundColor: 'rgba(255,255,255,0.12)',
        }}
      >
        <Icono nombre="cube-outline" tamano={16} color="#FFFFFF" />
        <Text
          style={{
            color: '#FFFFFF',
            fontWeight: '800',
            fontSize: 12,
            letterSpacing: 1.2,
            flexShrink: 1,
          }}
        >
          {t.modoBloqueEtiqueta.toUpperCase()}
        </Text>
      </View>
      {bloque.bloqueDesde && bloque.bloqueHasta ? (
        <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 24, lineHeight: 30 }}>
          {t.bloqueDe(horaSola(bloque.bloqueDesde, idioma), horaSola(bloque.bloqueHasta, idioma))}
        </Text>
      ) : null}
      {quedan != null && !porEmpezar ? (
        <Text style={{ color: '#D5E3EC', fontSize: 14 }}>
          {quedan > 0
            ? `${t.bloqueQuedan(t.duracion(Math.floor(quedan / 60), quedan % 60))} · ${t.bloqueTermina(horaSola(bloque.bloqueHasta, idioma))}`
            : t.bloqueVencido}
        </Text>
      ) : null}
      <View
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: 16,
          padding: 14,
          flexDirection: 'row',
          gap: 12,
          alignItems: 'center',
        }}
      >
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            backgroundColor: C.logisticaSuave,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icono nombre="lock-closed-outline" tamano={20} color={C.logistica} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: '#101010', fontWeight: '800', fontSize: 15, lineHeight: 20 }}>
            {porEmpezar ? t.modoBloqueAsignadoTitulo : t.modoBloqueTitulo}
          </Text>
          <Text style={{ color: '#666B73', fontSize: 13, lineHeight: 18 }}>
            {porEmpezar ? t.modoBloqueAsignadoTexto : t.modoBloqueTexto}
          </Text>
        </View>
      </View>
    </View>
  );
}

export function MiRuta({
  alSeguridad,
  alVolver,
  bloque,
  bloqueados,
  ...props
}: Parameters<typeof MiRutaContenido>[0] & {
  /** C-FLEX-EXCLUSIVO: el bloque en curso (la banda «todo lo demás está desconectado»). */
  bloque?: { estado: string; bloqueDesde?: string | null; bloqueHasta: string | null } | null;
  /** C-SERVICIOS-CONECTADOS: los servicios al momento bloqueados, con candado, al pie del bloque. */
  bloqueados?: ReactNode;
  /** C-SEGURIDAD-A-LA-VISTA: «Ayuda de emergencia» siempre a la vista, como Amazon Flex. */
  alSeguridad?: () => void;
  /** C-FLEX-PANTALLA-COMPLETA: sin la cabecera del logo, la franja lleva la flecha para salir. */
  alVolver?: () => void;
}) {
  const t = enIdioma(TEXTOS_RUTA, props.idioma);
  // C-FLEX-COMPRADOR: el chat y la llamada de las paradas cuyo cliente tiene la app. Solo lee (cada
  // 10 s); sin rutas activas el servidor responde vacío.
  const [contacto, setContacto] = useState<ContactoRuta>({});
  const { api } = props;
  const leerContacto = useCallback(async () => {
    try {
      const r = await api.pedir<{ paradas: ContactoRuta }>(
        'GET',
        '/datos/v1/flex/comprador/conductor/contacto',
      );
      setContacto(r.paradas);
    } catch {
      return false;
    }
  }, [api]);
  useSondeo(leerContacto, 10_000);
  // C-LLAMADA-WEB: montada mientras se pueda llamar, no solo mientras suena. Al contestar, el servidor deja
  // de decir que suena: si se quitara ahí, la siguiente lectura cortaría la llamada.
  const entrantes = Object.entries(contacto).filter(([, c]) => c.llamada.disponible);
  return (
    <View style={{ flex: 1, backgroundColor: FONDO }}>
      <View
        testID="franja-logistica"
        style={{
          backgroundColor: C.logistica,
          paddingVertical: 8,
          paddingHorizontal: 16,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 }}>
          {alVolver ? (
            <Pressable
              onPress={alVolver}
              accessibilityRole="button"
              accessibilityLabel={props.idioma === 'en' ? 'Back' : 'Volver'}
              hitSlop={12}
              testID="flex-volver"
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 22 }}>‹</Text>
            </Pressable>
          ) : null}
          <Text style={{ color: '#FFFFFF', fontWeight: '800', letterSpacing: 0.5, flexShrink: 1 }}>
            DIVOOX FLEX
          </Text>
        </View>
        {alSeguridad ? (
          <Pressable
            onPress={alSeguridad}
            accessibilityRole="button"
            testID="ayuda-emergencia"
            style={{
              paddingVertical: 4,
              paddingHorizontal: 10,
              borderRadius: 999,
              backgroundColor: '#fff',
              flexShrink: 1,
            }}
          >
            <Text style={{ color: C.primario, fontWeight: '800', fontSize: 12 }}>
              {props.idioma === 'en' ? 'Emergency help' : 'Ayuda de emergencia'}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {bloque ? <BandaBloque idioma={props.idioma} bloque={bloque} /> : null}
      <MiRutaContenido {...props} contacto={contacto} />
      {/* La llamada que entra suena en cualquier pantalla de la ruta (como la del viaje). */}
      {entrantes.map(([paradaId, c]) => (
        <LlamadaPorApp
          key={paradaId}
          viajeId={paradaId}
          ruta={`/datos/v1/flex/comprador/conductor/paradas/${paradaId}/llamada-app`}
          llamada={c.llamada}
          soy="conductor"
          quienOtro={t.tuCliente}
          idioma={props.idioma}
          soloEntrante
          alCambiar={() => void leerContacto()}
        />
      ))}
      {bloque && bloqueados ? <View style={{ paddingHorizontal: 16 }}>{bloqueados}</View> : null}
    </View>
  );
}

/** Hora local corta de una fecha de la base («2026-10-30 18:18:00» en UTC). */
function horaLocal(f: string, idioma: Idioma) {
  return new Date(`${f.replace(' ', 'T')}Z`).toLocaleTimeString(
    idioma === 'en' ? 'en-US' : 'es-US',
    {
      hour: 'numeric',
      minute: '2-digit',
    },
  );
}

/**
 * C-FLEX-RESUMEN (30 oct 2026, como «Resumen de itinerario» de Amazon Flex): lo que falta con su
 * barra y las paradas Pendientes, Correcto y Problemas.
 */
function TrabajoRestante({ t, ruta, idioma }: { t: Textos; ruta: Ruta; idioma: Idioma }) {
  const total = ruta.paradas.length;
  const correcto = ruta.paradas.filter((p) => p.estado === 'entregada').length;
  const problemas = ruta.paradas.filter((p) => p.estado === 'fallida').length;
  const pendientes = total - correcto - problemas;
  const paquetes = ruta.paradas.flatMap((p) => p.paquetes).filter((q) => !q.excluido);
  const paquetesHechos = paquetes.filter((q) => q.estado === 'entregado').length;
  return (
    <View testID="resumen-ruta" style={[tarjeta, { gap: 12 }]}>
      <Text style={{ fontSize: 20, fontWeight: '800', color: TEXTO }}>{t.trabajoRestante}</Text>
      <Barra
        valor={total ? (total - pendientes) / total : 0}
        etiqueta={contar(pendientes, 'parada', idioma)}
      />
      <Barra
        valor={paquetes.length ? paquetesHechos / paquetes.length : 0}
        etiqueta={contar(paquetes.length - paquetesHechos, 'paquete', idioma)}
      />
      {(
        [
          [t.estadoParadas.pendientes, pendientes, GRIS],
          [t.estadoParadas.correcto, correcto, VERDE],
          [t.estadoParadas.problemas, problemas, problemas ? C.acento : GRIS],
        ] as const
      ).map(([nombre, n, color]) => (
        <View
          key={nombre}
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            paddingVertical: 4,
            gap: 8,
          }}
        >
          <Text style={{ fontSize: 16, color: TEXTO, flexShrink: 1 }}>{nombre}</Text>
          <Text style={{ fontSize: 16, fontWeight: '800', color }}>{n}</Text>
        </View>
      ))}
    </View>
  );
}
