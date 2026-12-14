import { useEffect, useState } from 'react';
import { Linking, Share, View } from 'react-native';
import {
  type Api,
  ErrorApi,
  type Idioma,
  enIdioma,
  enIdiomaDireccion,
  formatearMonto,
} from '@tumbite/compartido';
import { Boton, C, CodigoQR, Text, URL_SERVIDOR, abrirPagina } from '@tumbite/movil';

/**
 * C-REFERIDOS-CLIENTES-CONDUCTOR (8 dic 2026, orden de Richard) — todos los países, Venezuela primero.
 * «Invita a tus clientes» en Divoox Driver: el conductor le pasa su enlace o su QR al pasajero que
 * lleva; el pasajero baja Divoox y queda unido a él. El conductor gana una parte de la comisión de
 * Divoox en cada viaje PAGADO de ese cliente (saldo prepago, no se retira). El porcentaje sale del
 * programa de su ciudad (el superadmin lo cambia). Richard (8 dic 2026): sin tope; los meses por
 * cliente van SOLO en los términos (Docs), nunca aquí; cero SMS: se comparte por WhatsApp o el QR.
 * Solo se muestra cuando el programa está encendido en su ciudad (C-SOLO-LO-TERMINADO).
 */
const T = {
  es: {
    titulo: 'Invita a tus clientes',
    explica: (pct: number) =>
      `Pásale tu enlace o tu código QR al pasajero. Cuando abra tu enlace y cree su cuenta, queda unido a ti solo, sin escribir nada. Ganas el ${pct} % de lo que gana Divoox en cada viaje que pague. Mientras más clientes traes, más ganas.`,
    terminos: 'Términos del programa',
    saldo: (minimo: string) =>
      `Lo ganado llega a tu saldo de Divoox Driver cada vez que juntas ${minimo}, y sirve para pagar tus comisiones. No se retira en efectivo.`,
    codigo: 'Tu código',
    whatsapp: 'Compartir por WhatsApp',
    compartir: 'Compartir de otra forma',
    mensaje: (enlace: string, codigo: string) =>
      `Pide tus viajes en Divoox. Baja la app con mi enlace o escribe mi código ${codigo} al crear tu cuenta: ${enlace}`,
    clientes: 'Clientes que trajiste',
    conViajes: 'Ya viajaron',
    viajes: 'Viajes pagados',
    ganado: 'Ganado en total',
    esteMes: 'Este mes',
    porAcreditar: 'Por llegar a tu saldo',
    reglas: 'Cómo cuenta',
    regla1: 'Cuenta solo el cliente nuevo que se registra con tu enlace antes de su primer viaje.',
    regla2: 'Cuenta cada viaje pagado de ese cliente, también si te toca a ti.',
    regla3: 'Tu propia cuenta o la de un familiar en el mismo celular no cuenta.',
    cargando: 'Cargando…',
  },
  en: {
    titulo: 'Invite your riders',
    explica: (pct: number) =>
      `Give your link or QR code to the rider. When they open your link and create their account, they’re linked to you on their own, without typing anything. You earn ${pct}% of what Divoox earns on every ride they pay for. The more riders you bring, the more you earn.`,
    terminos: 'Program terms',
    saldo: (minimo: string) =>
      `What you earn reaches your Divoox Driver balance each time you reach ${minimo}, and it pays your fees. It can’t be cashed out.`,
    codigo: 'Your code',
    whatsapp: 'Share on WhatsApp',
    compartir: 'Share another way',
    mensaje: (enlace: string, codigo: string) =>
      `Book your rides on Divoox. Get the app with my link or enter my code ${codigo} when you sign up: ${enlace}`,
    clientes: 'Riders you brought',
    conViajes: 'Already rode',
    viajes: 'Paid rides',
    ganado: 'Earned in total',
    esteMes: 'This month',
    porAcreditar: 'On its way to your balance',
    reglas: 'How it counts',
    regla1: 'Only a new rider who signs up with your link before their first ride counts.',
    regla2: 'Every paid ride of that rider counts, even when you’re the driver.',
    regla3: 'Your own account, or one on the same phone as yours, doesn’t count.',
    cargando: 'Loading…',
  },
};

export type MisClientes = {
  codigo: string;
  enlace: string;
  activo: boolean;
  porcentaje: number;
  /** Centavos de su moneda. */
  minimo: number;
  moneda: string;
  clientes: number;
  clientesConViajes: number;
  viajes: number;
  ganado: number;
  porAcreditar: number;
  esteMes: number;
};

const RUTA = '/datos/repartidor/clientes';

