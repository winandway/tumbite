/**
 * Las ilustraciones del formulario de viaje (las mismas del inicio, C-INICIO-NUEVO). Viven aparte de
 * las del inicio para que la variante «viajes» (C-IPHONE-SOLO-VIAJES) no arrastre las de comida y
 * tiendas dentro del paquete.
 */
import carro from '../../assets/inicio-nuevo/carro.webp';
import confort from '../../assets/inicio-nuevo/confort.webp';
import xl from '../../assets/inicio-nuevo/xl.webp';
import moto from '../../assets/inicio-nuevo/moto.webp';
import envios from '../../assets/inicio-nuevo/envios.webp';

export const IMG_VIAJE = {
  moto,
  envios,
  carros: { estandar: carro, comfort: confort, premium: confort, xl } as Record<string, number>,
};
