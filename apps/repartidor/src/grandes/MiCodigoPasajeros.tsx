import { useEffect, useState } from 'react';
import { Linking, Share, View } from 'react-native';
import {
  type Api,
  ErrorApi,
  type Idioma,
  enIdioma,
  textoDistanciaCorta,
} from '@tumbite/compartido';
import { Boton, C, CodigoQR, Text } from '@tumbite/movil';

/**
 * C-VIAJE-DIRECTO (17 dic 2026, orden de Richard; nace en la fila de taxis de noche de El Vigía) —
 * todos los países. «Mi código para pasajeros»: el número que el conductor dicta («0428») en grande
 * y su QR. El pasajero que ya está con él lo escribe en Divoox (o escanea el QR, que abre «Pedir
 * viaje» con él ya buscado) y el viaje le llega SOLO a él por un minuto. Precio, comisión y bono: los
 * de siempre.
 */
const T = {
  es: {
    titulo: 'Mi código para pasajeros',
    explica: (s: number) =>
      `Cuando el pasajero ya está contigo, dile este código. Lo escribe en Divoox al pedir el viaje (o escanea el QR) y el viaje te llega solo a ti por ${s} segundos.`,
    dicta: 'Dicta este número',
    escanea: 'O que escanee este QR con la cámara',
    reglas: 'Cómo funciona',
    regla1: (cuanto: string) =>
      `Tienes que estar conectado y a ${cuanto} o menos del punto de recogida.`,
    regla2: 'Si no lo aceptas a tiempo, el viaje pasa al conductor más cercano.',
    regla3: 'Cobra solo el precio que marca Divoox: es el mismo de siempre.',
    regla4: 'Quedas como su conductor de confianza para sus próximos viajes.',
    compartir: 'Compartir mi enlace',
    whatsapp: 'Mandar por WhatsApp',
    mensaje: (corto: string, enlace: string) =>
      `Pide tu viaje conmigo en Divoox: escribe mi código ${corto} al pedir, o abre este enlace: ${enlace}`,
    sinCodigo:
      'Tu código aparece cuando tu cuenta tiene su ciudad. Si no lo ves, escríbele a soporte.',
    cargando: 'Cargando…',
  },
  en: {
    titulo: 'My rider code',
    explica: (s: number) =>
      `When the rider is already with you, tell them this code. They enter it in Divoox when requesting the ride (or scan the QR), and the ride comes only to you for ${s} seconds.`,
    dicta: 'Tell them this number',
    escanea: 'Or have them scan this QR with their camera',
    reglas: 'How it works',
    regla1: (cuanto: string) => `You must be online and within ${cuanto} of the pickup point.`,
    regla2: 'If you don’t accept in time, the ride goes to the nearest driver.',
    regla3: 'Charge only the price Divoox shows: it’s the usual price.',
    regla4: 'You become their trusted driver for their next rides.',
    compartir: 'Share my link',
    whatsapp: 'Send on WhatsApp',
    mensaje: (corto: string, enlace: string) =>
      `Ride with me on Divoox: enter my code ${corto} when you request, or open this link: ${enlace}`,
    sinCodigo:
      'Your code shows up once your account has its city. If you don’t see it, contact support.',
    cargando: 'Loading…',
  },
};

export type CodigoPasajeros = {
  codigo: string | null;
  corto: string | null;
  enlace: string | null;
  segundos: number;
  metros: number;
};

export const RUTA_CODIGO_PASAJEROS = '/datos/repartidor/codigo-pasajeros';

const tarjeta = {
  borderWidth: 1,
  borderColor: '#2a2a2a',
  borderRadius: 12,
  padding: 16,
  gap: 8,
  backgroundColor: '#fff',
} as const;

export function MiCodigoPasajeros({
  api,
  idioma,
  datosFijos,
  pais = null,
}: {
  api: Api;
  idioma: Idioma;
  /** C-OFERTA-EN-MILLAS: el país de la zona del conductor decide pies o metros. */
  pais?: string | null;
  /** Para pruebas y capturas. */
  datosFijos?: CodigoPasajeros;
}) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<CodigoPasajeros | null>(datosFijos ?? null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (datosFijos) return;
    let vivo = true;
    api
      .pedir<CodigoPasajeros>('GET', RUTA_CODIGO_PASAJEROS)
      .then((d) => {
        if (vivo) setDatos(d);
      })
      .catch((x: unknown) => {
        if (vivo) setError(x instanceof ErrorApi ? x.message : String(x));
      });
    return () => {
      vivo = false;
    };
  }, [api, datosFijos]);
  if (!datos)
    return (
      <View style={{ padding: 16 }}>
        <Text
          accessibilityRole={error ? 'alert' : undefined}
          style={{ color: error ? C.primario : '#666B73' }}
        >
          {error || t.cargando}
        </Text>
      </View>
    );
  const { corto, enlace } = datos;
  return (
    <View style={{ padding: 16, gap: 12 }} testID="mi-codigo-pasajeros">
      <Text style={{ fontSize: 22, fontWeight: '800', color: C.secundario }}>{t.titulo}</Text>
      <Text style={{ color: '#666B73' }}>{t.explica(datos.segundos)}</Text>
      {corto && enlace ? (
        <View style={[tarjeta, { alignItems: 'center' }]} testID="mi-codigo-tarjeta">
          <Text style={{ color: '#666B73' }}>{t.dicta}</Text>
          <Text
            testID="mi-codigo-numero"
            accessibilityLabel={corto.split('').join(' ')}
            style={{
              fontSize: 64,
              lineHeight: 72,
              fontWeight: '900',
              letterSpacing: 6,
              color: C.secundario,
            }}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {corto}
          </Text>
          <Text style={{ color: '#666B73', marginTop: 8 }}>{t.escanea}</Text>
          <CodigoQR texto={enlace} numero={datos.codigo ?? corto} tamano={200} />
        </View>
      ) : (
        <View style={tarjeta}>
          <Text style={{ color: C.secundario }}>{t.sinCodigo}</Text>
        </View>
      )}
      <View style={tarjeta} testID="mi-codigo-reglas">
        <Text style={{ fontWeight: '800', color: C.secundario }}>{t.reglas}</Text>
        {[
          t.regla1(textoDistanciaCorta(datos.metros, idioma, pais)),
          t.regla2,
          t.regla3,
          t.regla4,
        ].map((r) => (
          <Text key={r} style={{ color: C.secundario }}>
            • {r}
          </Text>
        ))}
      </View>
      {corto && enlace ? (
        <>
          <Boton
            texto={t.whatsapp}
            alTocar={() => {
              const mensaje = t.mensaje(corto, enlace);
              const url = `https://wa.me/?text=${encodeURIComponent(mensaje)}`;
              void Linking.openURL(url).catch(() => Share.share({ message: mensaje }));
            }}
          />
          <Boton
            texto={t.compartir}
            secundario
            alTocar={() => void Share.share({ message: t.mensaje(corto, enlace) })}
          />
        </>
      ) : null}
    </View>
  );
}
