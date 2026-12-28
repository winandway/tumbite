import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import {
  enIdioma,
  ESPERA_MAXIMA_CRITICA_MS,
  esVehiculoCarga,
  llaveBorrador,
  nombreMotocarga,
  nombreMotocarro,
  type RespuestaPreguntaCorta,
  crearPreguntaCorta,
} from '@tumbite/compartido';
import { TEXTOS_MOVIL, almacenTelefono, useSesion, useSondeo } from '@tumbite/movil';
import { AvisoDeLlamada } from '@tumbite/movil/src/AvisoDeLlamada';
import { sePuedeVolverALlamar } from '@tumbite/movil/src/llamadaTocada';
import { rellenoDeEsteViaje } from '../viajes/mismaRuta';
import { marcarRelleno } from '../viajes/relleno';
import { ANCHO_MAX, Encabezado } from '../comida/piezas';
import { PedirMoto } from '../viajes/PedirMoto';
import { type PaqueteCliente, type ViajePasajero, ViajeEnCurso } from '../viajes/ViajeEnCurso';
import { PreguntaVasEnElViaje } from '../viajes/PreguntaVasEnElViaje';
import { ContactosConfianza, PreguntaTodoBien } from '../viajes/Seguridad';
import { MisViajes } from '../viajes/MisViajes';
import {
  type FalloDelViaje,
  ViajeDelAviso,
  falloAlLeer,
  textosDelAviso,
} from '../viajes/ViajeDelAviso';
import { TEXTOS_MOTO } from '../viajes/textos';
import { conCuenta } from '../ConCuenta';
import { useUbicacionConRegalo } from '../viajes/useUbicacionConRegalo';
import { ID_VIAJE } from '../viajes/rutaDelViaje';
import { SOLO_VIAJES } from '../variante';
import { EntradaOne } from '../one/EntradaOne';

const FINALES = new Set(['terminado', 'cancelado', 'sin_conductor', 'no_show']);

/**
 * Divoox Moto para el pasajero (M5). Si hay un viaje en curso se muestra ese (y se consulta cada
 * pocos segundos, como el seguimiento de Comida); si no, el formulario para pedir.
 */
