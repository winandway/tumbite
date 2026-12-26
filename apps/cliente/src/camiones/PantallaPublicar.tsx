import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ErrorApi, LARGO_LUGAR, LARGO_QUE_LLEVA, esDia, useBorrador } from '@tumbite/compartido';
import {
  Boton,
  COLOR,
  Campo,
  CampoDireccion,
  CampoFecha,
  LETRA,
  Text,
  alSalirTelefono,
  almacenTelefono,
  useSesion,
} from '@tumbite/movil';
import { PantallaDeCamiones } from './Armazon';
import { hoyDelTelefono, textosCamiones } from './textos';

type Punto = { lat: number; lng: number } | null;
type Borrador = {
  queLleva: string;
  peso: string;
  recoger: string;
  entregar: string;
  dia: string;
  puntoRecoger: Punto;
  puntoEntregar: Punto;
};
const VACIO: Borrador = {
  queLleva: '',
  peso: '',
  recoger: '',
  entregar: '',
  dia: '',
  puntoRecoger: null,
  puntoEntregar: null,
};
/** Lo que puede cargar el camión más grande que se registra (el mismo tope del servidor). */
const PESO_MAXIMO_KG = 60_000;

/**
 * C-CAMIONES-CLASIFICADOS (26 dic 2026, dictado por Richard): el cliente publica su carga UNA vez (qué
 * lleva, de dónde a dónde y qué día) y el aviso les llega a todos los camiones de esa ciudad; o a uno
 * solo, si entró desde su ficha. Cuatro datos y un botón: sin casillas de aceptar ni pasos de más. Lo
 * escrito se guarda solo en el teléfono y vuelve si la persona sale y regresa.
 *
 * C-CAMIONES-DISENO-APROBADO: pantalla `publicar` de la demostración. «Cuánto pesa» es lo único añadido,
 * por orden de Richard del 26 dic 2026 (el aviso va solo a camiones que pueden con la carga): opcional.
 */
export function PantallaPublicar() {
  const { api, idioma, usuario } = useSesion();
  const t = textosCamiones(idioma);
  const params = useLocalSearchParams<{ zona?: string; camion?: string }>();
  const [ciudad, setCiudad] = useState<{ nombre: string; pais: string } | null>(null);
  const borrador = useBorrador<Borrador>({
    formulario: 'camiones-publicar-carga',
    cuenta: usuario?.id,
    inicial: VACIO,
    almacen: almacenTelefono,
    alSalir: alSalirTelefono,
  });
  const b = borrador.valores;
  const [errores, setErrores] = useState<Partial<Record<keyof Borrador, string>>>({});
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const zona = params.zona ?? '';
  // Cuántos camiones hay en la ciudad («Les llega a los 3 camiones de El Vigía»).
  const [cuantos, setCuantos] = useState(0);

  useEffect(() => {
    let vivo = true;
    void api
      .pedir<{
        ciudades: { id: string; nombre: string; pais: string }[];
      }>('GET', '/datos/camiones/ciudades')
      .then((r) => vivo && setCiudad(r.ciudades.find((c) => c.id === zona) ?? null))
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

  // Un borrador guardado antes de que existiera esta casilla no la trae.
  const peso = b.peso ?? '';
  const cambiar = (parte: Partial<Borrador>) => {
    borrador.setValores({ ...b, ...parte });
    setErrores({});
    setError('');
  };

  async function enviar() {
    if (enviando) return;
    const faltan: typeof errores = {};
    const kilos = Number(peso || '0');
    if (peso && !(kilos >= 1 && kilos <= PESO_MAXIMO_KG)) faltan.peso = t.pesoMalo;
    if (b.queLleva.trim().length < 3) faltan.queLleva = t.faltaQue;
    if (b.recoger.trim().length < 3) faltan.recoger = t.faltaRecoger;
    if (b.entregar.trim().length < 3) faltan.entregar = t.faltaEntregar;
    if (!esDia(b.dia) || b.dia < hoyDelTelefono()) faltan.dia = t.faltaDia;
    setErrores(faltan);
    if (Object.keys(faltan).length) return;
    setEnviando(true);
    setError('');
    try {
      const r = await api.pedir<{ id: string }>('POST', '/datos/camiones/cargas', {
        zonaId: zona,
        queLleva: b.queLleva.trim(),
        ...(peso ? { pesoKg: kilos } : {}),
        recoger: b.recoger.trim(),
        entregar: b.entregar.trim(),
        dia: b.dia,
        ...(b.puntoRecoger
          ? { recogerLat: b.puntoRecoger.lat, recogerLng: b.puntoRecoger.lng }
          : {}),
        ...(b.puntoEntregar
          ? { entregarLat: b.puntoEntregar.lat, entregarLng: b.puntoEntregar.lng }
          : {}),
        ...(params.camion ? { camionId: params.camion } : {}),
      });
      await borrador.limpiar();
      router.replace(`/haul/${r.id}`);
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : t.sinRed);
      setEnviando(false);
    }
  }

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
        onChangeText={(x) => cambiar({ peso: x.replace(/\D/g, '').slice(0, 6) })}
        keyboardType="number-pad"
        inputMode="numeric"
        error={errores.peso}
        testID="camiones-peso"
      />
      <CampoDireccion
        etiqueta={t.recoger}
        valor={b.recoger}
        cambiar={(recoger) => cambiar({ recoger, puntoRecoger: null })}
        alElegir={(d) => cambiar({ recoger: d.direccion, puntoRecoger: d.punto })}
        pais={ciudad?.pais ?? 'VE'}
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
        cerca={b.puntoRecoger}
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
      {/* Hoy o mañana, a un toque: lo más pedido no se escribe. */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(
          [
            [t.hoy, hoyDelTelefono()],
            [t.manana, hoyDelTelefono(new Date(), 1)],
          ] as const
        ).map(([nombre, dia]) => (
          <Pressable
            key={dia}
            onPress={() => cambiar({ dia })}
            accessibilityRole="button"
            accessibilityState={{ selected: b.dia === dia }}
            testID={`camiones-dia-${dia === hoyDelTelefono() ? 'hoy' : 'manana'}`}
            style={{
              minHeight: 44,
              paddingHorizontal: 18,
              justifyContent: 'center',
              borderRadius: 22,
              borderWidth: 1,
              borderColor: b.dia === dia ? COLOR.texto : COLOR.bordeFuerte,
              backgroundColor: b.dia === dia ? COLOR.texto : COLOR.blanco,
            }}
          >
            <Text style={[LETRA.tarjeta, { color: b.dia === dia ? COLOR.blanco : COLOR.texto }]}>
              {nombre}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={LETRA.secundario} testID="camiones-a-quien">
        {params.camion
          ? t.siDesconectado
          : !ciudad
            ? ''
            : peso
              ? t.aQuienConPeso(ciudad.nombre)
              : t.aQuien(cuantos, ciudad.nombre)}
      </Text>
    </PantallaDeCamiones>
  );
}