/** Si el programa está encendido en su ciudad (para mostrar o no la fila en «Cuenta»). */
export function useInvitaClientesActivo(api: Api | null): boolean {
  const [activo, setActivo] = useState(false);
  useEffect(() => {
    if (!api) return;
    let vivo = true;
    api
      .pedir<MisClientes>('GET', RUTA)
      .then((d) => {
        if (vivo) setActivo(Boolean(d.activo));
      })
      .catch(() => {
        // Sin conexión o sin programa: la fila no aparece; nada que avisar.
        if (vivo) setActivo(false);
      });
    return () => {
      vivo = false;
    };
  }, [api]);
  return activo;
}

const tarjeta = {
  borderWidth: 1,
  borderColor: '#2a2a2a',
  borderRadius: 12,
  padding: 12,
  gap: 8,
  backgroundColor: '#fff',
} as const;

export function InvitaClientes({
  api,
  idioma,
  datosFijos,
}: {
  api: Api;
  idioma: Idioma;
  /** Para pruebas y capturas. */
  datosFijos?: MisClientes;
}) {
  const t = enIdioma(T, idioma);
  const [datos, setDatos] = useState<MisClientes | null>(datosFijos ?? null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (datosFijos) return;
    let vivo = true;
    api
      .pedir<MisClientes>('GET', RUTA)
      .then((d) => {
        if (vivo) setDatos(d);
      })
      .catch((x: unknown) => {
        if (vivo) setError(x instanceof ErrorApi ? x.message : String(x));
      });
    return () => {
      vivo = false;
    };
  }, [api, datosFijos]);
  if (!datos)
    return (
      <View style={{ padding: 16 }}>
        <Text
          accessibilityRole={error ? 'alert' : undefined}
          style={{ color: error ? C.primario : '#666B73' }}
        >
          {error || t.cargando}
        </Text>
      </View>
    );
  const dinero = (c: number) => formatearMonto(c, datos.moneda, idioma);
  const mensaje = t.mensaje(datos.enlace, datos.codigo);
  const cifra = (etiqueta: string, valor: string, testID: string, verde = false) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }} testID={testID}>
      <Text style={{ color: C.secundario, flex: 1 }}>{etiqueta}</Text>
      <Text style={{ fontWeight: '800', color: verde ? C.exito : C.secundario }}>{valor}</Text>
    </View>
  );
  return (
    <View style={{ padding: 16, gap: 12 }} testID="invita-clientes">
      <Text style={{ fontSize: 22, fontWeight: '800', color: C.secundario }}>{t.titulo}</Text>
      <Text style={{ color: '#666B73' }}>{t.explica(datos.porcentaje)}</Text>
      <View style={[tarjeta, { alignItems: 'center' }]} testID="invita-clientes-codigo">
        <Text style={{ color: '#666B73' }}>{t.codigo}</Text>
        <CodigoQR texto={datos.enlace} numero={datos.codigo} tamano={180} />
        <Boton
          texto={t.whatsapp}
          alTocar={() => {
            // C-REFERIDOS-CLIENTES-CONDUCTOR: WhatsApp, sin costo para Divoox (cero SMS).
            const url = `https://wa.me/?text=${encodeURIComponent(mensaje)}`;
            void Linking.openURL(url).catch(() => Share.share({ message: mensaje }));
          }}
        />
        <Boton
          texto={t.compartir}
          secundario
          alTocar={() => void Share.share({ message: mensaje })}
        />
      </View>
      <View style={tarjeta} testID="invita-clientes-cifras">
        {cifra(t.clientes, String(datos.clientes), 'invita-clientes-total')}
        {cifra(t.conViajes, String(datos.clientesConViajes), 'invita-clientes-con-viajes')}
        {cifra(t.viajes, String(datos.viajes), 'invita-clientes-viajes')}
        {cifra(t.ganado, dinero(datos.ganado), 'invita-clientes-ganado', true)}
        {cifra(t.esteMes, dinero(datos.esteMes), 'invita-clientes-este-mes')}
        {datos.porAcreditar > 0
          ? cifra(t.porAcreditar, dinero(datos.porAcreditar), 'invita-clientes-por-acreditar')
          : null}
      </View>
      <View style={tarjeta}>
        <Text style={{ fontWeight: '800', color: C.secundario }}>{t.reglas}</Text>
        {[t.regla1, t.regla2, t.regla3, t.saldo(dinero(datos.minimo))].map((r) => (
          <Text key={r} style={{ color: '#666B73' }}>
            • {r}
          </Text>
        ))}
        <Text
          accessibilityRole="link"
          testID="invita-clientes-terminos"
          style={{ color: C.secundario, fontWeight: '700', textDecorationLine: 'underline' }}
          onPress={() =>
            abrirPagina(
              `${URL_SERVIDOR}${enIdiomaDireccion('/docs/drivers/invite-your-riders', idioma)}`,
            )
          }
        >
          {t.terminos}
        </Text>
      </View>
    </View>
  );
}
