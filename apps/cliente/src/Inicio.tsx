import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  type BannerGrande as Banner,
  type BannerInicio,
  type ComercioEnEspacio,
  type FilaInicio,
  type Restaurante,
  type ServicioCatalogo,
  accionDeServicio,
  bannerDeCamiones,
  camionesEnInicio,
  almacenDeSesion,
  bannersDelInicio,
  guardarLlegadaPortada,
  limpiarLlegada,
  llegadaBloqueada,
  TEXTO_SIN_SERVICIO_EN_LUGAR,
  sinDatosDeLlegada,
  tomarPuntoDeLlegada,
  fotosDeCuadritos,
  destinoDeBanner,
  enIdioma,
  filasDelInicio,
  formatearMonto,
  leerBanner,
  ordenarPorUso,
  cabeceraDeMarca,
  rutaBanners,
  recomendarRestaurantes,
  serviciosAbiertos,
  serviciosDelInicio,
  servicioDeComercio,
  MS_CERCA_PORTADA,
} from '@tumbite/compartido';
import {
  AvisoActivarAvisos,
  AvisoCorreo,
  AvisoLugarCuenta,
  C,
  TarjetaInvitacionGerente,
  TarjetaPrimeraCarrera,
  TarjetaRegaloCuenta,
  almacenTelefono,
  useSesion,
  Text,
} from '@tumbite/movil';
import { BarraDeArribaClara } from './BarraDeArribaClara';
import { EntrarInvitado } from './inicio/EntrarInvitado';
import { useCarrito } from './carrito';
import { TEXTOS } from './textos';
import { useRestaurantes } from './comida/useRestaurantes';
import { adelantarFichas } from './comida/fichaRestaurante';
import { recordarAnuncio } from './comida/anuncioTocado';
import { AvisoPago } from './inicio/AvisoPago';
import { BarraInferior, type Pestana } from './inicio/BarraInferior';
import { Buscador } from './inicio/Buscador';
import { ElegirDireccion } from './inicio/ElegirDireccion';
import type { PromoReal } from './inicio/Ofertas';
import { IMG_NUEVO } from './inicio/recursosNuevo';
import { CercaInicio } from './cerca/CercaInicio';
import { useCerca } from './cerca/useCerca';
import { useServicios } from './inicio/useServicios';
import { useAvisos } from './inicio/useAvisos';
import { useFavoritos } from './inicio/useFavoritos';
import { EstadoCatalogo } from './comida/EstadoCatalogo';
import { FilaRestaurantes, TarjetaRestaurante, TituloSeccion } from './inicio/Restaurantes';
import { textosInicio } from './inicio/textos';
import {
  CarruselPromos,
  CuadriculaServicios,
  HojaAunNoHay,
  type ItemMas,
  PortadaRotativa,
  TarjetaEntregarEn,
} from './inicio/PiezasInicio';
import {
  type EspacioTocado,
  FilaEspacios,
  HojaEspacio,
  HojaFilaCompleta,
  BannerGrande,
} from './inicio/EspaciosInicio';
import { textosInicioNuevo } from './inicio/textosNuevo';
import { FletesVivos } from './camiones/FletesVivos';
import { useVolverAlViaje } from './viajes/useVolverAlViaje';

const ANCHO_PORTADA = 640;
/** Cuántos restaurantes salen por tanda en «Todos los restaurantes». */
const TANDA = 25;
const LLAVE_USOS = 'inicio-usos-servicios';
const LLAVE_PORTADA = 'inicio-ultima-portada';
/** C-INICIO-ESPACIOS-GRATIS: los servicios de tiendas cuyos comercios reales ocupan espacios. */
const SERVICIOS_TIENDA = ['mercado', 'farmacia', 'licores', 'mas'] as const;

/** Lo que va en la lista virtualizada: las filas de espacios, el recuadro grande y los restaurantes. */
type ItemInicio =
  | { k: 'fila'; fila: FilaInicio }
  | { k: 'banner'; banner: Banner }
  | { k: 'extra' }
  | { k: 'rest'; r: Restaurante };

type TiendaCerca = {
  id: string;
  nombre: string;
  imagen: string | null;
  tipo: string;
  creadoEn?: string | null;
  minutos: number;
};
/** Los banners grandes salen después de estas filas (repartidos, no pegados). */
const FILAS_CON_BANNER = ['restaurantes', 'supermercados', 'farmacias', 'ferreterias', 'tiendas'];

