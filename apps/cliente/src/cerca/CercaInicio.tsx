import { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { type ServicioCerca, cercaDe, textosCerca } from '@tumbite/compartido';
import { C, COLOR, Text, useSesion } from '@tumbite/movil';
import type { Punto } from '../ubicacion';
import { BotonGrande } from '../viajes/BotonGrande';
import { IMG_VIAJE } from '../viajes/recursosViaje';
import { MapaCerca } from './MapaCerca';
import type { EstadoCerca } from './useCerca';
import { servicioParaIr } from './logicaCerca';

const ALTO_MAPA = 150;
const ALTO_LUGAR = 420;
/** El mapa del teléfono se monta un momento después: primero la portada, que tiene que responder. */
const MS_ANTES_DEL_MAPA = 700;

/**
 * C-CERCA-ANTES-DE-PEDIR, pantalla 1 (diseño aprobado por Richard el 30 dic 2026): en la portada, en
 * unos cuántos minutos llega una moto o un carro, un mapa pequeño con los libres, cuántos hay y «¿A
 * dónde vas?». Sin ubicación, sin cobertura o apagado, no sale nada y la portada queda como siempre.
 * `conTarjetas` en false: la portada ya tiene Moto y Carro en grande (la app de iPhone).
 */
export function CercaInicio({
  cerca,
  punto,
  conTarjetas = true,
}: {
  cerca: EstadoCerca;
  punto: Punto | null;
  conTarjetas?: boolean;
}) {
  const { idioma, usuario } = useSesion();
  const t = textosCerca(idioma);
  const [conMapa, setConMapa] = useState(false);
  useEffect(() => {
    const r = setTimeout(() => setConMapa(true), MS_ANTES_DEL_MAPA);
    return () => clearTimeout(r);
  }, []);
  const datos = cerca.datos;
  if (!punto || cerca.estado === 'no') return null;
  // Falta la primera respuesta: el lugar, vacío (si lo apagaron, no se vio aparecer y desaparecer).
  if (cerca.estado === 'cargando')
    return <View testID="cerca-lugar" style={{ height: conTarjetas ? ALTO_LUGAR : 290 }} />;
  const abiertos = (['moto', 'carro'] as const).filter((s) => !datos || cercaDe(datos, s).abierto);
  if (!abiertos.length) return null;
  const puntos = (s: ServicioCerca) =>
    datos && abiertos.includes(s) ? cercaDe(datos, s).puntos : [];
  const cuantos = (s: ServicioCerca) =>
    datos && abiertos.includes(s) ? cercaDe(datos, s).cuantos : 0;
  const nadie = datos != null && cuantos('moto') + cuantos('carro') === 0;
  const [verde, resto] = t.libres(cuantos('moto'), cuantos('carro'));
  const ir = (servicio: ServicioCerca, buscar: boolean) =>
    router.push({ pathname: '/ride', params: { servicio, ...(buscar ? { buscar: '1' } : {}) } });
  return (
    <View testID="cerca-inicio" style={{ paddingHorizontal: 16, marginTop: 20, gap: 12 }}>
      <Text
        accessibilityRole="header"
        style={{ fontSize: 18, fontWeight: '700', color: C.secundario }}
      >
        {t.muevete}
      </Text>
      {conTarjetas ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {abiertos.map((s) => {
            const min = datos ? cercaDe(datos, s).minutos : null;
            const linea = !datos ? ' ' : min != null ? t.aMinutos(min) : t.ninguno(s);
            return (
              <Pressable
                key={s}
                onPress={() => ir(s, false)}
                accessibilityRole="button"
                accessibilityLabel={`${t.nombre(s)}. ${linea}`}
                testID={`cerca-inicio-${s}`}
                style={({ pressed }) => ({
                  flex: 1,
                  backgroundColor: pressed ? '#ECEDEF' : COLOR.superficie,
                  borderRadius: 16,
                  padding: 10,
                  alignItems: 'center',
                })}
              >
                <Image
                  source={s === 'carro' ? IMG_VIAJE.carros.estandar : IMG_VIAJE.moto}
                  style={{ width: 84, height: 54 }}
                  resizeMode="contain"
                  accessibilityIgnoresInvertColors
                />
                <Text style={{ fontSize: 15, fontWeight: '700', color: C.secundario }}>
                  {t.nombre(s)}
                </Text>
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.2}
                  style={{
                    fontSize: 13,
                    fontWeight: min != null ? '700' : '400',
                    color: min != null ? C.exito : COLOR.textoSuave,
                  }}
                >
                  {linea}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {/* Sin sesión el servidor no da posiciones: van los minutos y cuántos hay, sin un mapa vacío. */}
      {!usuario ? null : conMapa ? (
        <MapaCerca
          yo={punto}
          motos={puntos('moto')}
          carros={puntos('carro')}
          alto={ALTO_MAPA}
          etiqueta={t.mapa}
        />
      ) : (
        <View style={{ height: ALTO_MAPA, borderRadius: 18, backgroundColor: '#E9EAEC' }} />
      )}
      <Text testID="cerca-inicio-libres" style={{ color: COLOR.textoSuave, fontSize: 14 }}>
        {!datos ? (
          ' '
        ) : nadie ? (
          t.nadie
        ) : (
          <>
            <Text style={{ color: C.exito, fontWeight: '700' }}>{verde}</Text> {resto}
          </>
        )}
      </Text>
      <BotonGrande
        texto={t.aDondeVas}
        testID="cerca-inicio-a-donde"
        alTocar={() => ir(servicioParaIr(datos, abiertos), true)}
      />
    </View>
  );
}
