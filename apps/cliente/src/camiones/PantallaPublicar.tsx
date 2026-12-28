import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Platform } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  type CargaMia,
  type CargaPublicada,
  ErrorApi,
  FRASE_PAGO_DESDE_FUERA,
  lineaReferencia,
  llaveBorrador,
  useBorrador,
} from '@tumbite/compartido';
import {
  Boton,
  COLOR,
  LETRA,
  Modal,
  Text,
  alSalirTelefono,
  almacenTelefono,
  useSesion,
} from '@tumbite/movil';
import { PuntoExacto } from '../PuntoExacto';
import { EstadoDeCarga, PantallaDeCamiones, volverDeCamiones } from './Armazon';
import { AvisoDeSubida, type SubidaDeFotos, ExtraDeLaCarga, tituloDelExtra } from './ExtrasCarga';
import { PreguntaCuando, PreguntaLugar, PreguntaQue, Progreso } from './PreguntasCarga';
import { ResumenCarga } from './ResumenCarga';
import { YaTienesPedido } from './YaTienesPedido';
import {
  type Borrador,
  type Extra,
  type MiCarga,
  type Paso,
  type Punta,
  VACIO,
  borradorDe,
  conReferencia,
  datosDeLaCarga,
  huboCambio,
  kilosDelBorrador,
  partesDelLugar,
  pasoAnterior,
  pasoQueFalta,
  pasoSiguiente,
  rutaDelAlcance,
} from './asistente';
import { diaVale, erroresDeQuienRecibe } from './logica';
import { textosCamiones } from './textos';

type Ciudad = {
  id: string;
  nombre: string;
  pais: string;
  lat: number;
  lng: number;
  zonaHoraria?: string;
};
/** Lo que devuelve el servidor al publicar o cambiar una carga (los demás datos los lee la carga). */
type Publicada = { id: string; ciudadCorregida: { zonaId: string; nombre: string } | null };
type Alcance = { camiones: number; deCualquiera: number };
/** Lo que puede cargar el camión más grande que se registra (el mismo tope del servidor). */
const PESO_MAXIMO_KG = 60_000;
/** El borrador de una carga nueva. */
const FORMULARIO = 'camiones-publicar-carga';

/**
 * C-CAMIONES-ASISTENTE (Richard, 27 dic 2026, sobre la lámina: «Sí, así») — Venezuela, visible desde
 * cualquier país. «Pedir un camión»: qué lleva, dónde se recoge, dónde se entrega, qué día y a qué hora;
 * después el resumen, con lo opcional y «Enviar a los 3 camiones» (el número real). Lo escrito se guarda
 * solo en el teléfono, y al volver sigue en la pregunta que falta.
 *
 * «Cambiar mi carga» es esta misma pantalla con sus datos puestos (`cambiar`): entra al resumen. Quien
 * viene de una carga a la que nadie contesta y escoge otro camión tampoco escribe todo otra vez (`carga`).
 *
 * C-CAMIONES-SEGUIR-LA-CARGA: si ya tiene una carga abierta, se le enseña esa; si no, los datos de la
 * última salen puestos. Lo que estaba a medio escribir manda sobre las dos cosas.
 */
