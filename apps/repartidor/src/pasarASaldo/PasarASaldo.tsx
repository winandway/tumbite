import { traspasar } from './traspasar';
import { Accion, Nota } from '../billetera/Portada';
import { type ReactNode, useState } from 'react';
import { View } from 'react-native';
import { ErrorApi, type Api, type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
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
    sesion: 'Vuelve a iniciar sesión antes de pasar tus ganancias.',
    guardar: 'No pudimos guardar la solicitud en este celular. No se envió el traspaso.',
    enCurso: 'Ya estamos comprobando este traspaso.',
    incierto:
      'No pudimos confirmar el traspaso. Revisa tu saldo para viajes antes de volver a intentarlo.',
    repetido: 'Este traspaso ya se había completado. No se volvió a descontar.',
    titulo: (x: string) => `Tienes ${x} en ganancias`,
    inicio: (x: string) => `Usa tus ${x} como saldo y sigue trabajando sin comprar recarga.`,
    ayuda: 'Si las pasas a Saldo para viajes, solo podrás pagar comisiones. No podrás retirarlas.',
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
    sesion: 'Sign in again before moving your earnings.',
    guardar: 'We could not save this request on your device. No transfer was sent.',
    enCurso: 'We are already checking this transfer.',
    incierto: 'We could not confirm the transfer. Check your trip balance before trying again.',
    repetido: 'This transfer was already completed. No additional funds were moved.',
    titulo: (x: string) => `You have ${x} in earnings`,
    inicio: (x: string) => `Use your ${x} as balance and keep driving without buying a top-up.`,
    ayuda: 'Funds moved to Trip balance can only cover fees. You cannot withdraw them.',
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
  cuenta,
  idioma,
  porCobrar,
  moneda,
  enInicio,
  retiro,
  alPasado,
  mostrarImportes,
}: {
  mostrarImportes?: () => void;

  api: Api;
  cuenta: string | undefined;
  idioma: Idioma;
  /** Lo que puede pasar (centavos): `regalosPorCobrar` del saldo prepago. */
  porCobrar: number;
  moneda: string;
  /** En Inicio la tarjeta habla de seguir trabajando sin comprar recarga. */
  enInicio?: boolean;
  retiro?: ReactNode;
  alPasado: () => void;
}) {
  const t = enIdioma(T, idioma);
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [fallo, setFallo] = useState<FalloPasar | null>(null);
  const [error, setError] = useState('');
  const [listo, setListo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const dinero = (c: number) => (mostrarImportes ? '••••' : formatearMonto(c, moneda, idioma));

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
      const hecho = await traspasar(api, cuenta, moneda, r.monto);
      if (typeof hecho === 'string') {
        setError(hecho === 'sinCuenta' ? t.sesion : hecho === 'ocupado' ? t.enCurso : t.guardar);
        return;
      }
      setListo(hecho.repetido ? t.repetido : t.listo(dinero(hecho.monto)));
      setAbierto(false);
      setTexto('');
      alPasado();
    } catch (x) {
      // Un error de red puede llegar después de que ya se movió el dinero.
      // Releer ambos bolsillos, sin repetir jamás el POST automáticamente.
      const rechazado =
        x instanceof ErrorApi && x.estado >= 400 && x.estado < 500 && x.estado !== 408;
      setError(rechazado ? x.message : t.incierto);
      alPasado();
    } finally {
      setOcupado(false);
    }
  };

  const alerta = error ? (
    <Text
      testID={error === t.incierto ? 'pasar-saldo-incierto' : undefined}
      accessibilityRole="alert"
      style={{ color: C.primario, fontWeight: '700' }}
    >
      {error}
    </Text>
  ) : null;
  const aviso =
    listo && !mostrarImportes ? (
      <Text testID="pasar-saldo-listo" style={{ color: C.exito, fontWeight: '700' }}>
        {listo}
      </Text>
    ) : null;
  // Sin ganancias por pasar no se ofrece nada; el «ya están en tu saldo» sí queda a la vista.
  const puede = mostrarPasarASaldo({ regalosPorCobrar: porCobrar });
  const en = idioma === 'en';
  const pareja = retiro ? (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 9 }}>
        <View style={{ flex: 0.86 }}>{retiro}</View>
        <View style={{ flex: 1.14 }}>
          <Accion
            id="pasar-saldo-abrir"
            texto={en ? 'Move to balance' : 'Pasar a mi saldo'}
            tono="gris"
            icono="swap-horizontal-outline"
            accion={() => {
              mostrarImportes?.();
              setListo('');
              setAbierto(!abierto);
            }}
          />
        </View>
      </View>
      <Nota>
        {en
          ? 'When a rider pays with a Divoox gift, you receive the money here.'
          : 'Si un cliente paga con un regalo de Divoox, recibes el dinero aquí.'}
      </Nota>
      {abierto && !puede ? (
        <Text accessibilityRole="alert">
          {en
            ? 'You have no eligible earnings to move.'
            : 'No tienes ganancias disponibles para pasar a tu saldo.'}
        </Text>
      ) : null}
    </View>
  ) : null;
  if (!puede)
    return (
      <>
        {pareja}
        {aviso}
        {alerta}
      </>
    );

  const elegido = montoAPasar(texto, porCobrar);

  return (
    <View
      testID={enInicio ? 'pasar-saldo-inicio' : 'regalos-por-cobrar'}
      style={
        retiro
          ? { gap: 10 }
          : {
              borderWidth: 1,
              borderColor: '#D6D8DC',
              borderRadius: 12,
              padding: 14,
              gap: 10,
              backgroundColor: '#fff',
            }
      }
    >
      {pareja}
      {!retiro || (abierto && !mostrarImportes) ? (
        <>
          <Text style={{ fontWeight: '800', fontSize: 17, color: '#087442' }}>
            {t.titulo(dinero(porCobrar))}
          </Text>
          <Text style={{ color: '#666B73' }}>
            {enInicio ? t.inicio(dinero(porCobrar)) : t.ayuda}
          </Text>
        </>
      ) : null}
      {aviso}
      {abierto && !mostrarImportes ? (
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
            secundario
            cargando={ocupado}
            testID="pasar-saldo-confirmar"
            alTocar={() => void pasar()}
          />
          <Boton texto={t.cancelar} secundario alTocar={() => setAbierto(false)} />
        </View>
      ) : retiro ? null : (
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
      {alerta}
    </View>
  );
}