/** Un cupón destacado real convertido en promoción del carrusel. */
function promoDeCupon(p: PromoReal, idioma: 'es' | 'en'): BannerInicio {
  const valor =
    p.tipo === 'porcentaje'
      ? `${p.valor} %`
      : p.tipo === 'envio_gratis'
        ? ''
        : formatearMonto(p.valor, p.moneda ?? 'USD', idioma);
  const descripcion = idioma === 'en' ? p.descripcionEn || p.descripcionEs : p.descripcionEs;
  return {
    id: `cupon-${p.codigo}`,
    titulo: descripcion || (valor ? `-${valor}` : p.codigo),
    texto: '',
    imagen: '',
    destino: { tipo: 'cupon', valor: p.codigo },
    codigo: p.codigo,
  };
}

/**
 * C-INICIO-NUEVO (17 nov 2026, borrador aprobado por Richard): el inicio en cuatro cuerpos. Portada
 * rotativa (administrador de banners) con «Entregar en» montada encima y el buscador; SIEMPRE los
 * ocho servicios en cuatro columnas (C-OCHO-ICONOS-SIEMPRE: el que no abre en la zona abre la hoja
 * «aún no hay» con «Avísame cuando llegue»; la portada y las promociones, solo lo abierto); el carrusel de
 * promociones reales; y los restaurantes cerca. Abajo: Inicio, Pedidos, Favoritos, Wallet y Mi
 * cuenta. Cada servicio abre su pantalla directa (sin pantallas intermedias con «Abrir»).
 */
type ClaveMas = keyof typeof IMG_NUEVO.mas;
type TextosMas = {
  masItems: Record<ClaveMas, string>;
  masCuadros: Partial<Record<ClaveMas, readonly [string, string]>>;
};
/**
 * C-CAMIONES-CLASIFICADOS: los cuadros que se despliegan al tocar «Más servicios», en su orden fijo y
 * solo los que tienen a dónde ir.
 */
function cuadrosDeMas(ti: TextosMas, toques: Partial<Record<ClaveMas, () => void>>): ItemMas[] {
  const textos = new Map(Object.entries(ti.masItems));
  const nombres = new Map(Object.entries(ti.masCuadros));
  const dibujos = new Map(Object.entries(IMG_NUEVO.mas));
  return Object.entries(toques).map(([clave, alTocar]) => {
    const texto = textos.get(clave) ?? '';
    const par = nombres.get(clave);
    return {
      clave,
      texto,
      nombre: par ? [par[0], par[1]] : [texto, ''],
      imagen: dibujos.get(clave) ?? 0,
      alTocar,
    };
  });
}

