/**
 * C-INICIO-NUEVO: ilustraciones de un solo estilo del borrador aprobado (Seedream 4, 17 nov 2026;
 * originales en progreso/borrador-inicio/img). Comida = pizza (regla de marca).
 */
import logoOscuro from '../../assets/inicio-nuevo/logo-oscuro.png';
// La pizza sale una sola vez (su cuadrito): el mosaico «Comida» lleva la hamburguesa.
import comida from '../../assets/inicio/servicio-comida.webp';
import mercado from '../../assets/inicio-nuevo/mercado.webp';
import farmacia from '../../assets/inicio-nuevo/farmacia.webp';
import licores from '../../assets/inicio-nuevo/licores.webp';
import flex from '../../assets/inicio-nuevo/flex.webp';
// C-CAMIONES-CLASIFICADOS (26 dic 2026): el cuadro «Camiones», el dibujo de su banner y los cuadros de
// «Más servicios» que no tenían dibujo. Seedream 4 + BiRefNet (scripts/marca/generar-inicio-camiones.mjs).
import camiones from '../../assets/inicio-nuevo/camiones.webp';
import heroeCamiones from '../../assets/inicio-nuevo/heroe-camiones.webp';
import regalos from '../../assets/inicio-nuevo/regalos.webp';
import viajesFijos from '../../assets/inicio-nuevo/viajes-fijos.webp';
import confianza from '../../assets/inicio-nuevo/confianza.webp';
import paquetes from '../../assets/inicio-nuevo/paquetes.webp';
import heroeMoto from '../../assets/inicio-nuevo/heroe-moto.webp';
// NINGUNA FOTO SE REPITE (9 dic): la pizza sale solo en su cuadrito; la cabecera de Comida lleva la
// bolsa de entrega.
import heroeComida from '../../assets/inicio/ilustracion-comida.webp';
import heroeMercado from '../../assets/inicio-nuevo/heroe-mercado.webp';
// C-CABECERAS-MARCA (27 nov 2026): Seedream 4 + BiRefNet; fuentes en docs/disenos/cabeceras-27nov.
import heroeCarro from '../../assets/inicio-nuevo/heroe-carro.webp';
import heroeFarmacia from '../../assets/inicio-nuevo/heroe-farmacia.webp';
import heroeLicores from '../../assets/inicio-nuevo/heroe-licores.webp';
import heroeFerreteria from '../../assets/inicio-nuevo/heroe-ferreteria.webp';
import heroeEnvios from '../../assets/inicio-nuevo/heroe-envios.webp';
import heroeBilletera from '../../assets/inicio-nuevo/heroe-billetera.webp';
import heroeAliados from '../../assets/inicio-nuevo/heroe-aliados.webp';
import ofertaSinFoto from '../../assets/inicio/relleno-oferta-hamburguesa.webp';
import fotoPizza from '../../assets/inicio-nuevo/foto-pizza.webp';

import type { ImagenCabecera } from '@tumbite/compartido';
import { IMG_VIAJE } from '../viajes/recursosViaje';

const { moto, envios } = IMG_VIAJE;
const carro = IMG_VIAJE.carros.estandar ?? 0;

export const IMG_NUEVO = {
  logoOscuro,
  servicios: { comida, mercado, farmacia, licores, carro, moto, envios, flex, camiones } as Record<
    string,
    number
  >,
  /** Los cuadros que se despliegan al tocar «Más servicios», cada uno con su dibujo. */
  mas: { licores, regalos, fijos: viajesFijos, confianza, paquetes, empresas: flex },
  dibujosDeBanner: { camiones: heroeCamiones },
  carros: IMG_VIAJE.carros,
  // Las diez cabeceras de marca: una imagen por cada una (C-CABECERAS-MARCA).
  heroes: {
    'heroe-moto': heroeMoto,
    'heroe-carro': heroeCarro,
    'heroe-comida': heroeComida,
    'heroe-mercado': heroeMercado,
    'heroe-farmacia': heroeFarmacia,
    'heroe-licores': heroeLicores,
    'heroe-ferreteria': heroeFerreteria,
    'heroe-envios': heroeEnvios,
    'heroe-billetera': heroeBilletera,
    'heroe-aliados': heroeAliados,
  } satisfies Record<ImagenCabecera, number>,
  ofertaSinFoto,
  fotoPizza,
};
