import { useState } from 'react';
import { Pressable, View } from 'react-native';
import {
  ErrorApi,
  type Referencia,
  enIdioma,
  formatearMonto,
  textoReferencia,
} from '@tumbite/compartido';
import { Boton, C, CampoDireccion, useSesion, Text } from '@tumbite/movil';
import { Tarjeta } from '../comida/piezas';
import { TEXTOS_MOTO } from './textos';

/**
 * C-CAMBIAR-DESTINO (2 dic 2026, todos los países): el pasajero cambia el destino con el viaje
 * pedido o en marcha, como «Change destination» de Uber y «Editar ruta» de DiDi. Primero ve el precio
 * nuevo (lo calcula el servidor con la tarifa de su cotización) y solo cambia cuando confirma. La
 * dirección sale SIEMPRE del buscador único (C-DIRECCION-SUGERENCIAS).
 */
type Cambio = {
  totalActual: number;
  totalNuevo: number;
  moneda: string;
  permitido: boolean;
  motivo: string | null;
  aplicado: boolean;
};

type Escrito = { direccion: string; lat: number | null; lng: number | null };

export function CambiarDestino({
  viajeId,
  destino,
  puedeCambiar,
  conParadas,
  cerca,
  alCambiar,
  enLinea = false,
}: {
  viajeId: string;
  destino: { direccion: string; lat: number; lng: number };
  puedeCambiar: boolean;
  /** Si el viaje tiene paradas, se dice que se quedan como están. */
  conParadas: boolean;
  cerca: { lat: number; lng: number } | null;
  alCambiar: () => void;
  /** Dentro de la tarjeta de la recogida y el destino: sin tarjeta propia ni repetir la dirección. */
  enLinea?: boolean;
}) {
  const { api, idioma } = useSesion();
  const t = enIdioma(TEXTOS_MOTO, idioma);
  const [editando, setEditando] = useState(false);
  const [escrito, setEscrito] = useState<Escrito>({ direccion: '', lat: null, lng: null });
  const [vista, setVista] = useState<{ cambio: Cambio; referencia: Referencia | null } | null>(
    null,
  );
  const [error, setError] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const [listo, setListo] = useState(false);

  function abrir() {
    setEscrito({ direccion: '', lat: null, lng: null });
    setVista(null);
    setError('');
    setListo(false);
    setEditando(true);
  }

  async function pedir(confirmar: boolean) {
    const { lat, lng } = escrito;
    if (lat == null || lng == null || escrito.direccion.trim().length < 3)
      return setError(t.faltaDestinoNuevo);
    setError('');
    setTrabajando(true);
    try {
      const r = await api.pedir<{ cambio: Cambio; referencia?: Referencia | null }>(
        'POST',
        `/datos/viajes/${viajeId}/destino`,
        {
          destino: { lat, lng, direccion: escrito.direccion.trim() },
          confirmar,
          ...(confirmar && vista ? { totalVisto: vista.cambio.totalNuevo } : {}),
        },
      );
      if (r.cambio.aplicado) {
        setEditando(false);
        setVista(null);
        setListo(true);
        alCambiar();
      } else setVista({ cambio: r.cambio, referencia: r.referencia ?? null });
    } catch (x) {
      // Si el precio cambió entre medio, se vuelve a pedir la vista con el precio de ahora.
      setVista(null);
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setTrabajando(false);
    }
  }

  if (!puedeCambiar && !listo) return null;
  const monto = (m: number, moneda: string) => formatearMonto(m, moneda, idioma);
  const contenido = (
    <View testID="viaje-destino" style={{ gap: 8, marginTop: enLinea ? 8 : 0 }}>
      {enLinea ? null : (
        <>
          <Text style={{ fontWeight: '700', color: C.secundario, fontSize: 16 }}>
            {t.destinoTitulo}
          </Text>
          <Text testID="viaje-destino-actual" style={{ color: C.secundario }}>
            {destino.direccion}
          </Text>
        </>
      )}
      {listo ? (
        <Text testID="viaje-destino-listo" style={{ color: C.exito, fontWeight: '700' }}>
          {t.destinoCambiado}
        </Text>
      ) : null}
      {puedeCambiar && !editando ? (
        <Pressable
          onPress={abrir}
          accessibilityRole="button"
          testID="viaje-destino-cambiar"
          style={{ paddingVertical: 8, minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={{ color: C.secundario, fontWeight: '700', fontSize: 16 }}>
            {t.cambiarDestino}
          </Text>
        </Pressable>
      ) : null}
      {editando ? (
        <View style={{ gap: 8 }}>
          <CampoDireccion
            etiqueta={t.destinoNuevo}
            placeholder={t.destinoNuevoAyuda}
            valor={escrito.direccion}
            // Al escribir de nuevo, el punto anterior ya no vale: hay que elegir una sugerencia.
            cambiar={(x) => {
              setEscrito({ direccion: x, lat: null, lng: null });
              setVista(null);
            }}
            alElegir={(d) => {
              setEscrito({
                direccion: d.direccion || escrito.direccion,
                lat: d.punto.lat,
                lng: d.punto.lng,
              });
              setVista(null);
            }}
            cerca={cerca}
            testID="viaje-destino-nuevo"
          />
          {conParadas ? (
            <Text style={{ color: '#666B73', fontSize: 13 }}>{t.destinoParadasSeQuedan}</Text>
          ) : null}
          {vista ? (
            <View testID="viaje-destino-precio" style={{ gap: 2 }}>
              <Text style={{ color: '#666B73', fontWeight: '700' }}>{t.precioNuevo}</Text>
              <Text style={{ fontSize: 28, fontWeight: '700', color: C.secundario }}>
                {monto(vista.cambio.totalNuevo, vista.cambio.moneda)}
              </Text>
              {vista.referencia ? (
                <Text style={{ color: '#666B73', fontWeight: '700' }}>
                  {textoReferencia(vista.referencia, idioma)}
                </Text>
              ) : null}
              <Text style={{ color: '#666B73' }}>
                {t.precioAntes} {monto(vista.cambio.totalActual, vista.cambio.moneda)}
              </Text>
              {vista.cambio.motivo ? (
                <Text accessibilityRole="alert" style={{ color: C.primario, fontWeight: '700' }}>
                  {vista.cambio.motivo}
                </Text>
              ) : null}
            </View>
          ) : null}
          {error ? (
            <Text accessibilityRole="alert" style={{ color: C.primario, fontWeight: '700' }}>
              {error}
            </Text>
          ) : null}
          {vista && vista.cambio.permitido ? (
            <Boton
              texto={t.confirmarParadas}
              alTocar={() => void pedir(true)}
              cargando={trabajando}
              exito
              testID="viaje-destino-confirmar"
            />
          ) : (
            <Boton
              texto={t.verPrecioNuevo}
              alTocar={() => void pedir(false)}
              cargando={trabajando}
              testID="viaje-destino-ver-precio"
            />
          )}
          <Pressable
            onPress={() => setEditando(false)}
            accessibilityRole="button"
            testID="viaje-destino-no-cambiar"
            style={{ paddingVertical: 8, minHeight: 44, justifyContent: 'center' }}
          >
            <Text style={{ color: '#666B73', fontWeight: '700', textAlign: 'center' }}>
              {t.noCambiar}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
  return enLinea ? contenido : <Tarjeta>{contenido}</Tarjeta>;
}