export function Inicio() {
  const { api, idioma, usuario, cambiarIdioma } = useSesion();
  const t = enIdioma(TEXTOS, idioma);
  const ti = textosInicioNuevo(idioma);
  const { carrito, cantidadTotal } = useCarrito();
  const [cambiandoDireccion, setCambiandoDireccion] = useState(false);
  const [mas, setMas] = useState(false);
  const [aunNoHay, setAunNoHay] = useState<string | null>(null);
  // C-VOLVER-AL-VIAJE: con un viaje en curso, al abrir la app se vuelve a ese viaje.
  useVolverAlViaje(api, Boolean(usuario));

  // C-DATOS-FUERA-DE-LA-CONSULTA: el punto que eligió la persona en la portada llega por la sesión
  // del navegador. Un enlace viejo todavía lo trae en la consulta: se usa igual, se pasa a la sesión
  // (con la dirección escrita, para el carrito) y se quita de la barra, que no debe llevar esos datos.
  const params = useLocalSearchParams<{ lat?: string; lng?: string; direccion?: string }>();
  const [dePortada] = useState(() => tomarPuntoDeLlegada(almacenDeSesion()));
  const vieja = useMemo(
    () => limpiarLlegada({ lat: params.lat, lng: params.lng, direccion: params.direccion }),
    [params.lat, params.lng, params.direccion],
  );
  // C-LUGARES-SANCIONADOS: el enlace trae un lugar donde no se puede prestar servicio: no se usa, no
  // se guarda, se quita de la barra y se dice en una línea, sin nombrarlo.
  const sinServicio = useMemo(
    () => llegadaBloqueada({ lat: params.lat, lng: params.lng, direccion: params.direccion }),
    [params.lat, params.lng, params.direccion],
  );
  useEffect(() => {
    if (!vieja && !sinServicio) return;
    if (vieja?.direccion) guardarLlegadaPortada(almacenDeSesion(), { direccion: vieja.direccion });
    // La barra se limpia sin avisarle al enrutador: `vieja` se queda con lo que trajo el enlace.
    if (typeof window !== 'undefined' && window.history?.replaceState && window.location)
      window.history.replaceState(
        window.history.state,
        '',
        sinDatosDeLlegada(window.location.href),
      );
  }, [vieja, sinServicio]);
  const deUrl = useMemo(
    () =>
      vieja?.lat !== undefined && vieja.lng !== undefined
        ? { lat: vieja.lat, lng: vieja.lng }
        : dePortada,
    [vieja, dePortada],
  );
  const catalogo = useRestaurantes(api, deUrl);
  const punto = catalogo.punto;
  const servicios = useServicios(api, punto);
  const zona = servicios?.zona?.id ?? null;
  const libres = useCerca(punto, { cadaMs: MS_CERCA_PORTADA });
  const campana = useAvisos(api, punto, Boolean(usuario));
  const avisos = campana.datos;
  // C-CAMPANA-SE-VACIA: al volver al inicio (por ejemplo, después de abrir la campana) se vuelve a
  // leer, así el número queda en cero sin esperar.
  const recargarCampana = campana.recargar;
  const primeraVez = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (primeraVez.current) {
        primeraVez.current = false;
        return;
      }
      void recargarCampana();
    }, [recargarCampana]),
  );

  // «Ordenado por lo que más usas» (pantalla 2 del borrador): cuántas veces tocó cada servicio.
  const [usos, setUsos] = useState<Record<string, number>>({});
  useEffect(() => {
    void Promise.resolve(almacenTelefono.leer(LLAVE_USOS))
      .then((x) => x && setUsos(JSON.parse(x) as Record<string, number>))
      .catch(() => undefined);
  }, []);
  const visibles = useMemo(() => serviciosDelInicio(servicios?.servicios ?? null), [servicios]);
  const { lista: grilla, ordenado } = useMemo(
    () => ordenarPorUso(visibles, usos),
    [visibles, usos],
  );
  // Lo que de verdad abre en la zona (la cuadrícula pinta los ocho igual). Comida sigue siendo la
  // puerta de entrada de la portada y de las listas de restaurantes, como antes.
  const abiertos = useMemo(() => serviciosAbiertos(servicios?.servicios ?? null), [servicios]);
  const disponible = (id: string) => id === 'comida' || abiertos.has(id);

  // C-CABECERAS-MARCA y C-CABECERA-ROTA (27 nov 2026): la portada. Primero la del administrador de
  // banners; si no tiene ninguna, o si devuelve la misma que se vio la última vez, una de las diez
  // cabeceras de marca: la siguiente abierta en la ciudad (C-CABECERA-SOLO-ABIERTOS). Lo que se vio
  // se guarda en el teléfono, nunca en la base. Se elige UNA vez por apertura: si la ciudad cambia
  // después, se vuelve a pedir contra la misma «última» y no salta a otra.
  const ultimaAlAbrir = useRef<string | null | undefined>(undefined);
  const [portada, setPortada] = useState<BannerInicio | null>(null);
  // Una sola vez por ciudad: se espera a saber la ciudad (catálogo de servicios) antes de pedirla,
  // así no cambia un segundo después de abrir (revisión del 18 nov).
  useEffect(() => {
    if (!servicios) return;
    let vivo = true;
    void (async () => {
      if (ultimaAlAbrir.current === undefined) {
        const g = await Promise.resolve(almacenTelefono.leer(LLAVE_PORTADA)).catch(() => null);
        ultimaAlAbrir.current = (g ?? '').split('|')[0] || null;
      }
      const ultima = ultimaAlAbrir.current;
      const r = await api
        .pedir<{ banner: unknown }>(
          'GET',
          rutaBanners('cabecera', { ciudad: zona, idioma, excluir: ultima }),
        )
        .catch(() => null);
      if (!vivo) return;
      const delPanel = leerBanner(r?.banner);
      const elegida =
        delPanel && delPanel.id !== ultima
          ? delPanel
          : cabeceraDeMarca(idioma, ultima, serviciosAbiertos(servicios.servicios));
      setPortada(elegida);
      void Promise.resolve(almacenTelefono.guardar(LLAVE_PORTADA, elegida.id)).catch(
        () => undefined,
      );
    })();
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo hace falta saber que ya cargó
  }, [api, zona, idioma, Boolean(servicios)]);
  // Mientras llega la ciudad, la portada va sin titular ni imagen (un instante): así nunca asoma una
  // cabecera que después cambia, ni una de un servicio que en esa ciudad está cerrado.
  const cabecera = portada;

  // Las promociones: las del administrador de banners; si no hay, los cupones destacados reales.
  const [promos, setPromos] = useState<BannerInicio[]>([]);
  useEffect(() => {
    let vivo = true;
    void (async () => {
      const r = await api
        .pedir<{ banners: unknown[] }>('GET', rutaBanners('promociones', { ciudad: zona, idioma }))
        .catch(() => null);
      const lista = (r?.banners ?? []).map(leerBanner).filter((x): x is BannerInicio => !!x);
      if (lista.length) return vivo && setPromos(lista);
      const c = await api
        .pedir<{ cupones: PromoReal[] }>('GET', '/datos/cupones/destacados')
        .catch(() => null);
      if (vivo) setPromos((c?.cupones ?? []).map((p) => promoDeCupon(p, idioma)));
    })();
    return () => {
      vivo = false;
    };
  }, [api, zona, idioma]);

  // C-CAMIONES-CLASIFICADOS: el banner propio «Contrata camiones» va primero en el carrusel, donde hay
  // Camiones y mientras el equipo no lo apague desde el servidor (sin compilar).
  const conBannerDeCamiones = Boolean(servicios?.camiones?.banner);
  const camionesDesdeFuera = Boolean(servicios?.camiones?.desdeFuera);
  const promosDelInicio = useMemo(
    () =>
      conBannerDeCamiones ? [bannerDeCamiones(idioma, camionesDesdeFuera), ...promos] : promos,
    [conBannerDeCamiones, camionesDesdeFuera, promos, idioma],
  );

  // Restaurantes cerca: abiertos y por cercanía.
  const cerca = useMemo(
    () =>
      [...catalogo.restaurantes]
        .filter((r) => r.abiertoAhora ?? r.abierto)
        .sort((a, b) => (a.distanciaKm ?? 1e9) - (b.distanciaKm ?? 1e9)),
    [catalogo.restaurantes],
  );
  useEffect(() => {
    adelantarFichas(
      api,
      cerca.slice(0, 4).map((r) => r.id),
    );
  }, [api, cerca]);

  // Debajo de lo del borrador, como los grandes al bajar: «Te puede gustar» (C-TE-PUEDE-GUSTAR, por lo
  // que ya pidió) y «Todos los restaurantes» por tandas.
  const favoritos = useFavoritos(api, Boolean(usuario));
  const [cuantos, setCuantos] = useState(TANDA);
  const [yaPedidos, setYaPedidos] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!usuario) return;
    let vivo = true;
    api
      .pedir<{ pedidos: { estado: string; restauranteId: string }[] }>('GET', '/datos/mis-pedidos')
      .then(
        (r) =>
          vivo &&
          setYaPedidos(
            new Set(r.pedidos.filter((p) => p.estado === 'entregado').map((p) => p.restauranteId)),
          ),
      )
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api, usuario]);
  const recomendados = useMemo(
    () => recomendarRestaurantes(catalogo.restaurantes, yaPedidos),
    [catalogo.restaurantes, yaPedidos],
  );

  // C-INICIO-ESPACIOS-GRATIS (Richard, 9 dic 2026): los comercios reales de la ciudad ocupan su
  // espacio (bombillo verde) y van primero; detrás, los espacios libres con foto y «Disponible ·
  // Gratis». Las tiendas se leen solo de los servicios abiertos en la zona. Mirar no escribe nada.
  const [tiendas, setTiendas] = useState<TiendaCerca[]>([]);
  const claveAbiertos = [...abiertos].sort().join(',');
  useEffect(() => {
    if (!punto) return;
    let vivo = true;
    const pedidos = SERVICIOS_TIENDA.filter((s) => abiertos.has(s)).map((s) =>
      api
        .pedir<{ tiendas: TiendaCerca[] }>(
          'GET',
          `/datos/tiendas?servicio=${s}&lat=${punto.lat}&lng=${punto.lng}`,
        )
        .then((r) => r.tiendas ?? [])
        .catch(() => [] as TiendaCerca[]),
    );
    void Promise.all(pedidos).then((l) => {
      if (!vivo) return;
      const vistas = new Set<string>();
      setTiendas(l.flat().filter((t) => !vistas.has(t.id) && Boolean(vistas.add(t.id))));
    });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- «abiertos» va por su clave de texto
  }, [api, punto?.lat, punto?.lng, claveAbiertos]);
  // Todo comercio aprobado de la ciudad ocupa su espacio, abierto o no (los abiertos primero).
  const todosCerca = useMemo(
    () =>
      [...catalogo.restaurantes].sort(
        (a, b) =>
          Number(b.abiertoAhora ?? b.abierto) - Number(a.abiertoAhora ?? a.abierto) ||
          (a.distanciaKm ?? 1e9) - (b.distanciaKm ?? 1e9),
      ),
    [catalogo.restaurantes],
  );
  const comerciosReales = useMemo(() => {
    const coma = idioma === 'en' ? '.' : ',';
    const comercios: ComercioEnEspacio[] = [
      ...(disponible('comida') ? todosCerca : []).map((r) => {
        const nota = r.calificacion?.total ? r.calificacion.promedio : null;
        const min = r.tiempoPrepMin + Math.round((r.distanciaKm ?? 3) * 3);
        return {
          id: r.id,
          nombre: r.nombre,
          imagen: r.imagen,
          tipo: 'restaurante',
          categoria: r.categoria,
          creadoEn: r.creadoEn,
          detalle: !(r.abiertoAhora ?? r.abierto)
            ? idioma === 'en'
              ? 'Closed now'
              : 'Cerrado ahora'
            : `${nota != null ? `★ ${nota.toFixed(1).replace('.', coma)} · ` : ''}${min}–${min + 10} min`,
        };
      }),
      ...tiendas.map((t) => ({
        id: t.id,
        nombre: t.nombre,
        imagen: t.imagen,
        tipo: t.tipo,
        creadoEn: t.creadoEn,
        detalle: `${t.minutos}–${t.minutos + 10} min`,
      })),
    ];
    return comercios;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- «disponible» depende de «abiertos»
  }, [todosCerca, tiendas, idioma, claveAbiertos]);
  const filas = useMemo(() => filasDelInicio(comerciosReales), [comerciosReales]);
  const banners = useMemo(() => bannersDelInicio(comerciosReales), [comerciosReales]);
  const fotos = useMemo(() => fotosDeCuadritos(filas), [filas]);
  // NINGUNA FOTO SE REPITE: las tarjetas grandes de abajo solo llevan comercios con foto propia (sin
  // ella ya están en su fila; la foto de relleno repetida, como la pizza vieja, no vuelve).
  const conFoto = useMemo(
    // El anuncio pagado conserva su lugar aunque no tenga foto (va su inicial).
    () => catalogo.restaurantes.filter((r) => r.imagen || r.patrocinado),
    [catalogo.restaurantes],
  );
  const [espacioTocado, setEspacioTocado] = useState<EspacioTocado | null>(null);
  const [filaCompleta, setFilaCompleta] = useState<FilaInicio | null>(null);
  const tocarReal = useCallback(
    (id: string, tipo: string) => {
      if (tipo !== 'restaurante') return router.push(`/store/${id}` as never);
      const r = catalogo.restaurantes.find((x) => x.id === id);
      if (r) recordarAnuncio(api, r);
      router.push(`/restaurant/${id}`);
    },
    [api, catalogo.restaurantes],
  );
  const verTodosFila = useCallback(
    (f: FilaInicio) => {
      // Con comercios reales, «Ver todos» abre la lista de verdad; si la fila solo tiene espacios
      // libres, abre todos sus cuadritos en una hoja.
      if (f.reales > 0 && f.seccion.id === 'restaurantes') return router.push('/restaurants');
      const tipo = f.seccion.tipos[0];
      if (f.reales > 0 && tipo)
        return router.push({ pathname: '/stores', params: { servicio: servicioDeComercio(tipo) } });
      setFilaCompleta(f);
    },
    [setFilaCompleta],
  );
  const items = useMemo<ItemInicio[]>(() => {
    const l: ItemInicio[] = [];
    let b = 0;
    filas.forEach((fila) => {
      l.push({ k: 'fila', fila });
      const banner = FILAS_CON_BANNER.includes(fila.seccion.id) ? banners[b++] : undefined;
      if (banner) l.push({ k: 'banner', banner });
    });
    if (disponible('comida')) {
      l.push({ k: 'extra' });
      for (const r of conFoto.slice(0, cuantos)) l.push({ k: 'rest', r });
    }
    return l;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- «disponible» depende de «abiertos»
  }, [filas, banners, conFoto, cuantos, claveAbiertos]);

  const carritoCentavos = carrito.lineas.reduce((s, l) => s + l.precioCentavos * l.cantidad, 0);

  const abrirServicio = (s: Pick<ServicioCatalogo, 'id'>) => {
    const accion = accionDeServicio(s.id, servicios?.servicios ?? null);
    // C-CAMIONES-CLASIFICADOS: «Más servicios» despliega sus filas debajo; tocarlo otra vez las recoge.
    if (accion.tipo === 'mas') return setMas((abierto) => !abierto);
    // C-OCHO-ICONOS-SIEMPRE: cerrado en la zona → la hoja amable, sin navegar ni contar el uso.
    if (accion.tipo === 'aun_no_hay') return setAunNoHay(accion.servicio);
    const nuevos = { ...usos, [s.id]: (usos[s.id] ?? 0) + 1 };
    setUsos(nuevos);
    void Promise.resolve(almacenTelefono.guardar(LLAVE_USOS, JSON.stringify(nuevos))).catch(
      () => undefined,
    );
    router.push(accion.ruta as never);
  };
  // «Avísame cuando llegue»: se escribe SOLO al tocar el botón, con la zona del punto elegido.
  const avisarCuandoLlegue = (servicio: string) =>
    api.pedir('POST', '/datos/servicios/avisame', {
      servicio,
      ...(punto ? { lat: punto.lat, lng: punto.lng } : {}),
    });
  // C-CAMIONES-CLASIFICADOS (26 dic 2026, dictado por Richard): los cuadros que se despliegan al tocar
  // «Más servicios». Donde hay Camiones, Licores cede su puesto de la cuadrícula y es el primero aquí.
  const conCamiones = camionesEnInicio(servicios?.servicios ?? null);
  const abrirBanner = (b: BannerInicio) => {
    const ruta = destinoDeBanner(b);
    if (ruta) router.push(ruta as never);
  };
  const pestana = (p: Pestana) => {
    if (p === 'inicio') return;
    if (p === 'favoritos') return router.push('/favorites');
    if (p === 'pedidos') return router.push('/orders');
    if (p === 'wallet') return router.push('/wallet');
    router.push('/account');
  };
  const abrirRestaurante = (r: Restaurante) => {
    recordarAnuncio(api, r);
    router.push(`/restaurant/${r.id}`);
  };
  const direccion = catalogo.direccion
    ? (catalogo.direccion.texto.split(',')[0] ?? catalogo.direccion.texto)
    : punto
      ? ti.ubicacionActual
      : ti.elegirDireccion;
  const ancho = { width: '100%', maxWidth: ANCHO_PORTADA, alignSelf: 'center' } as const;
  // C-NO-RESPONDE-ANR (5 dic 2026): «Todos los restaurantes» va en una lista VIRTUALIZADA. Antes la
  // portada montaba de una vez las veinticinco tarjetas de la primera tanda (más las dos filas
  // deslizables): cientos de textos y fotos en el mismo cuadro. En un teléfono humilde eso congela
  // el hilo principal y Android saca el cartel de «la aplicación no responde». Ahora se montan
  // cuatro, el resto se monta al bajar, y la siguiente tanda sale sola al llegar abajo.
  const anchoTarjeta = Math.min(useWindowDimensions().width, ANCHO_PORTADA) - 32;
  const tituloTodos = textosInicio(idioma).todos;
  const hayMas = conFoto.length > cuantos;
  const verMas = () => setCuantos((n) => (catalogo.restaurantes.length > n ? n + TANDA : n));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }} edges={['left', 'right']}>
      <BarraDeArribaClara />
      <View style={{ flex: 1 }} testID="lista-restaurantes">
        <FlatList
          testID="portada-cliente"
          data={items}
          keyExtractor={(it) =>
            it.k === 'fila'
              ? `fila-${it.fila.seccion.id}`
              : it.k === 'banner'
                ? it.banner.clave
                : it.k === 'rest'
                  ? it.r.id
                  : it.k
          }
          // C-NO-RESPONDE-ANR: pocas tarjetas por tanda y ventana corta; el resto se monta al bajar.
          initialNumToRender={4}
          maxToRenderPerBatch={4}
          updateCellsBatchingPeriod={50}
          windowSize={7}
          onEndReached={verMas}
          onEndReachedThreshold={0.8}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: cantidadTotal > 0 ? 96 : 28 }}
          ListHeaderComponent={
            <>
              <View style={{ backgroundColor: '#1A0607' }}>
                <SafeAreaView edges={['top']} style={{ backgroundColor: '#3A0A0E' }} />
                <View style={ancho}>
                  <PortadaRotativa
                    idioma={idioma}
                    cambiarIdioma={cambiarIdioma}
                    banner={cabecera}
                    pendientes={avisos?.sinLeer ?? 0}
                    alCampana={() => router.push('/notifications')}
                    alTocar={abrirBanner}
                  />
                </View>
              </View>
              <View style={ancho}>
                <TarjetaEntregarEn
                  idioma={idioma}
                  direccion={direccion}
                  alTocar={() => setCambiandoDireccion(true)}
                />
                {sinServicio ? (
                  <Text
                    accessibilityRole="alert"
                    testID="sin-servicio-lugar"
                    style={{ color: '#666B73', marginTop: 8, marginHorizontal: 16 }}
                  >
                    {TEXTO_SIN_SERVICIO_EN_LUGAR[idioma === 'en' ? 'en' : 'es']}
                  </Text>
                ) : null}
                {/* C-REGISTRO-TODO-EL-PAIS: si en su ciudad todavía no hay servicio, se dice una vez. */}
                <AvisoLugarCuenta rol="cliente" estilo={{ marginTop: 12 }} />
                {/* C-AVISOS-PARA-TODOS: sin avisos no se entera de su pedido ni de su viaje. */}
                <AvisoActivarAvisos app="cliente" estilo={{ marginTop: 12 }} />
                <View style={{ marginTop: 12 }}>
                  <Buscador idioma={idioma} alTocar={() => router.push('/search')} />
                </View>
                {usuario ? <AvisoCorreo /> : <EntrarInvitado idioma={idioma} />}
                {/* C-REGALO-TODAS (Richard, 1 dic 2026): la tarjeta regalo, si tiene o le toca regalo. */}
                {usuario ? (
                  <View style={{ marginTop: 12 }}>
                    <TarjetaRegaloCuenta quien="cliente" />
                  </View>
                ) : null}
                {/* C-PROMO-CONDUCTOR-FUNDADOR: «El Aguinaldo Divoox» (nunca es saldo). */}
                {usuario ? (
                  <View style={{ marginTop: 12 }}>
                    <TarjetaPrimeraCarrera />
                  </View>
                ) : null}
                {/* C-CAMIONES-CLASIFICADOS: el flete en curso, con su franja de cinco pasos. */}
                <FletesVivos activo={conCamiones} />
                <CuadriculaServicios
                  idioma={idioma}
                  lista={grilla}
                  ordenado={ordenado}
                  alTocar={abrirServicio}
                  mas={{
                    abierto: mas,
                    items: cuadrosDeMas(ti, {
                      // Licores se abre igual que desde la cuadrícula: su tienda, o la hoja «aún no hay» si está cerrado.
                      ...(conCamiones ? { licores: () => abrirServicio({ id: 'licores' }) } : {}),
                      regalos: () =>
                        router.push({ pathname: '/notifications', params: { tab: 'regalos' } }),
                      ...(disponible('moto') || disponible('carro')
                        ? {
                            fijos: () => router.push('/fixed-rides'),
                            confianza: () => router.push('/trusted-drivers'),
                          }
                        : {}),
                      paquetes: () => router.push('/packages'),
                      empresas: () => router.push('/business'),
                    }),
                  }}
                />
                {/* C-CERCA-ANTES-DE-PEDIR: cuántas motos y carros libres hay cerca y en cuánto llegan. */}
                <CercaInicio cerca={libres} punto={punto} />
                <AvisoPago
                  idioma={idioma}
                  centavos={carritoCentavos}
                  moneda={carrito.moneda ?? 'USD'}
                  alPagar={() => router.push('/cart')}
                />
                <CarruselPromos idioma={idioma} promos={promosDelInicio} alTocar={abrirBanner} />
                {/* Fuera de cobertura o sin conexión: se dice aquí arriba. Abajo quedaría sin montar
                    en la lista virtualizada (C-INICIO-ESPACIOS-GRATIS). */}
                <EstadoCatalogo idioma={idioma} catalogo={catalogo} />
              </View>
            </>
          }
          renderItem={({ item }) =>
            item.k === 'fila' ? (
              <View style={ancho}>
                <FilaEspacios
                  fotos={fotos}
                  fila={item.fila}
                  idioma={idioma}
                  verTodosTexto={ti.verTodos}
                  alVerTodos={verTodosFila}
                  alTocarReal={tocarReal}
                  alTocarLibre={setEspacioTocado}
                />
              </View>
            ) : item.k === 'banner' ? (
              <View style={ancho}>
                <BannerGrande
                  idioma={idioma}
                  banner={item.banner}
                  alTocarReal={tocarReal}
                  alTocarLibre={setEspacioTocado}
                />
              </View>
            ) : item.k === 'extra' ? (
              <View style={ancho}>
                <FilaRestaurantes
                  idioma={idioma}
                  lista={recomendados}
                  sinRelleno
                  titulo={idioma === 'en' ? 'You might like' : 'Te puede gustar'}
                  testID="te-puede-gustar"
                  favoritos={favoritos}
                  alTocar={abrirRestaurante}
                />
                {/* «Todos los restaurantes» solo cuando hay alguno (sin título suelto en una zona
                    vacía). */}
                {conFoto.length ? (
                  <View style={{ marginTop: 22 }}>
                    <TituloSeccion texto={tituloTodos} />
                  </View>
                ) : null}
              </View>
            ) : (
              <View style={[ancho, { paddingHorizontal: 16, paddingTop: 22 }]}>
                <TarjetaRestaurante
                  sinRelleno
                  r={item.r}
                  ancho={anchoTarjeta}
                  idioma={idioma}
                  favoritos={favoritos}
                  alTocar={abrirRestaurante}
                />
              </View>
            )
          }
          ListFooterComponent={
            <>
              {hayMas ? (
                <View style={[ancho, { paddingHorizontal: 16, paddingTop: 22 }]}>
                  <Pressable
                    onPress={verMas}
                    accessibilityRole="button"
                    style={{
                      alignItems: 'center',
                      paddingVertical: 12,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: '#E3E5E8',
                      backgroundColor: '#fff',
                    }}
                  >
                    <Text style={{ fontWeight: '700', color: C.secundario }}>
                      {textosInicio(idioma).verMas}
                    </Text>
                  </Pressable>
                </View>
              ) : null}
              {/* C-CANDIDATO-GERENTE: ciudad sin servicio o sin Gerente: gracias e invitación. Va al pie:
                llega un momento después (lee su ciudad) y arriba empujaba el buscador, los servicios y
                los restaurantes justo cuando la persona tocaba (C-INVITACION-SIN-EMPUJAR). */}
              <View style={[ancho, { paddingHorizontal: 16 }]}>
                <TarjetaInvitacionGerente estilo={{ marginTop: 22 }} />
              </View>
            </>
          }
        />
      </View>
      {cantidadTotal > 0 ? (
        <Pressable
          onPress={() => router.push('/cart')}
          accessibilityRole="button"
          accessibilityLabel={`${t.verCarrito} (${cantidadTotal})`}
          style={{
            position: 'absolute',
            left: 16,
            right: 16,
            bottom: 86,
            backgroundColor: C.primario,
            borderRadius: 12,
            minHeight: 56,
            justifyContent: 'center',
            paddingVertical: 14,
            alignItems: 'center',
            shadowColor: '#101010',
            shadowOpacity: 0.18,
            shadowRadius: 10,
            shadowOffset: { width: 0, height: 3 },
            elevation: 6,
          }}
        >
          <Text style={{ color: '#fff', fontWeight: '700', fontSize: 16 }}>
            {`${t.verCarrito} (${cantidadTotal})`}
          </Text>
        </Pressable>
      ) : null}
      <BarraInferior idioma={idioma} activa="inicio" alTocar={pestana} />
      <ElegirDireccion
        visible={cambiandoDireccion}
        idioma={idioma}
        cerca={punto}
        cerrar={() => setCambiandoDireccion(false)}
        elegir={(d) => void catalogo.elegirDireccion(d)}
      />
      <HojaEspacio idioma={idioma} tocado={espacioTocado} cerrar={() => setEspacioTocado(null)} />
      <HojaFilaCompleta
        idioma={idioma}
        fila={filaCompleta}
        cerrar={() => setFilaCompleta(null)}
        alTocarReal={tocarReal}
        alTocarLibre={setEspacioTocado}
      />
      <HojaAunNoHay
        key={aunNoHay ?? 'ninguno'}
        idioma={idioma}
        servicio={aunNoHay}
        cerrar={() => setAunNoHay(null)}
        avisar={avisarCuandoLlegue}
        conCuenta={Boolean(usuario)}
        crearCuenta={() => {
          setAunNoHay(null);
          router.push('/account');
        }}
      />
    </SafeAreaView>
  );
}
