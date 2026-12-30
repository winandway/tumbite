import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ErrorApi, enIdioma } from '@tumbite/compartido';
import { AvisoVencePromo, PromoTerminadaAviso, e, useSesion, Text } from '@tumbite/movil';
import { ANCHO_MAX, Encabezado, Tarjeta } from '../comida/piezas';
import { conCuenta } from '../ConCuenta';
import { type SaldoWallet, resumenWallet } from '../wallet/resumenWallet';
import { SOLO_VIAJES } from '../variante';

/**
 * C-WALLET-SALDO (30 nov 2026): la pestaña Wallet del cliente. Arriba el Saldo Divoox (lo que tiene,
 * cuánto es regalo, cuándo vence y sus movimientos), como el saldo de Uber Cash. Debajo, las tarjetas
 * de regalo solo donde están encendidas. Nada de «muy pronto»: lo que no existe en su país no se ve.
 */
const T = {
  es: {
    titulo: 'Wallet',
    saldo: 'Saldo Divoox',
    usarlo: 'Se aplica automáticamente al pagar tus viajes.',
    movimientos: 'Movimientos',
    tarjetas: SOLO_VIAJES ? '' : 'Tarjetas de regalo',
    vacio: SOLO_VIAJES
      ? 'Aquí verás tu saldo y tus créditos de viaje.'
      : 'Aquí verás tu saldo y los regalos de Divoox.',
    reintentar: 'Intentar otra vez',
  },
  en: {
    titulo: 'Wallet',
    saldo: 'Divoox balance',
    usarlo: 'It’s applied automatically when you pay for your rides.',
    movimientos: 'Activity',
    tarjetas: SOLO_VIAJES ? '' : 'Gift cards',
    vacio: SOLO_VIAJES
      ? 'Your balance and ride credits will show up here.'
      : 'Your balance and Divoox gifts will show up here.',
    reintentar: 'Try again',
  },
};

/**
 * `pie`: lo que va pegado abajo. La variante «viajes» (C-IPHONE-SOLO-VIAJES) pone ahí su barra de
 * pestañas, para que Wallet sea una pestaña más y no una pantalla suelta.
 */
export function WalletPantalla({ pie }: { pie?: ReactNode }) {
  const { api, idioma } = useSesion();
  const t = enIdioma(T, idioma);
  const [saldo, setSaldo] = useState<SaldoWallet | null>(null);
  const [tarjetas, setTarjetas] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    setError('');
    setCargando(true);
    try {
      const [s, g] = await Promise.all([
        api.pedir<SaldoWallet>('GET', '/datos/cliente/saldo-divoox'),
        // C-IPHONE-SOLO-VIAJES: la variante «viajes» no lleva tarjetas de regalo: ni pregunta.
        SOLO_VIAJES
          ? { activas: false }
          : api
              .pedir<{ activas: boolean }>('GET', '/datos/tarjetas-regalo')
              .catch(() => ({ activas: false })),
      ]);
      setSaldo(s);
      setTarjetas(Boolean(g.activas));
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setCargando(false);
    }
  }, [api]);
  useEffect(() => {
    const t = setTimeout(() => void cargar(), 0);
    return () => clearTimeout(t);
  }, [cargar]);

  const r = resumenWallet(saldo, idioma === 'en' ? 'en' : 'es');

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: '#F6F6F6' }}
      edges={pie ? ['top', 'left', 'right'] : undefined}
    >
      <Encabezado titulo={t.titulo} alVolver={() => router.back()} etiquetaVolver="‹" />
      <ScrollView
        refreshControl={<RefreshControl refreshing={cargando} onRefresh={() => void cargar()} />}
        contentContainerStyle={{
          padding: 16,
          width: '100%',
          maxWidth: ANCHO_MAX,
          alignSelf: 'center',
        }}
      >
        {r?.mostrar ? (
          <Tarjeta>
            <View testID="wallet-saldo">
              <Text style={{ color: '#666B73' }}>{t.saldo}</Text>
              <Text style={{ fontSize: 34, fontWeight: '700', marginVertical: 4 }}>{r.total}</Text>
              {r.detalle ? <Text style={{ fontWeight: '600' }}>{r.detalle}</Text> : null}
              {r.terminada ? (
                <View style={{ marginTop: 8 }}>
                  <PromoTerminadaAviso terminada={r.terminada} />
                </View>
              ) : null}
              {r.aviso ? (
                <View style={{ marginTop: 8 }}>
                  <AvisoVencePromo aviso={r.aviso} />
                </View>
              ) : null}
              {r.vence ? (
                <Text style={{ color: '#666B73', marginTop: 4 }} testID="wallet-vence">
                  {r.vence}
                </Text>
              ) : null}
              <Text style={{ color: '#666B73', marginTop: 8 }}>{t.usarlo}</Text>
            </View>
          </Tarjeta>
        ) : null}

        {r?.mostrar && r.movimientos.length ? (
          <Tarjeta>
            <Text style={{ fontWeight: '700', marginBottom: 6 }}>{t.movimientos}</Text>
            {r.movimientos.map((m) => (
              <View
                key={m.id}
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  paddingVertical: 8,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text>{m.texto}</Text>
                  <Text style={{ color: '#666B73', fontSize: 13 }}>{m.fecha}</Text>
                </View>
                {/* Lo que entra, en verde; lo que sale, en el negro de la marca. */}
                <Text style={{ fontWeight: '700', color: m.entra ? '#0d7a3a' : '#101010' }}>
                  {m.monto}
                </Text>
              </View>
            ))}
          </Tarjeta>
        ) : null}

        {!SOLO_VIAJES && tarjetas ? (
          <Pressable
            onPress={() => router.push('/gift-cards')}
            accessibilityRole="link"
            testID="wallet-tarjetas"
            style={[e.tarjeta, { flexDirection: 'row', justifyContent: 'space-between', gap: 8 }]}
          >
            <Text style={{ fontWeight: '700', flexShrink: 1 }}>{t.tarjetas}</Text>
            <Text style={{ fontWeight: '700' }}>›</Text>
          </Pressable>
        ) : null}

        {!cargando && !error && !r?.mostrar && !tarjetas ? (
          <Tarjeta>
            <View testID="wallet-vacio">
              <Text style={{ fontWeight: '700', marginBottom: 4 }}>{t.saldo}</Text>
              <Text style={{ color: '#666B73' }}>{t.vacio}</Text>
            </View>
          </Tarjeta>
        ) : null}
        {error ? (
          <>
            <Text style={[e.error, { marginTop: 10 }]} accessibilityRole="alert">
              {error}
            </Text>
            <Pressable onPress={() => void cargar()} accessibilityRole="button">
              <Text style={{ fontWeight: '700', marginTop: 8 }}>{t.reintentar}</Text>
            </Pressable>
          </>
        ) : null}
      </ScrollView>
      {pie}
    </SafeAreaView>
  );
}

function Wallet() {
  return <WalletPantalla />;
}

export default conCuenta(Wallet);
