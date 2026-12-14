import { DibujoServicio } from '@tumbite/movil';
import comida from '../../assets/servicios/comida.webp';
import moto from '../../assets/servicios/moto.webp';
import carro from '../../assets/servicios/carro.webp';
import envios from '../../assets/servicios/envios.webp';
import flex from '../../assets/servicios/flex.webp';
// C-CARGA: «Carga y mudanzas» lleva el camión de mudanza del cliente (copia byte a byte).
import carga from '../../assets/carga/carga-mudanza.png';
// C-MOTOCARGA: la motocarga del cliente (copia byte a byte de inicio-nuevo/carga-motocarga.png).
import motocarga from '../../assets/carga/carga-motocarga.png';
// C-MOTOCARRO: el motocarro (el mismo dibujo del cliente, inicio-nuevo/flota-motocarro.webp).
import motocarro from '../../assets/driver/flota-motocarro.webp';

/**
 * C-ICONOS-SERVICIO (Richard, 18 nov 2026; todos los países): cada servicio de Driver lleva el MISMO
 * dibujo que el cliente (copias byte a byte de apps/cliente/assets/inicio-nuevo). «Moto con
 * pasajero» llevaba una bicicleta. El candado servicios/iconosServicio.test.ts compara los archivos.
 */
export const DIBUJOS_SERVICIO: ReadonlyMap<string, number> = new Map([
  ['comida', comida],
  ['moto', moto],
  ['carro', carro],
  ['envios', envios],
  ['flex', flex],
  ['carga', carga],
  ['motocarga', motocarga],
  ['motocarro', motocarro],
]);

/**
 * C-DIBUJO-DEL-SERVIDOR (14 dic 2026): primero el dibujo que manda el servidor, después el de la app y,
 * si no hay ninguno, un vehículo genérico. Antes caía a la caja de Envíos y los
 * conductores con un Driver viejo veían Motocarro y Motocarga como una caja.
 */
export function IconoServicio({
  id,
  dibujo,
  tamano = 36,
}: {
  id: string;
  dibujo?: string | null;
  tamano?: number;
}) {
  return (
    <DibujoServicio
      dibujo={dibujo}
      local={DIBUJOS_SERVICIO.get(id) ?? null}
      ancho={tamano}
      alto={tamano}
      testID={`dibujo-servicio-${id}`}
    />
  );
}
