import { Image, View } from 'react-native';
import {
  Acceso,
  PantallaCarga,
  PuertaCorreo,
  PuertaTelefono,
  useSesion,
  Text,
} from '@tumbite/movil';
import { Inicio } from '../Inicio';
import { IMG } from '../piezas/recursos';
import { textosRest } from '../piezas/textos';

/** El negro de la pantalla de arranque (app.json, expo-splash-screen). */
const COLOR_ARRANQUE_REST = '#101010';

/**
 * Portada del acceso con el diseño aprobado: logotipo «Restaurante». El título («Entrar» o «Crear
 * cuenta») lo pone la pantalla de acceso (C-RESTAURANTE-DESDE-EL-TELEFONO).
 */
function Portada() {
  const { idioma } = useSesion();
  const t = textosRest(idioma);
  return (
    <View style={{ alignItems: 'center', marginBottom: 20 }}>
      <Image
        source={IMG.logoOscuro}
        style={{ width: 220, height: 64 }}
        resizeMode="contain"
        accessibilityLabel="Divoox"
      />
      <Text style={{ fontWeight: '800', fontSize: 20, color: '#FFFFFF', marginTop: -6 }}>
        {t.restaurante}
      </Text>
    </View>
  );
}

export default function Entrada() {
  const { cargando, usuario } = useSesion();
  // C-ARRANQUE-CON-MARCA: la pantalla de carga con la marca de la app mientras se lee la sesión.
  if (cargando) return <PantallaCarga />;
  return usuario ? (
    // C-COMERCIO-CONTACTOS (21 dic 2026, Richard): el comercio confirma su celular (WhatsApp, por donde le
    // llegan las alertas de pedidos) y su correo antes de entrar. Primero el celular, después el correo.
    // Cada puerta se arma de nuevo con cada cuenta (key). El servidor decide si hoy se exige.
    <PuertaTelefono key={`tel-${usuario.id}`}>
      <PuertaCorreo key={usuario.id}>
        <Inicio />
      </PuertaCorreo>
    </PuertaTelefono>
  ) : (
    // C-ACCESO-CON-CABECERA (26 nov 2026, Richard): «Entrar» sigue en el negro del arranque.
    <Acceso rolRegistro="restaurante" portada={<Portada />} cabecera={COLOR_ARRANQUE_REST} />
  );
}
