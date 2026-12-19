import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, View } from 'react-native';
import { Text } from './diseno';
import { Boton } from './ui';
import { useSesion } from './sesion';
import { useSondeo } from './useSondeo';

type Estado = {
  disponible: boolean;
  asignacion: number;
  permite: boolean;
  ambos: boolean;
  apto: boolean;
  negado: boolean;
};
export function ContactoValencia({
  id,
  estado,
  directo,
  chat,
  ir,
  metros,
  segundos,
}: {
  id: string;
  estado: string;
  directo: boolean;
  chat: () => void;
  ir?: () => void;
  metros?: number | null;
  segundos?: number | null;
}) {
  const { api, idioma } = useSesion();
  const en = idioma === 'en';
  const [dato, setDato] = useState<Estado>();
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const vivo = useRef(true);
  const secuencia = useRef(0);
  const base = '/datos/viajes/' + id;
  const pendiente = estado === 'buscando';
  const punto = estado === 'asignado';
  const inicial = useRef<number | null>(null);
  const movido = useRef(false);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);
  const consultar = useCallback(async () => {
    const turno = ++secuencia.current;
    try {
      const r = await api.pedir<Estado>('POST', base + '/contacto', { accion: 'estado' });
      if (turno === secuencia.current) setDato(r);
    } catch {
      if (turno === secuencia.current) setDato(undefined);
    }
  }, [api, base]);
  useSondeo(consultar, 15000, !ocupado);
  const asignacion = dato?.asignacion;
  // Señal aproximada de acercamiento. Nunca se interpreta el toque en Navegar como salida.
  useEffect(() => {
    if (!ir || !punto || !asignacion || metros == null || movido.current) return;
    inicial.current ??= metros;
    if (inicial.current - metros < 100) return;
    movido.current = true;
    void api.pedir('POST', base + '/contacto', { accion: 'movimiento', asignacion }).catch(() => {
      movido.current = false;
    });
  }, [api, base, ir, punto, asignacion, metros]);
  async function actuar(accion: 'permitir' | 'revocar' | 'marcar' | 'mensaje', texto?: string) {
    if (ocupado || !vivo.current) return;
    ++secuencia.current;
    setOcupado(true);
    setAviso('');
    try {
      if (accion === 'mensaje') {
        await api.pedir('POST', base + '/mensajes', { texto });
        setAviso(en ? 'Message saved' : 'Mensaje guardado');
        chat();
      } else if (accion === 'marcar') {
        const r = await api.pedir<{ telefono?: string }>('POST', base + '/contacto', {
          accion,
          asignacion,
        });
        if (!r.telefono || !/^\+584\d{9}$/.test(r.telefono)) throw new Error();
        if (vivo.current && AppState.currentState === 'active')
          await Linking.openURL('tel:' + r.telefono);
      } else {
        const r = await api.pedir<Estado>('POST', base + '/contacto', { accion, asignacion });
        if (!r.disponible || r.permite !== (accion === 'permitir')) throw new Error();
        setDato(r);
      }
    } catch {
      setAviso(
        en
          ? 'Could not complete this action. Check your connection or use chat.'
          : 'No se pudo completar. Revisa la conexión o usa el chat.',
      );
    } finally {
      setOcupado(false);
    }
  }
  const llamar = en ? 'Call by phone' : 'Llamar por teléfono';
  function confirmar(marcar: boolean) {
    Alert.alert(
      llamar,
      en
        ? 'Both of you will be able to see your real numbers. Only for this ride and this driver (first driver if searching). Your SIM may reveal another number. Call history may retain numbers. Carrier charges may apply. You can withdraw access. In-app calls keep numbers private.'
        : 'Ambos podrán ver sus números reales, solo para este viaje y este conductor (el primero si estás buscando). Tu SIM puede mostrar otro número. El historial puede conservarlos. Tu operadora puede cobrar la llamada. Puedes retirar el permiso. La llamada por la app mantiene tu número privado.',
      [
        { text: en ? 'Cancel' : 'Cancelar', style: 'cancel' },
        {
          text: marcar
            ? en
              ? 'Open dialer'
              : 'Abrir marcador'
            : en
              ? 'Allow sharing'
              : 'Permitir compartir',
          onPress: () => void actuar(marcar ? 'marcar' : 'permitir'),
        },
      ],
    );
  }
  return (
    <View style={{ gap: 8 }}>
      {punto && ir ? (
        <>
          <Text style={{ fontWeight: '700' }}>
            {en
              ? 'Go to the pickup point. Contact your passenger if you need a landmark. You do not need to wait for a reply.'
              : 'Dirígete al punto de recogida. Puedes contactar al pasajero si necesitas una referencia. No es necesario esperar su respuesta'}
          </Text>
          {metros != null ? (
            <Text>
              {Math.round(metros)} m {en ? 'in a straight line' : 'en línea recta'}
              {segundos != null ? ' · ≈ ' + Math.ceil(segundos / 60) + ' min' : ''}
            </Text>
          ) : null}
          <Boton texto={en ? 'Go to pickup' : 'Ir al punto de recogida'} alTocar={ir} />
          <Boton secundario texto={en ? 'Message' : 'Mensaje'} alTocar={chat} />
        </>
      ) : null}
      {punto && !ir ? (
        <>
          <Text style={{ fontWeight: '700', fontSize: 18 }}>
            {en
              ? 'Your driver accepted. Where should they meet you?'
              : 'Tu conductor aceptó el viaje. ¿Dónde te encontrará?'}
          </Text>
          {(en
            ? ['At the pickup point', 'Coming down now']
            : ['En el punto indicado', 'Ya voy bajando']
          ).map((texto) => (
            <Boton
              key={texto}
              secundario
              texto={texto}
              cargando={ocupado}
              alTocar={() => void actuar('mensaje', texto)}
            />
          ))}
          <Boton
            secundario
            texto={en ? 'Send a landmark' : 'Enviar una referencia'}
            alTocar={chat}
          />
        </>
      ) : null}
      {dato?.disponible ? (
        <>
          {dato.negado ? (
            <Boton
              secundario
              texto={
                en ? 'Settings → Notifications → Allow' : 'Ajustes → Notificaciones → Permitir'
              }
              alTocar={() =>
                void Linking.openSettings().catch(() =>
                  setAviso(en ? 'Open Settings' : 'Abre Ajustes'),
                )
              }
            />
          ) : null}
          {directo && dato.apto && !dato.permite ? (
            <Boton
              secundario
              texto={
                pendiente ? (en ? 'Allow phone contact' : 'Permitir contacto telefónico') : llamar
              }
              alTocar={() => confirmar(false)}
            />
          ) : null}
          {directo && dato.permite ? (
            <>
              {dato.ambos && !pendiente ? (
                <Boton texto={llamar} alTocar={() => confirmar(true)} />
              ) : (
                <Text>
                  {en
                    ? 'Phone contact requires both permissions.'
                    : 'El contacto telefónico requiere ambos permisos.'}
                </Text>
              )}
              <Boton
                tipo="terciario"
                texto={en ? 'Withdraw phone permission' : 'Retirar permiso telefónico'}
                alTocar={() => void actuar('revocar')}
              />
            </>
          ) : null}
        </>
      ) : null}
      {aviso ? <Text>{aviso}</Text> : null}
    </View>
  );
}
