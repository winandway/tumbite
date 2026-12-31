import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { C, Text } from '@tumbite/movil';
import { PruebaMotor } from '@tumbite/prueba-transistor';
import { textoResumen } from './textoResumen';
import { MOTOR_DE_PRUEBA } from './variante';

/** PRUEBA DE TRANSISTOR: qué motor lleva esta copia y su medida, con «Compartir» y «Empezar de cero». */
export function BarraMedida() {
  const [ocupado, setOcupado] = useState(false);
  if (!MOTOR_DE_PRUEBA || !PruebaMotor) return null;
  const medidor = PruebaMotor;
  const ver = async () => {
    setOcupado(true);
    try {
      const e = medidor.estado();
      const cuerpo = textoResumen(await medidor.resumen(), e.ultimaRespuesta);
      Alert.alert(`Medida · motor ${MOTOR_DE_PRUEBA}`, cuerpo, [
        { text: 'Empezar de cero', onPress: () => void medidor.borrarMedida() },
        { text: 'Compartir', onPress: () => medidor.compartir() },
        { text: 'Cerrar' },
      ]);
    } catch (e) {
      Alert.alert('Medida', `No se pudo leer: ${String(e)}`);
    } finally {
      setOcupado(false);
    }
  };
  return (
    <Pressable testID="prueba-medida" disabled={ocupado} onPress={() => void ver()}>
      <View style={{ backgroundColor: '#1F4D69', paddingVertical: 6, alignItems: 'center' }}>
        <Text style={{ color: C.fondo, fontSize: 12 }}>
          {`PRUEBAS · motor ${MOTOR_DE_PRUEBA} · ver medida`}
        </Text>
      </View>
    </Pressable>
  );
}
