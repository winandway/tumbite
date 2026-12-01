import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { type RegaloCuenta, montoRegalo, textosRegalo } from '@tumbite/compartido';
import { Icono, Text } from './diseno';
import { useSesion } from './sesion';
import { C } from './ui';

/**
 * C-REGALO-TODAS (1 dic 2026, Richard: «le debe salir una tarjeta regalo. Y algo bonito allí»). La
 * tarjeta regalo de Inicio y de Cuenta, la MISMA en la app de clientes y en Driver: «Tienes 5 USD de
 * regalo» y, si todavía no puede usarlo, qué le falta. El servidor decide (GET /cuentas/yo/regalo):
 * sin regalo y con la regla apagada no se dibuja nada (nunca una promesa que no se cumple).
 * Diseño de la marca: tarjeta blanca con borde fino y sombra suave, sin degradados ni franjas.
 */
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
  quien: 'cliente' | 'conductor';
}) {
  const { idioma } = useSesion();
  if (!regalo) return null;
  const t = textosRegalo(regalo, idioma === 'en' ? 'en' : 'es', quien);
  const listo = regalo.estado === 'listo';
  return (
    <View
      testID="tarjeta-regalo"
      accessibilityLabel={`${t.etiqueta}. ${t.titulo}. ${t.detalle}`}
      style={{
        backgroundColor: '#fff',
        borderRadius: 18,
        borderWidth: 1,
        borderColor: '#2a2a2a',
        padding: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        shadowColor: '#000',
        shadowOpacity: 0.08,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 3 },
        elevation: 2,
      }}
    >
      <View
        style={{
          width: 54,
          height: 54,
          borderRadius: 27,
          backgroundColor: C.primario,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icono nombre="gift" tamano={28} color="#fff" />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 12, fontWeight: '700', color: '#666B73', letterSpacing: 0.4 }}>
          {t.etiqueta.toUpperCase()}
        </Text>
        <Text
          testID="tarjeta-regalo-titulo"
          style={{ fontSize: 19, fontWeight: '800', color: '#101010' }}
        >
          {t.titulo}
        </Text>
        <Text
          testID="tarjeta-regalo-detalle"
          style={{ fontSize: 14, color: listo ? C.exito : '#4A4F57', lineHeight: 19 }}
        >
          {t.detalle}
        </Text>
      </View>
      <View
        style={{
          borderRadius: 999,
          paddingHorizontal: 10,
          paddingVertical: 4,
          backgroundColor: listo ? '#E7F5EC' : '#FDECEE',
          alignSelf: 'flex-start',
        }}
      >
        <Text style={{ fontSize: 13, fontWeight: '800', color: listo ? C.exito : C.primario }}>
          {montoRegalo(regalo.monto, regalo.moneda)}
        </Text>
      </View>
    </View>
  );
}

/** La tarjeta que se lee sola (para pantallas que no tienen ya el regalo a mano). */
export function TarjetaRegaloCuenta({ quien }: { quien: 'cliente' | 'conductor' }) {
  const regalo = useRegaloCuenta();
  return <TarjetaRegalo regalo={regalo} quien={quien} />;
}