function PantallaMoto() {
  const { api, idioma, usuario } = useSesion();
  const t = enIdioma(TEXTOS_MOTO, idioma);
  const tc = enIdioma(TEXTOS_MOVIL, idioma);
  // C-CARRO-PRUEBAS: la misma pantalla pide Moto o Carro.
  // C-AVISOS-VIAJE: tocar un aviso de viaje abre ESE viaje (`viaje`), aunque ya haya terminado
  // (así «Viaje terminado» lleva a calificar).
  const params = useLocalSearchParams<{
    servicio?: string;
    viaje?: string;
    /** C-VIAJE-DIRECTO: el código del conductor que trajo su QR. */
    conductor?: string;
    chat?: string;
    vehiculo?: string;
    /** C-LLAMADA-WEB: la llamada del aviso tocado y la hora del toque. */
    llamada?: string;
    toque?: string;
  }>();
  const pedido = params.servicio;
  const delAviso =
    typeof params.viaje === 'string' && ID_VIAJE.test(params.viaje) ? params.viaje : null;
  // C-CARGA: Carga (fletes y mudanzas) también, con el vehículo que tocó en la fila.
  // C-IPHONE-SOLO-VIAJES: la variante «viajes» solo pide Moto o Carro, llegue como llegue.
  // C-MOTOCARRO: el Motocarro tampoco viaja en esa variante (como Carga, la quita la compilación).
  const servicio = SOLO_VIAJES
    ? pedido === 'carro'
      ? 'carro'
      : 'moto'
    : pedido === 'carro' ||
        pedido === 'envios' ||
        pedido === 'carga' ||
        pedido === 'motocarga' ||
        pedido === 'motocarro'
      ? pedido
      : 'moto';
  const vehiculoInicial =
    !SOLO_VIAJES && esVehiculoCarga(params.vehiculo) ? params.vehiculo : undefined;
  // C-ENVIOS: lo que se envía (quién recibe y su PIN de entrega).
  const [paquete, setPaquete] = useState<PaqueteCliente | null>(null);
  const [viaje, setViaje] = useState<ViajePasajero | null>(null);
  const [viajeId, setViajeId] = useState<string | null>(delAviso);
  // C-PEDIR-OTRA-VEZ-UN-TOQUE (robot de Android, 18 nov 2026): `cargar` lee el viaje por esta
  // referencia, no por el valor de su cierre. Antes, «Pedir otra vez» limpiaba el viaje y llamaba a
  // `cargar` del render anterior, que todavía tenía el id viejo: volvía a traer el viaje cancelado y
  // la pantalla no cambiaba; hacía falta un segundo toque.
  const viajeIdRef = useRef<string | null>(delAviso);
  const primeraVez = useRef(true);
  useEffect(() => {
    viajeIdRef.current = viajeId;
    // El viaje de un aviso se lee entero ya, también si se tocó con esta pantalla abierta.
    if (viajeId && viajeId === delAviso) primeraVez.current = true;
  }, [viajeId, delAviso]);
  // C-LLAMADA-WEB: quien viene de un aviso espera SU viaje, nunca el formulario de pedir. Solo lo suelta
  // «Pedir otra vez». Otro aviso tocado con la pantalla abierta empieza de nuevo.
  const [fallo, setFallo] = useState<FalloDelViaje | null>(null);
  const [soltado, setSoltado] = useState(false);
  const [toqueCerrado, setToqueCerrado] = useState('');
  const [volverALlamar, setVolverALlamar] = useState(0);
  const claveAviso = `${params.viaje ?? ''}·${params.toque ?? ''}`;
  const [avisoVisto, setAvisoVisto] = useState(claveAviso);
  if (claveAviso !== avisoVisto) {
    setAvisoVisto(claveAviso);
    setSoltado(false);
    setFallo(null);
    if (delAviso && delAviso !== viajeId) {
      setViaje(null);
      setViajeId(delAviso);
    }
  }
  const esperaAviso = params.viaje !== undefined && !soltado;
  const [deuda, setDeuda] = useState<{ monto: number; moneda: string | null } | null>(null);
  // C-VIAJE-SEGURIDAD-2: el «¿Todo bien?» si el viaje se sale de la ruta.
  const [alerta, setAlerta] = useState<{ id: string } | null>(null);
  // C-MISMA-RUTA: «Cambiar algo» deja Pedir viaje escrito; se vuelve a montar para leerlo.
  const [vueltaPedir, setVueltaPedir] = useState(0);
  const lista = useRef<ScrollView>(null);

  // C-PREGUNTA-CORTA (F0-8, 16 dic 2026): con un viaje abierto, cada vuelta pregunta primero «¿hay
  // algo nuevo en mi viaje?» (una llamada a la base; también mueve el despacho, como antes). El viaje
  // entero se carga cuando algo cambió y cada minuto; con el conductor asignado, su punto en el mapa
  // se mueve con cada pregunta. Con la pregunta apagada en el servidor (Configuración → «Pregunta
  // corta de las apps» → App Divoox), la vuelta es la de siempre, sin actualizar la app.
  const [preguntaCorta] = useState(() => crearPreguntaCorta());
  const preguntarViaje = useCallback(async () => {
    const r = await api.pedir<RespuestaPreguntaCorta>(
      'GET',
      `/datos/pregunta-corta?app=cliente&viaje=${encodeURIComponent(viajeIdRef.current ?? '')}`,
    );
    const u = r.activa ? r.ubicacion : null;
    if (u)
      setViaje((v) =>
        v?.conductor
          ? { ...v, conductor: { ...v.conductor, ubicacion: { lat: u.lat, lng: u.lng } } }
          : v,
      );
    return r;
  }, [api]);

  const cargar = useCallback(async () => {
    const viajeId = viajeIdRef.current;
    try {
      if (viajeId) {
        const r = await api.pedir<{
          viaje: ViajePasajero;
          alerta?: { id: string } | null;
          paquete?: PaqueteCliente | null;
        }>('GET', `/datos/viajes/${viajeId}`);
        // Mientras contestaba se cambió de viaje: esta respuesta ya no es de esta pantalla.
        if (viajeIdRef.current !== viajeId) return;
        setFallo(null);
        setViaje(r.viaje);
        setPaquete(r.paquete ?? null);
        setAlerta(r.alerta ?? null);
        // Una carga hecha por una acción cuenta como la última.
        preguntaCorta.cargado('todo');
        return;
      }
      const r = await api.pedir<{
        viaje: ViajePasajero | null;
        deudaPendiente: { monto: number; moneda: string | null } | null;
        alerta?: { id: string } | null;
        paquete?: PaqueteCliente | null;
      }>(
        'GET',
        servicio === 'envios' || servicio === 'carga' || servicio === 'motocarga'
          ? `/datos/viajes/actual?servicio=${servicio}`
          : '/datos/viajes/actual',
      );
      setViaje(r.viaje);
      setPaquete(r.paquete ?? null);
      setAlerta(r.alerta ?? null);
      setDeuda(r.deudaPendiente);
      if (r.viaje) setViajeId(r.viaje.id);
      preguntaCorta.cargado('todo');
    } catch (e) {
      console.warn('moto: no se pudo cargar el viaje', e);
      if (viajeId && viajeIdRef.current === viajeId) setFallo(falloAlLeer(e));
      return false;
    }
  }, [api, servicio, preguntaCorta]);

  // Al abrir, una vez. Mientras el viaje no termina, cada 4 segundos (también mueve el despacho);
  // si falla, cada vez más espaciado.
  // C-SESION-TERMINADA (18 nov 2026): antes el efecto dependía de `viaje`; cada respuesta creaba un
  // viaje nuevo, el efecto se rearmaba y volvía a preguntar AL INSTANTE: un bucle de peticiones sin
  // pausa mientras la pantalla estaba abierta.
  // Si terminó se lee en el momento (no en las dependencias): cambiar de estado no rearma el
  // sondeo ni pide una vez de más.
  const terminado = useRef(false);
  // Un viaje que no existe tampoco se sigue preguntando.
  const terminadoAhora = viaje
    ? FINALES.has(viaje.estado)
    : esperaAviso && (fallo === 'no_existe' || !delAviso);
  useEffect(() => {
    terminado.current = terminadoAhora;
  }, [terminadoAhora]);
  const vuelta = useCallback(() => {
    if (primeraVez.current) {
      primeraVez.current = false;
      return cargar();
    }
    return viajeId && !terminado.current
      ? preguntaCorta.vuelta({ preguntar: preguntarViaje, cargar })
      : true;
  }, [cargar, viajeId, preguntaCorta, preguntarViaje]);
  // El viaje no puede llegar tarde (el conductor llegó): con fallos, como mucho cada 20 s.
  useSondeo(vuelta, 4_000, true, true, { topeMs: ESPERA_MAXIMA_CRITICA_MS });
  // C-REGALO-VIAJE-REAL: en un viaje con regalo en curso, la app manda dónde está el pasajero.
  useUbicacionConRegalo(api, viaje);

  // La cabecera sale del viaje cargado: el aviso de una llamada no trae el servicio.
  const servicioVisible = viaje?.servicio ?? (esperaAviso && !viaje ? null : servicio);

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: viaje ? '#F6F6F6' : '#FFFFFF' }}
      edges={['top', 'left', 'right']}
    >
      <Encabezado
        titulo={
          servicioVisible === null
            ? textosDelAviso(idioma).titulo
            : servicioVisible === 'carro'
              ? t.tituloCarro
              : servicioVisible === 'envios'
                ? t.tituloEnvios
                : servicioVisible === 'carga'
                  ? idioma === 'en'
                    ? 'Cargo and moving'
                    : 'Carga y mudanzas'
                  : servicioVisible === 'motocarga'
                    ? nombreMotocarga(idioma)
                    : servicioVisible === 'motocarro'
                      ? nombreMotocarro(idioma)
                      : t.titulo
        }
        alVolver={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        etiquetaVolver={tc.volver}
      />
      {/* Fija, fuera de la lista: se ve sin deslizar. */}
      {viaje ? (
        <PreguntaVasEnElViaje key={viaje.id} viaje={viaje} alCambiar={() => void cargar()} />
      ) : null}
      {viaje ? (
        <ScrollView
          ref={lista}
          // Toma el espacio que queda: nunca aprieta la pregunta fija de arriba.
          style={{ flex: 1 }}
          // C-TECLADO-NO-TAPA (31 oct 2026): el teclado no tapa el formulario y se esconde al deslizar.
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={{
            padding: 16,
            paddingBottom: 32,
            width: '100%',
            maxWidth: ANCHO_MAX,
            alignSelf: 'center',
          }}
        >
          {alerta ? (
            <PreguntaTodoBien
              viajeId={viaje.id}
              pais={viaje.pais}
              alResponder={() => void cargar()}
            />
          ) : null}
          <ViajeEnCurso
            viaje={viaje}
            abrirChat={Number(params.chat) || 0}
            volverALlamar={volverALlamar}
            paquete={paquete}
            alCambiar={() => void cargar()}
            alTerminar={async () => {
              // C-PEDIR-OTRA-VEZ: el formulario abre con ESTE viaje escrito (recogida, destino,
              // paradas, categoría y pago), como «Cambiar algo» de Mis viajes.
              const relleno = rellenoDeEsteViaje({
                ...viaje,
                servicio: viaje.servicio ?? servicio,
              });
              if (relleno) {
                await Promise.resolve(
                  almacenTelefono.guardar(
                    llaveBorrador(viaje.servicio ?? servicio, usuario?.id),
                    JSON.stringify(relleno),
                  ),
                ).catch((e: unknown) =>
                  console.warn('pedir otra vez: no se pudo dejar escrito', e),
                );
                marcarRelleno(viaje.servicio ?? servicio);
                setVueltaPedir((n) => n + 1);
              }
              // El aviso de la llamada no trae el servicio: se pide otra vez en el de ESTE viaje.
              if (viaje.servicio && viaje.servicio !== servicio && esperaAviso)
                return router.replace({
                  pathname: '/ride',
                  params: { servicio: viaje.servicio },
                });
              setSoltado(true);
              setViaje(null);
              setViajeId(null);
              viajeIdRef.current = null;
              void cargar();
            }}
          />
        </ScrollView>
      ) : esperaAviso ? (
        <ViajeDelAviso
          fallo={delAviso ? fallo : 'no_existe'}
          idioma={idioma}
          alReintentar={() => {
            setFallo(null);
            void cargar();
          }}
          alMisViajes={() => router.replace('/rides')}
        />
      ) : (
        // C-INICIO-NUEVO (borrador aprobado): el formulario tiene su propio scroll y el botón fijo
        // abajo. Viajes fijos y Conductores de confianza viven en «Más servicios» del inicio.
        <PedirMoto
          key={vueltaPedir}
          servicio={servicio}
          vehiculoInicial={vehiculoInicial}
          conductorInicial={
            typeof params.conductor === 'string' && /^[0-9A-Za-z-]{1,13}$/.test(params.conductor)
              ? params.conductor
              : undefined
          }
          deudaPendiente={deuda}
          alPedir={(id) => setViajeId(id)}
          // C-DIVOOX-ONE: pedir hablando o escribiendo, solo Moto y Carro y donde esté encendido.
          arriba={
            servicio === 'moto' || servicio === 'carro' ? <EntradaOne servicio={servicio} /> : null
          }
          extras={
            servicio !== 'envios' && servicio !== 'carga' && servicio !== 'motocarga' ? (
              <>
                <ContactosConfianza />
                {/* C-VIAJES-HISTORIAL y C-MISMA-RUTA: los viajes anteriores con «Pedir la misma ruta». */}
                <MisViajes
                  alPedir={(id, otro) =>
                    otro === servicio
                      ? setViajeId(id)
                      : router.replace({ pathname: '/ride', params: { servicio: otro } })
                  }
                  alCambiar={(otro) => {
                    if (otro !== servicio)
                      return router.replace({ pathname: '/ride', params: { servicio: otro } });
                    setVueltaPedir((n) => n + 1);
                  }}
                />
              </>
            ) : null
          }
        />
      )}
      {/* C-LLAMADA-WEB: la llamada del aviso ya terminó (si sigue sonando, contesta la de siempre). */}
      {viaje && delAviso === viaje.id && params.llamada && ID_VIAJE.test(params.llamada) ? (
        <AvisoDeLlamada
          toque={
            toqueCerrado === claveAviso
              ? null
              : {
                  viajeId: viaje.id,
                  llamadaId: params.llamada,
                  vez: Number(params.toque) || 1,
                }
          }
          idioma={idioma}
          puedeLlamar={sePuedeVolverALlamar({ estado: viaje.estado, llamada: viaje.llamadaApp })}
          refrescar={cargar}
          alLlamar={() => setVolverALlamar((n) => n + 1)}
          alCerrar={() => setToqueCerrado(claveAviso)}
        />
      ) : null}
    </SafeAreaView>
  );
}

export default conCuenta(PantallaMoto);
