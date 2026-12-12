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

export type PromoTerminada = { titulo: string; cuerpo: string };

/** La tarjeta regalo y, si no hay, el mensaje de promoción terminada (C-PROMO-TERMINADA). */
export function useRegaloYTerminada(vuelta = 0) {
  const { api } = useSesion();
  const [datos, setDatos] = useState<{
    regalo: RegaloCuenta | null;
    terminada: PromoTerminada | null;
  }>({ regalo: null, terminada: null });
  useEffect(() => {
    let vivo = true;
    api
      .pedir<{ regalo: RegaloCuenta | null; terminada?: PromoTerminada | null }>(
        'GET',
        '/datos/cuentas/yo/regalo',
      )
      .then((r) => {
        if (vivo) setDatos({ regalo: r.regalo ?? null, terminada: r.terminada ?? null });
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [api, vuelta]);
  return datos;
}

export function useRegaloCuenta(vuelta = 0) {
  return useRegaloYTerminada(vuelta).regalo;
}

/**
 * C-PROMO-TERMINADA (11 dic 2026, Richard: «tiene que aparecer como promoción terminada y ya… creo
 * que es más sano»): donde estaba la tarjeta, un mensaje corto y amable. Nunca dice que no lo usó ni
 * que lo perdió. Las palabras llegan del servidor en el idioma de la persona.
 */
export function PromoTerminadaAviso({ terminada }: { terminada: PromoTerminada }) {
  return (
    <View
      testID="promo-terminada"
      accessibilityLabel={`${terminada.titulo}. ${terminada.cuerpo}`}
      style={{
        width: '100%',
        maxWidth: 420,
        alignSelf: 'center',
        borderWidth: 1,
        borderColor: '#2a2a2a',
        backgroundColor: '#fff',
        borderRadius: 16,
        paddingHorizontal: 16,
        paddingVertical: 14,
        gap: 4,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Icono nombre="gift" tamano={26} color="#101010" />
      <View style={{ flex: 1, marginLeft: 12, gap: 2 }}>
        <Text style={{ color: '#101010', fontSize: 16, fontWeight: '700' }}>
          {terminada.titulo}
        </Text>
        {terminada.cuerpo ? (
          <Text style={{ color: '#666B73', fontSize: 14, lineHeight: 19 }}>{terminada.cuerpo}</Text>
        ) : null}
      </View>
    </View>
  );
}

/**
 * C-PROMO-VENCE-ZONA (11 dic 2026): el aviso de que el saldo de promoción vence, con la cuenta
 * regresiva («Vence en 3 días») arriba y la frase completa debajo. Las palabras llegan del servidor
 * en el idioma de la persona. Sirve también en la billetera y en el saldo del conductor.
 */
export function AvisoVencePromo({ aviso }: { aviso: { texto: string; cuenta: string } }) {
  return (
    <View
      testID="aviso-vence-promo"
      accessibilityRole="alert"
      accessibilityLabel={`${aviso.cuenta}. ${aviso.texto}`}
      style={{
        width: '100%',
        borderWidth: 1,
        borderColor: '#C20A1A',
        backgroundColor: '#FFF5F5',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        gap: 2,
      }}
    >
      <Text
        testID="aviso-vence-promo-cuenta"
        style={{ color: '#C20A1A', fontSize: 15, fontWeight: '700' }}
      >
        {aviso.cuenta}
      </Text>
      <Text
        testID="aviso-vence-promo-texto"
        style={{ color: '#101010', fontSize: 14, lineHeight: 19 }}
      >
        {aviso.texto}
      </Text>
    </View>
  );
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
      accessibilityLabel={`${t.etiqueta} Divoox. ${t.titulo}. ${regalo.aviso ? `${regalo.aviso.cuenta}. ${regalo.aviso.texto} ` : ''}${t.uso} ${t.estado ?? ''}`}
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
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
          }}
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
              flexShrink: 1,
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
              style={{
                color: '#fff',
                fontSize: 46,
                fontWeight: '700',
                lineHeight: 52,
                flexShrink: 1,
              }}
            >
              {entero}
            </Text>
            <Text style={{ color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 8 }}>
              {resto}
            </Text>
          </View>
        </View>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: 8,
          }}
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
      {regalo.aviso ? <AvisoVencePromo aviso={regalo.aviso} /> : null}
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
  const { regalo, terminada } = useRegaloYTerminada();
  if (!regalo && terminada) return <PromoTerminadaAviso terminada={terminada} />;
  return <TarjetaRegalo regalo={regalo} quien={quien} />;
}
