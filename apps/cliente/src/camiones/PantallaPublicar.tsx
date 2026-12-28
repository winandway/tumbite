import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  type CargaPublicada,
  ErrorApi,
  FRASE_PAGO_DESDE_FUERA,
  LARGO_LUGAR,
  LARGO_QUE_LLEVA,
  PISO_MAXIMO,
  llaveBorrador,
  nombreDePiso,
  useBorrador,
  ESTADOS_GUIA,
  TIPOS_DE_CARGA,
  type TipoDeCarga,
  type UnidadDePeso,
  kilosDe,
  pesoEnUnidad,
  unidadDePeso,
  lineaDeGuia,
  nombreDeTipoDeCarga,
} from '@tumbite/compartido';
import {
  Boton,
  COLOR,
  Campo,
  CampoDireccion,
  CampoFecha,
  LETRA,
  Opciones,
  Text,
  alSalirTelefono,
  almacenTelefono,
  useSesion,
} from '@tumbite/movil';
import { EstadoDeCarga, PantallaDeCamiones, volverDeCamiones } from './Armazon';
import { type Punto, diaVale, lugaresAlGuardar } from './logica';
import { textosCamiones } from './textos';

type Borrador = {
  queLleva: string;
  /** Como se escribió, en la unidad `pesoEn`: el borrador puede volver con la app en otro idioma. */
  peso: string;
  pesoEn?: UnidadDePeso;
  tipoCarga: string;
  guia: string;
  quienCarga: string;
  pisoRecoger: string;
  pisoEntregar: string;
  recoger: string;
  entregar: string;
  dia: string;
  puntoRecoger: Punto;
  puntoEntregar: Punto;
};
const VACIO: Borrador = {
  queLleva: '',
  peso: '',
  tipoCarga: '',
  guia: '',
  quienCarga: '',
  pisoRecoger: '',
  pisoEntregar: '',
  recoger: '',
  entregar: '',
  dia: '',
  puntoRecoger: null,
  puntoEntregar: null,
};
/** Lo que devuelve el servidor al publicar o cambiar una carga (los demás datos los lee la carga). */
type Ciudad = { id: string; nombre: string; pais: string; lat: number; lng: number };
type Publicada = { id: string; ciudadCorregida: { zonaId: string; nombre: string } | null };
/** La carga con los puntos y la ciudad de entrega que tiene el servidor (solo los recibe su dueño). */
type MiCarga = {
  carga: CargaPublicada;
  puntoRecoger: Punto;
  puntoEntregar: Punto;
  zonaEntregaId: string | null;
};
/** Lo que puede cargar el camión más grande que se registra (el mismo tope del servidor). */
const PESO_MAXIMO_KG = 60_000;
/** El borrador de una carga nueva. */
const FORMULARIO = 'camiones-publicar-carga';

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, dictado por Richard): el cliente publica su carga UNA vez (qué
 * lleva, de dónde a dónde y qué día) y el aviso les llega a todos los camiones de esa ciudad; o a uno
 * solo, si entró desde su ficha. Cuatro datos y un botón: sin casillas de aceptar ni pasos de más. Lo
 * escrito se guarda solo en el teléfono y vuelve si la persona sale y regresa.
 *
 * C-CAMIONES-DISENO-APROBADO: pantalla `publicar` de la demostración. «Cuánto pesa» es lo único añadido,
 * por orden de Richard del 26 dic 2026 (el aviso va solo a camiones que pueden con la carga): opcional.
 *
 * «Cambiar mi carga» es esta misma pantalla con sus datos puestos (`cambiar`). Quien viene de una carga
 * a la que nadie contesta y escoge otro camión tampoco escribe todo otra vez (`carga`).
 *
 * C-CAMIONES-SEGUIR-LA-CARGA (27 dic 2026, dictado por Richard): si ya tiene una carga abierta, va a esa;
 * si no, los datos de la última salen puestos. Lo que estaba a medio escribir manda sobre las dos cosas.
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
  const editando = params.cambiar ?? '';
  const deCarga = editando || params.carga || '';
  const textos = textosCamiones(idioma);
  const t = editando
    ? { ...textos, publicarTitulo: textos.cambiarCarga, publicarBoton: textos.guardarCambios }
    : textos;
  const [ciudad, setCiudad] = useState<Ciudad | null>(null);
  // C-CAMIONES-CERCA-DE-LA-CIUDAD: quien contrata desde otro país busca en la ciudad del flete, no en la suya.
  const centro = ciudad ? { lat: ciudad.lat, lng: ciudad.lng } : null;
  // Pide desde fuera de Venezuela: sabe antes de publicar cómo se paga.
  const [desdeFuera, setDesdeFuera] = useState(false);
  const borrador = useBorrador<Borrador>({
    formulario: deCarga ? `camiones-${editando ? 'cambiar' : 'copiar'}-${deCarga}` : FORMULARIO,
    cuenta: usuario?.id,
    inicial: VACIO,
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  const b = borrador.valores;
  const [errores, setErrores] = useState<Partial<Record<keyof Borrador, string>>>({});
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  // La carga de la que salen los datos: con ella se sabe la hora de su ciudad de recogida.
  const [previa, setPrevia] = useState<{
    carga: CargaPublicada;
    valores: Borrador;
    zonaEntregaId: string | null;
  } | null>(null);
  const zona = previa?.carga.zonaId ?? params.zona ?? '';
  // Sus cargas ya se miraron: hasta entonces no se enseña un formulario vacío que va a cambiar.
  const [mirado, setMirado] = useState(Boolean(deCarga));
  const [ultima, setUltima] = useState('');
  const origen = deCarga || ultima;
  const nombreCiudad = ciudad?.nombre ?? previa?.carga.ciudad ?? '';
  // Cuántos camiones hay en la ciudad («Les llega a los 3 camiones de El Vigía»).
  const [cuantos, setCuantos] = useState(0);

  useEffect(() => {
    let vivo = true;
    void api
      .pedir<{
        ciudades: Ciudad[];
        desdeFuera?: boolean;
      }>('GET', '/datos/camiones/ciudades')
      .then((r) => {
        if (!vivo) return;
        setCiudad(r.ciudades.find((c) => c.id === zona) ?? null);
        setDesdeFuera(r.desdeFuera === true);
      })
      .catch(() => undefined);
    if (zona)
      void api
        .pedir<{ camiones: unknown[] }>('GET', `/datos/camiones?zona=${zona}`)
        .then((r) => vivo && setCuantos(r.camiones.length))
        .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api, zona]);

  // Si no se pudieron traer sus datos, tocar el botón los pide otra vez.
  const [intento, setIntento] = useState(0);
  const { cargarBase } = borrador;
  const cuenta = usuario?.id;
  const { zona: zonaPedida = '', camion = '', otroDia = '', otraCiudad: enOtra = '' } = params;
  useEffect(() => {
    if (deCarga) return;
    let vivo = true;
    void Promise.all([
      api.pedir<{ cargas: CargaPublicada[] }>('GET', '/datos/camiones/cargas/mias'),
      // Se lee aquí mismo: si hay algo a medio escribir se sabe antes de decidir, no después.
      Promise.resolve(almacenTelefono.leer(llaveBorrador(FORMULARIO, cuenta))).catch(() => null),
    ])
      .then(([{ cargas }, aMedias]) => {
        if (!vivo) return;
        const abiertas = cargas.filter((c) => c.estado === 'abierta');
        const suya = abiertas.find((c) => c.camionId === camion) ?? abiertas[0];
        if (aMedias || !cargas[0]) return setMirado(true);
        if (!suya) return setUltima(cargas[0].id);
        router.replace({
          pathname: '/haul/[id]',
          params: {
            id: suya.id,
            abierta: '1',
            ...(camion && camion !== suya.camionId ? { pedido: camion } : {}),
            ...(zonaPedida && zonaPedida !== suya.zonaId ? { enZona: zonaPedida } : {}),
          },
        });
      })
      // Sin conexión el formulario sale igual, en blanco o con lo que estaba escribiendo.
      .catch(() => vivo && setMirado(true));
    return () => {
      vivo = false;
    };
  }, [api, camion, cuenta, deCarga, zonaPedida]);
  useEffect(() => {
    if (!origen) return;
    let vivo = true;
    void (async () => {
      try {
        const {
          carga: g,
          puntoRecoger,
          puntoEntregar,
          zonaEntregaId,
        } = await api.pedir<MiCarga>('GET', `/datos/camiones/cargas/${origen}`);
        if (!vivo) return;
        // Escogió otra ciudad: la recogida de la carga anterior no es de ahí. Un camión de una ciudad
        // cercana para la misma carga sí la conserva.
        const otraCiudad = (!deCarga || enOtra) && zonaPedida && zonaPedida !== g.zonaId;
        const valores: Borrador = {
          queLleva: g.queLleva,
          peso: g.pesoKg ? String(g.pesoKg) : '',
          pesoEn: 'kg',
          tipoCarga: g.tipoCarga ?? '',
          guia: g.guia ?? '',
          quienCarga: g.quienCarga ?? '',
          pisoRecoger: String(g.pisoRecoger ?? ''),
          pisoEntregar: String(g.pisoEntregar ?? ''),
          recoger: otraCiudad ? '' : g.recoger,
          entregar: g.entregar,
          // Al publicar otra, un día que ya pasó no sirve: es lo único que le falta escoger.
          dia: editando || (!otroDia && diaVale(g.dia, g.zonaHoraria)) ? g.dia : '',
          puntoRecoger: otraCiudad ? null : puntoRecoger,
          puntoEntregar,
        };
        setError('');
        setPrevia({
          carga: otraCiudad ? { ...g, zonaId: zonaPedida, ciudad: '', zonaHoraria: undefined } : g,
          valores,
          zonaEntregaId,
        });
        cargarBase(valores);
      } catch (e) {
        // La última solo ahorra escribir: si no llega, el formulario sale igual y sin error.
        if (vivo && deCarga)
          setError(e instanceof ErrorApi ? e.message : textosCamiones(idioma).sinRed);
      } finally {
        if (vivo) setMirado(true);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [api, cargarBase, deCarga, editando, enOtra, idioma, intento, origen, otroDia, zonaPedida]);

  // Un borrador guardado antes de que existiera esta casilla no la trae.
  const enIdioma = idioma === 'en' ? 'en' : 'es';
  const unidad = unidadDePeso(enIdioma);
  const kilos = kilosDe(Number(b.peso || 0), b.pesoEn ?? 'kg');
  const peso =
    b.peso && (b.pesoEn ?? 'kg') !== unidad ? String(pesoEnUnidad(kilos, unidad)) : (b.peso ?? '');
  const linea = lineaDeGuia((b.tipoCarga || null) as TipoDeCarga | null, enIdioma);
  const pisos = Array.from({ length: PISO_MAXIMO + 1 }, (_, n) => ({
    valor: String(n),
    texto: nombreDePiso(n, idioma === 'en' ? 'en' : 'es'),
  }));
  const cambiar = (parte: Partial<Borrador>) => {
    borrador.setValores({ ...b, ...parte });
    setErrores({});
    setError('');
  };

  async function enviar() {
    if (enviando) return;
    // Sin sus datos no se guarda: borraría lo que ya tenía la carga.
    if (editando && !previa) {
      setError(t.sinRed);
      setIntento((n) => n + 1);
      return;
    }
    const faltan: typeof errores = {};
    if (peso && !(kilos >= 1 && kilos <= PESO_MAXIMO_KG)) faltan.peso = t.pesoMalo;
    if (b.queLleva.trim().length < 3) faltan.queLleva = t.faltaQue;
    if (b.recoger.trim().length < 3) faltan.recoger = t.faltaRecoger;
    if (b.entregar.trim().length < 3) faltan.entregar = t.faltaEntregar;
    // Con la hora de la ciudad de recogida, nunca la del teléfono; si no se sabe, decide el servidor.
    if (!diaVale(b.dia, previa?.carga.zonaHoraria)) faltan.dia = t.faltaDia;
    setErrores(faltan);
    if (Object.keys(faltan).length) return;
    const cambio =
      previa &&
      (kilos !== kilosDe(Number(previa.valores.peso || 0), 'kg') ||
        (
          [
            'queLleva',
            'tipoCarga',
            'guia',
            'quienCarga',
            'pisoRecoger',
            'pisoEntregar',
            'recoger',
            'entregar',
            'dia',
          ] as const
        ).some(
          // eslint-disable-next-line security/detect-object-injection -- `k` es uno de nueve campos fijos
          (k) => String(b[k] ?? '').trim() !== previa.valores[k],
        ));
    // Guardar sin cambiar nada no molesta a nadie ni retira un acuerdo que ya le mandaron.
    if (editando && !cambio) {
      await borrador.limpiar();
      volverDeCamiones();
      return;
    }
    setEnviando(true);
    setError('');
    try {
      const lugares = lugaresAlGuardar(
        b,
        previa && { ...previa.valores, zonaEntregaId: previa.zonaEntregaId },
      );
      const datos = {
        zonaId: zona,
        queLleva: b.queLleva.trim(),
        ...(peso ? { pesoKg: kilos } : {}),
        ...(b.tipoCarga ? { tipoCarga: b.tipoCarga } : {}),
        ...(b.guia ? { guia: b.guia } : {}),
        ...(b.quienCarga ? { quienCarga: b.quienCarga } : {}),
        ...(b.pisoRecoger ? { pisoRecoger: Number(b.pisoRecoger) } : {}),
        ...(b.pisoEntregar ? { pisoEntregar: Number(b.pisoEntregar) } : {}),
        recoger: b.recoger.trim(),
        entregar: b.entregar.trim(),
        dia: b.dia,
        ...(lugares.puntoRecoger
          ? { recogerLat: lugares.puntoRecoger.lat, recogerLng: lugares.puntoRecoger.lng }
          : {}),
        ...(lugares.puntoEntregar
          ? { entregarLat: lugares.puntoEntregar.lat, entregarLng: lugares.puntoEntregar.lng }
          : {}),
        ...(lugares.zonaEntregaId ? { zonaEntregaId: lugares.zonaEntregaId } : {}),
        ...(params.camion ? { camionId: params.camion } : {}),
      };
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
      setError(e instanceof ErrorApi ? e.message : t.sinRed);
      setEnviando(false);
    }
  }

  if (!mirado)
    return (
      <PantallaDeCamiones
        titulo={t.publicarTitulo}
        idioma={idioma}
        testID="pantalla-publicar-carga"
      >
        <EstadoDeCarga idioma={idioma} fallo={false} reintentar={() => undefined} />
      </PantallaDeCamiones>
    );
  return (
    <PantallaDeCamiones
      titulo={t.publicarTitulo}
      idioma={idioma}
      testID="pantalla-publicar-carga"
      pie={
        <>
          {error ? (
            <Text style={[LETRA.secundario, { color: COLOR.error }]} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <Boton
            texto={params.camion ? t.avisarle : t.publicarBoton}
            cargando={enviando}
            alTocar={() => void enviar()}
            testID="camiones-enviar-carga"
          />
        </>
      }
    >
      <Text style={LETRA.titulo} accessibilityRole="header">
        {t.queNecesitas}
      </Text>
      {/* C-CAMIONES-PERMISOS: de un toque y opcional; la línea orienta, no obliga a nada. */}
      <Opciones
        pregunta={t.tipoCarga}
        opciones={TIPOS_DE_CARGA.map((valor) => ({
          valor,
          texto: nombreDeTipoDeCarga(valor, enIdioma),
        }))}
        valor={b.tipoCarga ?? ''}
        cambiar={(tipoCarga) => cambiar({ tipoCarga, guia: '' })}
        testID="camiones-tipo-carga"
      />
      {linea ? (
        <View style={{ gap: 8 }}>
          <Text style={LETRA.secundario} testID="camiones-linea-guia">
            {linea}
          </Text>
          <Opciones
            etiqueta={t.comoVaLaGuia}
            opciones={ESTADOS_GUIA.map((valor) => ({
              valor,
              // eslint-disable-next-line security/detect-object-injection -- `valor` es una de tres palabras fijas
              texto: t.guias[valor],
            }))}
            valor={b.guia ?? ''}
            cambiar={(guia) => cambiar({ guia })}
            testID="camiones-guia"
          />
        </View>
      ) : null}
      <Campo
        etiqueta={t.queLlevas}
        placeholder={t.queLlevasEjemplo}
        value={b.queLleva}
        onChangeText={(queLleva) => cambiar({ queLleva })}
        maxLength={LARGO_QUE_LLEVA}
        multiline
        error={errores.queLleva}
        testID="camiones-que-llevas"
      />
      <Campo
        etiqueta={t.peso}
        value={peso}
        onChangeText={(x) => cambiar({ peso: x.replace(/\D/g, '').slice(0, 6), pesoEn: unidad })}
        keyboardType="number-pad"
        inputMode="numeric"
        error={errores.peso}
        testID="camiones-peso"
      />
      <Opciones
        pregunta={t.quienCarga}
        opciones={[
          { valor: 'cliente', texto: t.yoCargo },
          { valor: 'conductor', texto: t.queLleveAyudantes },
        ]}
        valor={b.quienCarga ?? ''}
        cambiar={(quienCarga) => cambiar({ quienCarga })}
        testID="camiones-quien-carga"
      />
      <Opciones
        pregunta={t.pisoRecoger}
        opciones={pisos}
        valor={b.pisoRecoger ?? ''}
        cambiar={(pisoRecoger) => cambiar({ pisoRecoger })}
        testID="camiones-piso-recoger"
      />
      <Opciones
        pregunta={t.pisoEntregar}
        opciones={pisos}
        valor={b.pisoEntregar ?? ''}
        cambiar={(pisoEntregar) => cambiar({ pisoEntregar })}
        testID="camiones-piso-entregar"
      />
      <CampoDireccion
        etiqueta={t.recoger}
        valor={b.recoger}
        cambiar={(recoger) => cambiar({ recoger, puntoRecoger: null })}
        alElegir={(d) => cambiar({ recoger: d.direccion, puntoRecoger: d.punto })}
        pais={ciudad?.pais ?? 'VE'}
        cerca={centro}
        maxLength={LARGO_LUGAR}
        error={errores.recoger}
        testID="camiones-recoger"
      />
      <CampoDireccion
        etiqueta={t.entregar}
        valor={b.entregar}
        cambiar={(entregar) => cambiar({ entregar, puntoEntregar: null })}
        alElegir={(d) => cambiar({ entregar: d.direccion, puntoEntregar: d.punto })}
        pais={ciudad?.pais ?? 'VE'}
        cerca={b.puntoRecoger ?? centro}
        maxLength={LARGO_LUGAR}
        error={errores.entregar}
        testID="camiones-entregar"
      />
      <CampoFecha
        etiqueta={t.dia}
        valor={b.dia}
        cambiar={(dia) => cambiar({ dia })}
        idioma={idioma}
        pais={ciudad?.pais ?? 'VE'}
        error={errores.dia}
        testID="camiones-dia"
      />
      {nombreCiudad ? (
        <Text style={LETRA.secundario} testID="camiones-dia-hora">
          {t.diaEnHora(nombreCiudad)}
        </Text>
      ) : null}
      <Text style={LETRA.secundario} testID="camiones-a-quien">
        {editando
          ? t.siCambias
          : params.camion
            ? t.siDesconectado
            : !ciudad
              ? ''
              : peso
                ? t.aQuienConPeso(ciudad.nombre)
                : t.aQuien(cuantos, ciudad.nombre)}
      </Text>
      {desdeFuera ? (
        <Text style={LETRA.secundario} testID="camiones-pago-desde-fuera">
          {idioma === 'es' ? FRASE_PAGO_DESDE_FUERA.es : FRASE_PAGO_DESDE_FUERA.en}
        </Text>
      ) : null}
    </PantallaDeCamiones>
  );
}