export function PantallaPublicar() {
  const { api, idioma, usuario } = useSesion();
  const params = useLocalSearchParams<{
    zona?: string;
    camion?: string;
    /** La carga que se está cambiando. */
    cambiar?: string;
    /** Otra carga suya de la que se copian los datos. */
    carga?: string;
    /** Es una carga aparte: los mismos datos, pero el día lo escoge. */
    otroDia?: string;
    /** Escogió otra ciudad para esa carga aparte: la recogida de la anterior no sirve. */
    otraCiudad?: string;
  }>();
  const { zona: zonaPedida = '', camion = '', otroDia = '', otraCiudad: enOtra = '' } = params;
  const editando = params.cambiar ?? '';
  const deCarga = editando || params.carga || '';
  const t = textosCamiones(idioma);
  const cuenta = usuario?.id;
  const borrador = useBorrador<Borrador>({
    formulario: deCarga ? `camiones-${editando ? 'cambiar' : 'copiar'}-${deCarga}` : FORMULARIO,
    cuenta,
    inicial: VACIO,
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  const { cargarBase, setValores } = borrador;
  // Un borrador guardado por la app de antes no trae las respuestas nuevas.
  const b: Borrador = { ...VACIO, ...borrador.valores };

  const [ciudad, setCiudad] = useState<Ciudad | null>(null);
  // Pide desde fuera de Venezuela: sabe antes de publicar cómo se paga.
  const [desdeFuera, setDesdeFuera] = useState(false);
  // La carga de la que salen los datos: con ella se sabe la hora de su ciudad de recogida.
  const [previa, setPrevia] = useState<{
    carga: CargaPublicada;
    valores: Borrador;
    zonaEntregaId: string | null;
  } | null>(null);
  const [suya, setSuya] = useState<CargaMia | null>(null);
  const [ultima, setUltima] = useState('');
  const origen = deCarga || ultima;
  // Ya se miró de dónde salen los datos: hasta entonces no se enseña una pregunta que va a cambiar.
  const [mirado, setMirado] = useState(false);
  const [intento, setIntento] = useState(0);

  const [paso, setPaso] = useState<Paso | null>(null);
  // Vino del resumen a cambiar una respuesta: al contestarla vuelve allá.
  const [delResumen, setDelResumen] = useState(false);
  const [extra, setExtra] = useState<Extra | null>(null);
  // C-PUNTO-EXACTO: qué punta se está marcando.
  const [marcando, setMarcando] = useState<Punta | null>(null);
  const [horaAMedias, setHoraAMedias] = useState(false);
  const [errores, setErrores] = useState<Partial<Record<keyof Borrador, string>>>({});
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  // Una foto que aún sube va en el pedido: se espera, y si no subió se dice antes de enviar.
  const [subida, setSubida] = useState<SubidaDeFotos>('nada');
  const [alcance, setAlcance] = useState<{ ruta: string; r: Alcance } | null>(null);

  const zona = previa?.carga.zonaId ?? zonaPedida;
  const zonaHoraria = previa?.carga.zonaHoraria ?? ciudad?.zonaHoraria;
  const pais = ciudad?.pais ?? 'VE';
  // C-CAMIONES-CERCA-DE-LA-CIUDAD: quien contrata desde otro país busca en la ciudad del flete.
  const centro = ciudad ? { lat: ciudad.lat, lng: ciudad.lng } : null;

  useEffect(() => {
    let vivo = true;
    void api
      .pedir<{ ciudades: Ciudad[]; desdeFuera?: boolean }>('GET', '/datos/camiones/ciudades')
      .then((r) => {
        if (!vivo) return;
        setCiudad(r.ciudades.find((c) => c.id === zona) ?? null);
        setDesdeFuera(r.desdeFuera === true);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api, zona]);

  useEffect(() => {
    if (deCarga) return;
    let vivo = true;
    void Promise.all([
      api.pedir<{ cargas: CargaMia[] }>('GET', '/datos/camiones/cargas/mias'),
      // Se lee aquí mismo: si hay algo a medio escribir se sabe antes de decidir, no después.
      Promise.resolve(almacenTelefono.leer(llaveBorrador(FORMULARIO, cuenta))).catch(() => null),
    ])
      .then(([{ cargas }, aMedias]) => {
        if (!vivo) return;
        const abiertas = cargas.filter((c) => c.estado === 'abierta');
        const abierta = abiertas.find((c) => c.camionId === camion) ?? abiertas[0];
        if (aMedias || !cargas[0]) return setMirado(true);
        if (abierta) return setSuya(abierta);
        setUltima(cargas[0].id);
      })
      // Sin conexión las preguntas salen igual, en blanco o con lo que estaba escribiendo.
      .catch(() => vivo && setMirado(true));
    return () => {
      vivo = false;
    };
  }, [api, camion, cuenta, deCarga]);

  useEffect(() => {
    if (!origen) return;
    let vivo = true;
    void (async () => {
      try {
        const mia = await api.pedir<MiCarga>('GET', `/datos/camiones/cargas/${origen}`);
        if (!vivo) return;
        const g = mia.carga;
        // Escogió otra ciudad: la recogida de la carga anterior no es de ahí. Un camión de una ciudad
        // cercana para la misma carga sí la conserva.
        const otraCiudad = Boolean((!deCarga || enOtra) && zonaPedida && zonaPedida !== g.zonaId);
        const valores = borradorDe(mia, {
          // Al publicar otra, un día que ya pasó no sirve: es lo único que le falta escoger.
          conDia: Boolean(editando || (!otroDia && diaVale(g.dia, g.zonaHoraria))),
          otraCiudad,
        });
        setError('');
        setPrevia({
          carga: otraCiudad ? { ...g, zonaId: zonaPedida, ciudad: '', zonaHoraria: undefined } : g,
          valores,
          zonaEntregaId: mia.zonaEntregaId,
        });
        cargarBase(valores);
      } catch (e) {
        // La última solo ahorra escribir: si no llega, las preguntas salen igual y sin error.
        if (vivo && deCarga)
          setError(e instanceof ErrorApi && e.message ? e.message : textosCamiones(idioma).sinRed);
      } finally {
        if (vivo) setMirado(true);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [api, cargarBase, deCarga, editando, enOtra, idioma, intento, origen, otroDia, zonaPedida]);

  // Por dónde empieza. Con los datos de su última carga, por la primera: puede querer llevar otra cosa.
  if (mirado && paso === null && !(editando && !previa))
    setPaso(ultima && previa ? 'que' : pasoQueFalta(b, zonaHoraria));

  const cambiar = useCallback(
    (parte: Partial<Borrador> | ((ahora: Borrador) => Partial<Borrador>)) => {
      setValores((antes) => {
        const ahora = { ...VACIO, ...antes };
        return { ...ahora, ...(typeof parte === 'function' ? parte(ahora) : parte) };
      });
      setErrores({});
      setError('');
    },
    [setError, setErrores, setValores],
  );

  // Cada vez que se entra a una pregunta es una visita. El punto de un lugar puede tardar: si ya volvió
  // a esa pregunta y escribió otra cosa, lo que llega tarde no se la cambia.
  const [visita, setVisita] = useState(0);
  const ultimaVisita = useRef<Partial<Record<Paso, number>>>({});
  const irA = (p: Paso, desdeResumen = false) => {
    ultimaVisita.current = { ...ultimaVisita.current, [p]: visita + 1 };
    setVisita(visita + 1);
    setErrores({});
    setError('');
    setDelResumen(desdeResumen);
    setPaso(p);
  };
  const avanzar = () => paso && irA(delResumen ? 'resumen' : pasoSiguiente(paso));

  /** «Siguiente»: lo que falta se dice aquí mismo. */
  function seguir() {
    const faltan: typeof errores = {};
    if (paso === 'que' && b.queLleva.trim().length < 3) faltan.queLleva = t.faltaQue;
    if (paso === 'recoger' && b.recoger.trim().length < 3) faltan.recoger = t.faltaRecoger;
    if (paso === 'entregar' && b.entregar.trim().length < 3) faltan.entregar = t.faltaEntregar;
    if (paso === 'cuando') {
      // Con la hora de la ciudad de recogida, nunca la del teléfono; si no se sabe, decide el servidor.
      if (!diaVale(b.dia, zonaHoraria)) faltan.dia = t.faltaDia;
      if (horaAMedias) faltan.hora = t.horaMala;
      else if (!b.hora && !b.cualquierHora) faltan.hora = t.faltaHora;
    }
    setErrores(faltan);
    if (!Object.keys(faltan).length) avanzar();
  }

  /** «Listo» en lo opcional. */
  function cerrarExtra() {
    const faltan: typeof errores = {};
    const kilos = kilosDelBorrador(b);
    if (extra === 'recibe') Object.assign(faltan, erroresDeQuienRecibe(b, pais, idioma));
    if (extra === 'peso' && b.peso && !(kilos >= 1 && kilos <= PESO_MAXIMO_KG))
      faltan.peso = t.pesoMalo;
    setErrores(faltan);
    if (!Object.keys(faltan).length) setExtra(null);
  }

  const anterior = paso && (delResumen ? 'resumen' : pasoAnterior(paso));
  // Cambiando una carga se entra por el resumen: de ahí, atrás es salir.
  const seSale = !paso || !anterior || (editando && paso === 'resumen');
  const atras = () => {
    if (extra) cerrarExtra();
    else if (seSale) volverDeCamiones();
    else irA(anterior);
  };
  // El botón «atrás» del teléfono hace lo mismo que la flecha. En la web no existe.
  useEffect(() => {
    if (Platform.OS === 'web' || (seSale && !extra)) return;
    const s = BackHandler.addEventListener('hardwareBackPress', () => {
      atras();
      return true;
    });
    return () => s.remove();
  });

  // A cuántos camiones les va a llegar: se cuenta en el resumen y otra vez si cambia algo que cuente.
  const cuentaAlcance = paso === 'resumen' && !extra && !editando && !camion && zona;
  const rutaAlcance = cuentaAlcance ? rutaDelAlcance(b, zona) : '';
  useEffect(() => {
    if (!rutaAlcance) return;
    let vivo = true;
    api
      .pedir<Alcance>('GET', rutaAlcance)
      .then((r) => vivo && setAlcance({ ruta: rutaAlcance, r }))
      // Sin el número el botón dice «Enviar mi pedido»: nunca frena.
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api, rutaAlcance]);
  const llega = alcance?.ruta === rutaAlcance ? alcance.r : null;

  async function enviar() {
    if (enviando || subida === 'subiendo') return;
    // Un borrador viejo puede traer un día que ya pasó, o un teléfono a medias.
    const falta = pasoQueFalta(b, zonaHoraria);
    if (falta !== 'resumen') return irA(falta, true);
    const malos = erroresDeQuienRecibe(b, pais, idioma);
    if (Object.keys(malos).length) {
      setErrores(malos);
      return setExtra('recibe');
    }
    // Guardar sin cambiar nada no molesta a nadie ni retira un acuerdo que ya le mandaron.
    if (editando && previa && !huboCambio(b, previa.valores)) {
      await borrador.limpiar();
      volverDeCamiones();
      return;
    }
    setEnviando(true);
    setError('');
    try {
      const datos = { ...datosDeLaCarga(b, zona, previa), ...(camion ? { camionId: camion } : {}) };
      const r = editando
        ? await api.pedir<Publicada>('PUT', `/datos/camiones/cargas/${editando}`, datos)
        : await api.pedir<Publicada>('POST', '/datos/camiones/cargas', datos);
      await borrador.limpiar();
      const destino = {
        pathname: '/haul/[id]',
        params: { id: r.id, corregida: r.ciudadCorregida?.nombre ?? '' },
      } as const;
      // Al cambiarla vuelve a la misma pantalla de la carga, no a una copia encima.
      if (editando) router.dismissTo(destino);
      else router.replace(destino);
    } catch (e) {
      setError(e instanceof ErrorApi && e.message ? e.message : t.sinRed);
      setEnviando(false);
    }
  }

  const titulo = editando ? t.cambiarTitulo : t.pedirUnCamion;
  if (suya)
    return (
      <YaTienesPedido
        carga={suya}
        idioma={idioma}
        otro={{ camion, zona: zonaPedida }}
        alCancelar={() => {
          setUltima(suya.id);
          setSuya(null);
        }}
      />
    );
  if (!paso)
    return (
      <PantallaDeCamiones titulo={titulo} idioma={idioma} testID="pantalla-publicar-carga">
        <EstadoDeCarga
          idioma={idioma}
          fallo={Boolean(error)}
          reintentar={() => {
            setError('');
            setIntento((n) => n + 1);
          }}
        />
      </PantallaDeCamiones>
    );

  if (extra) {
    const [nombre, pregunta] = tituloDelExtra(extra, idioma);
    return (
      <PantallaDeCamiones
        key={extra}
        titulo={nombre}
        idioma={idioma}
        alVolver={atras}
        testID={`camiones-pantalla-${extra}`}
        pie={<Boton texto={t.listo} alTocar={cerrarExtra} testID="camiones-extra-listo" />}
      >
        <Text style={LETRA.titulo} accessibilityRole="header">
          {pregunta}
        </Text>
        <ExtraDeLaCarga
          extra={extra}
          b={b}
          cambiar={cambiar}
          idioma={idioma}
          pais={pais}
          errores={errores}
          subida={subida}
          alSubir={setSubida}
        />
      </PantallaDeCamiones>
    );
  }

  /* eslint-disable security/detect-object-injection -- `paso` es una de cinco palabras fijas */
  const pregunta = {
    que: t.preguntaQue,
    recoger: t.preguntaRecoger,
    entregar: t.preguntaEntregar,
    cuando: t.preguntaCuando,
    resumen: t.revisa,
  }[paso];
  /* eslint-enable security/detect-object-injection */
  const lugar = paso === 'recoger' || paso === 'entregar' ? paso : null;
  const escrito = lugar === 'recoger' ? b.recoger : b.entregar;
  const conPunto = Boolean(lugar === 'recoger' ? b.puntoRecoger : b.puntoEntregar);
  return (
    <PantallaDeCamiones
      titulo={titulo}
      idioma={idioma}
      alVolver={atras}
      testID="pantalla-publicar-carga"
      pie={
        paso === 'resumen' ? (
          <>
            {error ? (
              <Text style={[LETRA.secundario, { color: COLOR.error }]} accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
            <AvisoDeSubida subida={subida} idioma={idioma} />
            <Boton
              texto={
                editando
                  ? t.guardarCambios
                  : camion
                    ? t.avisarle
                    : t.enviarA(llega?.camiones ?? null)
              }
              cargando={enviando || subida === 'subiendo'}
              alTocar={() => void enviar()}
              testID="camiones-enviar-carga"
            />
          </>
        ) : !lugar || conPunto ? (
          <Boton texto={t.siguiente} alTocar={seguir} testID="camiones-siguiente" />
        ) : undefined
      }
    >
      <Progreso paso={paso} />
      <Text style={LETRA.titulo} accessibilityRole="header">
        {pregunta}
      </Text>
      {paso === 'que' ? (
        <PreguntaQue b={b} cambiar={cambiar} idioma={idioma} error={errores.queLleva ?? ''} />
      ) : null}
      {lugar ? (
        <PreguntaLugar
          // Cada pregunta es una casilla nueva: se abre con su teclado.
          key={lugar}
          punta={lugar}
          b={b}
          cambiar={(parte) => {
            const ultima =
              lugar === 'recoger' ? ultimaVisita.current.recoger : ultimaVisita.current.entregar;
            if ((ultima ?? 0) === visita) cambiar(parte);
          }}
          idioma={idioma}
          error={(lugar === 'recoger' ? errores.recoger : errores.entregar) ?? ''}
          pais={pais}
          cerca={lugar === 'entregar' ? (b.puntoRecoger ?? centro) : centro}
          zona={zona}
          ciudad={ciudad?.nombre ?? ''}
          alTocar={avanzar}
          alSinPunto={(nombre) => {
            cambiar(
              lugar === 'recoger'
                ? { recoger: nombre, puntoRecoger: null }
                : { entregar: nombre, puntoEntregar: null },
            );
            setMarcando(lugar);
          }}
          alMapa={() => setMarcando(lugar)}
        />
      ) : null}
      {lugar && !conPunto && escrito.trim().length >= 3 ? (
        // Nadie se queda trabado: sin mapa, el lugar se manda con el nombre que escribió. Va al final y
        // no pegado al teclado: ahí le quitaba el sitio a la lista de barrios.
        <Boton secundario texto={t.sinMarcar} alTocar={seguir} testID="camiones-sin-marcar" />
      ) : null}
      {paso === 'cuando' ? (
        <PreguntaCuando
          b={b}
          cambiar={cambiar}
          idioma={idioma}
          error={errores.dia ?? ''}
          errorHora={errores.hora ?? ''}
          pais={pais}
          ciudad={ciudad?.nombre ?? previa?.carga.ciudad ?? ''}
          zonaHoraria={zonaHoraria}
          aMedias={(si) => {
            setHoraAMedias(si);
            setErrores({});
          }}
        />
      ) : null}
      {paso === 'resumen' ? (
        <>
          <ResumenCarga
            b={b}
            idioma={idioma}
            unSoloCamion={Boolean(camion || (editando && previa?.carga.camionId))}
            irA={(p) => irA(p, true)}
            abrir={(x) => {
              setErrores({});
              setExtra(x);
            }}
          />
          <Text style={LETRA.secundario} testID="camiones-a-quien">
            {editando
              ? t.siCambiaTodo
              : camion
                ? t.siDesconectado
                : llega?.camiones === 0
                  ? llega.deCualquiera
                    ? t.sinDeEseTipo(llega.deCualquiera)
                    : t.sinCamionesAhora
                  : t.contestanLosQueQuieran}
          </Text>
          {desdeFuera ? (
            <Text style={LETRA.secundario} testID="camiones-pago-desde-fuera">
              {idioma === 'es' ? FRASE_PAGO_DESDE_FUERA.es : FRASE_PAGO_DESDE_FUERA.en}
            </Text>
          ) : null}
        </>
      ) : null}
      {/* C-NUNCA-EN-BLANCO: una sola hoja con el pin, la de siempre. */}
      <Modal
        visible={marcando != null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setMarcando(null)}
        testID="camiones-punto-exacto"
      >
        {marcando ? (
          <PuntoExacto
            key={marcando}
            tipo={marcando === 'recoger' ? 'envio' : 'entrega'}
            inicial={{
              punto: marcando === 'recoger' ? b.puntoRecoger : b.puntoEntregar,
              ...partesDelLugar(marcando === 'recoger' ? b.recoger : b.entregar),
            }}
            cerca={centro}
            conApto={false}
            volver={() => setMarcando(null)}
            confirmar={(p) => {
              const recoge = marcando === 'recoger';
              // Lo que escribió manda sobre la calle que adivina el mapa: es su barrio.
              const suyo = partesDelLugar(recoge ? b.recoger : b.entregar).direccion.trim();
              const lugarFinal = conReferencia(suyo || p.direccion, lineaReferencia(p));
              cambiar(
                recoge
                  ? { recoger: lugarFinal, puntoRecoger: p.punto }
                  : { entregar: lugarFinal, puntoEntregar: p.punto },
              );
              setMarcando(null);
              avanzar();
            }}
          />
        ) : null}
      </Modal>
    </PantallaDeCamiones>
  );
}
