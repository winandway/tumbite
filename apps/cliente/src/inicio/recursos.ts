/**
 * Recursos gráficos del inicio (carpeta diseno-frontend, diseño aprobado el 14 oct 2026).
 * Los «relleno-*» son fotos de muestra: se enseñan mientras no hay datos reales, marcadas
 * «Ejemplo», para que la pantalla nunca se vea vacía delante de un socio o un inversionista.
 */
import logo from '../../assets/inicio/logo.png';
import iconoCampana from '../../assets/inicio/icono-campana.png';
import iconoCupon from '../../assets/inicio/icono-cupon.png';
import iconoLupa from '../../assets/inicio/icono-lupa.png';
import iconoFiltros from '../../assets/inicio/icono-filtros.png';
import iconoBilletera from '../../assets/inicio/icono-billetera.png';
import iconoEstrella from '../../assets/inicio/icono-estrella.png';
import iconoCorazon from '../../assets/inicio/icono-corazon.png';
import iconoEnvio from '../../assets/inicio/icono-envio.png';
import navInicio from '../../assets/inicio/nav-inicio.png';
import navPedidos from '../../assets/inicio/nav-pedidos.png';
import navFavoritos from '../../assets/inicio/nav-favoritos.png';
import navCuenta from '../../assets/inicio/nav-cuenta.png';
// POR-1: Comida va con pizza, nunca con hamburguesa (regla de marca de Divoox).
import servicioComida from '../../assets/inicio/servicio-comida-pizza.webp';
import servicioMercado from '../../assets/inicio/servicio-mercado.webp';
import servicioEnvios from '../../assets/inicio/servicio-envios.webp';
import servicioFarmacia from '../../assets/inicio/servicio-farmacia.webp';
import servicioMoto from '../../assets/inicio/servicio-moto.png';
import servicioLicores from '../../assets/inicio/servicio-licores.webp';
import servicioCarro from '../../assets/inicio/servicio-carro.webp';
import servicioMas from '../../assets/inicio/servicio-mas.webp';
// C-AGUA-RECARGA (9 dic 2026): el botellón retornable (Seedream 4, misma familia de dibujos).
import servicioAgua from '../../assets/inicio/servicio-agua.webp';
// Fase cero (16 nov 2026): dibujos de los mosaicos, todos de la misma familia. Carro y moto, de la
// flota de marca de la web; el resto, generados con Seedream 4 (scripts/marca/generar-ilustraciones-servicio.mjs).
import flotaCarro from '../../assets/inicio/flota-carro.webp';
import flotaMoto from '../../assets/inicio/flota-moto.webp';
import flotaMotocarro from '../../assets/inicio-nuevo/flota-motocarro.webp';
import ilustracionComida from '../../assets/inicio/ilustracion-comida.webp';
import ilustracionMercado from '../../assets/inicio/ilustracion-mercado.webp';
import ilustracionFarmacia from '../../assets/inicio/ilustracion-farmacia.webp';
import ilustracionEnvios from '../../assets/inicio/ilustracion-envios.webp';
import ilustracionAgua from '../../assets/inicio/ilustracion-agua.webp';
import rellenoCombo from '../../assets/inicio/relleno-combo-familiar.webp';
import rellenoOfertaHamburguesa from '../../assets/inicio/relleno-oferta-hamburguesa.webp';
import rellenoOfertaSushi from '../../assets/inicio/relleno-oferta-sushi.webp';
import rellenoRestHamburguesas from '../../assets/inicio/relleno-restaurante-hamburguesas.webp';
import rellenoRestSushi from '../../assets/inicio/relleno-restaurante-sushi.webp';
import rellenoRestPizza from '../../assets/inicio/relleno-restaurante-pizza.webp';

export const IMG = {
  logo,
  iconoCampana,
  iconoCupon,
  iconoLupa,
  iconoFiltros,
  iconoBilletera,
  iconoEstrella,
  iconoCorazon,
  iconoEnvio,
  nav: { inicio: navInicio, pedidos: navPedidos, favoritos: navFavoritos, cuenta: navCuenta },
  servicios: {
    comida: servicioComida,
    mercado: servicioMercado,
    envios: servicioEnvios,
    farmacia: servicioFarmacia,
    moto: servicioMoto,
    licores: servicioLicores,
    carro: servicioCarro,
    agua: servicioAgua,
    mas: servicioMas,
  },
  relleno: {
    combo: rellenoCombo,
    pizza: rellenoRestPizza,
    ofertas: [rellenoOfertaHamburguesa, rellenoOfertaSushi],
    restaurantes: [rellenoRestHamburguesas, rellenoRestSushi, rellenoRestPizza],
  },
} as const;

/**
 * Foto de muestra según la categoría del restaurante (cuando no subió la suya). C-FOTO-QUE-CORRESPONDE
 * (auditor de tiendas, 18 nov 2026): una categoría sin foto propia (pollo, arepas, café…) llevaba
 * por turnos una hamburguesa, un sushi o una pizza: una foto que no corresponde. Ahora lleva la
 * ilustración neutra de comida.
 */
export function fotoDeRelleno(categoria: string) {
  const c = categoria.toLowerCase();
  if (/pizza/.test(c)) return rellenoRestPizza;
  if (/sushi|japon/.test(c)) return rellenoRestSushi;
  if (/hamburg|burger/.test(c)) return rellenoRestHamburguesas;
  return ilustracionComida;
}

/** Ícono de cada servicio y de cada pestaña (mapas, para no indexar objetos con texto). */
export const ICONO_SERVICIO = new Map<keyof typeof IMG.servicios, number>(
  Object.entries(IMG.servicios) as [keyof typeof IMG.servicios, number][],
);
export const ICONO_NAV = new Map<keyof typeof IMG.nav, number>(
  Object.entries(IMG.nav) as [keyof typeof IMG.nav, number][],
);

/** Fase cero: el dibujo de cada mosaico de servicio (los que no están aquí usan su ícono). */
export const DIBUJO_SERVICIO = new Map<string, number>([
  ['comida', ilustracionComida],
  ['carro', flotaCarro],
  ['moto', flotaMoto],
  ['motocarro', flotaMotocarro],
  ['mercado', ilustracionMercado],
  ['farmacia', ilustracionFarmacia],
  ['envios', ilustracionEnvios],
  ['agua', ilustracionAgua],
]);
