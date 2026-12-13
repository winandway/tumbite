import { useLocalSearchParams } from 'expo-router';
import { conCuenta } from '../ConCuenta';
import { PantallaOne } from '../one/PantallaOne';

/** C-DIVOOX-ONE: pedir Moto o Carro hablando o escribiendo. */
function RutaOne() {
  const p = useLocalSearchParams<{ servicio?: string }>();
  return <PantallaOne servicio={p.servicio === 'carro' ? 'carro' : 'moto'} />;
}

export default conCuenta(RutaOne);
