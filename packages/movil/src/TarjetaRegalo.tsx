import { useEffect, useState } from 'react';
import { Image, Platform, View, type ViewStyle } from 'react-native';
import { type QuienRegalo, type RegaloCuenta, textosRegalo } from '@tumbite/compartido';
import { Icono, Text } from './diseno';
import { useSesion } from './sesion';
import logoOscuro from '../assets/marca/logo-oscuro.png';

/**
 * C-REGALO-TODAS + C-TARJETA-VIRTUAL (1 dic 2026, Richard: «Yo quería una tarjeta… como una tarjeta de
 * crédito, pero que se vea una tarjeta virtual, con los $5 cargados, con su loguito… como aparece en
 * el video»). La MISMA tarjeta en la app de clientes, en Driver y en Merchant, en Inicio y en Cuenta.
 * Proporción de tarjeta de crédito (85,6 × 54 mm), degradado de la marca (negro → rojo: el logo con la
 * X roja nunca va sobre fondo rojo), el logo de Divoox, «Tarjeta regalo», el monto grande, un brillo
 * suave y el nombre. Debajo, para qué sirve y, si hace falta, qué le falta. Cada regalo futuro se suma
 * aquí: el monto es el saldo de regalo acumulado que manda el servidor (GET /cuentas/yo/regalo).
 */
const DEGRADADO = 'linear-gradient(135deg, #101010 0%, #3A0A0E 38%, #C20A1A 78%, #F20D20 100%)';
const fondo: ViewStyle = (
  Platform.OS === 'web'
    ? { backgroundImage: DEGRADADO }
    : { experimental_backgroundImage: DEGRADADO }
) as ViewStyle;

export function useRegaloCuenta(vuelta = 0) {
  const { api } = useSesion();
  const [regalo, setRegalo] = useState<RegaloCuenta | null>(null);
  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ regalo: RegaloCuenta | null }>('GET', '/datos/cuentas/yo/regalo')
      .then((r) => {
        if (vivo) setRegalo(r.regalo ?? null);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api, vuelta]);
  return regalo;
}

export function TarjetaRegalo({
  regalo,
  quien,
}: {
  regalo: RegaloCuenta | null;
  quien: QuienRegalo;
}) {
  const { idioma } = useSesion();
  if (!regalo) return null;
  const t = textosRegalo(regalo, idioma === 'en' ? 'en' : 'es', quien);
  const [entero, resto] = t.valor.split(' ');
  return (
    <View
      testID="tarjeta-regalo"
      accessibilityLabel={`${t.etiqueta} Divoox. ${t.titulo}. ${t.uso} ${t.estado ?? ''}`}
      style={{ width: '100%', maxWidth: 420, alignSelf: 'center', gap: 10 }}
    >
      <View
        style={[
          {
            width: '100%',
            aspectRatio: 1.586,
            borderRadius: 20,
            overflow: 'hidden',
            backgroundColor: '#3A0A0E',
            padding: 20,
            justifyContent: 'space-between',
            shadowColor: '#C20A1A',
            shadowOpacity: 0.35,
            shadowRadius: 16,
            shadowOffset: { width: 0, height: 8 },
            elevation: 6,
          },
          fondo,
        ]}
      >
        {/* El brillo suave: dos círculos de luz, como en el video de la campaña. */}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: 220,
            height: 220,
            borderRadius: 110,
            right: -70,
            top: -90,
            backgroundColor: 'rgba(255,255,255,0.10)',
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: 160,
            height: 160,
            borderRadius: 80,
            right: -20,
            top: -60,
            backgroundColor: 'rgba(255,255,255,0.06)',
          }}
        />
        <View
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <Image
            source={logoOscuro}
            accessibilityIgnoresInvertColors
            style={{ width: 98, height: 24 }}
            resizeMode="contain"
          />
          <View
            style={{
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.55)',
              borderRadius: 999,
              paddingHorizontal: 10,
              paddingVertical: 3,
            }}
          >
            <Text style={{ color: '#fff', fontSize: 11, fontWeight: '700', letterSpacing: 1 }}>
              {t.etiqueta.toUpperCase()}
            </Text>
          </View>
        </View>
        <View>
          <Text
            style={{
              color: 'rgba(255,255,255,0.78)',
              fontSize: 12,
              fontWeight: '700',
              letterSpacing: 0.6,
            }}
          >
            {t.saldo.toUpperCase()}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
            <Text
              testID="tarjeta-regalo-monto"
              style={{ color: '#fff', fontSize: 46, fontWeight: '700', lineHeight: 52 }}
            >
              {entero}
            </Text>
            <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 8 }}>
              {resto}
            </Text>
          </View>
        </View>
        <View
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}
        >
          <Text
            numberOfLines={1}
            style={{
              color: '#fff',
              fontSize: 13,
              fontWeight: '700',
              letterSpacing: 1.2,
              flexShrink: 1,
              marginRight: 12,
            }}
          >
            {(regalo.nombre ?? '').toUpperCase()}
          </Text>
          <Icono nombre="gift" tamano={30} color="#fff" />
        </View>
      </View>
      <Text
        testID="tarjeta-regalo-uso"
        style={{ color: '#101010', fontSize: 15, fontWeight: '700' }}
      >
        {t.uso}
      </Text>
      {t.estado ? (
        <Text
          testID="tarjeta-regalo-falta"
          style={{ color: '#C20A1A', fontSize: 14, lineHeight: 19 }}
        >
          {t.estado}
        </Text>
      ) : null}
    </View>
  );
}

/** La tarjeta que se lee sola (para pantallas que no tienen ya el regalo a mano). */
export function TarjetaRegaloCuenta({ quien }: { quien: QuienRegalo }) {
  const regalo = useRegaloCuenta();
  return <TarjetaRegalo regalo={regalo} quien={quien} />;
}
