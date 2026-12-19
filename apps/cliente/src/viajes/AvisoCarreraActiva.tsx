import { Pressable, View } from 'react-native';
import {
  CODIGO_CARRERA_ACTIVA,
  ErrorApi,
  type Idioma,
  enIdioma,
  esServicioDeEnvio,
} from '@tumbite/compartido';
import { Boton, Modal, Text } from '@tumbite/movil';

/**
 * C-UN-VIAJE-UN-CONDUCTOR (6 dic 2026, orden de Richard) — todos los países. Nunca un pedido repetido:
 * si el pasajero ya tiene una carrera activa y vuelve a pedir (otra pantalla, «Pedir la misma ruta»,
 * dos toques), el servidor no crea otra y devuelve la activa. La app lo dice primero: «Ya tienes una
 * carrera en camino con Luis · placa ABC123» y «Ver mi carrera».
 */
export type CarreraActiva = {
  piloto?: boolean;
  id: string;
  servicio: string;
  estado: string;
  conductor: { nombre: string; placa: string; vehiculo: string } | null;
};

/** La carrera activa que devolvió el servidor al rechazar un pedido repetido (o null). */
export function carreraActivaDe(x: unknown): CarreraActiva | null {
  if (!(x instanceof ErrorApi) || x.estado !== 409) return null;
  const d = x.datos as { codigo?: unknown; viaje?: CarreraActiva } | undefined;
  return d?.codigo === CODIGO_CARRERA_ACTIVA && d.viaje?.id ? d.viaje : null;
}

export const TEXTOS_CARRERA_ACTIVA = {
  es: {
    titulo: (envio: boolean): string =>
      envio ? 'Ya tienes un envío en camino' : 'Ya tienes una carrera en camino',
    con: (nombre: string, placa: string) => `Con ${nombre}${placa ? ` · placa ${placa}` : ''}.`,
    buscando: 'Estamos buscando tu conductor.',
    noRepetimos: 'Para que no pidas dos veces por error, no creamos otra.',
    ver: (envio: boolean): string => (envio ? 'Ver mi envío' : 'Ver mi carrera'),
    cerrar: 'Cerrar',
  },
  en: {
    titulo: (envio: boolean): string =>
      envio ? 'You already have a delivery on the way' : 'You already have a ride on the way',
    con: (nombre: string, placa: string) => `With ${nombre}${placa ? ` · plate ${placa}` : ''}.`,
    buscando: 'We’re finding your driver.',
    noRepetimos: 'So you don’t request twice by mistake, we didn’t create another one.',
    ver: (envio: boolean): string => (envio ? 'View my delivery' : 'View my ride'),
    cerrar: 'Close',
  },
};

export function AvisoCarreraActiva({
  carrera,
  idioma,
  alVer,
  alCerrar,
}: {
  carrera: CarreraActiva | null;
  idioma: Idioma;
  alVer: (c: CarreraActiva) => void;
  alCerrar: () => void;
}) {
  const t = enIdioma(TEXTOS_CARRERA_ACTIVA, idioma);
  const envio = esServicioDeEnvio(carrera?.servicio);
  return (
    <Modal visible={carrera != null} transparent animationType="slide" onRequestClose={alCerrar}>
      <Pressable
        style={{ flex: 1, backgroundColor: 'rgba(16,16,16,0.45)' }}
        onPress={alCerrar}
        accessibilityRole="button"
        accessibilityLabel={t.cerrar}
      />
      {carrera ? (
        <View
          testID="aviso-carrera-activa"
          style={{
            backgroundColor: '#FFFFFF',
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            padding: 20,
            paddingBottom: 32,
            gap: 10,
          }}
        >
          <Text accessibilityRole="header" style={{ fontSize: 21, fontWeight: '700' }}>
            {carrera.piloto
              ? idioma === 'en'
                ? 'You already have an active ride'
                : 'Ya tienes una carrera activa'
              : t.titulo(envio)}
          </Text>
          <Text style={{ fontSize: 16 }}>
            {carrera.conductor
              ? t.con(carrera.conductor.nombre, carrera.conductor.placa)
              : t.buscando}
          </Text>
          <Text style={{ color: '#666B73' }}>{t.noRepetimos}</Text>
          <Boton texto={t.ver(envio)} alTocar={() => alVer(carrera)} testID="ver-mi-carrera" />
          <Boton texto={t.cerrar} alTocar={alCerrar} secundario />
        </View>
      ) : null}
    </Modal>
  );
}
