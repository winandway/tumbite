import { useState } from 'react';
import { View } from 'react-native';
import { type Api, type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import { Boton, C, Campo, Text } from '@tumbite/movil';
import { textosPasarASaldo } from '../billetera/pasarASaldo';
import { type FalloPasar, montoAPasar, mostrarPasarASaldo } from './logica';

/**
 * C-GANANCIAS-A-SALDO (8 dic 2026, Richard): el botón principal de las ganancias es «Pasar a mi
 * saldo». Va en Inicio (tarjeta arriba), en Ganancias y en la Billetera, encima de «Retirar», que
 * sigue igual: es su dinero y nunca se esconde ni se bloquea. Un toque abre «Pasar todo» o el
 * monto que elija; al confirmar, el dinero queda en su saldo para trabajar.
 */
const T = {
  es: {
    titulo: (x: string) => `Tienes ${x} en ganancias`,
    inicio: (x: string) => `Usa tus ${x} como saldo y sigue trabajando sin comprar recarga.`,
    ayuda:
      'Pásalas a tu saldo y trabaja sin comprar recarga. También puedes retirarlas cuando quieras.',
    pasar: 'Pasar a mi saldo',
    cuanto: '¿Cuánto pasas a tu saldo?',
    monto: 'Monto',
    todo: (x: string) => `Pasar todo: ${x}`,
    confirmar: (x: string) => `Pasar ${x} a mi saldo`,
    cancelar: 'Cancelar',
    listo: (x: string) => `Tus ${x} ya están en tu saldo para trabajar.`,
    fallos: {
      monto: 'Escribe un monto mayor que cero.',
      mucho: (x: string) => `Puedes pasar hasta ${x}.`,
    },
  },
  en: {
    titulo: (x: string) => `You have ${x} in earnings`,
    inicio: (x: string) => `Use your ${x} as balance and keep driving without buying a top-up.`,
    ayuda:
      'Move them to your balance and drive without buying a top-up. You can also cash them out anytime.',
    pasar: 'Move to my balance',
    cuanto: 'How much do you move to your balance?',
    monto: 'Amount',
    todo: (x: string) => `Move all: ${x}`,
    confirmar: (x: string) => `Move ${x} to my balance`,
    cancelar: 'Cancel',
    listo: (x: string) => `Your ${x} is now in your balance to drive.`,
    fallos: {
      monto: 'Enter an amount greater than zero.',
      mucho: (x: string) => `You can move up to ${x}.`,
    },
  },
};

export function PasarASaldo({
  api,
  idioma,
  porCobrar,
  moneda,
  enInicio,
  alPasado,
}: {
  api: Api;
  idioma: Idioma;
  /** Lo que puede pasar (centavos): `regalosPorCobrar` del saldo prepago. */
  porCobrar: number;
  moneda: string;
  /** En Inicio la tarjeta habla de seguir trabajando sin comprar recarga. */
  enInicio?: boolean;
  alPasado: () => void;
}) {
  const t = enIdioma(T, idioma);
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [fallo, setFallo] = useState<FalloPasar | null>(null);
  const [error, setError] = useState('');
  const [listo, setListo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const dinero = (c: number) => formatearMonto(c, moneda, idioma);

  const pasar = async () => {
    const r = montoAPasar(texto, porCobrar);
    if ('fallo' in r) {
      setFallo(r.fallo);
      return;
    }
    setFallo(null);
    setError('');
    setOcupado(true);
    try {
      const hecho = await api.pedir<{ monto: number }>(
        'POST',
        '/datos/repartidor/regalos/a-saldo',
        {
          monto: r.monto,
        },
      );
      setListo(t.listo(dinero(hecho.monto)));
      setAbierto(false);
      setTexto('');
      alPasado();
    } catch (x) {
      setError(x instanceof Error ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  };

  const aviso = listo ? (
    <Text testID="pasar-saldo-listo" style={{ color: C.exito, fontWeight: '700' }}>
      {listo}
    </Text>
  ) : null;
  // Sin ganancias por pasar no se ofrece nada; el «ya están en tu saldo» sí queda a la vista.
  if (!mostrarPasarASaldo({ regalosPorCobrar: porCobrar })) return aviso;
  const elegido = montoAPasar(texto, porCobrar);

  return (
    <View
      testID={enInicio ? 'pasar-saldo-inicio' : 'regalos-por-cobrar'}
      style={{
        borderWidth: 1,
        borderColor: '#2a2a2a',
        borderRadius: 12,
        padding: 14,
        gap: 10,
        backgroundColor: '#fff',
      }}
    >
      <Text style={{ fontWeight: '800', fontSize: 17, color: C.secundario }}>
        {t.titulo(dinero(porCobrar))}
      </Text>
      <Text style={{ color: '#666B73' }}>{enInicio ? t.inicio(dinero(porCobrar)) : t.ayuda}</Text>
      {aviso}
      {abierto ? (
        <View style={{ gap: 8 }}>
          <Text style={{ fontWeight: '700', color: C.secundario }}>{t.cuanto}</Text>
          {/* C-PASAR-A-SALDO-CONFIRMA: antes de confirmar dice que ese dinero ya no se retira. */}
          <Text testID="pasar-saldo-nota" style={{ color: C.primario, fontSize: 13 }}>
            {textosPasarASaldo(idioma).nota}
          </Text>
          <Campo
            tipo="monto"
            etiqueta={t.monto}
            value={texto}
            onChangeText={(x) => {
              setTexto(x.replace(/[^\d.,]/g, ''));
              setFallo(null);
            }}
            placeholder={(porCobrar / 100).toFixed(2)}
            error={
              fallo === 'mucho'
                ? t.fallos.mucho(dinero(porCobrar))
                : fallo === 'monto'
                  ? t.fallos.monto
                  : undefined
            }
          />
          <Boton
            texto={t.todo(dinero(porCobrar))}
            tipo="terciario"
            testID="pasar-saldo-todo"
            alTocar={() => {
              setTexto((porCobrar / 100).toFixed(2));
              setFallo(null);
            }}
          />
          <Boton
            texto={t.confirmar(dinero('monto' in elegido ? elegido.monto : porCobrar))}
            exito
            cargando={ocupado}
            testID="pasar-saldo-confirmar"
            alTocar={() => void pasar()}
          />
          <Boton texto={t.cancelar} secundario alTocar={() => setAbierto(false)} />
        </View>
      ) : (
        // C-PASAR-A-SALDO-CONFIRMA (9 dic 2026, Gerencia): no se parece a «Retirar» (no va en verde) y
        // dice para qué es el saldo.
        <Boton
          texto={textosPasarASaldo(idioma).boton}
          secundario
          icono="wallet-outline"
          testID={enInicio ? 'pasar-saldo-inicio-abrir' : 'pasar-saldo-abrir'}
          alTocar={() => {
            setListo('');
            setAbierto(true);
          }}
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
