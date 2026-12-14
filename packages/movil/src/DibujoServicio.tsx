import { useState } from 'react';
import { Image, View } from 'react-native';
import { urlDibujoServicio } from '@tumbite/compartido';
import { Icono } from './diseno';
import { COLOR } from './tokens';
import { URL_SERVIDOR } from './servidor';

/**
 * C-DIBUJO-DEL-SERVIDOR (14 dic 2026, orden de Richard por Gerencia) — todos los países. El dibujo de
 * un servicio, en este orden:
 *  1. el que manda el servidor (el mismo archivo de la app, desde el almacén): un servicio nuevo sale
 *     con su dibujo aunque la app sea vieja;
 *  2. si no viene o no carga, el que trae la app;
 *  3. si no hay ninguno, un vehículo genérico. NUNCA la caja de Envíos ni la comida: los conductores
 *     creían que les tocaba subir esas fotos.
 */
export function DibujoServicio({
  dibujo,
  local,
  ancho,
  alto,
  base = URL_SERVIDOR,
  testID,
}: {
  /** La dirección que manda el servidor (`/datos/servicios/dibujo/...`), si mandó una. */
  dibujo?: string | null;
  /** El dibujo que trae la app para ese servicio, si lo tiene. */
  local?: number | null;
  ancho: number;
  alto: number;
  base?: string;
  testID?: string;
}) {
  const remoto = urlDibujoServicio(base, dibujo);
  const [fallo, setFallo] = useState<string | null>(null);
  const estilo = { width: ancho, height: alto };
  if (remoto && fallo !== remoto)
    return (
      <Image
        testID={testID ? `${testID}-servidor` : undefined}
        source={{ uri: remoto }}
        style={estilo}
        resizeMode="contain"
        onError={() => setFallo(remoto)}
        accessibilityIgnoresInvertColors
        accessible={false}
      />
    );
  if (local)
    return (
      <Image
        testID={testID ? `${testID}-app` : undefined}
        source={local}
        style={estilo}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
        accessible={false}
      />
    );
  return <VehiculoGenerico ancho={ancho} alto={alto} testID={testID} />;
}

/** El vehículo genérico: un auto de línea sobre un círculo suave, en el color de la marca. */
export function VehiculoGenerico({
  ancho,
  alto,
  testID,
}: {
  ancho: number;
  alto: number;
  testID?: string;
}) {
  const lado = Math.min(ancho, alto);
  return (
    <View
      testID={testID ? `${testID}-generico` : 'vehiculo-generico'}
      accessible={false}
      style={{ width: ancho, height: alto, alignItems: 'center', justifyContent: 'center' }}
    >
      <View
        style={{
          width: lado,
          height: lado,
          borderRadius: lado / 2,
          backgroundColor: COLOR.marcaSuave,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icono nombre="car-sport" tamano={Math.round(lado * 0.6)} color={COLOR.marca} />
      </View>
    </View>
  );
}
