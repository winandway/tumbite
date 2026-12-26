import { useState } from 'react';
import { Platform, Share, View } from 'react-native';
import { ErrorApi, enIdioma, numeroDeRecibo } from '@tumbite/compartido';
import { Boton, C, CodigoQR, Text, useSesion } from '@tumbite/movil';

/**
 * C-RECIBO-VIAJE (25 dic 2026, pedido de los clientes) — todos los países. «Entregar recibo»: el
 * conductor muestra un código QR y el pasajero lo escanea con su cámara para ver su «Recibo de
 * viaje» (con logo, para descargar en PDF o imprimir). También puede compartir el enlace desde su
 * teléfono. El conductor nunca ve el correo ni el celular del pasajero: solo el enlace del recibo.
 * Va en «Viaje terminado» y en cada viaje terminado de «Mis viajes».
 */
export const TEXTOS_ENTREGAR_RECIBO = {
  es: {
    entregar: 'Entregar recibo',
    escanea: 'El pasajero lo escanea con su cámara y ve su recibo.',
    compartir: 'Compartir enlace',
    ocultar: 'Ocultar',
    copiado: 'Enlace copiado',
    mensaje: (url: string) => `Recibo de tu viaje con Divoox: ${url}`,
  },
  en: {
    entregar: 'Give receipt',
    escanea: 'The rider scans it with their camera to see the receipt.',
    compartir: 'Share link',
    ocultar: 'Hide',
    copiado: 'Link copied',
    mensaje: (url: string) => `Your Divoox ride receipt: ${url}`,
  },
};

export function EntregarRecibo({ viajeId }: { viajeId: string }) {
  const { api, idioma } = useSesion();
  const t = enIdioma(TEXTOS_ENTREGAR_RECIBO, idioma);
  const [url, setUrl] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [error, setError] = useState('');

  async function abrir() {
    setError('');
    if (url) {
      setAbierto(true);
      return;
    }
    setCargando(true);
    try {
      const r = await api.pedir<{ url: string }>(
        'POST',
        `/datos/conductor/viajes/${viajeId}/recibo/enlace`,
        {},
      );
      setUrl(r.url);
      setAbierto(true);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setCargando(false);
    }
  }
  async function compartir() {
    const mensaje = t.mensaje(url);
    if (Platform.OS === 'web' && navigator.clipboard) {
      await navigator.clipboard.writeText(mensaje);
      setCopiado(true);
    } else await Share.share({ message: mensaje }).catch(() => undefined);
  }

  return (
    <View testID="entregar-recibo" style={{ gap: 8 }}>
      {abierto && url ? (
        <View
          testID="entregar-recibo-qr"
          style={{
            borderWidth: 1,
            borderColor: '#2a2a2a',
            borderRadius: 12,
            padding: 14,
            gap: 8,
            alignItems: 'center',
            backgroundColor: '#fff',
          }}
        >
          <CodigoQR texto={url} numero={numeroDeRecibo(viajeId)} tamano={208} />
          <Text style={{ color: '#666B73', textAlign: 'center' }}>{t.escanea}</Text>
          <View style={{ alignSelf: 'stretch', gap: 8 }}>
            <Boton
              texto={copiado ? t.copiado : t.compartir}
              alTocar={() => void compartir()}
              secundario
              testID="entregar-recibo-compartir"
            />
            <Boton
              texto={t.ocultar}
              alTocar={() => setAbierto(false)}
              secundario
              testID="entregar-recibo-ocultar"
            />
          </View>
        </View>
      ) : (
        <Boton
          texto={t.entregar}
          alTocar={() => void abrir()}
          cargando={cargando}
          secundario
          testID="entregar-recibo-abrir"
        />
      )}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: C.primario, fontWeight: '700' }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
