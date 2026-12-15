import { View } from 'react-native';
import { TarjetaRegaloCuenta } from '@tumbite/movil';

/**
 * C-TARJETA-VIRTUAL (Richard, 1 dic 2026): la tarjeta regalo del comercio (Inicio y Más), en Android
 * y en la web. El regalo de bienvenida del negocio (C-REGALO-COMERCIO-NUEVO) se da por ciudad.
 *
 * C-MERCHANT-SIN-DORMIDOS (14 dic 2026, rechazo 5.6 de Apple) — todos los países. En la app de
 * iPhone esta tarjeta NO va: Metro toma `RegaloComercio.ios.tsx`, que no dibuja nada, para TODA
 * persona que instale el iPhone (nunca por cuenta ni por servidor). Es una regla de compilación por
 * plataforma, a la vista en el código y con su prueba (`regaloComercioIphone.test.ts`).
 */
export function RegaloComercio() {
  return (
    <View style={{ marginBottom: 16 }}>
      <TarjetaRegaloCuenta quien="comercio" />
    </View>
  );
}
