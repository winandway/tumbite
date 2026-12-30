import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import {
  type Cerca,
  type CotizacionViaje,
  ErrorApi,
  type ServicioCerca,
  cercaDe,
  formatearMonto,
  horaDeLlegadaCerca,
  paisDelCodigoZona,
  textoLocal,
  textosCerca,
} from '@tumbite/compartido';
import { C, COLOR, Icono, Text, useSesion } from '@tumbite/movil';
import type { Punto } from '../ubicacion';
import { IMG_VIAJE } from '../viajes/recursosViaje';
import { aPagar, formaDePagoVigente, otroQueSiHay } from './logicaCerca';

/**
 * C-CERCA-ANTES-DE-PEDIR, pantallas 3 y 4: «Elige cómo ir». Una fila por servicio abierto con lo que
 * tarda en recogerte, a qué hora llegas y su precio real. Si de uno no hay nadie libre, su fila queda
 * apagada y lo dice; igual se puede tocar (pedir nunca se bloquea). Debajo, la forma de pago.
 */
export function ElegirComoIr({
  servicio,
  datos,
  precios,
  metodo,
  usarSaldo,
  alElegir,
  alCambiarPago,
}: {
  servicio: ServicioCerca;
  datos: Cerca;
  /** El precio de cada servicio: null = calculándolo; «no» = ese servicio no hace este trayecto. */
  precios: { moto: CotizacionViaje | 'no' | null; carro: CotizacionViaje | 'no' | null };
  metodo: string;
  usarSaldo: boolean;
  alElegir: (s: ServicioCerca) => void;
  alCambiarPago: () => void;
}) {
  const { idioma } = useSesion();
  const t = textosCerca(idioma);
  const precioDe = (s: ServicioCerca) => (s === 'carro' ? precios.carro : precios.moto);
  const filas = (['moto', 'carro'] as const).filter(
    (s) => s === servicio || (cercaDe(datos, s).abierto && precioDe(s) !== 'no'),
  );
  const mia = precioDe(servicio);
  // Su servicio se quedó sin nadie libre: no se cambia solo, se ofrece el otro aparte.
  const otro = otroQueSiHay({
    servicio,
    datos,
    precio: precioDe(servicio === 'moto' ? 'carro' : 'moto'),
  });
  const suPrecio = otro ? precioDe(otro) : null;
  return (
    <View style={{ gap: 10 }} testID="elegir-como-ir">
      <View style={{ gap: 10 }} accessibilityRole="radiogroup">
        {filas.map((s) => {
          const hay = cercaDe(datos, s);
          const cot = precioDe(s);
          const c = cot === 'no' ? null : cot;
          const elegida = s === servicio;
          const libre = hay.minutos != null;
          const bs = c ? textoLocal(c.enMano?.local ?? c.referencia, idioma) : '';
          const linea1 = hay.minutos != null ? t.teRecoge(hay.minutos) : t.ninguna(s);
          const linea2 =
            hay.minutos == null
              ? t.teAvisamos(s)
              : c
                ? t.llegas(
                    horaDeLlegadaCerca({
                      minutos: hay.minutos,
                      duracionS: c.duracionS,
                      idioma,
                      pais: paisDelCodigoZona(c.zona.id),
                    }),
                  )
                : ' ';
          const precio = c ? formatearMonto(aPagar(c, metodo), c.moneda, idioma) : '';
          return (
            <Pressable
              key={s}
              onPress={() => {
                if (!elegida) alElegir(s);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: elegida }}
              aria-checked={elegida}
              accessibilityLabel={[t.nombre(s), linea1, linea2.trim(), libre ? precio : '']
                .filter(Boolean)
                .join('. ')}
              testID={`como-ir-${s}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                borderRadius: 16,
                borderWidth: elegida ? 2 : 1,
                borderColor: elegida ? C.secundario : '#D9DBDF',
                backgroundColor: '#FFFFFF',
                // El borde de dos puntos no mueve lo de adentro.
                paddingVertical: elegida ? 11 : 12,
                paddingHorizontal: elegida ? 9 : 10,
              }}
            >
              <Image
                source={s === 'carro' ? IMG_VIAJE.carros.estandar : IMG_VIAJE.moto}
                style={{ width: 62, height: 46, opacity: libre ? 1 : 0.35 }}
                resizeMode="contain"
                accessibilityIgnoresInvertColors
              />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: C.secundario }}>
                  {t.nombre(s)}
                </Text>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: '700',
                    color: libre ? C.exito : COLOR.textoSuave,
                  }}
                >
                  {linea1}
                </Text>
                <Text style={{ fontSize: 12, color: COLOR.textoSuave }}>{linea2}</Text>
              </View>
              {/* Sin nadie libre, la fila solo dice eso (diseño aprobado); el precio sigue en el botón. */}
              {libre ? (
                <View style={{ alignItems: 'flex-end' }}>
                  <Text
                    testID={`como-ir-${s}-precio`}
                    style={{ fontSize: 16, fontWeight: '700', color: C.secundario }}
                  >
                    {precio || '…'}
                  </Text>
                  {bs ? <Text style={{ fontSize: 12, color: COLOR.textoSuave }}>{bs}</Text> : null}
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {otro ? (
        <Pressable
          onPress={() => alElegir(otro)}
          accessibilityRole="button"
          testID="cerca-ver-otro"
          style={({ pressed }) => ({
            minHeight: 48,
            borderRadius: 16,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 12,
            backgroundColor: pressed ? '#333333' : C.secundario,
          })}
        >
          <Text style={{ color: '#FFFFFF', fontWeight: '700', textAlign: 'center' }}>
            {t.ver(
              otro,
              suPrecio && suPrecio !== 'no'
                ? formatearMonto(aPagar(suPrecio, metodo), suPrecio.moneda, idioma)
                : '',
            )}
          </Text>
        </Pressable>
      ) : null}
      {mia && mia !== 'no' ? (
        <Pressable
          onPress={alCambiarPago}
          accessibilityRole="button"
          testID="como-ir-pago"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            minHeight: 44,
            paddingHorizontal: 4,
          }}
        >
          <Text style={{ flexShrink: 1, fontWeight: '700', color: C.secundario }}>
            {formaDePagoVigente(mia, { metodo, usarSaldo }, idioma)}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Text style={{ flexShrink: 1, color: COLOR.textoSuave }}>{t.cambiar}</Text>
            <Icono nombre="chevron-forward" tamano={16} color={COLOR.textoSuave} />
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Pantalla 4: «Avísame cuando haya una moto». Usa el aviso de siempre (C-SIN-CONDUCTORES-CERCA: uno
 * solo por la app, durante dos horas).
 */
export function BotonAvisame({ servicio, origen }: { servicio: ServicioCerca; origen: Punto }) {
  const { api, idioma } = useSesion();
  const t = textosCerca(idioma);
  const [estado, setEstado] = useState<'' | 'guardando' | 'listo'>('');
  const [error, setError] = useState('');
  async function avisame() {
    if (estado) return;
    setEstado('guardando');
    setError('');
    try {
      await api.pedir('POST', '/datos/viajes/avisame', {
        servicio,
        origen: { lat: origen.lat, lng: origen.lng },
      });
      setEstado('listo');
    } catch (x) {
      setEstado('');
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }
  if (estado === 'listo')
    return (
      <View
        style={{ flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 48 }}
        accessibilityLiveRegion="polite"
      >
        <Icono nombre="checkmark-circle" tamano={20} color={C.exito} />
        <Text testID="cerca-avisado" style={{ flex: 1, color: C.exito, fontWeight: '700' }}>
          {t.avisado}
        </Text>
      </View>
    );
  return (
    <View style={{ gap: 6 }}>
      <Pressable
        testID="cerca-avisame"
        accessibilityRole="button"
        accessibilityState={{ busy: estado === 'guardando' }}
        onPress={() => void avisame()}
        style={({ pressed }) => ({
          minHeight: 48,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: C.secundario,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 12,
          backgroundColor: pressed ? '#F2F2F2' : '#FFFFFF',
        })}
      >
        <Text style={{ color: C.secundario, fontWeight: '700', textAlign: 'center' }}>
          {t.avisame(servicio)}
        </Text>
      </Pressable>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: COLOR.error, fontSize: 13 }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
