import type { Idioma } from '@tumbite/compartido';
import type { NombreIcono } from '../Icono';
import { GUIAS_MOTO } from './borradores/moto';
import { GUIAS_CARRO } from './carro';
import { CAMIONETA_PUBLICADA, GUIAS_CAMIONETA } from './camioneta';
import { AGUA_PUBLICADA, GUIAS_AGUA } from './agua';
import { GUIA_CARGA_RAPIDA } from './cargaRapida';
import { ANUNCIO_FLOTA_PUBLICADA, GUIA_ANUNCIO_FLOTA } from './anuncioFlota';
import { GUIAS_MOTOCARGA, MOTOCARGA_PUBLICADA } from './motocarga';
import { GUIAS_MOTOCARRO, MOTOCARRO_PUBLICADA } from './motocarro';
import { GUIA_CARGA } from './carga';
import { GUIAS_REFRIGERADO, REFRIGERADO_PUBLICADA } from './cargaRefrigerada';
import { GUIA_MISMA_RUTA, MISMA_RUTA_PUBLICADA } from './mismaRuta';
import { GUIAS_LINEAS, LINEAS_PUBLICADA } from './lineas';
import { GUIAS_PERU, PERU_PUBLICADA } from './peru';
import { GUIAS_VIAJES_FIJOS, VIAJES_FIJOS_PUBLICADA } from './viajesFijos';
import { GUIA_VERIFICAR_CELULAR, VERIFICAR_CELULAR_PUBLICADA } from './verificarCelular';
import { GUIAS_TARIFA_SERVICIO, TARIFA_SERVICIO_PUBLICADA } from './tarifaServicio';
import { ESPERA_PUNTOS_PUBLICADA, GUIA_ESPERA_PUNTOS } from './esperaPuntos';
import { GUIA_PRECIO_ZONA, PRECIO_ZONA_PUBLICADA } from './precioZona';
import { CAMBIAR_DESTINO_PUBLICADA, GUIAS_CAMBIAR_DESTINO } from './cambiarDestino';
import { GUIAS_MOVER_RECOGIDA, MOVER_RECOGIDA_PUBLICADA } from './moverRecogida';
import { GUIAS_PIN_MATA_MAPA, PIN_MATA_MAPA_PUBLICADA } from './pinMataMapa';
import { GUIA_VIAJE_TERCERO, VIAJE_TERCERO_PUBLICADA } from './viajeTercero';
import { GUIA_MAPA_SIN_SENAL, MAPA_SIN_SENAL_PUBLICADA } from './mapaSinSenal';
import { GUIA_ESPERA } from './esperaViaje';
import { GUIAS_AGUINALDO } from './aguinaldo';
import { GUIA_AVISOS_VIAJE } from './avisosViaje';
import { GUIAS_CANCELACION } from './cancelacionJusta';
import { GUIA_MOVIMIENTOS } from './movimientosGanancias';
import { GUIAS_AVISOS_QUE_RECIBES } from './avisosQueRecibes';
import { GUIA_AVISOS_DIVOOX } from './avisosDivoox';
import { GUIAS_SEMANA } from './semana';
import { GUIAS_DOCS } from './guiasDocs';
import { FOTO_CARA_PUBLICADA, GUIAS_FOTO_CARA } from './fotoCara';
import { CUENTA_UNICA_PUBLICADA, GUIAS_CUENTA_UNICA } from './cuentaUnica';
import { conRegistroCiudad } from './registroCiudad';
import { GUIAS_MANUAL_GERENTE, PORTADA_MANUAL_GERENTE } from './manualGerente';
import { conManualArranque } from './manualArranque';
import { GUIA_CAMISA_OFICIAL } from './camisaOficial';
import { GUIA_FIRMAR_CONTRATO } from './firmarContrato';

/**
 * Docs de Divoox: cada guía es su propia página (/docs/<seccion>/<guia>), para poder pasarle
 * el enlace a una persona como soporte y para que Google la indexe sola.
 */
export type Captura = { src: string; alt: string; pie: string };
export type Guia = {
  id: string;
  titulo: string;
  resumen: string;
  /** «Cómo funciona», en párrafos, antes de los pasos: para leer, vender o dar un curso. */
  explicacion?: string[];
  /** Capturas reales de la pantalla, con texto alternativo para lectores y para Google. */
  capturas?: Captura[];
  /** Las preguntas que la gente hace y que esta guía responde («¿Cómo hago…?»). */
  preguntas?: string[];
  pasos: string[];
  nota?: string;
  /** Archivos para descargar (las presentaciones en PDF). */
  descargas?: { texto: string; href: string }[];
  /**
   * C-GUIA-GERENTE (6 dic 2026): una guía que es la portada de un manual lleva su índice, en orden, con
   * las guías que lo forman («seccion/guia»). Se muestran como tarjetas numeradas con el título y el
   * resumen de cada guía en el idioma de la página: nada se copia dos veces.
   */
  indice?: string[];
  /**
   * C-TUTORIALES-VIDEO: el tutorial del «Manual de arranque» cuyo video va arriba de la guía (el
   * mismo que abre el banner; se sube desde el panel).
   */
  tutorial?: string;
};
export type SeccionDocs = {
  id:
    | 'courses'
    | 'starter'
    | 'ordering'
    | 'restaurants'
    | 'drivers'
    | 'trust'
    | 'business'
    | 'account';
  titulo: string;
  icono: NombreIcono;
  guias: Guia[];
};

const es: SeccionDocs[] = [
  {
    id: 'courses',
    titulo: 'Cursos y presentaciones',
    icono: 'presentacion',
    guias: [
      {
        id: 'customers-presentation',
        titulo: 'Presentación para clientes',
        resumen:
          'Lo nuevo para pedir en Divoox: programar, pedir otra vez, «Te puede gustar», el pedido en grupo y compartir el seguimiento.',
        explicacion: [
          'Seis láminas con pantallas reales de la app, para mostrarle a cualquier persona cómo pedir mejor.',
          'Sirve para redes, para mandar por WhatsApp o para explicarlo en una charla.',
        ],
        descargas: [
          {
            texto: 'Descargar la presentación para clientes (PDF)',
            href: '/docs/presentaciones/divoox-clientes-es.pdf',
          },
        ],
        capturas: [
          {
            src: '/docs/presentacion-clientes-es.webp',
            alt: 'La portada de la presentación de Divoox para clientes, con el logo y el título.',
            pie: 'La portada de la presentación para clientes.',
          },
          {
            src: '/docs/presentacion-clientes-2-es.webp',
            alt: 'Una lámina de la presentación de Divoox para clientes, con una pantalla real de la app al lado de la explicación.',
            pie: 'Cada lámina muestra una pantalla real de la app con su explicación.',
          },
        ],
        preguntas: ['¿Tienen una presentación de Divoox para clientes?'],
        pasos: ['Toca «Descargar».', 'Ábrela en pantalla completa o compártela.'],
      },
      {
        id: 'restaurants-presentation',
        titulo: 'Presentación para restaurantes',
        resumen:
          'Las láminas para las charlas con restaurantes: qué gana el restaurante con cada herramienta de Divoox.',
        explicacion: [
          'Pedidos programados y en grupo, clientes que vuelven y clientes nuevos, el tablero, la comanda impresa, la conexión con su caja y las reseñas.',
          'Cada lámina lleva la pantalla real que el restaurante va a usar.',
        ],
        descargas: [
          {
            texto: 'Descargar la presentación para restaurantes (PDF)',
            href: '/docs/presentaciones/divoox-restaurantes-es.pdf',
          },
        ],
        capturas: [
          {
            src: '/docs/presentacion-restaurantes-es.webp',
            alt: 'La portada de la presentación de Divoox para restaurantes, con el logo y el título.',
            pie: 'La portada de la presentación para restaurantes.',
          },
          {
            src: '/docs/presentacion-restaurantes-2-es.webp',
            alt: 'Una lámina de la presentación de Divoox para restaurantes, con una pantalla real de la app al lado de la explicación.',
            pie: 'Cada lámina muestra una pantalla real de la app con su explicación.',
          },
        ],
        preguntas: [
          '¿Tienen una presentación de Divoox para restaurantes?',
          '¿Qué le muestro a un restaurante en una charla?',
        ],
        pasos: [
          'Toca «Descargar».',
          'Proyéctala en la charla o mándala después por WhatsApp o correo.',
        ],
      },
      {
        id: 'salespeople-presentation',
        titulo: 'Curso para vendedores',
        resumen:
          'Cómo vender Divoox a un restaurante y acompañarlo desde el registro hasta su primer pedido.',
        explicacion: [
          'Qué vendes y qué gana el restaurante, cómo mostrarle lo que cuesta con la calculadora de la web (sin inventar números), el registro, su lista para abrir, un menú que vende y su primer pedido.',
          'Es el material de estudio de cada vendedor antes de salir a la calle, y sirve para dar el curso.',
        ],
        descargas: [
          {
            texto: 'Descargar el curso para vendedores (PDF)',
            href: '/docs/presentaciones/divoox-vendedores-es.pdf',
          },
        ],
        capturas: [
          {
            src: '/docs/presentacion-vendedores-es.webp',
            alt: 'La portada de la presentación de Divoox para vendedores, con el logo y el título.',
            pie: 'La portada de la presentación para vendedores.',
          },
          {
            src: '/docs/presentacion-vendedores-2-es.webp',
            alt: 'Una lámina de la presentación de Divoox para vendedores, con una pantalla real de la app al lado de la explicación.',
            pie: 'Cada lámina muestra una pantalla real de la app con su explicación.',
          },
        ],
        preguntas: ['¿Cómo vendo Divoox a un restaurante?', '¿Qué hago en la primera visita?'],
        pasos: [
          'Léela completa antes de tu primera visita.',
          'En la visita, abre la calculadora y haz el registro con el restaurante.',
        ],
      },
      {
        id: 'drivers-presentation',
        titulo: 'Presentación para repartidores',
        resumen:
          'Cómo se gana con Divoox: conectarse, las ofertas, los turnos, el repartidor destacado, la seguridad y las ganancias.',
        explicacion: [
          'Para reclutar repartidores o para la charla de bienvenida, con las pantallas reales de la app Divoox Driver.',
        ],
        descargas: [
          {
            texto: 'Descargar la presentación para repartidores (PDF)',
            href: '/docs/presentaciones/divoox-repartidores-es.pdf',
          },
        ],
        capturas: [
          {
            src: '/docs/presentacion-repartidores-es.webp',
            alt: 'La portada de la presentación de Divoox para repartidores, con el logo y el título.',
            pie: 'La portada de la presentación para repartidores.',
          },
          {
            src: '/docs/presentacion-repartidores-2-es.webp',
            alt: 'Una lámina de la presentación de Divoox para repartidores, con una pantalla real de la app al lado de la explicación.',
            pie: 'Cada lámina muestra una pantalla real de la app con su explicación.',
          },
        ],
        preguntas: ['¿Tienen una presentación para repartidores?'],
        pasos: ['Toca «Descargar».', 'Compártela con quien quiera repartir con Divoox.'],
      },
      {
        id: 'presentations',
        titulo: 'Todas las presentaciones',
        resumen:
          'Las cuatro presentaciones de Divoox en PDF, para clientes, restaurantes, vendedores y repartidores.',
        descargas: [
          {
            texto: 'Descargar la presentación para clientes (PDF)',
            href: '/docs/presentaciones/divoox-clientes-es.pdf',
          },
          {
            texto: 'Descargar la presentación para restaurantes (PDF)',
            href: '/docs/presentaciones/divoox-restaurantes-es.pdf',
          },
          {
            texto: 'Descargar el curso para vendedores (PDF)',
            href: '/docs/presentaciones/divoox-vendedores-es.pdf',
          },
          {
            texto: 'Descargar la presentación para repartidores (PDF)',
            href: '/docs/presentaciones/divoox-repartidores-es.pdf',
          },
        ],
        capturas: [
          {
            src: '/docs/presentacion-clientes-es.webp',
            alt: 'La portada de la presentación de Divoox para clientes, con el logo y el título.',
            pie: 'La portada de la presentación para clientes.',
          },
          {
            src: '/docs/presentacion-restaurantes-es.webp',
            alt: 'La portada de la presentación de Divoox para restaurantes, con el logo y el título.',
            pie: 'La portada de la presentación para restaurantes.',
          },
          {
            src: '/docs/presentacion-repartidores-es.webp',
            alt: 'La portada de la presentación de Divoox para repartidores, con el logo y el título.',
            pie: 'La portada de la presentación para repartidores.',
          },
          {
            src: '/docs/presentacion-vendedores-es.webp',
            alt: 'La portada de la presentación de Divoox para vendedores, con el logo y el título.',
            pie: 'La portada de la presentación para vendedores.',
          },
        ],
        preguntas: ['¿Dónde están las presentaciones de Divoox?'],
        pasos: ['Elige la que necesitas.'],
      },
    ],
  },
  {
    id: 'ordering',
    titulo: 'Para pedir',
    icono: 'pizza',
    guias: [
      {
        id: 'where-divoox-works',
        titulo: '¿Divoox llega a mi zona? Avísame cuando llegue',
        resumen:
          'Cualquier persona, en cualquier país, puede crear su cuenta. Si Divoox todavía no llega a tu zona, la app te lo dice y te avisa por correo el día que llegue.',
        explicacion: [
          'Creas tu cuenta una sola vez y te sirve en cualquier lugar donde Divoox esté disponible.',
          'Cuando pones una dirección donde todavía no llegamos, la app te lo dice con claridad y te ofrece «Avísame cuando llegue». Con tu ubicación, la app ya sabe tu ciudad, tu municipio y tu estado: solo tocas el botón. Si no compartes tu ubicación, escribes tu ciudad o pueblo (no solo el estado). El aviso va al correo de tu cuenta.',
          'En la web también puedes tocar «Usar mi ubicación»: ves tu ciudad en el mapa antes de anotarte. Si tienes un negocio, te pedimos su nombre, qué vende, su dirección y su teléfono, para llamarte el día que abramos.',
          'Cada aviso cuenta: abrimos primero en las ciudades donde más personas y más restaurantes nos lo piden.',
        ],
        capturas: [
          {
            src: '/docs/cliente-avisame-es.webp',
            alt: 'App de Divoox con el aviso «Todavía no llegamos a tu zona» y el formulario «Avísame cuando llegue».',
            pie: 'Si todavía no llegamos, te anotas ahí mismo con tu ciudad.',
          },
          {
            src: '/docs/cliente-avisame-listo-es.webp',
            alt: 'Confirmación en verde: «Listo. Te avisamos por correo cuando Divoox llegue a tu ciudad».',
            pie: 'La confirmación queda en la misma pantalla.',
          },
        ],
        preguntas: [
          '¿Divoox llega a mi zona?',
          '¿Cómo me entero cuando Divoox llegue a mi ciudad?',
        ],
        pasos: [
          'Abre Divoox y pon tu dirección.',
          'Si ves «Todavía no llegamos a tu zona», revisa tu ciudad en «Avísame cuando llegue» (o escríbela si no compartiste tu ubicación).',
          'Toca el botón. Te escribimos al correo de tu cuenta el día que abramos.',
        ],
      },
      {
        id: 'shop-stores',
        titulo: 'Compra en el supermercado, la farmacia o la licorería',
        resumen:
          'En Mercado, Farmacia, Licores y Más ves las tiendas cerca de ti, buscas un producto en todas a la vez y eliges qué hacer si falta algo.',
        explicacion: [
          'Divoox no es solo comida. Toca Mercado, Farmacia, Licores o Más en el inicio y verás las tiendas cerca de tu dirección: primero las abiertas y las más cercanas, con cuántos productos tienen y cuánto tardan.',
          'Arriba hay un buscador que busca en todas las tiendas a la vez: escribes «leche» y ves en qué tienda está, a qué precio y a qué distancia. Tocas el resultado y entras a esa tienda.',
          'Dentro de la tienda, los productos están por pasillos (bebidas, lácteos, despensa…), como en el súper. Cada producto muestra su foto, su precio y, si está rebajado, el precio de antes tachado. Lo que está agotado no aparece.',
          'Las frutas, verduras y carnes que se venden al peso muestran un precio estimado: la tienda las pesa al preparar tu pedido y pagas el peso real (te contamos cómo en «Productos por peso: pagas el peso real»). Si un producto tiene alcohol o tabaco, el pedido se entrega en mano, nunca en la puerta, y el repartidor te pide identificación: tienes que ser mayor de 21 años.',
          'El alcohol solo se puede pedir en las horas que permite la ley de cada estado: en Florida, de 7:00 de la mañana a medianoche; en Michigan, de 7:00 de la mañana a 2:00 de la madrugada, y el domingo desde el mediodía. Fuera de esas horas, el producto dice desde qué hora está disponible y no se puede agregar; el resto de la tienda se compra como siempre. También puedes programar el pedido para más tarde.',
          'En el carrito eliges, producto por producto, qué hacer si la tienda no lo tiene: reembolsarlo, que te traigan uno parecido sin cobrarte de más, que te pregunten por el chat del pedido, o «Elegir uno»: buscas en la misma tienda el producto exacto que quieres en su lugar. Si no eliges nada, se reembolsa.',
          'Con «Elegir uno», la tienda ve tu reemplazo al preparar el pedido. Si el tuyo no está, te lleva el que elegiste sin preguntarte otra vez, y nunca te cobramos más de lo que autorizaste: si cuesta menos, te devolvemos la diferencia. Si tampoco tiene el que elegiste, te devolvemos lo que pagaste por ese producto.',
          'Si elegiste que te pregunten, y la tienda no tiene un producto, te puede proponer hasta tres reemplazos con su precio. Tocas el que quieras y listo, sin escribir en el chat. Si el reemplazo cuesta más, pagas lo mismo que el original; si cuesta menos, te devolvemos la diferencia. También puedes quitarlo o cancelar todo.',
          'Las tiendas abren ciudad por ciudad. Si en la tuya todavía no hay, el servicio no aparece en tu app hasta que abra.',
        ],
        capturas: [
          {
            src: '/docs/tiendas-cliente-tienda-es.webp',
            alt: 'Una tienda por dentro en la app de Divoox, con los pasillos, el buscador y los productos con su precio.',
            pie: 'La tienda por pasillos, con el buscador arriba y el botón + en cada producto.',
          },
          {
            src: '/docs/tiendas-cliente-carrito-es.webp',
            alt: 'El carrito de una tienda en la app de Divoox, con la opción de qué hacer si falta cada producto.',
            pie: 'En el carrito eliges qué hacer si falta cada producto.',
          },
          {
            src: '/docs/tiendas-cliente-reemplazo-es.webp',
            alt: 'El carrito de una tienda en la app de Divoox con «Elegir uno» marcado y el reemplazo elegido: «Si no hay, te llevamos: Aguacates».',
            pie: 'Con «Elegir uno» buscas en la misma tienda el reemplazo exacto que quieres.',
          },
          {
            src: '/docs/tiendas-panel-pedido-es.webp',
            alt: 'El pedido en el panel de la tienda, con la nota de cada producto; en uno dice «Si no hay: Aguacates (lo eligió el cliente)».',
            pie: 'La tienda ve tu reemplazo al preparar el pedido.',
          },
        ],
        preguntas: [
          '¿Cómo compro en un supermercado o farmacia con Divoox?',
          '¿Cómo busco un producto en todas las tiendas?',
          '¿Qué pasa si la tienda no tiene un producto que pedí?',
          '¿Por qué el precio de las frutas dice «estimado»?',
        ],
        pasos: [
          'En el inicio, toca Mercado, Farmacia, Licores o Más, y después «Ver tiendas cerca».',
          'Elige una tienda, o escribe el producto en el buscador para verlo en todas.',
          'Toca el + de cada producto que quieras.',
          'Abre el carrito y elige qué hacer si falta cada producto.',
          'Paga como siempre y sigue tu pedido en «Pedidos».',
        ],
      },
      {
        id: 'weighted-items',
        titulo: 'Productos por peso: pagas el peso real',
        resumen:
          'Las frutas, verduras y carnes se piden a un peso estimado y se cobran por lo que pesan de verdad, nunca más de un 15 % por encima.',
        explicacion: [
          'En el supermercado, los guineos, el aguacate o la carne no pesan siempre lo mismo. Por eso, en Divoox esos productos muestran un precio estimado: el peso promedio por el precio por libra o por kilo de la tienda.',
          'Al pagar, en tu tarjeta se retiene un poco más que el total: el total estimado más un margen del 15 % de los productos por peso. Es una retención, no un cobro. El carrito te dice exactamente cuánto se retiene antes de pagar.',
          'Mientras prepara tu pedido, la tienda pesa cada producto y escribe el peso real. El total se recalcula solo: si pesa menos, pagas menos; si pesa un poco más, pagas ese poco más, pero nunca pasa del 15 % sobre lo estimado. Si la tienda tiene más que eso, quita un poco o te lo marca como faltante.',
          'Al entregar se cobra el total real y el resto de la retención se libera. En tu pedido, el recibo muestra cada producto con «Peso estimado → peso real» y lo que costó, para que veas de dónde sale cada centavo.',
          'Así lo hacen los grandes del reparto de mercado: retienen un poco más al pedir y cobran solo lo que se entrega. Si pagas en efectivo o por transferencia al repartidor, la regla es la misma: pagas el total real que ves en tu pedido.',
        ],
        capturas: [
          {
            src: '/docs/tiendas-cliente-retencion-es.webp',
            alt: 'El carrito de una tienda en la app de Divoox, con el total y lo que se retiene en la tarjeta por los productos por peso.',
            pie: 'Antes de pagar ves cuánto se retiene en tu tarjeta.',
          },
          {
            src: '/docs/tiendas-panel-peso-es.webp',
            alt: 'Un pedido de tienda en el panel de Divoox, con el campo «Peso real» y el botón «Guardar peso».',
            pie: 'La tienda pesa el producto y escribe el peso real.',
          },
          {
            src: '/docs/tiendas-cliente-peso-real-es.webp',
            alt: 'El recibo de un pedido en la app de Divoox, con el peso estimado y el peso real de los guineos.',
            pie: 'En tu recibo, el peso estimado y el real de cada producto.',
          },
        ],
        preguntas: [
          '¿Por qué el precio de las frutas dice «estimado»?',
          '¿Por qué me retienen más que el total en la tarjeta?',
          '¿Cuánto más me pueden cobrar por el peso?',
          '¿Dónde veo cuánto pesó lo que compré?',
        ],
        pasos: [
          'Agrega los productos por peso: el precio que ves es el estimado.',
          'En el carrito, mira cuánto se retiene en tu tarjeta y paga.',
          'La tienda pesa cada producto al preparar tu pedido.',
          'Al recibir, se cobra el peso real; el resto de la retención se libera.',
          'Abre tu pedido para ver el peso estimado y el real en el recibo.',
        ],
      },
      {
        id: 'order-alerts-and-calls',
        titulo: 'Los avisos de tu pedido y cómo llamar al repartidor sin dar tu número',
        resumen:
          'Te avisamos cuando el repartidor está a 5 minutos, cuando debes salir a recibir (si pediste en mano) y cuando está en tu puerta, también por SMS. Y puedes llamarlo con número oculto.',
        explicacion: [
          'Mientras tu pedido viene en camino, la app te avisa: «Llega en 5 minutos» cuando el repartidor está a unos 5 minutos; «Sal a recibir tu pedido» a 2 minutos si elegiste entrega en mano; «Casi llega» a una cuadra; y «Tu repartidor está en tu puerta» al llegar.',
          'Los avisos de «en tu puerta» y «no te encuentran» también te llegan por mensaje de texto (SMS) al celular de tu cuenta, por si el celular está en silencio o sin datos.',
          'Si necesitas hablar con el repartidor, toca «Llamar al repartidor (número oculto)»: te llamamos a ti primero y, al contestar, te conectamos con él. Ninguno de los dos ve el número del otro: los dos ven el número de Divoox. El repartidor puede llamarte igual.',
          'El chat del pedido sigue disponible para escribir sin llamar.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-llamar-es.webp',
            alt: 'Pedido en camino en la app del cliente con el botón «Llamar al repartidor (número oculto)» y el aviso «Te estamos llamando. Contesta y te conectamos con tu repartidor».',
            pie: 'Llamas sin dar tu número: Divoox los conecta.',
          },
        ],
        preguntas: [
          '¿Cómo sé cuándo llega mi pedido?',
          '¿Puedo llamar al repartidor?',
          '¿El repartidor ve mi número de teléfono?',
        ],
        pasos: [
          'Ten el celular de tu cuenta a mano: los avisos llegan por la app y por SMS.',
          'Si pediste en mano, sal cuando veas «Sal a recibir tu pedido».',
          'Para hablar, toca «Llamar al repartidor (número oculto)» y contesta la llamada.',
        ],
      },
      {
        id: 'my-orders-and-reorder',
        titulo: 'Tus pedidos: historial, recibo y repetir',
        resumen:
          'En la pestaña Pedidos ves cada pedido con su estado y total, abres el recibo completo y vuelves a pedir lo mismo con un toque.',
        explicacion: [
          'La pestaña Pedidos (abajo, la segunda) lista todos tus pedidos, del más reciente al más viejo, con la fecha, el estado y el total. Los que van en curso dicen «En curso».',
          'Cada pedido muestra la foto del local, la fecha, cuántos artículos llevó y su estado con color: verde si se entregó, azul si va en curso y gris si se canceló. «Ver recibo» abre el pedido con el desglose: comida, envío, servicio, impuesto (si aplica en tu ciudad), propina y total, además del seguimiento y la calificación.',
          '«Pedir otra vez» arma otra vez tu carrito con los mismos platos o productos, cantidades y opciones, con el precio de hoy. Si alguno ya no está disponible, te decimos cuál y ponemos los que sí.',
          'También sirve con las tiendas (mercado, farmacia y más): se repite incluso lo que elegiste hacer si falta un producto.',
          'Al terminar un pedido, en su pantalla aparece «Pedir otra vez» con el mismo efecto. Y en el inicio, la fila «Pedir otra vez» muestra los últimos comercios donde recibiste un pedido: un toque y está en tu carrito.',
          'Si tenías otro carrito a medias, primero te preguntamos si lo cambiamos.',
        ],
        capturas: [
          {
            src: '/docs/cliente-pedir-otra-vez-es.webp',
            alt: 'El inicio de la app de Divoox con la fila «Pedir otra vez» y el último pedido de una tienda.',
            pie: 'En el inicio, «Pedir otra vez» te deja repetir un pedido con un toque.',
          },
          {
            src: '/docs/recorrido-cliente-ticket-es.webp',
            alt: 'El recibo de un pedido en la app de Divoox.',
            pie: 'El recibo de tu pedido, siempre a mano.',
          },
          {
            src: '/docs/recorrido-cliente-mi-cuenta-es.webp',
            alt: 'La pantalla Mi cuenta en la app de Divoox, con tus pedidos.',
            pie: 'Tus pedidos están en Mi cuenta.',
          },
        ],
        preguntas: [
          '¿Dónde veo mis pedidos anteriores?',
          '¿Cómo vuelvo a pedir lo mismo?',
          '¿Dónde está el recibo?',
        ],
        pasos: [
          'Toca Pedidos en la barra de abajo.',
          'Toca «Ver recibo» o «Pedir otra vez». Si el pedido va en curso, toca «Seguir mi pedido».',
          'Si repites, revisa el carrito y paga como siempre.',
        ],
      },
      {
        id: 'schedule-an-order',
        titulo: 'Programar un pedido para más tarde',
        resumen:
          'Elige el día y la media hora en que quieres recibir tu pedido, desde una hora adelante hasta seis días después.',
        explicacion: [
          'En el carrito, en «¿Cuándo lo quieres?», toca «Programar». Aparecen los días y, debajo, las franjas de media hora en que el restaurante o la tienda está abierto.',
          'El precio y el envío son los mismos que si lo pidieras ahora. La tarjeta se autoriza al pedir y se cobra al entregar, como siempre.',
          'El restaurante ve tu pedido marcado como «Programado» con su hora, y 45 minutos antes recibe el aviso de empezar a prepararlo para que llegue dentro de tu franja. El repartidor lo recibe a tiempo para eso.',
          'En la pantalla de tu pedido ves «Programado para» con el día y la hora. Mientras el restaurante no lo acepte, puedes cancelarlo y el dinero vuelve.',
          'No se puede programar en días festivos del comercio ni fuera de su horario.',
        ],
        capturas: [
          {
            src: '/docs/cliente-programar-es.webp',
            alt: 'El carrito de Divoox con «¿Cuándo lo quieres?»: lo antes posible o programar, los días y las franjas de media hora.',
            pie: 'Eliges el día y la media hora; la franja elegida queda marcada.',
          },
        ],
        preguntas: [
          '¿Puedo pedir comida para mañana?',
          '¿Cuesta más programar un pedido?',
          '¿Con cuánta anticipación puedo programar?',
        ],
        pasos: [
          'Arma tu carrito como siempre.',
          'En «¿Cuándo lo quieres?», toca «Programar».',
          'Elige el día y la franja, y paga.',
        ],
      },
      {
        id: 'group-order',
        titulo: 'Pedido en grupo: cada uno elige lo suyo',
        resumen:
          'Arma un pedido para la oficina, la familia o los amigos: compartes un enlace, cada persona agrega lo suyo y tú pagas todo junto.',
        explicacion: [
          'En el menú del restaurante, o en la página de una tienda (mercado, farmacia y más), toca «Hacer un pedido en grupo». Se abre tu pedido en grupo con el botón «Compartir el enlace». En las tiendas, cada producto lleva lo que elegiste hacer si falta.',
          'Cada persona abre el enlace con su cuenta de Divoox, toca «Agregar mis platos» y elige del menú como siempre, con sus opciones. Lo suyo aparece con su nombre.',
          'Cada quien puede quitar lo suyo. Tú, que armaste el pedido, puedes quitar cualquier plato.',
          'Si quieres, pon una hora de cierre (en 30 minutos, 1 hora o 2 horas). Al llegar la hora nadie puede agregar más y te avisamos para que revises y pagues.',
          'Cuando estén todos, toca «Cerrar y pagar»: nadie puede agregar más, los platos pasan a tu carrito con el precio de hoy y pagas como siempre. Si algo ya no está disponible, te avisamos y no se cobra.',
        ],
        capturas: [
          {
            src: '/docs/cliente-grupo-boton-es.webp',
            alt: 'El menú de un restaurante en la app de Divoox con el enlace «Hacer un pedido en grupo» debajo del nombre.',
            pie: 'En el menú del restaurante toca «Hacer un pedido en grupo».',
          },
          {
            src: '/docs/cliente-grupo-es.webp',
            alt: 'La pantalla del pedido en grupo en la app de Divoox, con la hora de cierre, el botón para compartir el enlace y el de agregar platos.',
            pie: 'Compartes el enlace, eliges la hora de cierre y cada persona agrega lo suyo.',
          },
        ],
        preguntas: [
          '¿Cómo hago un pedido para varias personas?',
          '¿Quién paga el pedido en grupo?',
          '¿Los demás necesitan cuenta?',
        ],
        pasos: [
          'En el menú, toca «Hacer un pedido en grupo».',
          'Comparte el enlace; cada uno agrega lo suyo.',
          'Toca «Cerrar y pagar» y paga desde tu carrito.',
        ],
      },
      {
        id: 'share-tracking',
        titulo: 'Compartir el seguimiento de tu pedido',
        resumen:
          'Manda un enlace para que otra persona vea cómo va tu pedido, sin cuenta y sin ver tus datos.',
        explicacion: [
          'En la pantalla de tu pedido, toca «Compartir el seguimiento» y elige a quién mandarlo.',
          'Quien abre el enlace ve el estado del pedido, de qué restaurante es, la llegada como rango («Llega entre…») y, cuando va en camino, el nombre del repartidor, dónde va en el mapa y hace cuánto se actualizó. Si se pierde la señal del repartidor, el enlace también lo dice.',
          'No ve tu dirección, tu nombre ni lo que pagaste. El enlace se apaga solo cuando el pedido se entrega o se cancela.',
        ],
        capturas: [
          {
            src: '/docs/cliente-compartir-seguimiento-es.webp',
            alt: 'El seguimiento de un pedido en la app de Divoox, con el mapa, el detalle del pedido y el enlace «Compartir el seguimiento».',
            pie: 'Debajo del detalle del pedido está «Compartir el seguimiento».',
          },
          {
            src: '/docs/recorrido-cliente-sin-senal-es.webp',
            alt: 'El pedido en camino con el aviso «Perdimos la señal de tu repartidor» y su última ubicación conocida en el mapa.',
            pie: 'Si el repartidor pierde la señal, te lo decimos en vez de mostrar un punto que parece en vivo.',
          },
        ],
        preguntas: ['¿Cómo le muestro a alguien dónde va mi pedido?', '¿Qué ve la otra persona?'],
        pasos: [
          'Abre tu pedido.',
          'Toca «Compartir el seguimiento».',
          'Mándalo por WhatsApp, mensaje o correo.',
        ],
      },
      {
        id: 'you-might-like',
        titulo: '«Te puede gustar»: restaurantes nuevos para ti',
        resumen:
          'En el inicio te mostramos restaurantes abiertos y cercanos del tipo de comida que ya pediste y que todavía no probaste.',
        explicacion: [
          'Cuando ya recibiste algún pedido, el inicio suma la fila «Te puede gustar», debajo de «Pedir otra vez».',
          'Salen restaurantes del mismo tipo de comida que ya pediste (pizza, sushi, comida cubana…), abiertos ahora y del más cercano al más lejano. Los que ya probaste no se repiten aquí: están en «Pedir otra vez».',
          'Si todavía no pediste nada, la fila no aparece y ves la lista de siempre.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-te-puede-gustar-es.webp',
            alt: 'El inicio de la app de Divoox con la fila «Te puede gustar» debajo de «Pedir otra vez»: una pizzería abierta y cercana que la persona todavía no probó.',
            pie: 'Debajo de «Pedir otra vez» aparece «Te puede gustar», con locales nuevos del tipo de comida que ya pediste.',
          },
        ],
        preguntas: ['¿Por qué me recomiendan estos restaurantes?'],
        pasos: ['Abre el inicio.', 'Desliza la fila «Te puede gustar» y toca uno.'],
      },
      {
        id: 'favorites',
        titulo: 'Favoritos: guarda tus restaurantes',
        resumen:
          'Toca el corazón de un restaurante para guardarlo en Favoritos y encontrarlo al instante la próxima vez.',
        explicacion: [
          'En la lista de restaurantes cada tarjeta tiene un corazón. Tocarlo guarda el restaurante; tocarlo otra vez lo quita.',
          'La pestaña Favoritos (abajo, la tercera) muestra tus guardados con su tipo de comida y si está abierto ahora. Toca uno para ver su menú.',
          'Tus favoritos se guardan en tu cuenta: los ves en cualquier celular donde entres.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-favoritos-es.webp',
            alt: 'Pantalla Favoritos de la app del cliente con un restaurante guardado, su tipo de comida y si está abierto.',
            pie: 'Tus restaurantes guardados, listos para pedir otra vez.',
          },
        ],
        preguntas: ['¿Cómo guardo un restaurante?', '¿Dónde están mis favoritos?'],
        pasos: [
          'Toca el corazón en la tarjeta del restaurante.',
          'Ábrelos desde la pestaña Favoritos.',
        ],
      },
      {
        id: 'saved-addresses',
        titulo: 'Tus lugares guardados: Casa, Trabajo y los tuyos',
        resumen:
          'Guarda Casa, Trabajo y los lugares a los que vas seguido, con su nombre, su ícono y el punto exacto. Es una sola lista para todos los servicios: Moto, Carro, Envíos y Comida.',
        explicacion: [
          'Debajo de «¿A dónde vas?» (y de «Entregar en» en Envíos) hay una fila que se desliza: Casa, Trabajo, tus lugares y, al final, un «+». Tocar un lugar lo pone como destino.',
          'Con «+» se abre una hoja: escribes el nombre, eliges uno de ocho íconos (casa, trabajo, escuela, gimnasio, corazón, estrella, tienda, hospital) y marcas la dirección con el pin fijo en el mapa, con «Estoy aquí» y un punto de referencia. «Guardar» se activa cuando hay nombre y dirección.',
          'Si Casa o Trabajo todavía no tienen dirección, al tocarlos se abre la misma hoja con el nombre ya puesto.',
          'Para editar o borrar un lugar, mantenlo presionado. «Borrar lugar» está dentro de los tres puntos y pide confirmación; se quita en todos los servicios y tus viajes y pedidos anteriores no cambian.',
          'Es la misma lista que ves en el carrito de Comida («Tus direcciones»): un lugar que guardas en Moto también te sirve para pedir comida, con su punto exacto y su referencia.',
          'Si se cierra la app mientras escribes un lugar nuevo, al volver lo encuentras como lo dejaste.',
        ],
        capturas: [
          {
            src: '/docs/inicio-nuevo-lugar-es.webp',
            alt: 'Hoja «Nuevo lugar»: casilla del nombre, los ocho íconos y «Buscar la dirección y marcar la puerta», con el botón «Guardar».',
            pie: 'Nombre, ícono y el punto exacto: así se guarda un lugar.',
          },
          {
            src: '/docs/inicio-nuevo-borrar-es.webp',
            alt: 'Opciones de un lugar guardado: su ícono, nombre y dirección, los tres puntos con «Borrar lugar» y el botón «Editar».',
            pie: 'Mantén presionado un lugar para editarlo o borrarlo.',
          },
          {
            src: '/docs/inicio-nuevo-destino-es.webp',
            alt: 'Pantalla «¿A dónde vas?»: casilla para escribir, «Fijar destino en el mapa», la fila de lugares guardados y la lista de recientes.',
            pie: 'En «¿A dónde vas?» tus lugares están arriba, a un toque.',
          },
        ],
        preguntas: [
          '¿Cómo guardo mi casa o mi trabajo?',
          '¿Cómo borro un lugar guardado?',
          '¿Mis lugares sirven también para Comida?',
        ],
        pasos: [
          'En Moto, Viajes o Envíos, toca «+» en la fila de lugares.',
          'Escribe el nombre, elige un ícono y marca la dirección en el mapa.',
          'Toca «Guardar». La próxima vez, tócalo en la fila y queda como destino.',
        ],
      },
      {
        id: 'exact-spot',
        titulo: 'El punto exacto: «Estoy aquí», el pin fijo y tu punto de referencia',
        resumen:
          'En avenidas largas, la dirección sola no basta. Mueve el mapa hasta tu puerta, toca «Estoy aquí» si ya estás en el lugar y escribe un punto de referencia: el repartidor o el conductor llega directo.',
        explicacion: [
          'Cuando eliges una dirección, Divoox te muestra el mapa con un pin fijo en el centro, como las grandes apps de reparto y de viajes. No hace falta tocar el pin: mueves el mapa con el dedo hasta que la punta quede justo en tu puerta. Arriba ves la dirección de ese punto, que se actualiza sola.',
          'Si ya estás en el lugar, toca el botón grande «Estoy aquí» y el mapa salta a donde estás. Si el teléfono no tiene permiso para saber tu ubicación, te lo decimos en palabras y puedes mover el mapa a mano.',
          'Debajo del mapa hay dos casillas opcionales: «Punto de referencia» (por ejemplo, «portón negro frente a la panadería») y «Casa o apartamento». Las dos le llegan al repartidor o al conductor junto con la dirección.',
          'Al tocar «Confirmar este punto», la app te ofrece guardar fotos de tu puerta. Si tocas «Ahora no», vuelves a la pantalla de inicio con tu dirección lista: nunca te quedas en una pantalla vacía.',
          'El mismo pin fijo está al pedir comida, al marcar dónde te recoge una moto o un carro, el destino del viaje, los envíos de paquetes y la página web donde confirmas dónde recibes un paquete.',
          'En Moto, Carro y Envíos, cada casilla trae debajo su propio enlace, como en las grandes apps de viajes: «Fijar recogida en el mapa» bajo el punto de recogida y «Fijar destino en el mapa» bajo el destino. En el carrito de comida dice «Fijar entrega en el mapa». Cuando el punto ya está marcado, la línea se pone en verde y puedes tocar «Ajustar el punto».',
        ],
        capturas: [
          {
            src: '/docs/punto-exacto-buscar-es.webp',
            alt: 'Hoja «¿A dónde te lo llevamos?» de la app de Divoox con la casilla de dirección y el botón «Estoy aquí».',
            pie: 'Escribe tu dirección o toca «Estoy aquí».',
          },
          {
            src: '/docs/punto-exacto-pin-v2-es.webp',
            alt: 'Pantalla «Confirma el punto de encuentro»: arriba la dirección del punto, el botón «Estoy aquí», el mapa con el pin fijo, el punto de referencia y «Confirmar este punto».',
            pie: 'Mueve el mapa hasta tu puerta y agrega un punto de referencia.',
          },
          {
            src: '/docs/punto-exacto-fijar-es.webp',
            alt: 'Pantalla Moto de la app de Divoox: casilla «Punto de recogida» con «Fijar recogida en el mapa» debajo, y casilla «¿A dónde vas?» con «Fijar destino en el mapa» debajo.',
            pie: 'Cada casilla tiene su propio «Fijar en el mapa».',
          },
          {
            src: '/docs/recorrido-editar-direccion-nueva-es.webp',
            alt: 'Hoja «Tu dirección quedó guardada» con la cabecera roja y el pin, el paso «¿Dónde te entregamos?» con Casa, Trabajo y los demás tipos, el nombre de la dirección y los botones «Guardar cambios» y «Ahora no».',
            pie: 'Al guardarla puedes ponerle nombre, datos y fotos de la entrada, o tocar «Ahora no».',
          },
          {
            src: '/docs/punto-exacto-web-es.webp',
            alt: 'Página web «Confirma dónde recibes tu paquete» con el botón «Estoy aquí», el mapa con el pin fijo y «Punto exacto marcado» en verde.',
            pie: 'En la web de envíos funciona igual: el pin queda fijo y mueves el mapa.',
          },
        ],
        preguntas: [
          '¿Cómo marco mi puerta exacta en el mapa?',
          '¿Qué pongo en el punto de referencia?',
          '¿Para qué sirve el botón «Estoy aquí»?',
        ],
        pasos: [
          'Toca «Entregar en» arriba en el inicio y escribe tu dirección, o toca «Estoy aquí».',
          'Mueve el mapa hasta que la punta del pin quede en tu puerta.',
          'Escribe un punto de referencia y, si hace falta, tu casa o apartamento.',
          'Toca «Confirmar este punto».',
        ],
      },
      {
        id: 'divoox-one',
        titulo: 'Divoox One: pide tu Moto o tu Carro hablando',
        resumen:
          'Dile a Divoox One a dónde vas, con tu voz o escribiendo. Te arma el viaje con el precio de siempre y solo se pide cuando tocas «Confirmar viaje».',
        explicacion: [
          'En la pantalla de Moto o de Carro verás la tarjeta negra «Divoox One», justo debajo de la foto del vehículo. Tócala y te atiende Camila: te saluda por tu nombre y te ofrece atajos como «Llévame a casa» o «Llévame al trabajo». Toca uno, o di a dónde vas, por ejemplo: «una moto de aquí a mi casa». También puedes escribirlo.',
          'La primera vez te explicamos cómo funciona: grabas una nota de hasta 15 segundos, tu voz se pasa a texto con el reconocimiento de voz de tu celular y Divoox no guarda el audio. Antes de enviarlo ves el texto y lo puedes corregir. Si prefieres no usar el micrófono, toca «Prefiero escribir».',
          'Divoox One entiende «aquí», «mi casa», «mi trabajo», tus lugares guardados y los lugares conocidos de tu ciudad. Si hay dos parecidos, te muestra botones para que elijas el tuyo. Si todavía no guardaste tu casa, te lo dice y te lleva a guardarla.',
          'Camila te manda la ruta y tu vehículo con el precio, y debajo la tarjeta «Tu viaje» con el origen, el destino, el vehículo, la distancia, el tiempo y el precio, que es el mismo que verías pidiendo a mano. Ahí puedes cambiar la forma de pago.',
          'Nada se pide hasta que tocas «Confirmar viaje». Si algo no está bien, toca «Cambiar algo» y dilo otra vez. El pedido a mano sigue en la misma pantalla: toca «Pedir a mano» cuando quieras.',
          'Divoox One se enciende ciudad por ciudad. Si en tu ciudad no ves la tarjeta, pide tu viaje como siempre: te avisamos apenas esté en tu ciudad.',
        ],
        capturas: [
          {
            src: '/docs/divoox-one-entrada-es.webp',
            alt: 'Pantalla Moto de la app de Divoox con la tarjeta negra «Divoox One · Dímelo y te pido el viaje» debajo de la foto de la moto.',
            pie: 'Toca la tarjeta «Divoox One» en la pantalla de Moto o de Carro.',
          },
          {
            src: '/docs/divoox-one-inicio-es.webp',
            alt: 'Inicio de Divoox One: bloque rojo con «¡Hola, Ana! Soy Camila. Yo te llevo.», la cara de Camila con casco y audífono, y tres atajos: Llévame a casa, Llévame al trabajo y Otro lugar.',
            pie: 'Camila te saluda. Toca un atajo, habla o escribe.',
          },
          {
            src: '/docs/divoox-one-permiso-es.webp',
            alt: 'Hoja «Pide tu viaje hablando»: nota de voz de hasta 15 segundos, el reconocimiento de voz del celular la pasa a texto, Divoox no guarda el audio y nada se pide hasta tocar «Confirmar viaje», con los botones «Aceptar y empezar» y «Prefiero escribir».',
            pie: 'La primera vez te contamos cómo funciona. Puedes hablar o escribir.',
          },
          {
            src: '/docs/divoox-one-duda-es.webp',
            alt: 'Conversación de Divoox One: «una moto desde la plaza hasta mi casa» y la pregunta «¿Desde cuál?» con dos botones, Plaza Central y Plaza del Parque.',
            pie: 'Si hay dos lugares parecidos, eliges el tuyo con un toque.',
          },
          {
            src: '/docs/divoox-one-tarjeta-es.webp',
            alt: 'Conversación con Camila: «Listo. Este es tu viaje:», dos postales (Tu ruta y Tu moto con el precio en un sello rojo) y la tarjeta «Tu viaje» desde Plaza Central hasta Casa, con el precio, efectivo al conductor, «Confirmar viaje» y «Cambiar algo».',
            pie: 'Revisa la tarjeta y toca «Confirmar viaje». Antes de eso no se pide nada.',
          },
        ],
        preguntas: [
          '¿Cómo pido una moto hablando?',
          '¿Divoox One guarda mi voz?',
          '¿Divoox One puede pedir un viaje sin que yo lo confirme?',
          '¿Por qué no veo Divoox One en mi ciudad?',
        ],
        pasos: [
          'Abre Moto o Carro y toca la tarjeta «Divoox One».',
          'Di a dónde vas o escríbelo, y revisa el texto.',
          'Si te muestra botones, toca el lugar correcto.',
          'Revisa la tarjeta «Tu viaje» y toca «Confirmar viaje».',
        ],
        nota: 'El precio es el mismo que pidiendo a mano. Si no quieres usar Divoox One, toca «Pedir a mano».',
      },
      {
        id: 'gift-codes',
        titulo: 'Regalos de Divoox: agrega tu código y paga menos en mano',
        resumen:
          'Divoox te puede regalar parte de tu viaje, envío o pedido. Agrega el código en la app una sola vez: se aplica solo y pagas en mano únicamente la diferencia. El regalo lo paga Divoox, no tu conductor.',
        explicacion: [
          'Un regalo de Divoox es un código (por ejemplo, el que te comparte Divoox al llegar a tu ciudad) o un saldo de regalo que ya tienes en tu cuenta y que se aplica solo, sin escribir nada.',
          'Para agregar un código: en Moto, Carro o Envíos, toca «Ver precio» y luego «¿Tienes un código de regalo?». Escríbelo y toca «Agregar». El código queda en tu cuenta y el precio se vuelve a calcular.',
          'Con el regalo aplicado verás el precio de siempre tachado, el regalo en verde y la línea «Pagas en mano» con lo que de verdad le pagas al conductor. Si el regalo cubre todo, dice «Gratis».',
          'En la comida pasa lo mismo: al pagar en efectivo o por transferencia al repartidor, el carrito aplica tu regalo solo y lo muestra como «Regalo de Divoox». También puedes escribir el código en la casilla de cupón.',
          'El regalo se usa pagando en mano (efectivo o pago móvil). Con tarjeta no se aplica.',
          'Cada regalo se usa una sola vez por persona, por número de celular y por teléfono. Necesitas tener tu número de celular en tu cuenta.',
          'Si cancelas el viaje o el pedido no sale, el regalo vuelve a quedar disponible para la próxima vez. Los regalos tienen un presupuesto: cuando se acaba, el código deja de funcionar.',
          'Tu conductor recibe lo que cubrió el regalo directamente de Divoox: no pierde nada por llevarte.',
          'Algunos regalos son por tiempo limitado o para un número de personas. Las condiciones de la promoción «Primer viaje de regalo» están en divoox.com/es/promo-terms.',
        ],
        capturas: [
          {
            src: '/docs/regalos-divoox-cliente-codigo-es.webp',
            alt: 'Tarjeta del precio del viaje en moto con la casilla «Código de regalo» y el botón «Agregar».',
            pie: 'Toca «¿Tienes un código de regalo?», escríbelo y toca «Agregar».',
          },
          {
            src: '/docs/regalos-divoox-cliente-precio-es.webp',
            alt: 'Precio del viaje con el precio de siempre tachado, el regalo de Divoox en verde y la línea «Pagas en mano».',
            pie: 'El precio de siempre tachado, el regalo en verde y lo que pagas en mano.',
          },
          {
            src: '/docs/regalos-divoox-cliente-viaje-es.webp',
            alt: 'Pantalla del viaje en curso con el conductor asignado, el regalo de Divoox y lo que se paga en mano.',
            pie: 'Durante el viaje sigues viendo cuánto pagas en mano.',
          },
        ],
        preguntas: [
          '¿Dónde escribo mi código de regalo?',
          '¿Por qué no se aplicó mi regalo?',
          '¿Quién paga el regalo, el conductor o Divoox?',
        ],
        pasos: [
          'Abre Moto, Carro o Envíos, escribe a dónde vas y toca «Ver precio».',
          'Toca «¿Tienes un código de regalo?», escribe el código y toca «Agregar».',
          'Revisa el precio: el regalo en verde y «Pagas en mano».',
          'Elige efectivo o pago móvil y pide. Le pagas al conductor solo la diferencia.',
        ],
      },
      {
        id: 'gift-cards',
        titulo: 'Tarjetas de regalo: regala Divoox y canjea un código',
        resumen:
          'Compra una tarjeta de regalo para alguien con el monto que quieras. Le llega un código por correo y, al canjearlo, queda como saldo para sus pedidos.',
        explicacion: [
          'Cuando las tarjetas de regalo están disponibles, aparecen en Mi cuenta → Tarjetas de regalo.',
          'Para regalar: escribe el monto, el correo de quien la recibe y, si quieres, su nombre y un mensaje. Paga con tu tarjeta, Apple Pay o Google Pay en la misma pantalla. Apenas se confirma el pago, le enviamos el código.',
          'Para canjear: escribe el código en «Canjear un código». El monto se suma a tu saldo de regalo, que ves arriba en la misma pantalla.',
          'En el carrito aparece «Usar mi saldo de regalo» con tu saldo. Encendido, el saldo paga la comida, el envío, el servicio y el impuesto; la propina se paga con tu tarjeta, porque es completa para el repartidor.',
          'Si un pedido pagado en parte con saldo se cancela, ese saldo vuelve a tu cuenta.',
          'Cada código sirve una sola vez.',
          'Regalar un pedido: en el carrito, enciende «Enviar como regalo», escribe la dirección de quien recibe, su nombre, su celular y, si quieres, un mensaje. Pagas como siempre. Al confirmarse el pago, le mandamos un SMS con tu mensaje y el enlace para seguir el pedido (sin ver precios ni tu dirección). El restaurante y el repartidor ven a quién entregarlo, pero nunca su celular. No se puede usar en «Recoger».',
        ],
        capturas: [
          {
            src: '/docs/cliente-mi-cuenta-es.webp',
            alt: 'Mi cuenta en la app Divoox con la entrada Tarjetas de regalo.',
            pie: 'Las tarjetas de regalo están en Mi cuenta.',
          },
          {
            src: '/docs/cliente-tarjetas-regalo-es.webp',
            alt: 'La pantalla Tarjetas de regalo: saldo, canjear un código y regalar una tarjeta con monto, correo y mensaje.',
            pie: 'Desde una sola pantalla ves tu saldo, canjeas un código o regalas una tarjeta.',
          },
        ],
        preguntas: [
          '¿Cómo regalo una tarjeta de Divoox?',
          '¿Cómo canjeo un código de regalo?',
          '¿El saldo de regalo paga la propina?',
        ],
        pasos: [
          'Mi cuenta → Tarjetas de regalo.',
          'Para regalar: monto, correo y «Comprar y enviar».',
          'Para canjear: escribe el código y toca «Canjear».',
        ],
      },
      {
        id: 'invite-a-friend',
        titulo: 'Invita a un amigo: crédito para los dos',
        resumen:
          'Comparte tu código personal o tu enlace. Tu amigo recibe un regalo y tú recibes tu premio cuando él completa sus primeros pedidos o viajes pagados.',
        explicacion: [
          'Cuando las invitaciones están disponibles, aparecen en Mi cuenta → Invita a un amigo. Ahí ves tu código, cuánto recibe tu amigo y cuánto recibes tú.',
          'Toca «Compartir mi código» y mándalo por WhatsApp, mensaje o correo, como prefieras.',
          'Tu amigo escribe tu código en «Código de invitación» al crear su cuenta, o después en Mi cuenta → Invita a un amigo, antes de su primer pedido o viaje. Su regalo le llega al momento: en las ciudades donde se paga en mano, su primer viaje gratis hasta el monto del programa; con tarjeta, saldo de regalo.',
          'Tú recibes tu premio cuando tu amigo completa los pedidos o viajes pagados que pide el programa de tu ciudad (por ejemplo, 3) y, si aplica, el gasto mínimo. La pantalla te dice exactamente qué hace falta. En la misma pantalla ves cuántos amigos usaron tu código y cuántos ya cumplieron.',
          'Los viajes o pedidos que tu amigo hace contigo como conductor no cuentan, y cada persona tiene un máximo de premios al mes.',
          'Cada amigo usa un solo código, una sola vez, y antes de su primer pedido. No puedes usar tu propio código.',
          'El saldo de regalo paga la comida, el envío, el servicio y el impuesto; la propina se paga con tu tarjeta.',
        ],
        capturas: [
          {
            src: '/docs/cliente-mi-cuenta-invitar-es.webp',
            alt: 'Mi cuenta en la app Divoox con la entrada Invita a un amigo arriba.',
            pie: 'Invita a un amigo está en Mi cuenta.',
          },
          {
            src: '/docs/cliente-invitar-amigo-es.webp',
            alt: 'La pantalla Invita a un amigo con el código personal, el botón Compartir mi código y cuántos amigos lo usaron.',
            pie: 'Tu código, cuánto recibe cada uno y el botón para compartirlo.',
          },
          {
            src: '/docs/cliente-invitar-codigo-es.webp',
            alt: 'La casilla Código de invitación con un código escrito y el botón Usar el código.',
            pie: 'Si te invitaron, escribes el código aquí antes de tu primer pedido.',
          },
        ],
        preguntas: [
          '¿Cómo invito a un amigo a Divoox?',
          '¿Cuándo recibo mi crédito por invitar?',
          '¿Dónde escribo el código que me pasaron?',
        ],
        pasos: [
          'Mi cuenta → Invita a un amigo.',
          'Toca «Compartir mi código» y mándaselo a tu amigo.',
          'Tu amigo lo escribe en «¿Te invitaron?» antes de su primer pedido.',
        ],
      },
      {
        id: 'divoox-plus',
        titulo: 'Divoox Plus: envío gratis y menos servicio por una cuota mensual',
        resumen:
          'Con Divoox Plus no pagas envío y pagas menos cargo de servicio en los pedidos que llegan al mínimo. Se renueva solo cada mes y lo cancelas cuando quieras.',
        explicacion: [
          'Cuando Divoox Plus está disponible, aparece en Mi cuenta. Ahí ves el precio, los beneficios y el pedido mínimo.',
          'Toca «Suscribirme» y paga con tu tarjeta, Apple Pay o Google Pay en la misma pantalla. En unos segundos dice «Tienes Divoox Plus».',
          'En el carrito, los pedidos que llegan al mínimo muestran la línea «Divoox Plus» con lo que te ahorras: el envío completo y parte del cargo de servicio. La propina y el impuesto no cambian.',
          'Se cobra cada mes en la misma fecha. Si cancelas, sigues con los beneficios hasta el final del mes que ya pagaste y no se vuelve a cobrar.',
          'Los pedidos para recoger en el local ya no llevan envío, así que el descuento de Plus no aplica en ellos.',
        ],
        capturas: [
          {
            src: '/docs/cliente-mi-cuenta-es.webp',
            alt: 'Mi cuenta en la app Divoox con las entradas Divoox Plus y Tarjetas de regalo.',
            pie: 'Divoox Plus está en Mi cuenta.',
          },
          {
            src: '/docs/cliente-plus-es.webp',
            alt: 'La pantalla de Divoox Plus con los beneficios, el precio mensual y el botón Suscribirme.',
            pie: 'Ves los beneficios y el precio antes de suscribirte.',
          },
        ],
        preguntas: [
          '¿Qué es Divoox Plus?',
          '¿Cómo cancelo Divoox Plus?',
          '¿Divoox Plus sirve en todos los pedidos?',
        ],
        pasos: [
          'Mi cuenta → Divoox Plus.',
          'Toca «Suscribirme» y paga.',
          'Para cancelar: Mi cuenta → Divoox Plus → «Cancelar Divoox Plus».',
        ],
      },
      {
        id: 'coupons',
        titulo: 'Cupones y promociones',
        resumen:
          'Escribe un código en el carrito y el descuento se aplica antes de pagar. Las promociones del momento salen en «Ofertas del día» del inicio.',
        explicacion: [
          'En el carrito, en «Cupón o código promocional», escribe el código y toca «Aplicar». Si vale, verás «Cupón aplicado» y el descuento en el desglose; si no, te decimos por qué (venció, es de otro restaurante, no llegas al mínimo, ya lo usaste).',
          'Hay cupones de monto fijo, de porcentaje sobre la comida y de envío gratis. Algunos son solo para tu primer pedido o para un restaurante.',
          'El descuento nunca sale del restaurante ni del repartidor: lo pone Divoox.',
          'Si tocaste «Continuar al pago» y no pagaste, ese pedido no se queda con tu cupón: cuando vuelves a pedir, el pedido sin pagar se cierra y el cupón queda libre para el nuevo. Y si un pedido se cancela, el cupón te vuelve.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-cupon-es.webp',
            alt: 'Carrito con el cupón aplicado y el descuento restado del total.',
            pie: 'El cupón se aplica antes de pagar y el descuento se ve en el total.',
          },
        ],
        preguntas: ['¿Dónde pongo un cupón?', '¿Por qué no me acepta el código?'],
        pasos: [
          'Escribe el código en el carrito y toca «Aplicar».',
          'Revisa el descuento en el desglose y paga.',
        ],
      },
      {
        id: 'report-a-problem',
        titulo: 'Reportar un problema con tu pedido',
        resumen:
          'Faltó algo, llegó frío, llegó tarde: dinos qué pasó con dos toques. Si faltó un plato, marcas cuál y, cuando está activado, se te devuelve solo ese valor.',
        explicacion: [
          'En el pedido, toca «Tengo un problema». Elige qué pasó: faltó algo, me llegó otro pedido, llegó frío o dañado, llegó muy tarde, problema con el repartidor u otra cosa.',
          'Si faltó algo, si te llegó un plato equivocado o si llegó dañado, marca esos platos. Divoox calcula cuánto valen; si el reembolso automático está encendido en tu ciudad, se te devuelve ese monto a tu tarjeta en unos días; si no, una persona del equipo lo revisa y te responde por correo.',
          'Si el plato vino equivocado o dañado, puedes agregar una foto. Solo la ven tú y nuestro equipo de soporte.',
          'El reembolso automático se da una vez por pedido. Si vuelves a reportar algo del mismo pedido, lo revisa una persona.',
          'Tu reporte queda en una conversación privada con un enlace que te llega por correo.',
        ],
        capturas: [
          {
            src: '/docs/cliente-ayuda-pedido-es.webp',
            alt: 'Reportar un plato equivocado en la app de Divoox: se marcan los platos y se puede agregar una foto.',
            pie: 'Marcas el plato equivocado y, si quieres, agregas una foto.',
          },
          {
            src: '/docs/recorrido-cliente-falta-plato-es.webp',
            alt: 'Reportar que faltó un plato en la app de Divoox.',
            pie: 'Dices qué faltó y lo revisamos.',
          },
          {
            src: '/docs/recorrido-cliente-chat-es.webp',
            alt: 'El chat de ayuda de un pedido en la app de Divoox.',
            pie: 'El chat de ayuda del pedido.',
          },
        ],
        preguntas: [
          'Faltó un plato, ¿qué hago?',
          '¿Me devuelven el dinero si falta algo?',
          'Me llegó un plato equivocado o dañado, ¿qué hago?',
        ],
        pasos: [
          'Abre el pedido y toca «Tengo un problema».',
          'Elige el motivo y marca los platos que faltaron, vinieron equivocados o llegaron dañados.',
          'Si quieres, agrega una foto del plato.',
          'Escribe lo que quieras agregar y envía.',
        ],
      },
      {
        id: 'pay-on-delivery',
        titulo: 'Pagar al recibir: efectivo o transferencia al repartidor',
        resumen:
          'En las ciudades donde está activo, puedes elegir pagar cuando llega tu pedido: en efectivo al repartidor, o con una transferencia a la cuenta que él tiene publicada. Tu pedido queda confirmado al instante, sin tarjeta.',
        explicacion: [
          'En el carrito, debajo de «¿Cómo quieres recibirlo?», aparece «¿Cómo pagas?» con las opciones que tu ciudad permite: tarjeta, efectivo al recibir o transferencia al repartidor. Si tu ciudad solo acepta tarjeta, esa pregunta no aparece. En Venezuela la comida se le paga directo al restaurante por pago móvil y al conductor solo el envío: está en la guía «Pagar tu comida en Venezuela».',
          'Con efectivo: el restaurante recibe tu pedido de inmediato y el repartidor te lo trae. Al llegar le pagas el total que ves en el seguimiento (la propina que dejaste en la app no se le cobra en efectivo: es aparte y es toda para él).',
          'Con transferencia: en el seguimiento ves el nombre del titular y la cuenta publicada del repartidor (por ejemplo, su número de pago móvil o su cuenta de banco) y el monto exacto. Transfieres cuando lo tengas enfrente; él lo confirma en su banco.',
          'Si no pagas al recibir, el pedido se cancela y queda un saldo pendiente en tu cuenta: no podrás volver a pedir al recibir hasta resolverlo con soporte.',
          'Si transferiste y el repartidor dice que no le llegó, o el monto no cuadra, toca «Tengo un problema con el cobro» en tu pedido: soporte revisa el caso con los dos.',
          'Los precios, el envío, el servicio, la propina y el total se muestran en la moneda de la ciudad del restaurante, en las ciudades donde Divoox opere. Nada se convierte: el monto que ves en el carrito y en el seguimiento es el que pagas.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-pago-al-recibir-es.webp',
            alt: 'Carrito con la pregunta «¿Cómo pagas?» y la opción «Efectivo al recibir» elegida; el botón dice «Pedir y pagar al recibir».',
            pie: 'Eliges efectivo y pagas al repartidor cuando llegue.',
          },
        ],
        preguntas: [
          '¿Puedo pagar en efectivo?',
          '¿Cómo le transfiero al repartidor?',
          '¿Qué pasa si no tengo cómo pagar cuando llega?',
        ],
        pasos: [
          'Arma tu carrito y elige cómo recibirlo.',
          'En «¿Cómo pagas?», elige efectivo o transferencia al repartidor.',
          'Toca «Pedir y pagar al recibir»: el pedido queda confirmado.',
          'Cuando llegue, paga el total (sin la propina) en efectivo o transfiere a la cuenta que ves en el seguimiento.',
        ],
      },
      {
        id: 'apple-pay-google-pay',
        titulo: 'Cómo pagas tu pedido',
        resumen:
          'Pagas con tu tarjeta dentro de la app, sin salir a otra página. Se autoriza al pedir y se cobra al entregar.',
        explicacion: [
          'Al confirmar tu pedido se abre el formulario de pago dentro de la app y pagas con tu tarjeta; si quieres, queda guardada para la próxima vez. En la pantalla de pago de la app se paga con tarjeta; Apple Pay y Google Pay no están ahí.',
          'Es el mismo cobro: se autoriza al pedir y se cobra al entregar (si cancelas antes de que el restaurante acepte, no se te cobra nada).',
          'Tus datos de pago los guarda Stripe; Divoox nunca ve el número de tu tarjeta.',
        ],
        capturas: [
          {
            src: '/docs/cliente-carrito-pagar-es.webp',
            alt: 'El carrito de la app de Divoox con la propina, el cupón, el total y el botón «Continuar al pago».',
            pie: 'Al tocar «Continuar al pago» eliges cómo pagar.',
          },
        ],
        preguntas: [
          '¿Cómo pago mi pedido?',
          '¿Puedo pagar con Apple Pay?',
          '¿Puedo pagar con Google Pay?',
        ],
        pasos: [
          'Arma tu carrito y toca «Continuar al pago».',
          'Escribe los datos de tu tarjeta en el formulario de pago, o usa la que ya guardaste.',
          'Toca «Pagar»: el pedido queda confirmado y lo sigues en vivo.',
        ],
      },
      {
        id: 'home-screen',
        titulo: 'La pantalla de inicio: qué hay y qué hace cada cosa',
        resumen:
          'Arriba, una portada con lo nuevo de tu ciudad; encima de ella, a dónde te llevamos el pedido y el buscador. Debajo, los servicios de Divoox en cuatro columnas, las promociones que pasan solas y las filas de restaurantes, supermercados, farmacias, tiendas y servicios de tu ciudad.',
        explicacion: [
          'La portada: arriba, sobre fondo oscuro, el logo de Divoox, la campana de avisos y el idioma (español o inglés). Debajo, una imagen con un titular de lo que hay en tu ciudad. Cambia cada vez que abres la app; tócala y te lleva a ese servicio o a esa promoción.',
          '«Entregar en»: la tarjeta blanca encima de la portada dice a dónde te llevamos el pedido (tu ubicación actual o la dirección que elegiste). Tócala para cambiarla. Debajo está el buscador de comida, tiendas y productos.',
          'Los servicios: siempre los ocho, en cuatro columnas: Comida, Mercado, Farmacia, Licores, Viajes (Carro), Moto, Envíos (Express) y Más servicios. Si uno todavía no llega a tu zona, al tocarlo te lo decimos y puedes pedir que te avisemos. Cuando los usas varias veces, se ordenan solos por lo que más usas y lo ves escrito arriba.',
          'Cada servicio abre directo su pantalla, sin pasos de más: Comida abre los restaurantes; Moto y Viajes, el formulario del viaje; Envíos, el envío de A a B; Mercado, Farmacia y Licores, las tiendas cercanas.',
          'Promociones: tarjetas rojas que pasan solas, con la oferta y su código. Solo salen promociones reales de tu ciudad; si hoy no hay ninguna, no ocupan espacio.',
          'Nuevos negocios: cuando un comercio de tu ciudad se registra, sale primero en esta fila durante un mes y además en su categoría. Si no hay comercios nuevos, la fila no aparece.',
          'Entre las filas verás banners grandes: primero los de comercios reales; los demás son espacios libres para el que quiera anunciar su negocio, y al tocarlos te explican cómo.',
          'Restaurantes cerca de ti: los abiertos más cercanos van primero, con su nota y el tiempo de entrega, y un puntito verde en la foto. «Ver todos» abre la lista completa. Desliza la fila de lado para ver más.',
          'Después vienen las filas de Supermercados, Agua y bebidas, Farmacias, Ferreterías, Más tiendas y Viajes, entradas y servicios. Cada negocio real de tu ciudad lleva su puntito verde.',
          'Los cuadritos con un puntito gris y «Disponible · Gratis» son espacios libres: están esperando a un negocio de tu ciudad. Si tienes uno, tócalo: te decimos cómo subir tu negocio gratis a Divoox Merchant y ocupar ese lugar con tu foto y tu nombre.',
          'En «Viajes, entradas y servicios» van los negocios que no hacen entregas (agencias de viajes, hoteles, clínicas, gimnasios, talleres). Ahí el espacio cuesta 360 dólares al año, con contrato de un año y un mes de regalo; el botón te deja escribirnos.',
          'Barra de abajo: Inicio, Pedidos, Favoritos, Wallet (tus tarjetas de regalo y tu saldo) y Mi cuenta.',
          'Si cierras la app con un viaje o un envío en curso, al abrirla vuelves directo a ese viaje, no al inicio.',
        ],
        capturas: [
          {
            src: '/docs/inicio-nuevo-inicio-es.webp',
            alt: 'Inicio de la app de Divoox: portada oscura con el logo, la campana y el idioma, el titular y el dibujo de una moto; encima, «Entregar en · Ubicación actual», el buscador y los servicios en cuatro columnas.',
            pie: 'La portada cambia cada vez que abres la app; los servicios van a la vista.',
          },
          {
            src: '/docs/inicio-espacios-es.webp',
            alt: 'Inicio de la app de Divoox: «Restaurantes cerca de ti» con cuadritos de foto, el recuadro «Este espacio puede ser tuyo» y la fila de Supermercados.',
            pie: 'Los negocios reales llevan el puntito verde; los espacios libres, el gris y «Disponible · Gratis».',
          },
          {
            src: '/docs/inicio-espacios-hoja-es.webp',
            alt: 'Hoja de un espacio libre: foto de una pizza, «Este espacio está disponible para una pizzería, totalmente gratis» y el botón «Subir mi pizzería gratis».',
            pie: 'Al tocar un espacio libre, el dueño de un negocio ve cómo ocuparlo gratis.',
          },
        ],
        preguntas: [
          '¿Qué significa cada cosa del inicio?',
          '¿Cómo cambio la dirección de entrega?',
          '¿Por qué no veo todos los servicios?',
          '¿Qué significa «Disponible · Gratis» en el inicio?',
          '¿Cómo pongo mi negocio en el inicio de Divoox?',
        ],
        pasos: [
          'Revisa en «Entregar en» que la dirección sea la correcta; si no, tócala y cámbiala.',
          'Toca el servicio que necesitas: se abre directo su pantalla.',
          'O busca lo que se te antoja en el buscador.',
          'Baja para ver las filas de restaurantes, tiendas y servicios; desliza cada una de lado.',
          '¿Tienes un negocio? Toca un espacio «Disponible · Gratis» de tu categoría y sigue el botón para subirlo.',
          'Usa la barra de abajo para ir a tus pedidos, tus favoritos, tu Wallet o tu cuenta.',
        ],
      },
      {
        id: 'search',
        titulo: 'Buscar en Divoox: restaurantes, platos y tipos de comida',
        resumen:
          'Toca el buscador del inicio y escribe lo que se te antoja. Mientras escribes, Divoox busca en tu ciudad y te muestra los restaurantes y los platos que coinciden, con los abiertos primero.',
        explicacion: [
          'El buscador del inicio abre una pantalla propia, como en las grandes apps de reparto. Escribe al menos dos letras: el nombre de un restaurante, un plato («pizza», «sushi») o un tipo de comida («cubana»).',
          'Los resultados llegan solos mientras escribes, sin tocar nada más, y vienen en dos pestañas: «Restaurantes» y «Platos». Cada pestaña muestra cuántos encontró.',
          'En «Platos» ves el nombre del plato, su precio y el restaurante que lo prepara. Tocar un resultado abre ese restaurante con su menú completo.',
          'Da igual que escribas con o sin acentos o con mayúsculas: «sandwich» encuentra «Sándwich». Solo aparecen restaurantes aprobados y abiertos al público en tu ciudad, y los que están abiertos ahora van primero.',
          'Si todavía no llegamos a tu zona, el buscador te lo dice en vez de mostrar una lista vacía.',
          'Búsquedas recientes: al abrir el buscador sin escribir nada ves tus últimas ocho búsquedas. Tócalas para repetirlas, quita una con la «×» o toca «Borrar todo». Se guardan solo en tu teléfono y son de tu cuenta: si otra persona entra en el mismo teléfono, no las ve.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-buscar-es.webp',
            alt: 'Pantalla de búsqueda de la app del cliente con la palabra escrita arriba, las pestañas Restaurantes y Platos con su cantidad, y un plato encontrado con su precio y su restaurante.',
            pie: 'Escribes, y los resultados llegan solos: restaurantes y platos de tu ciudad.',
          },
        ],
        preguntas: [
          '¿Cómo busco un plato en Divoox?',
          '¿Por qué el buscador no encuentra nada?',
          '¿Puedo buscar por tipo de comida?',
          '¿Cómo borro mis búsquedas recientes?',
        ],
        pasos: [
          'En el inicio, toca la barra «Comida, tiendas, platos».',
          'Escribe al menos dos letras de lo que buscas.',
          'Cambia entre «Restaurantes» y «Platos» con las pestañas.',
          'Toca un resultado para abrir el restaurante y pedir.',
        ],
      },
      {
        id: 'dietary-filters',
        titulo: 'Filtros de dieta: vegetariano, vegano, sin gluten, halal y picante',
        resumen:
          'Cada restaurante puede marcar sus platos como vegetarianos, veganos, sin gluten, halal o picantes. Tú ves esas marcas en el menú y puedes filtrar el buscador por ellas, con o sin escribir nada.',
        explicacion: [
          'En el buscador, debajo de la barra, hay una fila de filtros: Vegetariano, Vegano, Sin gluten, Halal y Picante. Toca uno y Divoox te muestra los platos de tu ciudad que llevan esa marca, aunque no hayas escrito nada.',
          'Puedes combinar el filtro con lo que escribes: «pizza» con «Vegetariano» muestra solo las pizzas vegetarianas. En «Restaurantes» aparecen los que tienen al menos un plato con esa marca. Para quitar el filtro, tócalo otra vez.',
          'En el menú de cada restaurante, las marcas aparecen en verde debajo del nombre del plato, y también al abrir el plato.',
          'Para restaurantes: al crear o editar un plato, en el panel o en la app Divoox Merchant, marca las casillas que le correspondan. Puedes marcar varias. Si un plato deja de cumplir una marca, quítala en ese momento.',
          'Las marcas las pone cada restaurante. Si tienes una alergia, confírmalo siempre con el restaurante antes de pedir: una marca no reemplaza esa consulta.',
          'Calorías: si el restaurante las puso, las ves junto al precio de cada plato, por ejemplo «$12.00 · 520 cal». Para restaurantes: al crear o editar un plato, en el panel o en la app, escríbelas en «Calorías (opcional)»; déjala vacía si no las tienes. En Estados Unidos, la ley pide mostrarlas a las cadenas de 20 locales o más.',
        ],
        capturas: [
          {
            src: '/docs/cliente-filtros-dieta-es.webp',
            alt: 'El buscador de la app de Divoox con la fila de filtros de dieta: vegetariano, vegano, sin gluten, halal y picante.',
            pie: 'Los filtros de dieta están arriba del buscador.',
          },
          {
            src: '/docs/cliente-filtros-dieta-elegido-es.webp',
            alt: 'El buscador de la app de Divoox con el filtro «Vegetariano» elegido y los platos vegetarianos que encontró.',
            pie: 'Con un filtro elegido, solo ves los platos que lo cumplen.',
          },
          {
            src: '/docs/cliente-promo-ficha-es.webp',
            alt: 'El menú de un restaurante con las calorías junto al precio de cada plato, por ejemplo «$12.00 · 820 cal».',
            pie: 'Si el restaurante las puso, ves las calorías junto al precio.',
          },
        ],
        preguntas: [
          '¿Cómo encuentro platos veganos en Divoox?',
          '¿Cómo marco un plato como sin gluten?',
          '¿Puedo combinar un filtro con lo que escribo?',
        ],
        pasos: [
          'Abre el buscador desde el inicio.',
          'Toca el filtro que quieras (por ejemplo, «Vegano»).',
          'Si quieres, escribe también un plato o un tipo de comida.',
          'Toca un resultado para abrir el restaurante y pedir.',
        ],
      },
      {
        id: 'alerts-and-rewards',
        titulo: 'La campana y el cupón: tus avisos y tus regalos',
        resumen:
          'La campana del inicio muestra lo que pasa con tu cuenta ahora mismo: pedidos en curso, regalos en marcha y próximas aperturas en tu ciudad. El cupón abre directo tus regalos.',
        explicacion: [
          'Cuando algo nuevo te pasa (tu pedido cambió de estado, ganaste un sello, abrimos una zona cerca), la campana lleva un punto rojo con cuántos avisos no has visto. Al tocarla ves cada uno: los nuevos con su punto rojo y los que ya viste, sin él. Tocar un pedido abre su seguimiento.',
          'En la pestaña «Regalos» (la misma que abre el cupón) ves tus regalos en marcha: la tarjeta de sellos de cada restaurante donde ya pediste, con cuántos pedidos llevas y cuántos faltan para el plato de regalo, y los descuentos por volver cuando te tocan. La barra verde muestra tu avance.',
          'También te avisamos cuando Divoox va a abrir en una zona nueva de tu ciudad, con la fecha prevista si ya la hay.',
          'Con solo abrirla, la campana vuelve a cero: no hay que borrar ni marcar nada. Y lo que viste en un celular tampoco te sale como nuevo en otro, ni en la web. Vuelve a contar solo cuando llega algo nuevo. Cuando un pedido se entrega, desaparece de la campana y queda en «Pedidos».',
          'Si no hay nada que avisar, la campana lo dice claro: nunca inventa avisos.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-avisos-es.webp',
            alt: 'Pantalla «Tus avisos» de la app del cliente con las pestañas Todos y Regalos y una tarjeta de un pedido en curso con su estado.',
            pie: 'Un pedido en curso es un aviso; tocarlo abre el seguimiento.',
          },
        ],
        preguntas: [
          '¿Para qué sirve la campana de la app?',
          '¿Dónde veo mis regalos y mi tarjeta de sellos?',
          '¿Por qué la campana tiene un punto rojo?',
        ],
        pasos: [
          'Toca la campana arriba a la derecha del inicio.',
          'Toca un pedido para ver dónde va.',
          'Toca «Regalos» (o el cupón del inicio) para ver tus tarjetas de sellos y descuentos.',
        ],
      },
      {
        id: 'services',
        titulo: 'Los servicios de Divoox: cómo elegir qué necesitas',
        resumen:
          'En el inicio ves siempre los ocho servicios de Divoox, en cuatro columnas. Los que ya funcionan en tu zona abren directo su pantalla; los que todavía no, te dejan pedir un aviso. «Más servicios» guarda lo demás: regalos, viajes fijos, conductores de confianza y paquetes para ti.',
        explicacion: [
          'Divoox nace como una app de reparto de comida y crece hacia una app de todo, como las grandes del mercado. Elegir el servicio es lo primero que haces, justo debajo del buscador.',
          'Siempre ves los ocho, estés donde estés: Comida, Mercado, Farmacia, Licores, Viajes (Carro), Moto, Envíos (Express) y Más servicios. Así sabes todo lo que Divoox hace, aunque en tu zona todavía no esté todo.',
          'Si tocas uno que aún no llega a tu zona, se abre una hoja abajo que te avisa que todavía no llega a tu zona, por ejemplo «En esta zona aún no hay Farmacia. Estamos llegando.». Con tu cuenta iniciada, toca «Avísame cuando llegue» y verás en verde «Listo, te avisamos cuando llegue»; si todavía no tienes cuenta, la hoja te ofrece «Crea tu cuenta y te avisamos»; o toca «Volver» para seguir donde estabas. Nunca te deja en una pantalla vacía.',
          'Sin pantallas de más: Comida abre los restaurantes, Moto y Viajes (Carro) abren el viaje con «¿A dónde vas?», Envíos abre el envío de A a B y Mercado, Farmacia y Licores muestran las tiendas cercanas.',
          'Pedir una moto lleva tres toques: «Moto», tu lugar guardado (por ejemplo, «Casa») y «Solicitar moto». El precio fijo aparece solo apenas eliges el destino.',
          'Envíos tiene dos caminos: «A → B (Express)», para mandar algo hoy, y «Multipaquete (Flex)», para empresas que reparten muchos paquetes con Divoox Flex.',
          '«Más servicios» abre una hoja con lo que no es un servicio en sí: Regalos de Divoox, Viajes fijos, Conductores de confianza, Paquetes para mí y Divoox Flex para empresas.',
        ],
        capturas: [
          {
            src: '/docs/inicio-nuevo-viaje-es.webp',
            alt: 'Pantalla de Moto: «Viaja en moto», «Ahora» y «Programar», la recogida en tu ubicación actual y «¿A dónde vas?», la fila de lugares guardados y «Tipo de viaje», con el botón rojo «Elige tu destino».',
            pie: 'Moto abre directo el viaje: elige tu destino y listo.',
          },
          {
            src: '/docs/inicio-nuevo-mas-es.webp',
            alt: 'Hoja «Más servicios» sobre el inicio: Regalos de Divoox, Viajes fijos, Conductores de confianza, Paquetes para mí y Divoox Flex para empresas.',
            pie: '«Más servicios» guarda lo secundario, sin repetir los servicios del inicio.',
          },
        ],
        preguntas: [
          '¿Qué servicios tiene Divoox?',
          '¿Por qué no veo Moto o Mercado en mi inicio?',
          '¿Cómo pido una moto rápido?',
        ],
        pasos: [
          'En el inicio, toca el servicio que necesitas.',
          'En Moto, Viajes o Envíos, toca un lugar guardado o «¿A dónde vas?» para elegir el destino.',
          'Revisa el precio fijo y toca el botón rojo para pedir.',
        ],
      },
      {
        id: 'no-restaurants-or-app-not-opening',
        titulo: '¿Por qué no veo restaurantes? ¿Y si la app no termina de abrir?',
        resumen:
          'La app siempre te dice qué pasa: si en tu zona todavía no hay restaurantes, si no llegamos aún a tu ciudad o si falló la conexión. Y si no puede comprobar tu sesión, te deja intentar de nuevo sin perder tu cuenta.',
        explicacion: [
          'Los restaurantes que ves dependen de tu ubicación. La app usa, en este orden: el punto que elegiste en el mapa del carrito, la última ubicación que guardaste y, si no hay ninguna, la de tu teléfono. Tu lista no cambia sola por moverte un poco ni por cambiar el idioma.',
          '«Todavía no hay restaurantes en tu zona»: Divoox ya funciona en tu zona, pero aún no hay restaurantes abiertos ahí. Estamos sumando más cada semana.',
          '«Todavía no llegamos a tu zona»: tu ubicación está fuera de las ciudades donde trabajamos hoy. Debajo, en «Avísame cuando llegue», escribes tu ciudad y te avisamos primero.',
          '«No pudimos cargar los restaurantes»: falló la conexión. Toca «Intentar de nuevo». Si ya tenías una lista, la seguimos mostrando y te avisamos que no se pudo actualizar.',
          'Al abrir la app comprobamos tu sesión. Si el internet está lento, no te dejamos esperando para siempre: después de unos segundos ves «No pudimos confirmar tu sesión», con «Reintentar» y «Entrar con otra cuenta». Tu sesión no se borra por un problema de conexión.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-sesion-sin-confirmar-es.webp',
            alt: 'Pantalla de la app del cliente que dice «No pudimos confirmar tu sesión», con los botones «Reintentar» y «Entrar con otra cuenta».',
            pie: 'Si la conexión falla al abrir, la app te deja reintentar sin cerrar tu sesión.',
          },
        ],
        preguntas: [
          '¿Por qué no veo restaurantes en mi zona?',
          '¿Por qué desaparecen los restaurantes de la lista?',
          '¿Qué hago si la app se queda cargando al abrir?',
        ],
        pasos: [
          'Si no ves restaurantes, revisa el mensaje que aparece arriba de la lista.',
          'Si dice que falló la conexión, toca «Intentar de nuevo».',
          'Para ver otra zona, cambia el punto de entrega en el mapa del carrito.',
          'Si la app no termina de abrir, toca «Reintentar»; tu cuenta sigue guardada.',
        ],
      },
      {
        id: 'pickup-address-change-and-extra-tip',
        titulo: 'Recoger en el local, cambiar la dirección y dejar propina después',
        resumen:
          'Tres cosas que puedes hacer con tu pedido: recogerlo tú mismo sin costo de envío, cambiar la dirección antes de que salga el repartidor (viendo el nuevo total) y dejar una propina extra después de la entrega.',
        explicacion: [
          'Recoger en el local: en Comida, arriba, toca «Recoger». Ves un mapa con los locales abiertos cerca de ti, ordenados por distancia, y cuánto tardan en tenerlo listo. Al elegir uno, tu carrito ya queda en «Recojo en el local» (también lo puedes elegir en el carrito). No pagas envío. Cuando el restaurante lo marque listo, la app te avisa; pasas a buscarlo y muestras tu PIN de 4 dígitos en el mostrador.',
          'Cambiar la dirección: mientras el repartidor no haya salido del restaurante, en tu pedido toca «Cambiar la dirección de entrega», escribe la nueva o usa tu ubicación actual. Si el envío cambia, te mostramos el nuevo total y lo aplicamos solo si lo aceptas. Cuando el repartidor ya salió, escríbele por el chat.',
          'Propina después: si el servicio te gustó, al terminar tu pedido puedes dejar 1, 2 o 5 dólares extra. Se cobra con tu tarjeta guardada, sin volver a escribirla, y va entera al repartidor. Una vez por pedido, hasta 7 días después.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-recoger-es.webp',
            alt: 'Un pedido para recoger en el local, en la app de Divoox.',
            pie: 'Recoger en el local.',
          },
          {
            src: '/docs/recorrido-cliente-recoger-carrito-es.webp',
            alt: 'En el carrito, las tres formas de recibir el pedido con «Recojo en el local» elegido: sin costo de envío.',
            pie: 'En el carrito eliges «Recojo en el local».',
          },
          {
            src: '/docs/recorrido-cliente-recoger-pin-es.webp',
            alt: 'Tarjeta «Tu PIN para recibir» con el PIN de 4 dígitos que muestras en el mostrador.',
            pie: 'Tu PIN de 4 dígitos para el mostrador.',
          },
          {
            src: '/docs/recorrido-cliente-recoger-listo-es.webp',
            alt: 'Aviso «Tu pedido está listo: pasa a buscarlo y muestra tu PIN».',
            pie: 'Cuando está listo, la app te avisa.',
          },
          {
            src: '/docs/recorrido-cliente-recoger-entregado-es.webp',
            alt: 'Pedido entregado en el local, con el tipo de entrega «Recoger» y la calificación.',
            pie: 'Entregado: ya puedes calificar.',
          },
          {
            src: '/docs/recorrido-cliente-cambiar-direccion-es.webp',
            alt: 'Cambiar la dirección de entrega de un pedido.',
            pie: 'Cambiar la dirección antes de que salga.',
          },
          {
            src: '/docs/recorrido-cliente-propina-despues-es.webp',
            alt: 'Dejar propina después de la entrega.',
            pie: 'La propina después de recibir.',
          },
        ],
        preguntas: [
          '¿Puedo recoger mi pedido en el restaurante?',
          '¿Puedo cambiar la dirección después de pedir?',
          '¿Puedo dejar propina después de la entrega?',
        ],
        pasos: [
          'Para recoger: en el carrito elige «Recojo en el local» y muestra tu PIN al retirar.',
          'Para cambiar la dirección: en tu pedido, toca «Cambiar la dirección de entrega» y acepta el nuevo total si cambia.',
          'Para la propina extra: en tu pedido entregado, toca $1, $2 o $5.',
        ],
      },
      {
        id: 'choose-options',
        titulo: 'Elige el tamaño y los extras al pedir',
        resumen:
          'Si un plato tiene opciones, al agregarlo eliges tamaño, extras o lo que el restaurante ofrezca, y ves cuánto suma cada una.',
        explicacion: [
          'Al tocar «Agregar» en un plato con opciones, se abre una ventana con las preguntas del restaurante: tamaño, extras, sin cebolla…',
          'Las obligatorias dicen «obligatorio»; las demás puedes dejarlas vacías. Cada opción muestra lo que suma al precio.',
          'El mismo plato con distintas opciones son líneas distintas en tu carrito, cada una con su precio.',
          'Lo elegido se ve en tu pedido, en el restaurante y en la app del repartidor, para que no haya confusiones.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-opciones-es.webp',
            alt: 'Ventana de opciones de la pizza en la app del cliente: grupo «Tamaño» obligatorio con Mediana y Grande (+4 dólares) y el botón «Agregar al carrito».',
            pie: 'Eliges el tamaño y ves cuánto suma antes de agregar.',
          },
        ],
        preguntas: [
          '¿Cómo elijo el tamaño o los extras de un plato?',
          '¿Por qué no me deja agregar un plato?',
        ],
        pasos: [
          'Toca «Agregar» en el plato.',
          'Elige en cada grupo; los obligatorios piden al menos una opción.',
          'Toca «Agregar al carrito».',
        ],
      },
      {
        id: 'out-of-stock-item',
        titulo: 'Si al restaurante le falta un plato de tu pedido',
        resumen:
          'No se cancela todo: tú decides si lo quitas (te devolvemos esa parte) o cancelas el pedido entero.',
        explicacion: [
          'Antes de empezar a cocinar, el restaurante puede avisar que no tiene uno de tus platos. Te llega un aviso y en tu pedido aparecen dos opciones.',
          '«Quitarlo y seguir»: se saca ese plato, el total se recalcula y te devolvemos la diferencia a tu tarjeta. El resto sigue como siempre.',
          '«Cancelar todo el pedido»: te devolvemos el total completo.',
          'Si no respondes en 5 minutos, quitamos el plato y te devolvemos su parte, para que el resto no se enfríe esperando.',
          'Mientras decides, el restaurante no puede marcar tu pedido como listo: espera tu respuesta. Así el plato que falta no se prepara ni se entrega a medias.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-falta-plato-es.webp',
            alt: 'Pedido en la app del cliente con el aviso «El restaurante no tiene Limonada de coco» y los botones «Quitarlo y seguir (te devolvemos $…)» y «Cancelar todo el pedido».',
            pie: 'Tú eliges: quitar el plato o cancelar todo.',
          },
        ],
        preguntas: [
          '¿Qué pasa si el restaurante no tiene un plato que pedí?',
          '¿Me devuelven el dinero del plato que faltó?',
        ],
        pasos: [
          'Te llega el aviso; abre tu pedido.',
          'Toca «Quitarlo y seguir» o «Cancelar todo el pedido».',
          'La devolución sale a tu tarjeta en el momento; el banco la refleja en unos días.',
        ],
      },
      {
        id: 'door-or-hand',
        titulo: 'En la puerta o en mano: tú eliges cómo recibir',
        resumen:
          'Al pedir, dices si quieres que lo dejen en tu puerta o que te lo entreguen en mano. El repartidor lo ve y actúa según eso.',
        explicacion: [
          'En el carrito, antes de pagar, eliges «En la puerta» o «En mano».',
          'En la puerta: sin contacto. El repartidor lo deja y toma la foto de dónde quedó; tú la ves en tu pedido.',
          'En mano: el repartidor te lo entrega a ti. Cuando esté en tu puerta te avisamos para que salgas. En ese caso no hace falta foto: la prueba es un PIN de 4 dígitos que aparece en tu pedido y que quien recibe le dice al repartidor. Sin el PIN correcto no se entrega: el repartidor tampoco puede cambiar el PIN por una foto.',
          'El PIN es opcional: si va a recibir otra persona (un familiar, el portero) y no quieres pasarle el PIN, apágalo con el interruptor al pedir. Entonces se entrega en mano sin PIN.',
          'Si tu pedido lleva alcohol o tabaco, «En la puerta» sale apagado: se entrega en mano a un mayor de 21 años, que muestra su identificación.',
          'Si no apareces, el repartidor te avisa y te escribe por el chat. A los 5 minutos puede dejarlo en un lugar seguro (con el portero, en la recepción) con una foto y una nota de dónde quedó, y tú lo ves en tu pedido. Si pediste el PIN, no se deja en un lugar seguro: pasada la espera, el repartidor cierra el pedido como «cliente no apareció» con una foto de tu puerta. En tu pedido verás «No pudimos entregar tu pedido». Como en las grandes apps de reparto, el pedido se cobra (la comida ya se preparó y se llevó); si algo salió mal, escríbenos desde ese pedido y lo revisamos con la foto y la hora de cada paso.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-carrito-mano-es.webp',
            alt: 'Carrito con «En mano» elegido y el interruptor «Pedir un PIN de 4 dígitos al entregar» encendido.',
            pie: 'En mano: puedes pedir un PIN o apagarlo si recibe otra persona.',
          },
          {
            src: '/docs/recorrido-cliente-chat-es.webp',
            alt: 'Pedido en camino en la app del cliente, con el chat para escribirle al repartidor y la hora de llegada a más tardar.',
            pie: 'Pediste en la puerta o en mano, y puedes escribirle al repartidor desde aquí.',
          },
        ],
        preguntas: [
          '¿Pueden dejar mi pedido en la puerta?',
          '¿Qué es el PIN de entrega y cómo lo apago?',
          '¿Cómo pido que me lo entreguen en mano?',
          '¿Qué pasa si no estoy cuando llega el repartidor?',
        ],
        pasos: [
          'En el carrito, debajo de la dirección, elige «En la puerta» o «En mano».',
          'Si eliges en mano, atento al aviso «Tu repartidor está en tu puerta».',
          'Si no te encuentra, respóndele por el chat; si no, a los 5 minutos lo deja en un lugar seguro y te manda la foto.',
        ],
      },
      {
        id: 'chat-with-your-driver',
        titulo: 'El chat con tu repartidor',
        resumen:
          'Desde que tu pedido tiene repartidor hasta que llega, puedes escribirle desde la app, sin compartir tu número.',
        explicacion: [
          'En el chat también se mandan fotos (botón «Foto»): por ejemplo, la tienda te muestra un reemplazo o tú le muestras la entrada de tu edificio. Solo las ven tú, tu repartidor y nuestro equipo de soporte.',
          'El chat aparece en la pantalla de tu pedido en cuanto un repartidor lo toma. Sirve para avisarle dónde dejarlo, el código del portón o que ya vas saliendo.',
          'Nadie ve tu número de teléfono ni el del repartidor. Lo que se escribe queda guardado y nuestro equipo puede leerlo solo si hay un reclamo.',
          'Cuando el pedido se entrega o se cancela, el chat se cierra solo.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-chat-es.webp',
            alt: 'Chat del pedido en la app del cliente: un mensaje del cliente y la respuesta del repartidor.',
            pie: 'Le escribes y te responde, todo dentro de la app.',
          },
        ],
        preguntas: ['¿Cómo le escribo al repartidor?', '¿El repartidor ve mi número de teléfono?'],
        pasos: [
          'Abre tu pedido en la app.',
          'Baja hasta «Chat del pedido», escribe y toca «Enviar».',
          'Al repartidor le llega un aviso en su celular y te responde ahí mismo.',
        ],
      },
      {
        id: 'when-will-it-arrive',
        titulo: 'Cuándo llega tu pedido: la hora estimada y la hora a más tardar',
        resumen:
          'Ves dos horas: en cuántos minutos llega y la hora a más tardar. Y te avisamos cuando el repartidor está a un minuto y cuando está en tu puerta.',
        explicacion: [
          '«Llega en unos X min» se recalcula todo el tiempo con lo que falta de cocina y el camino del repartidor.',
          '«A más tardar a las…» se fija cuando el restaurante acepta: su tiempo de preparación, más el viaje, más un margen. Es nuestro compromiso.',
          'Cuando el repartidor está a un minuto te llega «Casi llega», y cuando está a unos 80 metros de tu dirección, «Tu repartidor está en tu puerta». Lo detecta su ubicación, no un botón.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-sellado-es.webp',
            alt: 'Pedido en camino con «Llega en unos 5 min», la hora a más tardar y la foto del pedido cerrado.',
            pie: 'La hora estimada, la hora a más tardar y tu pedido sellado.',
          },
        ],
        preguntas: [
          '¿A qué hora llega mi pedido?',
          '¿Me avisan cuando el repartidor está llegando?',
        ],
        pasos: [
          'Abre tu pedido: arriba ves los minutos y la hora a más tardar.',
          'Deja las notificaciones encendidas para recibir «Casi llega» y «En tu puerta».',
        ],
      },
      {
        id: 'first-order',
        titulo: 'Cómo hacer tu primer pedido',
        resumen:
          'Elige un restaurante cercano, arma tu carrito y paga con tarjeta, Apple Pay o Google Pay.',
        capturas: [
          {
            src: '/docs/recorrido-cliente-restaurantes-es.webp',
            alt: 'Lista de restaurantes de Comida en la app de Divoox: buscador, botones por tipo de comida y tarjetas con foto, distancia, tiempo y si está abierto.',
            pie: 'Toca «Comida» y elige entre todos los restaurantes de tu zona.',
          },
          {
            src: '/docs/recorrido-cliente-menu-es.webp',
            alt: 'Menú de un restaurante en la app de Divoox: foto grande, pestañas Menú e Información, botones por categoría y cada plato con su precio y el botón +.',
            pie: 'Eliges tus platos con el botón +; al tocar un plato ves su detalle.',
          },
          {
            src: '/docs/recorrido-cliente-carrito-es.webp',
            alt: 'Carrito con la dirección de entrega, la propina para el repartidor y el desglose completo antes de pagar.',
            pie: 'Antes de pagar ves el total exacto: comida, envío, servicio, propina y, cuando aplica en tu ciudad, el impuesto de ventas.',
          },
          {
            src: '/docs/cliente-carrito-cambio-es.webp',
            alt: 'Carrito después de cambiar las indicaciones para el repartidor: el botón vuelve a decir «Continuar al pago · $13.98».',
            pie: 'Si cambias algo después de «Continuar al pago», el botón vuelve: tócalo para pedir con los datos nuevos.',
          },
          {
            src: '/docs/recorrido-cliente-pagado-es.webp',
            alt: 'Confirmación «¡Pedido realizado!» en la app de Divoox, con el número del pedido, el total y los botones «Ver seguimiento» y «Volver al inicio».',
            pie: 'Pagas y el pedido le llega al restaurante al instante.',
          },
        ],
        preguntas: [
          '¿Cómo pido comida en Divoox?',
          '¿Cómo pago mi pedido?',
          '¿Puedo pagar con Apple Pay o Google Pay?',
          '¿Qué es la tarifa de servicio?',
        ],
        pasos: [
          'Abre la app de Divoox y deja que use tu ubicación: así ves los restaurantes de tu zona, ordenados por cercanía. En Estados Unidos la distancia va en millas; en los demás países, en kilómetros.',
          'Toca «Comida». Arriba de la lista puedes ordenar y filtrar como en las grandes apps: «Solo abiertos», «Más cerca», «Más rápido», «Mejor calificados» (los nuevos, sin calificación todavía, van al final), «Menos de 30 min» (cuenta el tiempo más largo que promete cada tarjeta) y «4,5 o más».',
          'Arriba del menú de cada restaurante está «Lo más pedido»: los platos que más pidieron los clientes en los últimos 30 días, con la marca «N.º 1 más pedido» en el primero. Solo aparece cuando un plato ya se pidió varias veces.',
          'Toca «Comida» y luego un restaurante. Toca un plato para ver su detalle: elige el tamaño, los extras y la cantidad, y toca «Agregar al carrito».',
          'Ve al carrito. Si ya diste tu ubicación, la casilla «Calle y número» se llena sola; si no, escribe tu dirección y toca la sugerencia correcta (o marca el punto en el mapa). Agrega notas si hace falta (por ejemplo, «tocar el timbre dos veces»).',
          'Elige la propina. Va completa para tu repartidor; nunca se usa para completar su pago.',
          'Revisa el desglose: comida, envío, servicio y propina. Lo que ves es lo que pagas. Debajo del total, toca «¿Qué son estas tarifas?» y ves qué es cada cargo y cuánto puede ser: el envío según la distancia, la tarifa de servicio con su mínimo y su máximo, el cargo por pedido pequeño y la propina, que va entera para tu repartidor.',
          'Toca «Continuar al pago». El formulario de la tarjeta aparece ahí mismo, dentro de la app, protegido por Stripe. Al pagar ves «¡Pedido realizado!» con el número y el total; toca «Ver seguimiento» para seguirlo en vivo.',
          'Si después de tocar «Continuar al pago» cambias algo (la dirección, el apartamento, las indicaciones, las alergias, «En la puerta» o «En mano», el PIN, el regalo o la propina), el botón vuelve a decir «Continuar al pago»: tócalo otra vez y el pedido sale con los datos nuevos, nunca con los viejos. Lo que dejaste sin pagar se cierra solo.',
          'Si el total cambió mientras tanto (por ejemplo, el restaurante actualizó un precio), la app te avisa «El total cambió», te muestra el total corregido en el desglose y en el botón, y ya puedes pagar con ese total.',
        ],
      },
      {
        id: 'track-order',
        titulo: 'Seguir tu pedido en vivo',
        resumen: 'Confirmado, en cocina, en camino y entregado, con el repartidor en el mapa.',
        capturas: [
          {
            src: '/docs/mapa-dia-en-camino-es.webp',
            alt: 'Seguimiento en vivo: «Tu repartidor va en camino», la barra en verde y el mapa de día en tonos azules, con el repartidor marcado con el símbolo de Divoox.',
            pie: 'Sigues al repartidor en el mapa hasta tu puerta. Su marca es el símbolo de Divoox.',
          },
          {
            src: '/docs/mapa-dia-llegando-es.webp',
            alt: 'El pedido en camino con el mapa acercado: la casa, con el número de la dirección escrito sobre el punto rojo, y el repartidor a pocos metros.',
            pie: 'Cuando está por llegar, el mapa se acerca solo y ves tu casa y al repartidor juntos.',
          },
          {
            src: '/docs/mapa-noche-en-camino-es.webp',
            alt: 'El mismo seguimiento de noche: el mapa en tonos oscuros con las avenidas principales en azul claro y el repartidor con el símbolo de Divoox.',
            pie: 'De noche el mapa se oscurece solo, para que no te encandile.',
          },
          {
            src: '/docs/mapa-dia-sin-senal-es.webp',
            alt: 'El mapa del pedido en camino con la marca del repartidor apagada, en su última ubicación conocida, cerca de la casa.',
            pie: 'Si el repartidor pierde la señal, su marca se apaga y te lo decimos, en vez de mostrar una ubicación que parece en vivo.',
          },
        ],
        preguntas: [
          '¿Dónde veo por dónde va mi pedido?',
          '¿Cuánto falta para que llegue mi comida?',
        ],
        pasos: [
          'Después de pagar, la pantalla del pedido muestra cuatro pasos: confirmado, en preparación, en camino y entregado. Lo que ya pasó se marca en verde.',
          'Cuando el repartidor recoge tu comida, aparece en el mapa acercándose a tu puerta, marcado con el símbolo de Divoox. La llegada se muestra como un rango, por ejemplo «Llega entre 12:40 y 12:50», junto con la hora «a más tardar».',
          'Cuando el repartidor está a menos de una cuadra y media de tu puerta (unos 200 metros), el mapa se acerca solo: ves tu casa, con el número de tu dirección escrito sobre el punto, y al repartidor juntos, cada vez más de cerca, para que veas el momento exacto en que llega.',
          'El mapa cambia solo de día a noche: de día va en tonos azules y, cuando anochece, se oscurece. Si prefieres dejarlo siempre claro o siempre oscuro, lo eliges en tu cuenta, en «Colores del mapa».',
          'Debajo del mapa ves «Actualizado hace 8 s»: así sabes que la ubicación del repartidor es reciente.',
          'Si el celular del repartidor pierde la señal por más de un minuto, te lo decimos con un aviso: «Perdimos la señal de tu repartidor». Su marca se ve apagada, porque es su última ubicación conocida, y la hora puede cambiar. Sigue en camino; en cuanto vuelve la señal, el mapa se pone al día solo.',
          'Te llega un aviso al celular en cada paso importante, si los tienes encendidos.',
          'Si algo no cuadra, toca «¿Problemas con tu pedido?» y escríbenos: te contesta una persona.',
        ],
      },
      {
        id: 'cancel-order',
        titulo: 'Cancelar un pedido y recibir tu dinero',
        resumen:
          'Mientras el restaurante no lo acepte, cancelas en un toque y te devolvemos todo. Y si el restaurante no responde, lo cancelamos nosotros.',
        explicacion: [
          'Pedir comida tiene que ser tranquilo. Por eso, mientras el restaurante todavía no empezó a cocinar tu pedido, puedes arrepentirte sin dar explicaciones: te devolvemos el total, con el envío y la propina incluidos.',
          'Si el restaurante tarda en confirmar, no tienes que esperar ni reclamar. A los diez minutos sin respuesta, Divoox cancela el pedido por su cuenta, te devuelve el dinero y te avisa al celular.',
          'Cuando el restaurante ya aceptó, la comida está en la cocina y no se puede cancelar desde la app. Si hay un problema, toca «¿Problemas con tu pedido?» y te atiende una persona.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-cancelar-es.webp',
            alt: 'Pedido pagado en la app de Divoox con la pregunta «Te devolvemos todo el dinero a tu tarjeta. ¿Cancelamos?» y el botón «Sí, cancelar».',
            pie: 'Antes de cancelar, la app te pregunta: nada se cancela por un toque sin querer.',
          },
          {
            src: '/docs/recorrido-cliente-cancelado-es.webp',
            alt: 'Pedido cancelado en la app de Divoox con el aviso de que se devolvió todo el dinero a la tarjeta.',
            pie: 'Cancelado: te dice por qué y que el dinero vuelve a tu tarjeta.',
          },
        ],
        preguntas: ['¿Cómo cancelo un pedido?', '¿Me devuelven el dinero si cancelo?'],
        pasos: [
          'Abre tu pedido en la app. Mientras diga «Pago recibido. Esperando que el restaurante lo acepte» (o «Pedido enviado…» si pagas al recibir), verás «Cancelar el pedido».',
          'Tócalo. La app te pregunta si estás seguro y te recuerda que te devolvemos todo.',
          'Toca «Sí, cancelar». El pedido queda cancelado al instante.',
          'La devolución sale de inmediato a la misma tarjeta. Según tu banco, puede tardar de 5 a 10 días hábiles en verse en tu estado de cuenta.',
        ],
        nota: 'Si el restaurante no confirma tu pedido en 6 minutos, lo cancelamos y te devolvemos el dinero sin que tengas que hacer nada.',
      },
      {
        id: 'my-account',
        titulo: 'Mi cuenta: tus pedidos, tus tarjetas y tus datos',
        resumen:
          'Todos tus pedidos con su estado, las tarjetas que guardaste y tus datos, en un solo lugar dentro de la app.',
        explicacion: [
          'En «Mi cuenta» tienes el historial completo: cada pedido con el restaurante, la fecha, el total y cómo terminó. Tócalo para volver a verlo o para reportar un problema con ese pedido.',
          'Ahí también están las tarjetas que guardaste al pagar, para pedir más rápido la próxima vez. Puedes quitar una cuando quieras desde los tres puntos; se te pide confirmar antes.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-mi-cuenta-es.webp',
            alt: 'Pantalla «Mi cuenta» de la app de Divoox con el nombre y el correo del cliente y la lista de sus pedidos con restaurante, fecha, estado y total.',
            pie: 'Mi cuenta: tus datos arriba y todos tus pedidos debajo.',
          },
        ],
        preguntas: ['¿Dónde veo mis pedidos anteriores?', '¿Cómo quito una tarjeta guardada?'],
        pasos: [
          'En la pantalla de inicio de la app, toca «Mi cuenta» en la barra de abajo.',
          'Baja para ver tus pedidos. Toca cualquiera para abrirlo.',
          'En «Mis tarjetas», abre los tres puntos de una tarjeta y elige «Quitar esta tarjeta» si ya no la usas.',
          'Para borrar tu cuenta por completo, abre el menú de los tres puntos de la app y elige «Borrar mi cuenta».',
        ],
      },
      {
        id: 'rewards',
        titulo: 'Regalos: cumpleaños, sellos y bienvenida',
        resumen: 'Los restaurantes premian que vuelvas. Los regalos aparecen solos en el carrito.',
        capturas: [
          {
            src: '/docs/recorrido-cliente-regalo-es.webp',
            alt: 'Carrito de la app de Divoox con el regalo de cumpleaños aplicado en verde y el descuento en el desglose del total.',
            pie: 'El día de tu cumpleaños, el regalo aparece solo en el carrito y se descuenta del total.',
          },
        ],
        preguntas: [
          '¿Cómo recibo mi regalo de cumpleaños?',
          '¿Cómo funciona la tarjeta de sellos?',
        ],
        pasos: [
          'Pon tu fecha de nacimiento en tu cuenta para recibir el regalo de cumpleaños de tus restaurantes favoritos.',
          'Cada pedido suma un sello en los restaurantes que tienen tarjeta de sellos. Al completarla, un plato gratis.',
          'Si llevas un tiempo sin pedir, algunos restaurantes te ofrecen un descuento de bienvenida.',
          'Cuando te toque un regalo, lo verás en el carrito antes de pagar. Tócalo para aplicarlo; se descuenta del total.',
        ],
        nota: 'Los regalos los paga el restaurante con una parte de sus ventas, no Divoox. Por eso cada restaurante decide los suyos.',
      },
      {
        id: 'special-instructions',
        titulo: 'Instrucciones especiales para un plato',
        resumen:
          'Pide «sin cebolla» o «bien cocido» en cada plato, y el restaurante lo ve en tu pedido.',
        explicacion: [
          'Toca el plato y, debajo de las opciones, escribe lo que necesitas en «Instrucciones especiales». Cada plato lleva su propia nota.',
          'Si pides el mismo plato dos veces con notas distintas, salen como dos líneas en tu carrito, para que no se confundan.',
          'El restaurante ve la nota junto al plato, en su pantalla y en la comanda impresa. Las notas sirven para cambios sencillos; un cambio que cueste más se elige con las opciones del plato.',
          'Alergias: en el carrito, debajo de las indicaciones para el repartidor, está la casilla «Alergias». Escribe ahí lo que no puedes comer (por ejemplo, maní o mariscos). El restaurante la ve resaltada en rojo en su pantalla y arriba de la comanda impresa. Si no puede cumplirla, rechaza el pedido y se te devuelve todo el dinero.',
        ],
        capturas: [
          {
            src: '/docs/cliente-nota-plato-es.webp',
            alt: 'Un plato abierto en la app de Divoox con la casilla «Instrucciones especiales» y una nota escrita: sin hielo, por favor.',
            pie: 'Al abrir un plato, escribe tu nota en «Instrucciones especiales».',
          },
        ],
        preguntas: [
          '¿Cómo pido un plato sin cebolla?',
          '¿Dónde escribo una nota para el restaurante?',
        ],
        pasos: [
          'Toca el plato en el menú del restaurante.',
          'Escribe tu nota en «Instrucciones especiales».',
          'Toca «Agregar al carrito». La nota aparece en tu carrito junto al plato.',
        ],
      },
      {
        id: 'restaurant-ratings',
        titulo: 'Ver la calificación de un restaurante',
        resumen:
          'Las estrellas, cuántas opiniones tiene y lo que escribieron otros clientes, antes de pedir.',
        explicacion: [
          'En la lista de restaurantes y en el buscador, debajo del nombre, ves las estrellas y el número de opiniones, por ejemplo «★ 4.8 (120)».',
          'Dentro del restaurante, arriba del menú, está «Calificaciones y reseñas»: las opiniones más nuevas con comentario, con el nombre de pila de quien la escribió y la respuesta del restaurante.',
          'Un restaurante con menos de 10 opiniones aparece como «Nuevo». Solo cuentan opiniones de pedidos hechos de verdad en Divoox.',
        ],
        capturas: [
          {
            src: '/docs/cliente-calificacion-es.webp',
            alt: 'Página de un restaurante en la app de Divoox con «★ 4.8 (12)» y una reseña con la respuesta del restaurante.',
            pie: 'Las estrellas arriba y las reseñas antes del menú.',
          },
        ],
        preguntas: [
          '¿Cómo veo las estrellas de un restaurante?',
          '¿Por qué un restaurante dice «Nuevo»?',
        ],
        pasos: [
          'Abre Divoox y busca el restaurante, o míralo en la lista.',
          'Debajo del nombre está su calificación y cuántas opiniones tiene.',
          'Tócalo: arriba del menú lees las reseñas y lo que respondió el restaurante.',
        ],
      },
      {
        id: 'rate',
        titulo: 'Calificar la comida y al repartidor',
        resumen: 'Dos calificaciones por separado. Si la comida tardó, no es culpa del repartidor.',
        capturas: [
          {
            src: '/docs/recorrido-cliente-calificar-es.webp',
            alt: 'Pedido entregado con la calificación de la comida y del repartidor con estrellas.',
            pie: 'Al llegar, calificas la comida y al repartidor por separado.',
          },
          {
            src: '/docs/cliente-gusto-plato-es.webp',
            alt: 'Calificar el pedido entregado: cinco estrellas a la comida, los elogios para el restaurante y «¿Qué tal cada plato?» con «Me gustó» marcado en el plato.',
            pie: 'Marca «Me gustó» o «No me gustó» en cada plato que pediste.',
          },
        ],
        preguntas: [
          '¿Cómo califico la comida y al repartidor?',
          '¿Qué hago si la comida llegó tarde por culpa del restaurante?',
        ],
        pasos: [
          'Cuando el pedido llega, en la pantalla del pedido aparece «¿Qué tal todo?».',
          'Califica la comida (el restaurante) y a tu repartidor por separado, con estrellas.',
          'Si le das pocas estrellas al repartidor pero el problema fue de la comida o la demora del restaurante, marca el interruptor: así la nota no le cuenta a él.',
          'Si quieres, en «¿Qué tal cada plato?» marca «Me gustó» o «No me gustó» en cada plato que pediste.',
          'Con 5 estrellas aparece «¿Qué te gustó?» para elegir elogios; con 3 o menos, «¿Qué salió mal?» para elegir el motivo. Es opcional.',
          'Toca «Enviar calificación». Gracias: eso mejora el reparto para todos.',
        ],
        explicacion: [
          'Tu calificación de la comida suma al promedio del restaurante. Cuando un restaurante tiene 10 opiniones o más, todos ven sus estrellas y cuántas opiniones tiene en la lista y en su página, junto con los comentarios más nuevos y las respuestas del restaurante. Solo se muestra tu nombre de pila.',
          'Con menos de 10 opiniones, el restaurante aparece como «Nuevo». Solo cuentan las opiniones de pedidos hechos de verdad en Divoox.',
          'Lo que marcas en cada plato ayuda a los demás a elegir: cuando un plato junta cinco votos o más, en el menú aparece debajo del precio, por ejemplo «Le gustó al 92 % (40)». Solo cuentan los platos que de verdad venían en tu pedido.',
        ],
      },
      {
        id: 'compliments-and-reasons',
        titulo: 'Elogios y motivos al calificar',
        resumen:
          'Con 5 estrellas eliges qué te gustó; con 3 o menos, qué salió mal. En un toque, sin escribir.',
        capturas: [
          {
            src: '/docs/cliente-elogios-elegidos-es.webp',
            alt: 'Pantalla «¿Qué tal todo?» de la app con 5 estrellas para la comida y el repartidor, y los elogios «Amable» y «Rápido» elegidos.',
            pie: 'Con 5 estrellas eliges qué te gustó, en un toque.',
          },
          {
            src: '/docs/cliente-motivos-es.webp',
            alt: 'La comida con 2 estrellas y «¿Qué salió mal?» abierto, con «Llegó fría» elegido.',
            pie: 'Con 3 estrellas o menos eliges qué salió mal.',
          },
        ],
        preguntas: [
          '¿Cómo felicito a mi repartidor?',
          '¿Cómo digo qué salió mal con mi pedido?',
          '¿El repartidor ve lo que marqué?',
        ],
        pasos: [
          'Cuando el pedido llega, en «¿Qué tal todo?» califica la comida y al repartidor con estrellas.',
          'Si das 5 estrellas, aparece «¿Qué te gustó?»: toca los elogios que quieras, por ejemplo «Amable», «Rápido», «Cuidó la comida» o «Siguió las instrucciones» para el repartidor, y «Bien empacado» o «Porciones generosas» para el restaurante.',
          'Si das 3 estrellas o menos, aparece «¿Qué salió mal?»: toca el motivo, por ejemplo «Llegó tarde» o «Llegó fría».',
          'Toca «Enviar calificación».',
        ],
        explicacion: [
          'Los elogios le llegan al repartidor: en su app ve cuántas veces lo felicitaron por cada cosa, igual que en las grandes apps de reparto.',
          'Los motivos de una mala nota sobre el repartidor no se le muestran a él: los ve nuestro equipo para ayudarlo a mejorar.',
          'Lo que marcas sobre la comida lo ve el restaurante en sus reseñas, para saber qué hace bien y qué mejorar.',
          'Con 4 estrellas no se abre nada: tu nota basta. Si cambias las estrellas, lo que habías marcado se borra para que elijas otra vez.',
        ],
      },
    ],
  },
  {
    id: 'restaurants',
    titulo: 'Para comercios',
    icono: 'chef',
    guias: [
      {
        id: 'cancel-ready-order',
        titulo: 'Cancelar un pedido que ya está listo',
        resumen:
          'Un pedido listo ya tiene comida hecha y, a veces, un repartidor en camino. Por eso se cancela pidiéndoselo a soporte, con el motivo. Te decimos de antemano quién asume la comida.',
        explicacion: [
          'Mientras un pedido está nuevo o en preparación, lo puedes rechazar tú mismo desde los tres puntos. Cuando ya lo marcaste «Listo», la opción cambia a «Pedir cancelación a soporte»: así trabajan también las grandes apps de reparto, porque en ese momento ya hay comida preparada y un repartidor asignado.',
          'Eliges el motivo de una lista corta: se agotó un producto, el local cerró, se preparó mal, el cliente llamó para cancelar, el repartidor no llegó después de 15 minutos, u otro. Debajo del motivo ves quién asume la comida preparada: si la causa es del restaurante, el restaurante no la cobra; si la causa es del cliente, del reparto o de Divoox, el restaurante la cobra.',
          'Nuestro equipo revisa la solicitud en minutos. Si la aprueba, el pedido se cancela, el cliente recibe todo su dinero y al repartidor se le avisa en el momento. Si no la aprueba, el pedido sigue su curso y te llega el motivo. Mientras tanto ves «Cancelación pedida» en el pedido.',
        ],
        capturas: [
          {
            src: '/docs/restaurante-cancelar-listo-menu-es.webp',
            alt: 'Pedido listo en el panel del restaurante con el menú de tres puntos abierto y la opción «Pedir cancelación a soporte».',
            pie: 'En un pedido listo, los tres puntos traen «Pedir cancelación a soporte».',
          },
          {
            src: '/docs/restaurante-cancelar-listo-motivo-es.webp',
            alt: 'Formulario «Pedir a soporte la cancelación» con el motivo elegido y, debajo, la explicación de quién asume la comida.',
            pie: 'Eliges el motivo y ves quién asume la comida antes de enviar.',
          },
          {
            src: '/docs/restaurante-cancelar-listo-enviada-es.webp',
            alt: 'El pedido listo con el aviso «Cancelación pedida: soporte la está revisando».',
            pie: 'El pedido sigue en curso mientras soporte revisa.',
          },
        ],
        preguntas: [
          '¿Cómo cancelo un pedido que ya está listo?',
          '¿Quién paga la comida si se cancela un pedido listo?',
        ],
        pasos: [
          'En «Pedidos», busca el pedido listo y toca los tres puntos.',
          'Toca «Pedir cancelación a soporte» y elige el motivo.',
          'Lee quién asume la comida, agrega un detalle si hace falta y toca «Enviar a soporte».',
          'Espera el aviso: si se aprueba, el pedido queda cancelado y el cliente recibe su dinero. En la app Divoox Merchant se hace igual, desde los tres puntos del pedido.',
        ],
      },
      {
        id: 'bring-divoox-to-your-city',
        titulo: 'Tu ciudad todavía no tiene Divoox: cómo pedir que llegue',
        resumen:
          'Puedes registrar tu restaurante desde cualquier país. Si Divoox todavía no reparte en tu ciudad, lo pides con un toque y abrimos primero donde más restaurantes nos lo piden.',
        explicacion: [
          'El registro no se limita por país: creas tu cuenta, cargas los datos de tu restaurante, tu menú y tus fotos, y todo queda listo para el día de la apertura.',
          'Si la dirección de tu local queda en una zona donde Divoox todavía no llega, en «Mi restaurante» aparece la tarjeta «Quiero traer Divoox a mi ciudad». Escribes tu ciudad y tu país, la envías y nuestro equipo te escribe.',
          'En esa misma pantalla, la foto de tu restaurante se sube desde tus archivos o se toma en el momento con «Tomar foto»: en el celular abre la cámara y en la computadora, la cámara web.',
        ],
        capturas: [
          {
            src: '/docs/restaurante-traer-divoox-es.webp',
            alt: 'Pantalla «Mi restaurante» con la tarjeta «Quiero traer Divoox a mi ciudad» y la casilla «Ciudad y país» llena.',
            pie: 'Si tu ciudad todavía no tiene cobertura, la pides aquí mismo.',
          },
          {
            src: '/docs/restaurante-tomar-foto-es.webp',
            alt: 'Casilla de la foto del restaurante con dos botones: «Subir desde archivos» y «Tomar foto».',
            pie: 'Toda casilla de foto trae «Subir desde archivos» y «Tomar foto».',
          },
        ],
        preguntas: [
          '¿Puedo registrar mi restaurante si Divoox no está en mi país?',
          '¿Cómo pido que Divoox llegue a mi ciudad?',
        ],
        pasos: [
          'Crea tu cuenta de restaurante y completa «Mi restaurante» con tu dirección.',
          'Si aparece «Quiero traer Divoox a mi ciudad», escribe tu ciudad y tu país y envíala.',
          'Sigue cargando tu menú y tus fotos: cuando abramos en tu ciudad, tu restaurante ya está listo.',
        ],
      },
      {
        id: 'reviews-and-replies',
        titulo: 'Reseñas de tus clientes y cómo responder',
        resumen:
          'En Reseñas ves lo que cada cliente calificó y comentó, y respondes en público. Tu respuesta la ve el cliente en su pedido.',
        explicacion: [
          'Entra a Reseñas en el menú del panel. Arriba ves tu promedio, cuántas reseñas tienes y cuántas respondiste. Cada reseña trae las estrellas, el comentario, el nombre de pila del cliente y el número del pedido.',
          'Toca «Responder», escribe con calma y toca «Publicar respuesta». Se publica una sola vez y el cliente la ve en el detalle de ese pedido.',
          'Cuando tienes 10 opiniones o más, tu promedio y tus reseñas más nuevas con comentario, junto con tus respuestas, se muestran en tu página para todos los clientes. Antes de eso apareces como «Nuevo».',
          'Para ir más rápido, arriba del cuadro hay respuestas sugeridas según las estrellas, con el nombre del cliente: tocas una, la cambias si quieres y la publicas.',
          'Cuando el cliente marcó que el repartidor no tuvo la culpa de una mala nota, lo ves indicado.',
          'Arriba de las reseñas está «Tus platos según los clientes»: a cuántos les gustó cada plato, primero los que menos gustan, para que sepas qué mejorar. Un plato aparece cuando junta cinco votos o más, y lo mismo ven tus clientes en el menú.',
          'También ves «Lo que más elogian» (por ejemplo «Bien empacado» o «Porciones generosas») y «Lo que salió mal» (por ejemplo «Llegó fría» o «Faltó algo»), con cuántas veces lo eligieron los clientes. En cada reseña aparecen los que eligió ese cliente.',
          'Pueden responder el dueño y los managers; el staff solo las lee.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-resenas-es.webp',
            alt: 'Pantalla Reseñas del panel del restaurante con una calificación de 5/5 y el cuadro «Tu respuesta» listo para publicar.',
            pie: 'Respondes en público y el cliente ve tu respuesta en su pedido.',
          },
        ],
        preguntas: ['¿Dónde veo mis reseñas?', '¿Puedo responder a un cliente?'],
        pasos: [
          'Menú del panel → Reseñas, o en la app Divoox Merchant: Más → Reseñas.',
          'En la app Divoox Merchant, la pestaña Más abre dentro de la app los datos del restaurante, las ganancias, el equipo y la configuración de tu cuenta (contraseña, cerrar sesión y borrar la cuenta).',
          'Toca «Responder» en la reseña (o escribe tu respuesta en la app) y publica.',
        ],
      },
      {
        id: 'test-order',
        titulo: 'Enviarte un pedido de prueba',
        resumen:
          'Antes de abrir, mándate un pedido de prueba: suena con la alarma como uno real y practicas aceptar, imprimir y marcar listo. No se cobra, no sale repartidor y no cuenta en tus ventas.',
        capturas: [
          {
            src: '/docs/restaurante-pedido-prueba-boton-es.webp',
            alt: 'La pantalla Pedidos del panel del restaurante con el botón «Enviar un pedido de prueba» arriba.',
            pie: 'En Pedidos, arriba, está el botón para enviarte la prueba.',
          },
          {
            src: '/docs/restaurante-pedido-prueba-nuevo-es.webp',
            alt: 'Un pedido marcado «PRUEBA» con dos platos del menú y los botones para aceptarlo con su tiempo.',
            pie: 'Te llega marcado «PRUEBA», con platos de tu menú: lo aceptas como uno real.',
          },
          {
            src: '/docs/restaurante-pedido-prueba-listo-es.webp',
            alt: 'El pedido de prueba listo, con «Imprimir comanda» y el botón verde «Terminar la prueba».',
            pie: 'Listo: lo terminas con «Terminar la prueba». No sale repartidor.',
          },
          {
            src: '/docs/restaurante-app-prueba-nuevo-es.webp',
            alt: 'El pedido de prueba en Inicio de la app Divoox Merchant: «PRUEBA» con sus platos, el tiempo de preparación y «Aceptar pedido · 20 min».',
            pie: 'En la app Divoox Merchant, el pedido de prueba llega a Inicio como uno real.',
          },
          {
            src: '/docs/restaurante-app-prueba-listo-es.webp',
            alt: 'El pedido de prueba listo en la app: los pasos en verde hasta «Listo» y el botón verde «Terminar la prueba».',
            pie: 'En la app también lo terminas con «Terminar la prueba».',
          },
        ],
        preguntas: [
          '¿Cómo pruebo que me llegan los pedidos?',
          '¿Cómo practico con mi equipo antes de abrir?',
          '¿El pedido de prueba se cobra o cuenta en mis ventas?',
        ],
        pasos: [
          'En el panel, entra a Pedidos y toca «Enviar un pedido de prueba». En la app Divoox Merchant, el botón está en Inicio, debajo de los pedidos nuevos.',
          'Te llega un pedido marcado «PRUEBA» con uno o dos platos de tu menú, con la alarma de siempre.',
          'Acéptalo con el tiempo de preparación, imprime la comanda si usas impresora y toca «¡Listo!».',
          'Toca «Terminar la prueba». Listo: ya sabes cómo se ve un pedido de principio a fin.',
        ],
        explicacion: [
          'El pedido de prueba es igual a uno real en tu pantalla, pero nadie lo pagó: no se cobra a nadie, no sale ningún repartidor y no aparece en tus ventas, tus informes ni tus pagos.',
          'Necesitas al menos un plato disponible en tu menú, porque el pedido se arma con tus platos.',
          'Puedes tener uno abierto a la vez y hasta diez por día. Si quieres empezar de nuevo, recházalo desde los tres puntos y envía otro.',
          'El pedido de prueba no lleva el código QR de recogida ni la opción de reportar un problema, porque ningún repartidor ni nuestro equipo lo atienden.',
          'Sirve también para enseñarle a tu equipo cómo se atiende un pedido sin miedo a equivocarse.',
        ],
      },
      {
        id: 'promotions',
        titulo: 'Promociones que creas y pagas tú',
        resumen:
          'Arma tu propia promoción —un porcentaje de descuento, envío gratis o «gasta X y ahorra Y»— con fechas y tope de pedidos. Sale con su insignia en la app del cliente, se aplica sola y la pagas tú con lo que te toca de cada pedido.',
        capturas: [
          {
            src: '/docs/restaurante-promociones-es.webp',
            alt: 'La pantalla Promociones del panel del restaurante: el formulario «Nueva promoción» con 20 % de descuento y un máximo de 5 dólares por pedido, y abajo «Tus promociones» con los pedidos y lo que te costó cada una.',
            pie: 'En el panel creas tu promoción y abajo ves cómo le va a cada una.',
          },
          {
            src: '/docs/restaurante-app-promociones-es.webp',
            alt: 'Promociones en la app Divoox Merchant: el tipo (porcentaje, envío gratis o gasta y ahorra), el descuento, el pedido mínimo, el máximo de pedidos y las fechas.',
            pie: 'También la creas desde la app Divoox Merchant: Más → Promociones.',
          },
          {
            src: '/docs/cliente-promo-lista-es.webp',
            alt: 'La lista de restaurantes de la app del cliente con la insignia verde «20 % de descuento» debajo del nombre del restaurante.',
            pie: 'Tus clientes ven la insignia en la lista de restaurantes,',
          },
          {
            src: '/docs/cliente-promo-ficha-es.webp',
            alt: 'La página del restaurante en la app del cliente con la insignia «20 % de descuento» arriba del menú.',
            pie: 'en tu página,',
          },
          {
            src: '/docs/cliente-promo-carrito-es.webp',
            alt: 'El resumen del carrito: comida 20 dólares, «20 % de descuento» menos 4 dólares, envío, tarifa de servicio, propina y total.',
            pie: 'y en el carrito, donde el descuento se resta solo.',
          },
        ],
        preguntas: [
          '¿Cómo creo una promoción para mi restaurante?',
          '¿Quién paga el descuento de mi promoción?',
          '¿Cómo pongo envío gratis en mi restaurante?',
        ],
        pasos: [
          'En el panel, entra a Promociones. En la app Divoox Merchant: Más → Promociones.',
          'Elige el tipo: porcentaje de descuento (del 1 al 50 %, con un máximo por pedido si quieres), envío gratis, o «gasta X y ahorra Y».',
          'Si quieres, pon un pedido mínimo y un máximo de pedidos. Elige cuándo empieza y cuándo termina.',
          'Toca «Crear promoción». Tus clientes ven la insignia en la lista de restaurantes, en tu página y en el carrito, y el descuento se aplica solo.',
          'En la misma pantalla ves cuántos pedidos la usaron y cuánto te costó. Para cortarla antes, toca «Terminar».',
        ],
        explicacion: [
          'La promoción la pagas tú: el descuento se resta de lo que te toca de cada pedido, y lo ves en tus Beneficios. Divoox no te cobra nada extra por tenerla.',
          'Tu comisión se calcula sobre el precio de la comida antes del descuento, igual que en las grandes apps de reparto.',
          'Con «envío gratis», el repartidor cobra su envío completo: ese envío lo pones tú.',
          'Se aplica en los pedidos pagados con tarjeta. Si un pedido cumple con varias promociones tuyas, se aplica la que más le ahorra al cliente.',
          'Puedes tener hasta cinco promociones a la vez.',
        ],
      },
      {
        id: 'sponsored-listings',
        titulo: 'Anuncios: sal primero y paga solo por pedido',
        resumen:
          'Con un anuncio, tu restaurante sale primero en el inicio de la app con la etiqueta «Patrocinado». Pagas solo por los pedidos entregados que llegan desde tu anuncio.',
        explicacion: [
          'Cuando Divoox enciende los anuncios, en el menú del panel aparece «Anuncios». Ahí ves el precio por pedido, enciendes tu anuncio y escribes tu presupuesto semanal.',
          'Con el anuncio encendido, tu restaurante puede salir entre los primeros del inicio de la app, con la palabra «Patrocinado» debajo del nombre. Solo salen restaurantes abiertos.',
          'Pagas únicamente cuando un cliente toca tu anuncio, pide y el pedido se entrega. Nunca pagas por vistas ni por toques. El cobro se descuenta de tu saldo en Beneficios y tu venta queda completa.',
          'Nunca gastas más que tu presupuesto: cuando lo gastado en los últimos siete días llega al límite, tu anuncio deja de salir hasta que haya espacio otra vez.',
          'Debajo ves cuántas personas vieron tu anuncio, cuántas lo tocaron, cuántos pedidos llegaron y cuánto gastaste en los últimos 30 días.',
          'Pueden encenderlo y cambiar el presupuesto el dueño y los managers.',
        ],
        capturas: [
          {
            src: '/docs/restaurante-anuncios-es.webp',
            alt: 'La pantalla Anuncios del panel del restaurante: anuncio encendido, presupuesto semanal y las cifras de los últimos 30 días.',
            pie: 'Enciendes el anuncio, pones tu presupuesto y ves vistas, toques, pedidos y gasto.',
          },
          {
            src: '/docs/cliente-inicio-patrocinado-es.webp',
            alt: 'El inicio de la app Divoox con un restaurante marcado «Patrocinado» entre los primeros.',
            pie: 'Así te ve el cliente: entre los primeros, con la etiqueta «Patrocinado».',
          },
        ],
        preguntas: [
          '¿Cómo anuncio mi restaurante en Divoox?',
          '¿Cuánto cuesta un anuncio?',
          '¿Me cobran por vistas o toques?',
        ],
        pasos: [
          'Menú del panel → Anuncios.',
          'Marca «Anuncio encendido» y escribe tu presupuesto semanal.',
          'Toca «Guardar anuncio». Vuelve cuando quieras para ver los resultados.',
        ],
      },
      {
        id: 'auto-accept',
        titulo: 'Aceptar pedidos automáticamente',
        resumen:
          'Enciende un interruptor y cada pedido nuevo se acepta solo, con el tiempo sugerido, y el repartidor sale enseguida.',
        explicacion: [
          'En la pantalla de Pedidos del panel, o en el Inicio de la app Divoox Merchant, está «Aceptar pedidos automáticamente». Al encenderlo, cada pedido nuevo se acepta en cuanto el cliente paga, con el tiempo de preparación sugerido (el promedio real de tu cocina más los minutos de «Cocina ocupada»).',
          'El aviso sonoro de pedido nuevo suena igual, para que tu equipo empiece a preparar. El cliente ve enseguida que aceptaste y buscamos repartidor sin esperar.',
          'Un pedido programado para más tarde se acepta solo cuando faltan 45 minutos para su hora. Si falta un producto y el cliente todavía no decidió qué hacer, el pedido espera a su respuesta.',
          'Puedes apagarlo cuando quieras, por ejemplo en las horas de más trabajo. Solo el dueño y los managers pueden cambiarlo.',
        ],
        capturas: [
          {
            src: '/docs/restaurante-aceptar-automatico-es.webp',
            alt: 'La pantalla de pedidos del panel del restaurante en Divoox, con la casilla «Aceptar pedidos automáticamente».',
            pie: 'La casilla «Aceptar pedidos automáticamente» está arriba de tus pedidos.',
          },
        ],
        preguntas: [
          '¿Cómo acepto los pedidos automáticamente?',
          '¿Qué pasa con los pedidos programados si acepto automáticamente?',
        ],
        pasos: [
          'Abre Pedidos en el panel o el Inicio en la app Divoox Merchant.',
          'Enciende «Aceptar pedidos automáticamente».',
          'Desde ahora, los pedidos nuevos entran directo a preparación.',
        ],
      },
      {
        id: 'holidays-and-closures',
        titulo: 'Festivos y cierres',
        resumen:
          'Marca los días que no abres (Navidad, vacaciones, obras) y ese día tu restaurante aparece cerrado aunque esté en tu horario.',
        explicacion: [
          'En Mi restaurante, debajo del horario, está «Festivos y cierres». Elige la fecha, escribe un motivo (solo lo ve tu equipo) y toca «Agregar cierre».',
          'Ese día los clientes ven tu restaurante cerrado y no pueden pedir, sin que tengas que tocar el horario ni el botón de abrir. Al día siguiente vuelve solo.',
          'Para quitar un cierre, toca «Quitar» en la lista.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-festivos-es.webp',
            alt: 'Sección «Festivos y cierres» del panel con el 25 de diciembre marcado como cierre por Navidad.',
            pie: 'Un día marcado cierra el restaurante aunque esté dentro del horario.',
          },
        ],
        preguntas: [
          '¿Cómo cierro un día específico?',
          '¿Tengo que cambiar el horario para un festivo?',
        ],
        pasos: ['Mi restaurante → Festivos y cierres.', 'Elige la fecha y agrega el cierre.'],
      },
      {
        id: 'team-and-roles',
        titulo: 'Tu equipo: managers y staff',
        resumen:
          'Agrega a las personas de tu restaurante con su propia cuenta y su rol. Cada una entra al panel y a la app sin compartir tu contraseña.',
        explicacion: [
          'En Equipo (menú del panel) el dueño agrega a alguien por su correo. La persona tiene que registrarse antes en el panel de Divoox como restaurante, sin crear un restaurante propio.',
          'Roles: el manager responde reseñas, ordena el menú y pone festivos; el staff atiende pedidos y el menú del día a día. Solo el dueño agrega o quita gente, cambia el plan y maneja el dinero.',
          'Cada quien entra con su cuenta y ve el mismo restaurante. Para quitar a alguien, «Quitar del equipo».',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-equipo-es.webp',
            alt: 'Pantalla Equipo del panel del restaurante con el rol del dueño y el formulario para agregar a alguien por correo y rol.',
            pie: 'El dueño agrega personal o encargados con su propia cuenta.',
          },
        ],
        preguntas: [
          '¿Puedo darle acceso a mi encargado sin mi contraseña?',
          '¿Qué puede hacer cada rol?',
        ],
        pasos: [
          'Pídele a la persona que se registre en el panel como restaurante.',
          'Equipo → Agregar a alguien → su correo y el rol.',
        ],
      },
      {
        id: 'menu-order',
        titulo: 'El orden de tu menú',
        resumen:
          'Decide en qué orden ve el cliente tus categorías y tus platos: con las flechas de subir y bajar en Menú.',
        explicacion: [
          'En Menú, arriba de la lista, está «Orden de las categorías»: súbelas o bájalas con las flechas. Así aparecen en la app.',
          'Dentro de cada categoría, cada plato tiene sus flechas para moverlo arriba o abajo. Los cambios se guardan al instante.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-orden-menu-es.webp',
            alt: 'Pantalla Menú del panel con el bloque «Orden de las categorías» y las flechas para subir o bajar cada categoría y cada plato.',
            pie: 'Las flechas ordenan el menú tal como lo ve el cliente.',
          },
        ],
        preguntas: ['¿Cómo pongo mis platos estrella primero?'],
        pasos: [
          'Menú → flechas de las categorías.',
          'Flechas de cada plato dentro de su categoría.',
        ],
      },
      {
        id: 'store-not-receiving-orders',
        titulo: '¿Por qué mi tienda aparece sin recibir pedidos?',
        resumen:
          'Si tu app o tu panel de Divoox no responden durante 5 minutos, tu tienda deja de recibir pedidos para que ningún cliente espere en vano. Vuelve sola en cuanto los abres otra vez.',
        explicacion: [
          'Mientras tu app o tu panel de Divoox están abiertos, le avisan a Divoox cada pocos segundos que estás listo para recibir pedidos.',
          'Si durante 5 minutos no llega ese aviso (se apagó la tableta, se cayó el internet o se cerró la app), los clientes ven tu tienda como cerrada y no pueden pedirte. Así evitamos que un pedido llegue a una pantalla que nadie mira y se cancele.',
          'Te avisamos al celular y por correo. No tienes que hacer nada más: en cuanto abres la app o el panel otra vez, tu tienda vuelve a aparecer abierta, sola, y te avisamos que ya recibes pedidos.',
          'Si cierras tu tienda a propósito con el botón de abrir o cerrar, eso no es una pausa: sigue cerrada hasta que la abras.',
          'La etiqueta verde «Recibiendo pedidos» sale solo cuando de verdad recibes: abierta, dentro de tu horario y con la app o el panel escuchando. Si está abierta pero fuera de tu horario, verás «Abierto, fuera de horario» en gris: los clientes no pueden pedir hasta que empiece tu turno.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-semaforo-rojo-es.webp',
            alt: 'Panel del restaurante con el semáforo en rojo.',
            pie: 'El semáforo dice por qué no entran pedidos.',
          },
          {
            src: '/docs/recorrido-restaurante-cocina-ocupada-es.webp',
            alt: 'Pausa de cocina ocupada en el panel del restaurante.',
            pie: 'Cocina ocupada: pausa por un rato.',
          },
        ],
        preguntas: [
          '¿Por qué los clientes ven mi tienda cerrada si yo la abrí?',
          '¿Qué pasa si se me va el internet?',
          '¿Cómo vuelvo a recibir pedidos?',
        ],
        pasos: [
          'Deja la app o el panel de Divoox abiertos mientras tu tienda está abierta.',
          'Si recibes el aviso «Tu tienda no está recibiendo pedidos», revisa la conexión y abre la app o el panel.',
          'En cuanto lo abres, tu tienda vuelve sola y te llega el aviso «Ya recibes pedidos otra vez».',
        ],
      },
      {
        id: 'restaurant-app',
        titulo: 'La app Divoox Merchant: pedidos, tiempos, código y tu menú',
        resumen:
          'Desde el celular o la tableta del mostrador: la alarma te avisa de cada pedido nuevo, lo aceptas con su tiempo, sigues cada uno en cocina, muestras el código al repartidor y editas tu menú, con tus ventas del día, la semana y el mes.',
        explicacion: [
          'Inicio: arriba ves tu restaurante y si está recibiendo pedidos (con el botón para pausar), y tres números: pedidos nuevos, en preparación y completados hoy. Cada pedido nuevo llega con alarma, un reloj de cuánto lleva esperando, lo que pidieron y el precio.',
          'Aceptar: elige el tiempo de preparación (el sugerido viene marcado en verde) y toca «Aceptar pedido». Si te falta un producto, tócalo en «¿Te falta un producto?» y le preguntamos al cliente qué prefiere.',
          'En preparación: al abrir el pedido ves los pasos (confirmado, en preparación, listo, recogido), el tiempo que lleva y el que le queda. Con «+5 min» pides más tiempo y con «Marcar como listo» avisas que está para salir. Si le avisaste al cliente que te falta un plato, «Marcar como listo» no aparece hasta que él decida.',
          'Listo para recoger: aparece el código grande con el número del pedido. El repartidor lo escanea desde su app, toma la foto de la bolsa y tú la ves en tu pantalla para confirmar que es tu pedido.',
          'Pedidos: los que están en curso y los de las últimas 24 horas, por grupos. Mi menú: tus platos con foto, precio y si están activos o agotados; con «Añadir» creas uno nuevo y desde los tres puntos lo editas, lo marcas agotado o lo eliminas. Estadísticas: ventas, pedidos, ticket promedio y lo que te queda, de hoy, la semana y el mes.',
          'En la tableta, los pedidos nuevos quedan a la izquierda y los que están en cocina a la derecha, con botones grandes para usar con las manos ocupadas.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restapp-nuevo-es.webp',
            alt: 'Inicio de la app Divoox Merchant: el restaurante abierto, los contadores de pedidos nuevos, en preparación y completados hoy, y un pedido nuevo con su reloj, el tiempo de preparación y el botón «Aceptar pedido».',
            pie: 'Cada pedido nuevo llega con alarma y su tiempo sugerido.',
          },
          {
            src: '/docs/recorrido-restapp-preparando-es.webp',
            alt: 'Pedido en preparación: pasos del pedido, tiempo transcurrido y tiempo restante, y los botones «+5 min» y «Marcar como listo».',
            pie: 'Ves cuánto lleva y cuánto le queda a cada pedido.',
          },
          {
            src: '/docs/recorrido-restapp-listo-es.webp',
            alt: 'Pedido listo para recoger con el código grande para el repartidor y la foto de la bolsa que tomó el repartidor.',
            pie: 'El repartidor escanea el código: así se confirma que es su pedido.',
          },
          {
            src: '/docs/recorrido-restapp-menu-es.webp',
            alt: 'Mi menú en la app Divoox Merchant: platos con precio, la marca «Activo» y los tres puntos para editar, agotar o eliminar.',
            pie: 'Tu menú, editable desde el celular.',
          },
          {
            src: '/docs/recorrido-restapp-estadisticas-es.webp',
            alt: 'Estadísticas de la app Divoox Merchant con ventas, pedidos, ticket promedio y lo que te queda, por día, semana y mes.',
            pie: 'Cómo te va, de un vistazo.',
          },
          {
            src: '/docs/recorrido-restapp-pedidos-es.webp',
            alt: 'Pestaña Pedidos de la app Divoox Merchant, con filtros En preparación, Listos y Completados y un pedido en curso.',
            pie: 'En «Pedidos» ves los de las últimas 24 horas, filtrados por estado.',
          },
        ],
        preguntas: [
          '¿Cómo acepto un pedido desde el celular?',
          '¿Cómo marco un plato como agotado?',
          '¿Dónde veo cuánto vendí hoy?',
        ],
        pasos: [
          'Entra a la app Divoox Merchant con el mismo correo y contraseña del panel.',
          'Cuando suene la alarma, revisa el pedido, elige el tiempo y toca «Aceptar pedido».',
          'Cuando esté listo, abre el pedido y toca «Marcar como listo».',
          'Muestra el código al repartidor y confirma la foto de la bolsa.',
          'Usa «Menú» para cambiar precios o agotar un plato, y «Estadísticas» para ver tus ventas.',
        ],
        nota: 'Los tamaños y extras de cada plato se siguen editando en el panel web.',
      },
      {
        id: 'activation-checklist',
        titulo: 'Lista para abrir: qué necesitas antes de recibir pedidos',
        resumen:
          'Antes de encender «Recibiendo pedidos», tu restaurante necesita teléfono, dirección con pin, horario y al menos un plato con precio. La lista te dice qué falta.',
        explicacion: [
          'En «Mi restaurante» ves la lista «Lista para abrir». Cada punto aparece con una marca verde cuando está cumplido.',
          'Lo obligatorio: el teléfono del restaurante (para que el repartidor o nuestro equipo te ubiquen), la dirección con el pin en el mapa (para que el repartidor llegue), el horario cargado (al menos un turno) y al menos un plato disponible con precio. Sin eso, el botón de abrir no enciende y te dice por qué.',
          'Lo recomendado: al menos 5 platos con foto (los restaurantes con fotos venden mucho más) y la cuenta de cobro conectada y activada para retirar tu dinero (el punto se marca listo cuando Stripe confirma tu cuenta; mientras tanto, tus ventas se acumulan en tu billetera).',
          'Cuando todo lo obligatorio está listo, la lista dice «Todo listo para abrir» y puedes recibir pedidos.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-activacion-es.webp',
            alt: 'Tarjeta «Lista para abrir» en el panel del restaurante: teléfono y dirección con marca verde; horario, platos, fotos y cuenta de cobro todavía pendientes.',
            pie: 'La lista te muestra qué falta antes de abrir.',
          },
        ],
        preguntas: [
          '¿Por qué no puedo abrir mi restaurante?',
          '¿Qué necesito para empezar a recibir pedidos?',
        ],
        pasos: [
          'Entra a «Mi restaurante» y mira la lista «Lista para abrir».',
          'Completa lo que falte: teléfono, dirección con pin, horario y un plato con precio.',
          'Toca «Abrir y recibir pedidos».',
        ],
      },
      {
        id: 'busy-kitchen-and-suggested-time',
        titulo: 'El tiempo sugerido al aceptar y «Cocina ocupada»',
        resumen:
          'Al aceptar un pedido, el primer botón (en verde) es el tiempo sugerido: el promedio real de tu cocina. Si estás a tope, «Cocina ocupada» suma 10 o 20 minutos a todos los pedidos nuevos.',
        explicacion: [
          'Cuando entra un pedido eliges en cuánto estará listo. El primer botón, en verde y marcado «sugerido», es lo que tu cocina tarda de verdad: el promedio de tus últimos 20 pedidos, de aceptado a listo, redondeado a 5 minutos. Mientras no tengas historial, es el tiempo que configuraste en tu ficha.',
          'Con el tiempo bien puesto, el repartidor llega justo cuando la comida está lista: ni espera en tu local ni la comida se enfría en el mostrador.',
          'Si la cocina está a tope (viernes por la noche, un evento), toca «Cocina ocupada» y elige +10 o +20 minutos: se suman al tiempo sugerido de los pedidos nuevos hasta que vuelvas a «Normal». Lo ves en el panel y en la app.',
          'Si después de aceptar necesitas más tiempo, sigues teniendo el botón «+5 min» mientras no haya repartidor asignado.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-cocina-ocupada-es.webp',
            alt: 'Panel de pedidos del restaurante con «Cocina ocupada» en +10 min y el botón verde «Aceptar · 30 min · sugerido» en el pedido nuevo.',
            pie: 'Con «Cocina ocupada» en +10, el tiempo sugerido sube solo.',
          },
        ],
        preguntas: [
          '¿Cómo sé cuántos minutos poner al aceptar un pedido?',
          '¿Qué hago si la cocina está a tope?',
        ],
        pasos: [
          'Al aceptar, toca el botón verde «sugerido» (o elige otro tiempo).',
          'Si estás a tope, toca «Cocina ocupada» → «+10 min» o «+20 min».',
          'Cuando se calme, vuelve a «Normal».',
        ],
      },
      {
        id: 'who-pays-me',
        titulo: '¿Quién me paga y cuándo me llega?',
        resumen:
          'Si eres restaurante o repartidor en Estados Unidos, tus pagos los hace Stripe Connect, la plataforma de pagos de muchas apps grandes. Conectas tu cuenta bancaria una sola vez y Stripe te deposita.',
        explicacion: [
          'Quién te paga: Stripe Connect. Divoox anota en tu saldo cada venta o cada entrega con su propina, y Stripe envía ese dinero a tu banco. Tus datos bancarios los escribes en Stripe: Divoox nunca los ve.',
          'Cómo conectas tu banco: repartidores, en Divoox Driver → «Ganancias» → «Billetera» → «Conectar mi cuenta bancaria»; restaurantes, en el panel → «Beneficios». El formulario seguro de Stripe se abre dentro de Divoox, sin salir a otra página: te pide tus datos y los de tu cuenta, y verifica tu identidad. Se hace una sola vez.',
          'Qué cuenta sirve: una cuenta bancaria de Estados Unidos, corriente o de ahorros, a tu nombre. Si eres un restaurante, la cuenta de tu negocio, a nombre de la empresa que registraste.',
          'Cuándo te llega: el primer pago suele tardar entre 7 y 14 días desde tu primer cobro, porque Stripe revisa la cuenta nueva. Después, cada retiro llega normalmente en 2 o 3 días hábiles. Tu banco puede tardar un poco más en mostrarlo.',
          'Si un pago no llega o el banco lo rechaza, la app te avisa y te dice qué corregir (ver «Si un abono a tu banco falla»). Si algo no cuadra, escríbenos desde «Tengo un problema» y te responde una persona.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-billetera-es.webp',
            alt: 'Billetera de la app Divoox Driver con el saldo disponible, lo ganado, las propinas y cada movimiento con su pedido.',
            pie: 'Repartidores: tu saldo y cada movimiento, en «Ganancias» → «Billetera».',
          },
          {
            src: '/docs/recorrido-repartidor-retiro-es.webp',
            alt: 'Billetera del repartidor después de retirar, con el aviso «Retiro en camino a tu banco».',
            pie: 'Después de retirar, el dinero va camino a tu banco por Stripe.',
          },
          {
            src: '/docs/recorrido-restaurante-beneficios-es.webp',
            alt: 'Pantalla Beneficios del panel del restaurante con las ventas, lo que recibe el restaurante y el saldo.',
            pie: 'Comercios: tus ventas y tu saldo, en «Beneficios».',
          },
        ],
        preguntas: [
          '¿Quién me paga en Divoox?',
          '¿Cuánto tarda en llegar mi dinero al banco?',
          '¿Qué cuenta bancaria necesito?',
        ],
        pasos: [
          'Repartidores: Divoox Driver → «Ganancias» → «Billetera» → «Conectar mi cuenta bancaria». Comercios: panel → «Beneficios».',
          'Completa tus datos y los de tu cuenta en Stripe (una sola vez).',
          'Retira tu saldo: el primer pago tarda de 7 a 14 días; los siguientes, unos 2 o 3 días hábiles.',
        ],
      },
      {
        id: 'payout-failed',
        titulo: 'Si un abono a tu banco falla',
        resumen:
          'Si el banco rechaza un depósito, te avisamos por la app y por correo, y el dinero sigue en tu saldo de Divoox. Revisa tus datos bancarios en «Billetera» y vuelve a retirar.',
        explicacion: [
          'Cuando retiras tu saldo, el dinero sale hacia tu cuenta bancaria. A veces el banco lo rechaza: cuenta cerrada, número mal escrito, nombre que no coincide.',
          'Si pasa, te llega un aviso al celular y un correo con el motivo. El dinero no se pierde: vuelve a tu saldo de Divoox.',
          'Entra a «Billetera», revisa o corrige los datos de tu cuenta bancaria y vuelve a retirar.',
          'Nuestro equipo también recibe el aviso y revisa cada día que todo el dinero cuadre: lo vendido, lo cobrado, lo devuelto y lo abonado.',
        ],
        capturas: [
          {
            src: '/docs/restaurante-beneficios-es.webp',
            alt: 'La pantalla «Beneficios» del panel del restaurante en Divoox, con lo vendido hoy, la comparación con otras apps y el saldo disponible.',
            pie: 'En «Beneficios» ves tu saldo y conectas o cambias tu cuenta bancaria.',
          },
        ],
        preguntas: ['¿Por qué no me llegó mi retiro?', '¿Qué hago si el banco rechazó mi abono?'],
        pasos: [
          'Lee el aviso: dice el motivo del rechazo.',
          'Entra a «Billetera» y corrige los datos de tu cuenta.',
          'Vuelve a tocar «Retirar».',
        ],
      },
      {
        id: 'pickup-orders-and-age-restricted-items',
        titulo: 'Pedidos para recoger en el local y productos para mayores de 21',
        resumen:
          'Un pedido «para recoger» no lleva repartidor: tú lo entregas en el mostrador con el PIN del cliente. Lleva la misma comisión que tus demás pedidos. Los productos para mayores de 21 se marcan en el menú y solo se entregan en mano con documento.',
        explicacion: [
          'Recoger en el local: el cliente lo elige al pedir. Lo ves en Pedidos con la marca «El cliente lo recoge». Lo aceptas y lo marcas listo como siempre; cuando el cliente llega, le pides su PIN de 4 dígitos (está en su app) y tocas «Entregado al cliente». La comisión es la misma de todos tus pedidos: 10 % tus tres primeros meses desde que tu comercio queda aprobado y 13 % desde el cuarto mes, con 3 puntos que se invierten en publicidad para traerte más clientes, prioridad en el posicionamiento dentro de la app (más arriba en las listas y en las búsquedas de Divoox) y un banner de tu negocio en la app.',
          'Mayores de 21: en el menú, al editar un plato, marca «Solo para mayores de 21». Esos pedidos se entregan únicamente en mano y quien entrega (el repartidor, o tú si es recogida) revisa el documento y lo confirma en la app antes de marcar la entrega.',
          'Así cumples la ley sin complicarte: la app no deja marcar entregado sin esa confirmación.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-recoger-es.webp',
            alt: 'Pedido para recoger en el panel del restaurante.',
            pie: 'Así ve el local un pedido para recoger.',
          },
          {
            src: '/docs/recorrido-restapp-recoger-pin-es.webp',
            alt: 'Pedido para recoger en la app Divoox Merchant: «El cliente lo recoge en el local», la casilla del PIN del cliente y el botón «Entregado al cliente».',
            pie: 'En la app: escribe el PIN del cliente y toca «Entregado al cliente».',
          },
        ],
        preguntas: [
          '¿Cómo entrego un pedido que el cliente recoge en el local?',
          '¿Cuánto es la comisión de los pedidos para recoger?',
          '¿Cómo vendo productos para mayores de 21?',
        ],
        pasos: [
          'Pedido para recoger: acéptalo, márcalo listo y, cuando el cliente llegue, pide su PIN y toca «Entregado al cliente».',
          'Producto para mayores: en el menú, marca «Solo para mayores de 21» en ese plato.',
          'Al entregar en mano, revisa el documento y confirma en la app.',
        ],
      },
      {
        id: 'hours',
        titulo: 'Tu horario: abres y cierras solo',
        resumen:
          'Cargas tus turnos por día y Divoox abre y cierra tu restaurante a esa hora. Fuera de horario el cliente ve a qué hora abres.',
        explicacion: [
          'En «Mi restaurante», abajo, está «Horario». Cada día puede tener uno o más turnos (por ejemplo, de 11:00 a 15:00 y de 18:00 a 23:00). Un turno puede terminar después de medianoche.',
          'Con el horario cargado, tu restaurante aparece abierto solo dentro de esos turnos y con el botón de recibir pedidos encendido. Si pausas con el botón, se cierra aunque sea tu horario.',
          'Fuera de horario, en la app el cliente ve «Abre hoy a las 6:00 p. m.» o «Abre mañana a las 11:00 a. m.», y no puede pedir hasta esa hora.',
          'Si estás dentro de tu horario pero no tienes abierta la app ni el panel (o pausaste los pedidos), el cliente ve «No recibe pedidos ahora». Para recibir, deja abierta la app de Divoox Merchant o el panel en tu computadora.',
          'Sin horario cargado manda solo el botón: así funcionaba antes. La lista de activación del restaurante va a pedir el horario.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-horarios-es.webp',
            alt: 'El horario del restaurante en el panel: un renglón por día con sus turnos de apertura y cierre y el botón para copiar el lunes a toda la semana.',
            pie: 'Un turno por día, o varios; y «copiar el lunes a toda la semana» para no repetir.',
          },
        ],
        preguntas: [
          '¿Cómo pongo mi horario?',
          '¿Qué ve el cliente cuando estoy cerrado?',
          '¿Puedo cerrar después de medianoche?',
        ],
        pasos: [
          'Mi restaurante → Horario → «+ Turno» en cada día, con la hora de abrir y de cerrar.',
          'Si todos los días son iguales, carga el lunes y toca «Copiar el lunes a toda la semana».',
          'Guarda. Desde ese momento abres y cierras solo.',
        ],
      },
      {
        id: 'item-options',
        titulo: 'Opciones de tus platos: tamaño, extras, sin cebolla',
        resumen:
          'Cada plato puede tener grupos de opciones: el cliente elige al pedir y el precio se suma solo.',
        explicacion: [
          'Al crear o editar un plato, abajo está «Opciones del plato». Cada grupo es una pregunta: «Tamaño», «Extras», «Sin…».',
          'El mínimo y el máximo dicen cuántas puede elegir el cliente. «Tamaño» con mínimo 1 y máximo 1 obliga a elegir uno. «Extras» con mínimo 0 y máximo 3 deja elegir hasta tres o ninguno.',
          'Cada opción tiene nombre en español e inglés y su precio extra (puede ser 0). Una opción se puede marcar agotada sin borrarla.',
          'Una opción puede pedir otro grupo. En la opción, elige «Al elegirla, pide también» y el grupo: por ejemplo, en un combo, «Refresco» pide «Tamaño de la bebida». El cliente ve ese grupo solo cuando elige esa opción, y no puede pedir sin completarlo.',
          'Si varios platos llevan las mismas opciones, arma uno y en los demás usa «Copiar las opciones de otro plato».',
          'En el pedido, tú y el repartidor ven lo elegido junto al plato: «Pizza margarita (Grande, Extra queso)».',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-opciones-es.webp',
            alt: 'Editor de opciones del plato en el panel: grupo «Tamaño» con mínimo 1 y máximo 1, opciones Mediana y Grande con precio extra de 4 dólares.',
            pie: 'Un grupo «Tamaño» con dos opciones; Grande suma 4 dólares.',
          },
        ],
        preguntas: [
          '¿Cómo pongo tamaños o extras a un plato?',
          '¿Cómo obligo al cliente a elegir un tamaño?',
        ],
        pasos: [
          'Menú → editar el plato → «+ Grupo de opciones».',
          'Nombre del grupo, mínimo y máximo, y sus opciones con precio.',
          'Guarda el plato. El cliente ve las opciones al agregarlo al carrito.',
        ],
      },
      {
        id: 'out-of-stock-and-more-time',
        titulo: 'Si te falta un plato o necesitas más tiempo',
        resumen:
          'Marca el plato que no tienes y el cliente decide en su app; y si vas atrasado, suma minutos antes de que salga el repartidor.',
        explicacion: [
          'En el pedido, abre los tres puntos y toca «Me falta un plato». Elige cuál y «Avisar al cliente». Al cliente le llega el aviso y decide: quitarlo (se le devuelve esa parte) o cancelar todo. Mientras decide, el pedido espera y el Manager no te cuenta ese tiempo.',
          'Mientras el cliente decide, el botón «¡Listo!» desaparece de ese pedido y en su lugar ves el aviso «Avisamos al cliente que no tienes… Esperando su respuesta (máximo 5 minutos)…». No se puede marcar como listo hasta que el cliente responda, para que no prepares ni entregues un pedido cuyo plato todavía está en discusión. Cuando responde, vuelve el botón. Pasa igual en el panel y en la app Divoox Merchant.',
          'Si el cliente lo quita, el pedido vuelve con el resto de los platos y lo aceptas (o lo marcas listo, si ya estaba aceptado) como siempre. Si no responde en 5 minutos, se quita solo.',
          'Si ya aceptaste y vas atrasado, toca «+5 min» mientras no haya salido un repartidor: así el repartidor llega a la hora correcta y el cliente ve la hora nueva. Cuando ya hay repartidor en camino, el tiempo no se cambia: avísale por la app.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-falta-plato-es.webp',
            alt: 'Panel del restaurante con «Me falta un plato»: la lista para elegir el plato y el botón «Avisar al cliente».',
            pie: 'Eliges el plato que falta y avisas al cliente con un toque.',
          },
          {
            src: '/docs/restaurante-listo-espera-es.webp',
            alt: 'Pedido en preparación con el aviso «Avisamos al cliente que no tienes Limonada de coco. Esperando su respuesta» y sin el botón «¡Listo!».',
            pie: 'Mientras el cliente decide, el pedido espera y no hay botón «¡Listo!».',
          },
        ],
        preguntas: [
          '¿Qué hago si no tengo un plato de un pedido?',
          '¿Puedo cambiar el tiempo de preparación después de aceptar?',
        ],
        pasos: [
          'Tres puntos del pedido → «Me falta un plato» → elige el plato → «Avisar al cliente».',
          'Espera la respuesta (máximo 5 minutos): mientras tanto no puedes marcarlo «Listo». Luego acepta o sigue con el resto.',
          'Si vas atrasado, «+5 min» antes de que salga el repartidor.',
        ],
      },
      {
        id: 'your-counter',
        titulo: 'Tu mostrador: ves venir al repartidor, el código QR y la espera',
        resumen:
          'En tu pantalla ves quién viene por cada pedido, en cuántos minutos llega, cuándo llegó y cuánto espera. Junto a cada pedido listo aparece un código QR para que el repartidor confirme que es el suyo. Si su foto espera más de 2 minutos, suena la alarma.',
        explicacion: [
          'Cuando un repartidor acepta tu pedido, en la tarjeta aparece su nombre y «llega en X min». Cuando está a 5 minutos, suena un aviso corto; cuando llega, otro.',
          'Si llega antes de la hora que prometiste, la tarjeta dice «ya llegó · listo en X min» y esa espera no cuenta en tu contra. Si pasó tu hora de listo, dice «está esperando · X min después de tu hora de listo»: esa es la espera evitable, como la miden las demás apps, y la guardamos por pedido.',
          'No te buscamos repartidor apenas aceptas: lo llamamos para que llegue cuando la comida esté lista, según los minutos que diste. Si terminas antes, toca «¡Listo!» y sale de inmediato.',
          'Junto a cada pedido listo aparece un código QR grande y el número de 4 letras. El repartidor lo escanea desde su app: así confirma que se lleva el pedido correcto. Si además toma la foto de la bolsa, el pedido sale en camino sin que toques nada.',
          'Si no escaneó, ves su foto con el botón verde «Confirmar: se lo entregué al repartidor». Si esa foto lleva más de 2 minutos sin confirmar, la tarjeta se pone amarilla y suena la alarma: el repartidor te está esperando.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-confirmar-recogida-es.webp',
            alt: 'Panel del restaurante con el pedido listo: el código QR, el número, la foto del repartidor y el botón verde de confirmar.',
            pie: 'El código QR para el repartidor, su foto y el botón de confirmar por si no escaneó.',
          },
        ],
        preguntas: [
          '¿Cómo sé si el repartidor ya viene?',
          '¿Qué es el código QR que sale junto al pedido?',
          '¿Por qué el pedido se puso amarillo?',
        ],
        pasos: [
          'Acepta con el tiempo real de preparación: con eso llamamos al repartidor a la hora justa.',
          'Cuando esté listo, toca «¡Listo!» aunque el repartidor no haya llegado.',
          'Muéstrale el código QR de la pantalla; si no escanea, mira su foto y toca «Confirmar».',
        ],
      },
      {
        id: 'get-started',
        titulo: 'Poner tu restaurante en Divoox',
        resumen:
          'Crea tu cuenta, completa tu ficha y espera la aprobación. Sin contratos de permanencia.',
        capturas: [
          {
            src: '/docs/recorrido-restaurante-registro-es.webp',
            alt: 'Formulario para crear la cuenta de restaurante en el panel de Divoox, con tu nombre, correo, celular y contraseña.',
            pie: 'El restaurante crea su cuenta en el panel web o desde la app, como prefiera.',
          },
          {
            src: '/docs/recorrido-app-restaurante-app-entrar-es.webp',
            alt: 'Pantalla de entrar de la app Divoox Merchant con el enlace «Crear cuenta de restaurante» y «¿Necesitas ayuda?».',
            pie: 'Desde el celular: en la app, toca «Crear cuenta de restaurante».',
          },
          {
            src: '/docs/recorrido-app-restaurante-app-crear-cuenta-es.webp',
            alt: 'Formulario «Crear cuenta» de la app Divoox Merchant en el celular, con nombre, correo, celular y contraseña, y la flecha «Volver a entrar».',
            pie: 'Creas la cuenta en el teléfono, sin necesidad de una computadora.',
          },
          {
            src: '/docs/recorrido-app-restaurante-app-completar-es.webp',
            alt: 'App Divoox Merchant después de crear la cuenta, con el botón «Completar mi restaurante».',
            pie: 'Al entrar, «Completar mi restaurante» abre tu ficha ahí mismo.',
          },
          {
            src: '/docs/recorrido-restaurante-activacion-es.webp',
            alt: 'Pantalla «Mi restaurante» con el nombre, el tipo de comida, el teléfono, la dirección y la descripción en los dos idiomas, en revisión.',
            pie: 'Completas tu ficha y queda en revisión hasta que nuestro equipo la aprueba.',
          },
          {
            src: '/docs/recorrido-restaurante-abierto-es.webp',
            alt: 'Restaurante aprobado en el panel de Divoox, recibiendo pedidos, con el botón para cerrar por ahora.',
            pie: 'Aprobado: abres con un toque y empiezas a recibir pedidos.',
          },
        ],
        preguntas: [
          '¿Cómo pongo mi restaurante en Divoox?',
          '¿Cuánto tarda la aprobación?',
          '¿Cómo abro y cierro mi restaurante?',
        ],
        pasos: [
          'Desde el celular: abre la app Divoox Merchant, toca «Crear cuenta de restaurante» y crea tu cuenta con tu correo. Después toca «Completar mi restaurante». Desde la computadora: entra a divoox.com, toca «Panel» y crea tu cuenta ahí.',
          'En «Mi restaurante» completa el nombre, el tipo de comida, el teléfono y la dirección. Usa «Usar la ubicación de esta computadora» si estás en el local.',
          'Sube una foto de portada: una foto clara y con buena luz vende más. La reducimos solos para que cargue rápido.',
          'Guarda y pon tu horario. Divoox revisa tu ficha enseguida: si está completa (nombre, teléfono, dirección en el mapa, foto y horario) queda aprobada al momento; si falta algo, te escribimos por WhatsApp o por correo diciendo exactamente qué. Lo completas y se aprueba sola.',
          'Cuando esté aprobado, toca «Abrir y recibir pedidos». Puedes cerrar cuando quieras.',
        ],
      },
      {
        id: 'store-catalog',
        titulo: 'Sube el catálogo de tu tienda: supermercado, farmacia, licorería y más',
        resumen:
          'Si tienes un supermercado, una farmacia, una licorería, una ferretería u otra tienda, sube tus productos con una planilla o uno por uno. Quedan listos para el día del lanzamiento.',
        explicacion: [
          'Divoox no es solo comida. En «Productos (tienda)» eliges qué tipo de negocio tienes: supermercado, tienda de conveniencia, farmacia, licorería, ferretería, mascotas, belleza u otra tienda. Cada tipo sale en su servicio de la app: Mercado, Farmacia, Licores o Más.',
          'Puedes subir miles de productos de una vez con la planilla. Descarga la plantilla, llena una fila por producto (SKU, código de barras, nombre, marca, tamaño, categoría, precio y si hay existencias) y súbela. Antes de guardar, Divoox te muestra cuántos productos se crean, cuántos se actualizan y en qué fila hay un error, para que lo corrijas. Si vuelves a subir la planilla, los productos se actualizan por su SKU: nunca se duplican.',
          'El código de barras se revisa con su dígito verificador, para que no se cuele un número mal escrito. Si cargas un producto uno por uno, escribe el código y toca «Rellenar con el código»: traemos el nombre, la marca, el tamaño y la foto desde Open Food Facts, una base de datos abierta de productos, y tú solo revisas el precio y guardas. Puedes vender por unidad o por peso, y marcar los productos con alcohol, tabaco o medicamentos de venta libre: Divoox revisa la edad al entregar. Los medicamentos con receta todavía no se pueden vender.',
          'Un producto nunca se borra: si se te acaba, lo marcas agotado por hoy y vuelve solo mañana, o lo reactivas cuando quieras.',
          'Tu catálogo todavía no se muestra al público. Lo cargas ahora y, el día que abramos las tiendas en tu ciudad, tus productos ya están ahí.',
          'Cada producto puede llevar su foto: tócala en «Foto del producto» y súbela desde tu computadora o tu celular, o déjala que llegue sola con el código de barras. Antes de guardarla le quitamos los datos ocultos (la ubicación y el modelo del teléfono) y la dejamos liviana en tres tamaños, para que cargue rápido en la tienda. En el resumen ves cuántos productos están «Sin foto»: con cada foto que subes, baja. Desde la app de Divoox para tu negocio, en «Más» → «Productos», abres el mismo catálogo.',
        ],
        capturas: [
          {
            src: '/docs/tiendas-productos-es.webp',
            alt: 'Pantalla Productos de una tienda en el panel de Divoox, con la vista previa de la planilla y la lista de productos.',
            pie: 'Revisas la planilla antes de guardar y ves cada error por fila.',
          },
          {
            src: '/docs/recorrido-web-tienda-foto-producto-es.webp',
            alt: 'Formulario de un producto en el panel de una tienda, con la foto subida, el nombre, la categoría y el precio.',
            pie: 'Subes la foto del producto ahí mismo, junto con su nombre y su precio.',
          },
          {
            src: '/docs/recorrido-restapp-mas-productos-es.webp',
            alt: 'Pestaña «Más» de la app de Divoox para negocios, con la opción «Productos» debajo de los datos de la tienda.',
            pie: 'Desde el celular: «Más» → «Productos».',
          },
        ],
        preguntas: [
          '¿Cómo le pongo foto a un producto?',
          '¿Cómo subo los productos de mi supermercado o farmacia?',
          '¿Qué columnas lleva la planilla de productos?',
          '¿Qué pasa si vuelvo a subir la planilla?',
          '¿Puedo vender alcohol o medicamentos?',
        ],
        pasos: [
          'En el panel, entra a «Productos (tienda)» y elige tu tipo de negocio.',
          'Toca «Descargar la plantilla» y llena una fila por producto.',
          'Sube el archivo y toca «Revisar la planilla».',
          'Corrige las filas con error si las hay y toca «Guardar».',
          'Para agotar un producto, toca «Agotar hoy»; vuelve solo mañana.',
        ],
      },
      {
        id: 'store-catalog-photo',
        titulo: 'Carga tus productos con una foto',
        resumen:
          'Tómale una foto al producto y Divoox lee su nombre, marca, tamaño y precio. Con una foto de tu lista de precios cargas muchos productos a la vez. Tú revisas y guardas.',
        explicacion: [
          'Cargar cientos de productos a mano lleva días. Con «Leer la foto» le tomas una foto al empaque o a la etiqueta y Divoox rellena el nombre, la marca, la categoría, el tamaño y el precio. Solo llena lo que está vacío: lo que ya escribiste no se toca.',
          'Si tienes una lista de precios, un cartel o una factura, usa «Foto de una lista de precios»: leemos cada producto con su precio y te mostramos la misma vista previa de la planilla, con cuántos productos se crean y si alguna fila tiene un error. Nada se guarda hasta que tú lo confirmas.',
          'Sirve en el panel de la computadora y en la app Divoox Merchant del celular. Si tu lista está en otra moneda, el precio se pasa con la tasa del día.',
        ],
        capturas: [
          {
            src: '/docs/tiendas-leer-foto-es.webp',
            alt: 'Ficha de un producto nuevo en el panel de una tienda: la foto de un arroz y, debajo, el nombre, la marca, la categoría y el precio ya rellenados por «Leer la foto».',
            pie: 'Sube la foto, toca «Leer la foto» y revisa lo que se rellenó.',
          },
          {
            src: '/docs/tiendas-foto-lista-es.webp',
            alt: 'Vista previa después de leer la foto de una lista de precios: se crearán seis productos, ninguna fila con error, y el botón Guardar 6 productos.',
            pie: 'Con la foto de tu lista de precios cargas muchos productos a la vez.',
          },
        ],
        preguntas: [
          '¿Puedo cargar mis productos con una foto?',
          '¿Cómo subo mi lista de precios sin escribirla?',
          '¿Divoox guarda solo lo que lee la foto?',
        ],
        pasos: [
          'Entra a «Catálogo» en el panel, o a «Más» → «Productos» en la app.',
          'Para un producto: en «Agregar un producto», sube su foto y toca «Leer la foto».',
          'Revisa el nombre y el precio, corrige lo que haga falta y guarda.',
          'Para muchos: en «Subir una planilla» (en la app, «Carga masiva»), toca «Foto de una lista de precios» y toma la foto.',
          'Revisa la vista previa y toca «Guardar» para crear los productos.',
        ],
        nota: 'Una foto clara, de frente y con buena luz se lee mejor. Si no se puede leer, escribe los datos a mano: nada se pierde.',
      },
      {
        id: 'store-orders',
        titulo: 'Prepara un pedido de tienda: qué hacer si falta un producto',
        resumen:
          'En cada producto del pedido ves qué quiere el cliente si no lo tienes: reembolsar, uno parecido sin cobrar de más o preguntarle por el chat.',
        explicacion: [
          'Un pedido de tienda llega igual que uno de comida: suena la alarma, lo aceptas, lo preparas y lo entregas al repartidor. La diferencia está en cada producto: debajo dice qué quiere el cliente si no lo tienes.',
          '«Si no hay: reembolsar» quiere decir que lo quitas del pedido con «Falta un producto» y Divoox le devuelve al cliente lo que pagó por él en ese mismo momento, sin esperar su respuesta. «Uno parecido, sin cobrar de más» quiere decir que pongas uno similar del mismo precio o más barato: el cobro no cambia; si tampoco tienes uno parecido, márcalo como faltante y se devuelve igual, en el acto. «Preguntarle por el chat» quiere decir que le escribas por el chat del pedido: al marcarlo como faltante, el cliente decide en su app si lo quita o cancela.',
          'Pueden faltar varios productos en un mismo pedido: márcalos uno detrás de otro. Cada uno se resuelve antes de pasar al siguiente.',
          'Al marcar un producto que falta, puedes buscar en tu catálogo y proponer hasta tres reemplazos. Si el cliente pidió «uno parecido», va el primero que propongas, sin esperar. Si pidió que le preguntes, lo elige él con un toque en su app. Nunca paga más que el original.',
          'Si el cliente eligió un reemplazo concreto, el producto dice «Si no hay: <nombre> (lo eligió el cliente)». Ponlo en lugar del que falta; al marcar el faltante va ese en el acto. Si tampoco lo tienes, se le devuelve el dinero de ese producto.',
          'Los productos que se venden al peso llevan un campo «Peso real». Pésalos al preparar, escribe el peso y toca «Guardar peso»: el cliente paga ese peso. Puede ser hasta un 15 % más de lo estimado; si pesa más, quita un poco o márcalo como faltante.',
          'Los productos con alcohol o tabaco salen marcados: ese pedido se entrega en mano y el repartidor pide identificación al entregar.',
        ],
        capturas: [
          {
            src: '/docs/tiendas-panel-pedido-es.webp',
            alt: 'Un pedido de tienda en el panel de Divoox, con lo que quiere el cliente si falta cada producto.',
            pie: 'Debajo de cada producto, lo que quiere el cliente si no lo tienes.',
          },
        ],
        preguntas: [
          '¿Qué hago si no tengo un producto del pedido?',
          '¿Puedo cambiar un producto por otro parecido?',
          '¿Cómo cobro los productos que se venden al peso?',
        ],
        pasos: [
          'Acepta el pedido cuando suene la alarma.',
          'Lee debajo de cada producto qué quiere el cliente si falta.',
          'Si falta uno, toca «Falta un producto» y elígelo. Si pidió reembolso o uno parecido, se le devuelve en el acto.',
          'Si falta otro, repite: puedes marcar varios en el mismo pedido.',
          'Si pidió uno parecido, pon uno del mismo precio o más barato.',
          'Si pidió que le pregunten, escríbele por el chat del pedido.',
          'Marca el pedido como listo y entrégalo al repartidor.',
        ],
      },
      {
        id: 'menu',
        titulo: 'Tu menú: platos, precios y fotos',
        resumen: 'Cada plato en español e inglés, con su precio, su categoría y su foto.',
        capturas: [
          {
            src: '/docs/recorrido-restaurante-menu-es.webp',
            alt: 'Menú del restaurante en el panel con sus platos, categorías y precios.',
            pie: 'Tu menú en el panel, con cada plato, su categoría y su precio.',
          },
          {
            src: '/docs/recorrido-cliente-menu-es.webp',
            alt: 'Menú de un restaurante en la app de clientes de Divoox, con la foto de cada plato.',
            pie: 'Tus clientes ven la foto del tamaño justo: liviana en la lista, grande al abrir el plato.',
          },
        ],
        explicacion: [
          'Tus fotos cargan rápido aunque el cliente tenga poca señal. Al subir una foto, la convertimos en tu celular o en tu computadora, sin costo, a tres tamaños: una miniatura para las listas, una mediana para las tarjetas y una grande para cuando el cliente abre el plato. Cada pantalla pide el tamaño que necesita, como en las grandes apps de reparto.',
          'Usa una foto clara, con buena luz y de al menos 1400 píxeles de ancho: es la medida que piden las grandes apps de reparto. Si la tomas con el iPhone, se manda sola en el formato compatible.',
        ],
        preguntas: ['¿Cómo agrego un plato al menú?', '¿Cómo cambio un precio o una foto?'],
        pasos: [
          'En «Menú», toca «Agregar plato».',
          'Escribe el nombre y la descripción en español y en inglés. Tus clientes ven el idioma que eligieron.',
          'Pon la categoría en español y en inglés (por ejemplo «Entradas» y «Starters») para agrupar el menú, y el precio en la moneda de la ciudad de tu restaurante (en las ciudades donde Divoox opere; con pesos se escribe sin decimales: 12000 son doce mil pesos).',
          'Sube la foto del plato desde tus archivos o tómala en el momento con «Tomar foto». Si no tienes, puedes agregarla después: el plato se publica igual.',
          'Guarda. Lo que escribas se guarda solo mientras lo escribes: si se te cierra la ventana, al volver sigue ahí.',
        ],
      },
      {
        id: 'menu-spreadsheet',
        titulo: 'Cargar el menú desde una planilla',
        resumen:
          'Sube todo tu menú de una vez con una hoja de cálculo, o pídele a nuestro equipo que lo cargue por ti.',
        explicacion: [
          'En «Menú», al final, está «Cargar el menú desde una planilla». Descarga la plantilla, llénala en Excel, Google Sheets o Numbers con una fila por plato (categoría, nombre, descripción y precio, en español y en inglés) y guárdala como CSV.',
          'Sube el archivo y toca «Revisar la planilla». Antes de guardar ves cuántos platos se van a crear, cuántos se van a actualizar y qué filas tienen un error, con su número y el motivo, para corregirlas.',
          'Si un plato ya existe con el mismo nombre, se actualiza (precio, descripción, categoría); no se duplica. Las fotos y las opciones se agregan después, plato por plato.',
          'Si prefieres no hacerlo tú, nuestro equipo puede cargar tu menú por ti durante el alta: escríbenos desde Soporte.',
        ],
        capturas: [
          {
            src: '/docs/restaurante-horarios-menu-es.webp',
            alt: 'El final del menú del panel del restaurante en Divoox, con la sección «Cargar el menú desde una planilla».',
            pie: 'Al final del menú está «Cargar el menú desde una planilla».',
          },
        ],
        preguntas: ['¿Puedo subir mi menú desde Excel?', '¿Divoox puede cargar mi menú por mí?'],
        pasos: [
          'Menú → «Descargar la plantilla».',
          'Llena una fila por plato y guarda como CSV.',
          'Sube el archivo, revisa la vista previa y toca «Guardar».',
        ],
      },
      {
        id: 'menu-hours',
        titulo: 'Horarios del menú: desayuno, almuerzo y cena',
        resumen: 'Cada categoría puede tener su franja: el desayuno solo aparece en la mañana.',
        explicacion: [
          'En «Menú», en «Horarios del menú», pon la hora de inicio y de fin de cada categoría que no se sirve todo el día. Por ejemplo, «Desayuno» de 07:00 a 11:00.',
          'Fuera de su franja, esos platos no aparecen en tu página y nadie los puede pedir. El cliente ve una línea que le dice a qué hora se sirven.',
          'Un pedido programado para más tarde se revisa con la hora para la que se pidió. Las categorías sin franja se sirven en todo tu horario.',
        ],
        capturas: [
          {
            src: '/docs/restaurante-horarios-menu-es.webp',
            alt: 'El menú del panel del restaurante en Divoox con la sección «Horarios del menú»: desde y hasta para cada categoría.',
            pie: 'En «Horarios del menú» le pones su franja a cada categoría.',
          },
        ],
        preguntas: ['¿Puedo tener un menú de desayuno?', '¿Cómo pongo horario a una categoría?'],
        pasos: [
          'Menú → «Horarios del menú».',
          'Pon «Desde» y «Hasta» en cada categoría que lo necesite.',
          'Toca «Guardar horarios del menú».',
        ],
      },
      {
        id: 'sold-out',
        titulo: 'Marcar un plato como agotado',
        resumen: 'Se acabó el pollo: lo apagas por hoy en un toque y nadie lo puede pedir.',
        capturas: [
          {
            src: '/docs/recorrido-restaurante-menu-es.webp',
            alt: 'Menú del restaurante con la casilla «Disponible» en cada plato; al quitarla, el plato queda «Agotado».',
            pie: 'Un toque y el plato queda «Agotado»: deja de aparecer para los clientes.',
          },
        ],
        preguntas: ['¿Cómo marco un plato como agotado?'],
        pasos: [
          'En «Menú», cada plato tiene un interruptor «Disponible / Agotado».',
          'Tócalo para apagarlo. Desaparece de la app de los clientes al instante.',
          'Cuando vuelvas a tenerlo, tócalo otra vez. No hay que borrar ni volver a crear el plato.',
        ],
        explicacion: [
          'Si solo se acabó por hoy, abre los tres puntos del plato y elige «Agotado por hoy». El plato dice «Agotado hasta mañana» y vuelve solo a la medianoche de tu ciudad, sin que tengas que acordarte.',
          'Con el interruptor (o «Agotado sin fecha» en la app), el plato queda apagado hasta que tú lo vuelvas a encender.',
          'Lo pueden hacer el dueño, los managers y el staff, desde el panel o desde la app Divoox Merchant.',
        ],
      },
      {
        id: 'orders',
        titulo: 'Recibir pedidos y la alarma',
        resumen:
          'Suena fuerte hasta que alguien acepta. Ningún pedido se queda olvidado en hora pico.',
        capturas: [
          {
            src: '/docs/recorrido-restaurante-semaforo-rojo-es.webp',
            alt: 'Lista de pedidos del restaurante con la alarma, el semáforo de cada pedido y los botones para aceptar con 10, 20 o 30 minutos.',
            pie: 'Los pedidos con su semáforo y los botones para aceptar.',
          },
          {
            src: '/docs/recorrido-restaurante-pedido-nuevo-es.webp',
            alt: 'Pedido nuevo en el panel con el semáforo en verde y los botones para aceptar en 10, 20 o 30 minutos.',
            pie: 'Llega un pedido: lo aceptas eligiendo en cuánto estará listo.',
          },
          {
            src: '/docs/recorrido-restaurante-pedido-aceptado-es.webp',
            alt: 'Pedido aceptado y en preparación, con el botón «¡Listo!».',
            pie: 'Cuando la comida está lista, tocas «¡Listo!» y avisamos al repartidor.',
          },
          {
            src: '/docs/recorrido-cliente-rechazado-es.webp',
            alt: 'Pedido en la app de Divoox que el restaurante no pudo atender, con el aviso de que se devolvió todo el dinero.',
            pie: 'Si el restaurante no puede atender un pedido, el cliente lo ve al instante y recibe su dinero.',
          },
        ],
        preguntas: [
          '¿Cómo acepto un pedido?',
          '¿Cómo aviso que la comida está lista?',
          '¿Cómo rechazo un pedido?',
        ],
        pasos: [
          'En «Pedidos», toca «Activar alarma» una vez (el navegador pide permiso para el sonido).',
          'Cuando entra un pedido pagado, suena hasta que lo aceptes. Elige los minutos de preparación.',
          'Prepara la comida y toca «Listo» cuando esté lista: en ese momento buscamos al repartidor más cercano. Si marcaste «Me falta un plato», el botón «Listo» vuelve cuando el cliente responde.',
          'Cada pedido lleva su semáforo: verde va a tiempo, amarillo se está atrasando y rojo necesita atención ya. Al lado ves hace cuánto entró y por qué se atrasa.',
          'Si nadie acepta un pedido, te avisamos al celular al minuto y a los 3 minutos. A los 6 lo cancelamos y le devolvemos el dinero al cliente: es mejor un pedido cancelado a tiempo que un cliente esperando.',
          'Si no puedes atender un pedido, abre los tres puntos y elige «Rechazar pedido». El cliente recibe todo su dinero de vuelta.',
          'También puedes usar la app de Divoox para restaurantes en una tablet o un celular: misma alarma, mismos pedidos.',
        ],
      },
      {
        id: 'tablet-mode',
        titulo: 'Modo tableta: el mostrador siempre listo',
        resumen:
          'Deja una tableta en el mostrador con tus pedidos en pantalla completa, siempre encendida y con la alarma, sin que nadie cierre la sesión por descuido.',
        explicacion: [
          'En la pantalla de Pedidos del panel, toca «Modo tableta». Los pedidos ocupan toda la pantalla, la pantalla no se apaga sola y la alarma suena con cada pedido nuevo.',
          'El menú y el botón de salir se esconden, para que nadie del equipo cierre la sesión sin querer.',
          'Para volver al panel normal, toca «Salir del modo tableta».',
          'En la app Divoox para restaurantes la pantalla ya se queda encendida mientras la app está abierta.',
        ],
        capturas: [
          {
            src: '/docs/restaurante-modo-tableta-es.webp',
            alt: 'Pedidos del panel de Divoox en modo tableta, con la alarma activada.',
            pie: 'El modo tableta: solo los pedidos, con la alarma.',
          },
        ],
        preguntas: ['¿Cómo dejo la tableta del mostrador siempre encendida?'],
        pasos: [
          'Abre Pedidos en tu panel desde la tableta.',
          'Toca «Modo tableta».',
          'Déjala conectada al cargador en el mostrador.',
        ],
        nota: 'Si la tableta tiene ahorro de batería muy fuerte, puede apagar la pantalla igual: déjala conectada al cargador.',
      },
      {
        id: 'print-tickets',
        titulo: 'Imprimir la comanda',
        resumen:
          'Imprime cada pedido para la cocina, a mano o solo al aceptarlo, desde el panel o desde la app Divoox Merchant en tu celular o tableta, con la impresora de tickets que ya usas.',
        explicacion: [
          'En Pedidos, cada pedido aceptado o listo tiene el botón «Imprimir comanda».',
          'Si marcas «Imprimir la comanda al aceptar», cada vez que aceptes un pedido se abre la impresión sola. La preferencia queda guardada en ese equipo.',
          'En la app Divoox Merchant (celular o tableta) es igual: en Inicio enciende «Imprimir la comanda al aceptar» y, dentro de cada pedido aceptado o listo, toca «Imprimir comanda». Se imprime con la impresión del propio equipo: AirPrint en el iPhone y el iPad, y el servicio de impresión en Android, con la impresora que tengas emparejada.',
          'Con el interruptor encendido también salen solos los pedidos que se aceptan automáticamente.',
          'Para probarlo sin un cliente, toca «Enviar un pedido de prueba» en Inicio y acéptalo: la comanda sale igual que con un pedido real.',
          'La comanda trae arriba el nombre de tu restaurante y el número del pedido en grande; después, si es a domicilio, para recoger o un pedido de prueba, y si es programado; el nombre corto del cliente (nombre e inicial, para que el repartidor encuentre su bolsa); la hora del pedido y la hora a la que debe estar listo.',
          'Cada plato sale con su cantidad en grande y, debajo, una línea por cada opción elegida. Lo que el cliente pidió quitar sale en mayúscula y negrita («SIN CEBOLLA»), para que nadie en la cocina lo pase por alto. Debajo van también la nota del plato y qué hacer si no hay un producto. Al final, las alergias en un recuadro y el total de artículos.',
          'No trae la dirección, las indicaciones para el repartidor ni el dinero del cliente.',
          'Elige el ancho de tu papel arriba de tus pedidos, en «Ancho del papel»: 80 mm (el de casi todas las impresoras de cocina) o 58 mm (las impresoras pequeñas). La letra se ajusta a cada ancho y la elección queda guardada para tu restaurante en esa computadora.',
          'Si usas Chrome o Edge en una computadora, toca «Conectar impresora (USB)» con la impresora de tickets enchufada, o «Conectar por puerto serie o Bluetooth» si está emparejada así. Elige tu impresora en la ventana del navegador. Verás «Impresora conectada» y el botón «Imprimir prueba» para comprobar que sale bien.',
          'Con la impresora conectada, la comanda sale directo, sin la ventana de impresión, también la de «Imprimir la comanda al aceptar». Al volver a abrir el panel, la impresora se conecta sola.',
          'Si tu navegador no puede conectar la impresora, o la impresora no responde, la comanda sale por la impresión normal del navegador con el ancho elegido. Ninguna comanda se pierde.',
        ],
        capturas: [
          {
            src: '/docs/restaurante-aceptar-automatico-es.webp',
            alt: 'La pantalla de pedidos del panel del restaurante en Divoox, con la casilla «Imprimir la comanda al aceptar» arriba.',
            pie: 'Arriba de tus pedidos está «Imprimir la comanda al aceptar».',
          },
          {
            src: '/docs/comanda-app-interruptor-es.webp',
            alt: 'La app Divoox Merchant en el celular, en Inicio, con el interruptor «Imprimir la comanda al aceptar» encendido.',
            pie: 'En la app, el interruptor está en Inicio y queda guardado en ese equipo.',
          },
          {
            src: '/docs/comanda-app-boton-es.webp',
            alt: 'Un pedido aceptado en la app Divoox Merchant con el botón «Imprimir comanda».',
            pie: 'Dentro del pedido aceptado o listo, «Imprimir comanda» la vuelve a imprimir.',
          },
          {
            src: '/docs/comanda-ticket-80mm-es.webp',
            alt: 'La comanda de cocina de 80 mm de Divoox: nombre del restaurante, número del pedido, a domicilio, nombre corto del cliente, horas, dos platos con sus opciones debajo, «SIN CEBOLLA» en negrita, la alergia en un recuadro y el total de artículos.',
            pie: 'La comanda de 80 mm: cada opción debajo de su plato y lo que se quita en mayúscula y negrita.',
          },
          {
            src: '/docs/comanda-ticket-58mm-es.webp',
            alt: 'La misma comanda de cocina en papel de 58 mm, con la letra más pequeña.',
            pie: 'La misma comanda en papel de 58 mm.',
          },
        ],
        preguntas: [
          '¿Cómo imprimo los pedidos para la cocina?',
          '¿Puedo imprimir al aceptar?',
          '¿Puedo imprimir desde la app del celular o la tableta?',
          '¿Cómo conecto mi impresora de tickets?',
          '¿Mi papel es de 58 mm, también sirve?',
        ],
        pasos: [
          'Abre Pedidos en el panel, o Inicio en la app Divoox Merchant.',
          'En el panel, elige el ancho de tu papel (80 o 58 mm) y, en Chrome o Edge, toca «Conectar impresora (USB)» y elige tu impresora.',
          'Toca «Imprimir prueba» para comprobar que sale bien.',
          'Enciende «Imprimir la comanda al aceptar» o toca «Imprimir comanda» en un pedido aceptado.',
          'Si no conectaste la impresora, elígela en la ventana de impresión del equipo.',
        ],
      },
      {
        id: 'pos-integration',
        titulo: 'Conectar tu sistema de caja (punto de venta)',
        resumen:
          'Con una llave de tu restaurante, tu sistema de caja recibe los pedidos de Divoox y los acepta o marca listos sin tocar la tableta.',
        explicacion: [
          'En tu panel, entra a «Mi restaurante» y baja hasta «Conectar tu punto de venta». Solo el dueño ve esta parte.',
          'Ponle un nombre a la llave y toca «Crear llave». La llave completa se muestra una sola vez: cópiala y pásasela a quien instala tu sistema.',
          'Con ella, tu sistema lee los pedidos en curso (platos, opciones, notas y si es programado) y puede aceptarlos o marcarlos listos. Nunca ve la dirección, el teléfono ni el dinero del cliente.',
          'Si cambias de sistema o se pierde la llave, revócala desde los tres puntos: deja de servir al instante.',
        ],
        capturas: [
          {
            src: '/docs/restaurante-punto-de-venta-es.webp',
            alt: 'La sección «Conectar tu punto de venta» en Mi restaurante, dentro del panel de Divoox, con la casilla para nombrar la llave.',
            pie: 'En «Mi restaurante», abajo, creas la llave para tu sistema de caja.',
          },
        ],
        preguntas: ['¿Puedo recibir los pedidos en mi sistema de caja?', '¿Cómo creo una llave?'],
        pasos: [
          'Abre «Mi restaurante».',
          'En «Conectar tu punto de venta», crea una llave.',
          'Pásasela a quien instala tu sistema.',
        ],
      },
      {
        id: 'dashboard',
        titulo: 'Tu tablero: cómo va tu restaurante',
        resumen:
          'Pedidos, ventas, lo que recibes, lo que más se vende, tus horas fuertes, tus clientes nuevos y los que repiten, el tiempo real de tu cocina y lo que opinan, de un vistazo.',
        explicacion: [
          'Al entrar a tu panel lo primero que ves es tu tablero. Está pensado para que en diez segundos sepas cómo va el negocio, sin sacar cuentas.',
          'Arriba, cuántos pedidos están esperando ahora mismo, con un enlace directo a ellos. Debajo, los últimos 7 y 30 días: pedidos, ventas, lo que recibes después de la comisión y el ticket promedio.',
          'Más abajo, los platos que más se venden y el tiempo real de tu cocina comparado con el que prometes al aceptar. Si cocinas más rápido de lo que prometes, tus clientes reciben antes y te califican mejor.',
          'Al final, tus horas y días fuertes de los últimos 30 días, en la hora de tu ciudad: así sabes cuándo reforzar la cocina. Y tus clientes: cuántos son nuevos, cuántos repiten y cuántos pedidos se cancelaron.',
          'También ves cuántos pedidos tuvieron un problema (un plato que faltó, vino equivocado o llegó dañado), qué porcentaje de tus pedidos salió sin problemas y cuánto se les devolvió a los clientes en el mes. Es la mejor pista para revisar el armado de las bolsas.',
          'Lo mismo lo ves en la app Divoox Merchant, en Estadísticas.',
          'Al final del tablero del panel está «Descargar tus pedidos»: eliges desde y hasta qué fecha y te llevas una planilla con cada pedido (fecha, estado, artículos, lo que vendiste, la comisión y lo que recibes), lista para Excel, Numbers o Google Sheets y para tu contador. No lleva datos de tus clientes. La descargan el dueño y los managers.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-tablero-es.webp',
            alt: 'Tablero del restaurante en Divoox con pedidos esperando, ventas de 7 y 30 días, lo que recibe, ticket promedio, platos más vendidos, tiempo real de cocina y calificación.',
            pie: 'Tu tablero al entrar al panel: lo importante del negocio en una sola pantalla.',
          },
          {
            src: '/docs/restaurante-planilla-pedidos-es.webp',
            alt: '«Descargar tus pedidos» al final del tablero del panel: las fechas desde y hasta y el botón «Descargar planilla».',
            pie: 'Eliges las fechas y te llevas la planilla para Excel, Numbers o Google Sheets.',
          },
        ],
        preguntas: ['¿Dónde veo cuánto vendí hoy?'],
        pasos: [
          'Entra a tu panel. El tablero aparece en «Inicio».',
          'Si hay pedidos esperando, toca «Ver pedidos» para atenderlos.',
          'Revisa una vez por semana lo que más se vende: es la mejor pista para tus promociones y tus regalos.',
          'Compara tu tiempo real de cocina con el prometido. Si siempre tardas más, promete unos minutos más al aceptar: el semáforo y tus clientes lo agradecen.',
        ],
      },
      {
        id: 'panel-tour',
        titulo: 'Moverte por tu panel: menú, buscador y avisos',
        resumen:
          'El panel web de tu restaurante tiene un menú con íconos a la izquierda, un buscador arriba, una campana con lo que espera por ti y tu cuenta con «Cerrar sesión». Así se usa, en computadora y en celular.',
        explicacion: [
          'El menú de la izquierda siempre está a la vista y está ordenado por grupos: «Operación» (el inicio y tus pedidos), «Mi negocio» (tu restaurante, tu empresa, el menú, los productos y tu equipo), «Dinero» (tus beneficios), «Ventas y marketing» (promociones, anuncios, regalos y reseñas) y «Ajustes». La sección en la que estás queda resaltada en rojo.',
          'Arriba hay un buscador: escribe unas letras («men», «promo», «rese») y te lleva directo a esa sección, sin recorrer el menú.',
          'La campana te cuenta lo que llegó y todavía no viste, como cada pedido nuevo. Al abrirla vuelve a cero, y lo que ya viste queda abajo, más apagado. Los pedidos que esperan que los aceptes llevan su número en «Pedidos», en el menú: ese número no baja por mirarlo, baja cuando los aceptas. Al lado de la campana están el idioma y tu nombre: ahí encuentras «Configuración» y «Cerrar sesión». La salida también está al final del menú.',
          'En el celular el menú se guarda para dejarle la pantalla a tu información: toca el botón de las tres rayas, arriba a la izquierda, y se abre encima. Al elegir una sección se cierra solo.',
        ],
        capturas: [
          {
            src: '/docs/panel-inicio-es.webp',
            alt: 'El panel web del restaurante en Divoox: menú lateral negro con íconos y grupos, cabecera con buscador, campana, idioma y cuenta, y el tablero con tarjetas y gráficas.',
            pie: 'El menú a la izquierda, el buscador arriba y tu tablero en el centro.',
          },
          {
            src: '/docs/panel-buscador-es.webp',
            alt: 'El buscador del panel con las letras «men» escritas y, debajo, la sección «Menú» lista para abrirla.',
            pie: 'Escribes unas letras y el buscador te muestra la sección.',
          },
          {
            src: '/docs/panel-menu-celular-es.webp',
            alt: 'El menú del panel abierto en un celular, con los grupos «Operación», «Mi negocio», «Dinero» y «Ventas y marketing», cada sección con su ícono.',
            pie: 'En el celular, el menú se abre con el botón de las tres rayas.',
          },
        ],
        preguntas: [
          '¿Cómo hago para encontrar una sección del panel?',
          '¿Cómo hago para cerrar sesión en el panel?',
        ],
        pasos: [
          'Entra a tu panel desde la computadora o desde el navegador del celular.',
          'Elige una sección en el menú de la izquierda. En el celular, toca primero el botón de las tres rayas.',
          'Si no la ves, escribe su nombre en el buscador de arriba y tócala.',
          'Mira «Pedidos» en el menú: si tiene un número, hay pedidos esperando que los aceptes. Tócalo para ir a ellos.',
          'Para salir, toca tu nombre y luego «Cerrar sesión», o usa «Cerrar sesión» al final del menú.',
        ],
      },
      {
        id: 'verify',
        titulo: 'Verificar tu restaurante',
        resumen:
          'Cuatro fotos desde el celular: tu documento, tu cara y el frente del local. Así tus clientes saben que eres real.',
        explicacion: [
          'En Divoox cada restaurante es un negocio real, con un dueño identificado y un local que existe. Esa verificación protege a tus clientes, protege tu marca de imitadores y es lo que hace que la gente confíe en pedirte por primera vez.',
          'La foto del local se toma estando allí: el celular guarda la ubicación y la comparamos con la dirección de tu ficha. Una vez al año te pedimos repetir solo esa foto, para confirmar que sigues en el mismo lugar.',
          'Las fotos las ve únicamente el equipo de Divoox que revisa las verificaciones. No se publican, no se comparten y se borran si cierras tu cuenta.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-verificacion-es.webp',
            alt: 'Sección «Verificación del dueño y del local» del panel del restaurante, con el tipo de documento y los botones «Tomar foto» para el documento, la cara del dueño y el frente del local.',
            pie: 'Todo se hace desde «Mi empresa», con la cámara del celular.',
          },
        ],
        preguntas: ['¿Cómo verifico mi restaurante?', '¿Qué fotos necesito para la verificación?'],
        pasos: [
          'Entra a tu panel desde el celular y abre «Mi empresa». Baja hasta «Verificación del dueño y del local».',
          'Elige el documento del dueño: licencia de conducir, identificación oficial o pasaporte.',
          'Toca «Tomar foto» en cada línea: el frente del documento, el reverso (el pasaporte no lo necesita) y tu cara, de frente y con buena luz.',
          'Ve al frente de tu local y toma la foto con el letrero a la vista. El navegador te pide permiso para la ubicación: acéptalo.',
          'Toca «Enviar para revisión». Te avisamos por correo apenas lo revisemos. Si alguna foto no se ve bien, te decimos cuál repetir.',
        ],
      },
      {
        id: 'gifts',
        titulo: 'Regalos y marketing',
        resumen: 'Aparta un porcentaje de tus ventas para premiar a tus clientes fieles.',
        capturas: [
          {
            src: '/docs/recorrido-restaurante-regalos-es.webp',
            alt: 'Pantalla «Regalos y marketing» con lo acumulado, lo regalado y lo disponible, el porcentaje de ventas para regalos y el plato del regalo de cumpleaños.',
            pie: 'Eliges cuánto apartas y qué plato regalas; arriba ves lo acumulado y lo disponible.',
          },
        ],
        preguntas: ['¿Cómo premio a mis clientes fieles?', '¿Cuánto me cuesta un regalo?'],
        pasos: [
          'En «Regalos y marketing», elige el porcentaje de tus ventas que apartas para regalos (recomendamos 3 %).',
          'Enciende los regalos que quieras: cumpleaños, tarjeta de sellos y bienvenida para clientes que no vuelven.',
          'Elige el plato que regalas en cada caso y, para los sellos, cuántos pedidos completan la tarjeta.',
          'No retenemos tu dinero: cada regalo usado se descuenta de tu pago en ese pedido. Arriba ves lo acumulado, lo regalado y lo disponible.',
        ],
      },
      {
        id: 'earnings',
        titulo: 'Resumen del día y tu billetera',
        resumen:
          'Cuántos pedidos hiciste, cuánto vendiste, la comisión y lo que te toca. Y lo retiras a tu banco.',
        capturas: [
          {
            src: '/docs/recorrido-restaurante-beneficios-es.webp',
            alt: 'Pantalla «Beneficios» del panel de Divoox con el día de hoy: pedidos entregados, ventas, regalos, la comisión, lo que te toca en verde, el saldo disponible y cada venta con su número de pedido.',
            pie: '«Beneficios»: tu día, tu saldo y cada venta con su número de pedido.',
          },
          {
            src: '/docs/restaurante-cobros-formulario-es.webp',
            alt: 'Formulario seguro de Stripe abierto dentro de «Beneficios» de Divoox, con el botón rojo «Añadir información» para conectar la cuenta bancaria.',
            pie: 'Al tocar «Conectar mi cuenta bancaria», el formulario de Stripe se abre aquí mismo.',
          },
        ],
        preguntas: [
          '¿Cuándo y cómo cobro?',
          '¿Cómo conecto mi cuenta bancaria?',
          '¿Cuánto me cobra Divoox?',
        ],
        pasos: [
          'En «Beneficios» ves el día de hoy: pedidos entregados, ventas, regalos, comisión y, en verde, lo que te toca.',
          'La primera vez, toca «Conectar mi cuenta bancaria»: se abre ahí mismo, dentro de Divoox, el formulario seguro de Stripe: escribes tus datos una sola vez y Divoox nunca los ve.',
          'Tu saldo disponible se acumula con cada pedido entregado y abajo ves cada venta con su número de pedido. Retira cuando quieras, desde un dólar.',
          'Tu comisión es del 10 % tus tres primeros meses desde que tu comercio queda aprobado, y del 13 % desde el cuarto mes. Esos 3 puntos se invierten en publicidad para traerte más clientes, prioridad en el posicionamiento dentro de la app (más arriba en las listas y en las búsquedas de Divoox) y un banner de tu negocio en la app. El cambio es automático, te avisamos antes y lo ves en tu panel y en cada pedido.',
          'En «Comparado con otras apps» ves, con tus ventas reales de los últimos 30 días, cuánto te queda con Divoox y cuánto te quedaría con DoorDash o Uber Eats.',
        ],
      },
    ],
  },
  {
    id: 'drivers',
    titulo: 'Para repartidores',
    icono: 'moto',
    guias: [
      {
        id: 'top-up-by-mobile-payment',
        titulo: 'Cómo recargar saldo por pago móvil',
        resumen:
          'Pagas al pago móvil de tu Gerente, tocas «Ya pagué» y adjuntas la captura. Cuando confirma el pago, el saldo te llega al instante.',
        explicacion: [
          'Tu saldo paga la comisión de Divoox de cada viaje. Para recargarlo no tienes que ir al punto de tu Gerente: le pagas por pago móvil y le avisas desde la app Divoox Driver, en «Mi equipo», o desde la web, en divoox.com/panel/top-up.',
          'Ahí ves a quién pagarle: su banco, su teléfono y su cédula, con un botón para copiar cada dato. Escribe el saldo que recargas en dólares (desde 2 dólares). Si pagas en bolívares, la pantalla te dice el monto exacto a la tasa BCV del día: paga exactamente ese monto.',
          'Después de pagar, toca «Ya pagué», escribe la referencia que te dio tu banco, elige el banco desde donde pagaste y adjunta la captura del pago con «Tomar foto» o «Elegir de la galería». Toca «Enviar a mi Gerente».',
          'Tu solicitud queda en «Mis recargas» como «Enviado a tu Gerente». Cuando la confirma, cambia a «Aprobado, ya tienes tu saldo» y te llega el aviso. Si no encuentra el pago, verás «No se encontró el pago» con el motivo: corrige lo que haga falta y envíala de nuevo.',
          'Si tu Gerente no tiene saldo para vender en ese momento, no verás «Ya pagué»: verás un aviso para que no le pagues todavía.',
        ],
        capturas: [
          {
            src: '/docs/recarga-pm-pagar-es.webp',
            alt: 'La pantalla Recargar saldo por pago móvil con los datos del pago móvil del Gerente, un botón Copiar en cada dato y el botón Ya pagué.',
            pie: 'Los datos para pagarle a tu Gerente. Datos de ejemplo.',
          },
          {
            src: '/docs/recarga-pm-ya-pague-es.webp',
            alt: 'El formulario Ya pagué con el monto, la moneda en bolívares con el monto exacto a la tasa BCV, la referencia, el banco y los botones Tomar foto y Elegir de la galería.',
            pie: 'En bolívares ves el monto exacto a pagar. Datos de ejemplo.',
          },
          {
            src: '/docs/recarga-pm-enviada-es.webp',
            alt: 'El aviso Enviado a tu Gerente y la lista Mis recargas con la solicitud enviada.',
            pie: 'Tu solicitud, esperando a tu Gerente. Datos de ejemplo.',
          },
        ],
        preguntas: [
          '¿Cómo recargo mi saldo por pago móvil?',
          '¿Cuánto tengo que pagar en bolívares?',
          '¿Qué hago si dice «No se encontró el pago»?',
        ],
        pasos: [
          'Abre «Mi equipo» en la app Divoox Driver o entra a divoox.com/panel/top-up.',
          'Paga al pago móvil de tu Gerente el monto exacto que te indica la pantalla.',
          'Toca «Ya pagué», escribe el saldo, la referencia y tu banco, y adjunta la captura.',
          'Toca «Enviar a mi Gerente» y espera el aviso de «Aprobado».',
        ],
        nota: 'Paga solo al pago móvil que te muestra la app. Divoox nunca te pide pagar a otra cuenta.',
      },
      {
        id: 'points-to-measure',
        titulo: 'Puntos por medir: confirma un lugar con «Estoy aquí»',
        resumen:
          'Si el equipo de Divoox te pide confirmar lugares en la calle, te aparecen en «Puntos por medir». Vas a cada uno, en el punto exacto tocas «Estoy aquí» y tomas tres fotos del lugar con la cámara. El equipo revisa cada medición antes de cambiar el mapa.',
        explicacion: [
          'Cuando el equipo te asigna lugares para medir, te llega un aviso y en Driver, en tu Perfil, aparece «Puntos por medir» con cuántos te faltan. Solo lo ve quien fue asignado.',
          'Toca un lugar y verás el mapa con tu ubicación y el punto que tiene guardado ahora. Ve hasta el sitio exacto donde se deja al pasajero: la entrada, la parada o el letrero que usa la gente.',
          '«Estoy aquí» solo se activa cuando estás a 300 metros o menos del punto. Más lejos, el botón queda gris y te dice cuánto te falta, por ejemplo «Acércate al punto (faltan 420 m)».',
          'Ya cerca, el botón necesita que tu GPS tenga 15 metros de precisión o menos. Si todavía no, queda gris con «Esperando precisión» y la precisión de ahora: espera unos segundos al aire libre, lejos de techos y edificios altos.',
          'Al tocar «Estoy aquí» se guardan tu ubicación, la precisión y la hora. Enseguida tomas las tres fotos del lugar, que son obligatorias: la entrada o fachada, el letrero o algo reconocible, y la vista desde la calle. Se toman con la cámara en ese momento (no desde la galería) y cada una guarda dónde y cuándo la tomaste.',
          'En las fotos sale solo el lugar: evita caras de personas y placas de carros. Si una no quedó bien, toca «Tomar otra».',
          'Con las tres fotos, la pantalla dice «Medición y tres fotos enviadas». Sin las tres, el equipo no puede aprobarla y en tu lista el lugar dice «Faltan fotos» hasta que las tomes.',
          'Tu medición no cambia el mapa sola: el equipo la revisa y la aprueba. Al aprobarla, tus fotos se ven en la app de clientes y en Driver como «Así se ve el lugar», para que pasajeros y conductores reconozcan el punto. Si te piden medirlo otra vez, el lugar dice «Medir otra vez» con el motivo.',
        ],
        capturas: [
          {
            src: '/docs/puntos-por-medir-lista-es.webp',
            alt: 'Puntos por medir en Divoox Driver: una tarea con sus lugares y el estado de cada uno, Por medir, Enviada o Aprobada.',
            pie: 'Tus lugares por medir y cómo va cada uno. Los lugares de la imagen son de ejemplo.',
          },
          {
            src: '/docs/estoy-aqui-lejos-es.webp',
            alt: 'Pantalla de un lugar con el mapa y el botón gris «Acércate al punto (faltan 420 m)»: Estoy aquí se activa a 300 metros o menos.',
            pie: 'Lejos del punto, el botón queda gris y te dice cuánto falta.',
          },
          {
            src: '/docs/estoy-aqui-esperar-es.webp',
            alt: 'Pantalla de un lugar con el aviso de precisión y el botón gris «Esperando precisión (40 m)».',
            pie: 'Cerca, pero con poca precisión: espera unos segundos al aire libre.',
          },
          {
            src: '/docs/estoy-aqui-listo-es.webp',
            alt: 'Pantalla de un lugar con la precisión en verde y el botón Estoy aquí.',
            pie: 'A 300 m o menos y con 15 m de precisión aparece «Estoy aquí».',
          },
          {
            src: '/docs/estoy-aqui-fotos-es.webp',
            alt: 'Las tres fotos del lugar: entrada o fachada ya lista, y letrero o algo reconocible y vista desde la calle con el botón Tomar foto.',
            pie: 'Las tres fotos son obligatorias y se toman con la cámara.',
          },
          {
            src: '/docs/estoy-aqui-enviada-es.webp',
            alt: 'Mensaje en verde: Medición y tres fotos enviadas. El equipo la revisa antes de cambiar el mapa.',
            pie: 'Con las tres fotos, la medición queda enviada.',
          },
        ],
        preguntas: [
          '¿Qué es «Puntos por medir»?',
          '¿Por qué no me sale el botón «Estoy aquí»?',
          '¿Por qué el botón «Estoy aquí» está gris?',
          '¿Tengo que tomar las tres fotos?',
          '¿Mi medición cambia el mapa al momento?',
        ],
        pasos: [
          'Abre Perfil → «Puntos por medir».',
          'Toca el lugar y ve hasta el punto exacto donde se deja al pasajero.',
          'A 300 m o menos, espera a que la precisión llegue a 15 m o menos y toca «Estoy aquí».',
          'Toma las tres fotos con «Tomar foto»: entrada o fachada, letrero o algo reconocible, y vista desde la calle. Sin caras ni placas.',
          'Cuando diga «Medición y tres fotos enviadas», toca «Volver a la lista» y sigue con el próximo.',
        ],
        nota: 'Solo ves los lugares que el equipo te asignó. Cada medición la revisa el equipo antes de cambiar el mapa, y solo se aprueba con sus tres fotos.',
      },
      {
        id: 'goal-bonuses-and-high-demand',
        titulo: 'Metas con bono y avisos de mucha demanda',
        resumen:
          'En Ganancias ves las metas con bono de tu ciudad y cuánto te falta. Al cumplir una, el bono entra solo a tu saldo. Y si tu zona necesita conductores, te avisamos para que te conectes.',
        explicacion: [
          'Abre Ganancias en Divoox Driver. Si tu ciudad tiene metas con bono, salen arriba: el nombre de la meta, el bono, una barra con tu avance, cuántos viajes o entregas te faltan y hasta cuándo vale.',
          'Cuentan los viajes y entregas terminados dentro de las fechas de la meta y de los servicios que dice la meta.',
          'Al cumplirla, el bono entra solo a tu saldo de Divoox, sin hacer nada más, y te llega un aviso en la app y por WhatsApp. Cada meta se cobra una sola vez.',
          'Cada meta tiene un presupuesto. Si se reparte completo antes de que la cumplas, la meta lo dice en su tarjeta: nunca se promete un bono que ya no hay.',
          'Avisos de mucha demanda: cuando en tu ciudad hay clientes pidiendo y faltan conductores conectados (dos o más pedidos se quedan sin conductor en 20 minutos, o uno lleva más de 4 minutos buscando), Divoox llama a los conductores aprobados de ese vehículo que están desconectados, primero a los más cerca. El aviso dice lo que pasa de verdad, por ejemplo «Hay 3 clientes pidiendo carro cerca de ti en tu ciudad. Conéctate ahora.». Al tocarlo, Divoox Driver se abre en el inicio, listo para que deslices y te conectes.',
          'Para no molestarte: te llega como mucho una vez cada 2 horas y 3 veces al día, nunca entre las 11 de la noche y las 6 de la mañana (hora de tu ciudad), y nunca si estás en pausa o no tienes saldo para la comisión. Para no recibirlos, abre tu perfil y toca «Avisos de mucha demanda».',
          'Gerentes de Zona: cada vez que en tu ciudad faltan conductores, te llega el aviso a tu celular («Faltan carros en tu ciudad: 3 pedidos sin conductor; llamamos a 18 conductores») y en el inicio de tu panel ves cada llamado con cuántos se conectaron en 15 minutos y cuántos pedidos se salvaron.',
          'Un cliente espera cerca de ti: si un pasajero pide un viaje y no hay ningún conductor conectado cerca, Camila, del equipo Divoox, les avisa a los conductores desconectados más cercanos a la recogida, de cinco en cinco, con un mensaje como «Camila de Divoox: hay un cliente esperando un viaje cerca de ti, a unos 2 km. Abre Divoox Driver y conéctate para recibirlo.». Te llega en la app; si no tienes los avisos de Divoox Driver activados, por WhatsApp. Solo te avisamos si podrías recibir ese viaje (tu vehículo aprobado, tu saldo para la comisión y tu ciudad), y como mucho una vez cada 15 minutos. El mismo interruptor «Avisos de mucha demanda» los apaga.',
        ],
        capturas: [
          {
            src: '/docs/driver-metas-bono-es.webp',
            alt: 'Ganancias en Divoox Driver con la tarjeta «Metas con bono»: el nombre de la meta, el bono, la barra de avance y cuántos viajes faltan.',
            pie: 'Tus metas con bono y tu avance. La meta de la imagen es de ejemplo.',
          },
          {
            src: '/docs/driver-avisos-demanda-es.webp',
            alt: 'El perfil de Divoox Driver con la fila «Avisos de mucha demanda» encendida.',
            pie: 'Aquí enciendes o apagas los avisos de mucha demanda.',
          },
          {
            src: '/docs/recorrido-llamado-aviso-es.webp',
            alt: 'El aviso de Divoox Driver en el celular: «Te necesitan en Ciudad Ejemplo. Hay 3 clientes pidiendo carro cerca de ti en Ciudad Ejemplo. Conéctate ahora.»',
            pie: 'El aviso dice cuántos clientes están pidiendo. Al tocarlo, deslizas y te conectas.',
          },
          {
            src: '/docs/recorrido-llamado-gerente-es.webp',
            alt: 'El inicio del panel del Gerente de Zona con la tarjeta «Llamados a conductores»: faltan carros, 3 pedidos sin conductor, llamamos a 18 conductores, cuántos se conectaron y cuántos pedidos se salvaron.',
            pie: 'El Gerente de Zona ve cada llamado de su ciudad y su resultado.',
          },
        ],
        preguntas: [
          '¿Cómo gano un bono por meta?',
          '¿Cuándo me pagan el bono de una meta?',
          '¿Cómo dejo de recibir los avisos de mucha demanda?',
          '¿Por qué me avisan que hay un cliente esperando cerca de mí?',
          '¿Cada cuánto me llega el aviso de que me necesitan?',
        ],
        pasos: [
          'Abre Ganancias: tus metas con bono están arriba.',
          'Completa los viajes o entregas que pide la meta antes de que termine.',
          'El bono entra solo a tu saldo y te llega el aviso.',
        ],
      },
      {
        id: 'invite-drivers-and-teams',
        titulo: 'Invita conductores y arma tu equipo: gana saldo por cada uno',
        resumen:
          'Con tu código o tu enlace invitas a otros conductores. Cuando tu invitado completa sus primeras carreras, ganas saldo. Si eres Gerente de Zona, tu equipo queda unido a ti y ves cuántos están registrados, aprobados y activos.',
        explicacion: [
          'Abre Cuenta → «Mi equipo e invitaciones». Ahí está tu código, tu QR y el botón «Compartir mi enlace» para mandarlo por WhatsApp.',
          'Tu invitado abre el enlace, baja Divoox Driver y escribe tu código en «Código de invitación» al crear su cuenta. Si se le olvidó, lo escribe después en «Mi equipo e invitaciones» → «¿Te invitaron?», antes de su primera carrera.',
          'Ganas saldo cuando tu invitado completa las carreras que pide el programa de tu ciudad dentro del plazo (por ejemplo, 1 dólar de saldo después de 10 carreras en 30 días). El saldo entra solo y te sirve para tus comisiones.',
          'Tu invitado recibe el regalo de arranque de su ciudad, si está encendido.',
          'Las carreras que tú le pidas a tu invitado (o él a ti) no cuentan, nadie puede invitarse a sí mismo con otra cuenta o el mismo teléfono, y hay un máximo de premios por persona al mes.',
          'Gerentes de Zona: el equipo de Divoox crea tu equipo con tu nombre y tu ciudad. Quien se registra con el código de tu equipo aparece en «Mi equipo» desde ese momento y te llega un aviso. Nadie tiene que aceptarlo: es de tu equipo al instante. Como Gerente, en Divoox Driver tienes «Mi equipo» arriba de todo en Cuenta y también en Inicio, de un toque.',
          'Arriba ves tres números: cuántos están listos para trabajar, cuántos tienen pasos pendientes y cuántos están conectados ahora. Debajo está tu gente en una sola lista: primero quien tiene algo pendiente y después quien ya puede trabajar.',
          'Cada persona lleva un chulito verde («Listo para trabajar») o una X roja («Le faltan 2 cosas»), y un bombillo: verde si está conectada ahora y gris si no, con cuándo se conectó por última vez («Desconectado · hace 2 h»).',
          'Cada persona lleva su vehículo (carro o moto, con su placa) y su número con los botones Llamar y WhatsApp a un toque. Toca a una persona para abrir su ficha: lo que tiene que hacer, dónde se hace en la app, la frase para decírselo y lo que está revisando Divoox.',
          'Cuando te piden un carro o una moto: arriba de la lista tienes los filtros Todos, Conectados ahora, Carros y Motos, y un buscador por nombre o placa. El mapa muestra a tu gente conectada ahora en tu ciudad; toca a una persona para ver su nombre, su vehículo y su número. De quien está en un viaje solo ves «en viaje», y de quien está desconectado nunca ves dónde está.',
          'A quien está desconectado puedes tocarle «Pedirle que se conecte»: le llega un aviso, «Hay una carrera esperando cerca de ti». Para que no se vuelva molesto, a la misma persona se le puede pedir una vez cada 30 minutos.',
          'Si eres el Gerente oficial de tu ciudad, también ves a los clientes que llegaron a Divoox sin código en tu ciudad: si ya confirmaron su celular y si ya hicieron su primer viaje, para que les ayudes a empezar.',
          'Solo ves a tu propio equipo, y nunca sus documentos ni sus fotos. Cada miembro ve, arriba de su pantalla, a qué equipo pertenece y quién es su Gerente de Zona.',
        ],
        capturas: [
          {
            src: '/docs/invitar-mi-equipo-es.webp',
            alt: 'Mi equipo en Divoox Driver: arriba los listos, los que tienen pendientes y los conectados; debajo cada persona con su chulito verde o su X roja, su bombillo de conexión y la ficha abierta con lo que le falta y los botones Llamar y WhatsApp.',
            pie: 'Tu gente en una sola lista, primero quien tiene algo pendiente. Los nombres de la imagen son de ejemplo.',
          },
          {
            src: '/docs/mi-equipo-mapa-es.webp',
            alt: 'El mapa de Mi equipo en Divoox Driver con la gente conectada ahora, cada una con su punto verde, y debajo la lista con el vehículo, la placa y los botones Llamar y WhatsApp.',
            pie: 'Tu gente conectada ahora, en el mapa de tu ciudad. Los nombres y las placas de la imagen son de ejemplo.',
          },
          {
            src: '/docs/mi-equipo-filtros-es.webp',
            alt: 'Los filtros Todos, Conectados ahora, Carros y Motos, el buscador por nombre o placa y el botón Pedirle que se conecte de quien está desconectado.',
            pie: 'Con un toque ves solo los carros o solo las motos. Los datos de la imagen son de ejemplo.',
          },
          {
            src: '/docs/mi-equipo-clientes-es.webp',
            alt: 'Clientes de tu ciudad en Mi equipo de Divoox Driver: cada cliente que llegó sin código con su nombre, si confirmó su celular y si ya hizo su primer viaje.',
            pie: 'Solo el Gerente oficial de la ciudad ve a estos clientes, para ayudarles a empezar. Los nombres de la imagen son de ejemplo.',
          },
          {
            src: '/docs/invitar-enlace-es.webp',
            alt: 'Página del enlace de invitación: quién te invitó, a qué equipo, el código y los botones para crear la cuenta de conductor en la web o bajar Divoox Driver.',
            pie: 'Lo que ve tu invitado al abrir tu enlace. Los datos de la imagen son de ejemplo.',
          },
        ],
        preguntas: [
          '¿Cómo invito a otros conductores?',
          '¿Cuándo gano el saldo por invitar?',
          '¿Cómo veo a los conductores de mi equipo?',
          '¿Cómo sé qué le falta a cada persona de mi equipo?',
          '¿Cómo sé quién de mi equipo está conectado?',
          '¿Dónde está «Mi equipo» en Divoox Driver?',
          '¿Cómo encuentro a alguien de mi equipo que tenga carro?',
          '¿Cómo le pido a alguien de mi equipo que se conecte?',
        ],
        pasos: [
          'Abre Cuenta → «Mi equipo e invitaciones».',
          'Toca «Compartir mi enlace» o muestra tu QR.',
          'Tu invitado escribe tu código al crear su cuenta.',
          'Cuando complete sus carreras, el saldo entra solo.',
        ],
      },
      {
        id: 'invite-your-riders',
        titulo: 'Invita a tus clientes: gana con cada viaje de los pasajeros que traes',
        resumen:
          'Pásale tu enlace o tu código QR al pasajero que llevas. Cuando baja Divoox con tu código, ganas el 50 % de la comisión de Divoox en cada viaje que pague, como saldo de Divoox Driver. Sin tope.',
        explicacion: [
          'Abre Cuenta → «Invita a tus clientes». Ahí están tu código, tu QR y los botones «Compartir por WhatsApp» y «Compartir de otra forma». Aparece cuando tu ciudad tiene el programa encendido.',
          'Tu pasajero escanea el QR o abre tu enlace, baja la app Divoox y crea su cuenta con tu código ya puesto (o lo escribe en «Código de invitación»). Desde ese momento queda unido a ti.',
          'Ganas en cada viaje PAGADO de ese cliente, también cuando el viaje te toca a ti. La pantalla dice el porcentaje de tu ciudad. Por ejemplo, en un viaje en El Vigía donde Divoox cobra 0,12 USD de comisión, con el 50 % ganas 0,06 USD. Mientras más clientes traes, más ganas: no hay tope.',
          'Lo ganado se junta y entra a tu saldo de Divoox Driver cada vez que llega al mínimo de tu ciudad. Te sirve para pagar tus comisiones; no se retira en efectivo.',
          'En la misma pantalla ves cuántos clientes trajiste, cuántos ya viajaron, cuántos viajes pagaron, lo ganado en total, lo de este mes y lo que está por llegar a tu saldo.',
          'Cuenta solo el cliente NUEVO que se registra con tu código antes de su primer viaje. No cuenta tu propia cuenta, ni una cuenta en tu mismo celular, ni los viajes que se pagan con un regalo en vez de dinero.',
          'Términos del programa: cada cliente cuenta durante 6 meses desde el día en que se registra con tu código. El porcentaje y el mínimo para acreditar los fija Divoox en cada ciudad y pueden cambiar; lo ya ganado no se pierde. Divoox revisa los viajes y puede dejar sin efecto lo que no sea un viaje real.',
        ],
        capturas: [
          {
            src: '/docs/invita-clientes-es.webp',
            alt: 'Invita a tus clientes en Divoox Driver: lo que ganas por cada viaje, tu código con su QR y los botones Compartir por WhatsApp y Compartir de otra forma.',
            pie: 'Tu código y tu QR para el pasajero. El código de la imagen es de ejemplo.',
          },
          {
            src: '/docs/invita-clientes-ganado-es.webp',
            alt: 'Las cifras de Invita a tus clientes: clientes que trajiste, ya viajaron, viajes pagados, ganado en total, este mes y por llegar a tu saldo, y debajo cómo cuenta.',
            pie: 'Cuántos clientes trajiste y cuánto llevas ganado. Las cifras de la imagen son de ejemplo.',
          },
        ],
        preguntas: [
          '¿Cómo invito a mis pasajeros a Divoox?',
          '¿Cuánto gano por los clientes que traigo?',
          '¿Dónde veo cuánto llevo ganado con mis clientes?',
          '¿Puedo sacar en efectivo lo que gano con mis clientes?',
        ],
        pasos: [
          'Abre Cuenta → «Invita a tus clientes».',
          'Muéstrale tu QR al pasajero o toca «Compartir por WhatsApp».',
          'Tu pasajero baja Divoox y crea su cuenta con tu código.',
          'En cada viaje que pague, ganas tu parte; entra sola a tu saldo.',
        ],
      },
      {
        id: 'your-zone-manager',
        titulo: 'Tu Gerente de Zona: llámalo, únete al grupo del equipo y recarga tu saldo con él',
        resumen:
          'En Divoox Driver ves a tu Gerente de Zona desde que te registras: su nombre, Llamar y WhatsApp, el grupo de WhatsApp de tu equipo, dónde comprar saldo con su horario y cómo pagarle. Donde no hay Gerente, te atiende Soporte Divoox.',
        explicacion: [
          'Tu Gerente de Zona es la persona de Divoox en tu ciudad: te ayuda a empezar, organiza a tu equipo y te vende saldo. Lo ves en Cuenta → «Mi equipo e invitaciones», arriba de todo, siempre.',
          'Los primeros días, la tarjeta de tu Gerente también sale arriba en el Inicio, con Llamar y WhatsApp a un toque. «Ver todo en Mi equipo» abre el resto.',
          '«Unirme al grupo de WhatsApp del equipo» te lleva al grupo de los conductores de tu ciudad. Ese botón solo lo ven los conductores de la ciudad del Gerente: si te mudas de ciudad, sigues viendo a tu Gerente, pero no el grupo.',
          '«Dónde comprar saldo» muestra la dirección o el punto de referencia de tu Gerente, su horario y el botón «Cómo llegar», que abre tu app de mapas.',
          'En Venezuela ves el pago móvil de tu Gerente: banco, teléfono y cédula o RIF, cada uno con su botón «Copiar» para pegarlo en la app de tu banco. Le pagas y el saldo te llega al instante.',
          'En los países sin pago móvil ves cómo le pagas en persona en su punto de venta: efectivo, tarjeta o transferencia, según lo que acepte.',
          'Si tu ciudad todavía no tiene Gerente de Zona, ves a Soporte Divoox: «Escribir a Soporte», las guías de ayuda y «Recargar saldo» en la app con las formas de pago de tu país. Nunca te queda una tarjeta vacía.',
          'La primera vez, Divoox Driver te pregunta si tu Gerente puede ver dónde estás. Toca «Permitir» o «Ahora no». Si lo permites, te ve en su mapa solo mientras estás conectado y sin viaje, para pasarte carreras de sus clientes. Desconectado no se comparte.',
          'Puedes cambiarlo cuando quieras en «Mi equipo», con «Mi Gerente ve mi ubicación». Si dices que no, sigues trabajando igual. Como en todo equipo, tu Gerente ve tu nombre, tu teléfono, tu vehículo con su placa y si estás conectado o en viaje.',
        ],
        capturas: [
          {
            src: '/docs/tu-gerente-inicio-es.webp',
            alt: 'Inicio de Divoox Driver con la tarjeta Tu Gerente de Zona arriba: las iniciales, el nombre, los botones Llamar y WhatsApp y el enlace Ver todo en Mi equipo.',
            pie: 'Los primeros días, tu Gerente sale arriba en el Inicio. Los datos de la imagen son de ejemplo.',
          },
          {
            src: '/docs/tu-gerente-mi-equipo-es.webp',
            alt: 'Mi equipo en Divoox Driver: la tarjeta de tu Gerente de Zona con Llamar y WhatsApp, el botón para unirte al grupo de WhatsApp del equipo y Dónde comprar saldo con la dirección, el horario y Cómo llegar.',
            pie: 'Siempre en Cuenta → Mi equipo: tu Gerente, el grupo del equipo y dónde comprar saldo.',
          },
          {
            src: '/docs/tu-gerente-pago-es.webp',
            alt: 'El pago móvil del Gerente en Divoox Driver: banco, teléfono y cédula o RIF, cada uno con su botón Copiar, y la confirmación de lo copiado.',
            pie: 'Cada dato del pago móvil con su botón «Copiar», para pegarlo en la app de tu banco.',
          },
          {
            src: '/docs/tu-gerente-soporte-es.webp',
            alt: 'Mi equipo en una ciudad sin Gerente de Zona: Soporte Divoox con Escribir a Soporte y Ver guías de ayuda, y Tu saldo con Recargar saldo.',
            pie: 'Sin Gerente en tu ciudad, te atiende Soporte Divoox.',
          },
          {
            src: '/docs/permiso-gerente-pregunta-es.webp',
            alt: 'La pregunta en Divoox Driver para permitir que el Gerente de Zona vea la ubicación, con los botones Permitir y Ahora no.',
            pie: 'Decides tú: «Permitir» o «Ahora no». Los datos de la imagen son de ejemplo.',
          },
          {
            src: '/docs/permiso-gerente-interruptor-es.webp',
            alt: 'El interruptor Mi Gerente ve mi ubicación en Mi equipo de Divoox Driver.',
            pie: 'Lo enciendes y lo apagas cuando quieras. Los datos de la imagen son de ejemplo.',
          },
        ],
        preguntas: [
          '¿Quién es mi Gerente de Zona?',
          '¿Cómo llamo o escribo a mi Gerente de Zona?',
          '¿Cómo me uno al grupo de WhatsApp de mi equipo?',
          '¿Dónde compro saldo?',
          '¿Cuál es el pago móvil de mi Gerente?',
          '¿Qué hago si mi ciudad no tiene Gerente de Zona?',
        ],
        pasos: [
          'Abre Cuenta → «Mi equipo e invitaciones».',
          'Arriba está tu Gerente: toca Llamar o WhatsApp.',
          'Toca «Unirme al grupo de WhatsApp del equipo».',
          'Para recargar, ve a su punto de venta o págale por pago móvil con «Copiar».',
        ],
      },
      {
        id: 'zone-group',
        titulo: 'Grupo de tu zona: la bienvenida al registrarte en Divoox Driver',
        resumen:
          'Al terminar tu registro en Divoox Driver, te damos la bienvenida a Divoox en tu ciudad y te invitamos al grupo de WhatsApp de tu zona, donde el Gerente de Zona te explica cómo empezar. Después lo tienes siempre en Cuenta, en «Grupo de tu zona».',
        explicacion: [
          'Cuando terminas de crear tu cuenta, el Inicio te muestra una sola vez «Te damos la bienvenida a Divoox en» y el nombre de tu ciudad. Te cuenta que Divoox está abriendo en tu ciudad y sumando conductores a su equipo.',
          'Toca «Entrar al grupo»: se abre WhatsApp con el grupo de tu zona. Ahí el Gerente de Zona explica cómo empezar a recibir viajes, qué papeles subir y dónde comprar saldo.',
          'Si prefieres entrar después, toca «Ahora no». La ventana no vuelve a salir, ni en tu teléfono ni en otro.',
          'El grupo queda siempre a mano: abre Cuenta y toca «Grupo de tu zona», arriba de todo.',
          'La ventana solo sale si tu zona tiene su grupo de WhatsApp. Si tu ciudad todavía no lo tiene, no ves nada: te atiende tu Gerente de Zona o Soporte Divoox desde «Mi equipo».',
        ],
        capturas: [
          {
            src: '/docs/bienvenida-grupo-driver-es.webp',
            alt: 'La bienvenida en Divoox Driver al terminar el registro: el ícono de WhatsApp, «Te damos la bienvenida a Divoox en Ciudad Ejemplo», el texto que invita al grupo de la zona y los botones «Entrar al grupo» y «Ahora no».',
            pie: 'Sale una sola vez, al terminar tu registro. Los datos de la imagen son de ejemplo.',
          },
          {
            src: '/docs/bienvenida-grupo-driver-cuenta-es.webp',
            alt: 'La pantalla Cuenta de Divoox Driver con «Grupo de tu zona» arriba de todo, con el ícono de WhatsApp y «Divoox en Ciudad Ejemplo, en WhatsApp».',
            pie: 'Siempre en Cuenta: «Grupo de tu zona».',
          },
        ],
        preguntas: [
          '¿Cómo entro al grupo de WhatsApp de mi zona?',
          '¿Dónde está el grupo de mi ciudad?',
          '¿Por qué no me salió la bienvenida del grupo?',
          '¿Cómo empiezo a trabajar con Divoox en mi ciudad?',
        ],
        pasos: [
          'Termina tu registro en Divoox Driver.',
          'En la bienvenida, toca «Entrar al grupo».',
          'En WhatsApp, únete al grupo y lee cómo empezar.',
          'Para volver al grupo: Cuenta → «Grupo de tu zona».',
        ],
      },
      {
        id: 'zone-manager-team-details',
        titulo:
          'Gerente de Zona: carga los datos para tu equipo (WhatsApp, grupo, dónde vendes saldo y pago)',
        resumen:
          'En tu panel, «Datos para mi equipo» guarda tu teléfono, tu WhatsApp, el enlace del grupo de tu equipo, dónde vendes saldo y cómo te pagan. Cada conductor de tu equipo lo ve en Divoox Driver desde que se registra.',
        explicacion: [
          'Entra a tu panel en divoox.com/panel con tu cuenta y abre «Datos para mi equipo». También llegas desde Divoox Driver: Cuenta → «Mi equipo» → «Editar datos para mi equipo».',
          'Llena tu teléfono para llamadas y tu WhatsApp. En «Grupo de WhatsApp de la zona», pega el enlace de invitación del grupo: solo se acepta un enlace de grupo, que empieza con chat.whatsapp.com. Si pegas el enlace de un chat, te lo dice al momento.',
          'Ese grupo es la bienvenida de tu zona: cada persona que se registra en tu ciudad, conductor o cliente, ve una sola vez «Te damos la bienvenida a Divoox en» tu ciudad, con el botón «Entrar al grupo». Ahí le explicas cómo empezar. Sin enlace, la bienvenida no sale.',
          'En «Dónde comprar saldo» escribe la dirección de tu punto de venta y elige una sugerencia, para que el mapa marque el punto exacto. Agrega tu horario.',
          'En Venezuela, llena tu pago móvil: elige tu banco de la lista y escribe el teléfono y la cédula o el RIF. En los demás países, marca lo que aceptas en persona: efectivo, tarjeta o transferencia.',
          'Lo que escribes se guarda solo mientras escribes, por si se cierra la página. A la derecha ves, en vivo, cómo lo ve tu equipo en Divoox Driver. Cuando esté listo, toca «Guardar y publicar».',
          'El grupo de WhatsApp solo lo ven los conductores de tu ciudad. Si a un Gerente le faltan datos, le llega una sola vez el aviso «Completa los datos para tu equipo», con el botón que abre esta pantalla.',
        ],
        capturas: [
          {
            src: '/docs/tu-gerente-panel-es.webp',
            alt: 'Datos para mi equipo en el panel del Gerente de Zona: contacto, enlace del grupo de WhatsApp validado, dónde comprar saldo, pago móvil y, a la derecha, la vista previa de cómo lo ve el equipo en Divoox Driver.',
            pie: 'A la izquierda tus datos; a la derecha, en vivo, cómo los ve tu equipo. Los datos de la imagen son de ejemplo.',
          },
          {
            src: '/docs/bienvenida-grupo-driver-es.webp',
            alt: 'La bienvenida que ve quien se registra en tu zona: «Te damos la bienvenida a Divoox en Ciudad Ejemplo» con los botones «Entrar al grupo» y «Ahora no».',
            pie: 'Así invita la bienvenida a tu grupo de la zona. Los datos de la imagen son de ejemplo.',
          },
          {
            src: '/docs/tu-gerente-mi-equipo-es.webp',
            alt: 'Lo que ve cada conductor del equipo en Divoox Driver: la tarjeta del Gerente con Llamar y WhatsApp, el grupo del equipo y dónde comprar saldo.',
            pie: 'Así lo ve cada conductor de tu equipo al publicar.',
          },
        ],
        preguntas: [
          '¿Cómo pongo mi WhatsApp y el grupo para mi equipo?',
          '¿Dónde cargo mi pago móvil para que me paguen el saldo?',
          '¿Por qué no me acepta el enlace del grupo?',
          '¿Cómo ve mi equipo mis datos?',
        ],
        pasos: [
          'Abre tu panel → «Datos para mi equipo».',
          'Llena tu teléfono, tu WhatsApp y pega el enlace del grupo.',
          'Escribe tu punto de venta, tu horario y cómo te pagan.',
          'Revisa la vista previa y toca «Guardar y publicar».',
        ],
      },
      {
        id: 'driver-balance',
        titulo:
          'Tu saldo en Divoox Driver: cómo funciona, cómo recargar y qué se descuenta por carrera',
        resumen:
          'En las ciudades donde el pasajero te paga todo en mano, la comisión de Divoox sale de un saldo que recargas por adelantado. Sin saldo no recibes carreras. Aquí te contamos cómo funciona y cómo recargarlo.',
        explicacion: [
          'Tienes dos billeteras. Tu «saldo» es el dinero que recargas para pagar la comisión de Divoox. Tus «ganancias» son lo que Divoox te debe, por ejemplo lo que cubren los regalos de tus pasajeros.',
          'El pasajero te paga la carrera completa en mano, en efectivo o por pago móvil. Divoox no toca ese dinero.',
          'Lo que cobras en mano se suma a tu total de hoy, de la semana y del mes en Ganancias, en dólares y con lo que recibiste en bolívares. Debajo ves cada carrera cobrada en mano.',
          'Para recibir pagos móviles, carga tus datos en Ganancias, «Dónde te pagan los pasajeros»: banco, titular, teléfono y cédula. El pasajero los ve cuando elige pago móvil.',
          'Al aceptar una carrera, la comisión de Divoox se aparta de tu saldo. Al terminar, se descuenta. Si la carrera se cancela, no se hace o la sueltas, lo apartado vuelve a tu saldo entero. Nunca se cobra dos veces.',
          'La comisión es un porcentaje del precio de la carrera. Por ejemplo, con una comisión del 10 %, en una carrera de 2,00 dólares se descuentan 0,20. En Ganancias, «Saldo para comisiones», ves cuánto tienes y para cuántas carreras te alcanza.',
          'Sin saldo para la comisión no te llegan carreras. Cuando te queda poco, la app te avisa.',
          'Tu saldo para comisiones está a la vista en el inicio de Divoox Driver: en verde cuando te alcanza y en rojo, con el aviso, cuando se está acabando. Tócalo para ir a Ganancias y recargar.',
          'Para recargar: compra un código en un punto de venta autorizado y canjéalo en Ganancias, «Saldo para comisiones». También puedes pagarle al equipo de Divoox de tu ciudad por pago móvil: el equipo te carga el saldo y lo ves en «Cargas y regalos de saldo».',
          'Al registrarte, Divoox puede darte un regalo de arranque: saldo para tus primeras carreras. Te llega solo, una sola vez, cuando tu cuenta queda lista para trabajar, y lo ves en tu saldo con la fecha en que vence. El regalo se usa primero; si no lo usas antes de esa fecha, lo que quede sin usar se retira. Tu propio dinero nunca se toca.',
          'Si tu pasajero usó un regalo de Divoox, te paga menos en mano y Divoox te paga la diferencia en tus ganancias.',
          'Usa tus ganancias como saldo y sigue trabajando sin comprar recarga. Cuando tienes ganancias, el inicio de Divoox Driver te lo dice en una tarjeta con el botón «Pasar a mi saldo». El mismo botón está en Ganancias y arriba de todo en la Billetera.',
          'Toca «Pasar a mi saldo». Elige «Pasar todo» o escribe cuánto quieres pasar, y confirma. Al instante ves «Tus $X ya están en tu saldo para trabajar», y tu saldo para comisiones sube.',
          'Es tu dinero: si prefieres retirarlo, «Retirar a mi banco» sigue en la Billetera, igual que siempre.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-moto-ve-driver-inicio-saldo-v2-es.webp',
            alt: 'Inicio de Divoox Driver con la tarjeta «Tu saldo para comisiones»: el saldo, para cuántas carreras alcanza y «Ver mi saldo».',
            pie: 'Tu saldo, siempre a la vista en el inicio.',
          },
          {
            src: '/docs/regalos-divoox-conductor-saldo-es.webp',
            alt: 'Ganancias en Divoox Driver con el saldo para comisiones, lo apartado, los regalos de pasajeros por cobrar con el botón «Pasar a mi saldo» y las cargas de saldo.',
            pie: 'Tu saldo, lo apartado, los regalos por cobrar y tus cargas de saldo.',
          },
          {
            src: '/docs/ganancias-a-saldo-inicio-es.webp',
            alt: 'Inicio de Divoox Driver con la tarjeta «Tienes $25,00 en ganancias», el texto «Usa tus $25,00 como saldo y sigue trabajando sin comprar recarga» y el botón verde «Pasar a mi saldo».',
            pie: 'Con ganancias, el inicio te ofrece usarlas como saldo. Los datos de la imagen son de ejemplo.',
          },
          {
            src: '/docs/ganancias-a-saldo-monto-es.webp',
            alt: 'Billetera de Divoox Driver con «¿Cuánto pasas a tu saldo?», el monto, «Pasar todo» y el botón verde para confirmar.',
            pie: 'Pasa todo o el monto que quieras, y confirma.',
          },
          {
            src: '/docs/ganancias-a-saldo-listo-es.webp',
            alt: 'Billetera de Divoox Driver con el aviso en verde «Tus $25,00 ya están en tu saldo para trabajar».',
            pie: 'Listo: tus ganancias ya son saldo para trabajar.',
          },
          {
            src: '/docs/regalos-divoox-conductor-viaje-es.webp',
            alt: 'Carrera en Divoox Driver con «Cobra en efectivo» y lo que paga Divoox por el regalo del pasajero.',
            pie: 'En cada carrera ves cuánto cobras en mano.',
          },
        ],
        preguntas: [
          '¿Por qué no me llegan carreras?',
          '¿Cuánto me descuentan por carrera?',
          '¿Cómo recargo mi saldo?',
          '¿Puedo usar mis ganancias como saldo?',
        ],
        pasos: [
          'Mira tu saldo en el inicio de la app; tócalo para ver el detalle en Ganancias, «Saldo para comisiones».',
          'Si te queda poco, recarga con un código o pídele al equipo de tu ciudad que te cargue el saldo.',
          'Acepta la carrera: la comisión se aparta. Al terminar, se descuenta.',
          'Si tienes ganancias, toca «Pasar a mi saldo», elige «Pasar todo» o el monto, y confirma.',
        ],
      },
      {
        id: 'driver-credit',
        titulo:
          'Crédito de Divoox para tus comisiones: sigue trabajando aunque se te acabe el saldo',
        resumen:
          'Si tu saldo no alcanza para la comisión de una carrera, Divoox te la presta hasta el límite de tu ciudad. Tus ganancias la pagan primero y nunca se cobra el precio del viaje.',
        explicacion: [
          'Divoox solo te presta la comisión de la carrera, nunca el precio del viaje. El pasajero te sigue pagando todo a ti.',
          'Cuando aceptas una carrera, la comisión sale primero de tu saldo. Si no alcanza, sale de tus ganancias en la app, solas, sin que tengas que tocar nada. Lo que todavía falte, Divoox te lo presta.',
          'Cada ciudad tiene su límite de crédito. Mientras no lo pases, sigues tomando carreras aunque tu saldo quede en negativo.',
          'Con deuda, arriba en el inicio ves cuánto le debes a Divoox y cuánto crédito te queda. Si tienes ganancias, toca «Pagar con mis ganancias» y la deuda baja al momento. También puedes tocar «Recargar».',
          'Cada ganancia nueva paga primero tu deuda. Así se va saldando sola mientras trabajas.',
          'Si llegas al límite, la app te lo dice claro y no te llegan carreras nuevas hasta que bajes la deuda, con tus ganancias o con una recarga.',
          'El crédito no es dinero tuyo: no se retira ni se pasa a tu banco.',
          'No aplica si tienes un retiro en proceso, si tu cuenta está en revisión o si nunca tuviste saldo. Para empezar, recarga tu saldo o usa tu regalo de arranque.',
        ],
        capturas: [
          {
            src: '/docs/credito-debe-es.webp',
            alt: 'Inicio de Divoox Driver con el aviso «Le debes a Divoox», el crédito que queda y los botones «Pagar con mis ganancias» y «Recargar».',
            pie: 'Con deuda, ves cuánto debes y cuánto crédito te queda.',
          },
          {
            src: '/docs/credito-pagado-es.webp',
            alt: 'Aviso en Divoox Driver que confirma que la deuda se pagó con las ganancias.',
            pie: 'Un toque y tus ganancias pagan la deuda.',
          },
          {
            src: '/docs/credito-limite-es.webp',
            alt: 'Aviso en Divoox Driver «Llegaste al límite de tu crédito», con lo que se debe y el botón «Recargar».',
            pie: 'Al llegar al límite, la app te dice qué hacer para seguir.',
          },
        ],
        preguntas: [
          '¿Qué pasa si se me acaba el saldo?',
          '¿Divoox me presta el precio del viaje?',
          '¿Cómo pago lo que le debo a Divoox?',
          '¿Por qué no me llegan carreras si tengo crédito?',
        ],
        pasos: [
          'Acepta la carrera: la comisión sale de tu saldo, después de tus ganancias y al final del crédito.',
          'Mira en el inicio cuánto debes y cuánto crédito te queda.',
          'Toca «Pagar con mis ganancias» o «Recargar» para bajar la deuda.',
          'Si llegaste al límite, paga o recarga y vuelven a llegarte carreras.',
        ],
      },
      {
        id: 'zone-price-list',
        titulo: 'El tabulador de tu zona (Gerente de Zona)',
        resumen:
          'Si eres Gerente de Zona, guardas los precios fijos de tu ciudad en Divoox. Los precios razonables se aplican al momento en la app; los demás los revisa Divoox.',
        explicacion: [
          'El tabulador son los precios fijos de moto y de carro desde la salida de tu ciudad hasta cada sector. Lo encuentras en el panel web de Divoox, en «Tabulador de mi zona». Solo aparece si eres Gerente de Zona.',
          'Escribe el sector y elígelo de la lista: así queda su punto en el mapa. Elige Moto o Carro y escribe el precio. Toca «Guardar precio».',
          'Si el precio queda entre la mitad y el doble de lo que cobra la tarifa de tu ciudad por esa distancia, se aplica al momento y los pasajeros ya lo ven en la app. Si queda fuera de ese rango, Divoox lo revisa.',
          'Si el sector no tiene su punto en el mapa, queda «Por revisar» y no se cobra como precio fijo hasta que se ubique.',
          'Algunos precios pueden estar ya propuestos por Divoox. Si estás de acuerdo, toca «Confirmar» y queda como tuyo. Si no, guarda el tuyo: el precio nuevo reemplaza al anterior.',
          'Si usas la página de referencia del tabulador, toca «Guardar en Divoox»: se abre el panel con tus precios y los mandas con un toque.',
          'Encuesta a tu equipo: en la misma pantalla creas un enlace con TUS precios. Tu equipo lo abre y solo vota: de acuerdo o en desacuerdo con cada sector, y si no está de acuerdo dice cuánto cobraría. Nadie puede cambiar un precio desde ese enlace, así nadie sabotea la lista.',
          'Cuando ya votaron, en esa misma pantalla ves cuántos votaron a favor y en contra de cada sector, quiénes fueron y qué precio sugieren. Apruebas uno o todos y el precio queda cobrándose en la app al momento.',
        ],
        capturas: [
          {
            src: '/docs/tabulador-gerente-celular-es.webp',
            alt: 'Pantalla «Tabulador de mi zona» en el celular, con el sector, el servicio, el precio y el botón «Guardar precio».',
            pie: 'Escribes el sector, eliges el servicio y pones el precio.',
          },
          {
            src: '/docs/tabulador-gerente-escritorio-es.webp',
            alt: 'El tabulador en la computadora, con los precios vigentes de cada sector y tus últimos cambios con su estado.',
            pie: 'Ves los precios vigentes y en qué quedó cada cambio.',
          },
        ],
        preguntas: [
          '¿Cómo pongo los precios de mi ciudad?',
          '¿Por qué mi precio dice «Lo revisa Divoox»?',
          '¿Qué hago con los precios que propuso Divoox?',
        ],
        pasos: [
          'Entra al panel web de Divoox con tu cuenta y abre «Tabulador de mi zona».',
          'Escribe el sector y elígelo de la lista.',
          'Elige Moto o Carro, escribe el precio y toca «Guardar precio».',
          'Mira en «Tus últimos cambios» si se aplicó o si lo revisa Divoox.',
          'Para preguntarle a tu equipo: crea la encuesta, manda el enlace y, cuando voten, aprueba los precios.',
        ],
      },
      {
        id: 'cash-out-with-a-divoox-agent',
        titulo: 'Cobrar tus ganancias en efectivo con tu Gerente de Zona',
        resumen:
          'En las ciudades con Gerente de Zona puedes cobrar tus ganancias en efectivo. Pides un código en tu app, vas al Gerente de Zona, se lo muestras y te entrega el dinero.',
        explicacion: [
          'El Gerente de Zona es la persona de tu ciudad autorizada por Divoox para pagarte tus ganancias en efectivo y venderte saldo. Si tu ciudad ya tiene Gerente de Zona, en Ganancias ves la tarjeta «Cobrar en efectivo».',
          'Tú eliges cuánto cobrar. Hay un monto mínimo y un máximo por día, y la app te los dice. Si en tu ciudad se paga en dólares, se entregan dólares enteros y los centavos se quedan en tu billetera. Si se paga en bolívares, recibes el monto exacto a la tasa del día, que queda fija en el momento en que pides el código.',
          'Al pedir el código, ese dinero queda apartado de tus ganancias. El código tiene 6 números y también sale como QR. Vale por 24 horas y sirve una sola vez. Solo puedes tener un código vivo a la vez.',
          'En el local, muéstrale el código al Gerente de Zona y lleva tu documento de identidad. El Gerente de Zona ve tu nombre y tu foto, te entrega el efectivo y marca el pago. Te llega un aviso con el número de recibo.',
          'Si no vas, no pasa nada: cuando el código se vence, el dinero vuelve solo a tus ganancias. También puedes cancelarlo tú con «Cancelar el código».',
          'No le des tu código a nadie más ni lo mandes por mensaje. Quien tenga el código y se presente como tú podría cobrarlo. El Gerente de Zona nunca te pide tu contraseña.',
          '«Pasar a mi saldo» sigue ahí: si prefieres usar tus ganancias para tus comisiones, no necesitas ir al Gerente de Zona.',
        ],
        capturas: [
          {
            src: '/docs/agente-cobrar-tarjeta-es.webp',
            alt: 'Tarjeta «Cobrar en efectivo» en Ganancias de Divoox Driver, con las ganancias que se pueden cobrar y el botón «Cobrar en efectivo».',
            pie: 'En Ganancias ves cuánto puedes cobrar en efectivo.',
          },
          {
            src: '/docs/agente-cobrar-monto-es.webp',
            alt: 'Formulario para elegir el monto, con el mínimo y el máximo, la tasa del día y lo que se recibe en la mano.',
            pie: 'Eliges el monto y ves cuánto recibes en la mano.',
          },
          {
            src: '/docs/agente-cobrar-codigo-es.webp',
            alt: 'Código de cobro de ejemplo con su QR, el monto apartado, lo que se recibe en la mano, hasta cuándo vale y dónde cobrar.',
            pie: 'Tu código y su QR. El código de la imagen es de ejemplo.',
          },
          {
            src: '/docs/agente-cobrar-historial-es.webp',
            alt: 'La tarjeta «Cobrar en efectivo» con el cobro ya hecho en «Tus cobros en efectivo».',
            pie: 'Cada cobro queda en tu historial.',
          },
        ],
        preguntas: [
          '¿Cómo cobro mis ganancias en efectivo?',
          '¿Qué pasa si mi código se vence?',
          '¿Por qué no veo «Cobrar en efectivo»?',
        ],
        pasos: [
          'Abre Ganancias y toca «Cobrar en efectivo».',
          'Escribe el monto y toca «Pedir mi código».',
          'Ve al Gerente de Zona con tu documento de identidad y muéstrale el código.',
          'Recibe el efectivo. Te llega el aviso con el número de recibo.',
        ],
      },
      {
        id: 'withdraw-to-mobile-payment',
        titulo: 'Retirar tus ganancias a tu pago móvil',
        resumen:
          'En Venezuela retiras tus ganancias a tu pago móvil desde la billetera de Divoox Driver. El dinero queda apartado y tu Gerente de Zona te lo transfiere en un plazo de 24 a 72 horas.',
        explicacion: [
          'En Ganancias, en tu billetera, toca «Retirar a mi banco». Se abre el formulario de pago móvil: tu banco, tu cédula y tu celular. La primera vez los escribes; la próxima ya salen guardados.',
          'Escribe cuánto quieres retirar o toca «Todo». Ves el monto en dólares y lo que recibes en bolívares a la tasa del día. Hay un monto mínimo y un máximo, y la app te los dice.',
          'Toca «Retirar». La app te dice: «Tu Gerente de Zona te transferirá el dinero a ese pago móvil en un plazo de 24 a 72 horas». Ese dinero queda apartado de tus ganancias para que no se use en otra cosa.',
          'Mientras esperas, ves tu retiro «En proceso», con el monto congelado y tus datos. Puedes tener un solo retiro en camino a la vez.',
          'Cuando tu Gerente de Zona te paga, te llega el aviso «Tu retiro fue pagado». En tu historial el retiro sale como pagado, y con «Ver la captura» ves el comprobante de la transferencia.',
          'Revisa bien tus datos antes de tocar «Retirar»: tu Gerente transfiere a lo que escribiste. Si te equivocaste, escríbenos por Ayuda antes de que te paguen.',
          'Si prefieres el efectivo, toca «Prefiero cobrar en la oficina de mi Gerente»: pides un código y lo cobras en persona. Ese dinero también queda «En proceso» hasta que lo cobres. No hace falta ir a ninguna oficina para retirar a tu pago móvil.',
          'Solo se retiran tus ganancias: lo que ganaste en tus carreras, incluido lo que el pasajero pagó con su regalo. El bono de bienvenida y el saldo promocional son para usarlos en la app y no se retiran.',
        ],
        capturas: [
          {
            src: '/docs/retiro-pm-boton-es.webp',
            alt: 'La billetera de Divoox Driver con el saldo y el botón «Retirar a mi banco» para retirar al pago móvil.',
            pie: 'En tu billetera tocas «Retirar a mi banco».',
          },
          {
            src: '/docs/retiro-pm-formulario-es.webp',
            alt: 'El formulario de pago móvil con el banco, la cédula, el celular de ejemplo y el monto, con su equivalente en bolívares a la tasa del día.',
            pie: 'Tus datos de pago móvil quedan guardados para la próxima.',
          },
          {
            src: '/docs/retiro-pm-pendiente-es.webp',
            alt: 'La tarjeta «En proceso» con el monto apartado y el aviso de que el Gerente de Zona transfiere en un plazo de 24 a 72 horas.',
            pie: 'El dinero queda apartado hasta que tu Gerente te paga.',
          },
          {
            src: '/docs/retiro-pm-pagado-es.webp',
            alt: 'El historial de retiros con un retiro pagado y el botón «Ver la captura» del comprobante.',
            pie: 'Lo pagado sale en tu historial con su captura.',
          },
        ],
        preguntas: [
          '¿Cómo retiro mis ganancias a mi pago móvil?',
          '¿Cuánto tarda en llegar mi retiro?',
          '¿Cómo sé que mi retiro ya se pagó?',
        ],
        pasos: [
          'Abre Ganancias, entra a tu billetera y toca «Retirar a mi banco».',
          'Elige tu banco y escribe tu cédula, tu celular y el monto.',
          'Toca «Retirar». El dinero queda apartado.',
          'Espera el aviso «Tu retiro fue pagado» y mira la captura en tu historial.',
        ],
      },
      {
        id: 'top-up-with-a-divoox-agent',
        titulo: 'Recargar tu saldo en efectivo con tu Gerente de Zona',
        resumen:
          'Si tu ciudad tiene Gerente de Zona, puedes recargar tu saldo para comisiones pagando en efectivo en su local. El saldo te llega en el momento.',
        explicacion: [
          'Tu saldo es el dinero con el que pagas la comisión de Divoox en cada carrera. Sin saldo no recibes carreras. Con tu Gerente de Zona lo recargas en efectivo, sin transferencias ni códigos.',
          'Ve al local del Gerente de Zona y dile cuánto quieres recargar. El Gerente de Zona te busca por tu número de teléfono completo o por tu código de invitación (está en Perfil, «Mi equipo e invitaciones»).',
          'El Gerente de Zona comprueba tu nombre, tú le pagas en efectivo y él confirma. Si en tu ciudad se paga en bolívares, el Gerente de Zona te dice cuánto es a la tasa del día.',
          'El saldo entra a tu cuenta en el momento. Te llega un aviso con el número de recibo y la recarga aparece en Ganancias, en «Saldo para comisiones».',
          'Paga solo el monto que vas a recargar. El Gerente de Zona no te cobra nada extra por la recarga. Si alguien te pide más, escríbenos por Ayuda.',
          'En Ganancias, en tu billetera, «Gerentes de Zona cerca de ti» te muestra al Gerente de Zona de tu ciudad, del más cercano al más lejano, con su dirección, su horario y un botón para escribirles por WhatsApp antes de ir.',
          'Si el Gerente de Zona se equivocó, puede anular la recarga en sus primeros 10 minutos, siempre que no hayas usado ese saldo. Te llega un aviso y él te devuelve tu dinero en la mano.',
        ],
        capturas: [
          {
            src: '/docs/agente-recarga-recibo-es.webp',
            alt: 'Recibo «Saldo acreditado» en el panel del Gerente de Zona, con el monto, el número de recibo, el conductor de ejemplo y su saldo nuevo.',
            pie: 'El Gerente de Zona confirma y tu saldo se acredita en el momento.',
          },
          {
            src: '/docs/agente-recarga-saldo-es.webp',
            alt: '«Saldo para comisiones» en Ganancias de Divoox Driver, con la recarga hecha con tu Gerente de Zona.',
            pie: 'La recarga aparece en tu saldo para comisiones.',
          },
          {
            src: '/docs/agente-cerca-es.webp',
            alt: 'Tarjeta «Gerentes de Zona cerca de ti» en la billetera de Divoox Driver con un Gerente de Zona de ejemplo, su dirección, su horario y el botón de WhatsApp.',
            pie: 'El Gerente de Zona de tu ciudad, con su WhatsApp.',
          },
        ],
        preguntas: [
          '¿Cómo recargo mi saldo en efectivo?',
          '¿Cuánto tarda en llegar el saldo?',
          '¿El Gerente de Zona cobra algo por recargar?',
        ],
        pasos: [
          'Ve al local del Gerente de Zona de tu ciudad.',
          'Dale tu número de teléfono o tu código de invitación y dile cuánto recargas.',
          'Paga en efectivo. El Gerente de Zona confirma.',
          'Revisa el aviso en tu app: el saldo ya está.',
        ],
      },
      {
        id: 'divoox-gift-trips',
        titulo: 'Viajes con regalo de Divoox: cobras la diferencia y Divoox te paga el resto',
        resumen:
          'Cuando el pasajero trae un regalo de Divoox, cobras en mano solo la diferencia. Lo que cubre el regalo te lo paga Divoox: entra a tus ganancias al terminar el viaje.',
        explicacion: [
          'En la oferta verás «Con regalo de Divoox» y cuánto te paga Divoox. Lo que ganas es lo mismo que en cualquier viaje.',
          'Durante el viaje, arriba de la tarjeta verás «Cobra al pasajero» con el monto que te paga en mano, en cifra grande y en verde (en Venezuela, con los bolívares debajo). Justo debajo, aparte, «Divoox te paga» con lo que cubre el regalo.',
          'Al terminar, lo que pagó Divoox entra a tus ganancias. Divoox te lo paga por pago móvil, o lo pasas a tu saldo con un toque en Ganancias, «Pasar a mi saldo», para tus próximas comisiones.',
          'En los pedidos de comida es igual: el monto a cobrar ya descuenta el regalo y la app te dice cuánto te paga Divoox. Se acredita al cerrar el cobro.',
          'Para cuidar los regalos: no puedes tomar un viaje con regalo pedido desde tu propia cuenta o tu propio teléfono, y hay un máximo de viajes con regalo por día. Si llegas al máximo, el viaje pasa a otro conductor.',
          'Un viaje con regalo siempre empieza con el código que te dicta tu pasajero, también en las ciudades donde los demás viajes no lo piden.',
          'El regalo se acredita cuando el viaje se hace completo: recoges a tu pasajero, lo llevas y terminas en el destino, con la ubicación de tu teléfono encendida. Si Divoox no puede comprobar el recorrido, el viaje se termina igual y cobras en mano lo mismo, pero el regalo queda en revisión: en Ganancias verás «Divoox está revisando este regalo». Nuestro equipo lo revisa y te avisa. Mientras tanto ese monto no se puede cobrar ni pasar a tu saldo. No tienes que hacer nada.',
        ],
        capturas: [
          {
            src: '/docs/regalos-divoox-conductor-viaje-es.webp',
            alt: 'Pantalla de Divoox Driver con «Cobra al pasajero» en cifra grande y en verde y, aparte, «Divoox te paga» por el regalo del pasajero.',
            pie: 'Cobras en mano la diferencia; Divoox te paga el regalo.',
          },
          {
            src: '/docs/regalos-divoox-conductor-revision-es.webp',
            alt: 'Ganancias de Divoox Driver con la línea «Divoox está revisando este regalo», su monto y el texto que dice que el equipo lo revisa y avisa.',
            pie: 'Un regalo en revisión: lo ves en Ganancias y te avisamos el resultado.',
          },
        ],
        preguntas: [
          '¿Cuánto cobro si el pasajero tiene un regalo?',
          '¿Cuándo me paga Divoox el regalo?',
          '¿Por qué no pude tomar un viaje con regalo?',
          '¿Por qué dice «Divoox está revisando este regalo»?',
        ],
        pasos: [
          'Acepta la oferta: dice si trae regalo de Divoox.',
          'Al recoger, pídele el código a tu pasajero y escríbelo para empezar.',
          'Cobra en mano el monto que dice «Cobra en efectivo».',
          'Lleva a tu pasajero y termina el viaje en el destino: lo que cubrió el regalo entra a tus ganancias.',
        ],
      },
      {
        id: 'destination-mode',
        titulo: 'Modo destino: pedidos de camino a casa',
        resumen:
          'Pon tu destino —tu casa, por ejemplo— y Divoox Driver solo te ofrece pedidos cuya entrega te acerca. Lo puedes usar dos veces al día y se apaga solo cuando llegas.',
        capturas: [
          {
            src: '/docs/driver-modo-destino-es.webp',
            alt: 'Inicio de Divoox Driver con la tarjeta «Modo destino» debajo del mapa: la casilla «Tu destino», el botón «Ir hacia allá» y «Te quedan 2 usos hoy».',
            pie: 'Escribe tu destino, elígelo de la lista y toca «Ir hacia allá».',
          },
          {
            src: '/docs/driver-modo-destino-encendido-es.webp',
            alt: 'La tarjeta «Modo destino» encendida: «Solo pedidos hacia» la dirección elegida, el botón «Apagar» y «Te queda 1 uso hoy».',
            pie: 'Encendido, solo te llegan pedidos hacia tu destino. Lo apagas cuando quieras.',
          },
        ],
        preguntas: [
          '¿Cómo recibo pedidos de camino a mi casa?',
          '¿Cuántas veces al día puedo usar el modo destino?',
          '¿Cuándo se apaga el modo destino?',
        ],
        pasos: [
          'En Divoox Driver, en Inicio, busca la tarjeta «Modo destino».',
          'Escribe tu destino y elígelo de la lista de sugerencias, para que quede el punto exacto.',
          'Toca «Ir hacia allá». Desde ese momento solo te llegan ofertas cuya entrega te deja más cerca de tu destino.',
          'Cuando llegas, el modo se apaga solo. Si cambias de plan, toca «Apagar».',
        ],
        explicacion: [
          'Puedes encenderlo dos veces al día. El contador vuelve a cero a medianoche, hora de tu ciudad, y la tarjeta te dice cuántos usos te quedan.',
          'Cada vez que lo enciendes cuenta como un uso, aunque lo apagues antes de llegar.',
          'Con el modo encendido te pueden llegar menos ofertas, sobre todo si pocos pedidos van hacia donde vas.',
        ],
      },
      {
        id: 'heading-home',
        titulo: 'Voy de regreso: vuelve a tu ciudad con pasajero',
        resumen:
          'Después de un viaje largo que te deja lejos de tu ciudad, toca «Voy de regreso a tu ciudad» y Divoox Driver te ofrece primero los viajes que van hacia allá. Así no vuelves vacío. Lo que ganas por viaje no cambia.',
        capturas: [
          {
            src: '/docs/recorrido-driver-regreso-tarjeta-es.webp',
            alt: 'Inicio de Divoox Driver con la tarjeta «Regreso a tu ciudad»: a qué distancia estás de tu ciudad, el botón «Voy de regreso a» tu ciudad y los usos que te quedan hoy.',
            pie: 'Lejos de tu ciudad, aparece la tarjeta. Un toque y listo.',
          },
          {
            src: '/docs/recorrido-driver-regreso-encendido-es.webp',
            alt: 'La tarjeta encendida dice «Vas de regreso a» tu ciudad, explica que solo te llegan viajes hacia allá, la hora a la que se apaga como tarde y el botón «Apagar».',
            pie: 'Encendido, solo te llegan viajes hacia tu ciudad. Lo apagas cuando quieras.',
          },
          {
            src: '/docs/recorrido-driver-regreso-oferta-es.webp',
            alt: 'Una oferta de viaje en Divoox Driver mientras vas de regreso: lo que ganas, la distancia a la recogida y la ruta del pasajero, que va en el sentido de tu ciudad.',
            pie: 'El pasajero que va en tu sentido te llega primero.',
          },
        ],
        preguntas: [
          '¿Cómo vuelvo a mi ciudad con un pasajero después de un viaje largo?',
          '¿Qué es «Voy de regreso»?',
          '¿Cuántas veces al día puedo usar «Voy de regreso»?',
          '¿Gano menos si voy de regreso?',
          '¿Cuál es mi ciudad base y cómo la cambio?',
        ],
        pasos: [
          'Termina tu viaje. Si te dejó lejos de tu ciudad, en Inicio aparece la tarjeta «Regreso a tu ciudad».',
          'Toca «Voy de regreso a» tu ciudad.',
          'Desde ese momento solo te llegan viajes y envíos que salen de cerca de donde estás y van hacia tu ciudad. Y si un pasajero pide en ese sentido, te llega primero a ti.',
          'Acepta la oferta como siempre. Al llegar a tu ciudad, el regreso se apaga solo. Si cambias de plan, toca «Apagar».',
        ],
        explicacion: [
          'Tu ciudad base es la ciudad donde trabajas: la que elegiste al registrarte o donde te conectaste la primera vez. Si te mudaste, escríbele a soporte y la cambiamos.',
          'Lo puedes usar dos veces al día. Encenderlo no gasta nada: el uso se cuenta cuando aceptas el primer viaje de ese regreso. El contador vuelve a cero a medianoche, hora de tu ciudad.',
          'Se apaga solo cuando llegas a tu ciudad, cuando te desconectas o, como tarde, a las seis horas de encenderlo. La tarjeta te dice a qué hora.',
          'Lo que ganas por viaje es el mismo de siempre: el regreso solo cambia qué viajes te llegan, no el precio ni la comisión.',
          'Con el regreso encendido puedes recibir menos viajes, porque solo te llegan los que van hacia tu ciudad. Es para Moto, Carro y Envíos; los pedidos de comida no cambian.',
          'Si en vez de tu ciudad quieres ir a otra dirección, usa el modo destino.',
        ],
      },
      {
        id: 'my-route-packages',
        titulo: 'Mi ruta: repartir paquetes de empresas con Divoox Driver',
        resumen:
          'Las empresas te asignan u ofrecen rutas de paquetes. Las aceptas, cargas escaneando cada paquete, sigues las paradas en orden, entregas con foto, PIN o firma y devuelves al centro lo que no se pudo entregar.',
        explicacion: [
          'Todo Divoox Flex va en azul, el color de logística, para que nunca se confunda con un pedido de comida. Durante la ruta tienes cuatro vistas: Mapa (con filtros Todos, Apartamentos y Prioridad), Lista (cada parada entregada dice a qué hora), Línea de ruta y Resumen (lo que te falta, y cuántas paradas van pendientes, correctas o con problemas).',
          'Para ir a una parada toca «Cómo llegar» (está a la vista en cada parada) y elige tu app de mapas: Apple Maps, Google Maps o Waze. Al llegar, desliza la barra «Desliza al estacionar» y sigue con la entrega.',
          'Para entregar tienes que estar a menos de 200 metros de la dirección. Si estás más lejos, la app te avisa a cuántos metros estás y no deja terminar. Si la dirección está mal puesta, escríbele a soporte desde la misma parada.',
          'Al entregar eliges dónde dejaste el paquete: a la persona o alguien del hogar, recepcionista o portero, puerta principal o porche, buzón seguro u otra ubicación segura. Revisa la foto (que se vea el lugar y sin personas) y desliza «Desliza para finalizar»: se termina deslizando, no con un toque, para no cerrarla por error.',
          'Si ya se entregó antes en esa misma dirección, la parada te muestra la foto de esa entrega («Entrega anterior en esta puerta») para que reconozcas el lugar.',
          'Si trabajas para una empresa de reparto, ella te invita: te llega un SMS o un correo (o te mandan el enlace por WhatsApp). Instala Divoox Driver, entra con ese mismo celular o correo y, en el inicio, toca «Aceptar» en la invitación de tu empresa. Si ese celular o correo ya lo usas en otra cuenta de Divoox, crea tu cuenta de Driver con otros y toca «¿Una empresa te invitó? Pega su enlace».',
          'En el menú de Divoox Driver entra a «Mi ruta (paquetes)». Ahí ves las rutas que te asignó una empresa con la que trabajas y las que te ofrecen (con la hora en que vence la oferta). Una ruta es un bloque exclusivo: en cuanto la tomas, la app te desconecta de todo lo demás (comida, envíos y viajes) y no te deja volver a conectarte hasta que la termines o la rechaces. El inicio cambia entero al modo bloque, con una banda azul que dice «Estás haciendo un bloque de Flex». Lo explica la guía «Tu bloque de Divoox Flex».',
          'Las distancias salen en millas o en kilómetros, como prefieras: en tu perfil, en «Distancias en», toca «Millas» o «Kilómetros». Vale para toda la app: ofertas, Mi ruta y avisos.',
          'Cuando tienes una ruta, el inicio de la app te la muestra en una tarjeta azul con «Continuar ruta». Dentro de la ruta la pantalla es oscura y ocupa todo el espacio, para que no canse la vista en horas de reparto. En la lista, las paradas van unidas por una línea: cada vez que entregas una, la línea y el número se ponen en verde con la hora de la entrega, y la siguiente parada queda resaltada.',
          'Te avisamos al celular cuando una empresa te ofrece o te asigna una ruta, cuando a tu oferta le quedan pocos minutos, si te la retiran o la cancelan, y cuando te autorizan reintentar una entrega. Toca el aviso y se abre esa ruta directamente.',
          'Al aceptar, ve al centro de la empresa y desliza la barra «Desliza al llegar al centro». Escanea cada paquete con la cámara (sirven el código QR y el código de barras de la etiqueta) o escribe su código. Si un paquete no está, márcalo como «No está en el centro». Cuando todo está cargado, desliza la barra «Desliza para salir a la ruta».',
          'Recorre las paradas en el orden que fijó la empresa. Cada una muestra la dirección, las instrucciones, la cantidad de paquetes y la ventana horaria. «Cómo llegar» abre tu app de mapas. Los datos de quien recibe aparecen cuando ya estás en ruta.',
          'Para entregar, la app te dice qué pide la empresa: foto, el PIN que te da quien recibe o su firma con el dedo. Si se permite, puedes entregar sin contacto dejando el paquete en la puerta con una foto.',
          'Si no se puede entregar, toca «No se pudo entregar», elige el motivo y qué sigue. Si la empresa lo permite, podrás reintentar más tarde en la misma ruta.',
          'Al terminar, toca «Terminar entregas y volver al centro»: verás la lista de lo que devuelves. En el centro escanea cada paquete al dejarlo y luego desliza la barra «Desliza para cerrar la ruta». Verás el resumen de tu ruta.',
          'Sin señal no pasa nada: lo que haces se guarda en el celular y se manda solo cuando vuelve la conexión, sin duplicar. Mientras tanto la app te avisa que está pendiente de confirmar.',
        ],
        capturas: [
          {
            src: '/docs/flex-driver-mis-rutas-es.webp',
            alt: 'La pantalla Mis rutas en la app Divoox Driver.',
            pie: 'Tus rutas de paquetes asignadas.',
          },
          {
            src: '/docs/flex-driver-ruta-es.webp',
            alt: 'Detalle de una ruta de paquetes en Divoox Driver.',
            pie: 'Cada parada en orden.',
          },
          {
            src: '/docs/flex-driver-cobrar-v2-es.webp',
            alt: 'Cobrar al entregar en Divoox Driver.',
            pie: 'En Venezuela, el cobro al entregar.',
          },
        ],
        preguntas: [
          '¿Dónde veo las rutas de paquetes?',
          '¿Cómo cargo los paquetes?',
          '¿Qué hago si no puedo entregar un paquete?',
          '¿Qué pasa si me quedo sin señal?',
        ],
        pasos: [
          'Abre el menú y entra a «Mi ruta (paquetes)»; acepta la ruta.',
          'En el centro, escanea cada paquete y desliza la barra «Desliza para salir a la ruta».',
          'En cada parada, entrega con las pruebas que pide la empresa o registra la incidencia.',
          'Vuelve al centro, escanea lo que devuelves y cierra la ruta.',
        ],
      },
      {
        id: 'background-location',
        titulo: 'Tu ubicación con la pantalla apagada',
        resumen:
          'Mientras estás conectado, Divoox sigue mandando tu posición aunque bloquees el celular o abras el mapa: el cliente y el restaurante ven dónde vas sin que tengas que volver a la app.',
        explicacion: [
          'La primera vez que te conectes, el celular te pedirá permitir la ubicación «Siempre» (iPhone) o «Todo el tiempo» (Android). Es solo mientras estás conectado: al desconectarte se apaga.',
          'En Android verás una notificación fija «Divoox está activo» mientras estés conectado: es la señal de que tu posición se sigue mandando.',
          'Si no das el permiso, la app sigue funcionando, pero solo manda tu posición con la pantalla abierta.',
          'Aunque estés quieto (esperando en el restaurante o en tu casa), mientras estás conectado la app manda tu posición cada dos minutos. Así sigues recibiendo ofertas y no pierdes un pedido que ya aceptaste. En iPhone, mantén la app abierta mientras esperas ofertas.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-sin-gps-es.webp',
            alt: 'Aviso de ubicación apagada en Divoox Driver.',
            pie: 'La app avisa si la ubicación está apagada.',
          },
        ],
        preguntas: [
          '¿Por qué me pide ubicación «Siempre»?',
          '¿Por qué sale una notificación fija?',
        ],
        pasos: [
          'Conéctate y acepta el permiso de ubicación siempre.',
          'Al terminar, desconéctate: la notificación desaparece.',
        ],
      },
      {
        id: 'id-check-deliveries',
        titulo: 'Entregas con verificación de edad',
        resumen:
          'Si el pedido lleva productos para mayores de 21, se entrega en mano, revisas el documento y anotas de qué documento se trata, sus últimos cuatro dígitos y el nombre de quien recibe.',
        explicacion: [
          'La app te avisa cuando un pedido tiene productos para mayores. No se puede dejar en la puerta ni en un lugar seguro: solo en mano.',
          'Pide el documento, enciende «Revisé el documento», elige el tipo (licencia, pasaporte, otro), escribe sus últimos cuatro dígitos y el nombre de la persona como aparece en el documento. Eso queda en la evidencia de la entrega.',
          'Si la persona es menor, no muestra documento o parece alterado, no entregues: usa «Ayuda con este pedido».',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-foto-identidad-es.webp',
            alt: 'Verificación de identidad en la entrega en Divoox Driver.',
            pie: 'Se revisa la identificación al entregar.',
          },
        ],
        preguntas: [
          '¿Qué hago si el cliente no tiene documento?',
          '¿Por qué me pide los últimos dígitos?',
        ],
        pasos: [
          'Entrega en mano y pide el documento.',
          'Marca el tipo, los últimos cuatro dígitos y el nombre.',
          'Desliza la barra «Desliza: entregado en mano».',
        ],
      },
      {
        id: 'cash-orders-and-top-ups',
        titulo: 'Pedidos cobrados en mano y tu saldo para comisiones',
        resumen:
          'En las ciudades donde está activo, algunos pedidos se pagan al recibir: el cliente te paga a ti en efectivo o por transferencia, tú pagas la comida en el mostrador y la comisión de Divoox sale de un saldo que recargas por adelantado.',
        explicacion: [
          'La oferta te avisa antes de aceptar: dice si el cliente paga en efectivo o por transferencia, y cuánto vas a pagar en el local con tu dinero. Así decides con todo a la vista. En Venezuela ya no pagas la comida en el mostrador: el cliente se la paga al restaurante y tú cobras solo el envío.',
          'Antes de aceptar un pedido cobrado en mano necesitas saldo para la comisión. Ese saldo se recarga comprando un código en un punto de venta autorizado y canjeándolo en Ganancias → «Saldo para comisiones». Sin saldo no te llegan ofertas de pedidos en efectivo (las de tarjeta sí).',
          'Al aceptar, la comisión se aparta de tu saldo; al entregar y confirmar el cobro, se cobra. Si el pedido se cancela o lo sueltas, vuelve a tu saldo entera.',
          'En el restaurante la app te dice cuánto pagar en el mostrador: la comida menos la comisión de Divoox. La pagas con tu dinero, en efectivo o con tu tarjeta (es tu capital de trabajo: Divoox no lo presta), y en «Paga la comida en el restaurante» anotas lo que pagaste y el total del ticket. Sin ese registro el pedido no sale. Si quieres, toma también la foto del ticket: la ven el restaurante, el cliente y soporte si hay un reclamo. Si algo no cuadra, se anota y lo revisa soporte; no te frena.',
          'Entrega el ticket al cliente con el pedido. En la puerta ves cuánto debe darte (sin la propina). Toca «Cobré» y escribe lo que recibiste. Es una confirmación tuya, no una verificación del banco: queda quién confirmó, cuánto y cuándo. Si pagó de menos, la diferencia queda como deuda del cliente, no tuya; si pagó de más (por ejemplo, una transferencia repetida), queda anotado que le debes devolver la diferencia.',
          'Si es por transferencia y todavía no la ves en tu banco, toca «La transferencia aún no me llega»: puedes entregar, el cobro queda pendiente y tu comisión apartada. Cuando la veas, confirma lo que llegó; si nunca llega, confirma 0 y el cliente queda con deuda (puede abrir un reclamo).',
          'Si el pedido se cancela después de que pagaste la comida, ese pago queda registrado a tu nombre como pérdida pendiente de revisión; nunca desaparece. Una vez pagada la comida ya no puedes soltar el pedido tú solo: entrégalo o escribe a soporte.',
          'Si el cliente no paga, toca «El cliente no pagó»: el pedido se cancela, el cliente queda con deuda y tu comisión apartada vuelve a tu saldo. Lleva la comida de vuelta al restaurante.',
          'Un pedido cobrado en mano no se deja en un lugar seguro: si el cliente no aparece, el camino es «El cliente no pagó». Y si ya confirmaste el cobro, ese botón ya no aplica.',
          'Para recibir transferencias, publica tu cuenta en tu perfil: nombre del titular y número. La primera que publicas vale al instante. Un cambio de cuenta pide tu contraseña, te avisa por correo y entra en vigor a las 24 horas (o antes si el equipo lo confirma). Tú confirmas cada transferencia mirando tu propio banco: Divoox no entra a tu cuenta.',
          'La propina en efectivo es tuya y no se cuenta en el cobro.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-prepago-es.webp',
            alt: 'Billetera de la app del repartidor con el bloque «Saldo para comisiones»: disponible, apartado en pedidos y la casilla del código de recarga.',
            pie: 'Tu saldo para comisiones y dónde canjear un código de recarga.',
          },
          {
            src: '/docs/recorrido-pago-local-repartidor-es.webp',
            alt: 'App del repartidor en el restaurante: «Paga la comida en el restaurante» con el monto a pagar en el mostrador, efectivo o mi tarjeta, lo que pagaste, el total del ticket y el botón «Registrar el pago».',
            pie: 'En el mostrador: pagas con tu dinero y anotas lo que pagaste y el ticket.',
          },
          {
            src: '/docs/recorrido-restapp-cobro-repartidor-es.webp',
            alt: 'App del restaurante con un pedido pagado en mano: «Cobra al repartidor» con el monto y si el repartidor ya registró el pago.',
            pie: 'El restaurante ve cuánto cobrarte y si ya registraste el pago.',
          },
          {
            src: '/docs/recorrido-oferta-cobro-en-mano-es.webp',
            alt: 'Oferta en Divoox Driver que avisa que el cliente paga en efectivo y cuánto pagas tú en el local.',
            pie: 'Antes de aceptar ves que el cliente paga en efectivo y cuánto adelantas en el local.',
          },
          {
            src: '/docs/recorrido-pago-local-registrado-es.webp',
            alt: 'Pedido en Divoox Driver con «Paga la comida en el restaurante» y el pago ya registrado, con el monto del ticket.',
            pie: 'Registras lo que pagaste en el local y el ticket; el cliente te lo devuelve al recibir.',
          },
        ],
        preguntas: [
          '¿Por qué no me llegan pedidos en efectivo?',
          '¿Cómo recargo mi saldo?',
          '¿Qué hago si el cliente no me paga?',
        ],
        pasos: [
          'Compra un código de recarga en un punto de venta y canjéalo en Ganancias.',
          'Acepta el pedido en efectivo: la comisión se aparta de tu saldo.',
          'Paga la comida en el mostrador y anota lo que pagaste y el total del ticket.',
          'Entrega el ticket con el pedido.',
          'En la puerta, cobra el total sin la propina y toca «Cobré» con lo recibido.',
        ],
      },
      {
        id: 'offer-timing-and-pickup-code',
        titulo: 'Cuándo te llega una oferta y cómo recoges con el código',
        resumen:
          'Las ofertas te llegan para que llegues cuando la comida esté lista, no antes. En el restaurante, escaneas el código de la pantalla y tomas la foto: el pedido sale solo.',
        explicacion: [
          'No te ofrecemos un pedido apenas el restaurante lo acepta: calculamos tu viaje y te lo ofrecemos cuando falten esos minutos más tres para la hora de listo. Así no esperas sin cobrar. En la oferta ves «Listo en X min».',
          'Si el restaurante termina antes y toca «Listo», la oferta sale en ese momento.',
          'Al llegar, la pantalla del restaurante muestra un código QR junto al pedido. Lo escaneas desde tu app (o escribes las 4 letras o números) y la app confirma que es tu pedido.',
          'Después tomas la foto de la bolsa cerrada. Con el código verificado, el pedido sale en camino sin que el restaurante tenga que tocar nada. Si no pudiste escanear, el restaurante confirma viendo tu foto.',
          'El código se lee una sola vez: si la cámara lo detecta dos veces seguidas, no ves ningún error y el pedido sigue su camino.',
          'Tu llegada al restaurante la marca tu ubicación: el restaurante ve en cuántos minutos llegas y, si tiene que esperar, cuánto; y si el que espera eres tú, también queda registrado.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-oferta-es.webp',
            alt: 'Oferta nueva con el pago, el restaurante, la dirección, la distancia y «Listo en X min».',
            pie: 'La oferta te dice cuánto ganas y cuánto falta para que esté listo.',
          },
          {
            src: '/docs/recorrido-repartidor-foto-recogida-es.webp',
            alt: 'App del repartidor en el restaurante: campo para escribir el número del pedido, botón de verificar y la foto de la bolsa enviada.',
            pie: 'Escaneas o escribes el código, tomas la foto y sales.',
          },
        ],
        preguntas: [
          '¿Por qué me llegó la oferta tan tarde?',
          '¿Qué es el código QR del restaurante?',
          '¿Qué hago si no puedo escanear el código?',
        ],
        pasos: [
          'Acepta la oferta y ve al restaurante: llegarás cuando esté listo.',
          'Toca «Escanear el código del restaurante» y apunta al código de su pantalla. Sin cámara, escribe las 4 letras o números.',
          'Toca «Tomar foto del pedido» con la bolsa cerrada. Listo: ya vas en camino.',
        ],
      },
      {
        id: 'complete-delivery',
        titulo: 'Completar la entrega: foto y deslizar',
        resumen:
          'En la puerta del cliente tomas la foto de la entrega y deslizas «Desliza para completar». Así se cierra el pedido, como en las apps de reparto más grandes.',
        explicacion: [
          'Cuando llegas a la dirección y el GPS confirma que estás en la puerta, aparece «Tomar foto de la entrega».',
          'Deja la comida y toma la foto de lado: que se vean la comida y la entrada de la casa, nunca la cara de nadie.',
          'La foto se sube sola y en uno o dos segundos: la app la achica en tu celular antes de enviarla, así gasta pocos datos aunque la señal sea mala. Verás una miniatura con «Foto de la entrega lista». Si no te gustó, toca «Tomar otra foto» y reemplaza la anterior.',
          'Con la foto lista, la barra de abajo se pone verde: desliza la bola de izquierda a derecha hasta el final. El pedido queda entregado y el cliente recibe la foto.',
          'Deslizar, en vez de tocar, evita cerrar un pedido sin querer con el celular en el bolsillo. Si usas el lector de pantalla del celular, basta con activar la barra.',
          'Si no tienes señal en la puerta, la foto y el cierre se guardan en tu celular y se mandan solos cuando vuelve la señal. Mientras tanto ves «Pendiente de confirmar».',
          'Si el cliente pidió «en mano» y lo recibe, desliza la barra «Desliza: entregado en mano»: no hace falta foto. Con PIN o con productos para mayores de 21, siempre se entrega en mano.',
          'Mientras tienes un pedido en curso no aparece «Modo destino»: lo eliges entre pedidos.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-driver-entrega-foto-es.webp',
            alt: 'App del repartidor en la puerta: botón verde «Tomar foto de la entrega» y debajo la barra gris «Primero toma la foto».',
            pie: 'En la puerta: primero la foto. La barra espera en gris.',
          },
          {
            src: '/docs/recorrido-driver-entrega-lista-es.webp',
            alt: 'Miniatura de la foto con «Foto de la entrega lista», el enlace «Tomar otra foto» y la barra verde «Desliza para completar».',
            pie: 'Con la foto lista, la barra se pone verde: desliza para completar.',
          },
          {
            src: '/docs/recorrido-repartidor-sin-senal-es.webp',
            alt: 'La tarjeta «Pendiente de confirmar: 2» con la foto y el cierre guardados en el celular, esperando señal.',
            pie: 'Sin señal: la foto y el cierre se mandan solos cuando vuelve.',
          },
        ],
        preguntas: [
          '¿Cómo completo una entrega en la puerta?',
          '¿Por qué tengo que deslizar en vez de tocar?',
          '¿Puedo volver a tomar la foto de la entrega?',
          '¿Qué pasa si no tengo señal al entregar?',
        ],
        pasos: [
          'En la puerta, toca «Tomar foto de la entrega» y toma la foto de lado, sin caras.',
          'Revisa la miniatura. Si no sirve, toca «Tomar otra foto».',
          'Desliza la barra verde «Desliza para completar» hasta el final.',
        ],
      },
      {
        id: 'cant-continue',
        titulo: 'Si no puedes seguir con un pedido o el cliente no aparece',
        resumen:
          'Antes de recoger puedes soltar el pedido con un motivo, sin castigo. En la puerta, si el cliente no aparece, hay un protocolo de 5 minutos.',
        explicacion: [
          'Se te pinchó la llanta, te llamaron de urgencia: antes de recoger, escribe el motivo y toca «Soltar el pedido». Se le ofrece a otro repartidor y tu nivel no cambia.',
          'Ya recogido no se puede soltar: la comida es del cliente. Si hay un problema, repórtalo desde «Tengo un problema».',
          'Si tu celular se queda 10 minutos sin mandar ubicación antes de llegar al restaurante, el pedido se reasigna solo.',
          'En la puerta, si nadie sale: toca «El cliente no aparece». Le llega un aviso y puedes escribirle por el chat. Pasados 5 minutos, escribe dónde lo dejas, toma la foto y toca «Dejar en lugar seguro». Cobras igual.',
          'Si el cliente pidió «en mano» y te lo recibe, desliza la barra «Desliza: entregado en mano». Solo funciona estando en la puerta.',
          'Si el pedido en mano lleva PIN, pídele el PIN de 4 dígitos a quien recibe y escríbelo: con PIN no se entrega con foto ni se deja en un lugar seguro, y la app te lo explica en esa pantalla.',
          'Si el pedido lleva PIN y el cliente no aparece: toca «El cliente no aparece», llámalo o escríbele por el chat y espera los 5 minutos que marca la app. Al terminar la espera aparece «Cliente no apareció: cerrar con foto». Toma una foto de la puerta o del lugar como constancia: la comida no se deja, el pedido se cierra, cobras lo tuyo como en cualquier entrega y soporte queda avisado. Lo mismo vale para un pedido con productos para mayores de 21.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-llegada-es.webp',
            alt: 'App del repartidor en la puerta: botones «Tomar foto de la entrega» y «El cliente no aparece» y la barra «Desliza: entregado en mano».',
            pie: 'En la puerta: foto, en mano, o avisar que el cliente no aparece.',
          },
          {
            src: '/docs/repartidor-pin-sin-foto-es.webp',
            alt: 'Entrega en mano con PIN: el aviso «Este pedido se entrega en mano con el PIN del cliente: pídeselo y escríbelo. No se puede dejar con foto», la casilla del PIN y la barra «Desliza: entregado en mano».',
            pie: 'Con PIN no hay foto: pides el PIN y lo escribes.',
          },
        ],
        preguntas: [
          '¿Puedo rechazar un pedido que ya acepté?',
          '¿Qué hago si el cliente no sale?',
          '¿Tengo que tomar foto si se lo entrego en la mano?',
          '¿Puedo entregar con foto un pedido en mano con PIN?',
        ],
        pasos: [
          'Antes de recoger: escribe el motivo y toca «Soltar el pedido».',
          'En la puerta sin respuesta: «El cliente no aparece», escríbele, espera 5 minutos.',
          'Luego: nota de dónde lo dejas, foto y «Dejar en lugar seguro» (solo si el pedido no lleva PIN).',
          'Con PIN: al terminar la espera, «Cliente no apareció: cerrar con foto» y la foto del lugar.',
        ],
      },
      {
        id: 'get-started',
        titulo: 'Empezar a repartir',
        resumen: 'Crea tu cuenta, conéctate cuando quieras y acepta solo lo que te convenga.',
        capturas: [
          {
            src: '/docs/recorrido-repartidor-registro-es.webp',
            alt: 'Primer paso de «Crear cuenta» en Divoox Driver: la barra verde «Paso 1 de 5», «¿Cómo te llamas?» y los botones «Atrás» y «Siguiente».',
            pie: 'Creas tu cuenta en la app paso a paso: tu nombre, tu correo, tu celular y una contraseña.',
          },
          {
            src: '/docs/recorrido-conectar-desconectado-es.webp',
            alt: 'Inicio de Divoox Driver desconectado: el deslizador verde «Desliza para conectarte» y, debajo, cada servicio con «Desliza → para conectar».',
            pie: 'Para conectarte, desliza de izquierda a derecha hasta el final: un toque no te conecta.',
          },
          {
            src: '/docs/recorrido-conectar-a-medio-deslizar-es.webp',
            alt: 'El círculo del deslizador a medio camino: si se suelta ahí, vuelve al inicio sin conectar.',
            pie: 'Si sueltas a medio camino, vuelve al inicio y no te conecta.',
          },
          {
            src: '/docs/recorrido-conectar-conectado-es.webp',
            alt: 'Divoox Driver conectado: «Conectado a 3 servicios», las tarjetas en verde y «Desliza para desconectarte» abajo.',
            pie: 'Conectado, en verde. Para desconectarte también deslizas.',
          },
        ],
        preguntas: [
          '¿Cómo empiezo a repartir con Divoox?',
          '¿Tengo horario fijo?',
          '¿Cómo me conecto para recibir pedidos?',
        ],
        pasos: [
          'Descarga la app de Divoox para repartidores y crea tu cuenta.',
          'En Cuenta → «Mis datos y vehículo» → «Empieza a repartir» ves los cuatro pasos y cuál te falta: tus datos y vehículo, tu documento y foto, la verificación de antecedentes y tu cuenta para cobrar. Cada paso se abre con un toque.',
          'Conecta tu banco desde tu billetera con «Conectar mi cuenta bancaria» (Stripe, una sola vez) para poder retirar tus ganancias.',
          'Cuando quieras trabajar, desliza «Desliza para conectarte» de izquierda a derecha hasta el final. Un toque no te conecta (así no te conectas sin querer con el celular en el bolsillo); si sueltas a medio camino, vuelve al inicio. La app usa tu ubicación solo mientras estás conectado.',
          'No hay horarios ni mínimos: te conectas y desconectas cuando quieras.',
        ],
      },
      {
        id: 'verify',
        titulo: 'Verificar tu identidad',
        resumen:
          'Tu documento y una foto de tu cara, desde la app. Es lo que les da confianza a los clientes que te abren la puerta.',
        explicacion: [
          'Cuando un cliente recibe su comida, quiere saber que quien toca su puerta es la persona que dice ser. Por eso todo repartidor de Divoox pasa por una verificación de identidad antes de repartir.',
          'Solo necesitas tu documento y una foto de tu cara. El documento lo ve el equipo de Divoox que revisa las verificaciones y también pasa por una revisión automática, con un servicio de inteligencia artificial que ayuda a revisarlo, como explica la pantalla «Verificamos tus documentos en segundos» antes de la primera foto. No se publica y se borra si cierras tu cuenta.',
          'La foto de tu cara, una vez aprobada, es tu foto de perfil: el equipo la compara con tu documento, y la ven el cliente del pedido que llevas y el pasajero de tu viaje, para que sepan quién llega. La revisión automática también la compara con tu documento, salvo que hayas elegido revisión solo por una persona. Fuera de eso, no se muestra a nadie. Si quieres otra, la cambias desde la app y la revisamos antes de ponerla (guía «Cambiar tu foto de perfil»).',
          'Si repartes en carro o en moto, en «Mis datos y vehículo» también escribes tu licencia y tu seguro, cada uno con su fecha de vencimiento. Tienen que estar vigentes para conectarte: si uno vence, la app te avisa al conectarte y te dice dónde actualizarlo. A pie o en bicicleta no se pide ninguno de los dos.',
          'Si una foto no se lee bien (salió borrosa, cortada o con reflejo) o no es el documento que tocaba, la app te avisa enseguida con el motivo y te pide tomarla otra vez. Mientras tanto sigues como estabas. Y antes de que tu licencia o tu seguro venzan, te avisamos 30 y 7 días antes, para que los renueves a tiempo.',
          'La edad mínima para repartir depende de dónde y en qué repartes, como en las demás apps de reparto: 18 años en general, 19 en Florida y Texas, 21 en California, y 19 si repartes en moto o en carro. Para llevar pasajeros depende del país: en Venezuela, 18 años; en Estados Unidos, 21. Tu edad sale de la fecha de nacimiento de tu documento.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-verificacion-es.webp',
            alt: 'Pantalla «Verifica tu identidad» de la app de repartidores, con el tipo de documento y los botones «Tomar foto» para el frente, el reverso y la cara.',
            pie: 'Está en «Cuenta», en «Mis datos y vehículo».',
          },
        ],
        preguntas: ['¿Cómo verifico mi identidad?'],
        pasos: [
          'Abre la app de repartidores, toca «Cuenta» en la barra de abajo y entra a «Mis datos y vehículo».',
          'En «Verifica tu identidad», elige tu documento: licencia de conducir, identificación oficial o pasaporte.',
          'Toma la foto del frente y la del reverso (el pasaporte solo lleva el frente). En Venezuela la cédula se fotografía solo por delante, porque por detrás no tiene datos. De la licencia basta el frente; si tiene parte de atrás, puedes subirla también. Que se lean bien los datos, sin reflejos.',
          'Toma la foto de tu cara: de frente, con buena luz, sin gorra ni lentes oscuros.',
          'En cuanto están tu documento y la foto de tu cara, nos llegan solas; no hace falta tocar nada más (si quieres, «Enviar para revisión» también funciona). Te avisamos por correo cuando esté aprobada, o qué foto repetir si hace falta.',
        ],
      },
      {
        id: 'change-profile-photo',
        titulo: 'Cambiar tu foto de perfil',
        resumen:
          'Toma una foto nueva desde la app. La revisamos y, si todo está bien, pasa a ser tu foto de perfil. Mientras tanto sigues trabajando igual.',
        explicacion: [
          'Tu foto de perfil es la que ve el cliente de cada pedido y el pasajero de cada viaje. Si no te gusta la que tienes, o cambiaste mucho, toma otra desde la app.',
          'La foto se toma en el momento, con la cámara; no se puede subir una de la galería. Antes de ponerla, una persona del equipo la compara con la que tienes hoy para confirmar que eres tú.',
          'Mientras la revisamos no cambia nada: se sigue viendo la foto de hoy, tu verificación sigue aprobada y recibes pedidos y viajes igual. Solo puede haber una foto en revisión a la vez.',
          'Si no la aceptamos, te avisamos con el motivo, se queda la de hoy y puedes tomar otra.',
        ],
        capturas: [
          {
            src: '/docs/driver-photo-perfil-es.webp',
            alt: 'Mi perfil en la app de repartidores, con la foto verificada y el botón «Tomar una foto nueva».',
            pie: 'El botón está en «Mi perfil», junto a tu foto.',
          },
          {
            src: '/docs/driver-photo-revision-es.webp',
            alt: 'Mi perfil con el aviso «Tu foto nueva está en revisión».',
            pie: 'Mientras la revisamos sigues trabajando igual.',
          },
        ],
        preguntas: [
          '¿Cómo cambio mi foto de perfil?',
          '¿Puedo trabajar mientras revisan mi foto nueva?',
        ],
        pasos: [
          'Abre la app de repartidores y entra a «Mi perfil».',
          'Toca «Tomar una foto nueva».',
          'Tómala de frente, con buena luz, con camisa, sin gorra ni lentes oscuros, y confírmala.',
          'Espera el aviso. Si la aceptamos, ya es tu foto de perfil; si no, lee el motivo y toma otra.',
        ],
      },
      {
        id: 'food-activation',
        titulo: 'Activado para repartir Comida: vehículo y papeles',
        resumen:
          'Para recibir pedidos de Comida, tu cuenta tiene que estar activada para Comida y, si repartes en carro o moto, con tu vehículo aprobado y tu licencia y seguro al día. Si algo falta, la app te lo dice al conectarte.',
        explicacion: [
          'Como en las grandes apps de reparto, cada pedido de Comida se ofrece solo a repartidores activados para Comida. Si repartes a pie o en bicicleta, con tu cuenta verificada basta. Si repartes en carro o en moto, además tu vehículo tiene que estar aprobado y tu licencia y tu seguro, revisados y vigentes.',
          'Si algo falta (una activación en revisión, un papel por aprobar, un vehículo sin aprobar o tu cuenta en pausa), no te llegan ofertas de Comida, para que nunca aceptes un pedido que luego no podrías llevar. Si no puedes repartir ningún servicio, al deslizar para conectarte la app te dice exactamente qué falta y dónde arreglarlo. Si repartes otros servicios, como Envíos, te conectas igual y te siguen llegando esos pedidos.',
          'Divoox lo va encendiendo ciudad por ciudad. Donde todavía no está encendido, el reparto sigue igual que siempre.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-conectado-es.webp',
            alt: 'Inicio de la app de repartidores conectada, esperando ofertas de pedidos.',
            pie: 'Con todo en regla, te conectas y empiezan a llegar ofertas de Comida.',
          },
          {
            src: '/docs/recorrido-repartidor-verificacion-es.webp',
            alt: 'Pantalla «Verifica tu identidad» de la app de repartidores, en «Mis datos y vehículo».',
            pie: 'Tus papeles y tu vehículo se revisan en «Mis datos y vehículo».',
          },
        ],
        preguntas: [
          '¿Por qué no me llegan pedidos de Comida?',
          '¿Qué necesito para repartir en carro o en moto?',
        ],
        pasos: [
          'Abre la app de repartidores y desliza «Desliza para conectarte» hasta el final.',
          'Si la app te dice que falta algo, entra a «Cuenta», a «Mis datos y vehículo», y completa lo que te pide: tu verificación, tu vehículo, tu licencia o tu seguro.',
          'Cuando el equipo lo apruebe, vuelve a conectarte: las ofertas de Comida te llegan como siempre.',
          'Si tu cuenta está en pausa, escríbenos desde Ayuda y lo revisamos contigo.',
        ],
      },
      {
        id: 'offers',
        titulo: 'Las ofertas: cuánto ganas antes de aceptar',
        resumen: 'Ves el pago, la distancia y dónde recoger. Rechazar no te castiga.',
        capturas: [
          {
            src: '/docs/recorrido-repartidor-oferta-es.webp',
            alt: 'Oferta nueva en la app de repartidores: cuánto ganas con la propina incluida, dónde recoger, dónde entregar y la distancia.',
            pie: 'Antes de aceptar ves cuánto ganas y a dónde vas.',
          },
          {
            src: '/docs/recorrido-repartidor-en-camino-es.webp',
            alt: 'Pedido en camino a la entrega, con el botón verde «Cómo llegar» y lo que falta para llegar.',
            pie: 'En camino, «Cómo llegar» te lleva a la puerta del cliente.',
          },
        ],
        preguntas: [
          '¿Cómo acepto un pedido para repartir?',
          '¿Me bajan de nivel si rechazo una oferta?',
          '¿Cómo marco que recogí y entregué?',
        ],
        explicacion: [
          'La oferta ocupa toda la pantalla, como en las grandes apps de reparto: arriba la ganancia garantizada en grande (con la propina incluida y el bono si lo hay), y debajo cuatro datos para decidir de un vistazo: la distancia hasta el restaurante, el viaje total, los minutos aproximados y cuántos artículos lleva.',
          'Tienes 45 segundos y los ves correr en la pantalla. Mientras la oferta está abierta, el celular suena fuerte y vibra sin parar, hasta que la aceptes, la rechaces o se acabe el tiempo; con la app cerrada, el aviso del celular suena casi 30 segundos. Si no respondes, la oferta pasa al siguiente repartidor y cuenta como rechazo en tu tasa de aceptación, pero no te baja de nivel.',
          'Si rechazas una oferta o la dejas vencer y no hay otro repartidor libre cerca, la misma oferta puede volver a aparecerte poco después (alrededor de un minuto), para que el cliente no se quede esperando. Si hay otro repartidor disponible, la oferta pasa a él y no vuelve contigo.',
          'Si tocas «Aceptar» dos veces seguidas no pasa nada: el pedido ya es tuyo y no ves ningún error.',
          'La ganancia que ves es la mínima garantizada: si el cliente agrega propina después de entregar, la ves sumada en Ganancias y te llega un aviso.',
        ],
        pasos: [
          'Cuando hay un pedido cerca, la app suena y vibra hasta que respondas, y te muestra la oferta en pantalla completa: ganancia, distancia al local, viaje total, minutos y artículos.',
          'Tienes 45 segundos para aceptar. Si no te conviene, recházala o déjala pasar: no te baja de nivel.',
          'Al aceptar, ve al restaurante. Toma la foto del pedido cerrado y espera que el restaurante la confirme en su pantalla. En la puerta del cliente, toma la foto de la entrega.',
          'Toca «Cómo llegar» y elige tu app de mapas: Google Maps, Waze o, en el iPhone, Apple Maps. Se abre con la dirección ya puesta.',
          'La propina del cliente es tuya al 100 %: nunca se usa para completar tu pago.',
        ],
      },
      {
        id: 'ratings',
        titulo: 'Mis calificaciones: lo que ven los clientes de ti',
        resumen:
          'En Cuenta → «Mis calificaciones» ves tu calificación de clientes, tu tasa de aceptación, de finalización y de puntualidad, y cuántas entregas llevas. Con la referencia de las grandes apps al lado.',
        explicacion: [
          'Calificación de clientes: el promedio de estrellas de tus últimas 100 entregas calificadas. Si el cliente no califica, no afecta. Las grandes apps piden 4,2 o más.',
          'Tasa de aceptación: de las últimas 100 ofertas, cuántas aceptaste. Dejar vencer una cuenta como rechazo. No tiene mínimo: cuenta para tu nivel.',
          'Tasa de finalización: de los pedidos que aceptaste, cuántos entregaste. Soltar un pedido cuenta en contra. Las grandes apps piden 90 % o más.',
          'Puntualidad: cuántas entregas llegaron dentro de la hora prometida al cliente. Si el restaurante se demora y tú llegaste a tiempo, no es culpa tuya.',
          'Entregas en 30 días y totales: tu historial de un vistazo.',
          'Tus elogios: lo que los clientes destacaron al darte 5 estrellas («Amable», «Rápido», «Cuidó la comida», «Siguió las instrucciones»), del más elegido al menos. También salen en «Mi nivel».',
          'En Divoox estos números son tu guía y cuentan para tu nivel; no se desactiva a nadie por ellos.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-calificaciones-es.webp',
            alt: 'Pantalla «Mis calificaciones» de la app de repartidores con la calificación de clientes, la tasa de aceptación, la de finalización, la puntualidad y las entregas.',
            pie: 'Tus números, con la referencia del mercado al lado.',
          },
        ],
        preguntas: [
          '¿Dónde veo mi calificación como repartidor?',
          '¿Rechazar ofertas afecta mi calificación?',
          '¿Qué es la tasa de finalización?',
        ],
        pasos: [
          'Entra en Perfil y toca «Mis calificaciones».',
          'Revisa cada tarjeta: el número grande es el tuyo y abajo está la referencia del mercado.',
          'Para subir: entrega lo que aceptas, llega a tiempo y cuida la entrega.',
        ],
      },
      {
        id: 'earnings-breakdown',
        titulo: 'Ganancias con desglose: base, bonos y propinas',
        resumen:
          'En Ganancias ves por día, semana o mes cuánto fue pago base, cuánto bonos y cuánto propinas, y cada pedido con su desglose. La propina que llega después de entregar también se suma ahí.',
        explicacion: [
          'Arriba, el total del periodo separado en pago base, bonos y propinas, y el número de entregas. El pago base nunca cambia por la propina: la propina se suma encima.',
          'Debajo, cada pedido con el restaurante, la hora y su total. Toca «Ver desglose» para ver base, bono y propina de ese pedido.',
          '«Exportar en planilla (CSV)» manda las entregas del periodo (fecha, pedido, restaurante, base, bonos, propinas y total) a donde elijas: tu correo, tus notas o tus archivos. Sirve para llevar tus cuentas o dárselas a tu contador.',
          'Si el cliente da propina después de entregar, te llega un aviso y aparece como «propina después de entregar» en ese pedido y en el total de propinas.',
          'Más abajo sigue tu billetera: saldo disponible, retiros y movimientos.',
          'Cada pedido se muestra en la moneda de su ciudad, en las ciudades donde Divoox opere. Si haces pedidos en ciudades con monedas distintas, ves un total por cada moneda: nunca se suman entre sí.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-billetera-es.webp',
            alt: 'Pestaña Ganancias de la app de repartidores con el total del periodo separado en pago base, bonos y propinas, y un pedido con su desglose abierto.',
            pie: 'Cada pedido con su pago base, su bono y su propina.',
          },
          {
            src: '/docs/driver-ganancias-planilla-es.webp',
            alt: 'Ganancias en Divoox Driver: pago base, propinas y total del periodo, el botón «Exportar en planilla (CSV)» y cada entrega con «Ver desglose».',
            pie: '«Exportar en planilla (CSV)» manda tus entregas a tu correo, tus notas o tus archivos.',
          },
        ],
        preguntas: [
          '¿Cómo se calcula lo que gano por pedido?',
          '¿Dónde veo las propinas?',
          '¿Qué pasa si el cliente da propina después?',
        ],
        pasos: [
          'Toca Ganancias en la barra de abajo y elige Hoy, Semana o Mes.',
          'Toca un pedido y «Ver desglose».',
          'Retira desde tu billetera cuando quieras.',
        ],
      },
      {
        id: 'driver-home-screen',
        titulo: 'La pantalla de Divoox Driver: el mapa, la hoja de abajo y las cuatro pestañas',
        resumen:
          'Divoox Driver se ve como las apps de conductores más grandes: el mapa ocupa toda la pantalla, lo importante va en una hoja blanca abajo y todo lo demás está a un toque en la barra de abajo.',
        explicacion: [
          'Arriba del mapa tienes tres cosas: el escudo a la izquierda (para una emergencia), lo que ganaste hoy en el centro (un toque te lleva a Ganancias) y la bandera del modo destino a la derecha, para recibir solo ofertas que te acercan a donde vas.',
          'Mientras te falta algo del registro, sobre el mapa aparece «Activa tu cuenta», con una barra verde que dice cuánto llevas y qué te falta. Un toque te lleva a tus papeles.',
          'En la hoja de abajo ves tu estado: «Desconectado» con un punto gris, o «Conectado a» tus servicios con un punto verde que late y una línea que se mueve mientras buscamos ofertas. Ahí mismo te conectas deslizando, ves tus servicios y el resumen de hoy.',
          'Cuando llega una oferta, se abre una hoja con el servicio arriba (los envíos van en azul petróleo), el tiempo que te queda, lo que ganas en verde, la distancia hasta recoger, el recorrido, los minutos y la ruta de recoger a llevar. Aceptas con un toque; «Rechazar» va debajo.',
          'Con un trabajo en curso, una barra de tres pasos te dice dónde vas: ir a recoger, recoger y llevar. Al llegar, si hace falta un código, arriba sale «Pídele el código al pasajero» con la casilla lista; y los mensajes nuevos salen arriba con su número rojo. Llegar, iniciar y terminar se hacen deslizando, nunca con un toque suelto.',
          'Abajo hay cuatro pestañas: Inicio, Ganancias (con Ganancias y Billetera), Avisos (con el número de lo que no has visto) y Cuenta, donde están tus papeles, tus datos y tu vehículo, tus entregas, tus turnos, tus clientes fijos, emergencias, ayuda, el idioma y cerrar sesión.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-driver-rediseno-inicio-es.webp',
            alt: 'Inicio de Divoox Driver con el mapa entero, el escudo, lo ganado hoy, la bandera del modo destino, la barra «Activa tu cuenta» y la hoja blanca abajo.',
            pie: 'El mapa entero y lo importante en la hoja de abajo.',
          },
          {
            src: '/docs/recorrido-driver-rediseno-conectado-es.webp',
            alt: 'Divoox Driver conectado: punto verde, línea que busca ofertas y la tarjeta del servicio conectado.',
            pie: 'Conectado: el punto verde late mientras buscamos ofertas.',
          },
          {
            src: '/docs/recorrido-driver-rediseno-oferta-es.webp',
            alt: 'Oferta en Divoox Driver con la etiqueta del servicio, el tiempo, lo que ganas en verde, tres datos y la ruta.',
            pie: 'La oferta: lo que ganas primero y la ruta completa.',
          },
          {
            src: '/docs/recorrido-driver-rediseno-recoger-es.webp',
            alt: 'Trabajo en curso en Divoox Driver con la barra de tres pasos y el título «Ve a recoger».',
            pie: 'La barra de tres pasos dice en qué parte del trabajo vas.',
          },
          {
            src: '/docs/recorrido-driver-codigo-a-la-vista-es.webp',
            alt: 'Divoox Driver al llegar: el aviso grande «Pídele el código al pasajero» con la casilla de cuatro números arriba, visible con el teclado abierto.',
            pie: 'Al llegar, el código se pide arriba, sin bajar.',
          },
          {
            src: '/docs/recorrido-driver-chat-sin-leer-es.webp',
            alt: 'Viaje en Divoox Driver con la tarjeta de mensajes arriba: el último mensaje del pasajero y un número rojo con los que no has leído.',
            pie: 'Los mensajes nuevos salen arriba, con su número rojo.',
          },
          {
            src: '/docs/recorrido-driver-rediseno-cuenta-es.webp',
            alt: 'Pestaña Cuenta de Divoox Driver con el nombre, el nivel y las filas de papeles, datos y vehículo, entregas, turnos, emergencias, ayuda e idioma.',
            pie: 'Todo lo de tu cuenta, a uno o dos toques.',
          },
        ],
        preguntas: [
          '¿Dónde está el menú de Divoox Driver?',
          '¿Dónde veo lo que gané hoy?',
          '¿Dónde cambio el idioma en Divoox Driver?',
        ],
        pasos: [
          'Abre Divoox Driver: el inicio es el mapa con la hoja de abajo.',
          'Desliza para conectarte y espera la oferta en la hoja.',
          'Usa la barra de abajo para ir a Ganancias, Avisos o Cuenta.',
        ],
      },
      {
        id: 'alerts-and-pause',
        titulo: 'La campana y la pausa: tus avisos y cuándo no recibir ofertas',
        resumen:
          'La campana te muestra los avisos reales de tus últimos siete días: pedido listo, cancelaciones, cambios de dirección, propinas, foto de control. Y con «Pausar ofertas» sigues conectado sin que te lleguen ofertas.',
        explicacion: [
          'Avisos que te llegan al celular y quedan en la campana: el restaurante terminó tu pedido («Pedido listo para recoger»), el restaurante o el cliente cancelaron (quedas libre para el siguiente), el cliente cambió la dirección de entrega (con la nueva dirección), soporte autorizó tu entrega sin GPS, una propina que llegó después de entregar, ofertas que se te vencieron hoy y la foto de control pendiente.',
          'También queda todo lo que te llegó al teléfono, con su hora: cada oferta, la de un cliente fijo («Cliente fijo: nombre»), los mensajes, un viaje cancelado, tu recarga y tus papeles. Así, aunque no lo hayas visto en el momento, lo encuentras ahí.',
          'Los avisos llegan en el idioma que tienes en la app: si la cambias a inglés, también cambian. El punto rojo de la campana dice que hay avisos que no has visto: al abrirla se apaga, también en tus otros aparatos, y vuelve solo con un aviso nuevo.',
          'Pausa: si estás conectado y sin pedido, «Pausar ofertas» te deja conectado (nuestro equipo te ve) pero no te manda ofertas, por ejemplo para comer o cargar gasolina. Deslizar «Desliza para reanudar ofertas» te devuelve a la fila. Al volver a conectarte, la pausa se quita sola.',
          'Si te conectas fuera de nuestra zona de cobertura, la app te lo dice: quedas conectado, pero ahí no llegan ofertas.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-avisos-es.webp',
            alt: 'Pantalla «Tus avisos» de la app de repartidores con un pedido listo para recoger y otros avisos recientes.',
            pie: 'Todo lo que te pasó con tus pedidos, en un solo lugar.',
          },
        ],
        preguntas: [
          '¿Cómo dejo de recibir ofertas sin desconectarme?',
          '¿Me avisan si el restaurante cancela?',
          '¿Qué hay en la campana de la app de repartidores?',
        ],
        pasos: [
          'Toca «Avisos» en la barra de abajo para ver tus avisos: el número se va a cero al abrirla.',
          'En el inicio, conectado y sin pedido, toca «Pausar ofertas» cuando necesites un descanso.',
          'Desliza «Desliza para reanudar ofertas» hasta el final para volver a recibir.',
        ],
      },
      {
        id: 'arrived-not-ready-and-help',
        titulo:
          '«Desliza al llegar al restaurante», «el pedido no está listo» y ayuda con el pedido',
        resumen:
          'En el pedido activo tienes tres botones nuevos: para avisar que llegaste al restaurante, para registrar que el pedido no está listo, y para pedir ayuda con motivos claros o llamar a emergencias.',
        explicacion: [
          '«Desliza al llegar al restaurante»: confirma tu llegada con tu posición. Funciona a menos de 200 metros del local; si estás más lejos, la app te dice a cuántos metros. El GPS también marca la llegada solo, pero con la barra queda registrada en el momento y el restaurante sabe que estás ahí.',
          '«El pedido no está listo»: si llegaste y el restaurante todavía no termina, tócalo. Le llega un aviso al restaurante y queda en la bitácora del pedido: esa espera no cuenta en tu contra.',
          '«Ayuda con este pedido»: elige el motivo (el restaurante está cerrado, el pedido está incorrecto o incompleto, no encuentro la dirección, tuve un accidente o un problema con el vehículo, otro), cuenta más si quieres y se abre tu conversación con soporte con el pedido ya adjunto.',
          'Emergencia: llama al 911 desde la app y Divoox queda avisado.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-llegue-es.webp',
            alt: 'Pedido activo en la app de repartidores con la barra «Desliza al llegar al restaurante», el botón «Ayuda con este pedido» y la lista de artículos.',
            pie: 'Llegaste: tócalo y el restaurante lo sabe.',
          },
        ],
        preguntas: [
          '¿Cómo aviso que llegué al restaurante?',
          '¿Qué hago si el pedido no está listo?',
          '¿Cómo pido ayuda durante una entrega?',
        ],
        pasos: [
          'Al llegar al restaurante, desliza la barra «Desliza al llegar al restaurante».',
          'Si no está listo, toca «El pedido no está listo».',
          'Ante cualquier problema, toca «Ayuda con este pedido» y elige el motivo.',
        ],
      },
      {
        id: 'levels',
        titulo: 'Niveles: Bronce, Plata, Oro y Diamante',
        resumen:
          'Los niveles altos ven primero los pedidos grandes. Se suben con entregas y buenas notas.',
        capturas: [
          {
            src: '/docs/recorrido-repartidor-nivel-es.webp',
            alt: 'Tarjeta «Tu nivel» en la app de repartidores con el nivel, los puntos, lo que falta para el siguiente nivel y la barra de avance en verde.',
            pie: 'Tu nivel en la pantalla de inicio, con la barra verde de avance.',
          },
        ],
        preguntas: ['¿Cómo subo de nivel?', '¿Para qué sirven los niveles?'],
        pasos: [
          'Cada carrera o entrega terminada suma puntos: un punto por cada 0,10 US$ que gana Divoox en ella, la pague quien la pague (tú con tu saldo, o el pasajero con su tarifa de servicio). Los ves en tu nivel apenas terminas.',
          'No suman las carreras que pidas tú mismo ni las que tengan un reclamo con devolución aprobada.',
          'Si el cliente te califica bajo por culpa del restaurante (comida tardía, pedido incompleto), esa nota no te cuenta.',
          'A igual cercanía, el pedido se le ofrece primero al repartidor de nivel más alto.',
          'En la pantalla de inicio, la tarjeta «Tu nivel» muestra tus puntos, cuánto te falta para el siguiente y una barra verde con tu avance.',
        ],
      },
      {
        id: 'wallet',
        titulo: 'Tu billetera: lo que ganas y cómo lo retiras',
        resumen:
          'Como la app de un banco: tu saldo, lo ganado, las propinas y cada movimiento con su pedido. Retiras a tu banco cuando quieras.',
        explicacion: [
          'Cada entrega suma dos movimientos: el pago de la entrega y la propina, que es 100 % tuya y nunca se usa para completar tu pago. Todo queda anotado con la fecha y el número del pedido, para que puedas revisarlo cuando quieras.',
          'Arriba ves lo disponible para retirar y, debajo, lo ganado, las propinas y lo retirado en el mes. Tus datos bancarios los escribes en Stripe, el procesador de pagos: Divoox nunca los ve.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-billetera-es.webp',
            alt: 'Billetera de la app de repartidores de Divoox con el saldo disponible, lo ganado, las propinas y lo retirado del mes, y cada entrega y propina con su pedido.',
            pie: 'Tu billetera: cuánto tienes, cuánto ganaste en el mes y cada movimiento.',
          },
          {
            src: '/docs/recorrido-repartidor-retiro-es.webp',
            alt: 'Billetera del repartidor después de retirar: «Retiro en camino a tu banco», el saldo en cero y el retiro en los movimientos.',
            pie: 'Retiras todo con un toque y el dinero va camino a tu banco.',
          },
        ],
        preguntas: ['¿Cómo retiro mis ganancias?', '¿Me quedo con toda la propina?'],
        pasos: [
          'Toca «Ganancias» en la barra de abajo y elige «Billetera», o toca «Ver mi billetera» en la pantalla de inicio.',
          'La primera vez, toca «Conectar mi cuenta bancaria» y completa tus datos en Stripe. Se hace una sola vez.',
          'Retira cuando quieras, desde un dólar. El dinero llega a tu banco por Stripe.',
          'Si un movimiento no cuadra, toca «Tengo un problema» y te contesta una persona.',
        ],
      },
    ],
  },
  {
    id: 'trust',
    titulo: 'Cómo cuidamos cada pedido',
    icono: 'listo',
    guias: [
      {
        id: 'talk-to-support',
        titulo: 'Habla con nuestro equipo de soporte',
        resumen:
          'Escríbenos por el chat de divoox.com, por el chat de Divoox Driver o por correo. Es la misma conversación por cualquier camino, te responde Camila Campos, del equipo de soporte, y una persona del equipo cuando lo pidas.',
        explicacion: [
          'Camila Campos, del equipo de soporte de Divoox, te ayuda a registrarte, a mandar tus papeles, a entender tu saldo y la comisión, a recibir tu regalo de arranque cuando te toca y a revisar qué le falta a tu cuenta para activarse.',
          'En el chat de la web escribes de una vez. Debajo de la casilla, una línea te dice cómo procesamos tus mensajes y tiene el enlace a la privacidad y «Prefiero que me atienda una persona»: si lo tocas, tu mensaje llega al equipo y te responde una persona, aquí mismo. En Divoox Driver vale el permiso que diste en la pantalla «Verificamos tus documentos en segundos»; lo cambias cuando quieras en Perfil.',
          'Si le preguntas si es una persona, siempre te dice la verdad. Y si prefieres hablar con alguien del equipo, escribe «hablar con una persona»: abre un caso y una persona del equipo te responde en la misma conversación.',
          'Es una sola conversación por persona. Si empiezas por correo y sigues por el chat de la app, Camila ya sabe lo que hablaron. En la web, sin entrar a tu cuenta, puedes unir el chat con tu correo con un código de seis números.',
          'Para mirar tu cuenta, Camila necesita saber que es la tuya: entra al chat desde Divoox Driver con tu cuenta o escríbele desde el correo con el que te registraste. Nunca te pide tu contraseña.',
          'Lo que no sepa responder lo anota y se lo pasa al equipo. Cada semana el equipo revisa esas preguntas y aprueba las respuestas nuevas: Camila solo usa lo que el equipo aprobó.',
          'Si eres Gerente de Zona, el enlace y el código QR de tu equipo están en Divoox Driver, «Mi equipo». Camila te manda el plan para registrar a tu gente y te avisa cada vez que alguien se registra y cada vez que alguien queda aprobado, con cuántos llevas.',
          'Si algo de la app o de la página falla (no carga, se cierra, no te deja pagar o no ves algo que debería estar), cuéntaselo a Camila con tus palabras, como se lo contarías a una persona. No hay formulario: Camila lee lo que escribes y solo te pregunta lo que falte, una cosa a la vez.',
          'Puedes acompañarlo con una captura de pantalla. Toca «Adjuntar captura» y elige «Subir desde archivos» o «Tomar foto». La captura queda junto a tu mensaje, como una imagen pequeña con una equis para quitarla, y se envía cuando tocas Enviar, junto con lo que escribas. Antes de adjuntarla, tapa cualquier contraseña o número de tarjeta.',
          'Para reportarlo, Camila reúne cuatro cosas: qué pasó, en qué parte te pasó, tu nombre y un correo o teléfono para avisarte. Si le das varias en un mismo mensaje, las anota todas y no te las vuelve a preguntar. Si entraste con tu cuenta, tu nombre y tu contacto ya los tiene. Si prefieres no dar tu nombre o un contacto, díselo: el reporte se hace igual.',
          'Al terminar, Camila te dice lo que entendió, te da tu número de caso (empieza por F-) y te dice cómo te va a avisar. Cuando el equipo lo arregle, el aviso te llega a ese contacto y queda escrito en tu chat.',
          'Camila te recuerda: si vuelves desde el mismo aparato o con tu cuenta, no te pide otra vez tu nombre ni tu contacto, y si le preguntas «¿cómo va mi caso?» te dice en qué va.',
          'Tus capturas son privadas: las ve el equipo de Divoox y también las lee nuestra asistente para entender el problema, salvo que hayas elegido que te atienda una persona (en la app, solo si diste tu permiso). Se borran solas a los 90 días y también al borrar tu cuenta.',
        ],
        capturas: [
          {
            src: '/docs/camila-web-chat-es.webp',
            alt: 'La web de Divoox con el chat de soporte abierto abajo a la derecha: la respuesta de Camila, el mensaje del equipo de soporte y el aviso «Una persona del equipo te va a responder aquí».',
            pie: 'En divoox.com, el chat se abre abajo a la derecha y sigue la misma conversación.',
          },
          {
            src: '/docs/camila-web-chat-movil-es.webp',
            alt: 'El chat de soporte de la web en un celular, a pantalla completa, con el mensaje del equipo de soporte de Divoox.',
            pie: 'En el celular, el chat ocupa toda la pantalla.',
          },
          {
            src: '/docs/camila-driver-ayuda-es.webp',
            alt: 'Pantalla Ayuda de Divoox Driver con «Habla con soporte», «Mis casos y reportes» y «Guías de Docs».',
            pie: 'En Divoox Driver, abre el menú y toca «Ayuda».',
          },
          {
            src: '/docs/camila-permiso-web-es.webp',
            alt: 'El chat de soporte de la web listo para escribir, con la línea de privacidad y «Prefiero que me atienda una persona» debajo de la casilla.',
            pie: 'En la web escribes de una vez; la línea de debajo explica cómo procesamos tus mensajes.',
          },
          {
            src: '/docs/camila-permiso-driver-es.webp',
            alt: 'El chat «Habla con soporte» de Divoox Driver con el mismo aviso de permiso y sus dos botones.',
            pie: 'En Divoox Driver el aviso es el mismo. Puedes cambiar tu respuesta después en Cuenta → «Mis datos y vehículo».',
          },
          {
            src: '/docs/camila-driver-chat-es.webp',
            alt: 'Chat «Habla con soporte» en Divoox Driver con una pregunta sobre el saldo y la respuesta de Camila Campos, del equipo de soporte.',
            pie: 'Escribe tu pregunta y Camila te responde en la misma pantalla.',
          },
          {
            src: '/docs/camila-web-adjuntar-es.webp',
            alt: 'El chat de soporte de la web con «Adjunta tu captura de pantalla»: los botones «Subir desde archivos» y «Tomar foto», y el aviso de tapar contraseñas y tarjetas.',
            pie: 'Toca «Adjuntar captura» y elige la imagen o toma la foto.',
          },
          {
            src: '/docs/camila-web-adjuntada-es.webp',
            alt: 'El chat de soporte de la web con la captura ya adjunta: una imagen pequeña con su equis, el texto «Captura lista. Se envía con tu mensaje.» y el mensaje escrito en la casilla, antes de enviar.',
            pie: 'La captura queda junto a tu mensaje y se envía cuando tocas Enviar.',
          },
          {
            src: '/docs/camila-web-reporte-es.webp',
            alt: 'El chat de soporte de la web con un reporte terminado: Camila anotó el correo, preguntó solo dónde pasó y el nombre, y cerró con lo que entendió, el número de caso y cómo va a avisar.',
            pie: 'Camila pregunta solo lo que falta y cierra con tu número de caso.',
          },
          {
            src: '/docs/camila-driver-captura-es.webp',
            alt: 'Chat «Habla con soporte» en Divoox Driver con una captura adjunta al mensaje: la imagen pequeña con su equis y el texto escrito, antes de enviar.',
            pie: 'En Divoox Driver funciona igual: adjuntas, escribes y envías.',
          },
          {
            src: '/docs/camila-driver-reporte-es.webp',
            alt: 'Chat «Habla con soporte» en Divoox Driver con el reporte terminado: el mensaje con su captura y la respuesta de Camila con el número de caso.',
            pie: 'Con tu cuenta, Camila ya sabe tu nombre y cómo avisarte.',
          },
        ],
        preguntas: [
          '¿Cómo hablo con soporte de Divoox?',
          '¿Camila es una persona?',
          '¿Cómo hablo con una persona del equipo?',
          '¿Cómo registro a mi equipo de conductores?',
          '¿Cómo reporto un fallo de la app?',
          '¿Qué pasa con la captura que mando?',
        ],
        pasos: [
          'En la app Divoox Driver, abre el menú y toca «Ayuda», «Habla con soporte». En la web, toca «Habla con nuestro equipo de soporte» abajo a la derecha.',
          'Escribe tu pregunta como se la dirías a una persona.',
          'Si quieres hablar con alguien del equipo, escribe «hablar con una persona».',
          'Por correo, responde cualquier correo de Camila: sigue la misma conversación y te contesta ahí mismo.',
          'Si una respuesta de Camila no te parece correcta, toca «Reportar respuesta» debajo de ella: el equipo la revisa.',
          'Si algo falla, cuéntaselo a Camila con tus palabras. Si tienes una captura, toca «Adjuntar captura», elige la imagen o toma la foto, y envíala junto con tu mensaje.',
          'Responde lo que Camila te pregunte: solo pide lo que falta. Al final te da tu número de caso y te dice cómo te avisa.',
        ],
      },
      {
        id: 'support-by-email',
        titulo: 'Escríbenos por correo: te respondemos ahí mismo',
        resumen:
          'Responde a cualquier correo de soporte de Divoox, o escríbenos por correo, y Camila Campos te contesta en ese mismo hilo. Es la misma conversación que tu chat.',
        explicacion: [
          'El correo funciona igual que el chat. Si respondes a un correo de Camila Campos, del equipo de soporte, tu mensaje entra a tu conversación y la respuesta te llega por correo, en el mismo hilo, con el mismo asunto.',
          'Por correo la respuesta es más completa que en el chat: te explica qué pasa, te da todos los pasos numerados y, cuando hay una guía de Docs para tu pregunta, te deja el botón «Ver la guía con capturas».',
          'Es una sola conversación por persona. Lo que escribiste por correo aparece en tu chat de la app y de la web, y lo que hablaste en el chat Camila lo recuerda cuando le escribes por correo.',
          'Si prefieres que te atienda una persona del equipo, escríbelo en el correo («quiero hablar con una persona»). Su respuesta te llega también por correo, en el mismo hilo, firmada con su nombre.',
          'Puedes adjuntar una imagen, por ejemplo la captura de un error. Camila la lee igual que en el chat y, si es un fallo de la app, lo reporta al equipo técnico con tu número de caso.',
          'Para cuidar tu cuenta, Camila solo revisa los datos de una cuenta cuando el correo llega desde la dirección confirmada de esa cuenta. Si escribes desde otra dirección, te ayuda con todo lo demás, pero no mira ni cuenta nada de la cuenta. Nunca te pide tu contraseña por correo.',
          'Las respuestas automáticas (por ejemplo, las de «fuera de la oficina») no reciben respuesta.',
        ],
        capturas: [
          {
            src: '/docs/camila-correo-respuesta-es.webp',
            alt: 'Un correo de respuesta de Camila Campos, del equipo de soporte de Divoox: el saludo, los pasos numerados para recargar el saldo, el botón «Ver la guía con capturas», la firma y la línea «Puedes responder a este correo y te contestamos aquí mismo».',
            pie: 'Por correo, Camila contesta completo: los pasos, la guía y la invitación a responder.',
          },
          {
            src: '/docs/camila-correo-bienvenida-es.webp',
            alt: 'El correo de bienvenida de Divoox Driver con los pasos para empezar, la firma de Camila Campos y, al final, la línea «Puedes responder a este correo y te contestamos aquí mismo».',
            pie: 'El correo de bienvenida ya lo dice: puedes responderlo y la conversación sigue ahí.',
          },
        ],
        preguntas: [
          '¿Puedo responder a un correo de Divoox?',
          '¿Cómo escribo a soporte por correo?',
          '¿El correo y el chat son la misma conversación?',
          '¿Puedo mandar una captura por correo?',
          '¿Por qué Camila no me dio los datos de mi cuenta por correo?',
        ],
        pasos: [
          'Abre cualquier correo de soporte de Divoox (por ejemplo, tu correo de bienvenida) y toca «Responder».',
          'Escribe tu pregunta como se la dirías a una persona. Si quieres, adjunta una captura.',
          'Envíalo. La respuesta te llega al mismo hilo de correo, casi siempre en pocos minutos.',
          'Si necesitas seguir, responde otra vez a ese correo: la conversación continúa ahí.',
          'Para que Camila pueda revisar tu cuenta, escribe desde el correo con el que te registraste y que ya confirmaste.',
          'Si prefieres a una persona del equipo, escribe «quiero hablar con una persona» en el correo.',
        ],
      },
      {
        id: 'complete-details-with-camila',
        titulo: 'Completa tus datos y manda tus documentos con Camila',
        resumen:
          'Escríbele a Camila «quiero completar mis datos» y te pide lo que le falta a tu cuenta, una pregunta a la vez, y lo guarda en tu ficha. Por WhatsApp también le mandas las fotos de tu documento y de tu vehículo, y te postulas como Gerente de Zona.',
        explicacion: [
          'Camila Campos, del equipo de soporte, te pide un dato por mensaje: la ciudad donde vas a trabajar, si es moto o carro, la marca, el modelo, el color, el año y la placa. Revisa cada respuesta con las mismas reglas de la app y, si algo no cuadra, te lo vuelve a pedir.',
          'Al terminar te dice lo que quedó guardado en tu ficha y lo que todavía te falta para trabajar.',
          'Por WhatsApp, escribe «quiero mandar mis documentos». Camila te pide una foto a la vez: el frente de tu documento de identidad (y la parte de atrás, donde el documento trae datos atrás) y, si ya registraste tu vehículo, una foto de frente con la placa a la vista y otra de cerca de la placa.',
          'Cada foto entra a tu verificación y la revisa el equipo igual que si la subieras en Divoox Driver. La foto de tu cara se toma en la app, en vivo.',
          '¿Quieres ser Gerente de Zona? Escribe «quiero ser Gerente de Zona». Camila te hace las preguntas de la postulación, una por una, y al final te pide aceptar los Términos y la Política de privacidad. La Gerencia la revisa y te contacta por teléfono o por correo.',
          'Camila solo guarda datos en la cuenta desde la que escribes: tu sesión de la app o el celular de tu cuenta en WhatsApp. Tu correo y tu celular no se cambian por conversación: se cambian dentro de la app, con el código de verificación.',
          'Escribe «cancelar» cuando quieras: lo que ya le diste queda guardado y siguen después.',
        ],
        capturas: [
          {
            src: '/docs/camila-ficha-una-pregunta-es.webp',
            alt: 'Chat «Habla con soporte» de Divoox Driver: Camila pregunta si trabaja en moto o carro, después la marca y después el modelo, una pregunta por mensaje.',
            pie: 'Camila te pide un dato por mensaje. Los datos de la imagen son de ejemplo.',
          },
          {
            src: '/docs/camila-ficha-guardado-es.webp',
            alt: 'Chat «Habla con soporte» de Divoox Driver con el resumen de Camila: «Listo. Quedó guardado», el vehículo con su placa, y «Todavía te falta» con la lista de lo pendiente.',
            pie: 'Al terminar, lo que quedó guardado y lo que te falta. La placa de la imagen es de ejemplo.',
          },
          {
            src: '/docs/camila-ficha-gerente-es.webp',
            alt: 'Chat «Habla con soporte» de Divoox Driver: la persona escribe «Quiero ser Gerente de Zona» y Camila empieza la postulación con la primera pregunta.',
            pie: 'La postulación a Gerente de Zona, también una pregunta a la vez.',
          },
        ],
        preguntas: [
          '¿Puedo completar mis datos por WhatsApp?',
          '¿Cómo mando mi cédula por WhatsApp?',
          '¿Cómo me postulo como Gerente de Zona por WhatsApp?',
          '¿Camila puede cambiar mi correo o mi celular?',
        ],
        pasos: [
          'En Divoox Driver abre Cuenta → «Ayuda» → «Habla con soporte», o escríbele a Divoox por WhatsApp desde el celular de tu cuenta. Escribe tu pregunta en un mensaje: por WhatsApp no escuchamos audios.',
          'Escribe «quiero completar mis datos».',
          'Contesta cada pregunta. Camila te dice qué quedó guardado y qué te falta.',
          'Por WhatsApp, escribe «quiero mandar mis documentos» y manda cada foto cuando Camila te la pida.',
        ],
      },
      {
        id: 'no-signal-delivery',
        titulo: 'Si te quedas sin señal al entregar',
        resumen:
          'La foto de la entrega (o «Desliza: entregado en mano») se guarda en tu celular y se envía sola cuando vuelve la señal. No la repitas.',
        explicacion: [
          'En un sótano, un ascensor o una zona sin cobertura, la foto de la entrega puede no llegar. La app no la pierde: la guarda en tu celular y te muestra «Pendiente de confirmar».',
          'Cuando vuelve la señal, la app la envía sola, en segundo plano, y te avisa «Entrega enviada: ya quedó confirmada». No hace falta volver a tomar la foto ni tocar nada.',
          'Si el servidor la rechaza (por ejemplo, porque todavía no se confirmó tu llegada), la app te muestra el motivo para que lo resuelvas.',
          'Lo mismo pasa con «Desliza: entregado en mano»: queda guardado y se confirma al volver la señal.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-sin-senal-es.webp',
            alt: 'App del repartidor con la tarjeta «Pendiente de confirmar: 1» y el aviso de que la entrega se guardó en el celular y se envía sola al volver la señal.',
            pie: 'Sin señal, la entrega queda guardada y se envía sola.',
          },
        ],
        preguntas: [
          '¿Qué pasa si no tengo señal cuando entrego?',
          '¿Tengo que repetir la foto si falló por la conexión?',
        ],
        pasos: [
          'Toma la foto de la entrega como siempre.',
          'Si no hay señal, verás «Pendiente de confirmar». Sigue con tu día.',
          'Al volver la señal, la app la envía sola y te avisa.',
        ],
      },
      {
        id: 'year-summary',
        titulo: 'Tu año: entregas, millas y ganancias por mes',
        resumen:
          'En Ganancias ves tu año mes por mes: cuántas entregas hiciste, la distancia estimada y lo que ganaste, y lo compartes con tu contador en un archivo.',
        explicacion: [
          'Abajo de tus ganancias aparece «Tu año»: cada mes con sus entregas, sus millas y lo que ganaste (pago base, bonos y propinas).',
          'La distancia es una estimación: del restaurante a la dirección del cliente, en línea recta. No incluye el camino hasta el restaurante. Para tus impuestos, lleva también tu propio registro de millas.',
          '«Compartir para mi contador» arma un archivo CSV que se abre en Excel o Google Sheets.',
        ],
        capturas: [
          {
            src: '/docs/repartidor-tu-ano-es.webp',
            alt: '«Tu año» en Ganancias de Divoox Driver: entregas, millas y ganancias por mes.',
            pie: 'Tu año, mes por mes, listo para tu contador.',
          },
        ],
        preguntas: [
          '¿Dónde veo cuánto gané en el año?',
          '¿Cómo saco mis millas para los impuestos?',
        ],
        pasos: [
          'Abre la pestaña Ganancias.',
          'Baja hasta «Tu año».',
          'Toca «Compartir para mi contador» y elige cómo mandarlo.',
        ],
      },
      {
        id: 'driver-shifts',
        titulo: 'Turnos: reserva tus horas',
        resumen:
          'Reserva tus horas hasta 7 días adelante. Durante tu turno, conectado, las ofertas te llegan antes que a quien no tiene turno.',
        explicacion: [
          'En el menú de la app, toca «Mis turnos». Eliges el día, la hora de inicio (en punto o y media) y cuánto dura: de 1 a 8 horas desde la app.',
          'Durante tu turno, si estás conectado, cuando hay dos repartidores a la misma distancia del restaurante, la oferta va primero al que tiene turno.',
          'Conéctate en la primera media hora de tu turno. Si no, el turno queda como perdido y se libera para otros.',
          'Puedes cancelar un turno reservado mientras no haya empezado. Los turnos no son obligatorios: también puedes conectarte cuando quieras.',
        ],
        capturas: [
          {
            src: '/docs/driver-turnos-es.webp',
            alt: 'La pantalla «Mis turnos» de Divoox Driver, para reservar un turno eligiendo el día, la hora de inicio y cuánto dura.',
            pie: 'En «Mis turnos» eliges el día, la hora y cuánto dura.',
          },
        ],
        preguntas: [
          '¿Cómo reservo un turno?',
          '¿Qué gano con tener turno?',
          '¿Qué pasa si no me conecto a tiempo?',
        ],
        pasos: [
          'Abre el menú y toca «Mis turnos».',
          'Elige día, hora de inicio y duración, y toca «Reservar».',
          'Conéctate al empezar tu turno.',
        ],
      },
      {
        id: 'earn-by-time',
        titulo: 'Ganar por tiempo: cobrar por hora activa en vez de por oferta',
        resumen:
          'Cuando Divoox lo enciende en tu zona, eliges antes de conectarte si cobras por oferta o por tiempo: un mínimo garantizado por cada hora activa.',
        explicacion: [
          'Hay dos formas de cobrar. Por oferta: ves lo que paga cada pedido antes de aceptarlo. Por tiempo: tienes garantizado un monto por hora activa, desde que aceptas un pedido hasta que lo entregas, más un monto por milla si Divoox lo incluye.',
          'Si lo que paga la oferta es mayor que lo garantizado, ganas lo de la oferta: el modo por tiempo es un piso, nunca un techo. Las propinas y el pago por hora pico se suman aparte, completos.',
          'Lo eliges en el inicio de Divoox Driver, en «¿Cómo quieres cobrar hoy?», antes de conectarte. Mientras estás conectado no se cambia; desconéctate para cambiarlo.',
          'Cuando el modo por tiempo no está disponible en tu zona, esa tarjeta no aparece y cobras por oferta, como siempre.',
        ],
        capturas: [
          {
            src: '/docs/driver-ganar-por-tiempo-elegido-es.webp',
            alt: 'La tarjeta «¿Cómo quieres cobrar hoy?» en el inicio de Divoox Driver, con «Por oferta» elegido.',
            pie: 'Antes de conectarte eliges cómo cobrar.',
          },
          {
            src: '/docs/driver-ganar-por-tiempo-elegido-es.webp',
            alt: 'La misma tarjeta con «Por tiempo» elegido y el monto garantizado por hora activa.',
            pie: 'Con «Por tiempo» ves cuánto tienes garantizado por hora activa.',
          },
        ],
        preguntas: [
          '¿Qué es ganar por tiempo?',
          '¿Cómo cambio entre cobrar por oferta y por tiempo?',
          '¿Las propinas cuentan aparte?',
        ],
        pasos: [
          'Abre Divoox Driver sin conectarte.',
          'En «¿Cómo quieres cobrar hoy?», toca «Por oferta» o «Por tiempo».',
          'Conéctate. Al entregar, tu pago se calcula con el modo que elegiste.',
        ],
      },
      {
        id: 'busy-areas',
        titulo: 'Zonas con más pedidos: hacia dónde moverte',
        resumen:
          'El mapa de la app Driver marca en rojo las zonas de tu ciudad con más pedidos en la última hora, para que sepas dónde hay más trabajo, como en las grandes apps de reparto.',
        explicacion: [
          'En el inicio de la app Driver, el mapa muestra círculos rojos translúcidos sobre las zonas con más pedidos de la última hora. Cuanto más intenso el rojo, más pedidos hay.',
          'En la versión web de la app, el mapa se abre al tocar «Ver en el mapa». Arriba del mapa aparece la leyenda «Zonas con más pedidos ahora» cuando hay alguna.',
          'El mapa se actualiza solo cada minuto. Una zona con un solo pedido no aparece: solo se marcan las que tienen movimiento de verdad.',
          'Las zonas se calculan con la ubicación de los restaurantes, nunca con la de los clientes. No se muestran nombres, direcciones ni pedidos concretos.',
          'Estar en una zona marcada no garantiza ofertas: es una guía de dónde está la demanda ahora mismo. Las ofertas siguen llegando por cercanía, turnos y nivel.',
          'Pago por hora pico: cuando Divoox lo enciende, las zonas con más demanda muestran sobre el mapa cuánto se suma a cada pedido (por ejemplo, «+$2.00 por pedido»). La oferta de un pedido de esa zona dice «Incluye pago por hora pico» con el monto, y se te paga al entregar junto con lo demás. Hay un presupuesto por día: cuando se acaba, el monto deja de aparecer.',
        ],
        capturas: [
          {
            src: '/docs/driver-zonas-mapa-es.webp',
            alt: 'El inicio de la app Divoox Driver con el mapa de tu ciudad y una zona con más pedidos marcada con un círculo rojo.',
            pie: 'El círculo rojo marca la zona con más pedidos de la última hora.',
          },
          {
            src: '/docs/driver-zonas-detalle-es.webp',
            alt: 'La zona marcada en el mapa de Divoox Driver con el recuadro que dice cuántos pedidos tuvo en la última hora.',
            pie: 'Al tocar la zona ves cuántos pedidos tuvo en la última hora.',
          },
          {
            src: '/docs/driver-zonas-pico-es.webp',
            alt: 'La zona marcada en el mapa de Divoox Driver con el monto del pago por hora pico escrito encima: más dos dólares por pedido.',
            pie: 'Con pago por hora pico encendido, el monto extra por pedido queda escrito sobre la zona.',
          },
        ],
        preguntas: [
          '¿Dónde hay más pedidos ahora en Divoox?',
          '¿Qué son los círculos rojos del mapa?',
          '¿Qué es el pago por hora pico?',
          '¿El mapa muestra dónde viven los clientes?',
        ],
        pasos: [
          'Abre la app Driver y permite la ubicación.',
          'Mira el mapa del inicio: los círculos rojos son las zonas con más pedidos.',
          'Si quieres más ofertas, acércate a una zona marcada y conéctate.',
        ],
      },
      {
        id: 'top-driver',
        titulo: 'Repartidor destacado',
        resumen:
          'Si cumples los cinco requisitos, eres repartidor destacado y, a igual distancia, las ofertas te llegan antes.',
        explicacion: [
          'Los requisitos son: calificación de clientes de 4,7 o más, aceptación del 70 % o más, 95 % o más de pedidos completados, 100 entregas en los últimos 30 días y 200 entregas en total.',
          'En «Calificaciones» ves cada requisito con tu número y la meta; los que ya cumples salen en verde.',
          'Lo revisamos cada vez que te conectas o abres tus calificaciones. Si dejas de cumplir uno, dejas de ser destacado hasta que lo recuperes; nadie se desactiva por esto.',
          'Si además tienes un turno reservado, el turno va primero.',
        ],
        capturas: [
          {
            src: '/docs/driver-calificaciones-es.webp',
            alt: 'La pantalla «Mis calificaciones» de Divoox Driver con la calificación de clientes, la aceptación, la finalización y la puntualidad.',
            pie: 'En «Mis calificaciones» ves cada número con su referencia.',
          },
          {
            src: '/docs/driver-destacado-es.webp',
            alt: 'El bloque «Repartidor destacado» de Divoox Driver, con los cinco requisitos y cuánto le falta a la persona en cada uno.',
            pie: 'Los requisitos que ya cumples salen en verde.',
          },
        ],
        preguntas: ['¿Cómo llego a repartidor destacado?', '¿Qué gano siendo destacado?'],
        pasos: [
          'Abre «Calificaciones» en la app.',
          'Mira qué requisitos te faltan.',
          'Al cumplir los cinco, eres destacado.',
        ],
      },
      {
        id: 'rate-customer',
        titulo: 'Calificar al cliente',
        resumen:
          'Después de entregar, puedes calificar al cliente con estrellas y, si algo salió mal, decir qué pasó.',
        explicacion: [
          'En «Cuenta» → «Mis entregas» aparecen tus entregas de hoy que todavía no calificaste. Tocas las estrellas y, si son 3 o menos, eliges qué pasó: no salió a recibir, dirección equivocada, mal trato o te hizo esperar.',
          'Es opcional. Solo lo ve nuestro equipo de soporte, para cuidar a los repartidores; el cliente no ve tu nota y nadie se bloquea por una calificación.',
          'Cada entrega se califica una sola vez, el mismo día.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-driver-calificar-cliente-es.webp',
            alt: '«Mis entregas» de Divoox Driver con «Califica a tus clientes de hoy»: el nombre de pila y el número del pedido, con las estrellas para calificar.',
            pie: 'En «Mis entregas» calificas, si quieres, a quien recibió tus entregas de hoy.',
          },
        ],
        preguntas: ['¿Puedo calificar a un cliente?', '¿El cliente ve mi calificación?'],
        pasos: [
          'Toca «Cuenta» abajo y abre «Mis entregas».',
          'Toca las estrellas de la entrega.',
          'Si hace falta, elige qué pasó y envía.',
        ],
      },
      {
        id: 'driver-safety',
        titulo: 'Seguridad del repartidor',
        resumen:
          'Botón de emergencia, compartir tu recorrido con alguien de confianza y reportar un incidente, todo desde «Seguridad».',
        explicacion: [
          'En el menú de la app, toca «Seguridad».',
          'Emergencia: avisa al instante a nuestro equipo con tu ubicación y te muestra el botón para llamar al número de emergencias de tu país.',
          'Compartir mi recorrido: manda un enlace a alguien de confianza. Ve tu primer nombre y dónde vas, sin cuenta, durante 12 horas.',
          'Reportar un incidente: un accidente, acoso, un robo o un animal suelto. Cuéntanos qué pasó y nuestro equipo te contacta.',
          'Tengo sordera o dificultad auditiva: si lo enciendes, el cliente y el restaurante de cada pedido ven que deben escribirte por el chat en vez de llamarte, y las ofertas vibran más largo y más veces. Solo tú puedes encenderlo o apagarlo.',
        ],
        capturas: [
          {
            src: '/docs/driver-seguridad-es.webp',
            alt: 'La pantalla «Seguridad» de Divoox Driver con el botón de emergencia, compartir el recorrido y reportar un incidente.',
            pie: 'Desde «Seguridad» pides ayuda, compartes tu recorrido o reportas un incidente.',
          },
          {
            src: '/docs/driver-seguridad-auditiva-es.webp',
            alt: 'Seguridad en Divoox Driver: el botón de emergencia y el interruptor «Tengo sordera o dificultad auditiva», con lo que cambia al encenderlo.',
            pie: 'Enciéndelo y el cliente y el restaurante sabrán que deben escribirte por el chat.',
          },
        ],
        preguntas: ['¿Qué hago si tengo una emergencia repartiendo?', '¿Cómo comparto dónde voy?'],
        pasos: ['Abre el menú y toca «Seguridad».', 'Elige: emergencia, compartir o reportar.'],
      },
      {
        id: 'driver-level',
        titulo: 'Tu nivel en Divoox: cómo se calcula y cómo subir',
        resumen:
          'Un puntaje de 0 a 100 con cinco partes. Según el puntaje eres Inicial, Plata, Oro o Diamante, y los mejores niveles reciben primero las ofertas cercanas y pueden ganar premios.',
        explicacion: [
          'En el inicio de la app ves tu nivel y tu puntaje, por ejemplo «Oro · 81.2 de 100», y cuántos puntos te faltan para el siguiente.',
          'El puntaje sale de tus últimas entregas, en cinco partes: entregas completadas (hasta 30 puntos), puntualidad (25), pedidos sin problemas (20), calificación de clientes (15) y ofertas aceptadas (10). Debajo del nivel, «Cómo se forma tu puntaje» te muestra cuánto suma cada una.',
          'Lo que no es tu culpa no te baja: las notas por la demora del restaurante, los clientes que no aparecen con prueba y las ofertas excusadas no cuentan. Si eres nuevo, tu puntaje empieza en un punto medio y se afina con tus entregas.',
          'Subes de nivel en cuanto llegas al puntaje. Para bajar, tienes que estar por debajo varios días seguidos: un mal día no te quita el nivel.',
          'Premios: al completar un número de entregas que cuentan, ganas un premio que es una parte de lo que esas entregas le dejaron a Divoox. Se paga a tu billetera después de unos días, cuando ya no hay reclamos.',
          '¿Algo no fue tu culpa? En «Mi nivel» eliges la entrega, cuentas qué pasó y nuestro equipo la revisa. Si tienes razón, esa entrega deja de contar.',
        ],
        capturas: [
          {
            src: '/docs/driver-nivel-es.webp',
            alt: 'App del repartidor de Divoox con «Tu nivel: Oro · 77.6 de 100», lo que falta para Diamante y las cinco partes del puntaje.',
            pie: 'Tu nivel, lo que te falta y cómo se forma tu puntaje.',
          },
        ],
        preguntas: [
          '¿Cómo se calcula mi nivel de repartidor?',
          '¿Qué pasa si un cliente me califica mal por culpa del restaurante?',
          '¿Cómo gano un premio?',
        ],
        pasos: [
          'Abre la app de repartidor: tu nivel está en el inicio.',
          'Lee «Cómo se forma tu puntaje» para ver qué parte puedes mejorar.',
          'Si una entrega no fue tu culpa, pide revisarla desde ahí mismo.',
        ],
      },
      {
        id: 'open-offer-bonus',
        titulo: 'Bono por tomar un pedido que otros dejaron pasar',
        resumen:
          'Si tres repartidores rechazan o dejan vencer un pedido, se ofrece a todos a la vez con 1 dólar extra. Quien lo entrega, lo cobra.',
        explicacion: [
          'Normalmente cada pedido se ofrece a un solo repartidor a la vez, el más cercano, con 45 segundos para aceptar. Rechazar no castiga.',
          'Si tres lo dejan pasar, el pedido pasa a «oferta abierta»: lo ven todos los repartidores libres de la zona al mismo tiempo, con un bono de 1 dólar que paga Divoox. En la tarjeta de la oferta dice «Incluye un bono de $1».',
          'El primero que acepta se lo lleva; a los demás se les quita de la pantalla. El bono se suma a tu ganancia cuando entregas.',
          'Además, si un pedido lleva 5 minutos sin repartidor, nuestro equipo recibe una alerta para ayudar a resolverlo.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-oferta-bono-es.webp',
            alt: 'Oferta en la app del repartidor con lo que gana y la línea verde «Incluye un bono de $1.00 por tomar un pedido que otros dejaron pasar».',
            pie: 'La oferta abierta muestra el bono antes de aceptar.',
          },
        ],
        preguntas: ['¿Por qué una oferta trae un bono?', '¿Qué pasa si nadie acepta un pedido?'],
        pasos: [
          'Mira la oferta: si dice «Incluye un bono», ganas 1 dólar más.',
          'Acepta antes que los demás: el primero se lo lleva.',
          'Entrega como siempre; el bono entra con tu pago.',
        ],
      },
      {
        id: 'call-customer-masked',
        titulo: 'Llamar al cliente sin ver su número (ni que vea el tuyo)',
        resumen:
          'En camino, toca «Llamar al cliente (número oculto)»: te llamamos y te conectamos con el cliente. Los dos ven el número de Divoox.',
        explicacion: [
          'Si no encuentras la dirección o el cliente no contesta el chat, toca «Llamar al cliente (número oculto)». Divoox te llama a tu celular y, cuando contestas, marca al cliente. Él ve el número de Divoox, no el tuyo, y tú no ves el suyo.',
          'Para eso tu cuenta necesita tu número de celular (está en «Mis datos»). Si el cliente no tiene celular registrado, la app te lo dice y te deja el chat.',
          'El cliente también puede llamarte de la misma forma. Cada llamada queda anotada en el pedido, por si hay un reclamo.',
          'Además, el cliente recibe sus avisos solos: «llega en 5 minutos», «sal a recibir» (en mano) y «en tu puerta», también por SMS.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-en-camino-es.webp',
            alt: 'App del repartidor en camino con el botón «Llamar al cliente (número oculto)» y el aviso «Te estamos llamando. Contesta y te conectamos con el cliente».',
            pie: 'Divoox te llama y te conecta: nadie ve el número del otro.',
          },
        ],
        preguntas: [
          '¿Cómo llamo al cliente si no lo encuentro?',
          '¿El cliente ve mi número de teléfono?',
        ],
        pasos: [
          'En camino, toca «Llamar al cliente (número oculto)».',
          'Contesta la llamada de Divoox: te conecta con el cliente.',
          'Si no tiene celular, escríbele por el chat del pedido.',
        ],
      },
      {
        id: 'payout-failed',
        titulo: 'Si un abono a tu banco falla',
        resumen:
          'Si el banco rechaza un depósito, te avisamos por la app y por correo, y el dinero sigue en tu saldo de Divoox. Revisa tus datos bancarios en «Billetera» y vuelve a retirar.',
        explicacion: [
          'Cuando retiras tu saldo, el dinero sale hacia tu cuenta bancaria. A veces el banco lo rechaza: cuenta cerrada, número mal escrito, nombre que no coincide.',
          'Si pasa, te llega un aviso al celular y un correo con el motivo. El dinero no se pierde: vuelve a tu saldo de Divoox.',
          'Entra a «Billetera», revisa o corrige los datos de tu cuenta bancaria y vuelve a retirar.',
          'Nuestro equipo también recibe el aviso y revisa cada día que todo el dinero cuadre: lo vendido, lo cobrado, lo devuelto y lo abonado.',
        ],
        capturas: [
          {
            src: '/docs/driver-billetera-es.webp',
            alt: 'La billetera de Divoox Driver con lo ganado, lo disponible para retirar y el botón para conectar la cuenta bancaria.',
            pie: 'En tu billetera ves lo disponible para retirar y conectas o cambias tu cuenta bancaria.',
          },
        ],
        preguntas: ['¿Por qué no me llegó mi retiro?', '¿Qué hago si el banco rechazó mi abono?'],
        pasos: [
          'Lee el aviso: dice el motivo del rechazo.',
          'Entra a «Billetera» y corrige los datos de tu cuenta.',
          'Vuelve a tocar «Retirar».',
        ],
      },
      {
        id: 'background-check-and-identity',
        titulo: 'Antecedentes con Checkr y la foto de control',
        resumen:
          'Como en las grandes plataformas: revisamos antecedentes penales y récord de manejo con un proveedor, y de vez en cuando te pedimos una foto de tu cara antes de conectarte.',
        explicacion: [
          'Antecedentes: en «Mis datos y vehículo» toca «Iniciar la verificación de antecedentes». Se abre el formulario de Checkr, un proveedor especializado, donde escribes tus datos sensibles (nunca en Divoox). Suele tardar de 1 a 3 días. Cuando el resultado es limpio, tu cuenta queda aprobada sola; si hay algo que revisar, lo mira nuestro equipo.',
          'Foto de control: de vez en cuando (no más de una vez por semana, al azar), al deslizar para conectarte la app te pide una foto de tu cara. Es rápida: de frente y con buena luz. Nuestro equipo la compara con la foto de tu registro para confirmar que quien reparte eres tú.',
          'Mientras la foto de control esté pendiente, no puedes conectarte. Apenas la envías, puedes seguir.',
          'Al volver después de 14 días o más sin conectarte, además confirmas tu teléfono: toca «Enviar el código», te llega un SMS con seis números y lo escribes en la app. El código vence a los 10 minutos. Así nadie puede usar tu cuenta con otro número.',
          'Estas dos medidas protegen a los clientes, a los restaurantes y a ti: nadie puede repartir con la cuenta de otro.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-foto-identidad-es.webp',
            alt: 'App del repartidor con la tarjeta «Foto de control: confirma que eres tú» y el botón «Tomarme la foto ahora» antes de conectarse.',
            pie: 'Antes de conectarte, a veces te pedimos una foto de control.',
          },
        ],
        preguntas: [
          '¿Por qué me piden una foto antes de conectarme?',
          '¿Cómo hago la verificación de antecedentes?',
        ],
        pasos: [
          'En «Mis datos y vehículo», toca «Iniciar la verificación de antecedentes» y completa el formulario de Checkr.',
          'Si al conectarte aparece «Foto de control», toca «Tomarme la foto ahora».',
          'Enviada la foto, desliza otra vez para conectarte.',
        ],
      },
      {
        id: 'grouped-orders-and-age-check',
        titulo: 'Dos pedidos en un viaje y la revisión de mayoría de edad',
        resumen:
          'Si ya tienes un pedido sin recoger y entra otro del mismo restaurante con entrega cerca, te lo ofrecemos para llevarlo en el mismo viaje. Los pedidos con productos para mayores de 21 solo se entregan en mano revisando el documento.',
        explicacion: [
          'Pedidos agrupados: cuando todavía no recogiste tu pedido y el mismo restaurante tiene otro listo para una dirección a menos de 5 minutos de desvío, te llega la oferta. Si la aceptas, los dos salen juntos al confirmar la recogida del principal y en tu pantalla ves cada uno con su dirección, su «Cómo llegar» y su foto de entrega. Cobras los dos.',
          'Mayoría de edad: si un pedido tiene productos para mayores de 21, lo ves marcado. Solo se entrega en mano: pide el documento, confirma en la app «Revisé el documento: mayor de 21» y recién ahí desliza la barra «Desliza: entregado en mano». Sin esa confirmación la app no deja entregar.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-foto-identidad-es.webp',
            alt: 'Verificación de identidad en la entrega en Divoox Driver.',
            pie: 'La revisión de mayoría de edad.',
          },
        ],
        preguntas: ['¿Puedo llevar dos pedidos a la vez?', '¿Qué hago si el pedido es de alcohol?'],
        pasos: [
          'Acepta la segunda oferta del mismo restaurante si te conviene.',
          'Recoge los dos y entrega cada uno en su dirección.',
          'En pedidos para mayores de 21: revisa el documento, confirma en la app y entrega en mano.',
        ],
      },
      {
        id: 'gps-arrival',
        titulo: 'Cómo sabemos que llegaste a la puerta (y qué hacer si el GPS falla)',
        resumen:
          'El botón de entregar aparece cuando el GPS confirma que estás en la dirección. Si en un edificio o garaje no te marca, pides la excepción y soporte te autoriza.',
        explicacion: [
          'Para proteger al cliente y a ti, «entregado» solo se puede marcar en la puerta. No basta un punto suelto en el mapa: la app manda tu ubicación con la precisión del GPS y hacen falta dos lecturas seguidas, precisas (menos de 30 metros de error) y coherentes, a unos 80 metros de la dirección. Con el celular quieto unos segundos, alcanza. Una ubicación simulada (una app que cambia el GPS) nunca cuenta: la app te pide apagarla. Si en un edificio el GPS no da, toca «No puedo confirmar mi ubicación» y soporte lo autoriza.',
          'Si el celular reporta una ubicación imposible (un salto de kilómetros en segundos, típico de un GPS simulado o roto), esa lectura no cuenta y queda anotada en el pedido.',
          'En un edificio alto, un garaje o una zona sin señal, el GPS puede marcarte en otra calle. Para eso está «No puedo confirmar mi ubicación»: escribes qué pasa, soporte lo revisa y te autoriza entregar. Queda registrado quién autorizó y cuándo.',
          'Mientras soporte revisa, si el GPS te confirma, el botón aparece solo. Al llegar también le avisamos al cliente que estás en su puerta.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-sin-gps-es.webp',
            alt: 'App del repartidor en camino: debajo de «Cómo llegar», el aviso «Soporte está revisando tu caso» después de pedir la excepción «No puedo confirmar mi ubicación».',
            pie: 'Pediste la excepción: soporte la revisa y te autoriza.',
          },
        ],
        preguntas: [
          '¿Por qué no me aparece el botón de entregar si ya estoy en la puerta?',
          '¿Qué hago si el GPS no me marca en la dirección?',
          '¿Qué pasa si mi ubicación da un salto raro?',
        ],
        pasos: [
          'Llega a la dirección y deja el celular quieto unos segundos: el GPS confirma con dos lecturas.',
          'Si no confirma, escribe qué pasa y toca «No puedo confirmar mi ubicación».',
          'Soporte revisa y autoriza; la app te avisa y aparece el botón para entregar.',
        ],
      },
      {
        id: 'order-photos',
        titulo: 'Las fotos de cada pedido: al recoger y al entregar',
        resumen:
          'En el detalle de cada pedido, tu restaurante ve las dos fotos que toma el repartidor: la del pedido cerrado al salir de tu local y la de la comida en la puerta del cliente. Sirven para atender cualquier reclamo.',
        explicacion: [
          'Cuando el repartidor sale con el pedido, en tu app y en tu panel el pedido pasa a «En camino» y aparece la foto «Al recoger».',
          'Cuando lo entrega, el pedido pasa a «Entregado al cliente» y aparece la segunda foto, «Al entregar».',
          'Toca cualquiera de las dos y se abre en grande. Toca «Cerrar» para volver.',
          'Si el cliente lo recibió en mano, la segunda casilla dice «En mano: sin foto».',
          'Son las mismas fotos que ve el cliente y que guarda nuestro equipo de soporte: si alguien reclama que su pedido no llegó o llegó abierto, las tienes a la mano en tu pantalla.',
          'Están en el detalle de los pedidos de las últimas 24 horas, en la pestaña «Pedidos» de la app y en «Pedidos» del panel.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restapp-fotos-del-pedido-es.webp',
            alt: 'App del restaurante: pedido «Entregado al cliente» con las dos miniaturas «Al recoger» y «Al entregar».',
            pie: 'En la app: el pedido entregado con sus dos fotos.',
          },
          {
            src: '/docs/recorrido-restapp-foto-en-grande-es.webp',
            alt: 'La foto «Al entregar» abierta en grande, con el botón «Cerrar».',
            pie: 'Toca una foto para verla en grande.',
          },
          {
            src: '/docs/recorrido-restaurante-fotos-del-pedido-es.webp',
            alt: 'Panel del restaurante en la computadora: el pedido entregado con «Fotos del pedido», al recoger y al entregar.',
            pie: 'En el panel de la computadora, las mismas dos fotos.',
          },
        ],
        preguntas: [
          '¿Dónde veo la foto de la entrega de un pedido?',
          '¿Cómo atiendo un reclamo de un pedido que no llegó?',
          '¿Por qué un pedido no tiene foto de entrega?',
        ],
        pasos: [
          'Abre «Pedidos» y toca el pedido.',
          'Mira «Fotos del pedido»: «Al recoger» y «Al entregar».',
          'Toca una foto para verla en grande.',
        ],
      },
      {
        id: 'pickup-and-delivery-photos',
        titulo: 'Recogida con foto y entrega en la puerta',
        resumen:
          'Cada pedido deja dos fotos: la del pedido cerrado al salir del restaurante, confirmada por el restaurante, y la de la entrega en la puerta.',
        explicacion: [
          'Así nadie se lleva una bolsa sin dejar rastro y nadie marca «entregado» desde otro lugar.',
          'En el restaurante, el repartidor toma la foto de la bolsa cerrada, con el sello o el ticket a la vista. La app solo la acepta si está en el restaurante.',
          'El repartidor también escanea el código QR de la pantalla del restaurante, que confirma que es el pedido correcto; con el código y la foto, el pedido sale solo. Si no escaneó, el restaurante ve la foto en su pantalla, revisa que sea su pedido y toca «Confirmar: se lo entregué al repartidor». Recién ahí el pedido sale en camino: ya se sabe quién lo tiene, el repartidor ve la ruta y el cliente ve la foto de su pedido cerrado con la hora estimada.',
          'En camino, el botón verde «Cómo llegar» lo guía. Al llegar a la puerta (a unos 80 metros de la dirección, confirmado por el GPS con dos lecturas precisas), ese botón se quita y aparece «Tomar foto de la entrega». Con la foto lista, el repartidor desliza «Desliza para completar». Desde lejos no se puede entregar. Si pediste «en mano», el repartidor desliza la barra «Desliza: entregado en mano» y no hace falta foto.',
          'La foto de la entrega no muestra caras: la comida se deja en la puerta o en las manos del cliente, y la foto se toma de lado, con las manos, la comida y la entrada de la casa.',
          'Las fotos solo las ven el cliente, el restaurante y el repartidor de ese pedido, y nuestro equipo de soporte si hay un reclamo. El restaurante las tiene juntas en el detalle del pedido: «Al recoger» y «Al entregar».',
          'Al entregar, al cliente también le llega un correo con la foto de la entrega y el enlace para calificar. Ese enlace de la foto es solo de su pedido y deja de funcionar a los 7 días.',
          'Antes de guardar cualquier foto en Divoox (entregas, platos, chat, quejas), le quitamos los datos ocultos que pone el celular: la ubicación exacta, el modelo del teléfono y la hora. Así nadie puede sacar tu dirección de una foto. En la foto de la entrega, el lugar se guarda aparte, solo como prueba de que se entregó.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-foto-recogida-es.webp',
            alt: 'Foto del pedido cerrado tomada por el repartidor en el restaurante, con el aviso «Foto enviada. Espera que el restaurante confirme en su pantalla».',
            pie: 'El repartidor toma la foto de la bolsa cerrada en el restaurante.',
          },
          {
            src: '/docs/recorrido-restaurante-confirmar-recogida-es.webp',
            alt: 'Panel del restaurante con la foto del repartidor y el botón verde «Confirmar: se lo entregué al repartidor».',
            pie: 'El restaurante ve la foto y confirma. Recién ahí sale el pedido.',
          },
          {
            src: '/docs/recorrido-cliente-sellado-es.webp',
            alt: 'Pedido en camino en la app del cliente, con la foto del pedido cerrado que confirmó el restaurante.',
            pie: 'El cliente ve que su pedido salió cerrado y en buen estado.',
          },
          {
            src: '/docs/recorrido-repartidor-llegada-es.webp',
            alt: 'App del repartidor en la puerta del cliente: ya no está «Cómo llegar» y aparece el botón verde «Tomar foto de la entrega», con la advertencia de no fotografiar caras.',
            pie: 'En la puerta aparece el botón para entregar con foto.',
          },
        ],
        preguntas: [
          '¿Por qué el repartidor toma una foto del pedido?',
          '¿Cómo confirmo que le entregué el pedido al repartidor?',
          '¿Por qué no me deja marcar entregado?',
          '¿Quién ve la foto de la entrega?',
        ],
        pasos: [
          'Repartidor: en el restaurante, toca «Tomar foto del pedido» y fotografía la bolsa cerrada.',
          'Restaurante: mira la foto en tu pantalla y toca «Confirmar: se lo entregué al repartidor».',
          'Repartidor: sigue «Cómo llegar» hasta la puerta del cliente.',
          'Repartidor: en la puerta, toca «Tomar foto de la entrega». Sin caras: de lado, con las manos, la comida y la entrada.',
          'Repartidor: desliza «Desliza para completar» hasta el final.',
          'Cliente: ve la foto de su pedido cerrado al salir y la de la entrega al llegar.',
        ],
      },
      {
        id: 'order-journey',
        titulo: 'Un pedido de punta a punta',
        resumen:
          'Qué pasa desde que el cliente paga hasta que la comida llega a su puerta, quién hace qué en cada momento y cómo se reparte el dinero.',
        explicacion: [
          'Todo empieza en la app del cliente: elige un restaurante, arma su carrito y ve el desglose completo antes de pagar. Al pagar, la tarjeta solo queda autorizada: el cobro de verdad se hace cuando te entregan (si el pedido se cancela antes, no hay nada que devolver). El pedido llega al restaurante con una alarma y un semáforo en verde.',
          'El restaurante lo acepta eligiendo el tiempo de preparación. En ese momento buscamos al repartidor más cercano: le llega una oferta con lo que gana y la distancia, antes de aceptar. Rechazar nunca le baja de nivel.',
          'Cuando la comida está lista, el restaurante toca «¡Listo!». El repartidor toma la foto del pedido cerrado y el restaurante la confirma en su pantalla: recién ahí sale. Al llegar a la puerta, el repartidor toma la foto de la entrega. El cliente sigue cada paso en vivo, con el repartidor en el mapa, y al final califica la comida y la entrega por separado.',
          'El dinero se reparte en el momento de la entrega y queda a la vista de cada uno. Un ejemplo: el cliente paga 28.18 dólares (comida 18.50, envío 3.99, servicio 1.99 y propina 3.70). El restaurante, en sus tres primeros meses, recibe 16.65, que es su comida menos la comisión del 10 %. El repartidor recibe 8.70: el pago de la entrega más el 100 % de la propina. Divoox se queda con 2.83, de lo que paga el cobro de la tarjeta.',
          'Y si algo se atrasa, el Manager avisa; si el restaurante no confirma en 6 minutos, cancela y devuelve el dinero solo.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-carrito-es.webp',
            alt: 'Carrito con la dirección de entrega, la propina para el repartidor y el desglose completo antes de pagar.',
            pie: 'Antes de pagar ves el total exacto: comida, envío, servicio y propina.',
          },
          {
            src: '/docs/recorrido-cliente-pagado-es.webp',
            alt: 'Pedido pagado en la app de Divoox, esperando que el restaurante lo acepte, con la barra de progreso.',
            pie: 'Pagas y el pedido le llega al restaurante al instante.',
          },
          {
            src: '/docs/recorrido-restaurante-pedido-nuevo-es.webp',
            alt: 'Pedido nuevo en el panel con el semáforo en verde y los botones para aceptar en 10, 20 o 30 minutos.',
            pie: 'Llega un pedido: lo aceptas eligiendo en cuánto estará listo.',
          },
          {
            src: '/docs/recorrido-restaurante-pedido-aceptado-es.webp',
            alt: 'Pedido aceptado y en preparación, con el botón «¡Listo!».',
            pie: 'Cuando la comida está lista, tocas «¡Listo!» y avisamos al repartidor.',
          },
          {
            src: '/docs/recorrido-repartidor-oferta-es.webp',
            alt: 'Oferta nueva en la app de repartidores: cuánto ganas con la propina incluida, dónde recoger, dónde entregar y la distancia.',
            pie: 'Antes de aceptar ves cuánto ganas y a dónde vas.',
          },
          {
            src: '/docs/recorrido-repartidor-en-camino-es.webp',
            alt: 'Pedido en camino a la entrega, con el botón verde «Cómo llegar» y lo que falta para llegar.',
            pie: 'En camino, «Cómo llegar» te lleva a la puerta del cliente.',
          },
          {
            src: '/docs/mapa-dia-en-camino-es.webp',
            alt: 'Seguimiento en vivo: «Tu repartidor va en camino», la barra en verde, el mapa con el repartidor y la hora estimada.',
            pie: 'Sigues al repartidor en el mapa hasta tu puerta.',
          },
          {
            src: '/docs/recorrido-cliente-calificar-es.webp',
            alt: 'Pedido entregado con la calificación de la comida y del repartidor con estrellas.',
            pie: 'Al llegar, calificas la comida y al repartidor por separado.',
          },
        ],
        preguntas: [
          '¿Qué pasa con mi pedido después de pagar?',
          '¿Cómo se reparte el dinero de un pedido?',
        ],
        pasos: [
          'Cliente: elige, paga y sigue su pedido en vivo.',
          'Restaurante: acepta con el tiempo de preparación y marca «¡Listo!».',
          'Repartidor: acepta la oferta, toma la foto del pedido en el restaurante y la de la entrega en la puerta.',
          'Cliente: califica. Cada uno ve su dinero en su billetera.',
        ],
      },
      {
        id: 'manager',
        titulo: 'El Manager: ningún pedido se queda olvidado',
        resumen:
          'Un vigilante automático acompaña cada pedido desde que se paga hasta que llega a la puerta, y actúa solo cuando algo se atrasa.',
        explicacion: [
          'En un servicio de comida, lo que más enoja no es un error: es la espera sin respuesta. Por eso en Divoox cada pedido tiene un Manager que lo acompaña de principio a fin, minuto a minuto, sin descanso.',
          'El Manager conoce los tiempos que esperamos en cada etapa. Si el restaurante no confirma, le avisa al minuto y otra vez a los 3. Si a los 6 minutos sigue sin respuesta, cancela el pedido y le devuelve el dinero al cliente, para que nadie se quede con la comida pagada y sin noticias.',
          'Cuando el pedido está listo y ningún repartidor lo ha tomado, el Manager avisa a nuestro equipo de operaciones para que busque a alguien de la zona. Y todo lo que pasa queda anotado con su hora: quién aceptó, cuándo salió, cuándo llegó.',
          'Para el cliente significa tranquilidad. Para el restaurante, un asistente que le recuerda lo urgente en la hora pico. Para el repartidor, pedidos que no se quedan colgados. Y para nuestro equipo, un tablero con todos los pedidos vivos donde los que necesitan ayuda aparecen primero.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-semaforo-rojo-es.webp',
            alt: 'Pedidos del restaurante con un pedido en rojo «En problemas, hace 4 minutos sin aceptar (se cancela solo a los 6 minutos)».',
            pie: 'Un pedido sin aceptar se pone en rojo y dice cuánto falta para que se cancele solo.',
          },
          {
            src: '/docs/recorrido-cliente-manager-cancela-es.webp',
            alt: 'Pedido en la app de Divoox que el Manager canceló solo porque el restaurante no confirmó a tiempo, con el aviso de la devolución.',
            pie: 'Si el restaurante no confirma en 6 minutos, el Manager cancela el pedido y devuelve el dinero.',
          },
        ],
        preguntas: ['¿Qué pasa si el restaurante no acepta mi pedido?'],
        pasos: [],
        nota: 'Esta primera versión del Manager trabaja con reglas fijas y claras, iguales para todos. Las mismas reglas que ves en el semáforo de cada pedido.',
      },
      {
        id: 'traffic-light',
        titulo: 'El semáforo de cada pedido',
        resumen:
          'Verde, amarillo o rojo: de un vistazo se sabe qué pedido va bien y cuál necesita atención.',
        explicacion: [
          'En la hora pico, una cocina puede tener diez pedidos a la vez. El semáforo ordena esa urgencia: cada pedido muestra un punto de color, cuántos minutos lleva en su etapa y, si se está atrasando, el motivo.',
          'Verde: va a tiempo. Amarillo: se está atrasando y conviene mirarlo. Rojo: necesita atención ya.',
          'Los tiempos dependen de la etapa. Un pedido nuevo pasa a amarillo al minuto sin aceptar y a rojo a los 3. En la cocina se compara con el tiempo que el propio restaurante prometió al aceptar: amarillo al pasarse, rojo diez minutos después. Un pedido listo sin repartidor pasa a amarillo a los 5 minutos y a rojo a los 15. Y en camino, amarillo a los 30 y rojo a los 45.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-semaforo-rojo-es.webp',
            alt: 'Lista de pedidos del panel del restaurante en Divoox: un pedido «A tiempo» en verde, uno «Atrasándose» en amarillo sin aceptar y uno «En problemas» en rojo, listo y sin repartidor.',
            pie: 'Así lo ve el restaurante en su lista de pedidos: el color, los minutos y el motivo.',
          },
          {
            src: '/docs/recorrido-restaurante-semaforo-rojo-es.webp',
            alt: 'Pedidos del restaurante con un pedido en rojo «En problemas, hace 4 minutos sin aceptar (se cancela solo a los 6 minutos)».',
            pie: 'Un pedido sin aceptar se pone en rojo y dice cuánto falta para que se cancele solo.',
          },
        ],
        preguntas: ['¿Qué significan los colores de cada pedido?'],
        pasos: [
          'Comercios: abran «Pedidos» en el panel o en la tablet. El semáforo aparece debajo de cada pedido.',
          'Atiendan primero los rojos y después los amarillos. Un pedido nuevo en amarillo se acepta con un toque eligiendo los minutos de preparación.',
          'Al aceptar, prometan un tiempo realista: el semáforo de la cocina se mide contra ese número.',
        ],
      },
      {
        id: 'verification',
        titulo: 'Comercios y repartidores verificados',
        resumen:
          'Cada restaurante es un negocio real y cada repartidor es quien dice ser. Lo comprobamos antes de que empiece.',
        explicacion: [
          'Antes de vender en Divoox, el dueño de cada restaurante muestra su documento, una foto de su cara y una foto del frente del local tomada en el lugar, que comparamos con la dirección registrada. Así evitamos negocios falsos y locales que ya se mudaron.',
          'Antes de repartir, cada repartidor muestra su documento y una foto de su cara. Además registra su vehículo, su licencia y su seguro, y el sistema avisa cuando alguno está por vencer.',
          'Las fotos de los restaurantes las revisa una persona de nuestro equipo. Las de los repartidores pasan por una revisión automática: si todo cuadra, puede aprobarlas sin una persona; nunca rechaza una máquina, y lo que no cuadra lo revisa una persona de nuestro equipo. No se publican, no se usan para nada más y se borran cuando la persona cierra su cuenta.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-verificacion-es.webp',
            alt: 'Sección «Verificación del dueño y del local» en el panel del restaurante de Divoox, con el documento, la cara y el frente del local.',
            pie: 'El restaurante verifica al dueño y el local con fotos tomadas desde el celular.',
          },
          {
            src: '/docs/recorrido-repartidor-verificacion-es.webp',
            alt: 'Pantalla «Verifica tu identidad» de la app de repartidores de Divoox, con el documento y la foto de la cara.',
            pie: 'El repartidor verifica su identidad con su documento y una foto de su cara.',
          },
        ],
        preguntas: ['¿Los restaurantes y repartidores están verificados?'],
        pasos: [],
        nota: 'Si eres restaurante o repartidor, mira las guías «Verificar tu restaurante» y «Verificar tu identidad»: son cuatro y tres fotos desde el celular.',
      },
      {
        id: 'compare',
        titulo: 'Divoox comparado con otras apps de reparto',
        resumen:
          'Cuánto se queda cada app del restaurante, qué paga el cliente y qué recibe el repartidor. Con números públicos, para que cada uno decida.',
        explicacion: [
          'Creemos que cada persona tiene que poder comparar antes de elegir. Por eso publicamos lo que cobra Divoox al lado de lo que DoorDash y Uber Eats publican en sus propias páginas.',
          'Al restaurante, por cada pedido: Divoox cobra lo mismo a todos, con todas las funciones incluidas: 10 % los tres primeros meses desde que el comercio queda aprobado y 13 % desde el cuarto mes. Esos 3 puntos se invierten en publicidad para traerle más clientes, prioridad en el posicionamiento dentro de la app (más arriba en las listas y en las búsquedas de Divoox) y un banner de su negocio en la app. DoorDash publica 15 % (Basic), 25 % (Plus) y 30 % (Premier). Uber Eats publica 20 % (Lite, desde 15 % en algunas ciudades), 25 % (Plus) y 30 % (Premium).',
          'Un ejemplo con un pedido de 30 dólares de comida: con Divoox el restaurante recibe 27,00 los tres primeros meses y 26,10 desde el cuarto; con DoorDash Basic, 25,50; con Uber Eats Lite, 24,00; con DoorDash Plus o Uber Eats Plus, 22,50.',
          'Al cliente: Divoox cobra un envío desde 3,99 dólares (sube 50 centavos por kilómetro después de los primeros 3, con un tope de 7,99) y una tarifa de servicio del 5 % del pedido, con un mínimo de 1,99 y un máximo de 4,99. Si el pedido es de menos de 10 dólares, se suma un cargo por pedido pequeño de 2 dólares. DoorDash publica una tarifa de servicio del 15 % del pedido en varias ciudades y una variable en las demás, más un envío que depende del restaurante. Uber Eats publica una tarifa de servicio que es un porcentaje del pedido con un mínimo y un máximo según la región, más un envío que cambia según la zona y los repartidores disponibles.',
          'Al repartidor: en Divoox cada entrega paga al menos 5 dólares, y la propina es 100 % suya y nunca se usa para completar ese mínimo. DoorDash publica un pago base por oferta de 2 a más de 10 dólares, y que la propina es 100 % del repartidor.',
        ],
        capturas: [
          {
            src: '/docs/web-comparar-restaurante-es.webp',
            alt: 'La calculadora de la web de Divoox en la pestaña Restaurante: lo que le queda al mes con Divoox, con DoorDash Basic y con Uber Eats Lite.',
            pie: 'En la calculadora de la web ves, con tus números, cuánto te queda con cada app.',
          },
          {
            src: '/docs/web-comparar-cliente-es.webp',
            alt: 'La calculadora de la web de Divoox en la pestaña Cliente, con lo que paga una persona por un pedido en cada app.',
            pie: 'La pestaña Cliente compara lo que pagas por pedido.',
          },
        ],
        preguntas: [
          '¿Cuánto cobra Divoox a los restaurantes comparado con DoorDash y Uber Eats?',
          '¿Cuánto paga el cliente en Divoox?',
          '¿Cuánto gana un repartidor por entrega en Divoox?',
        ],
        pasos: [
          'Restaurante: en tu panel, en «Beneficios», ves esta comparación hecha con tus propias ventas de los últimos 30 días.',
          'Cliente: en Divoox ves el desglose completo antes de pagar (comida, envío, servicio, propina), sin sorpresas al final.',
          'Repartidor: antes de aceptar cada oferta ves cuánto ganas, con la propina incluida.',
        ],
        nota: 'Los datos de DoorDash y Uber Eats son los que publican en sus páginas oficiales de precios y de ayuda, consultadas en octubre de 2026; pueden cambiar y variar por ciudad. Los de Divoox son los vigentes en la app.',
      },
    ],
  },
  {
    id: 'business',
    titulo: 'Para emprendedores',
    icono: 'resumen',
    guias: [
      {
        id: 'zone-manager',
        titulo: 'Gerente de Zona: qué hace y cómo postularse',
        resumen:
          'El Gerente de Zona lidera Divoox en su zona: recibe y organiza a los conductores, atiende a clientes y negocios, resuelve en sitio, vende saldo y abre la ciudad. Te postulas en línea desde divoox.com/gerentes.',
        explicacion: [
          'Es la persona de Divoox en su zona, como los coordinadores de zona de las grandes plataformas de movilidad y reparto. Cada Gerente de Zona tiene su propio código de equipo, y una zona grande puede tener más de uno.',
          'Buscamos empresarios o comerciantes con local u oficina, con liderazgo, tiempo para su zona y que conozcan su ciudad. No hace falta tener vehículo: el Gerente de Zona no trabaja como conductor.',
          'Cada persona que se registra con su código entra a su equipo. Conductores, dueños de motos y líneas de taxi o mototaxi que quieran trabajar con Divoox se unen al equipo del Gerente de Zona. En Divoox Driver, «Mi equipo» le muestra en vivo quién se registró, quién está aprobado y quién está conectado.',
          'Los comercios también: un restaurante, un supermercado, una tienda de repuestos o cualquier negocio que se registre en Divoox Merchant con su código entra a «Mis comercios», dentro de «Mi equipo». Ahí el Gerente de Zona ve cada comercio con su teléfono, si ya está aprobado, si subió sus productos, su saldo y si recibió su primer pedido, con lo que le falta y los botones de WhatsApp y Llamar con el mensaje listo.',
          'El Gerente de Zona es un empresario: invierte su tiempo y sus propios recursos en su operación, su movilidad, su local u oficina, las reuniones con su gente y la publicidad local con la que mueve a su equipo. Cuanto más mueve a su equipo, más personas trabajan con él y más crece lo que gana.',
          'El Gerente de Zona gana el 10 % del saldo que vende y el 15 % de lo que Divoox gana con los conductores de su equipo, mientras sea Gerente de Zona y sin fecha de vencimiento. Todo lo que hace está en el «Manual del Gerente de Zona», en Docs.',
          'La postulación se hace en un formulario: tus datos, tu zona, si tienes local, tu experiencia y por qué quieres el cargo. Lo que escribes se guarda solo, por si se cierra la página. Al enviarla te llega un correo de confirmación y la Gerencia de Divoox te contacta si tu perfil encaja.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-web-gerentes-pagina-es.webp',
            alt: 'La página Gerente de Zona de Divoox con el título, la explicación del cargo y el botón Postularme.',
            pie: 'La página del cargo explica qué hace un Gerente de Zona y cómo trabaja.',
          },
          {
            src: '/docs/recorrido-web-gerentes-formulario-es.webp',
            alt: 'El formulario Postúlate como Gerente de Zona con nombre, cédula o RIF, celular con código de país, correo, país y zona.',
            pie: 'El formulario de postulación, con cada casilla revisada en tu idioma.',
          },
          {
            src: '/docs/recorrido-web-gerentes-enviado-es.webp',
            alt: 'El aviso verde que confirma que Divoox recibió la postulación y envió un correo de confirmación.',
            pie: 'Al enviarla, ves la confirmación y te llega un correo.',
          },
        ],
        preguntas: [
          '¿Qué hace un Gerente de Zona de Divoox?',
          '¿Cómo me postulo como Gerente de Zona?',
          '¿Necesito vehículo para ser Gerente de Zona?',
          '¿Cómo gana un Gerente de Zona?',
        ],
        pasos: [
          'Abre divoox.com/gerentes y lee qué hace el cargo.',
          'Toca «Postularme» y llena el formulario con tus datos y tu zona.',
          'Marca la casilla de los términos y toca «Enviar mi postulación».',
          'Revisa tu correo: llega la confirmación. La Gerencia de Divoox te contacta si tu perfil encaja.',
        ],
      },
      {
        id: 'zone-manager-withdrawals',
        titulo: 'Gerente de Zona: pagar los retiros de tus conductores',
        resumen:
          'Cuando un conductor de tu zona retira a su pago móvil, el retiro te llega en la pestaña «Retiros» de tu panel. Le transfieres, subes la captura del pago y lo marcas como pagado.',
        explicacion: [
          'Entra a tu panel de Gerente de Zona y abre la pestaña «Retiros». Ahí ves cada retiro por pagar con el nombre del conductor, el monto en dólares y en bolívares a la tasa del día, y sus datos de pago móvil: banco, cédula y celular.',
          'Cada dato tiene su botón «Copiar» para pegarlo en la app de tu banco. Haz la transferencia por el monto exacto en bolívares.',
          'Sube la captura del pago con «Tomar foto» o «Subir imagen» y escribe el monto que transferiste, tal como sale en tu captura. Las dos cosas son obligatorias: sin ellas, «Marcar como pagado» no se habilita y la pantalla te lo dice. Si quieres, escribe también el número de referencia.',
          'Arriba de la pestaña ves «Fondo para pagar (Bs.)»: los bolívares que Divoox te transfirió para pagar retiros. Cada retiro que pagas aquí con su captura resta la ganancia del conductor a la tasa del día del pago. Por ejemplo: tenías 47.500 Bs, pagas 7.000 Bs y te quedan 40.500 Bs. En «Movimientos del fondo» ves cada carga y cada pago con su tasa. Solo vale lo que está en el sistema: un pago que hagas por fuera no se descuenta. Si el monto de tu captura no cuadra con lo que había que transferir, el retiro queda pagado pero en revisión hasta que Divoox mire tu captura.',
          'Tu saldo para vender va aparte, en dólares: «Saldo para vender (USD)» en tu Inicio. Divoox te lo carga antes y cada venta lo baja: si vendes 10 dólares, cobras 10 a la tasa del día y te salen 10 dólares de tu saldo. Si no te alcanza para una venta, la pantalla te lo dice.',
          'Toca «Marcar como pagado». Al conductor le llega el aviso «Tu retiro fue pagado» y ve tu captura en su historial.',
          'Un retiro se paga una sola vez. Si tocas dos veces, la app te avisa que ya se pagó para que no transfieras otra vez.',
          'Tienes un plazo de 24 a 72 horas para pagar. Los retiros que pasan de 72 horas los revisa el equipo de Divoox. Si los datos del conductor están mal, escríbenos por Ayuda antes de transferir.',
        ],
        capturas: [
          {
            src: '/docs/gerente-en-mano-es.webp',
            alt: 'El recuadro «Fondo para pagar (Bs.)» arriba de la pestaña «Retiros» del panel del Gerente de Zona, con un monto de ejemplo en bolívares.',
            pie: 'Tu fondo en bolívares para pagar retiros.',
          },
          {
            src: '/docs/gerente-retiros-lista-es.webp',
            alt: 'La pestaña «Retiros» del panel del Gerente de Zona con dos retiros por pagar de conductores de ejemplo, en dólares y en bolívares.',
            pie: 'Los retiros por pagar de tu zona, con el monto en las dos monedas.',
          },
          {
            src: '/docs/gerente-retiros-sin-captura-es.webp',
            alt: 'Un retiro por pagar con los datos de pago móvil para copiar y el aviso de que falta la captura del pago.',
            pie: 'Sin la captura, «Marcar como pagado» no se habilita.',
          },
          {
            src: '/docs/gerente-retiros-con-captura-es.webp',
            alt: 'El mismo retiro con la captura del pago subida, el monto transferido y la referencia escritos, con «Marcar como pagado» habilitado.',
            pie: 'Con la captura subida ya puedes marcarlo pagado.',
          },
          {
            src: '/docs/gerente-retiros-pagado-es.webp',
            alt: 'El aviso de que el retiro quedó pagado y al conductor le llegó el aviso.',
            pie: 'El conductor recibe el aviso y ve tu captura.',
          },
        ],
        preguntas: [
          '¿Cómo pago el retiro de un conductor?',
          '¿Por qué no se habilita «Marcar como pagado»?',
          '¿Cuánto tiempo tengo para pagar un retiro?',
          '¿Cuánto dinero de Divoox tengo en la mano?',
        ],
        pasos: [
          'Abre tu panel y toca la pestaña «Retiros».',
          'Copia el banco, la cédula, el celular y el monto en bolívares, y haz el pago móvil.',
          'Sube la captura del pago con «Tomar foto» o «Subir imagen».',
          'Escribe el monto que transferiste, como sale en tu captura.',
          'Toca «Marcar como pagado».',
        ],
      },
      {
        id: 'zone-panic-contact',
        titulo: 'Gerente de Zona y de Operaciones: el contacto de pánico de tu zona',
        resumen:
          'Cuando tu zona no tiene contacto de pánico, la tarea te sale arriba de tu panel. Con un toque, y marcando que aceptas, tu celular pasa a recibir las emergencias de tu zona.',
        explicacion: [
          'Cada zona necesita una persona de la ciudad que reciba las emergencias: si un conductor o un pasajero toca el botón de pánico, a esa persona le llega un SMS y una llamada para que pueda llegar en minutos.',
          'Si tu zona no la tiene, arriba de tu Inicio sale «Tareas de tu ciudad» con lo que falta. La tarea es de los Gerentes de Operaciones de la zona; si la zona no tiene Gerentes de Operaciones, es del Gerente de Zona.',
          'Para tomarla, marca la casilla «Acepto recibir en mi celular los avisos de pánico de mi zona» y toca «Ser yo el contacto de pánico». Se usa el celular de tu perfil, el que termina en los números que ves en la casilla. Nadie puede poner el número de otra persona: cada uno acepta por sí mismo.',
          'El Gerente de Zona ve un reporte con lo que falta y quién lo tiene. Si en 24 horas nadie de la zona lo resuelve, le llega al equipo central de Divoox.',
          'Si dejas de poder atenderlo, toca «Dejar de ser el contacto». Solo quien se puso puede quitarse.',
          'Cada gerente ve y toca solo su zona.',
        ],
        capturas: [
          {
            src: '/docs/gerente-tarea-panico-es.webp',
            alt: 'La tarjeta «Tareas de» la ciudad arriba del Inicio del panel, con el aviso de que falta el contacto de pánico, la casilla para aceptar y el botón «Ser yo el contacto de pánico».',
            pie: 'La tarea sale arriba de tu Inicio.',
          },
          {
            src: '/docs/gerente-tarea-panico-listo-es.webp',
            alt: 'La misma tarjeta después de aceptar: dice que eres el contacto de pánico de tu zona y ofrece «Dejar de ser el contacto».',
            pie: 'Listo: las emergencias de tu zona te llegan a ti.',
          },
          {
            src: '/docs/gerente-reporte-zona-es.webp',
            alt: 'El reporte de la zona en el panel del Gerente de Zona: falta el contacto de pánico y quién de su equipo lo tiene.',
            pie: 'El Gerente de Zona ve qué falta y quién lo tiene.',
          },
        ],
        preguntas: [
          '¿Cómo pongo el contacto de pánico de mi zona?',
          '¿Quién recibe las emergencias de mi ciudad?',
          '¿Qué pasa si nadie toma la tarea?',
          '¿Cómo dejo de ser el contacto de pánico?',
        ],
        pasos: [
          'Abre tu panel: la tarea sale arriba del Inicio.',
          'Marca la casilla para aceptar recibir las emergencias de tu zona.',
          'Toca «Ser yo el contacto de pánico».',
        ],
      },
      {
        id: 'zone-tasks-drivers-group',
        titulo:
          'Gerente de Zona y de Operaciones: verificaciones, negocios por aprobar y grupo de WhatsApp',
        resumen:
          'Los conductores nuevos de tu zona con la verificación sin terminar, los negocios nuevos que esperan su aprobación y el grupo de WhatsApp que falta te salen como tareas arriba de tu panel, para que se resuelvan en la ciudad.',
        explicacion: [
          'Arriba de tu Inicio sale «Tareas de» tu ciudad con lo que la zona necesita. Cada tarea dice desde cuándo está abierta y cuánto tiempo tiene la zona para resolverla antes de que le llegue al equipo central de Divoox.',
          'Verificaciones por completar: son los conductores que se registraron en tu zona en las últimas dos semanas y a los que les falta su documento o su cara, su vehículo, o una foto que el equipo pidió de nuevo. La tarea es de los Gerentes de Operaciones que tienen el permiso «Puede verificar conductores»; si ninguno lo tiene, es del Gerente de Zona, si él lo tiene.',
          'Toca «Completar» junto al conductor y toma en persona lo que falta, con la misma pantalla de verificación de siempre. Tú completas: aprobar sigue siendo del equipo de Divoox. Si en 48 horas nadie lo completa, ese conductor le llega al equipo central.',
          'Negocios por aprobar: cada negocio nuevo de tu zona que se registró en Divoox y espera su aprobación le sale al Gerente de Zona, con lo que le falta (la foto de portada, el horario, el punto en el mapa) y desde cuándo espera. Toca «Llamar» y ayúdalo a completarlo. Aprobarlo es del equipo de Divoox. Si en 24 horas sigue esperando, le llega al equipo central.',
          'Grupo de WhatsApp de la zona: si tu zona tiene conductores y todavía no tiene su grupo, la tarea es del Gerente de Zona. Pega el enlace de invitación del grupo (empieza con chat.whatsapp.com) y toca «Guardar el grupo». Desde ese momento, los conductores y clientes nuevos de tu zona ven «Entrar al grupo». Si en 72 horas no se carga, le llega al equipo central.',
          'El Gerente de Zona ve en «Reporte de tu zona» lo que tiene su equipo: cuántos conductores esperan y quién lo tiene, sin la lista de nombres.',
          'Cada gerente ve y toca solo su zona.',
        ],
        capturas: [
          {
            src: '/docs/gerente-tarea-verificacion-es.webp',
            alt: 'La tarjeta «Tareas de» la ciudad con los conductores nuevos que tienen la verificación sin completar, lo que le falta a cada uno y su botón «Completar».',
            pie: 'Cada conductor con lo que le falta y su botón «Completar».',
          },
          {
            src: '/docs/gerente-tarea-comercio-es.webp',
            alt: 'La tarea de negocios por aprobar en el panel del Gerente de Zona: cada negocio nuevo con lo que le falta, desde cuándo espera y su botón «Llamar».',
            pie: 'Cada negocio nuevo con lo que le falta y su botón «Llamar».',
          },
          {
            src: '/docs/gerente-tarea-grupo-es.webp',
            alt: 'La tarea del grupo de WhatsApp en el panel del Gerente de Zona, con la casilla para pegar el enlace del grupo y el botón «Guardar el grupo».',
            pie: 'El Gerente de Zona pega el enlace del grupo ahí mismo.',
          },
          {
            src: '/docs/gerente-reporte-verificacion-es.webp',
            alt: 'El reporte de la zona en el panel del Gerente de Zona: cuántos conductores nuevos esperan su verificación y quién de su equipo lo tiene.',
            pie: 'El Gerente de Zona ve cuántos esperan y quién lo tiene.',
          },
        ],
        preguntas: [
          '¿Cómo completo la verificación de un conductor de mi zona?',
          '¿Por qué no veo la tarea de verificaciones?',
          '¿Qué hago con un negocio nuevo de mi zona?',
          '¿Dónde pongo el grupo de WhatsApp de mi zona?',
          '¿Qué pasa si nadie hace la tarea?',
        ],
        pasos: [
          'Abre tu panel: las tareas salen arriba del Inicio.',
          'En la tarea de verificaciones, toca «Completar» junto al conductor y toma lo que falta.',
          'En la tarea de negocios, toca «Llamar» y ayuda al negocio a completar lo que le falta.',
          'En la tarea del grupo, pega el enlace de invitación y toca «Guardar el grupo».',
        ],
      },
      {
        id: 'flex-recipient-location',
        titulo: 'Divoox Flex: la ubicación exacta de cada destinatario',
        resumen:
          'Antes de que salga la ruta, cada paquete tiene su punto exacto de entrega: lo confirma el destinatario con un enlace por WhatsApp o con su app de Divoox, o lo marcas tú con el pin.',
        explicacion: [
          'Una dirección escrita muchas veces no basta para llegar a la puerta. Por eso cada envío de Divoox Flex muestra en su detalle cómo está su ubicación: confirmada, falta que el destinatario la confirme o solo con la dirección escrita.',
          'Con «Pedir la ubicación al destinatario» se prepara un mensaje con un enlace que puedes mandar por WhatsApp o copiar. Quien lo recibe abre el enlace, marca en el mapa el punto exacto de entrega y escribe un punto de referencia («casa azul frente a la panadería»). No necesita crear una cuenta. El enlace dura 7 días y, mientras dure, es el mismo cada vez que lo pidas.',
          'Si el destinatario ya usa la app de Divoox con el mismo teléfono o el mismo correo, el envío le aparece en «Mis paquetes». Si marcó su casa en la app, el paquete llega ya ubicado sin que tengas que pedir nada.',
          'También puedes marcar tú el punto con el pin en el mapa desde el detalle del envío.',
          'Cada país funciona a su manera. En Venezuela la ruta no sale hasta que cada parada tenga su ubicación confirmada, se pide el punto de referencia y puedes guardar la cédula o el RIF del destinatario. En Estados Unidos la dirección escrita basta y el pin es opcional.',
          'Para buscar una dirección en Venezuela, escribe la calle o el lugar y la ciudad o el sector, sin el número de casa al principio: por ejemplo, «Calle 3» y el nombre de tu ciudad, o «Avenida Principal» y el de tu sector. Elige la sugerencia y después marca la puerta con el pin y un punto de referencia, porque muchas casas no tienen número en el mapa.',
          'La etiqueta del paquete lleva el punto de referencia y el código plus del punto exacto: un código corto que Google Maps entiende aunque no haya internet.',
          'Por privacidad, el enlace solo muestra quién envía el paquete y la dirección; nunca el teléfono ni otros datos. Una vez que el paquete sale en la ruta, la ubicación ya no se puede cambiar.',
        ],
        capturas: [
          {
            src: '/docs/flex-panel-pedir-ubicacion-es.webp',
            alt: 'Detalle de un envío en Divoox Flex con el estado de la ubicación y el mensaje listo para WhatsApp.',
            pie: 'Pides la ubicación con un toque y la mandas por WhatsApp.',
          },
          {
            src: '/docs/flex-destinatario-confirmar-es.webp',
            alt: 'Página para que el destinatario marque en el mapa dónde recibe su paquete.',
            pie: 'El destinatario marca su puerta en el mapa, sin crear cuenta.',
          },
          {
            src: '/docs/flex-app-mis-paquetes-es.webp',
            alt: '«Mis paquetes» en la app de Divoox: el paquete en camino con su seguimiento, la dirección, el punto de referencia y «Ubicación confirmada».',
            pie: 'Quien recibe confirma dónde lo recibe desde «Mis paquetes» en su app.',
          },
          {
            src: '/docs/flex-panel-ubicacion-app-es.webp',
            alt: 'Detalle del envío en el panel de Divoox Flex con la ubicación de entrega confirmada por el destinatario en su app.',
            pie: 'En el panel ves que el destinatario confirmó la ubicación en su app.',
          },
        ],
        preguntas: [
          '¿Cómo pido la ubicación exacta al destinatario?',
          '¿Por qué no sale mi ruta en Venezuela?',
          '¿El destinatario necesita la app?',
          '¿Qué es el código plus de la etiqueta?',
        ],
        pasos: [
          'Abre el envío en «Envíos».',
          'En «Ubicación de entrega», toca «Pedir la ubicación al destinatario» y envía el mensaje por WhatsApp.',
          'Cuando el destinatario confirme, el estado cambia a «Confirmada».',
          'O toca «Marcar el punto yo mismo» y guarda el punto en el mapa.',
        ],
      },
      {
        id: 'flex-cash-on-delivery',
        titulo: 'Divoox Flex: cobro contra entrega en Venezuela',
        resumen:
          'El conductor cobra al entregar, registra cómo le pagaron y tu empresa recibe el efectivo al cerrar la ruta. Todo queda anotado, paquete por paquete.',
        explicacion: [
          'En Venezuela muchos clientes pagan cuando reciben. Con Divoox Flex le pones a cada envío el monto a cobrar, en dólares o en bolívares, al crearlo o desde tu hoja de Excel (columna «cobro»). La etiqueta lo dice en grande: «COBRAR».',
          'Al llegar, el conductor no puede marcar el paquete como entregado sin registrar el cobro. Anota cómo le pagaron (efectivo en dólares o en bolívares, pago móvil, transferencia, Zelle o punto de venta), el monto, la referencia del pago cuando es digital, y el nombre y la cédula de quien recibe y paga. Con dinero de por medio, nunca se deja un paquete sin contacto.',
          'El conductor ve en su app el efectivo que lleva en la mano. Al volver al centro te lo entrega y tú tocas «Recibí el efectivo» en la caja de la ruta. Se hace una sola vez y queda en el historial de tu empresa con tu nombre.',
          'Divoox no toca ese dinero: el cobro es entre tu cliente y tu empresa. Divoox lo registra para que sepas en todo momento cuánto se cobró, cómo, y cuánto falta por llegar al centro.',
          'Si cobras en dólares y en bolívares, la caja muestra también todo en dólares con la tasa oficial del Banco Central de ese día. Si tu empresa usa otra tasa, la escribes en la caja y manda ese día.',
          'Cada país funciona a su manera. El cobro contra entrega está en Venezuela; en Estados Unidos no se usa.',
        ],
        capturas: [
          {
            src: '/docs/flex-driver-cobrar-v2-es.webp',
            alt: 'App del conductor de Divoox con el formulario para registrar el cobro antes de entregar.',
            pie: 'El conductor registra el cobro antes de marcar entregado.',
          },
          {
            src: '/docs/flex-panel-caja-v2-es.webp',
            alt: 'Caja de la ruta en el panel de Divoox Flex con lo cobrado y el botón «Recibí el efectivo».',
            pie: 'La caja de la ruta: lo cobrado y el efectivo por recibir.',
          },
          {
            src: '/docs/flex-panel-cobro-envio-v2-es.webp',
            alt: 'Detalle de un envío entregado en el panel de Divoox Flex: cobro contra entrega cobrado por el conductor, con el medio de pago y su referencia.',
            pie: 'Cada envío muestra cuánto se cobró, cómo se pagó y su referencia.',
          },
        ],
        preguntas: [
          '¿Cómo cobro al entregar en Venezuela?',
          '¿Qué métodos de pago puede registrar el conductor?',
          '¿Cómo sé cuánto efectivo trae el conductor?',
          '¿Divoox se queda con el dinero del cobro?',
        ],
        pasos: [
          'Al crear el envío, escribe el monto en «Cobrar al entregar» y elige la moneda.',
          'El conductor registra el cobro al entregar: método, monto, referencia y la cédula de quien paga.',
          'En «Rutas», abre la ruta y revisa la «Caja de la ruta».',
          'Cuando el conductor te entregue el efectivo, toca «Recibí el efectivo».',
        ],
      },
      {
        id: 'flex-pickup-point',
        titulo: 'Divoox Flex: retiro en tu centro, con plazo',
        resumen:
          'El paquete se queda en tu centro y el destinatario lo retira con su cédula y el número de seguimiento, en 5 días hábiles. Si se cobra, paga ahí.',
        explicacion: [
          'Además de la entrega a domicilio, cada envío puede retirarse en uno de tus centros, como en una agencia. Al crearlo eliges «Retiro en el centro» y el centro.',
          'Cuando el paquete está en el centro, tocas «avisar al destinatario» y Divoox prepara el mensaje para WhatsApp: dónde retirarlo, hasta qué día, qué traer y, si se cobra, cuánto.',
          'En el mostrador escribes el número de seguimiento que trae la persona. En Venezuela también su cédula, que tiene que ser la del destinatario; si retira otra persona, se marca como tercero autorizado y queda anotado. Si el envío se cobra, registras cómo pagó y el dinero ya queda en tu caja.',
          'Hay 5 días hábiles para retirar. Si vence el plazo y nadie lo retiró, el paquete vuelve al remitente con un toque.',
          'Lo que se retira en un centro nunca sale en una ruta a domicilio.',
        ],
        capturas: [
          {
            src: '/docs/flex-panel-retiro-v2-es.webp',
            alt: 'Retiro en el centro en el panel de Divoox Flex: aviso al destinatario y entrega en el mostrador con cédula y cobro.',
            pie: 'Avisas al destinatario y lo entregas en el mostrador.',
          },
        ],
        preguntas: [
          '¿Cómo hago para que el cliente retire el paquete en mi local?',
          '¿Cuánto tiempo tiene para retirarlo?',
          '¿Puede retirarlo otra persona?',
        ],
        pasos: [
          'Al crear el envío, en «Cómo se entrega», elige «Retiro en el centro» y el centro.',
          'Cuando el paquete esté en el centro, abre el envío y toca «Ya está en el centro: avisar al destinatario».',
          'En el mostrador, escribe el número de seguimiento y la cédula, registra el cobro si lo hay y toca «Confirmar la entrega».',
          'Si pasan los 5 días hábiles, toca «Venció el plazo: devolver al remitente».',
        ],
      },
      {
        id: 'flex-tracking',
        titulo: 'Divoox Flex: rastrear un paquete con su número de seguimiento',
        resumen:
          'Quien recibe un paquete escribe su número de seguimiento y ve en qué va: recibido en el centro, preparado, en camino, entregado.',
        explicacion: [
          'Cada paquete tiene su número de seguimiento, que empieza por DVX y viene en la etiqueta. Con él, cualquiera puede ver el estado del paquete y cada paso con su fecha y hora.',
          'Por privacidad, el rastreo nunca muestra nombres, teléfonos ni direcciones: solo los estados.',
          'Si usas la app de Divoox con el mismo teléfono o correo que dio la empresa, te llega un aviso al celular, con su sonido, cuando tu paquete sale, cuando eres la próxima parada, cuando se entrega y cuando está listo para retirar.',
        ],
        capturas: [
          {
            src: '/docs/flex-rastreo-es.webp',
            alt: 'Página de rastreo de Divoox con el estado actual y el historial de un paquete.',
            pie: 'El historial del paquete, sin datos personales.',
          },
        ],
        preguntas: ['¿Cómo rastreo mi paquete?', '¿Dónde está mi número de seguimiento?'],
        pasos: [
          'Entra a «Rastrear un paquete» en divoox.com.',
          'Escribe el número de seguimiento (empieza por DVX) y toca «Rastrear».',
        ],
      },
      {
        id: 'flex-routes',
        titulo: 'Divoox Flex: asignar rutas y seguir cada entrega',
        resumen:
          'Arma una ruta con sus paradas en orden, asígnala a un conductor propio u ofrécela a uno de la red, y sigue en vivo la carga, las entregas, las incidencias y las devoluciones.',
        explicacion: [
          'Una ruta es un recorrido con varias paradas: puede llevar 30, 40 o más paquetes. Para el conductor es un solo trabajo: mientras la hace no recibe otras rutas ni pedidos de comida.',
          'A un conductor propio de tu empresa le asignas la ruta directamente. A uno de la red Divoox se la ofreces por un tiempo (por ejemplo, 60 minutos) y él decide si la acepta. Si dos empresas intentan contar con el mismo conductor a la vez, solo una lo consigue.',
          'Antes de salir puedes cambiar el orden de las paradas. Toda parada necesita coordenadas verificadas: si alguna no las tiene, Divoox no deja salir la ruta hasta que la corrijas en el detalle del envío. En Venezuela, además, cada ubicación tiene que estar confirmada (guía «la ubicación exacta de cada destinatario»).',
          'En el centro, el conductor escanea cada paquete (el código QR o el código de barras de la etiqueta). Un paquete que no es de esa ruta no se carga, y escanearlo dos veces no cuenta doble. Si falta uno, lo marca y queda registrado.',
          'En «Rutas» ves el progreso en verde, cada parada con su estado, la última ubicación del conductor mientras trabaja, las fotos y firmas de entrega y las incidencias. La pantalla se actualiza sola cada 20 segundos.',
          'Tú decides qué pruebas pides en cada entrega: foto, PIN del destinatario, firma, o permitir la entrega sin contacto con foto. Un envío puede pedir algo distinto. Sin las pruebas exigidas, el conductor no puede marcarlo entregado.',
          'Cuando una entrega no se puede hacer, el conductor elige el motivo (no había nadie, dirección incorrecta, no se pudo entrar, lo rechazaron, paquete dañado, problema de seguridad u otro) y qué sigue: reintentar en la misma ruta, reprogramar o devolver al remitente. Puedes autorizar un reintento desde la incidencia.',
          'Lo no entregado vuelve al centro. El conductor lo escanea al dejarlo y tu equipo confirma la recepción en «Devoluciones»: hasta esa confirmación, la devolución no está completa. Al cerrar la ruta queda un resumen con entregados, incidencias y devoluciones.',
        ],
        capturas: [
          {
            src: '/docs/flex-panel-rutas-es.webp',
            alt: 'Rutas de Divoox Flex en el panel de la empresa.',
            pie: 'Tus rutas y su estado.',
          },
          {
            src: '/docs/flex-driver-ruta-es.webp',
            alt: 'La misma ruta vista en la app del conductor, Divoox Driver.',
            pie: 'Lo que ve el conductor.',
          },
        ],
        preguntas: [
          '¿Cómo asigno una ruta a un conductor?',
          '¿Qué pasa si un paquete no se pudo entregar?',
          '¿Cómo confirmo que me devolvieron un paquete?',
          '¿Puedo pedir el PIN o la firma del destinatario?',
        ],
        pasos: [
          'En «Rutas» toca «Nueva ruta»: elige los envíos en el orden de las paradas y el centro de donde sale.',
          'Al crearla se abre su página: elige al conductor y toca «Asignar» (propio) u «Ofrecer» (red).',
          'Sigue el progreso y las incidencias; si hace falta, autoriza un reintento.',
          'Cuando vuelva el conductor, confirma en «Devoluciones» cada paquete que te entrega.',
        ],
        nota: 'Las comisiones de Divoox Flex se cobran de tu billetera (guía «tu billetera, recargas, comisiones y comprobantes»).',
      },
      {
        id: 'flex-sorting',
        titulo: 'Divoox Flex: clasificar el lote en grupos y bolsas',
        resumen:
          'Reparte el camión que llegó en grupos por zona de la ciudad y en bolsas que son tramos seguidos de una ruta. Escanea cada paquete y la pantalla te dice en grande, y en voz alta, a qué bolsa va. Al cerrar la bolsa nace su ruta en orden.',
        explicacion: [
          'Un lote es lo que llega en un camión a una ciudad. Antes de salir a repartir, hay que repartirlo en el almacén: eso es clasificar. Es el mismo trabajo que hacen las estaciones de reparto de los grandes, guiado por la pantalla y sin máquinas.',
          'Los grupos se arman solos por la dirección de cada envío, dentro de un radio desde tu centro de carga: un grupo es un corredor de la ciudad. Cada grupo tiene un número y un color.',
          'Cada grupo se parte en bolsas: la bolsa A son las primeras paradas de la ruta del grupo, la B las siguientes, y así. Una bolsa es siempre un tramo seguido y de un solo grupo: nunca mezcla zonas.',
          'Cada paquete recibe su código de clasificación, por ejemplo «G2-B·14»: grupo 2, bolsa B, parada 14. Puedes imprimir la etiqueta de clasificación con ese código en grande, el color del grupo, el lote y el QR.',
          'Escanea con la cámara del celular o con una pistola lectora conectada a la computadora. Lo que está fuera del radio, sin ubicación o se retira en un punto no entra en ninguna bolsa: la pantalla te dice que lo apartes.',
          'Cuando una bolsa tiene todos sus paquetes, ciérrala: se crea su ruta con las paradas en orden, lista para asignar a un conductor. Si falta alguno, puedes cerrarla sin él: queda apartado y la ruta lleva solo lo que llegó.',
        ],
        capturas: [
          {
            src: '/docs/flex-clasificar-1-es.webp',
            alt: 'Pantalla Clasificar con cuatro grupos de colores y sus bolsas.',
            pie: 'Los grupos del lote, cada uno con su color y sus bolsas.',
          },
          {
            src: '/docs/flex-clasificar-2-es.webp',
            alt: 'Un paquete escaneado: el código G2-B·14 en grande sobre el color azul del grupo 2.',
            pie: 'Al escanear, el destino del paquete en grande.',
          },
          {
            src: '/docs/flex-clasificar-3-es.webp',
            alt: 'La bolsa cerrada con su ruta de veinte paradas en orden.',
            pie: 'Bolsa cerrada: su ruta en orden, lista para asignar.',
          },
        ],
        preguntas: [
          '¿Cómo clasifico un lote en el almacén?',
          '¿Qué significa el código G2-B·14 de la etiqueta?',
          '¿Puedo usar una pistola lectora?',
          '¿Qué hago con un paquete que falta en una bolsa?',
        ],
        pasos: [
          'Crea el lote con los paquetes que llegaron y elige su centro de carga.',
          'Entra en «Clasificar», elige el lote y toca «Clasificar lote».',
          'Escanea cada paquete y ponlo en la bolsa que dice la pantalla.',
          'Con la bolsa completa, toca «Cerrar bolsa» y asigna la ruta a tu conductor.',
        ],
      },
      {
        id: 'flex-operations',
        titulo: 'Divoox Flex: avisos, orden sugerido, capacidad e indicadores de tu operación',
        resumen:
          'Divoox te avisa al celular de lo importante, sugiere el mejor orden de las paradas, revisa si la ruta cabe en el vehículo, avisa a tu propio sistema de cada cambio y te muestra cómo va tu operación.',
        explicacion: [
          'Avisos al celular: el conductor recibe un aviso cuando le ofrecen o le asignan una ruta, cuando a su oferta le quedan pocos minutos, si se la retiran o la cancelan, y cuando autorizas un reintento. Tocar el aviso abre la ruta directamente. Tu equipo recibe un aviso cuando el conductor acepta o rechaza, sale del centro, registra una incidencia, termina sus paradas, vuelve con devoluciones y cierra la ruta. Cada aviso llega una sola vez y nunca lleva el nombre, el teléfono ni la dirección de quien recibe.',
          'Ofertas que vencen solas: si nadie acepta una oferta a tiempo, la ruta vuelve sola a borrador, los paquetes quedan libres para otra ruta y te avisamos. Si el conductor la acepta justo en ese instante, gana una sola de las dos cosas: nunca queda a medias.',
          'Orden sugerido: en el detalle de una ruta que todavía no salió, toca «Sugerir orden». Divoox calcula un recorrido más corto empezando en tu centro, respeta las ventanas horarias de cada entrega y pone primero las paradas que marques como urgentes. Te muestra la distancia aproximada antes y después; es en línea recta, no la distancia de manejo, y no inventa tiempos. Nada cambia hasta que tocas «Aplicar». Una ruta que ya está en la calle no se reordena.',
          'Capacidad del vehículo: en «Vehículos» declaras cuánto carga cada vehículo de tus conductores (paquetes, peso, volumen y el lado más largo de un paquete). Al asignar u ofrecer una ruta con ese vehículo, Divoox te avisa antes si no cabe y solo sigue si lo confirmas. Lo que no declaras queda como «sin dato»: Divoox no adivina.',
          'Integraciones: en «Integraciones» registras la dirección segura (https) de tu sistema y eliges qué cambios quieres recibir: paquete creado, asignado, cargado, en camino, entregado, no entregado o devuelto; ruta asignada, aceptada, en camino o terminada; e incidencias. Divoox le avisa a tu sistema cada vez, firmado con un secreto que se muestra una sola vez. Si tu sistema no responde, reintenta durante casi un día y, si sigue fallando, la integración se pausa sola. Puedes enviar una prueba, ver cada intento y cambiar el secreto sin cortar el servicio.',
          'Operación: en «Operación» ves, para las fechas que elijas, las rutas en la calle, las ofertas abiertas, los paquetes entregados y no entregados, el porcentaje entregado al primer intento, el porcentaje dentro de la ventana horaria (solo si tus envíos tienen ventana), las incidencias por motivo y la duración media de las rutas. Son datos de tu operación: aquí no hay cobros ni pagos.',
        ],
        capturas: [
          {
            src: '/docs/flex-fase3-operacion-es.webp',
            alt: 'Indicadores de la operación en Divoox Flex.',
            pie: 'Los indicadores de tu operación.',
          },
          {
            src: '/docs/flex-fase3-orden-sugerido-es.webp',
            alt: 'Orden sugerido de las paradas en Divoox Flex.',
            pie: 'El orden sugerido de las paradas.',
          },
          {
            src: '/docs/flex-fase3-vehiculos-es.webp',
            alt: 'Capacidad de los vehículos en Divoox Flex.',
            pie: 'La capacidad de cada vehículo.',
          },
          {
            src: '/docs/flex-fase3-integraciones-es.webp',
            alt: 'La pantalla de integraciones en el panel de Divoox Flex.',
            pie: 'Los avisos a tu sistema.',
          },
          {
            src: '/docs/flex-fase3-capacidad-es.webp',
            alt: 'Ruta de Divoox Flex en el panel: al elegir el vehículo avisa que la ruta no cabe (8 paquetes para un vehículo de 6).',
            pie: 'Si la ruta no cabe en el vehículo, te avisa antes de asignarla.',
          },
        ],
        preguntas: [
          '¿Cómo sé cuándo un conductor acepta o termina una ruta?',
          '¿Qué pasa si nadie acepta una oferta de ruta?',
          '¿Cómo ordeno las paradas por el camino más corto?',
          '¿Cómo evito asignar más paquetes de los que caben en un vehículo?',
          '¿Cómo recibe mi sistema los cambios de mis paquetes?',
          '¿Dónde veo cómo va mi operación?',
        ],
        pasos: [
          'En «Vehículos», declara la capacidad de los vehículos de tus conductores.',
          'En el detalle de la ruta, toca «Sugerir orden», revisa la distancia y toca «Aplicar» si te sirve.',
          'Al asignar, elige el vehículo: si la ruta no cabe, decide si la asignas igual.',
          'En «Integraciones», registra la dirección de tu sistema, guarda el secreto y envía una prueba.',
          'En «Operación», elige las fechas y revisa tus indicadores.',
        ],
        nota: 'Las comisiones de Divoox Flex se cobran de tu billetera (guía «tu billetera, recargas, comisiones y comprobantes»).',
      },
      {
        id: 'flex-wallet',
        titulo: 'Divoox Flex: tu billetera, recargas, comisiones y comprobantes',
        resumen:
          'Recargas saldo con tu tarjeta, Divoox descuenta su comisión solo por los paquetes entregados, y ves cada movimiento con su comprobante.',
        explicacion: [
          'Tu billetera tiene tres cifras: el saldo disponible (lo que puedes usar), lo reservado para rutas (la comisión apartada de las rutas que ya salieron) y el total. Todo sale del registro de movimientos de Divoox: nada se suma ni se resta sin dejar su línea.',
          'Recargar: en «Billetera», «Recargar», eliges un importe sugerido (por ejemplo 10, 20, 50 o 100 dólares) u otro dentro de los límites de tu país, y pagas con tu tarjeta en la misma pantalla. El pago lo procesa Stripe; Divoox nunca ve ni guarda el número de tu tarjeta. El saldo se suma solo cuando Stripe confirma el cobro, una sola vez aunque toques dos veces.',
          'Comisiones: tu tarifa aparece en la billetera (por ejemplo, 0,25 dólares por paquete entregado). Al asignar u ofrecer una ruta, Divoox aparta la comisión estimada; si no alcanza, la ruta no sale y te lo dice. Cada paquete entregado se cobra una sola vez, aunque el conductor reintente o el celular se quede sin señal. Lo que no se entregó o no se cargó vuelve a tu disponible al salir y al cerrar la ruta.',
          'Ejemplo: recargas 50 dólares; una ruta de 40 paquetes aparta 10; al entregar los 40 se cobran los 10 y te quedan 40 disponibles. Si hubieras entregado 38, se cobran 9,50 y los otros 0,50 vuelven a tu disponible.',
          'La tarifa queda fija desde que la ruta sale: si la tarifa cambia después, esa ruta se cobra con la que tenía. Las tarifas nunca cambian hacia atrás.',
          'Comprobantes: cada recarga, cada reembolso, cada ajuste y las comisiones de cada ruta tienen su comprobante numerado, con fecha y monto. Lo puedes imprimir o guardar en PDF. Son comprobantes de tu billetera, no facturas fiscales.',
          'Configuración: eliges a partir de qué saldo te avisamos, si también quieres el aviso por correo y, si tu país lo permite, la recarga automática: cuando el disponible baje del umbral, recargamos el importe que elijas con la tarjeta que guardaste (como mucho una vez por hora).',
          'Si un reembolso o un contracargo deja tu billetera con un saldo pendiente, las rutas nuevas no salen hasta que recargues (la próxima recarga paga primero lo pendiente). Las rutas que ya estaban en la calle terminan normal.',
        ],
        capturas: [
          {
            src: '/docs/flex-billetera-es.webp',
            alt: 'Billetera de una empresa en Divoox Flex.',
            pie: 'Tu saldo, recargas y comprobantes.',
          },
        ],
        preguntas: [
          '¿Cómo recargo saldo en Divoox Flex?',
          '¿Cuándo se descuenta la comisión de un paquete?',
          '¿Qué pasa si no me alcanza el saldo para una ruta?',
          '¿Dónde descargo mis comprobantes?',
          '¿Cómo activo la recarga automática?',
        ],
        pasos: [
          'En el panel de tu empresa entra a «Billetera» y mira tu disponible y tu tarifa.',
          'Toca «Recargar saldo», elige el importe y paga con tu tarjeta en la misma pantalla.',
          'Asigna tus rutas como siempre: Divoox aparta la comisión y cobra solo lo entregado.',
          'En «Comprobantes» filtra por fechas y descarga los que necesites.',
          'En «Configuración» elige tu alerta de saldo y, si quieres, la recarga automática.',
        ],
        nota: 'Las recargas con tarjeta se encienden país por país.',
      },
      {
        id: 'flex-panel-tour',
        titulo: 'El panel de Divoox Flex: menú, buscador y tu cuenta',
        resumen:
          'El panel de tu empresa en Divoox Flex va en azul, con un menú por grupos, un buscador, una campana con tus paquetes pendientes y la salida siempre a la vista.',
        explicacion: [
          'Divoox Flex tiene su propio color, el azul de logística, para que sepas de un vistazo que estás en el panel de tu empresa y no en el de comida. Arriba siempre dice «Divoox Flex».',
          'El menú de la izquierda muestra tu empresa y tu rol, y está en tres grupos: «Día a día» (inicio, envíos, rutas, etiquetas, devoluciones e incidencias), «Configuración» (centros, conductores, vehículos, equipo y perfil) y «Más». Solo ves las secciones que tu rol puede usar.',
          'El inicio resume tu operación en tarjetas (envíos, paquetes, entregados, pendientes, conductores, centros y equipo), una gráfica de tus paquetes y tus primeros pasos con su barra de avance.',
          'Arriba tienes el buscador de secciones, la campana con los paquetes pendientes, el idioma, tu cuenta y «Cerrar sesión».',
        ],
        capturas: [
          {
            src: '/docs/flex-panel-inicio-es.webp',
            alt: 'El inicio del panel de Divoox Flex: menú lateral azul con íconos, tarjetas de envíos, paquetes, entregados y pendientes, y los primeros pasos con su barra de avance.',
            pie: 'El inicio de tu empresa: tu operación en tarjetas y tus primeros pasos.',
          },
          {
            src: '/docs/flex-panel-cuenta-es.webp',
            alt: 'El menú de la cuenta abierto en el panel de Divoox Flex, con «Configuración» y «Cerrar sesión».',
            pie: 'Tu cuenta, arriba a la derecha: configuración y cerrar sesión.',
          },
          {
            src: '/docs/flex-panel-menu-celular-es.webp',
            alt: 'El menú del panel de Divoox Flex abierto en un celular, con la empresa, el rol y los grupos «Día a día» y «Configuración».',
            pie: 'En el celular, el menú se abre con el botón de las tres rayas.',
          },
        ],
        preguntas: ['¿Cómo hago para moverme por el panel de Divoox Flex?'],
        pasos: [
          'Entra al panel de Divoox Flex y elige tu empresa.',
          'Usa el menú de la izquierda para ir a envíos, rutas, etiquetas o conductores. En el celular, ábrelo con el botón de las tres rayas.',
          'Escribe en el buscador de arriba para llegar más rápido a una sección.',
          'Para cambiar de empresa, toca «Mis empresas» arriba del menú. Para salir, «Cerrar sesión».',
        ],
      },
      {
        id: 'flex-getting-started',
        titulo:
          'Empieza con Divoox Flex: guía paso a paso para tu empresa, tus conductores y tus clientes',
        resumen:
          'Divoox Flex es la tecnología para que tu empresa reparta sus paquetes con sus propios conductores y vehículos. Esta guía te lleva del registro a la primera entrega, con las pantallas reales.',
        explicacion: [
          'Quién usa qué: tu empresa trabaja en el panel web de Divoox Flex (también se abre en la app Divoox, en Envíos → «Bloque de logística»). Tus conductores usan la app Divoox Driver, en «Mi ruta (paquetes)». Quien recibe el paquete no necesita instalar nada: le llegan avisos con un enlace para seguirlo; si quiere, usa la app Divoox en «Mis paquetes».',
          'Divoox no pone vehículos ni conductores: los pones tú. Sirve igual con camiones, carros o motos (en moto, sobres y cajas pequeñas). Cada vehículo tiene su capacidad y el panel te avisa si una ruta no cabe.',
          '1. Registra tu empresa con sus datos legales reales (número fiscal de tu país, dirección fiscal, representante y teléfono) y tu primer centro de carga: el lugar donde tus conductores recogen los paquetes.',
          '2. En el inicio verás «Primeros pasos»: se marcan solos a medida que avanzas y cada uno tiene su botón.',
          '3. Invita a tus conductores en «Conductores» con su nombre y su celular o correo. Les llega un SMS o un correo con el enlace, y tú también lo ves para mandárselo por WhatsApp. Instalan Divoox Driver, entran con ese mismo celular o correo y aceptan.',
          '4. Carga tus envíos en «Envíos»: uno por uno o cientos a la vez con una planilla CSV (la guardas desde Excel o Google Sheets).',
          '5. Imprime las etiquetas en «Etiquetas» y pega una en cada paquete. Tu conductor las escanea al cargar y al entregar.',
          '6. En «Rutas» toca «Nueva ruta»: eliges los envíos en el orden de las paradas y el centro de donde sale. Te sugerimos el mejor orden.',
          '7. Al crearla se abre su página: asígnala a tu conductor (o ofrécesela con un plazo para aceptar).',
          '8. Tu conductor llega al centro, escanea cada paquete y sale. En cada parada escanea, toma la foto, la firma o el PIN que pidas, y desliza para terminar. No deja entregar lejos de la dirección.',
          '9. Quien recibe recibe los avisos: va en camino, ya llega (con el nombre del conductor, el vehículo y la placa) y entregado, con la prueba. Tú lo sigues todo en «Rutas», parada por parada.',
        ],
        capturas: [
          {
            src: '/docs/flex-tutorial-01-registro-es.webp',
            alt: 'Registro de una empresa en Divoox Flex: datos legales y primer centro de carga.',
            pie: 'Paso 1: registra tu empresa con sus datos reales y tu primer centro.',
          },
          {
            src: '/docs/flex-tutorial-02-inicio-es.webp',
            alt: 'Inicio de la empresa con «Primeros pasos» y su barra de avance en verde.',
            pie: 'Paso 2: el inicio te dice qué falta y te lleva a cada paso.',
          },
          {
            src: '/docs/flex-tutorial-04-invitar-conductor-es.webp',
            alt: 'Invitar a un conductor con su nombre y celular o correo; el enlace aparece para copiarlo o mandarlo por WhatsApp.',
            pie: 'Paso 3: invita a tus conductores; también ves el enlace para WhatsApp.',
          },
          {
            src: '/docs/flex-tutorial-11-invitacion-conductor-es.webp',
            alt: 'La página que abre el conductor: quién lo invita y cómo entrar a Divoox Driver.',
            pie: 'Lo que ve tu conductor al abrir el enlace.',
          },
          {
            src: '/docs/flex-tutorial-05-nuevo-envio-es.webp',
            alt: 'Formulario para crear un envío: quién recibe, dirección, paquetes y forma de entrega.',
            pie: 'Paso 4: carga tus envíos uno por uno…',
          },
          {
            src: '/docs/flex-tutorial-06-importar-es.webp',
            alt: 'Importar envíos desde una planilla CSV, con las columnas aceptadas.',
            pie: '…o cientos a la vez con una planilla CSV.',
          },
          {
            src: '/docs/flex-tutorial-07-etiquetas-es.webp',
            alt: 'Etiquetas listas para imprimir, con código QR y código de barras.',
            pie: 'Paso 5: imprime una etiqueta por paquete.',
          },
          {
            src: '/docs/flex-tutorial-09-nueva-ruta-es.webp',
            alt: 'Crear una ruta: los envíos en orden de paradas y el centro de donde sale.',
            pie: 'Paso 6: arma la ruta con sus envíos y su centro.',
          },
          {
            src: '/docs/flex-tutorial-10-asignar-ruta-es.webp',
            alt: 'La página de la ruta, para asignarla a un conductor propio u ofrecerla.',
            pie: 'Paso 7: asígnala a tu conductor ahí mismo.',
          },
          {
            src: '/docs/flex-tutorial-08-rutas-es.webp',
            alt: 'La lista de rutas con su estado: borrador, asignada, en curso o terminada.',
            pie: 'Paso 8: sigue todas tus rutas desde «Rutas».',
          },
          {
            src: '/docs/flex-tutorial-12-rastreo-es.webp',
            alt: 'El rastreo público de un paquete con su número de seguimiento.',
            pie: 'Quien recibe sigue su paquete sin instalar nada.',
          },
        ],
        preguntas: [
          '¿Cómo empiezo con Divoox Flex?',
          '¿Qué app usa mi empresa, mis conductores y mis clientes?',
          '¿Divoox pone los conductores?',
          '¿Cómo invito a mis conductores?',
        ],
        pasos: [
          'Registra tu empresa y tu primer centro en el panel de empresas.',
          'Invita a tus conductores en «Conductores».',
          'Carga tus envíos e imprime las etiquetas.',
          'En «Rutas» crea la ruta y asígnala a tu conductor.',
          'Sigue cada entrega en «Rutas».',
        ],
        nota: 'Divoox Flex no cobra por ahora. Cada país tiene sus reglas: en Venezuela, por ejemplo, la ubicación del destinatario se confirma antes de salir y se puede cobrar contra entrega.',
      },
      {
        id: 'flex-company-and-team',
        titulo: 'Divoox Flex: tu empresa de paquetería, tu equipo y tus centros',
        resumen:
          'Divoox Flex es la logística de última milla para empresas: registras tu empresa, invitas a tu equipo con permisos y creas los centros desde donde salen los paquetes.',
        explicacion: [
          'Divoox Flex sirve para empresas que mueven muchos paquetes: una tienda en línea, una distribuidora, una empresa de mensajería. Desde el panel (o desde la app Divoox, en Envíos → «Bloque de logística») registras tu empresa con sus datos legales reales —nombre comercial, razón social, país, moneda, número fiscal del país, dirección fiscal, representante y teléfono— y tu primer centro de carga, y te conviertes en su dueño.',
          'Invitas a tu equipo por correo con el rol que le toca a cada quien: administrador de operaciones, operador, finanzas o integración. La persona recibe un enlace que vence en siete días y que solo funciona con su propia cuenta de Divoox, con el correo confirmado. Nadie entra a tu empresa por el simple hecho de registrar un correo.',
          'Los centros de distribución son los lugares desde donde salen los paquetes: una bodega, una tienda, un punto de reparto. Cada envío puede indicar su centro de origen.',
          'Tus conductores se suman por invitación: en «Conductores» escribes su nombre y su celular o correo. Les llega un SMS o un correo con el enlace, y tú también lo ves para mandárselo por WhatsApp. Instalan Divoox Driver, entran con ese mismo celular o correo y aceptan. A los propios les asignas las rutas directamente; a los de la red se las ofreces y ellos las aceptan.',
        ],
        capturas: [
          {
            src: '/docs/flex-panel-inicio-es.webp',
            alt: 'El inicio de una empresa en el panel de Divoox Flex.',
            pie: 'El inicio de tu empresa.',
          },
        ],
        preguntas: [
          '¿Cómo registro mi empresa en Divoox Flex?',
          '¿Cómo invito a alguien de mi equipo?',
          '¿Qué puede hacer cada rol?',
        ],
        pasos: [
          'Entra al panel de empresas y crea tu cuenta de empresa; registra tu empresa con sus datos legales y tu primer centro.',
          'En «Centros» registra tu primer centro de distribución con su dirección.',
          'En «Equipo» escribe el correo de la persona, elige su rol y envía la invitación; ella entra con su cuenta y acepta.',
          'En «Conductores» invita a cada conductor con su nombre y su celular o correo; acepta en Divoox Driver.',
        ],
        nota: 'Las comisiones se cobran del saldo de tu billetera (guía «tu billetera, recargas, comisiones y comprobantes»).',
      },
      {
        id: 'flex-import-and-labels',
        titulo: 'Divoox Flex: crear envíos, importar paquetes desde una hoja y etiquetarlos',
        resumen:
          'Creas envíos uno por uno o importas cientos desde un archivo CSV; cada paquete recibe su código, su etiqueta con QR y código de barras, y su trazabilidad.',
        explicacion: [
          'Un envío es un destino con uno o varios paquetes: quién recibe, la dirección, las instrucciones y, si quieres, tu propio número de orden como referencia.',
          'Para muchos paquetes, importa una hoja CSV. Las columnas pueden ir en español o en inglés: referencia, destinatario, teléfono, dirección, latitud, longitud, instrucciones, paquetes, peso y descripción. Solo son obligatorias el destinatario y la dirección.',
          'Primero ves una previsualización: cuántas filas son válidas y cuáles tienen error (una dirección vacía, una referencia repetida en la hoja o que ya existe). Confirmas y se crean solo las válidas; la misma hoja no se importa dos veces.',
          'Cada paquete tiene un código de seguimiento y una etiqueta con un código QR y un código de barras. Ninguno lleva datos privados: son identificadores que solo tu empresa puede resolver en el panel.',
          'En el detalle de cada paquete ves su trazabilidad: creado, registrado en el centro, preparado, cargado, en tránsito, entregado o devuelto, con la hora y quién lo registró.',
        ],
        capturas: [
          {
            src: '/docs/flex-panel-nuevo-envio-es.webp',
            alt: 'El formulario para crear un envío en el panel de Divoox Flex.',
            pie: 'Crear un envío.',
          },
          {
            src: '/docs/flex-panel-etiquetas-es.webp',
            alt: 'Etiquetas de paquetes con QR y código de barras en Divoox Flex.',
            pie: 'La etiqueta con QR y código de barras.',
          },
          {
            src: '/docs/flex-panel-etiqueta-cobro-es.webp',
            alt: 'Etiqueta con cobro contra entrega en Divoox Flex.',
            pie: 'En Venezuela, la etiqueta dice cuánto cobrar.',
          },
        ],
        preguntas: [
          '¿Cómo importo muchos paquetes a la vez?',
          '¿Qué columnas acepta el archivo?',
          '¿Cómo imprimo las etiquetas?',
        ],
        pasos: [
          'En «Envíos» toca «Nuevo envío» para uno solo, o entra a «Importar» y elige tu archivo CSV.',
          'Revisa la previsualización, corrige las filas con error si quieres, y confirma.',
          'En «Etiquetas» marca los paquetes y toca «Imprimir»: salen dos por hoja, listas para pegar.',
          'Sigue cada paquete en «Paquetes» y registra sus pasos desde el detalle.',
        ],
      },
      {
        id: 'flex-api',
        titulo: 'Divoox Flex: la API para conectar tu sistema',
        resumen:
          'Si tu empresa ya tiene un sistema propio, puede crear y consultar envíos y paquetes directamente con una clave de integración, sin pasar por el panel.',
        explicacion: [
          'En «API» creas una clave de integración. Se muestra una sola vez: cópiala y guárdala en tu sistema. Cada clave tiene permisos acotados (crear envíos, consultarlos, registrar pasos, importar, gestionar centros y lotes) y nunca puede manejar tu equipo ni dinero. Puedes revocarla cuando quieras.',
          'La clave viaja en una cabecera de cada llamada. Las llamadas que crean algo exigen además una clave de idempotencia con un valor único por operación: si repites la misma llamada, recibes la misma respuesta sin duplicar nada. La referencia técnica completa, con las direcciones y los ejemplos, se la entregamos a tu integrador desde el panel.',
          'Operaciones disponibles: crear un envío o varios en una sola llamada (hasta veinticinco), listar y consultar envíos y paquetes, registrar un paso de custodia, obtener los datos de la etiqueta, resolver un código escaneado, importar una hoja en dos pasos (previsualizar y confirmar) y gestionar lotes y rutas en borrador.',
          'Hay un límite de sesenta llamadas por minuto por clave. Los errores vienen en palabras claras, en el idioma que pidas con la cabecera «x-idioma» (en o es).',
          'El destinatario puede consultar el estado de su paquete con su código de seguimiento; esa consulta solo muestra el estado y las fechas, nunca datos personales.',
        ],
        capturas: [
          {
            src: '/docs/flex-panel-claves-es.webp',
            alt: 'Pantalla «Claves de integración (API)» en el panel de Divoox Flex: nombre de la clave y los permisos que tendrá.',
            pie: 'Creas una clave por sistema y eliges solo los permisos que necesita; se muestra una sola vez.',
          },
        ],
        preguntas: [
          '¿Cómo conecto mi sistema con Divoox Flex?',
          '¿Qué puede hacer una clave de API?',
          '¿Cómo evito crear envíos duplicados?',
        ],
        pasos: [
          'En el panel de tu empresa entra a «API», crea una clave con los permisos que necesites y cópiala.',
          'Envía tus llamadas con tu clave y, en las que crean cosas, con una clave de idempotencia única por operación.',
          'Crea envíos con el nombre de quien recibe, la dirección y la cantidad de paquetes; guarda los códigos que vuelven.',
          'Consulta el estado de cada paquete cuando lo necesites y registra sus pasos desde tu sistema.',
        ],
        nota: 'Divoox también puede avisar a tu sistema de cada cambio: lo configuras en «Integraciones» (guía «avisos, orden sugerido, capacidad e indicadores»).',
      },
      {
        id: 'calculator',
        titulo: 'Calculadora: cuánto ganas y cuánto ahorras con Divoox',
        resumen: 'Una calculadora para cada quien: el restaurante, el repartidor y el cliente.',
        explicacion: [
          'En la página «Calculadora» eliges quién eres y mueves los números. Todo se calcula con los precios que Divoox usa hoy en la app y con datos públicos del mercado, y abajo se dice de dónde sale cada uno.',
          'Restaurante: escribes lo que vendes al mes por apps de reparto y ves cuánto te queda con Divoox, con DoorDash y con Uber Eats en el plan equivalente. Con el tamaño de tu ciudad, cuántos restaurantes hay en Divoox y qué parte del mercado logramos, ves también cuántos pedidos al mes te podemos traer.',
          'Repartidor: eliges horas por día, días por semana, cuántas entregas haces por hora, tu propina promedio y la distancia, y ves lo que ganas por entrega, por día, por semana y por mes. Divoox paga lo mismo en todas las ciudades; lo que cambia es cuántos pedidos hay por hora.',
          'Cliente: con cuántos pedidos haces al mes y cuánto gastas en comida, ves cuánto ahorras en la tarifa de servicio frente al 15 % que DoorDash publica en varias ciudades.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-web-calculadora-restaurante-es.webp',
            alt: 'Calculadora de Divoox para restaurantes: con 10.000 dólares de ventas al mes, le quedan 9.250 con Divoox, 8.500 con DoorDash Basic y 8.000 con Uber Eats Lite, y los pedidos que Divoox le puede traer según su ciudad.',
            pie: 'Restaurante: cuánto te queda en cada app y cuántos pedidos te podemos traer.',
          },
        ],
        preguntas: [
          '¿Cuánto gana un restaurante con Divoox?',
          '¿Cuántos clientes le puede traer Divoox a mi restaurante?',
          '¿Cuánto gana un repartidor al día con Divoox?',
          '¿Cuánto me ahorro pidiendo con Divoox?',
          '¿Cuánto mueve Divoox en una ciudad?',
        ],
        pasos: [
          'Entra a divoox.com y toca «Calculadora» en el menú de arriba.',
          'Elige tu pestaña: Restaurante, Repartidor o Cliente.',
          'Cambia los números por los tuyos. Lo que escribes se guarda solo en tu navegador.',
          'Si quieres compartir una pestaña, copia la dirección: lleva la pestaña al final.',
        ],
        nota: 'Son proyecciones, no promesas: dependen de cuánta gente pida en cada ciudad y de cómo crezca Divoox allí.',
      },
      {
        id: 'team-training',
        titulo: 'Capacitación del equipo de lanzamiento',
        resumen:
          'La lista de lectura para cada persona del equipo: qué leer, en qué orden y qué tiene que saber explicar al terminar. Sirve para restaurantes, repartidores, clientes y empresas de paquetería.',
        explicacion: [
          'En cada lanzamiento en frío, el equipo local entrega tablets en los restaurantes, entrena repartidores y atiende a los primeros clientes. Para hacerlo bien, todos tienen que conocer el producto como lo conoce un cliente. Estas guías son el material: cada una explica una función con capturas reales, en español y en inglés.',
          'La tarea es leer las guías de su área, en orden, y al final poder explicarlas con sus propias palabras a un restaurante, a un repartidor o a un cliente. Cada guía tiene su propia dirección: se puede mandar por mensaje y abrir en el celular.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-verificacion-es.webp',
            alt: 'Verificación del dueño y del local en el panel del restaurante.',
            pie: 'Ejemplo de lo que el equipo enseña en la visita al restaurante.',
          },
        ],
        preguntas: ['¿Qué tiene que leer cada persona del equipo antes de un lanzamiento?'],
        pasos: [
          'Todo el equipo: «Un pedido de punta a punta», «El Manager», «El semáforo de cada pedido» y «Comercios y repartidores verificados».',
          'Quien visita restaurantes: «Poner tu restaurante en Divoox», «Verificar tu restaurante», «Tu menú», «Recibir pedidos y la alarma», «Tu tablero», «Regalos y marketing» y «Resumen del día y tu billetera».',
          'Quien entrena repartidores: «Empezar a repartir», «Verificar tu identidad», «Las ofertas», «Los niveles» y «Tu billetera».',
          'Quien atiende clientes: «Cómo hacer tu primer pedido», «Seguir tu pedido en vivo», «Cancelar un pedido», «Mi cuenta» y «Ayuda de una persona real».',
          'Quien atiende empresas de paquetería (Divoox Flex), en este orden: «tu empresa de paquetería, tu equipo y tus centros», «crear envíos, importar paquetes desde una hoja y etiquetarlos», «la ubicación exacta de cada destinatario», «asignar rutas y seguir cada entrega», «Mi ruta: repartir paquetes de empresas con Divoox Driver», «cobro contra entrega en Venezuela», «tu billetera, recargas, comisiones y comprobantes», «avisos, orden sugerido, capacidad e indicadores de tu operación» y «rastrear un paquete con su número de seguimiento».',
          'Al terminar: explicarle a otra persona del equipo, con el celular en la mano, un pedido completo y qué pasa si el restaurante no responde.',
        ],
      },
    ],
  },
  {
    id: 'account',
    titulo: 'Tu cuenta',
    icono: 'proteccion',
    guias: [
      {
        id: 'create-account',
        titulo: 'Crear tu cuenta',
        resumen:
          'Una sola cuenta de Divoox para pedir, conducir y tener tu restaurante, con el mismo correo y la misma contraseña. Se crea en un minuto.',
        explicacion: [
          'En Divoox hay tres puertas de entrada, una por cada forma de usarlo. Quien pide comida se registra en la app de Divoox. Los restaurantes y comercios crean su cuenta en la app Divoox Merchant o en el panel web. Quien conduce o reparte se registra en la app Divoox Driver.',
          'Tu cuenta es una sola. Si ya eres conductor y quieres pedir, entra a la app de Divoox con tu mismo correo y tu misma contraseña: la app te ofrece «Activar mi cuenta de cliente». Si ya pides y quieres conducir, entra a Divoox Driver igual y toca «Empezar mi registro de conductor». Lo explicamos en «Una cuenta para todo».',
          'En las tres se pide lo mismo: tu nombre, dónde vives, tu correo, tu celular y una contraseña, que puedes ver con el ojito antes de guardarla. En la app de Divoox y en Divoox Driver vas paso a paso, una pregunta por pantalla, como en las apps grandes: «¿Cómo te llamas?», «¿Dónde vives?», «¿Cuál es tu correo?», «¿Cuál es tu celular?», «Crea tu contraseña» y «Último paso». En «¿Dónde vives?» puedes tocar «Usar mi ubicación» y la app elige tu ciudad; si no la encuentra, la eliges tú. Arriba ves cuántos pasos te faltan en una barra verde, y abajo tienes «Atrás» y «Siguiente».',
          'El celular es obligatorio: sin él no se crea la cuenta. Al tocar «Crear mi cuenta», la app te lleva directo a «Confirma tu celular», con un código de 6 números por WhatsApp o SMS. Hasta que lo escribas, la cuenta no queda lista. Si cierras la app y vuelves, te vuelve a pedir el código; no te deja en la portada. Si el código no te llega, puedes pedirlo por SMS, cambiar el número o escribir a soporte.',
          'Si algo falta o está mal, el paso no avanza: la casilla se marca en rojo con lo que pasa a su lado, y junto al botón te decimos qué revisar. Si se te cierra la pantalla a mitad de camino, al volver estás en el mismo paso y con todo lo que habías escrito (menos la contraseña, que por tu seguridad nunca se guarda).',
          'Nada se envía solo. Al tocar «Continuar» ves «Revisa tus datos»: tu correo arriba y en grande, porque ahí te mandamos el enlace para activar tu cuenta, y debajo tus demás datos, cada uno con «Editar». Si el correo parece mal escrito (por ejemplo «gmial.com»), te sugerimos el correcto y lo cambias con un toque. Tu cuenta se crea solo cuando tocas «Crear mi cuenta». Si te equivocas en algo, tocas «Editar» (o «Editar datos») y vuelves al formulario con todo lo que escribiste, sin empezar de cero.',
          'Mientras ves «Revisa tus datos», tu cuenta todavía no existe: la pantalla te lo dice arriba. Si sales ahí, no se creó nada. Y si al tocar «Siguiente» o «Continuar» alguna casilla está mal, junto al botón te decimos cuál («Revisa lo marcado en rojo: Celular»), para que no tengas que buscarla.',
          'Al entrar, si algo falla te decimos exactamente qué pasó. «No hay ninguna cuenta con ese correo» quiere decir que con ese correo no se ha creado ninguna cuenta: revisa que esté bien escrito o toca «Crear cuenta» y el correo ya va puesto. «La contraseña no es correcta» quiere decir que la cuenta existe pero la contraseña no: toca «¿Olvidaste tu contraseña?». Por tu seguridad, después de varios intentos con la contraseña equivocada pausamos la entrada a esa cuenta por 15 minutos.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-registro-es.webp',
            alt: 'Primer paso de «Crear cuenta» en la app de Divoox: la barra verde «Paso 1 de 6», la pregunta «¿Cómo te llamas?», el nombre escrito, el cumpleaños y los botones «Atrás» y «Siguiente».',
            pie: 'Te registras paso a paso: primero tu nombre.',
          },
          {
            src: '/docs/registro-cliente-ciudad-ubicacion-es.webp',
            alt: 'El paso «¿Dónde vives?» con la ventana «Elige tu país» y el botón «Usar mi ubicación» arriba de la lista de países.',
            pie: 'Si no sabes cómo se llama tu ciudad en la lista, toca «Usar mi ubicación» y la app la elige.',
          },
          {
            src: '/docs/recorrido-pasos-registro-cliente-error-es.webp',
            alt: 'El primer paso sin nombre: la casilla en rojo con «Escribe tu nombre.» y, junto al botón «Siguiente», «Revisa lo marcado en rojo: Nombre.».',
            pie: 'Si falta algo, el paso no avanza y te decimos qué revisar.',
          },
          {
            src: '/docs/recorrido-pasos-registro-cliente-3-es.webp',
            alt: 'El paso «¿Cuál es tu celular?» con el país del celular, el número y la casilla para recibir mensajes de texto.',
            pie: 'Una pregunta por pantalla; la barra verde te dice cuánto falta.',
          },
          {
            src: '/docs/recorrido-pasos-registro-cliente-5-es.webp',
            alt: 'El «Último paso» con el código de invitación opcional, la casilla de los términos marcada y el botón «Continuar».',
            pie: 'En el último paso aceptas los términos y sigues a revisar tus datos.',
          },
          {
            src: '/docs/recorrido-restaurante-registro-es.webp',
            alt: 'Formulario para crear la cuenta de restaurante en el panel de Divoox, con tu nombre, correo, celular y contraseña.',
            pie: 'El restaurante crea su cuenta en el panel web o desde la app, como prefiera.',
          },
          {
            src: '/docs/recorrido-repartidor-registro-es.webp',
            alt: 'Primer paso de «Crear cuenta» en Divoox Driver: la barra verde «Paso 1 de 5», «¿Cómo te llamas?» y los botones «Atrás» y «Siguiente».',
            pie: 'Quien conduce se registra igual, paso a paso, en la app Divoox Driver.',
          },
          {
            src: '/docs/recorrido-registro-revisa-tus-datos-es.webp',
            alt: 'La pantalla «Revisa tus datos» con el correo arriba y en grande, debajo el nombre y el celular cada uno con «Editar», y los botones «Crear mi cuenta» y «Editar datos».',
            pie: 'Antes de crear tu cuenta revisas tus datos; el correo va arriba y en grande.',
          },
          {
            src: '/docs/acceso-correo-sin-cuenta-es.webp',
            alt: 'Pantalla «Entrar» de Divoox con el aviso «No hay ninguna cuenta con ese correo.» debajo del correo y el botón «Crear cuenta» debajo de «Entrar».',
            pie: 'Si el correo no tiene cuenta te lo decimos, y con «Crear cuenta» la creas con ese mismo correo.',
          },
          {
            src: '/docs/acceso-clave-incorrecta-es.webp',
            alt: 'Pantalla «Entrar» de Divoox con el aviso «La contraseña no es correcta.» debajo de la contraseña y el botón «¿Olvidaste tu contraseña?» debajo de «Entrar».',
            pie: 'Si la cuenta existe pero la contraseña no, tienes a mano «¿Olvidaste tu contraseña?».',
          },
        ],
        preguntas: [
          '¿Cómo me registro en Divoox?',
          '¿Cómo creo una cuenta de restaurante?',
          '¿Cómo creo una cuenta de repartidor?',
        ],
        pasos: [
          'Para pedir: abre la app de Divoox, toca «¿Eres nuevo? Crea tu cuenta», completa tus datos (nombre, dónde vives, correo, celular y contraseña), toca «Continuar», revisa que tu correo esté bien escrito y toca «Crear mi cuenta». Al crearla, confirma tu celular con el código de 6 números; hasta que lo escribas, la cuenta no queda lista. Si pones tu cumpleaños, tus restaurantes favoritos te pueden mandar un regalo.',
          'Para tu restaurante: entra a divoox.com, toca «Panel», luego «¿Tu restaurante aún no está en Divoox? Crea tu cuenta», y completa tus datos.',
          'Para repartir: abre la app Divoox Driver, toca «¿Eres nuevo? Crea tu cuenta» y completa tus datos.',
          'El correo se confirma en segundo plano. Mientras tanto, ya puedes usar Divoox.',
        ],
      },
      {
        id: 'zone-group',
        titulo: 'Grupo de tu zona: la bienvenida al crear tu cuenta en la app Divoox',
        resumen:
          'Al crear tu cuenta en la app Divoox o en la web, te damos la bienvenida a Divoox en tu ciudad y te invitamos al grupo de WhatsApp de tu zona, donde te explicamos cómo empezar. Después lo tienes en «Mi cuenta», en «Grupo de tu zona».',
        explicacion: [
          'Cuando terminas de crear tu cuenta, la app te muestra una sola vez «Te damos la bienvenida a Divoox en» y el nombre de tu ciudad, con la invitación al grupo de WhatsApp de tu zona.',
          'Toca «Entrar al grupo»: se abre WhatsApp con el grupo. Ahí el equipo de Divoox en tu ciudad, con el Gerente de Zona, te explica cómo pedir, qué servicios hay y las novedades de tu zona.',
          'Si prefieres entrar después, toca «Ahora no». La ventana no vuelve a salir, ni en la app ni en la web.',
          'El grupo queda siempre a mano: abre «Mi cuenta» y toca «Grupo de tu zona».',
          'La ventana solo sale si tu zona tiene su grupo de WhatsApp. Si tu ciudad todavía no lo tiene, no ves nada y la app funciona igual.',
        ],
        capturas: [
          {
            src: '/docs/bienvenida-grupo-app-es.webp',
            alt: 'La bienvenida en la app Divoox al crear la cuenta: el ícono de WhatsApp, «Te damos la bienvenida a Divoox en Ciudad Ejemplo», la invitación al grupo y los botones «Entrar al grupo» y «Ahora no».',
            pie: 'Sale una sola vez, al crear tu cuenta. Los datos de la imagen son de ejemplo.',
          },
          {
            src: '/docs/bienvenida-grupo-app-cuenta-es.webp',
            alt: '«Mi cuenta» en la app Divoox con «Grupo de tu zona» arriba, con el ícono de WhatsApp y «Divoox en Ciudad Ejemplo, en WhatsApp».',
            pie: 'Siempre en «Mi cuenta»: «Grupo de tu zona».',
          },
        ],
        preguntas: [
          '¿Cómo entro al grupo de WhatsApp de Divoox en mi ciudad?',
          '¿Dónde encuentro el grupo de mi zona?',
          '¿Por qué no me salió la invitación al grupo?',
        ],
        pasos: [
          'Crea tu cuenta en la app Divoox o en la web.',
          'En la bienvenida, toca «Entrar al grupo».',
          'Para volver al grupo: «Mi cuenta» → «Grupo de tu zona».',
        ],
      },
      {
        id: 'map-colors',
        titulo: 'Colores del mapa: de día y de noche',
        resumen:
          'El mapa de Divoox cambia solo: azul de día y oscuro de noche. Y si prefieres uno fijo, lo eliges en tu cuenta.',
        explicacion: [
          'Todos los mapas de Divoox (el seguimiento de tu pedido o de tu viaje, el mapa para marcar tu dirección, el de los locales para recoger y los de Divoox Driver) tienen dos estilos. De día van en tonos azules, con las calles blancas bien marcadas. De noche se oscurecen, con las avenidas principales en azul claro, para que la pantalla no te encandile.',
          'El cambio es automático: el mapa sabe a qué hora anochece y amanece en el lugar que estás mirando. También se oscurece si tu teléfono o tu computadora están en modo oscuro.',
          'El repartidor o el conductor aparece siempre con el símbolo de Divoox, que se distingue igual de bien sobre el mapa de día y sobre el de noche. Tu casa y el local siguen con sus puntos de siempre.',
        ],
        capturas: [
          {
            src: '/docs/mapa-ajuste-cuenta-es.webp',
            alt: 'La cuenta en la app de Divoox con la tarjeta «Colores del mapa» y sus tres opciones: Automático, Claro y Oscuro.',
            pie: 'En tu cuenta eliges Automático, Claro u Oscuro.',
          },
          {
            src: '/docs/mapa-dia-en-camino-es.webp',
            alt: 'El seguimiento de un pedido con el mapa de día, en tonos azules, y el repartidor marcado con el símbolo de Divoox.',
            pie: 'De día: tonos azules y calles blancas.',
          },
          {
            src: '/docs/mapa-noche-en-camino-es.webp',
            alt: 'El mismo seguimiento con el mapa de noche, en tonos oscuros con las avenidas principales en azul claro.',
            pie: 'De noche: oscuro, con las avenidas en azul claro.',
          },
          {
            src: '/docs/mapa-ajuste-conductor-es.webp',
            alt: 'El perfil de Divoox Driver con la tarjeta «Colores del mapa» y sus tres opciones.',
            pie: 'En Divoox Driver el ajuste está en «Cuenta» → «Mis datos y vehículo».',
          },
        ],
        preguntas: [
          '¿Por qué el mapa se puso oscuro?',
          '¿Cómo dejo el mapa siempre claro?',
          '¿Cómo pongo el mapa en modo noche?',
        ],
        pasos: [
          'Abre tu cuenta: en la app de Divoox, la pestaña «Mi cuenta»; en Divoox Driver, la pestaña «Cuenta» y luego «Mis datos y vehículo».',
          'Busca la tarjeta «Colores del mapa».',
          'Toca «Automático» para que cambie solo según la hora, «Claro» para dejarlo siempre de día u «Oscuro» para dejarlo siempre de noche.',
          'Listo: todos los mapas cambian al momento y tu elección queda guardada en ese teléfono o navegador.',
          'En el iPhone, la app usa el mapa de Apple: cambia igual entre claro y oscuro, con los colores propios de Apple.',
        ],
      },
      {
        id: 'install-from-browser',
        titulo: 'Instalar Divoox desde el navegador del celular',
        resumen:
          'Sin pasar por la tienda: abre Divoox en Chrome o en Safari, agrégalo a tu pantalla de inicio y se abre a pantalla completa, como una app.',
        explicacion: [
          'Las tres apps de Divoox también funcionan en el navegador del celular: Divoox para pedir (divoox.com/app), Divoox Driver para repartir (divoox.com/driver) y Divoox Merchant para tu restaurante (divoox.com/restaurant). En iPhone es la forma de tener Divoox sin descargar nada, y en Android sirve para quien prefiere no instalar nada desde la tienda.',
          'Al agregarla a tu pantalla de inicio queda con su nombre, su ícono y su color, y se abre a pantalla completa, sin la barra del navegador. Entras con la misma cuenta de siempre.',
          'Avisos al celular: instalada desde el navegador, Divoox también te avisa con la app cerrada, si lo permites. El restaurante ve la explicación al abrir su sesión, el repartidor al conectarse y el cliente después de hacer su pedido: toca «Activar avisos» y acepta la ventana del celular. Nunca te lo pedimos sin que toques el botón.',
          'En Android (Chrome) los avisos funcionan en el navegador o con la app agregada a la pantalla de inicio. En iPhone (iOS 16.4 o superior) solo funcionan con Divoox agregada a la pantalla de inicio y abierta desde ese ícono: en Safari, sin agregarla, no existen, y la app te lo explica en una línea. Si dijiste que no, los vuelves a encender en la configuración del sitio (el candado junto a la dirección) o, en iPhone, en Configuración, Notificaciones, Divoox.',
          'Sin permitir los avisos (o en iPhone sin agregar Divoox a inicio) no te llegan: en ese caso deja Divoox abierto para ver cada pedido nuevo. Además, instalada así el repartidor no manda su ubicación con la pantalla apagada (lleva la app abierta mientras reparte) y el código de recogida del restaurante se escribe en vez de escanearse con la cámara. En Android, la app de Google Play no tiene esos límites.',
        ],
        capturas: [
          {
            src: '/docs/iphone-web-abrir-es.webp',
            alt: 'Safari en un iPhone con Divoox abierta en divoox.com/app.',
            pie: '1. Abre divoox.com/app en Safari (para conducir, divoox.com/driver).',
          },
          {
            src: '/docs/iphone-web-menu-es.webp',
            alt: 'El menú de Safari abierto con «Compartir» arriba.',
            pie: '2. Toca el botón de las tres rayas, junto a la dirección, y después «Compartir».',
          },
          {
            src: '/docs/iphone-web-vermas-es.webp',
            alt: 'Las opciones de compartir de Safari con «Agregar a Inicio».',
            pie: '3. Toca «Ver más» y después «Agregar a Inicio».',
          },
          {
            src: '/docs/iphone-web-agregar-es.webp',
            alt: 'La ventana «Agregar a Inicio» con el nombre Divoox, la dirección divoox.com/app, «Abrir como app web» encendido y el botón «Agregar».',
            pie: '4. Deja encendido «Abrir como app web» y toca «Agregar».',
          },
          {
            src: '/docs/iphone-web-inicio-es.webp',
            alt: 'La pantalla de inicio del iPhone con el ícono de Divoox.',
            pie: '5. Listo: Divoox queda en tu pantalla de inicio y se abre como una app.',
          },
          {
            src: '/docs/recorrido-instalar-cliente-navegador-es.webp',
            alt: 'La app de Divoox abierta en el navegador del celular, con «Entregar en», el buscador y el aviso «Entra para pedir».',
            pie: 'Divoox para pedir, abierta en el navegador del celular.',
          },
          {
            src: '/docs/recorrido-instalar-driver-navegador-es.webp',
            alt: 'La app Divoox Driver abierta en el navegador del celular, en la pantalla «Entrar» con la etiqueta «Para conductores».',
            pie: 'Divoox Driver, para repartir, también se abre desde el navegador.',
          },
          {
            src: '/docs/recorrido-instalar-restaurante-navegador-es.webp',
            alt: 'La app Divoox Merchant abierta en el navegador del celular, en la pantalla para entrar con el correo y la contraseña del restaurante.',
            pie: 'Divoox Merchant, para recibir los pedidos de tu restaurante.',
          },
          {
            src: '/docs/recorrido-avisos-web-android-es.webp',
            alt: 'La app Divoox Merchant en el navegador con la tarjeta «Entérate de cada pedido aunque la app esté cerrada», el botón verde «Activar avisos» y «Ahora no».',
            pie: 'Antes de pedir el permiso, la app explica para qué son los avisos. La ventana del celular sale solo al tocar «Activar avisos».',
          },
          {
            src: '/docs/recorrido-avisos-web-iphone-es.webp',
            alt: 'La misma tarjeta en un iPhone, que explica que los avisos funcionan con Divoox agregada a la pantalla de inicio.',
            pie: 'En iPhone, primero agregas Divoox a tu pantalla de inicio y la abres desde ese ícono.',
          },
          {
            src: '/docs/recorrido-web-avisos-restaurante-computadora-es.webp',
            alt: 'El panel de Divoox Merchant abierto en una computadora con la tarjeta «Entérate de cada pedido aunque la app esté cerrada», el botón verde «Activar avisos» y «Ahora no».',
            pie: 'En la computadora del restaurante, la misma tarjeta: los avisos llegan aunque la pestaña esté cerrada.',
          },
        ],
        preguntas: [
          '¿Cómo instalo Divoox en mi iPhone si no está en la App Store?',
          '¿Puedo usar Divoox sin descargarla de la tienda?',
          '¿Cómo agrego Divoox a la pantalla de inicio?',
          '¿Qué no funciona en la versión del navegador?',
          '¿Me llegan avisos con Divoox instalada desde el navegador?',
        ],
        pasos: [
          'Abre la dirección de tu app en el navegador del celular: divoox.com/app para pedir, divoox.com/driver para repartir o divoox.com/restaurant para tu restaurante.',
          'En iPhone (Safari): toca el botón de las tres rayas junto a la dirección, después «Compartir», «Ver más» y «Agregar a Inicio». Deja encendido «Abrir como app web» y toca «Agregar».',
          'En Android (Chrome): toca los tres puntos de arriba a la derecha y elige «Instalar app» o «Agregar a la pantalla principal», y confirma.',
          'Busca el ícono de Divoox en tu pantalla de inicio y ábrelo: se abre a pantalla completa. Entra con tu cuenta.',
          'Cuando la app te lo explique, toca «Activar avisos» y acepta: así te llegan los pedidos con la app cerrada. Si repartes, igual lleva Divoox abierto mientras trabajas para que tu ubicación siga llegando.',
        ],
        nota: 'Los menús «Compartir», «Agregar a Inicio» e «Instalar app» son del celular y pueden cambiar un poco de nombre según la versión. Si no los ves, actualiza el navegador.',
      },
      {
        id: 'password',
        titulo: 'Recupera tu cuenta por WhatsApp o correo',
        resumen:
          'Te mandamos un código de 6 números por WhatsApp (lo más rápido) o por correo. Vence en 5 minutos y sirve una sola vez.',
        capturas: [
          {
            src: '/docs/recuperar-cuenta-inicio-es.webp',
            alt: 'Página «Recupera tu cuenta» de Divoox con «Con mi celular» y «Con mi correo», el código de país, la casilla del celular, las opciones «Por WhatsApp» (Recomendado) y «Por correo», y el botón «Mandarme el código».',
            pie: 'Escribe tu celular o tu correo y elige cómo recibir el código. WhatsApp va primero.',
          },
          {
            src: '/docs/recuperar-cuenta-codigo-es.webp',
            alt: 'Página «Escribe el código» de Divoox con el aviso de que el código vence en 5 minutos, la casilla «Código de 6 números», el botón «Verificar el código» y, debajo de «¿No te llegó?», los botones «Mándamelo por SMS» y «Mándamelo por correo».',
            pie: 'Escribe el código. ¿No te llegó? Pídelo por SMS o por correo con un toque.',
          },
          {
            src: '/docs/recuperar-cuenta-clave-es.webp',
            alt: 'Página «Crea tu contraseña nueva» de Divoox con «Contraseña nueva» y «Repite la contraseña», cada una con el ojito para verla, y el botón «Guardar contraseña».',
            pie: 'Crea tu contraseña nueva. Con el ojito ves lo que escribes.',
          },
          {
            src: '/docs/recorrido-restaurante-clave-es.webp',
            alt: 'Tarjeta «Contraseña» en la configuración de Divoox con la contraseña actual, la nueva y su repetición, cada una con el ojito para verla.',
            pie: 'Si la recuerdas, la cambias en «Configuración» con el ojito para ver lo que escribes.',
          },
        ],
        preguntas: [
          '¿Qué hago si olvidé mi contraseña?',
          '¿Cómo recupero mi cuenta por WhatsApp?',
          '¿Cómo cambio mi contraseña?',
        ],
        pasos: [
          'En la pantalla de entrar, toca «¿Olvidaste tu contraseña?».',
          'Toca «Con mi celular» o «Con mi correo» y escríbelo. Si es tu celular, elige primero el país.',
          'Elige cómo recibir el código. «Por WhatsApp» es lo más rápido: el mensaje trae el botón «Copiar código». «Por correo» te sirve si estás fuera del país. Toca «Mandarme el código».',
          'Escribe el código de 6 números y toca «Verificar el código». Vence en 5 minutos y sirve una sola vez.',
          '¿No te llegó? Toca «Mándamelo por SMS» o «Mándamelo por correo». Nunca te quedas sin camino.',
          'Si tu celular está en más de una cuenta (por ejemplo, la de cliente y la de Driver), elige cuál recuperar.',
          'Escribe tu contraseña nueva dos veces y toca «Guardar contraseña». Cerramos las sesiones abiertas y te avisamos por tu otro canal que se cambió.',
        ],
        nota: 'Por tu seguridad, la página nunca dice si un celular o un correo tiene cuenta: siempre responde «Si la cuenta existe, te enviamos un código». El código llega solo a un celular o un correo ya confirmados. Puedes pedir hasta 3 códigos por hora y escribirlo hasta 5 veces. Si no tienes cuenta, toca «Crear cuenta».',
      },
      {
        id: 'confirm-email',
        titulo: 'Confirmar tu correo',
        resumen:
          'Tu cuenta queda lista con tu celular confirmado por código. El correo se confirma después, cuando quieras: una franja te lo recuerda sin frenarte.',
        capturas: [
          {
            src: '/docs/recorrido-cliente-aviso-correo-es.webp',
            alt: 'Portada de la app de Divoox con la franja «Confirma tu correo», la dirección a la que llegó el enlace, «Puedes seguir usando la app: confírmalo cuando quieras», «Mandar el enlace otra vez» y «¿Correo equivocado? Cámbialo».',
            pie: 'Al crear tu cuenta, la portada te recuerda confirmar el correo con una franja que no estorba.',
          },
          {
            src: '/docs/recorrido-cliente-franja-cambiar-correo-es.webp',
            alt: 'La franja «Confirma tu correo» abierta con las casillas «Correo nuevo» y «Tu contraseña, para confirmar» y el botón «Cambiar el correo y mandar el enlace».',
            pie: '¿Escribiste mal el correo? Lo cambias ahí mismo, con tu contraseña.',
          },
          {
            src: '/docs/recorrido-cliente-franja-correo-verificado-es.webp',
            alt: 'Portada de la app de Divoox con el aviso verde «Tu correo quedó verificado».',
            pie: 'Al tocar el enlace del correo, la franja se pone verde sola.',
          },
          {
            src: '/docs/recorrido-repartidor-franja-correo-es.webp',
            alt: 'Inicio de Divoox Driver con la franja «Confirma tu correo» arriba de los demás pasos del registro.',
            pie: 'En Divoox Driver es igual: sigues tu registro y confirmas el correo cuando quieras.',
          },
          {
            src: '/docs/recorrido-cliente-confirma-correo-es.webp',
            alt: 'Pantalla «Confirma tu correo» de la app de Divoox con la dirección a la que llegó el enlace y los botones «Ya lo confirmé», «Mandar el enlace otra vez» y «¿Correo equivocado? Cámbialo».',
            pie: 'Solo si tu celular no se pudo confirmar con el código, la app te pide el correo confirmado antes de pagar.',
          },
          {
            src: '/docs/recorrido-restaurante-correo-es.webp',
            alt: 'Tarjeta «Correo» en la configuración de Divoox con el aviso «Tu correo todavía no está confirmado» y el enlace «Volver a mandar el enlace».',
            pie: 'En «Configuración» ves si tu correo está confirmado y pides el enlace otra vez.',
          },
        ],
        preguntas: [
          '¿Cómo confirmo mi correo?',
          'No me llegó el correo de confirmación, ¿qué hago?',
          '¿Puedo pedir sin confirmar el correo?',
        ],
        pasos: [
          'Mira restaurantes y menús sin cuenta. Cuando vayas a pagar, entra o crea tu cuenta.',
          'Al crear tu cuenta, confirma tu celular con el código de 6 números que te llega por WhatsApp o SMS. Con eso tu cuenta queda lista: ya puedes pedir y pagar.',
          'El correo se confirma en segundo plano. En la portada verás la franja «Confirma tu correo» con la dirección que escribiste; puedes seguir usando la app. Busca en ese correo el mensaje «Confirma tu correo de Divoox» (mira también en spam) y toca el enlace en tu teléfono. En la página que se abre, toca «Abrir la app de Divoox».',
          'La app se da cuenta sola y la franja dice «Tu correo quedó verificado». Confirmarlo sirve para que tus recibos y los avisos de tu cuenta te lleguen.',
          '¿No te llegó o se venció? Toca «Mandar el enlace otra vez» en la franja: te mandamos un enlace nuevo, aunque el anterior ya haya vencido (cada enlace dura dos días).',
          '¿Escribiste mal el correo? Toca «¿Correo equivocado? Cámbialo», escribe el bueno y tu contraseña, y te mandamos el enlace ahí.',
          'Si la dirección no existe o no recibe correos, la franja te lo dice en rojo («No pudimos entregar el correo a esta dirección») y abre sola la casilla para cambiarla. Si el correo no pudo salir por un problema nuestro, también te lo decimos y puedes intentarlo otra vez en unos minutos: nunca verás «Te mandamos un enlace nuevo» si no salió.',
          'Si tu celular no se pudo confirmar porque el código no tiene por dónde llegarte, la app te pide el correo confirmado al ir a pagar, con la pantalla «Confirma tu correo». Al tocar el enlace, te dice «Tu correo quedó verificado» y sigues con tu pedido.',
        ],
      },
      {
        id: 'text-messages',
        titulo: 'Mensajes de texto (SMS): cómo aceptarlos o dejarlos',
        resumen:
          'Una casilla propia, sin marcar, al crear tu cuenta y en «Mi cuenta». Solo recibes SMS de tu cuenta y tus pedidos si la marcas tú.',
        capturas: [
          {
            src: '/docs/sms-consentimiento-es.webp',
            alt: 'Pantalla «Crear cuenta» de Divoox con la casilla de términos y, aparte y sin marcar, la casilla «Mensajes de texto (SMS)».',
            pie: 'La casilla de mensajes de texto va aparte de la de términos y viene sin marcar.',
          },
        ],
        preguntas: [
          '¿Cómo dejo de recibir mensajes de texto de Divoox?',
          '¿Tengo que aceptar los SMS para pedir?',
        ],
        pasos: [
          'Al crear tu cuenta verás dos casillas. La primera es para aceptar los Términos y la Política de privacidad. La segunda, «Mensajes de texto (SMS)», es aparte y viene sin marcar.',
          'Si la marcas, Divoox te avisa por mensaje de texto de tu cuenta y tus pedidos: códigos de verificación, el estado del pedido y avisos de la entrega. No mandamos publicidad por SMS.',
          'No es obligatoria: puedes crear tu cuenta y pedir sin marcarla. Igual te llegan los avisos dentro de la app.',
          'Para cambiar de idea, ve a «Mi cuenta» y marca o desmarca la casilla de mensajes de texto. También puedes responder STOP a cualquier mensaje para darte de baja, START para volver y HELP para pedir ayuda.',
          'La cantidad de mensajes depende de tus pedidos y pueden aplicar tarifas de mensajes y datos de tu operador. Más detalles en la página divoox.com/sms-consent.',
        ],
      },
      {
        id: 'delete',
        titulo: 'Borrar tu cuenta',
        resumen:
          'Desde los tres puntos de «Mi cuenta», sin salir de la app. Se borran tus datos personales.',
        capturas: [
          {
            src: '/docs/recorrido-cliente-borrar-cuenta-es.webp',
            alt: 'Ventana «Borrar la cuenta» dentro de la app de Divoox, con la palabra BORRAR escrita y el botón «Borrar mi cuenta».',
            pie: 'Escribe BORRAR y toca «Borrar mi cuenta». Todo pasa dentro de la app.',
          },
          {
            src: '/docs/recorrido-cliente-cuenta-borrada-es.webp',
            alt: 'Aviso «Tu cuenta quedó borrada» con el botón «Entendido».',
            pie: 'La app te confirma que la cuenta quedó borrada.',
          },
          {
            src: '/docs/recorrido-web-borrar-cuenta-es.webp',
            alt: 'Página «Borrar tu cuenta de Divoox» con el botón «Borrar mi cuenta ahora» y la primera opción explicada.',
            pie: 'Sin la app, también puedes borrarla desde esta página.',
          },
        ],
        preguntas: ['¿Cómo borro mi cuenta?'],
        pasos: [
          'En la app, ve a «Mi cuenta», abre los tres puntos y toca «Borrar mi cuenta».',
          'Se abre una ventanita encima, sin salir de la app. Escribe BORRAR y toca «Borrar mi cuenta».',
          'La app te dice «Tu cuenta quedó borrada». Al tocar «Entendido», vuelves a la pantalla de entrar.',
          'Se borran tu nombre, correo, teléfono, fecha de nacimiento, las direcciones de tus pedidos y el texto de tus calificaciones. Los importes de los pedidos quedan sin tu nombre, por obligaciones de impuestos. No se puede deshacer.',
          'Sin la app: escribe a soporte+divoox@windoce.com desde el correo de tu cuenta y la borramos en un máximo de 30 días.',
        ],
      },
      {
        id: 'send-screenshot-to-support',
        titulo: 'Cómo mandar una captura a soporte',
        resumen:
          'En «Mis casos de ayuda» puedes adjuntar hasta tres capturas de pantalla por mensaje, para que el equipo vea exactamente lo que ves tú.',
        explicacion: [
          'Una captura vale más que muchas palabras: muestra el error, el pedido o la pantalla tal como la ves. Divoox la guarda en privado: la ve el equipo de soporte, con un enlace que vence, y también la lee nuestra asistente, salvo que hayas elegido que te atienda una persona (en la app, solo si diste tu permiso).',
          'Primero toma la captura en tu celular: en iPhone, botón lateral y subir volumen a la vez; en Android, encendido y bajar volumen a la vez. Queda en tu galería.',
          'Abre tu caso en «Mis casos de ayuda» (clientes: en tu cuenta; repartidores: en Soporte; restaurantes: en Configuración) y toca «Adjuntar captura». Elige hasta tres imágenes de tu galería.',
          'Antes de enviar ves la miniatura de cada una; si te equivocaste, toca «Quitar». Puedes escribir un mensaje o mandar solo las capturas.',
          'Se aceptan JPG, PNG y WebP, hasta 10 MB cada una. Antes de guardarlas les quitamos los datos ocultos (la ubicación y el modelo del teléfono). Desde la app, el iPhone ya las manda en JPG. Las fotos HEIC (el formato del iPhone) no las guardamos porque llevan tu ubicación: si mandas una desde la web, te lo decimos al momento; mándala en JPG (en el iPhone: Ajustes → Cámara → Formatos → Más compatible) o haz una captura de pantalla. Si la señal falla al subir, lo que escribiste y las capturas siguen en pantalla para volver a intentarlo.',
        ],
        capturas: [
          {
            src: '/docs/cliente-casos-ayuda-es.webp',
            alt: 'Mis casos de ayuda en Mi cuenta de la app Divoox, con un caso respondido.',
            pie: 'Tus casos de ayuda están en Mi cuenta, con su estado.',
          },
          {
            src: '/docs/cliente-caso-con-captura-es.webp',
            alt: 'Un caso de ayuda abierto con la captura adjunta y la respuesta de soporte.',
            pie: 'Adjuntas hasta tres capturas por mensaje y soporte te responde en el mismo caso.',
          },
        ],
        preguntas: [
          '¿Cómo mando una captura de pantalla a soporte?',
          '¿Quién puede ver mis capturas?',
          '¿Cuántas capturas puedo mandar?',
        ],
        pasos: [
          'Toma la captura de lo que quieres mostrar.',
          'Abre tu caso en «Mis casos de ayuda».',
          'Toca «Adjuntar captura» y elige hasta tres imágenes.',
          'Revisa las miniaturas y toca «Enviar».',
        ],
        nota: 'Tus capturas no se publican: las ve el equipo de soporte de Divoox y nuestra asistente, salvo que hayas elegido que te atienda una persona (en la app, solo si diste tu permiso).',
      },
      {
        id: 'support',
        titulo: 'Ayuda de una persona real, con tu propio enlace',
        resumen:
          'Reporta un problema desde la app o escríbenos: cada caso tiene su conversación privada, y te avisamos por correo cada vez que respondemos.',
        explicacion: [
          'Cuando algo sale mal, lo último que quieres es repetir la historia. Por eso cada reporte abre un caso con su propio enlace privado: ahí ves lo que escribiste, lo que te respondemos y puedes contestar cuando quieras, desde cualquier dispositivo.',
          'El enlace es largo a propósito, para que nadie lo pueda adivinar, y no aparece en los buscadores. Si el reporte es de un pedido, el número del pedido viaja solo: no hace falta explicarlo.',
          'Los restaurantes tienen además una burbuja de ayuda en su panel, con respuestas al instante y la opción de hablar con una persona.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-ticket-es.webp',
            alt: 'Conversación privada de un reporte en Divoox: el mensaje del cliente y la respuesta del equipo de Divoox, con la casilla para responder.',
            pie: 'Tu caso tiene su propia página privada: ves la respuesta y contestas desde ahí.',
          },
          {
            src: '/docs/recorrido-version-cliente-es.webp',
            alt: 'Final de «Mi cuenta» en la app de clientes de Divoox, con la línea gris «Versión … · commit» debajo de «Cerrar sesión».',
            pie: 'Clientes: la versión está al final de «Mi cuenta».',
          },
          {
            src: '/docs/recorrido-version-driver-es.webp',
            alt: 'Final de «Mis datos y vehículo» en Divoox Driver, con la línea gris «Versión … · commit» debajo de «Tu cuenta».',
            pie: 'Repartidores: en «Cuenta» → «Mis datos y vehículo», al final.',
          },
          {
            src: '/docs/recorrido-version-restaurante-app-es.webp',
            alt: 'Final de «Más» en la app Divoox Merchant, con la línea gris «Versión … · commit» debajo de «Cerrar sesión».',
            pie: 'Comercios: al final de «Más».',
          },
        ],
        preguntas: [
          '¿Cómo hablo con una persona de Divoox?',
          '¿Cómo reporto un problema con un pedido?',
        ],
        pasos: [
          'Desde un pedido, toca «¿Problemas con tu pedido? Cuéntanos». Repartidores: «Tengo un problema». Comercios: los tres puntos del pedido, «Reportar un problema».',
          'Escribe qué pasó y envíalo. Te llega un correo con el enlace a tu caso.',
          'Cuando respondamos, te avisamos al celular y por correo con «Te respondimos tu caso» y su número.',
          'En la app, entra a «Mis casos de ayuda» (en tu cuenta; repartidores: en Soporte; restaurantes: en Configuración) para leer la respuesta y contestar sin salir de la app.',
          'También puedes escribir a soporte+divoox@windoce.com (repartidores: soporte+divoox.driver@windoce.com; restaurantes: soporte+divoox.restaurantes@windoce.com).',
          'Si te preguntamos qué versión tienes: está al final de tu cuenta, en gris, por ejemplo «Versión 0.1.47 (47)»: el último número cambia con cada actualización de la tienda (repartidores: al final de Perfil; restaurantes: al final de Más). En la web, en el pie de la página.',
        ],
      },
      {
        id: 'social-media',
        titulo: 'Síguenos en redes: Facebook, Instagram, TikTok y YouTube',
        resumen:
          'Divoox publica sus videos y novedades en Facebook, Instagram, TikTok y YouTube. Los cuatro íconos están en el pie de la web y en tu cuenta, en las tres apps.',
        explicacion: [
          'En la web, al final de cada página, el bloque «Síguenos» tiene los cuatro íconos. En la portada, arriba del pie, la franja «Mira nuestros videos» tiene los mismos.',
          'Cada ícono abre la cuenta oficial de Divoox en una pestaña nueva, sin cerrar la página que estabas viendo.',
          'En las apps (Divoox, Divoox Driver y Divoox Merchant) la fila «Síguenos en redes» está al final de tu cuenta, justo antes de «Cerrar sesión». Clientes: Mi cuenta. Repartidores: Perfil. Comercios: Más.',
          'Al tocar un ícono en el celular, se abre la app de esa red si la tienes instalada; si no, se abre en el navegador.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-web-redes-pie-es.webp',
            alt: 'Pie de la web de Divoox con el bloque «Síguenos» y los íconos de Facebook, Instagram, TikTok y YouTube.',
            pie: 'En la web: «Síguenos», al final de cada página.',
          },
          {
            src: '/docs/recorrido-web-redes-franja-es.webp',
            alt: 'Franja «Mira nuestros videos» de la portada de Divoox con los cuatro íconos de las redes.',
            pie: 'En la portada: «Mira nuestros videos», arriba del pie.',
          },
          {
            src: '/docs/recorrido-version-cliente-es.webp',
            alt: 'Mi cuenta en la app Divoox con la fila «Síguenos en redes» y sus cuatro íconos, antes de «Cerrar sesión».',
            pie: 'Clientes: al final de Mi cuenta.',
          },
          {
            src: '/docs/recorrido-version-driver-es.webp',
            alt: 'Perfil de Divoox Driver con la fila «Síguenos en redes» antes de «Cerrar sesión».',
            pie: 'Repartidores: al final de Perfil.',
          },
          {
            src: '/docs/recorrido-version-restaurante-app-es.webp',
            alt: 'Pestaña Más de la app Divoox Merchant con la fila «Síguenos en redes» antes de «Cerrar sesión».',
            pie: 'Comercios: al final de Más.',
          },
        ],
        preguntas: [
          '¿Divoox tiene Instagram?',
          '¿Dónde veo los videos de Divoox?',
          '¿Cómo sigo a Divoox en TikTok o YouTube?',
        ],
        pasos: [
          'En la web: baja hasta el pie y toca el ícono de la red en «Síguenos».',
          'En la app: abre tu cuenta (Mi cuenta, Perfil o Más) y baja hasta «Síguenos en redes».',
          'Toca el ícono: se abre la app de la red o el navegador.',
        ],
      },
    ],
  },
];

const en: SeccionDocs[] = [
  {
    id: 'courses',
    titulo: 'Courses and presentations',
    icono: 'presentacion',
    guias: [
      {
        id: 'customers-presentation',
        titulo: 'Customer presentation',
        resumen:
          'What’s new for ordering on Divoox: scheduling, ordering again, “You might like”, group orders and sharing tracking.',
        explicacion: [
          'Six slides with real app screens, to show anyone how to order better.',
          'Use it on social media, send it on WhatsApp or present it in a talk.',
        ],
        descargas: [
          {
            texto: 'Download the customer presentation (PDF)',
            href: '/docs/presentaciones/divoox-customers-en.pdf',
          },
        ],
        capturas: [
          {
            src: '/docs/presentacion-clientes-en.webp',
            alt: 'The cover of the Divoox presentation for customers, with the logo and the title.',
            pie: 'The cover of the presentation for customers.',
          },
          {
            src: '/docs/presentacion-clientes-2-en.webp',
            alt: 'A slide from the Divoox presentation for customers, with a real app screen next to the explanation.',
            pie: 'Each slide shows a real app screen with its explanation.',
          },
        ],
        preguntas: ['Do you have a Divoox presentation for customers?'],
        pasos: ['Tap “Download”.', 'Open it full screen or share it.'],
      },
      {
        id: 'restaurants-presentation',
        titulo: 'Restaurant presentation',
        resumen:
          'The slides for talks with restaurants: what a restaurant gets from each Divoox tool.',
        explicacion: [
          'Scheduled and group orders, returning and new customers, the dashboard, printed kitchen tickets, the POS connection and reviews.',
          'Each slide shows the real screen the restaurant will use.',
        ],
        descargas: [
          {
            texto: 'Download the restaurant presentation (PDF)',
            href: '/docs/presentaciones/divoox-restaurants-en.pdf',
          },
        ],
        capturas: [
          {
            src: '/docs/presentacion-restaurantes-en.webp',
            alt: 'The cover of the Divoox presentation for restaurants, with the logo and the title.',
            pie: 'The cover of the presentation for restaurants.',
          },
          {
            src: '/docs/presentacion-restaurantes-2-en.webp',
            alt: 'A slide from the Divoox presentation for restaurants, with a real app screen next to the explanation.',
            pie: 'Each slide shows a real app screen with its explanation.',
          },
        ],
        preguntas: [
          'Do you have a Divoox presentation for restaurants?',
          'What should I show a restaurant in a talk?',
        ],
        pasos: [
          'Tap “Download”.',
          'Present it in the talk or send it afterwards by WhatsApp or email.',
        ],
      },
      {
        id: 'salespeople-presentation',
        titulo: 'Course for salespeople',
        resumen:
          'How to sell Divoox to a restaurant and support them from sign-up to their first order.',
        explicacion: [
          'What you sell and what the restaurant gets, how to show what it costs with the calculator on the website (without making up numbers), sign-up, their checklist to open, a menu that sells and their first order.',
          'It’s the study material for every salesperson before going out, and it works for running the course.',
        ],
        descargas: [
          {
            texto: 'Download the course for salespeople (PDF)',
            href: '/docs/presentaciones/divoox-salespeople-en.pdf',
          },
        ],
        capturas: [
          {
            src: '/docs/presentacion-vendedores-en.webp',
            alt: 'The cover of the Divoox presentation for salespeople, with the logo and the title.',
            pie: 'The cover of the presentation for salespeople.',
          },
          {
            src: '/docs/presentacion-vendedores-2-en.webp',
            alt: 'A slide from the Divoox presentation for salespeople, with a real app screen next to the explanation.',
            pie: 'Each slide shows a real app screen with its explanation.',
          },
        ],
        preguntas: ['How do I sell Divoox to a restaurant?', 'What do I do on the first visit?'],
        pasos: [
          'Read it all before your first visit.',
          'On the visit, open the calculator and sign up with the restaurant.',
        ],
      },
      {
        id: 'drivers-presentation',
        titulo: 'Driver presentation',
        resumen:
          'How you earn with Divoox: going online, offers, shifts, top driver, safety and earnings.',
        explicacion: [
          'To recruit drivers or for the welcome talk, with the real screens of the Divoox Driver app.',
        ],
        descargas: [
          {
            texto: 'Download the driver presentation (PDF)',
            href: '/docs/presentaciones/divoox-drivers-en.pdf',
          },
        ],
        capturas: [
          {
            src: '/docs/presentacion-repartidores-en.webp',
            alt: 'The cover of the Divoox presentation for drivers, with the logo and the title.',
            pie: 'The cover of the presentation for drivers.',
          },
          {
            src: '/docs/presentacion-repartidores-2-en.webp',
            alt: 'A slide from the Divoox presentation for drivers, with a real app screen next to the explanation.',
            pie: 'Each slide shows a real app screen with its explanation.',
          },
        ],
        preguntas: ['Do you have a presentation for drivers?'],
        pasos: ['Tap “Download”.', 'Share it with anyone who wants to deliver with Divoox.'],
      },
      {
        id: 'presentations',
        titulo: 'All presentations',
        resumen:
          'All four Divoox presentations as PDFs, for customers, restaurants, salespeople and drivers.',
        descargas: [
          {
            texto: 'Download the customer presentation (PDF)',
            href: '/docs/presentaciones/divoox-customers-en.pdf',
          },
          {
            texto: 'Download the restaurant presentation (PDF)',
            href: '/docs/presentaciones/divoox-restaurants-en.pdf',
          },
          {
            texto: 'Download the course for salespeople (PDF)',
            href: '/docs/presentaciones/divoox-salespeople-en.pdf',
          },
          {
            texto: 'Download the driver presentation (PDF)',
            href: '/docs/presentaciones/divoox-drivers-en.pdf',
          },
        ],
        capturas: [
          {
            src: '/docs/presentacion-clientes-en.webp',
            alt: 'The cover of the Divoox presentation for customers, with the logo and the title.',
            pie: 'The cover of the presentation for customers.',
          },
          {
            src: '/docs/presentacion-restaurantes-en.webp',
            alt: 'The cover of the Divoox presentation for restaurants, with the logo and the title.',
            pie: 'The cover of the presentation for restaurants.',
          },
          {
            src: '/docs/presentacion-repartidores-en.webp',
            alt: 'The cover of the Divoox presentation for drivers, with the logo and the title.',
            pie: 'The cover of the presentation for drivers.',
          },
          {
            src: '/docs/presentacion-vendedores-en.webp',
            alt: 'The cover of the Divoox presentation for salespeople, with the logo and the title.',
            pie: 'The cover of the presentation for salespeople.',
          },
        ],
        preguntas: ['Where are the Divoox presentations?'],
        pasos: ['Pick the one you need.'],
      },
    ],
  },
  {
    id: 'ordering',
    titulo: 'Ordering',
    icono: 'pizza',
    guias: [
      {
        id: 'where-divoox-works',
        titulo: 'Is Divoox in my area? Notify me when it arrives',
        resumen:
          'Anyone, in any country, can create an account. If Divoox isn’t in your area yet, the app tells you and emails you the day it arrives.',
        explicacion: [
          'You create your account once and it works anywhere Divoox is available.',
          'When you enter an address we don’t reach yet, the app tells you clearly and offers “Notify me when it arrives.” With your location, the app already knows your city, county and state: you just tap the button. If you don’t share your location, type your city or town (not just the state). The notice goes to your account’s email.',
          'On the website you can also tap “Use my location” to see your city on the map before signing up. If you own a business, we ask for its name, what it sells, its address and its phone, so we can call you the day we open.',
          'Every request counts: we open first in the cities where the most people and restaurants ask.',
        ],
        capturas: [
          {
            src: '/docs/cliente-avisame-en.webp',
            alt: 'The Divoox app with the notice “We’re not in your area yet” and the “Notify me when it arrives” form.',
            pie: 'If we’re not there yet, you sign up right there with your city.',
          },
          {
            src: '/docs/cliente-avisame-listo-en.webp',
            alt: 'Green confirmation: “Done. We’ll email you when Divoox arrives in your city.”',
            pie: 'The confirmation stays on the same screen.',
          },
        ],
        preguntas: [
          'Is Divoox available in my area?',
          'How do I find out when Divoox comes to my city?',
        ],
        pasos: [
          'Open Divoox and enter your address.',
          'If you see “We’re not in your area yet,” check your city under “Notify me when it arrives” (or type it if you didn’t share your location).',
          'Tap the button. We’ll write to your account’s email the day we open.',
        ],
      },
      {
        id: 'shop-stores',
        titulo: 'Shop at the grocery store, pharmacy or liquor store',
        resumen:
          'In Grocery, Pharmacy, Liquor and More you see the stores near you, search a product in all of them at once and choose what happens if something is out.',
        explicacion: [
          'Divoox isn’t just food. Tap Grocery, Pharmacy, Liquor or More on the home screen to see the stores near your address: open and closest first, with how many products they carry and how long they take.',
          'At the top there’s a search that looks in every store at once: type “milk” and see which store has it, at what price and how far away. Tap the result to go into that store.',
          'Inside the store, products are grouped by aisle (drinks, dairy, pantry…), just like at the supermarket. Each product shows its photo, its price and, when it’s on sale, the old price crossed out. Sold-out items don’t show up.',
          'Fruit, vegetables and meat sold by weight show an estimated price: the store weighs them while preparing your order and you pay the actual weight (see “Items sold by weight: you pay the actual weight”). If a product contains alcohol or tobacco, the order is handed to you, never left at the door, and the driver asks for ID: you must be 21 or older.',
          'Alcohol can only be ordered during the hours each state’s law allows: in Florida, from 7:00 a.m. to midnight; in Michigan, from 7:00 a.m. to 2:00 a.m., and on Sundays from noon. Outside those hours, the product shows when it becomes available and can’t be added; the rest of the store works as usual. You can also schedule the order for later.',
          'In the cart you choose, item by item, what happens if the store doesn’t have it: refund it, get something similar at no extra charge, have them ask you in the order chat, or “Choose one”: you search the same store for the exact item you want instead. If you don’t choose, it’s refunded.',
          'With “Choose one,” the store sees your replacement while preparing the order. If yours is out, they bring the one you chose without asking you again, and we never charge you more than you authorized: if it costs less, we refund the difference. If they don’t have the one you chose either, we refund what you paid for that item.',
          'If you chose to be asked and the store is out of an item, it can suggest up to three replacements with their price. Tap the one you want and you’re done, no chat needed. If the replacement costs more, you pay the same as the original; if it costs less, we refund the difference. You can also remove it or cancel everything.',
          'Stores open city by city. If yours isn’t open yet, the service won’t show up in your app until it opens.',
        ],
        capturas: [
          {
            src: '/docs/tiendas-cliente-tienda-en.webp',
            alt: 'A store inside the Divoox app, with its aisles, the search bar and products with their prices.',
            pie: 'The store by aisle, with the search bar on top and the + button on every product.',
          },
          {
            src: '/docs/tiendas-cliente-carrito-en.webp',
            alt: 'A store cart in the Divoox app, with the choice of what happens if each item is out.',
            pie: 'In the cart you choose what happens if each item is out.',
          },
          {
            src: '/docs/tiendas-cliente-reemplazo-en.webp',
            alt: 'A store cart in the Divoox app with “Choose one” selected and the chosen replacement: “If it’s out, we’ll bring: Avocados.”',
            pie: 'With “Choose one” you search the same store for the exact replacement you want.',
          },
          {
            src: '/docs/tiendas-panel-pedido-en.webp',
            alt: 'The order in the store dashboard, with a note on each item; one says “If out: Avocados (chosen by the customer).”',
            pie: 'The store sees your replacement while preparing the order.',
          },
        ],
        preguntas: [
          'How do I shop at a grocery store or pharmacy with Divoox?',
          'How do I search a product in every store?',
          'What happens if the store doesn’t have an item I ordered?',
          'Why does the produce price say “estimated”?',
        ],
        pasos: [
          'On the home screen, tap Grocery, Pharmacy, Liquor or More, then “See stores nearby.”',
          'Pick a store, or type the product in the search bar to see it in all of them.',
          'Tap + on each product you want.',
          'Open the cart and choose what happens if each item is out.',
          'Pay as usual and follow your order in “Orders.”',
        ],
      },
      {
        id: 'weighted-items',
        titulo: 'Items sold by weight: you pay the actual weight',
        resumen:
          'Fruit, vegetables and meat are ordered at an estimated weight and charged at what they actually weigh, never more than 15% over.',
        explicacion: [
          'At the grocery store, bananas, avocados or meat never weigh exactly the same. That’s why on Divoox these items show an estimated price: the average weight times the store’s price per pound or per kilo.',
          'When you pay, we hold a little more than the total on your card: the estimated total plus a 15% margin on the items sold by weight. It’s a hold, not a charge. The cart shows exactly how much is held before you pay.',
          'While preparing your order, the store weighs each item and enters the actual weight. The total updates on its own: if it weighs less, you pay less; if it weighs a bit more, you pay that bit more, but never more than 15% over the estimate. If the store has more than that, it takes some off or marks it as missing.',
          'At delivery we charge the actual total and release the rest of the hold. In your order, the receipt shows each item with “Estimated weight → actual weight” and what it cost, so you can see where every cent comes from.',
          'That’s how the big grocery delivery apps do it: hold a little more when you order and charge only what’s delivered. If you pay the driver in cash or by transfer, the rule is the same: you pay the actual total shown in your order.',
        ],
        capturas: [
          {
            src: '/docs/tiendas-cliente-retencion-en.webp',
            alt: 'A store cart in the Divoox app, with the total and the amount held on the card for items sold by weight.',
            pie: 'Before paying you see how much is held on your card.',
          },
          {
            src: '/docs/tiendas-panel-peso-en.webp',
            alt: 'A store order in the Divoox dashboard, with the “Actual weight” field and the “Save weight” button.',
            pie: 'The store weighs the item and enters the actual weight.',
          },
          {
            src: '/docs/tiendas-cliente-peso-real-en.webp',
            alt: 'An order receipt in the Divoox app, with the estimated and actual weight of the bananas.',
            pie: 'Your receipt shows the estimated and actual weight of each item.',
          },
        ],
        preguntas: [
          'Why does the price of fruit say “estimated”?',
          'Why is more than the total held on my card?',
          'How much more can I be charged for the weight?',
          'Where do I see how much my items weighed?',
        ],
        pasos: [
          'Add items sold by weight: the price you see is the estimate.',
          'In the cart, check how much is held on your card and pay.',
          'The store weighs each item while preparing your order.',
          'At delivery, the actual weight is charged; the rest of the hold is released.',
          'Open your order to see the estimated and actual weight on the receipt.',
        ],
      },
      {
        id: 'order-alerts-and-calls',
        titulo: 'Your order alerts and how to call the driver without sharing your number',
        resumen:
          'We let you know when the driver is 5 minutes away, when to come out (if you chose hand delivery) and when they’re at your door, also by SMS. And you can call them with a masked number.',
        explicacion: [
          'While your order is on the way, the app alerts you: “Arriving in 5 minutes” when the driver is about 5 minutes away; “Come out to meet your driver” at 2 minutes if you chose hand delivery; “Almost here” a block away; and “Your driver is at your door” on arrival.',
          'The “at your door” and “can’t find you” alerts also reach you by text message (SMS) on your account’s mobile number, in case your phone is on silent or has no data.',
          'If you need to talk to the driver, tap “Call the driver (masked number)”: we call you first and, when you answer, connect you with them. Neither of you sees the other’s number: you both see Divoox’s number. The driver can call you the same way.',
          'The order chat is still there to write without calling.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-llamar-en.webp',
            alt: 'Order on the way in the customer app with the “Call the driver (masked number)” button and the notice “We’re calling you now. Answer and we’ll connect you with your driver.”',
            pie: 'You call without sharing your number: Divoox connects you.',
          },
        ],
        preguntas: [
          'How do I know when my order arrives?',
          'Can I call the driver?',
          'Does the driver see my phone number?',
        ],
        pasos: [
          'Keep your account’s phone nearby: alerts come through the app and by SMS.',
          'If you chose hand delivery, come out when you see “Come out to meet your driver.”',
          'To talk, tap “Call the driver (masked number)” and answer the call.',
        ],
      },
      {
        id: 'my-orders-and-reorder',
        titulo: 'Your orders: history, receipt and reorder',
        resumen:
          'In the Orders tab you see each order with its status and total, open the full receipt and order the same again with one tap.',
        explicacion: [
          'The Orders tab (bottom bar, second one) lists all your orders, newest first, with date, status and total. The ones in progress say “In progress”.',
          'Each order shows the store’s photo, the date, how many items it had and its status in color: green if delivered, blue if in progress and gray if canceled. “View receipt” opens the order with the breakdown: food, delivery, service, tax (where it applies in your city), tip and total, plus tracking and rating.',
          '“Order again” builds your cart again with the same items, quantities and options, at today’s prices. If any is no longer available, we tell you which one and add the rest.',
          'It works with stores too (grocery, pharmacy and more), including what you chose to do if an item is missing.',
          'When an order is finished, its screen shows “Order again”, which does the same. On the home screen, the “Order again” row shows the last places you got an order from: one tap and it’s in your cart.',
          'If you had another cart half done, we ask before replacing it.',
        ],
        capturas: [
          {
            src: '/docs/cliente-pedir-otra-vez-en.webp',
            alt: 'The Divoox app home with the “Order again” row and the last order from a store.',
            pie: 'On the home screen, “Order again” repeats an order with one tap.',
          },
          {
            src: '/docs/recorrido-cliente-ticket-en.webp',
            alt: 'A Divoox order receipt in the app.',
            pie: 'Your order receipt, always at hand.',
          },
          {
            src: '/docs/recorrido-cliente-mi-cuenta-en.webp',
            alt: 'The My account screen in the Divoox app, with your orders.',
            pie: 'Your orders live in My account.',
          },
        ],
        preguntas: [
          'Where do I see my past orders?',
          'How do I order the same again?',
          'Where is the receipt?',
        ],
        pasos: [
          'Tap Orders in the bottom bar.',
          'Tap “View receipt” or “Order again.” If the order is in progress, tap “Track my order.”',
          'If you reorder, review the cart and pay as usual.',
        ],
      },
      {
        id: 'schedule-an-order',
        titulo: 'Schedule an order for later',
        resumen:
          'Pick the day and the half hour when you want your order, from one hour ahead up to six days out.',
        explicacion: [
          'In the cart, under “When do you want it?”, tap “Schedule”. You see the days and, below, the half-hour windows when the restaurant or store is open.',
          'The price and delivery fee are the same as ordering now. Your card is authorized when you order and charged on delivery, as always.',
          'The restaurant sees your order marked “Scheduled” with its time, and 45 minutes before it gets an alert to start preparing it so it arrives within your window. The driver gets it in time for that.',
          'Your order screen shows “Scheduled for” with the day and time. Until the restaurant accepts it, you can cancel and get your money back.',
          'You can’t schedule on the store’s holidays or outside its hours.',
        ],
        capturas: [
          {
            src: '/docs/cliente-programar-en.webp',
            alt: 'The Divoox cart with “When do you want it?”: as soon as possible or schedule, the days and the half-hour windows.',
            pie: 'Pick the day and the half hour; your window stays highlighted.',
          },
        ],
        preguntas: [
          'Can I order food for tomorrow?',
          'Does scheduling cost more?',
          'How far ahead can I schedule?',
        ],
        pasos: [
          'Build your cart as usual.',
          'Under “When do you want it?”, tap “Schedule”.',
          'Pick the day and window, and pay.',
        ],
      },
      {
        id: 'group-order',
        titulo: 'Group order: everyone picks their own',
        resumen:
          'Build one order for the office, family or friends: share a link, each person adds their items and you pay for everything together.',
        explicacion: [
          'On the restaurant menu, or on a store page (grocery, pharmacy and more), tap “Start a group order”. Your group order opens with a “Share the link” button. In stores, each item keeps what you chose to do if it’s out.',
          'Each person opens the link with their Divoox account, taps “Add my items” and picks from the menu as usual, with their options. Their items show with their name.',
          'Everyone can remove their own items. You, who started the order, can remove any item.',
          'If you want, set a closing time (in 30 minutes, 1 hour or 2 hours). At that time nobody can add more and we let you know so you can review and pay.',
          'When everyone is in, tap “Close and pay”: nobody can add more, the items move to your cart at today’s prices and you pay as usual. If something is no longer available, we tell you and it isn’t charged.',
        ],
        capturas: [
          {
            src: '/docs/cliente-grupo-boton-en.webp',
            alt: 'A restaurant menu in the Divoox app with the “Start a group order” link under the name.',
            pie: 'On the restaurant menu, tap “Start a group order.”',
          },
          {
            src: '/docs/cliente-grupo-en.webp',
            alt: 'The group order screen in the Divoox app, with the closing time, the share-link button, and the add-items button.',
            pie: 'Share the link, pick a closing time, and everyone adds their own items.',
          },
        ],
        preguntas: [
          'How do I order for several people?',
          'Who pays for a group order?',
          'Do the others need an account?',
        ],
        pasos: [
          'On the menu, tap “Start a group order”.',
          'Share the link; everyone adds their items.',
          'Tap “Close and pay” and pay from your cart.',
        ],
      },
      {
        id: 'share-tracking',
        titulo: 'Share your order tracking',
        resumen:
          'Send a link so someone else can see how your order is going, without an account and without seeing your details.',
        explicacion: [
          'On your order screen, tap “Share tracking” and choose who to send it to.',
          'Whoever opens the link sees the order status, which restaurant it’s from, the arrival window (“Arrives between…”) and, once it’s on the way, the driver’s name, where they are on the map, and how long ago it updated. If the driver’s signal is lost, the link says so too.',
          'They don’t see your address, your name or what you paid. The link turns off on its own when the order is delivered or canceled.',
        ],
        capturas: [
          {
            src: '/docs/cliente-compartir-seguimiento-en.webp',
            alt: 'Order tracking in the Divoox app, with the map, the order details, and the “Share tracking” link.',
            pie: '“Share tracking” is right below the order details.',
          },
          {
            src: '/docs/recorrido-cliente-sin-senal-en.webp',
            alt: 'The order on its way with the “We lost your driver’s signal” notice and their last known location on the map.',
            pie: 'If the driver loses signal, we tell you instead of showing a dot that looks live.',
          },
        ],
        preguntas: ['How do I show someone where my order is?', 'What does the other person see?'],
        pasos: ['Open your order.', 'Tap “Share tracking”.', 'Send it by WhatsApp, text or email.'],
      },
      {
        id: 'you-might-like',
        titulo: '“You might like”: new restaurants for you',
        resumen:
          'On the home screen we show open, nearby restaurants of the kind of food you already ordered that you haven’t tried yet.',
        explicacion: [
          'Once you’ve received an order, the home screen adds the “You might like” row, below “Order again”.',
          'It shows restaurants of the same kind of food you ordered (pizza, sushi, Cuban food…), open now, nearest first. The ones you already tried don’t repeat here: they’re in “Order again”.',
          'If you haven’t ordered yet, the row doesn’t appear and you see the usual list.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-te-puede-gustar-en.webp',
            alt: 'The Divoox app home screen with the “You might like” row under “Order again”: an open pizza place nearby the person hasn’t tried yet.',
            pie: 'Under “Order again” you’ll see “You might like,” with new places serving the kind of food you already ordered.',
          },
        ],
        preguntas: ['Why am I seeing these restaurants?'],
        pasos: ['Open the home screen.', 'Swipe the “You might like” row and tap one.'],
      },
      {
        id: 'favorites',
        titulo: 'Favorites: save your restaurants',
        resumen:
          'Tap a restaurant’s heart to save it to Favorites and find it instantly next time.',
        explicacion: [
          'In the restaurant list every card has a heart. Tapping it saves the restaurant; tapping again removes it.',
          'The Favorites tab (bottom bar, third one) shows your saved ones with their type of food and whether they’re open now. Tap one to see its menu.',
          'Your favorites are saved to your account: you see them on any phone you sign in to.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-favoritos-en.webp',
            alt: 'Favorites screen in the customer app with a saved restaurant, its type of food and whether it is open.',
            pie: 'Your saved restaurants, ready to order again.',
          },
        ],
        preguntas: ['How do I save a restaurant?', 'Where are my favorites?'],
        pasos: ['Tap the heart on the restaurant card.', 'Open them from the Favorites tab.'],
      },
      {
        id: 'saved-addresses',
        titulo: 'Your saved places: Home, Work and your own',
        resumen:
          'Save Home, Work and the places you go often, with a name, an icon and the exact spot. It’s one list for every service: Moto, Car, Delivery and Food.',
        explicacion: [
          'Below “Where to?” (and below “Deliver to” in Delivery) there’s a row you can swipe: Home, Work, your places and, at the end, a “+”. Tapping a place sets it as the destination.',
          '“+” opens a sheet: type the name, pick one of eight icons (home, work, school, gym, heart, star, store, hospital) and mark the address with the fixed pin on the map, with “I’m here” and a landmark. “Save” turns on once there’s a name and an address.',
          'If Home or Work don’t have an address yet, tapping them opens the same sheet with the name already filled in.',
          'To edit or delete a place, press and hold it. “Delete place” is inside the three dots and asks you to confirm; it’s removed from every service and your past trips and orders don’t change.',
          'It’s the same list you see in the Food cart (“Your addresses”): a place you save in Moto also works for ordering food, with its exact spot and landmark.',
          'If the app closes while you’re typing a new place, you’ll find it just as you left it.',
        ],
        capturas: [
          {
            src: '/docs/inicio-nuevo-lugar-en.webp',
            alt: '“New place” sheet: the name box, the eight icons and “Search the address and mark the door”, with the “Save” button.',
            pie: 'A name, an icon and the exact spot: that’s how you save a place.',
          },
          {
            src: '/docs/inicio-nuevo-borrar-en.webp',
            alt: 'Options for a saved place: its icon, name and address, the three dots with “Delete place” and the “Edit” button.',
            pie: 'Press and hold a place to edit or delete it.',
          },
          {
            src: '/docs/inicio-nuevo-destino-en.webp',
            alt: '“Where to?” screen: the box to type, “Set destination on map”, the row of saved places and the recent list.',
            pie: 'In “Where to?” your places are at the top, one tap away.',
          },
        ],
        preguntas: [
          'How do I save my home or work?',
          'How do I delete a saved place?',
          'Do my places work for Food too?',
        ],
        pasos: [
          'In Moto, Rides or Delivery, tap “+” in the row of places.',
          'Type the name, pick an icon and mark the address on the map.',
          'Tap “Save”. Next time, tap it in the row and it becomes the destination.',
        ],
      },
      {
        id: 'exact-spot',
        titulo: 'The exact spot: “I’m here,” the fixed pin and your landmark',
        resumen:
          'On long avenues, an address alone isn’t enough. Move the map to your door, tap “I’m here” if you’re already there, and add a landmark: the driver comes straight to you.',
        explicacion: [
          'When you pick an address, Divoox shows a map with a pin fixed in the center, like the big delivery and ride apps. You don’t tap the pin: you drag the map until its tip sits right on your door. The address of that spot appears at the top and updates on its own.',
          'If you’re already there, tap the big “I’m here” button and the map jumps to where you are. If your phone doesn’t let us know your location, we tell you in plain words and you can still move the map by hand.',
          'Under the map there are two optional fields: “Landmark” (for example, “black gate across from the bakery”) and “House or apartment.” Both reach the driver together with the address.',
          'When you tap “Confirm this spot,” the app offers to save photos of your door. If you tap “Not now,” you go back to the home screen with your address ready: you never get stuck on an empty screen.',
          'The same fixed pin is used when you order food, mark where a ride picks you up, set your trip destination, send packages, and on the web page where you confirm where you receive a package.',
          'In Moto, Car and Delivery, each field has its own link right below it, like the big ride apps: “Set pickup on map” under the pickup point and “Set destination on map” under the destination. In the food cart it says “Set drop-off on map.” Once the spot is marked, the line turns green and you can tap “Adjust the spot.”',
        ],
        capturas: [
          {
            src: '/docs/punto-exacto-buscar-en.webp',
            alt: 'The “Where should we deliver?” sheet in the Divoox app with the address field and the “I’m here” button.',
            pie: 'Type your address or tap “I’m here.”',
          },
          {
            src: '/docs/punto-exacto-pin-v2-en.webp',
            alt: 'The screen where you confirm the meeting spot: the spot’s address at the top, the “I’m here” button, the map with the fixed pin, the landmark field and “Confirm this spot.”',
            pie: 'Drag the map to your door and add a landmark.',
          },
          {
            src: '/docs/punto-exacto-fijar-en.webp',
            alt: 'Divoox app Moto screen: “Pickup point” field with “Set pickup on map” below it, and “Where to?” field with “Set destination on map” below it.',
            pie: 'Each field has its own “Set on map.”',
          },
          {
            src: '/docs/recorrido-editar-direccion-nueva-en.webp',
            alt: '“Your address is saved” sheet with the red header and the pin, the “Where do we deliver?” step with Home, Work and the other types, the address name, and the “Save changes” and “Not now” buttons.',
            pie: 'Once it’s saved you can add a name, details and entrance photos, or tap “Not now.”',
          },
          {
            src: '/docs/punto-exacto-web-en.webp',
            alt: '“Confirm where you receive your package” web page with the “I’m here” button, the map with the fixed pin and “Exact spot marked” in green.',
            pie: 'The package web page works the same way: the pin stays put and you move the map.',
          },
        ],
        preguntas: [
          'How do I mark my exact door on the map?',
          'What should I write as a landmark?',
          'What does the “I’m here” button do?',
        ],
        pasos: [
          'Tap “Deliver to” at the top of the home screen and type your address, or tap “I’m here.”',
          'Drag the map until the tip of the pin is on your door.',
          'Add a landmark and, if needed, your house or apartment.',
          'Tap “Confirm this spot.”',
        ],
      },
      {
        id: 'divoox-one',
        titulo: 'Divoox One: request your Moto or Car by speaking',
        resumen:
          'Tell Divoox One where you are going, by voice or by typing. It sets up the ride at the usual price, and nothing is requested until you tap "Confirm ride".',
        explicacion: [
          'On the Moto or Car screen you will see the black "Divoox One" card, right below the vehicle photo. Tap it and Camila takes care of you: she greets you by name and offers shortcuts like "Take me home" or "Take me to work". Tap one, or say where you are going, for example: "a motorcycle from here to home". You can also type it.',
          'The first time, we explain how it works: you record a note of up to 15 seconds, your voice is turned into text by your phone’s speech recognition, and Divoox does not save the audio. Before you send it, you see the text and can fix it. If you would rather not use the microphone, tap "I’d rather type".',
          'Divoox One understands "here", "my home", "my work", your saved places and the well-known places in your city. If two places are alike, it shows buttons so you pick yours. If you have not saved your home yet, it tells you and takes you to save it.',
          'Camila sends you the route and your vehicle with the price, and below it the "Your ride" card with the pickup, the destination, the vehicle, the distance, the time and the price, which is the same price you would see requesting by hand. You can change the payment method right there.',
          'Nothing is requested until you tap "Confirm ride". If something is off, tap "Change something" and say it again. Requesting by hand stays on the same screen: tap "Request by hand" whenever you want.',
          'Divoox One is turned on city by city. If you do not see the card in your city, request your ride as usual: we will let you know as soon as it is available there.',
        ],
        capturas: [
          {
            src: '/docs/divoox-one-entrada-en.webp',
            alt: 'Moto screen of the Divoox app with the black "Divoox One · Tell me and I’ll request your ride" card below the moto photo.',
            pie: 'Tap the "Divoox One" card on the Moto or Car screen.',
          },
          {
            src: '/docs/divoox-one-inicio-en.webp',
            alt: 'Divoox One start screen: red block with "Hi, Ana! I’m Camila. I’ll take you there.", Camila’s face with helmet and headset, and three shortcuts: Take me home, Take me to work and Somewhere else.',
            pie: 'Camila greets you. Tap a shortcut, speak or type.',
          },
          {
            src: '/docs/divoox-one-permiso-en.webp',
            alt: '"Request your ride by speaking" sheet: a voice note of up to 15 seconds, the phone’s speech recognition turns it into text, Divoox does not save the audio and nothing is requested until you tap "Confirm ride", with the "Accept and start" and "I’d rather type" buttons.',
            pie: 'The first time, we tell you how it works. You can speak or type.',
          },
          {
            src: '/docs/divoox-one-duda-en.webp',
            alt: 'Divoox One conversation: "a moto from the plaza to my home" and the question "Which pickup?" with two buttons, Central Plaza and Park Plaza.',
            pie: 'If two places are alike, you pick yours with one tap.',
          },
          {
            src: '/docs/divoox-one-tarjeta-en.webp',
            alt: 'Chat with Camila: "Done. Here is your ride:", two postcards (Your route and Your motorcycle with the price in a red stamp) and the "Your ride" card from Central Plaza to Home, with the price, cash to the driver, "Confirm ride" and "Change something".',
            pie: 'Check the card and tap "Confirm ride". Nothing is requested before that.',
          },
        ],
        preguntas: [
          'How do I request a moto by speaking?',
          'Does Divoox One keep my voice?',
          'Can Divoox One request a ride without my confirmation?',
          'Why don’t I see Divoox One in my city?',
        ],
        pasos: [
          'Open Moto or Car and tap the "Divoox One" card.',
          'Say where you are going or type it, and check the text.',
          'If it shows buttons, tap the right place.',
          'Check the "Your ride" card and tap "Confirm ride".',
        ],
        nota: 'The price is the same as requesting by hand. If you do not want to use Divoox One, tap "Request by hand".',
      },
      {
        id: 'gift-codes',
        titulo: 'Divoox gifts: add your code and pay less in person',
        resumen:
          'Divoox can gift you part of your ride, delivery or order. Add the code in the app once: it applies on its own and you pay in person only the difference. Divoox pays the gift, not your driver.',
        explicacion: [
          'A Divoox gift is a code (for example, one Divoox shares when it arrives in your city) or gift balance you already have in your account, which applies on its own without typing anything.',
          'To add a code: in Moto, Car or Deliveries, tap “See price” and then “Have a gift code?”. Type it and tap “Add”. The code is saved to your account and the price is calculated again.',
          'With the gift applied you see the usual price crossed out, the gift in green and the “You pay in person” line with what you actually pay your driver. If the gift covers everything, it says “Free.”',
          'Food works the same way: when you pay the courier in cash, the cart applies your gift on its own and shows it as “Divoox gift.” You can also type the code in the coupon field.',
          'The gift is used when you pay your driver in cash. It doesn’t apply to card payments.',
          'Each gift can be used once per person, per cell number and per phone. You need your cell number in your account.',
          'If you cancel the ride or the order doesn’t go through, the gift is available again next time. Gifts have a budget: when it runs out, the code stops working.',
          'Your driver gets what the gift covered straight from Divoox: they lose nothing by taking you.',
          'Some gifts run for a limited time or for a set number of people. The terms of the “First ride on us” promotion are at divoox.com/promo-terms.',
        ],
        capturas: [
          {
            src: '/docs/regalos-divoox-cliente-codigo-en.webp',
            alt: 'Moto ride price card with the “Gift code” field and the “Add” button.',
            pie: 'Tap “Have a gift code?”, type it and tap “Add.”',
          },
          {
            src: '/docs/regalos-divoox-cliente-precio-en.webp',
            alt: 'Ride price with the usual price crossed out, the Divoox gift in green and the “You pay in person” line.',
            pie: 'The usual price crossed out, the gift in green and what you pay in person.',
          },
          {
            src: '/docs/regalos-divoox-cliente-viaje-en.webp',
            alt: 'Ride in progress screen with the assigned driver, the Divoox gift and what is paid in person.',
            pie: 'During the ride you still see what you pay in person.',
          },
        ],
        preguntas: [
          'Where do I enter my gift code?',
          'Why wasn’t my gift applied?',
          'Who pays for the gift, the driver or Divoox?',
        ],
        pasos: [
          'Open Moto, Car or Deliveries, enter where you’re going and tap “See price.”',
          'Tap “Have a gift code?”, type the code and tap “Add.”',
          'Check the price: the gift in green and “You pay in person.”',
          'Choose cash and request. You pay your driver only the difference.',
        ],
      },
      {
        id: 'gift-cards',
        titulo: 'Gift cards: give Divoox and redeem a code',
        resumen:
          'Buy a gift card for someone in the amount you choose. They get a code by email, and redeeming it adds a balance for their orders.',
        explicacion: [
          'When gift cards are available, they show in My account → Gift cards.',
          'To give one: enter the amount, the recipient’s email and, if you like, their name and a message. Pay with your card, Apple Pay or Google Pay on the same screen. As soon as the payment is confirmed, we email them the code.',
          'To redeem: enter the code under “Redeem a code.” The amount is added to your gift card balance, shown at the top of the same screen.',
          'In your cart you’ll see “Use my gift card balance” with your balance. When it’s on, the balance pays for food, delivery, service and tax; the tip is paid with your card, because it goes in full to the driver.',
          'If an order paid partly with your balance is canceled, that balance goes back to your account.',
          'Each code works only once.',
          'Send an order as a gift: in your cart, turn on “Send as a gift”, enter the recipient’s address, name, mobile number and, if you like, a message. You pay as usual. Once the payment is confirmed, we text them your message and a link to track the order (no prices and not your address). The restaurant and the driver see who to hand it to, but never their number. Not available for pickup.',
        ],
        capturas: [
          {
            src: '/docs/cliente-mi-cuenta-en.webp',
            alt: 'My account in the Divoox app with the Gift cards entry.',
            pie: 'Gift cards are in My account.',
          },
          {
            src: '/docs/cliente-tarjetas-regalo-en.webp',
            alt: 'The Gift cards screen: balance, redeem a code and send a card with amount, email and message.',
            pie: 'From one screen you see your balance, redeem a code or send a card.',
          },
        ],
        preguntas: [
          'How do I give a Divoox gift card?',
          'How do I redeem a gift card code?',
          'Does my gift card balance pay the tip?',
        ],
        pasos: [
          'My account → Gift cards.',
          'To give one: amount, email and “Buy and send.”',
          'To redeem: enter the code and tap “Redeem.”',
        ],
      },
      {
        id: 'invite-a-friend',
        titulo: 'Invite a friend: credit for both of you',
        resumen:
          'Share your personal code or link. Your friend gets a gift, and you get your reward once they complete their first paid orders or rides.',
        explicacion: [
          'When invites are available, they show in My account → Invite a friend. There you see your code, what your friend gets and what you get.',
          'Tap “Share my code” and send it by WhatsApp, text or email, whichever you like.',
          'Your friend enters your code in “Invitation code” when creating their account, or later in My account → Invite a friend, before their first order or ride. Their gift lands right away as gift balance, used in the cart with “Use my gift card balance.”',
          'You get your reward once your friend completes the paid orders or rides your city’s program asks for and, if it applies, a minimum spend (for example, 5 dollars once they spend 40). The screen tells you exactly what’s needed, and how many friends used your code and already qualified.',
          'Orders or rides your friend takes with you as their driver don’t count, and each person has a monthly limit of rewards.',
          'Each friend can use one code, once, before their first order. You can’t use your own code, or one from your same phone.',
          'Gift balance pays for food, delivery, service and tax; the tip is paid with your card.',
        ],
        capturas: [
          {
            src: '/docs/cliente-mi-cuenta-invitar-en.webp',
            alt: 'My account in the Divoox app with the Invite a friend entry at the top.',
            pie: 'Invite a friend is in My account.',
          },
          {
            src: '/docs/cliente-invitar-amigo-en.webp',
            alt: 'The Invite a friend screen with the personal code, the Share my code button and how many friends used it.',
            pie: 'Your code, what each of you gets, and the button to share it.',
          },
          {
            src: '/docs/cliente-invitar-codigo-en.webp',
            alt: 'The Invite code box with a code typed in and the Use code button.',
            pie: 'If someone invited you, enter the code here before your first order.',
          },
        ],
        preguntas: [
          'How do I invite a friend to Divoox?',
          'When do I get my referral credit?',
          'Where do I enter the code I was given?',
        ],
        pasos: [
          'My account → Invite a friend.',
          'Tap “Share my code” and send it to your friend.',
          'Your friend enters it under “Got an invite?” before their first order.',
        ],
      },
      {
        id: 'divoox-plus',
        titulo: 'Divoox Plus: free delivery and lower service fees for a monthly fee',
        resumen:
          'With Divoox Plus you pay no delivery fee and a lower service fee on orders over the minimum. It renews every month and you can cancel anytime.',
        explicacion: [
          'When Divoox Plus is available, it shows in My account. There you see the price, the benefits and the order minimum.',
          'Tap “Join” and pay with your card, Apple Pay or Google Pay on the same screen. In a few seconds it says “You have Divoox Plus.”',
          'In your cart, orders over the minimum show a “Divoox Plus” line with what you save: the full delivery fee and part of the service fee. Tip and tax don’t change.',
          'You’re charged every month on the same date. If you cancel, you keep the benefits until the end of the month you already paid for and you aren’t charged again.',
          'Pickup orders don’t have a delivery fee, so the Plus discount doesn’t apply to them.',
        ],
        capturas: [
          {
            src: '/docs/cliente-mi-cuenta-en.webp',
            alt: 'My account in the Divoox app with the Divoox Plus and Gift cards entries.',
            pie: 'Divoox Plus is in My account.',
          },
          {
            src: '/docs/cliente-plus-en.webp',
            alt: 'The Divoox Plus screen with the benefits, the monthly price and the Join button.',
            pie: 'You see the benefits and price before joining.',
          },
        ],
        preguntas: [
          'What is Divoox Plus?',
          'How do I cancel Divoox Plus?',
          'Does Divoox Plus work on every order?',
        ],
        pasos: [
          'My account → Divoox Plus.',
          'Tap “Join” and pay.',
          'To cancel: My account → Divoox Plus → “Cancel Divoox Plus.”',
        ],
      },
      {
        id: 'coupons',
        titulo: 'Coupons and promotions',
        resumen:
          'Enter a code in the cart and the discount applies before you pay. Current promotions show under “Today’s deals” on the home screen.',
        explicacion: [
          'In the cart, under “Coupon or promo code”, enter the code and tap “Apply”. If it’s valid you’ll see “Coupon applied” and the discount in the breakdown; if not, we tell you why (expired, another restaurant, below the minimum, already used).',
          'There are fixed-amount coupons, percentage-off-food coupons and free-delivery coupons. Some are only for your first order or for one restaurant.',
          'The discount never comes out of the restaurant or the driver: Divoox covers it.',
          'If you tapped “Continue to payment” and didn’t pay, that order doesn’t hold on to your coupon: when you order again, the unpaid order is closed and the coupon is free for the new one. And if an order is canceled, the coupon comes back to you.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-cupon-en.webp',
            alt: 'Cart with the coupon applied and the discount taken off the total.',
            pie: 'The coupon is applied before paying and the discount shows in the total.',
          },
        ],
        preguntas: ['Where do I enter a coupon?', 'Why isn’t my code accepted?'],
        pasos: [
          'Enter the code in the cart and tap “Apply”.',
          'Check the discount in the breakdown and pay.',
        ],
      },
      {
        id: 'report-a-problem',
        titulo: 'Reporting a problem with your order',
        resumen:
          'Something missing, cold, late: tell us what happened in two taps. If an item was missing, you mark which one and, when enabled, only that value is refunded.',
        explicacion: [
          'In the order, tap “I have a problem”. Choose what happened: something missing, wrong order, cold or damaged, very late, problem with the driver, or something else.',
          'If something was missing, wrong or damaged, check those items. Divoox calculates what they’re worth; if automatic refunds are on in your city, that amount goes back to your card in a few days; if not, a person on the team reviews it and replies by email.',
          'If an item was wrong or damaged, you can add a photo. Only you and our support team can see it.',
          'The automatic refund is given once per order. If you report something else on the same order, a person reviews it.',
          'Your report stays in a private conversation with a link that reaches you by email.',
        ],
        capturas: [
          {
            src: '/docs/cliente-ayuda-pedido-en.webp',
            alt: 'Reporting a wrong item in the Divoox app: you check the items and can add a photo.',
            pie: 'Check the wrong item and add a photo if you want.',
          },
          {
            src: '/docs/recorrido-cliente-falta-plato-en.webp',
            alt: 'Reporting a missing item in the Divoox app.',
            pie: 'Tell us what was missing and we review it.',
          },
          {
            src: '/docs/recorrido-cliente-chat-en.webp',
            alt: 'The help chat of an order in the Divoox app.',
            pie: 'The order help chat.',
          },
        ],
        preguntas: [
          'An item was missing, what do I do?',
          'Do I get a refund if something is missing?',
          'I got a wrong or damaged item, what do I do?',
        ],
        pasos: [
          'Open the order and tap “I have a problem”.',
          'Choose the reason and check the items that were missing, wrong or damaged.',
          'If you want, add a photo of the item.',
          'Add anything you want and send.',
        ],
      },
      {
        id: 'pay-on-delivery',
        titulo: 'Pay on delivery: cash or a transfer to the driver',
        resumen:
          'In cities where it’s active, you can choose to pay when your order arrives: in cash to the driver, or with a transfer to the account they have published. Your order is confirmed instantly, no card needed.',
        explicacion: [
          'In the cart, under “How do you want to receive it?”, you’ll see “How do you pay?” with the options your city allows: card, cash on delivery, or a transfer to the driver. If your city only takes cards, that question doesn’t show.',
          'With cash: the restaurant gets your order right away and the driver brings it. When they arrive you pay the total you see in the tracking screen (the tip you left in the app isn’t charged in cash: it’s separate and all theirs).',
          'With a transfer: in the tracking screen you see the account holder’s name and the driver’s published account (for example their mobile-payment number or bank account) and the exact amount. You transfer when they’re in front of you; they confirm it in their bank.',
          'If you don’t pay on delivery, the order is canceled and an outstanding balance stays on your account: you won’t be able to order with pay-on-delivery again until you settle it with support.',
          'If you transferred and the driver says it didn’t arrive, or the amount doesn’t match, tap “I have a problem with the payment” in your order: support reviews the case with both of you.',
          'Prices, delivery, service, tip, and total are shown in the local currency of the restaurant’s city, in the cities where Divoox operates. Nothing is converted: the amount you see in the cart and in the tracking screen is what you pay.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-pago-al-recibir-en.webp',
            alt: 'Cart with the question “How do you pay?” and “Cash on delivery” selected; the button reads “Order and pay on delivery”.',
            pie: 'Choose cash and pay the driver when they arrive.',
          },
        ],
        preguntas: [
          'Can I pay in cash?',
          'How do I transfer to the driver?',
          'What if I can’t pay when it arrives?',
        ],
        pasos: [
          'Build your cart and choose how to receive it.',
          'Under “How do you pay?”, choose cash or a transfer to the driver.',
          'Tap “Order and pay on delivery”: the order is confirmed.',
          'When it arrives, pay the total (without the tip) in cash or transfer to the account shown in the tracking screen.',
        ],
      },
      {
        id: 'apple-pay-google-pay',
        titulo: 'How you pay for your order',
        resumen:
          'You pay with your card inside the app, without leaving to another page. It’s authorized when you order and charged when it’s delivered.',
        explicacion: [
          'When you confirm your order, the payment form opens inside the app and you pay with your card; if you want, it stays saved for next time. The app’s payment screen takes cards; Apple Pay and Google Pay aren’t on it.',
          'It’s the same charge: authorized when you order and charged when it’s delivered (if you cancel before the restaurant accepts, you’re not charged at all).',
          'Your payment details are held by Stripe; Divoox never sees your card number.',
        ],
        capturas: [
          {
            src: '/docs/cliente-carrito-pagar-en.webp',
            alt: 'The Divoox app cart with the tip, the promo code, the total, and the “Continue to payment” button.',
            pie: 'Tap “Continue to payment” to choose how to pay.',
          },
        ],
        preguntas: [
          'How do I pay for my order?',
          'Can I pay with Apple Pay?',
          'Can I pay with Google Pay?',
        ],
        pasos: [
          'Build your cart and tap “Continue to payment.”',
          'Enter your card details in the payment form, or use the one you saved.',
          'Tap “Pay”: your order is confirmed and you can track it live.',
        ],
      },
      {
        id: 'home-screen',
        titulo: 'The home screen: what’s there and what each part does',
        resumen:
          'At the top, a banner with what’s new in your city; on top of it, where we deliver and the search bar. Below, Divoox services in four columns, deals that rotate on their own and rows of restaurants, grocery, pharmacy, stores and services in your city.',
        explicacion: [
          'The banner: on a dark background, the Divoox logo, the notifications bell and the language (English or Spanish). Below them, an image with a headline about your city. It changes every time you open the app; tap it to go to that service or deal.',
          '“Deliver to”: the white card on top of the banner shows where we deliver (your current location or the address you chose). Tap it to change it. Below it is the search bar for food, stores and products.',
          'Services: always all eight, in four columns: Food, Grocery, Pharmacy, Liquor, Rides (Car), Moto, Delivery (Express) and More services. If one hasn’t reached your area yet, tapping it tells you so and lets you ask us to let you know. After you use them a few times, they sort themselves by what you use most, and it says so above them.',
          'Each service opens its own screen right away, with no extra steps: Food opens restaurants; Moto and Rides open the trip form; Delivery opens A-to-B delivery; Grocery, Pharmacy and Liquor show nearby stores.',
          'Deals: red cards that rotate on their own, with the offer and its code. Only real deals in your city show up; if there are none today, they take no space.',
          'New businesses: when a business in your city signs up, it shows up first in this row for a month, and also in its category. If there are no new businesses, the row doesn’t appear.',
          'Between the rows you’ll see large banners: real businesses come first; the rest are open spots for anyone who wants to promote a business, and tapping one explains how.',
          'Restaurants near you: the closest open restaurants come first, with their rating, delivery time and a green dot on the photo. “See all” opens the full list. Swipe the row sideways to see more.',
          'Then come the rows for Grocery, Water and drinks, Pharmacy and beauty, Hardware and electronics, More stores, and Travel, tickets and services. Every real business in your city has its green dot.',
          'Tiles with a gray dot and “Available · Free” are open spots waiting for a business in your city. If you own one, tap it: we show you how to add your business to Divoox Merchant for free and take that spot with your photo and your name.',
          '“Travel, tickets and services” is for businesses that don’t deliver (travel agencies, hotels, clinics, gyms, auto repair). There, a spot costs $360 a year, with a one-year contract and one month free; the button lets you email us.',
          'Bottom bar: Home, Orders, Favorites, Wallet (your gift cards and balance) and Account.',
          'If you close the app during a trip or a delivery, it opens right back on that trip, not on the home screen.',
        ],
        capturas: [
          {
            src: '/docs/inicio-nuevo-inicio-en.webp',
            alt: 'Divoox app home screen: dark banner with the logo, the bell and the language, a headline and a moto illustration; on top of it, “Deliver to · Current location”, the search bar and the services in four columns.',
            pie: 'The banner changes every time you open the app; services are in plain view.',
          },
          {
            src: '/docs/inicio-espacios-en.webp',
            alt: 'Divoox app home screen: “Restaurants near you” with photo tiles, the “This spot can be yours” card and the Grocery row.',
            pie: 'Real businesses have a green dot; open spots have a gray dot and “Available · Free”.',
          },
          {
            src: '/docs/inicio-espacios-hoja-en.webp',
            alt: 'Open spot sheet: a pizza photo, “This spot is available for a pizzeria, totally free” and the “Add my pizzeria for free” button.',
            pie: 'Tapping an open spot shows a business owner how to take it for free.',
          },
        ],
        preguntas: [
          'What does each part of the home screen do?',
          'How do I change the delivery address?',
          'Why don’t I see every service?',
          'What does “Available · Free” mean on the home screen?',
          'How do I put my business on the Divoox home screen?',
        ],
        pasos: [
          'Check “Deliver to” shows the right address; if not, tap it and change it.',
          'Tap the service you need: its screen opens right away.',
          'Or search for what you’re craving.',
          'Scroll down for the rows of restaurants, stores and services; swipe each one sideways.',
          'Own a business? Tap an “Available · Free” spot in your category and follow the button to add it.',
          'Use the bottom bar to go to your orders, favorites, Wallet or account.',
        ],
      },
      {
        id: 'search',
        titulo: 'Searching Divoox: restaurants, dishes, and cuisines',
        resumen:
          'Tap the search bar on the home screen and type what you’re craving. As you type, Divoox searches your city and shows matching restaurants and dishes, open ones first.',
        explicacion: [
          'The home search bar opens its own screen, like the big delivery apps. Type at least two letters: a restaurant name, a dish (“pizza”, “sushi”), or a cuisine (“Cuban”).',
          'Results arrive on their own as you type, in two tabs: “Restaurants” and “Dishes”. Each tab shows how many it found.',
          'Under “Dishes” you see the dish name, its price, and the restaurant that makes it. Tapping a result opens that restaurant with its full menu.',
          'Accents and capital letters don’t matter: “sandwich” finds “Sándwich”. Only approved restaurants open to the public in your city show up, and the ones open right now come first.',
          'If we’re not in your area yet, the search tells you so instead of showing an empty list.',
          'Recent searches: open the search screen without typing and you’ll see your last eight searches. Tap one to run it again, remove one with the “×”, or tap “Clear all”. They’re stored only on your phone and tied to your account, so anyone else who signs in on the same phone won’t see them.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-buscar-en.webp',
            alt: 'Customer app search screen with the typed word at the top, the Restaurants and Dishes tabs with their counts, and a found dish with its price and restaurant.',
            pie: 'You type, results arrive: restaurants and dishes in your city.',
          },
        ],
        preguntas: [
          'How do I search for a dish on Divoox?',
          'Why doesn’t the search find anything?',
          'Can I search by type of food?',
          'How do I clear my recent searches?',
        ],
        pasos: [
          'On the home screen, tap the “Food, stores, dishes” bar.',
          'Type at least two letters of what you’re looking for.',
          'Switch between “Restaurants” and “Dishes” with the tabs.',
          'Tap a result to open the restaurant and order.',
        ],
      },
      {
        id: 'dietary-filters',
        titulo: 'Dietary filters: vegetarian, vegan, gluten-free, halal, and spicy',
        resumen:
          'Restaurants can label their dishes as vegetarian, vegan, gluten-free, halal, or spicy. You see those labels on the menu and can filter search by them, with or without typing anything.',
        explicacion: [
          'In search, right below the search bar, there’s a row of filters: Vegetarian, Vegan, Gluten-free, Halal, and Spicy. Tap one and Divoox shows the dishes in your city with that label, even if you haven’t typed anything.',
          'You can combine a filter with what you type: “pizza” plus “Vegetarian” shows only vegetarian pizzas. Under “Restaurants” you’ll see the ones with at least one dish carrying that label. To clear the filter, tap it again.',
          'On each restaurant’s menu, labels appear in green under the dish name, and again when you open the dish.',
          'For restaurants: when you create or edit a dish, in the dashboard or the Divoox Merchant app, check the labels that apply. You can check several. If a dish no longer meets a label, remove it right away.',
          'Each restaurant sets its own labels. If you have an allergy, always confirm with the restaurant before ordering: a label doesn’t replace that conversation.',
          'Calories: if the restaurant added them, you see them next to each dish’s price, for example “$12.00 · 520 cal”. For restaurants: when you create or edit a dish, in the dashboard or the app, enter them under “Calories (optional)”; leave it empty if you don’t have them. In the United States, the law requires chains with 20 or more locations to show them.',
        ],
        capturas: [
          {
            src: '/docs/cliente-filtros-dieta-en.webp',
            alt: 'The Divoox app search with the row of diet filters: vegetarian, vegan, gluten-free, halal, and spicy.',
            pie: 'The diet filters sit at the top of search.',
          },
          {
            src: '/docs/cliente-filtros-dieta-elegido-en.webp',
            alt: 'The Divoox app search with the “Vegetarian” filter on and the vegetarian dishes it found.',
            pie: 'With a filter on, you only see the dishes that match it.',
          },
          {
            src: '/docs/cliente-promo-ficha-en.webp',
            alt: 'A restaurant menu with calories next to each dish’s price, for example “$12.00 · 820 cal.”',
            pie: 'If the restaurant added them, you see calories next to the price.',
          },
        ],
        preguntas: [
          'How do I find vegan dishes on Divoox?',
          'How do I label a dish as gluten-free?',
          'Can I combine a filter with what I type?',
        ],
        pasos: [
          'Open search from the home screen.',
          'Tap the filter you want (for example, “Vegan”).',
          'If you like, also type a dish or a cuisine.',
          'Tap a result to open the restaurant and order.',
        ],
      },
      {
        id: 'alerts-and-rewards',
        titulo: 'The bell and the coupon: your notifications and your gifts',
        resumen:
          'The bell on the home screen shows what’s happening with your account right now: active orders, gifts in progress, and upcoming openings in your city. The coupon opens your gifts directly.',
        explicacion: [
          'When something new happens (your order changed status, you earned a stamp, we opened a zone near you), the bell shows a red dot with how many notifications you haven’t seen. Tap it to see each one: new ones have a red dot, the ones you’ve already seen don’t. Tap an order to open tracking.',
          'Under the “Gifts” tab (the same one the coupon opens) you see your gifts in progress: the stamp card for each restaurant you’ve ordered from, with how many orders you have and how many are left for the free dish, plus come-back discounts when they’re due. The green bar shows your progress.',
          'We also let you know when Divoox is about to open in a new area of your city, with the expected date when there is one.',
          'Just opening the bell clears it back to zero: nothing to delete or mark as read. What you saw on one phone won’t show up as new on another, or on the web. It only counts again when something new arrives. When an order is delivered, it leaves the bell and stays under “Orders”.',
          'If there’s nothing to report, the bell says so clearly: it never makes up notifications.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-avisos-en.webp',
            alt: 'Customer app “Your notifications” screen with the All and Gifts tabs and a card for an active order with its status.',
            pie: 'An active order is a notification; tapping it opens tracking.',
          },
        ],
        preguntas: [
          'What is the bell in the app for?',
          'Where do I see my gifts and my stamp card?',
          'Why does the bell have a red dot?',
        ],
        pasos: [
          'Tap the bell at the top right of the home screen.',
          'Tap an order to see where it is.',
          'Tap “Gifts” (or the coupon on the home screen) to see your stamp cards and discounts.',
        ],
      },
      {
        id: 'services',
        titulo: 'Divoox services: how to choose what you need',
        resumen:
          'On the home screen you always see all eight Divoox services, in four columns. The ones that already work in your area open their own screen right away; the others let you ask for a heads-up. “More services” holds the rest: gifts, regular rides, trusted drivers and packages for you.',
        explicacion: [
          'Divoox started as a food delivery app and is growing into an everything app, like the big players. Choosing a service is the first thing you do, right below the search bar.',
          'You always see all eight, wherever you are: Food, Grocery, Pharmacy, Liquor, Rides (Car), Moto, Delivery (Express) and More services. That way you know everything Divoox does, even if your area doesn’t have it all yet.',
          'If you tap one that hasn’t reached your area yet, a sheet slides up and tells you it hasn’t reached your area yet, for example “Pharmacy: not available in this area yet. We’re on our way.” With your account signed in, tap “Notify me when it arrives” and you’ll see “Done, we’ll let you know when it arrives” in green; if you don’t have an account yet, the sheet offers “Create your account and we’ll notify you”; or tap “Go back” to pick up where you were. It never leaves you on an empty screen.',
          'No extra screens: Food opens restaurants, Moto and Rides (Car) open the trip with “Where to?”, Delivery opens A-to-B delivery, and Grocery, Pharmacy and Liquor show nearby stores.',
          'Ordering a moto takes three taps: “Moto”, your saved place (for example, “Home”) and “Request moto”. The upfront price shows up as soon as you pick the destination.',
          'Delivery has two paths: “A → B (Express)”, to send something today, and “Multi-package (Flex)”, for businesses that ship many packages with Divoox Flex.',
          '“More services” opens a sheet with what isn’t a service on its own: Divoox gifts, Regular rides, Trusted drivers, Packages for me and Divoox Flex for business.',
        ],
        capturas: [
          {
            src: '/docs/inicio-nuevo-viaje-en.webp',
            alt: 'Car screen: “Ride by car”, “Now” and “Schedule”, the pickup and “Where to?”, the row of saved places and “Car type”, with the red “Choose your destination” button.',
            pie: 'Rides open the trip right away: pick your destination and you’re set.',
          },
          {
            src: '/docs/inicio-nuevo-mas-en.webp',
            alt: '“More services” sheet over the home screen: Divoox gifts, Regular rides, Trusted drivers, Packages for me and Divoox Flex for business.',
            pie: '“More services” holds the extras, without repeating the home services.',
          },
        ],
        preguntas: [
          'What services does Divoox offer?',
          'Why don’t I see Moto or Grocery on my home screen?',
          'How do I order a moto quickly?',
        ],
        pasos: [
          'On the home screen, tap the service you need.',
          'In Moto, Rides or Delivery, tap a saved place or “Where to?” to pick the destination.',
          'Check the upfront price and tap the red button to order.',
        ],
      },
      {
        id: 'no-restaurants-or-app-not-opening',
        titulo: 'Why don’t I see restaurants? What if the app won’t finish opening?',
        resumen:
          'The app always tells you what’s going on: no restaurants in your area yet, we’re not in your city yet, or the connection failed. And if it can’t verify your session, it lets you try again without losing your account.',
        explicacion: [
          'The restaurants you see depend on your location. The app uses, in this order: the spot you picked on the map in your cart, the last location you saved and, if there’s none, your phone’s location. Your list doesn’t change on its own when you move a little or switch languages.',
          '“No restaurants in your area yet”: Divoox already works in your area, but no restaurants are open there yet. We’re adding more every week.',
          '“We’re not in your area yet”: your location is outside the cities we serve today. Below it, type your city under “Notify me when it arrives” and we’ll tell you first.',
          '“We couldn’t load the restaurants”: the connection failed. Tap “Try again.” If you already had a list, we keep showing it and let you know it couldn’t be refreshed.',
          'When the app opens, we verify your session. If your internet is slow, we don’t leave you waiting forever: after a few seconds you’ll see “We couldn’t confirm your session,” with “Try again” and “Sign in with another account.” A connection problem never signs you out.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-sesion-sin-confirmar-en.webp',
            alt: 'Customer app screen reading “We couldn’t confirm your session,” with the buttons “Try again” and “Sign in with another account.”',
            pie: 'If the connection fails when the app opens, you can try again without being signed out.',
          },
        ],
        preguntas: [
          'Why don’t I see restaurants in my area?',
          'Why do restaurants disappear from the list?',
          'What do I do if the app keeps loading when it opens?',
        ],
        pasos: [
          'If you don’t see restaurants, read the message above the list.',
          'If it says the connection failed, tap “Try again.”',
          'To see another area, change the delivery spot on the map in your cart.',
          'If the app won’t finish opening, tap “Try again”; your account stays saved.',
        ],
      },
      {
        id: 'pickup-address-change-and-extra-tip',
        titulo: 'Pick up in store, change the address, and tip after delivery',
        resumen:
          'Three things you can do with your order: pick it up yourself with no delivery fee, change the address before the driver leaves (seeing the new total), and leave an extra tip after delivery.',
        explicacion: [
          'Pick up in store: in Food, at the top, tap “Pickup.” You’ll see a map with the open places near you, sorted by distance, and how long they take to have it ready. When you pick one, your cart is already set to “I’ll pick it up” (you can also choose it in the cart). No delivery fee. When the restaurant marks it ready, the app lets you know; you go get it and show your 4-digit PIN at the counter.',
          'Change the address: as long as the driver hasn’t left the restaurant, open your order, tap “Change the delivery address,” type the new one or use your current location. If the delivery fee changes, we show you the new total and apply it only if you accept. Once the driver has left, message them through the chat.',
          'Tip after delivery: if you liked the service, once your order is done you can leave 1, 2 or 5 dollars extra. It’s charged to your saved card, without typing it again, and goes in full to the driver. Once per order, up to 7 days later.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-recoger-en.webp',
            alt: 'A pickup order in the Divoox app, ready at the store.',
            pie: 'Pick up at the store.',
          },
          {
            src: '/docs/recorrido-cliente-recoger-carrito-en.webp',
            alt: 'In the cart, the three ways to get your order with “I’ll pick it up” selected: no delivery fee.',
            pie: 'In the cart, choose “I’ll pick it up.”',
          },
          {
            src: '/docs/recorrido-cliente-recoger-pin-en.webp',
            alt: 'The “Your PIN to receive” card with the 4-digit PIN you show at the counter.',
            pie: 'Your 4-digit PIN for the counter.',
          },
          {
            src: '/docs/recorrido-cliente-recoger-listo-en.webp',
            alt: 'The “Your order is ready: come pick it up and show your PIN” notice.',
            pie: 'When it’s ready, the app lets you know.',
          },
          {
            src: '/docs/recorrido-cliente-recoger-entregado-en.webp',
            alt: 'A pickup order marked delivered, with the “Pickup” delivery type and the rating.',
            pie: 'Delivered: now you can rate it.',
          },
          {
            src: '/docs/recorrido-cliente-cambiar-direccion-en.webp',
            alt: 'Changing the delivery address of an order in Divoox.',
            pie: 'Change the address before it leaves.',
          },
          {
            src: '/docs/recorrido-cliente-propina-despues-en.webp',
            alt: 'Adding a tip after the delivery in the Divoox app.',
            pie: 'Tip after you receive it.',
          },
        ],
        preguntas: [
          'Can I pick up my order at the restaurant?',
          'Can I change the address after ordering?',
          'Can I tip after delivery?',
        ],
        pasos: [
          'To pick up: in the cart choose “I’ll pick it up” and show your PIN when collecting.',
          'To change the address: in your order, tap “Change the delivery address” and accept the new total if it changes.',
          'For the extra tip: on your delivered order, tap $1, $2 or $5.',
        ],
      },
      {
        id: 'choose-options',
        titulo: 'Choose size and extras when ordering',
        resumen:
          'If an item has options, when you add it you choose the size, extras or whatever the restaurant offers, and see what each adds.',
        explicacion: [
          'When you tap “Add” on an item with options, a window opens with the restaurant’s questions: size, extras, no onions…',
          'Required ones say “required”; the rest can be left empty. Each option shows what it adds to the price.',
          'The same item with different options are separate lines in your cart, each with its price.',
          'Your choices show in your order, at the restaurant and in the driver’s app, so there’s no confusion.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-opciones-en.webp',
            alt: 'Pizza options window in the customer app: required “Size” group with Medium and Large (+4 dollars) and the “Add to cart” button.',
            pie: 'Pick the size and see what it adds before adding.',
          },
        ],
        preguntas: [
          'How do I pick the size or extras of an item?',
          'Why won’t it let me add an item?',
        ],
        pasos: [
          'Tap “Add” on the item.',
          'Choose in each group; required ones need at least one option.',
          'Tap “Add to cart.”',
        ],
      },
      {
        id: 'out-of-stock-item',
        titulo: 'If the restaurant is out of an item in your order',
        resumen:
          'Nothing gets canceled outright: you decide whether to remove it (we refund that part) or cancel the whole order.',
        explicacion: [
          'Before cooking starts, the restaurant can flag that it’s out of one of your items. You get a notice and two options appear in your order.',
          '“Remove it and continue”: that item is taken out, the total is recalculated and we refund the difference to your card. The rest continues as usual.',
          '“Cancel the whole order”: we refund the full total.',
          'If you don’t answer within 5 minutes, we remove the item and refund its part so the rest doesn’t sit around waiting.',
          'While you decide, the restaurant can’t mark your order as ready: it waits for your answer. That way the missing item is never prepared or handed over half-done.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-falta-plato-en.webp',
            alt: 'Order in the customer app with the notice “The restaurant is out of Coconut lemonade” and the buttons “Remove it and continue (we refund $…)” and “Cancel the whole order.”',
            pie: 'You choose: remove the item or cancel everything.',
          },
        ],
        preguntas: [
          'What happens if the restaurant is out of something I ordered?',
          'Do I get a refund for the missing item?',
        ],
        pasos: [
          'You get the notice; open your order.',
          'Tap “Remove it and continue” or “Cancel the whole order.”',
          'The refund goes back to your card right away; your bank shows it within a few days.',
        ],
      },
      {
        id: 'door-or-hand',
        titulo: 'Leave at door or hand it to me: you choose',
        resumen:
          'When you order, you say whether to leave it at your door or hand it to you. The driver sees it and acts accordingly.',
        explicacion: [
          'In the cart, before paying, choose “Leave at my door” or “Hand it to me.”',
          'At the door: contactless. The driver leaves it and photographs where it was left; you see the photo in your order.',
          'If your order has alcohol or tobacco, “Leave at my door” is turned off: it’s handed to someone 21 or older, who shows their ID.',
          'In hand: the driver hands it to you. When they’re at your door we let you know so you can come out. No photo is needed in that case: the proof is a 4-digit PIN that shows in your order and that whoever receives tells the driver. Without the right PIN it isn’t handed over, and the driver can’t swap the PIN for a photo.',
          'The PIN is optional: if someone else will receive it (a relative, the doorman) and you don’t want to pass the PIN along, turn it off with the switch when ordering. Then it’s handed over without a PIN.',
          'If you don’t show up, the driver lets you know and messages you in the chat. After 5 minutes they can leave it in a safe spot (with the doorman, at reception) with a photo and a note of where it is, and you see it in your order. If you asked for the PIN, it isn’t left in a safe spot: after the wait, the driver closes the order as “customer didn’t show” with a photo of your door. Your order will say “We couldn’t deliver your order.” As with the major delivery apps, the order is charged (the food was already made and brought to you); if something went wrong, contact us from that order and we review it with the photo and the time of each step.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-carrito-mano-en.webp',
            alt: 'Cart with “Hand it to me” selected and the “Ask for a 4-digit PIN at delivery” switch on.',
            pie: 'In hand: ask for a PIN, or turn it off if someone else receives it.',
          },
          {
            src: '/docs/recorrido-cliente-chat-en.webp',
            alt: 'Order on the way in the customer app, with the chat to message the driver and the latest arrival time.',
            pie: 'You chose door or hand, and you can message the driver from here.',
          },
        ],
        preguntas: [
          'Can they leave my order at the door?',
          'What is the delivery PIN and how do I turn it off?',
          'How do I ask for it to be handed to me?',
          'What if I’m not there when the driver arrives?',
        ],
        pasos: [
          'In the cart, below the address, choose “Leave at my door” or “Hand it to me.”',
          'If you chose in hand, watch for “Your driver is at your door.”',
          'If they can’t find you, reply in the chat; otherwise after 5 minutes they leave it in a safe spot and send you the photo.',
        ],
      },
      {
        id: 'chat-with-your-driver',
        titulo: 'Chat with your driver',
        resumen:
          'From the moment your order has a driver until it arrives, you can message them from the app, without sharing your number.',
        explicacion: [
          'You can also send photos in the chat (“Photo” button): for example, the shopper shows you a replacement or you show them your building’s entrance. Only you, your driver and our support team can see them.',
          'The chat appears on your order screen as soon as a driver takes it. Use it to say where to leave it, the gate code, or that you’re coming out.',
          'Nobody sees your phone number or the driver’s. What’s written is saved, and our team can read it only if there’s a claim.',
          'When the order is delivered or canceled, the chat closes on its own.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-chat-en.webp',
            alt: 'Order chat in the customer app: a message from the customer and the driver’s reply.',
            pie: 'You write, they answer, all inside the app.',
          },
        ],
        preguntas: ['How do I message the driver?', 'Does the driver see my phone number?'],
        pasos: [
          'Open your order in the app.',
          'Scroll to “Order chat,” write, and tap “Send.”',
          'The driver gets a notification on their phone and replies right there.',
        ],
      },
      {
        id: 'when-will-it-arrive',
        titulo: 'When your order arrives: the estimate and the latest arrival time',
        resumen:
          'You see two times: in how many minutes it arrives and the latest arrival time. And we tell you when the driver is a minute away and at your door.',
        explicacion: [
          '“Arriving in about X min” is recalculated constantly with what’s left in the kitchen and the driver’s route.',
          '“Latest arrival by…” is set when the restaurant accepts: its prep time, plus the trip, plus a margin. It’s our commitment.',
          'When the driver is a minute away you get “Almost here,” and when they’re about 80 meters from your address, “Your driver is at your door.” Their location triggers it, not a button.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-sellado-en.webp',
            alt: 'Order on the way with “Arriving in about 5 min,” the latest arrival time and the photo of the closed order.',
            pie: 'The estimate, the latest arrival time and your sealed order.',
          },
        ],
        preguntas: [
          'What time will my order arrive?',
          'Do I get notified when the driver is arriving?',
        ],
        pasos: [
          'Open your order: at the top you see the minutes and the latest arrival time.',
          'Keep notifications on to receive “Almost here” and “At your door.”',
        ],
      },
      {
        id: 'first-order',
        titulo: 'How to place your first order',
        resumen:
          'Pick a nearby restaurant, build your cart, and pay with a card, Apple Pay, or Google Pay.',
        capturas: [
          {
            src: '/docs/recorrido-cliente-restaurantes-en.webp',
            alt: 'The Food restaurant list in the Divoox app: search bar, buttons by type of food, and cards with photo, distance, time, and whether it’s open.',
            pie: 'Tap “Food” and choose from every restaurant in your area.',
          },
          {
            src: '/docs/recorrido-cliente-menu-en.webp',
            alt: 'A restaurant’s menu in the Divoox app: big photo, Menu and Info tabs, category buttons, and each item with its price and the + button.',
            pie: 'Pick your items with the + button; tap an item to see its details.',
          },
          {
            src: '/docs/recorrido-cliente-carrito-en.webp',
            alt: 'Cart with the delivery address, the driver tip, and the full breakdown before paying.',
            pie: 'Before paying you see the exact total: food, delivery, service, tip and, where it applies in your city, sales tax.',
          },
          {
            src: '/docs/cliente-carrito-cambio-en.webp',
            alt: 'Cart after changing the notes for the driver: the button says “Continue to payment · $13.98” again.',
            pie: 'If you change something after “Continue to payment,” the button comes back: tap it to order with the new details.',
          },
          {
            src: '/docs/recorrido-cliente-pagado-en.webp',
            alt: '“Order placed!” confirmation in the Divoox app, with the order number, the total, and the “Track order” and “Back to home” buttons.',
            pie: 'You pay and the order reaches the restaurant instantly.',
          },
        ],
        preguntas: [
          'How do I order food on Divoox?',
          'How do I pay for my order?',
          'Can I pay with Apple Pay or Google Pay?',
          'What is the service fee?',
        ],
        pasos: [
          'Open the Divoox app and allow location: you’ll see the restaurants in your area, closest first. In the United States distances are in miles; in other countries, in kilometers.',
          'Tap “Food”. Above the list you can sort and filter like the big apps: “Open now”, “Nearest”, “Fastest”, “Top rated” (new places without a rating yet go last), “Under 30 min” (it uses the longest time each card promises), and “4.5+”.',
          'At the top of each restaurant’s menu is “Most ordered”: the dishes customers ordered most in the last 30 days, with a “#1 most ordered” tag on the first one. It only shows up once a dish has been ordered several times.',
          'Tap “Food” and then a restaurant. Tap a dish to see its details: choose the size, the extras, and the quantity, and tap “Add to cart.”',
          'Go to the cart. If you already shared your location, the “Street address” box fills in by itself; if not, type your address and tap the right suggestion (or mark the spot on the map). Add notes if needed (for example, “ring twice”).',
          'Choose the tip. It goes entirely to your driver; it never tops up their pay.',
          'Review the breakdown: food, delivery, service, and tip. What you see is what you pay. Below the total, tap “What are these fees?” to see what each charge is and how much it can be: delivery by distance, the service fee with its minimum and maximum, the small order fee, and the tip, which goes entirely to your driver.',
          'Tap “Continue to payment.” The card form appears right there, inside the app, secured by Stripe. Once you pay, you see “Order placed!” with the number and the total; tap “Track order” to follow it live.',
          'If you change something after tapping “Continue to payment” (the address, the apartment, the notes, allergies, “Leave at my door” or “Hand it to me,” the PIN, the gift or the tip), the button says “Continue to payment” again: tap it once more and the order goes out with the new details, never the old ones. Whatever you left unpaid is closed on its own.',
          'If the total changed in the meantime (for example, the restaurant updated a price), the app tells you “The total changed,” shows the corrected total in the breakdown and on the button, and you can pay with that total.',
        ],
      },
      {
        id: 'track-order',
        titulo: 'Track your order live',
        resumen:
          'Confirmed, in the kitchen, on the way, and delivered, with your driver on the map.',
        capturas: [
          {
            src: '/docs/mapa-dia-en-camino-en.webp',
            alt: 'Live tracking: “Your driver is on the way,” the green bar, and the daytime map in blue tones, with the driver shown as the Divoox symbol.',
            pie: 'Follow your driver on the map all the way to your door. Their marker is the Divoox symbol.',
          },
          {
            src: '/docs/mapa-dia-llegando-en.webp',
            alt: 'The order on its way with the map zoomed in: the home, with the street number written on the red pin, and the driver a few yards away.',
            pie: 'When they’re about to arrive, the map zooms in by itself and shows your home and the driver together.',
          },
          {
            src: '/docs/mapa-noche-en-camino-en.webp',
            alt: 'The same tracking screen at night: the map in dark tones with main roads in light blue and the driver shown as the Divoox symbol.',
            pie: 'At night the map turns dark on its own, so it’s easy on your eyes.',
          },
          {
            src: '/docs/mapa-dia-sin-senal-en.webp',
            alt: 'The map of an order on its way with the driver’s marker dimmed at their last known location, near the home.',
            pie: 'If the driver loses signal, their marker dims and we tell you, instead of showing a location that looks live.',
          },
        ],
        preguntas: ['Where can I see where my order is?', 'How long until my food arrives?'],
        pasos: [
          'After paying, the order screen shows four steps: confirmed, preparing, on the way, and delivered. What’s done turns green.',
          'When the driver picks up your food, they appear on the map heading to your door, shown as the Divoox symbol. Arrival is shown as a window, for example “Arrives between 12:40 and 12:50,” along with the “latest arrival” time.',
          'When the driver is within about 650 feet (200 meters) of your door, the map zooms in on its own: you see your home, with your street number written on the pin, and the driver together, closer and closer, so you can see the exact moment they arrive.',
          'The map switches between day and night on its own: blue tones during the day, dark after sunset. If you’d rather keep it always light or always dark, choose it in your account, under “Map colors.”',
          'Under the map you see “Updated 8 s ago,” so you know the driver’s location is fresh.',
          'If the driver’s phone loses signal for more than a minute, we tell you with a notice: “We lost your driver’s signal.” Their marker looks dimmed because it’s their last known location, and the time may change. They’re still on the way; as soon as the signal is back, the map catches up on its own.',
          'You get a phone notification at each key step, if notifications are on.',
          'If something’s off, tap “Problems with your order?” and write to us: a real person answers.',
        ],
      },
      {
        id: 'cancel-order',
        titulo: 'Cancel an order and get your money back',
        resumen:
          'Until the restaurant accepts it, you cancel in one tap and get a full refund. And if the restaurant doesn’t answer, we cancel it for you.',
        explicacion: [
          'Ordering food should feel easy. So while the restaurant hasn’t started cooking your order, you can change your mind, no questions asked: we refund the full amount, delivery and tip included.',
          'If the restaurant is slow to confirm, you don’t have to wait or complain. After ten minutes with no answer, Divoox cancels the order on its own, refunds you, and lets you know on your phone.',
          'Once the restaurant accepts, the food is in the kitchen and the order can’t be canceled from the app. If something is wrong, tap “Problems with your order?” and a real person will help you.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-cancelar-en.webp',
            alt: 'Paid order in the Divoox app with the question “We’ll refund all your money to your card. Cancel it?” and the “Yes, cancel” button.',
            pie: 'Before canceling, the app asks first: nothing gets canceled by an accidental tap.',
          },
          {
            src: '/docs/recorrido-cliente-cancelado-en.webp',
            alt: 'Canceled order in the Divoox app with the notice that all the money was refunded to the card.',
            pie: 'Canceled: it tells you why and that the money goes back to your card.',
          },
        ],
        preguntas: ['How do I cancel an order?', 'Do I get my money back if I cancel?'],
        pasos: [
          'Open your order in the app. While it says “Payment received. Waiting for the restaurant to accept” (or “Order sent…” if you pay on delivery), you’ll see “Cancel order.”',
          'Tap it. The app asks if you’re sure and reminds you that you get everything back.',
          'Tap “Yes, cancel.” The order is canceled right away.',
          'The refund goes out immediately to the same card. Depending on your bank, it can take 5 to 10 business days to show on your statement.',
        ],
        nota: 'If the restaurant doesn’t confirm your order within 6 minutes, we cancel it and refund you without you lifting a finger.',
      },
      {
        id: 'my-account',
        titulo: 'My account: your orders, cards, and details',
        resumen:
          'All your orders and their status, the cards you saved, and your details, in one place in the app.',
        explicacion: [
          'In “My account” you have your full history: every order with the restaurant, date, total, and how it ended. Tap one to see it again or to report a problem with that order.',
          'That’s also where your saved cards are, so you can order faster next time. You can remove one anytime from the three-dot menu; you’ll be asked to confirm first.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-mi-cuenta-en.webp',
            alt: '“My account” screen in the Divoox app with the customer’s name and email and the list of orders with restaurant, date, status, and total.',
            pie: 'My account: your details at the top and all your orders below.',
          },
        ],
        preguntas: ['Where can I see my past orders?', 'How do I remove a saved card?'],
        pasos: [
          'On the app’s home screen, tap “My account” in the bottom bar.',
          'Scroll down to see your orders. Tap any one to open it.',
          'Under “My cards,” open a card’s three-dot menu and choose “Remove this card” if you no longer use it.',
          'To delete your account completely, open the app’s three-dot menu and choose “Delete my account.”',
        ],
      },
      {
        id: 'rewards',
        titulo: 'Gifts: birthday, punch card, and win-back',
        resumen: 'Restaurants reward you for coming back. Gifts show up in your cart on their own.',
        capturas: [
          {
            src: '/docs/recorrido-cliente-regalo-en.webp',
            alt: 'Cart in the Divoox app with the birthday gift applied in green and the discount in the total breakdown.',
            pie: 'On your birthday, the gift shows up in your cart on its own and comes off the total.',
          },
        ],
        preguntas: ['How do I get my birthday gift?', 'How does the punch card work?'],
        pasos: [
          'Add your birthday to your account to get the birthday gift from your favorite restaurants.',
          'Every order earns a punch at restaurants with a punch card. Complete it and get a free dish.',
          'If you haven’t ordered in a while, some restaurants offer a win-back discount.',
          'When a gift is yours, you’ll see it in the cart before paying. Tap it to apply; it comes off the total.',
        ],
        nota: 'Gifts are funded by the restaurant from a share of its sales, not by Divoox. That’s why each restaurant chooses its own.',
      },
      {
        id: 'special-instructions',
        titulo: 'Special instructions for an item',
        resumen:
          'Ask for “no onions” or “well done” on each item, and the restaurant sees it in your order.',
        explicacion: [
          'Tap the item and, below the options, write what you need under “Special instructions”. Each item has its own note.',
          'If you order the same item twice with different notes, they show up as two lines in your cart so they don’t get mixed up.',
          'The restaurant sees the note next to the item, on its screen and on the printed ticket. Notes are for simple changes; anything that costs extra is chosen with the item’s options.',
          'Allergies: in your cart, below the notes for your driver, there’s an “Allergies” box. Write what you can’t eat there (for example, peanuts or shellfish). The restaurant sees it highlighted in red on its screen and at the top of the printed ticket. If they can’t meet it, they reject the order and you get all your money back.',
        ],
        capturas: [
          {
            src: '/docs/cliente-nota-plato-en.webp',
            alt: 'A dish open in the Divoox app with the “Special instructions” box and a note: no ice, please.',
            pie: 'Open a dish and write your note in “Special instructions.”',
          },
        ],
        preguntas: [
          'How do I order an item without onions?',
          'Where do I write a note for the restaurant?',
        ],
        pasos: [
          'Tap the item on the restaurant’s menu.',
          'Write your note under “Special instructions”.',
          'Tap “Add to cart”. The note shows in your cart next to the item.',
        ],
      },
      {
        id: 'restaurant-ratings',
        titulo: 'See a restaurant’s rating',
        resumen:
          'The stars, how many ratings it has and what other customers wrote, before you order.',
        explicacion: [
          'In the restaurant list and in search, under the name, you see the stars and the number of ratings, for example “★ 4.8 (120)”.',
          'Inside the restaurant, above the menu, there’s “Ratings & reviews”: the latest reviews with a comment, with the reviewer’s first name and the restaurant’s reply.',
          'A restaurant with fewer than 10 ratings shows as “New”. Only ratings from real Divoox orders count.',
        ],
        capturas: [
          {
            src: '/docs/cliente-calificacion-en.webp',
            alt: 'Restaurant page in the Divoox app showing “★ 4.8 (12)” and a review with the restaurant’s reply.',
            pie: 'The stars up top and the reviews before the menu.',
          },
        ],
        preguntas: ['How do I see a restaurant’s stars?', 'Why does a restaurant say “New”?'],
        pasos: [
          'Open Divoox and search for the restaurant, or find it in the list.',
          'Under the name you’ll see its rating and how many ratings it has.',
          'Tap it: above the menu you can read the reviews and the restaurant’s replies.',
        ],
      },
      {
        id: 'rate',
        titulo: 'Rate the food and the driver',
        resumen: 'Two separate ratings. If the food was late, it’s not the driver’s fault.',
        capturas: [
          {
            src: '/docs/recorrido-cliente-calificar-en.webp',
            alt: 'Delivered order with star ratings for the food and the driver.',
            pie: 'When it arrives, you rate the food and the driver separately.',
          },
          {
            src: '/docs/cliente-gusto-plato-en.webp',
            alt: 'Rating a delivered order: five stars for the food, compliments for the restaurant, and “How was each item?” with “Liked it” marked on the item.',
            pie: 'Mark “Liked it” or “Didn’t like it” on each item you ordered.',
          },
        ],
        preguntas: [
          'How do I rate the food and the driver?',
          'What if the food was late because of the restaurant?',
        ],
        pasos: [
          'When the order arrives, the order screen shows “How was everything?”',
          'Rate the food (the restaurant) and your driver separately, with stars.',
          'If you give the driver a low rating but the problem was the food or the restaurant’s delay, flip the switch: the rating won’t count against them.',
          'If you like, under “How was each item?” mark “Liked it” or “Didn’t like it” for each item you ordered.',
          'With 5 stars, “What went well?” lets you pick compliments; with 3 or fewer, “What went wrong?” lets you pick the reason. It’s optional.',
          'Tap “Send rating.” Thanks: it makes delivery better for everyone.',
        ],
        explicacion: [
          'Your food rating counts toward the restaurant’s average. Once a restaurant has 10 or more ratings, everyone sees its stars and number of ratings in the list and on its page, along with the latest comments and the restaurant’s replies. Only your first name is shown.',
          'With fewer than 10 ratings, the restaurant shows as “New”. Only ratings from real Divoox orders count.',
          'What you mark on each item helps others choose: once an item has five votes or more, the menu shows it under the price, for example “Liked by 92% (40)”. Only items that were really in your order count.',
        ],
      },
      {
        id: 'compliments-and-reasons',
        titulo: 'Compliments and reasons when you rate',
        resumen:
          'With 5 stars you pick what went well; with 3 or fewer, what went wrong. One tap, no typing.',
        capturas: [
          {
            src: '/docs/cliente-elogios-elegidos-en.webp',
            alt: 'The app’s “How was everything?” screen with 5 stars for the food and the driver, and the “Friendly” and “Fast” compliments picked.',
            pie: 'With 5 stars you pick what went well, in one tap.',
          },
          {
            src: '/docs/cliente-motivos-en.webp',
            alt: 'The food at 2 stars with “What went wrong?” open and “Arrived cold” picked.',
            pie: 'With 3 stars or fewer you pick what went wrong.',
          },
        ],
        preguntas: [
          'How do I compliment my driver?',
          'How do I say what went wrong with my order?',
          'Does the driver see what I picked?',
        ],
        pasos: [
          'When the order arrives, under “How was everything?” rate the food and the driver with stars.',
          'If you give 5 stars, “What went well?” appears: tap any compliments, for example “Friendly,” “Fast,” “Handled the food with care,” or “Followed instructions” for the driver, and “Well packaged” or “Generous portions” for the restaurant.',
          'If you give 3 stars or fewer, “What went wrong?” appears: tap the reason, for example “Arrived late” or “Arrived cold.”',
          'Tap “Send rating.”',
        ],
        explicacion: [
          'Compliments go to the driver: their app shows how many times they were praised for each one, just like the big delivery apps.',
          'Reasons for a low driver rating aren’t shown to the driver: our team reviews them to help them improve.',
          'What you pick about the food goes to the restaurant’s reviews, so it knows what it does well and what to improve.',
          'With 4 stars nothing opens: your rating says it all. If you change the stars, what you picked is cleared so you can choose again.',
        ],
      },
    ],
  },
  {
    id: 'restaurants',
    titulo: 'For merchants',
    icono: 'chef',
    guias: [
      {
        id: 'cancel-ready-order',
        titulo: 'Canceling an order that is already ready',
        resumen:
          'A ready order already has food made and, sometimes, a driver on the way. That’s why you cancel it by asking support, with the reason. We tell you up front who covers the food.',
        explicacion: [
          'While an order is new or being prepared, you can reject it yourself from the three dots. Once you mark it “Ready,” the option changes to “Ask support to cancel”: that’s how the big delivery apps work too, because by then there is prepared food and an assigned driver.',
          'You pick the reason from a short list: an item ran out, the store closed, it was prepared wrong, the customer called to cancel, the driver never arrived after 15 minutes, or another. Under the reason you see who covers the prepared food: if the cause is the restaurant’s, the restaurant isn’t paid for it; if the cause is the customer’s, the delivery’s or Divoox’s, the restaurant is paid.',
          'Our team reviews the request within minutes. If it’s approved, the order is canceled, the customer gets all their money back and the driver is told right away. If it isn’t, the order continues and you get the reason. Meanwhile you see “Cancellation requested” on the order.',
        ],
        capturas: [
          {
            src: '/docs/restaurante-cancelar-listo-menu-en.webp',
            alt: 'A ready order in the restaurant dashboard with the three-dot menu open and the option “Ask support to cancel.”',
            pie: 'On a ready order, the three dots show “Ask support to cancel.”',
          },
          {
            src: '/docs/restaurante-cancelar-listo-motivo-en.webp',
            alt: 'The “Ask support to cancel” form with the reason chosen and, below it, the explanation of who covers the food.',
            pie: 'You choose the reason and see who covers the food before sending.',
          },
          {
            src: '/docs/restaurante-cancelar-listo-enviada-en.webp',
            alt: 'The ready order with the notice “Cancellation requested: support is reviewing it.”',
            pie: 'The order stays in progress while support reviews.',
          },
        ],
        preguntas: [
          'How do I cancel an order that is already ready?',
          'Who pays for the food if a ready order is canceled?',
        ],
        pasos: [
          'In “Orders,” find the ready order and tap the three dots.',
          'Tap “Ask support to cancel” and choose the reason.',
          'Read who covers the food, add a detail if needed and tap “Send to support.”',
          'Wait for the notice: if approved, the order is canceled and the customer is refunded. It works the same in the Divoox Merchant app, from the order’s three dots.',
        ],
      },
      {
        id: 'bring-divoox-to-your-city',
        titulo: 'Your city doesn’t have Divoox yet: how to ask for it',
        resumen:
          'You can register your restaurant from any country. If Divoox doesn’t deliver in your city yet, you ask with one tap and we open first where the most restaurants ask.',
        explicacion: [
          'Sign-up isn’t limited by country: you create your account, add your restaurant details, your menu and your photos, and everything is ready for opening day.',
          'If your store’s address is in an area Divoox doesn’t reach yet, the “Bring Divoox to my city” card appears in “My restaurant.” You type your city and country, send it and our team writes to you.',
          'On that same screen, your restaurant photo can be uploaded from your files or taken on the spot with “Take photo”: on a phone it opens the camera and on a computer, the webcam.',
        ],
        capturas: [
          {
            src: '/docs/restaurante-traer-divoox-en.webp',
            alt: 'The “My restaurant” screen with the “Bring Divoox to my city” card and the “City and country” field filled in.',
            pie: 'If your city isn’t covered yet, you ask for it right here.',
          },
          {
            src: '/docs/restaurante-tomar-foto-en.webp',
            alt: 'The restaurant photo field with two buttons: “Upload from files” and “Take photo.”',
            pie: 'Every photo field has “Upload from files” and “Take photo.”',
          },
        ],
        preguntas: [
          'Can I register my restaurant if Divoox isn’t in my country?',
          'How do I ask for Divoox to come to my city?',
        ],
        pasos: [
          'Create your restaurant account and complete “My restaurant” with your address.',
          'If “Bring Divoox to my city” appears, type your city and country and send it.',
          'Keep adding your menu and photos: when we open in your city, your restaurant is ready.',
        ],
      },
      {
        id: 'reviews-and-replies',
        titulo: 'Your customers’ reviews and how to reply',
        resumen:
          'Under Reviews you see what each customer rated and wrote, and you reply publicly. The customer sees your reply in their order.',
        explicacion: [
          'Open Reviews in the panel menu. At the top you see your average, how many reviews you have and how many you replied to. Each review shows the stars, the comment, the customer’s first name and the order number.',
          'Tap “Reply”, write calmly and tap “Publish reply”. It’s published once and the customer sees it in that order’s details.',
          'Once you have 10 or more ratings, your average and your latest reviews with comments, along with your replies, appear on your store page for every customer. Until then you show as “New”.',
          'To go faster, above the box there are suggested replies based on the stars, with the customer’s name: tap one, change it if you want and publish it.',
          'When the customer marked that the driver wasn’t at fault for a low rating, you see it noted.',
          'Above the reviews is “Your items, according to customers”: how many people liked each item, least liked first, so you know what to improve. An item shows once it has five votes or more, and your customers see the same on the menu.',
          'You also see “What customers praise most” (for example “Well packaged” or “Generous portions”) and “What went wrong” (for example “Arrived cold” or “Missing items”), with how many times customers picked each one. Each review shows the ones that customer picked.',
          'The owner and managers can reply; staff can only read them.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-resenas-en.webp',
            alt: 'Reviews screen in the restaurant panel with a 5/5 rating and the “Your reply” box ready to publish.',
            pie: 'You reply publicly and the customer sees it in their order.',
          },
        ],
        preguntas: ['Where do I see my reviews?', 'Can I reply to a customer?'],
        pasos: [
          'Panel menu → Reviews, or in the Divoox Merchant app: More → Reviews.',
          'In the Divoox Merchant app, the More tab opens your restaurant details, earnings, team and account settings (password, sign out and delete account) right inside the app.',
          'Tap “Reply” on the review (or type your reply in the app) and publish.',
        ],
      },
      {
        id: 'test-order',
        titulo: 'Send yourself a test order',
        resumen:
          'Before you open, send yourself a test order: it rings the alarm like a real one and you practice accepting, printing, and marking it ready. Nothing is charged, no driver is sent, and it doesn’t count in your sales.',
        capturas: [
          {
            src: '/docs/restaurante-pedido-prueba-boton-en.webp',
            alt: 'The restaurant dashboard Orders screen with the “Send a test order” button at the top.',
            pie: 'On Orders, the button to send yourself a test is at the top.',
          },
          {
            src: '/docs/restaurante-pedido-prueba-nuevo-en.webp',
            alt: 'An order marked “TEST” with two menu items and the buttons to accept it with a prep time.',
            pie: 'It arrives marked “TEST,” with items from your menu: accept it like a real one.',
          },
          {
            src: '/docs/restaurante-pedido-prueba-listo-en.webp',
            alt: 'The ready test order, with “Print ticket” and the green “Finish the test” button.',
            pie: 'Ready: wrap it up with “Finish the test.” No driver is sent.',
          },
          {
            src: '/docs/restaurante-app-prueba-nuevo-en.webp',
            alt: 'The test order on Home in the Divoox Merchant app: “TEST” with its items, the prep time, and “Accept order · 20 min.”',
            pie: 'In the Divoox Merchant app, the test order lands on Home just like a real one.',
          },
          {
            src: '/docs/restaurante-app-prueba-listo-en.webp',
            alt: 'The ready test order in the app: the steps in green up to “Ready” and the green “Finish the test” button.',
            pie: 'In the app, you also wrap it up with “Finish the test.”',
          },
        ],
        preguntas: [
          'How do I check that orders reach me?',
          'How do I practice with my team before opening?',
          'Is the test order charged or counted in my sales?',
        ],
        pasos: [
          'In the dashboard, go to Orders and tap “Send a test order.” In the Divoox Merchant app, the button is on Home, below new orders.',
          'An order marked “TEST” arrives with one or two items from your menu, with the usual alarm.',
          'Accept it with a prep time, print the ticket if you use a printer, and tap “Ready!”',
          'Tap “Finish the test.” Done: now you know what an order looks like from start to finish.',
        ],
        explicacion: [
          'The test order looks just like a real one on your screen, but nobody paid for it: no one is charged, no driver is sent, and it doesn’t show up in your sales, reports, or payouts.',
          'You need at least one available item on your menu, because the order is built from your items.',
          'You can have one open at a time and up to ten a day. To start over, reject it from the three dots and send another.',
          'A test order has no pickup QR code and no “Report a problem” option, because no driver or support team member handles it.',
          'It’s also a great way to train your team on how to handle an order without fear of mistakes.',
        ],
      },
      {
        id: 'promotions',
        titulo: 'Promotions you create and fund',
        resumen:
          'Set up your own promotion —a percentage off, free delivery, or “spend X, save Y”— with dates and an order limit. It shows with its badge in the customer app, applies automatically, and you fund it from what you earn on each order.',
        // MOCKUP (BRE-R2): replace with the real dashboard capture in BRE-5b.
        capturas: [
          {
            src: '/docs/restaurante-promociones-en.webp',
            alt: 'The Promotions screen in the restaurant dashboard: the “New promotion” form with 20% off and a 5-dollar maximum per order, and below, “Your promotions” with the orders and what each one cost you.',
            pie: 'Create your promotion in the dashboard and see how each one is doing below.',
          },
          {
            src: '/docs/restaurante-app-promociones-en.webp',
            alt: 'Promotions in the Divoox Merchant app: the type (percentage off, free delivery, or spend and save), the discount, the minimum order, the maximum orders, and the dates.',
            pie: 'You can also create it from the Divoox Merchant app: More → Promotions.',
          },
          {
            src: '/docs/cliente-promo-lista-en.webp',
            alt: 'The restaurant list in the customer app with the green “20% off” badge under the restaurant’s name.',
            pie: 'Your customers see the badge in the restaurant list,',
          },
          {
            src: '/docs/cliente-promo-ficha-en.webp',
            alt: 'The restaurant page in the customer app with the “20% off” badge above the menu.',
            pie: 'on your page,',
          },
          {
            src: '/docs/cliente-promo-carrito-en.webp',
            alt: 'The cart summary: food 20 dollars, “20% off” minus 4 dollars, delivery, service fee, tip, and total.',
            pie: 'and in the cart, where the discount comes off automatically.',
          },
        ],
        preguntas: [
          'How do I create a promotion for my restaurant?',
          'Who pays for my promotion’s discount?',
          'How do I offer free delivery from my restaurant?',
        ],
        pasos: [
          'In the dashboard, go to Promotions. In the Divoox Merchant app: More → Promotions.',
          'Pick the type: percentage off (1% to 50%, with a per-order maximum if you want), free delivery, or “spend X, save Y.”',
          'If you want, set a minimum order and a maximum number of orders. Choose when it starts and ends.',
          'Tap “Create promotion.” Customers see the badge in the restaurant list, on your page, and in the cart, and the discount applies automatically.',
          'On the same screen you see how many orders used it and what it cost you. To stop it early, tap “End.”',
        ],
        explicacion: [
          'You fund the promotion: the discount comes out of what you earn on each order, and you see it in your Earnings. Divoox charges you nothing extra for running it.',
          'Your commission is calculated on the food price before the discount, just like on the big delivery apps.',
          'With “free delivery,” the driver still earns the full delivery fee: you cover it.',
          'It applies to orders paid by card. If an order qualifies for more than one of your promotions, the one that saves the customer the most applies.',
          'You can run up to five promotions at a time.',
        ],
      },
      {
        id: 'sponsored-listings',
        titulo: 'Ads: show first and pay only per order',
        resumen:
          'With an ad, your restaurant shows first on the app’s home screen with a “Sponsored” label. You pay only for delivered orders that come from your ad.',
        explicacion: [
          'When Divoox turns on ads, “Ads” appears in the panel menu. There you see the price per order, turn on your ad and enter your weekly budget.',
          'With your ad on, your restaurant can show among the first on the app’s home screen, with the word “Sponsored” under its name. Only open restaurants are shown.',
          'You pay only when a customer taps your ad, orders and the order is delivered. You never pay for views or taps. The charge comes out of your balance in Earnings, and your sale stays whole.',
          'You never spend more than your budget: when your spend in the last seven days reaches the limit, your ad stops showing until there’s room again.',
          'Below, you see how many people viewed your ad, how many tapped it, how many orders came in and how much you spent in the last 30 days.',
          'The owner and managers can turn it on and change the budget.',
        ],
        capturas: [
          {
            src: '/docs/restaurante-anuncios-en.webp',
            alt: 'The Ads screen in the restaurant panel: ad on, weekly budget and the last 30 days of results.',
            pie: 'Turn on your ad, set your budget and see views, taps, orders and spend.',
          },
          {
            src: '/docs/cliente-inicio-patrocinado-en.webp',
            alt: 'The Divoox app home screen with a restaurant labeled “Sponsored” near the top.',
            pie: 'This is how customers see you: near the top, with the “Sponsored” label.',
          },
        ],
        preguntas: [
          'How do I advertise my restaurant on Divoox?',
          'How much does an ad cost?',
          'Am I charged for views or taps?',
        ],
        pasos: [
          'Panel menu → Ads.',
          'Check “Ad on” and enter your weekly budget.',
          'Tap “Save ad.” Come back anytime to see the results.',
        ],
      },
      {
        id: 'auto-accept',
        titulo: 'Accept orders automatically',
        resumen:
          'Turn on one switch and every new order is accepted with the suggested time, and a driver is sent right away.',
        explicacion: [
          'On the Orders screen in the dashboard, or on Home in the Divoox Merchant app, you’ll find “Accept orders automatically”. When it’s on, every new order is accepted as soon as the customer pays, with the suggested prep time (your kitchen’s real average plus any “Busy kitchen” minutes).',
          'The new-order sound still plays so your team starts cooking. The customer sees right away that you accepted, and we look for a driver without waiting.',
          'An order scheduled for later is accepted automatically 45 minutes before its time. If an item is missing and the customer hasn’t decided what to do yet, the order waits for their answer.',
          'You can turn it off anytime, for example during your busiest hours. Only the owner and managers can change it.',
        ],
        capturas: [
          {
            src: '/docs/restaurante-aceptar-automatico-en.webp',
            alt: 'The Orders screen in the Divoox restaurant panel, with the “Accept orders automatically” checkbox.',
            pie: 'The “Accept orders automatically” checkbox sits above your orders.',
          },
        ],
        preguntas: [
          'How do I accept orders automatically?',
          'What happens to scheduled orders when auto-accept is on?',
        ],
        pasos: [
          'Open Orders in the dashboard or Home in the Divoox Merchant app.',
          'Turn on “Accept orders automatically”.',
          'From now on, new orders go straight to preparation.',
        ],
      },
      {
        id: 'holidays-and-closures',
        titulo: 'Holidays and closures',
        resumen:
          'Mark the days you don’t open (Christmas, vacation, repairs) and on that day your restaurant shows as closed even within your hours.',
        explicacion: [
          'Under My restaurant, below the schedule, there’s “Holidays and closures”. Pick the date, write a reason (only your team sees it) and tap “Add closure”.',
          'That day customers see your restaurant closed and can’t order, without touching the schedule or the open switch. The next day it comes back on its own.',
          'To remove a closure, tap “Remove” in the list.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-festivos-en.webp',
            alt: '“Holidays and closures” section of the panel with December 25 marked as closed for Christmas.',
            pie: 'A marked day closes the restaurant even inside its hours.',
          },
        ],
        preguntas: [
          'How do I close on a specific day?',
          'Do I have to change the schedule for a holiday?',
        ],
        pasos: ['My restaurant → Holidays and closures.', 'Pick the date and add the closure.'],
      },
      {
        id: 'team-and-roles',
        titulo: 'Your team: managers and staff',
        resumen:
          'Add the people at your restaurant with their own account and role. Each one signs in to the panel and the app without sharing your password.',
        explicacion: [
          'Under Team (panel menu) the owner adds someone by email. The person must first sign up in the Divoox panel as a restaurant, without creating their own restaurant.',
          'Roles: a manager replies to reviews, reorders the menu and sets holidays; staff handles orders and the day-to-day menu. Only the owner adds or removes people, changes the plan and manages money.',
          'Everyone signs in with their own account and sees the same restaurant. To remove someone, “Remove from team”.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-equipo-en.webp',
            alt: 'Team screen in the restaurant panel with the owner’s role and the form to add someone by email and role.',
            pie: 'The owner adds staff or managers with their own account.',
          },
        ],
        preguntas: ['Can I give my manager access without my password?', 'What can each role do?'],
        pasos: [
          'Ask the person to sign up in the panel as a restaurant.',
          'Team → Add someone → their email and role.',
        ],
      },
      {
        id: 'menu-order',
        titulo: 'Your menu order',
        resumen:
          'Decide the order customers see your categories and items: with the up and down arrows under Menu.',
        explicacion: [
          'Under Menu, above the list, there’s “Category order”: move them up or down with the arrows. That’s how they show in the app.',
          'Within each category, every item has arrows to move it up or down. Changes save instantly.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-orden-menu-en.webp',
            alt: 'Menu screen in the panel with the “Category order” block and the arrows to move each category and item up or down.',
            pie: 'The arrows order the menu exactly as the customer sees it.',
          },
        ],
        preguntas: ['How do I put my star dishes first?'],
        pasos: ['Menu → category arrows.', 'Each item’s arrows within its category.'],
      },
      {
        id: 'store-not-receiving-orders',
        titulo: 'Why does my store show as not receiving orders?',
        resumen:
          'If your Divoox app or panel doesn’t check in for 5 minutes, your store stops receiving orders so no customer waits for nothing. It comes back on its own as soon as you open it again.',
        explicacion: [
          'While your Divoox app or panel is open, it tells Divoox every few seconds that you’re ready for orders.',
          'If that check-in doesn’t arrive for 5 minutes (the tablet turned off, the internet dropped, or the app closed), customers see your store as closed and can’t order. That way an order never lands on a screen nobody is watching and gets canceled.',
          'We let you know by phone notification and email. You don’t need to do anything else: as soon as you open the app or panel again, your store shows as open on its own, and we let you know you’re receiving orders again.',
          'If you close your store on purpose with the open/close switch, that isn’t a pause: it stays closed until you open it.',
          'The green “Taking orders” label shows only when you really are: open, within your hours, and with the app or panel checking in. If you’re open but outside your hours, you’ll see “Open, outside hours” in gray: customers can’t order until your shift starts.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-semaforo-rojo-en.webp',
            alt: 'Restaurant dashboard with a red traffic light.',
            pie: 'The traffic light tells you why orders aren’t coming in.',
          },
          {
            src: '/docs/recorrido-restaurante-cocina-ocupada-en.webp',
            alt: 'Busy kitchen pause in the restaurant dashboard.',
            pie: 'Busy kitchen: pause for a while.',
          },
        ],
        preguntas: [
          'Why do customers see my store as closed when I opened it?',
          'What happens if my internet goes down?',
          'How do I start receiving orders again?',
        ],
        pasos: [
          'Keep the Divoox app or panel open while your store is open.',
          'If you get the “Your store isn’t receiving orders” notification, check your connection and open the app or panel.',
          'As soon as you open it, your store comes back on its own and you get the “You’re receiving orders again” notification.',
        ],
      },
      {
        id: 'restaurant-app',
        titulo: 'The Divoox Merchant app: orders, timing, the pickup code, and your menu',
        resumen:
          'From the counter phone or tablet: the alarm tells you about every new order, you accept it with its prep time, follow each one in the kitchen, show the code to the driver, and edit your menu, with your sales for today, the week, and the month.',
        explicacion: [
          'Home: at the top you see your restaurant and whether it’s taking orders (with the button to pause), plus three numbers: new orders, preparing, and completed today. Each new order arrives with an alarm, a timer showing how long it has been waiting, what was ordered, and the price.',
          'Accept: choose the prep time (the suggested one is marked in green) and tap “Accept order.” If you’re out of an item, tap it under “Out of an item?” and we ask the customer what they’d like to do.',
          'Preparing: when you open the order you see the steps (confirmed, preparing, ready, picked up), the time elapsed, and the time left. Tap “+5 min” for more time and “Mark as ready” when it’s good to go. If you told the customer you’re out of an item, “Mark as ready” doesn’t show until they decide.',
          'Ready for pickup: a large code with the order number appears. The driver scans it from their app, takes a photo of the bag, and you see it on your screen to confirm it’s your order.',
          'Orders: the ones in progress and those from the last 24 hours, by group. My menu: your dishes with photo, price, and whether they’re active or sold out; tap “Add” to create one and use the three dots to edit, mark sold out, or delete. Stats: sales, orders, average ticket, and what you keep, for today, the week, and the month.',
          'On a tablet, new orders stay on the left and the ones in the kitchen on the right, with large buttons you can use with busy hands.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restapp-nuevo-en.webp',
            alt: 'Divoox Merchant app home: the restaurant open, counters for new, preparing, and completed today, and a new order with its timer, the prep time, and the “Accept order” button.',
            pie: 'Every new order arrives with an alarm and a suggested time.',
          },
          {
            src: '/docs/recorrido-restapp-preparando-en.webp',
            alt: 'Order being prepared: order steps, time elapsed and time left, and the “+5 min” and “Mark as ready” buttons.',
            pie: 'See how long each order has been cooking and how much time is left.',
          },
          {
            src: '/docs/recorrido-restapp-listo-en.webp',
            alt: 'Order ready for pickup with the large code for the driver and the photo of the bag the driver took.',
            pie: 'The driver scans the code to confirm it’s their order.',
          },
          {
            src: '/docs/recorrido-restapp-menu-en.webp',
            alt: 'My menu in the Divoox Merchant app: dishes with price, the “Active” tag, and the three dots to edit, mark sold out, or delete.',
            pie: 'Your menu, editable from your phone.',
          },
          {
            src: '/docs/recorrido-restapp-estadisticas-en.webp',
            alt: 'Divoox Merchant app stats with sales, orders, average ticket, and what you keep, by day, week, and month.',
            pie: 'How you’re doing, at a glance.',
          },
          {
            src: '/docs/recorrido-restapp-pedidos-en.webp',
            alt: 'The Orders tab of the Divoox Merchant app, with In progress, Ready and Completed filters and an order in progress.',
            pie: 'In “Orders” you see the last 24 hours, filtered by status.',
          },
        ],
        preguntas: [
          'How do I accept an order from my phone?',
          'How do I mark a dish as sold out?',
          'Where can I see how much I sold today?',
        ],
        pasos: [
          'Sign in to the Divoox Merchant app with the same email and password you use for the dashboard.',
          'When the alarm rings, review the order, choose the time, and tap “Accept order.”',
          'When it’s ready, open the order and tap “Mark as ready.” If you flagged a missing item, the button comes back once the customer answers.',
          'Show the code to the driver and confirm the photo of the bag.',
          'Use “Menu” to change prices or mark a dish sold out, and “Stats” to see your sales.',
        ],
        nota: 'Sizes and extras for each dish are still edited in the web dashboard.',
      },
      {
        id: 'activation-checklist',
        titulo: 'Ready to open: what you need before taking orders',
        resumen:
          'Before turning on “Taking orders,” your restaurant needs a phone number, an address with a pin, hours, and at least one dish with a price. The checklist tells you what’s missing.',
        explicacion: [
          'In “My restaurant” you’ll see the “Ready to open” checklist. Each item gets a green check when it’s done.',
          'Required: the restaurant’s phone number (so the driver or our team can reach you), the address with the pin on the map (so the driver can get there), hours set (at least one shift), and at least one available dish with a price. Without those, the open button doesn’t turn on and tells you why.',
          'Recommended: at least 5 dishes with a photo (restaurants with photos sell much more) and the payout account connected and activated to withdraw your money (the item is checked once Stripe confirms your account; in the meantime, your sales accumulate in your wallet).',
          'Once everything required is done, the checklist says “Everything is ready to open” and you can take orders.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-activacion-en.webp',
            alt: '“Ready to open” card in the restaurant panel: phone and address checked in green; hours, dishes, photos, and payout account still pending.',
            pie: 'The checklist shows you what’s missing before opening.',
          },
        ],
        preguntas: ['Why can’t I open my restaurant?', 'What do I need to start taking orders?'],
        pasos: [
          'Go to “My restaurant” and look at the “Ready to open” checklist.',
          'Complete what’s missing: phone, address with pin, hours, and a dish with a price.',
          'Tap “Open and take orders.”',
        ],
      },
      {
        id: 'busy-kitchen-and-suggested-time',
        titulo: 'The suggested time when accepting, and “Busy kitchen”',
        resumen:
          'When you accept an order, the first button (in green) is the suggested time: your kitchen’s real average. If you’re slammed, “Busy kitchen” adds 10 or 20 minutes to every new order.',
        explicacion: [
          'When an order comes in you choose how soon it will be ready. The first button, in green and marked “suggested,” is what your kitchen really takes: the average of your last 20 orders, from accepted to ready, rounded to 5 minutes. Until you have history, it’s the time set on your profile.',
          'With the time set right, the driver arrives just as the food is ready: no waiting at your counter and no food getting cold.',
          'If the kitchen is slammed (Friday night, an event), tap “Busy kitchen” and choose +10 or +20 minutes: they’re added to the suggested time for new orders until you switch back to “Normal.” You see it in the panel and in the app.',
          'If you need more time after accepting, you still have the “+5 min” button as long as no driver has been assigned.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-cocina-ocupada-en.webp',
            alt: 'Restaurant orders panel with “Busy kitchen” set to +10 min and the green “Accept · 30 min · suggested” button on the new order.',
            pie: 'With “Busy kitchen” at +10, the suggested time goes up on its own.',
          },
        ],
        preguntas: [
          'How do I know how many minutes to set when accepting an order?',
          'What do I do if the kitchen is slammed?',
        ],
        pasos: [
          'When accepting, tap the green “suggested” button (or pick another time).',
          'If you’re slammed, tap “Busy kitchen” → “+10 min” or “+20 min.”',
          'When things calm down, switch back to “Normal.”',
        ],
      },
      {
        id: 'who-pays-me',
        titulo: 'Who pays me and when does it arrive?',
        resumen:
          'If you’re a restaurant or a driver in the United States, your payouts are made by Stripe Connect, the payments platform behind many large apps. You connect your bank account once and Stripe deposits to it.',
        explicacion: [
          'Who pays you: Stripe Connect. Divoox records every sale or every delivery with its tip in your balance, and Stripe sends that money to your bank. You enter your bank details at Stripe: Divoox never sees them.',
          'How you connect your bank: drivers, in Divoox Driver → “Earnings” → “Wallet” → “Connect my bank account”; restaurants, in the panel → “Earnings.” Stripe’s secure form opens inside Divoox, without leaving for another page: it asks for your details and your account’s, and verifies your identity. You do it only once.',
          'Which account works: a U.S. bank account, checking or savings, in your name. If you’re a restaurant, your business account, in the name of the company you registered.',
          'When it arrives: your first payout usually takes 7 to 14 days from your first charge, because Stripe reviews new accounts. After that, each withdrawal normally arrives in 2 to 3 business days. Your bank may take a little longer to show it.',
          'If a payout doesn’t arrive or the bank rejects it, the app tells you and what to fix (see “If a payout to your bank fails”). If something doesn’t add up, write to us from “I have a problem” and a person replies.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-billetera-en.webp',
            alt: 'Wallet in the Divoox Driver app with the available balance, earnings, tips and every movement with its order.',
            pie: 'Drivers: your balance and every movement, in “My wallet.”',
          },
          {
            src: '/docs/recorrido-repartidor-retiro-en.webp',
            alt: 'Driver wallet after withdrawing, with the “Withdrawal on its way to your bank” notice.',
            pie: 'After you withdraw, the money is on its way to your bank through Stripe.',
          },
          {
            src: '/docs/recorrido-restaurante-beneficios-en.webp',
            alt: 'Earnings screen in the restaurant panel with sales, what the restaurant receives and the balance.',
            pie: 'Merchants: your sales and your balance, in “Earnings.”',
          },
        ],
        preguntas: [
          'Who pays me on Divoox?',
          'How long does my money take to reach my bank?',
          'Which bank account do I need?',
        ],
        pasos: [
          'Drivers: Divoox Driver → “Earnings” → “Wallet” → “Connect my bank account.” Merchants: panel → “Earnings.”',
          'Complete your details and your account’s at Stripe (only once).',
          'Withdraw your balance: the first payout takes 7 to 14 days; after that, about 2 to 3 business days.',
        ],
      },
      {
        id: 'payout-failed',
        titulo: 'If a payout to your bank fails',
        resumen:
          'If the bank rejects a deposit, we let you know in the app and by email, and the money stays in your Divoox balance. Check your bank details under “Wallet” and withdraw again.',
        explicacion: [
          'When you withdraw your balance, the money goes out to your bank account. Sometimes the bank rejects it: closed account, mistyped number, name mismatch.',
          'If that happens, you get a phone notification and an email with the reason. The money isn’t lost: it goes back to your Divoox balance.',
          'Open “Wallet,” check or fix your bank account details and withdraw again.',
          'Our team gets the alert too and checks every day that all the money adds up: sales, charges, refunds and payouts.',
        ],
        capturas: [
          {
            src: '/docs/restaurante-beneficios-en.webp',
            alt: 'The “Earnings” screen of the Divoox restaurant panel, with today’s sales, the comparison with other apps, and the available balance.',
            pie: 'In “Earnings” you see your balance and connect or change your bank account.',
          },
        ],
        preguntas: [
          'Why didn’t my withdrawal arrive?',
          'What do I do if the bank rejected my payout?',
        ],
        pasos: [
          'Read the notice: it says why it was rejected.',
          'Open “Wallet” and fix your account details.',
          'Tap “Withdraw” again.',
        ],
      },
      {
        id: 'pickup-orders-and-age-restricted-items',
        titulo: 'Pickup orders and 21+ items',
        resumen:
          'A pickup order has no driver: you hand it over at the counter with the customer’s PIN It carries the same commission as your other orders. 21+ items are flagged in the menu and are only handed over in person with an ID check.',
        explicacion: [
          'Pickup: the customer chooses it when ordering. You see it in Orders marked “Customer picks up.” Accept it and mark it ready as usual; when the customer arrives, ask for their 4-digit PIN (it’s in their app) and tap “Handed to the customer.” The commission is the same as on all your orders: 10% for your first three months after your business is approved and 13% from month four, with 3 points invested in advertising to bring you more customers, priority placement in the app (higher in Divoox lists and search results), and a banner for your business in the app.',
          '21+ items: in the menu, when editing a dish, check “21+ only.” Those orders are delivered in hand only, and whoever hands them over (the driver, or you for pickup) checks the ID and confirms it in the app before marking it delivered.',
          'That way you stay within the law without hassle: the app won’t let you mark it delivered without that confirmation.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-recoger-en.webp',
            alt: 'A pickup order in the restaurant dashboard.',
            pie: 'How the store sees a pickup order.',
          },
          {
            src: '/docs/recorrido-restapp-recoger-pin-en.webp',
            alt: 'A pickup order in the Divoox Merchant app: “Customer picks up in store,” the customer PIN box and the “Handed to the customer” button.',
            pie: 'In the app: type the customer’s PIN and tap “Handed to the customer.”',
          },
        ],
        preguntas: [
          'How do I hand over a pickup order?',
          'What is the commission on pickup orders?',
          'How do I sell 21+ items?',
        ],
        pasos: [
          'Pickup order: accept it, mark it ready and, when the customer arrives, ask for their PIN and tap “Handed to the customer.”',
          '21+ item: in the menu, check “21+ only” on that dish.',
          'When handing over, check the ID and confirm in the app.',
        ],
      },
      {
        id: 'hours',
        titulo: 'Your hours: open and close on their own',
        resumen:
          'Set your shifts per day and Divoox opens and closes your restaurant at those times. Outside of them customers see when you open.',
        explicacion: [
          'Under “My restaurant,” at the bottom, is “Hours.” Each day can have one or more shifts (for example, 11:00 to 15:00 and 18:00 to 23:00). A shift can end after midnight.',
          'With hours set, your restaurant shows as open only within those shifts and with the take-orders button on. If you pause with the button, you’re closed even during your hours.',
          'Outside your hours, customers see “Opens today at 6:00 PM” or “Opens tomorrow at 11:00 AM” in the app, and can’t order until then.',
          'If you’re within your hours but don’t have the app or the panel open (or you paused orders), customers see “Not taking orders right now”. To receive orders, keep the Divoox Merchant app or the panel open on your computer.',
          'Without hours set, only the button applies: that’s how it worked before. The restaurant activation checklist will ask for hours.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-horarios-en.webp',
            alt: 'The restaurant hours in the panel: one row per day with opening and closing shifts and the button to copy Monday to the whole week.',
            pie: 'One shift per day, or several; and “copy Monday to the whole week” so you don’t repeat yourself.',
          },
        ],
        preguntas: [
          'How do I set my hours?',
          'What do customers see when I’m closed?',
          'Can I close after midnight?',
        ],
        pasos: [
          'My restaurant → Hours → “+ Shift” on each day, with the opening and closing time.',
          'If every day is the same, set Monday and tap “Copy Monday to the whole week.”',
          'Save. From then on you open and close automatically.',
        ],
      },
      {
        id: 'item-options',
        titulo: 'Item options: size, extras, no onions',
        resumen:
          'Each item can have option groups: the customer chooses when ordering and the price adds up automatically.',
        explicacion: [
          'When creating or editing an item, “Item options” is at the bottom. Each group is a question: “Size,” “Extras,” “No…”.',
          'Min and max say how many the customer can choose. “Size” with min 1 and max 1 forces one choice. “Extras” with min 0 and max 3 allows up to three or none.',
          'Each option has a Spanish and English name and its extra price (can be 0). An option can be marked sold out without deleting it.',
          'An option can ask for another group. On the option, choose “When chosen, also ask for” and the group: for example, in a combo, “Soda” asks for “Drink size”. The customer sees that group only when they pick that option, and can’t order without completing it.',
          'If several items share the same options, set up one and use “Copy the options from another item” on the rest.',
          'On the order, you and the driver see what was chosen next to the item: “Margherita pizza (Large, Extra cheese).”',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-opciones-en.webp',
            alt: 'Item options editor in the panel: “Size” group with min 1 and max 1, Medium and Large options with a 4-dollar extra price.',
            pie: 'A “Size” group with two options; Large adds 4 dollars.',
          },
        ],
        preguntas: [
          'How do I add sizes or extras to an item?',
          'How do I force the customer to pick a size?',
        ],
        pasos: [
          'Menu → edit the item → “+ Option group.”',
          'Group name, min and max, and its options with prices.',
          'Save the item. Customers see the options when adding it to the cart.',
        ],
      },
      {
        id: 'out-of-stock-and-more-time',
        titulo: 'If you’re out of an item or need more time',
        resumen:
          'Flag the item you’re out of and the customer decides in their app; and if you’re running late, add minutes before the driver leaves.',
        explicacion: [
          'On the order, open the three dots and tap “I’m out of an item.” Pick which one and “Notify the customer.” The customer gets a notice and decides: remove it (that part is refunded) or cancel everything. While they decide, the order waits and the Manager doesn’t count that time against you.',
          'While the customer decides, the “Ready!” button disappears from that order and you see the notice “We told the customer you’re out of …. Waiting for their answer (up to 5 minutes)…”. You can’t mark it ready until they answer, so you never prepare or hand off an order whose item is still being decided. When they answer, the button comes back. It works the same in the panel and in the Divoox Merchant app.',
          'If the customer removes it, the order comes back with the remaining items and you accept it as usual. If they don’t answer in 5 minutes, it’s removed automatically.',
          'If you already accepted and you’re running late, tap “+5 min” as long as no driver has left: the driver then arrives at the right time and the customer sees the new time. Once a driver is on the way, the time can’t change: let them know in the app.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-falta-plato-en.webp',
            alt: 'Restaurant panel with “I’m out of an item”: the list to pick the item and the “Notify the customer” button.',
            pie: 'Pick the missing item and notify the customer with one tap.',
          },
          {
            src: '/docs/restaurante-listo-espera-en.webp',
            alt: 'An order being prepared with the notice “We told the customer you’re out of Coconut lemonade. Waiting for their answer” and no “Ready!” button.',
            pie: 'While the customer decides, the order waits and there is no “Ready!” button.',
          },
        ],
        preguntas: [
          'What do I do if I’m out of an item on an order?',
          'Can I change the prep time after accepting?',
        ],
        pasos: [
          'Order’s three dots → “I’m out of an item” → pick the item → “Notify the customer.”',
          'Wait for the answer (up to 5 minutes): you can’t mark it “Ready” in the meantime. Then accept it, or carry on, with the rest.',
          'Running late? “+5 min” before the driver leaves.',
        ],
      },
      {
        id: 'your-counter',
        titulo: 'Your counter: see the driver coming, the QR code and the wait',
        resumen:
          'On your screen you see who’s coming for each order, how many minutes away they are, when they arrived and how long they wait. Next to each ready order there’s a QR code so the driver confirms it’s theirs. If their photo waits more than 2 minutes, the alarm sounds.',
        explicacion: [
          'When a driver accepts your order, the card shows their name and “arrives in X min.” When they’re 5 minutes away a short alert sounds; when they arrive, another.',
          'If they arrive before the time you promised, the card says “is here · ready in X min” and that wait doesn’t count against you. If your ready time has passed, it says “is waiting · X min past your ready time”: that’s avoidable wait, as the other apps measure it, and we save it per order.',
          'We don’t look for a driver the moment you accept: we call them so they arrive when the food is ready, based on the minutes you gave. If you finish early, tap “Ready!” and it goes out right away.',
          'Next to each ready order there’s a large QR code and the 4-character number. The driver scans it from their app: that confirms they’re taking the right order. If they also photograph the bag, the order goes out without you touching anything.',
          'If they didn’t scan, you see their photo with the green “Confirm: I handed it to the driver” button. If that photo waits more than 2 minutes, the card turns yellow and the alarm sounds: the driver is waiting on you.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-confirmar-recogida-en.webp',
            alt: 'Restaurant panel with the ready order: the QR code, the number, the driver’s photo and the green confirm button.',
            pie: 'The QR code for the driver, their photo and the confirm button in case they didn’t scan.',
          },
        ],
        preguntas: [
          'How do I know the driver is on the way?',
          'What’s the QR code next to the order?',
          'Why did the order turn yellow?',
        ],
        pasos: [
          'Accept with the real prep time: that’s how we call the driver at the right moment.',
          'When it’s ready, tap “Ready!” even if the driver hasn’t arrived.',
          'Show them the QR code on the screen; if they don’t scan, look at their photo and tap “Confirm.”',
        ],
      },
      {
        id: 'get-started',
        titulo: 'Put your restaurant on Divoox',
        resumen:
          'Create your account, complete your profile, and wait for approval. No lock-in contracts.',
        capturas: [
          {
            src: '/docs/recorrido-restaurante-registro-en.webp',
            alt: 'Form to create a restaurant account in the Divoox dashboard, with your name, email, phone, and password.',
            pie: 'Merchants create their account in the web dashboard or in the app.',
          },
          {
            src: '/docs/recorrido-app-restaurante-app-entrar-en.webp',
            alt: 'Sign-in screen of the Divoox Merchant app with the “Create a restaurant account” link and “Need help?”.',
            pie: 'From your phone: in the app, tap “Create a restaurant account.”',
          },
          {
            src: '/docs/recorrido-app-restaurante-app-crear-cuenta-en.webp',
            alt: '“Create account” form in the Divoox Merchant app on a phone, with name, email, mobile phone and password, and the “Back to sign in” arrow.',
            pie: 'You create the account on your phone. No computer needed.',
          },
          {
            src: '/docs/recorrido-app-restaurante-app-completar-en.webp',
            alt: 'The Divoox Merchant app right after creating the account, with the “Complete my restaurant” button.',
            pie: 'Once you’re in, “Complete my restaurant” opens your profile right there.',
          },
          {
            src: '/docs/recorrido-restaurante-activacion-en.webp',
            alt: '“My restaurant” screen with the name, cuisine, phone, address, and description in both languages, under review.',
            pie: 'You fill in your profile and it stays under review until our team approves it.',
          },
          {
            src: '/docs/recorrido-restaurante-abierto-en.webp',
            alt: 'Approved restaurant in the Divoox dashboard, taking orders, with the button to close for now.',
            pie: 'Approved: open with one tap and start taking orders.',
          },
        ],
        preguntas: [
          'How do I put my restaurant on Divoox?',
          'How long does approval take?',
          'How do I open and close my restaurant?',
        ],
        pasos: [
          'From your phone: open the Divoox Merchant app, tap “Create a restaurant account” and sign up with your email. Then tap “Complete my restaurant.” From a computer: go to divoox.com, tap “Dashboard,” and create your account there.',
          'Under Account → “My details and vehicle” → “Start delivering” you see the four steps and which one is missing: your details and vehicle, your ID and photo, the background check, and your payout account. Each step opens with a tap.',
          'In “My restaurant,” fill in the name, cuisine, phone, and address. Use “Use this computer’s location” if you’re at the restaurant.',
          'Upload a cover photo: a clear, well-lit photo sells more. We shrink it for you so it loads fast.',
          'Save and set your hours. Divoox reviews your profile right away: if it’s complete (name, phone, map location, photo, and hours) it’s approved on the spot; if something is missing, we message you on WhatsApp or by email saying exactly what. Add it and it’s approved automatically.',
          'Once approved, tap “Open and take orders.” You can close anytime.',
        ],
      },
      {
        id: 'store-catalog',
        titulo: 'Upload your store catalog: grocery, pharmacy, liquor and more',
        resumen:
          'If you run a grocery store, pharmacy, liquor store, hardware store or another shop, upload your products with a spreadsheet or one by one. They’re ready for launch day.',
        explicacion: [
          'Divoox isn’t just food. In “Products (store)” you choose your business type: grocery, convenience, pharmacy, liquor, hardware, pets, beauty or another store. Each type appears in its own service in the app: Grocery, Pharmacy, Liquor or More.',
          'You can upload thousands of products at once with the spreadsheet. Download the template, fill one row per product (SKU, barcode, name, brand, size, category, price and stock) and upload it. Before saving, Divoox shows how many products will be created, how many updated, and which row has an error so you can fix it. If you upload the spreadsheet again, products update by SKU: they’re never duplicated.',
          'Barcodes are checked with their check digit, so a mistyped number doesn’t slip through. When you add a product one at a time, type the barcode and tap “Fill in from the barcode”: we bring the name, brand, size and photo from Open Food Facts, an open product database, and you just check the price and save. You can sell by unit or by weight, and flag products with alcohol, tobacco or over-the-counter medicine: Divoox checks age at delivery. Prescription medicines can’t be sold yet.',
          'A product is never deleted: if you run out, mark it out of stock for today and it comes back on its own tomorrow, or reactivate it whenever you want.',
          'Your catalog isn’t shown to the public yet. Upload it now, and on the day we open stores in your city, your products are already there.',
          'Each product can have its photo: tap “Product photo” and upload it from your computer or phone, or let it come in with the barcode. Before we store it we remove the hidden data (the location and the phone model) and keep it light in three sizes, so it loads fast in your store. The summary shows how many products are “Without photo”: it goes down with each photo you upload. In the Divoox app for your business, under “More” → “Products,” you open the same catalog.',
        ],
        capturas: [
          {
            src: '/docs/tiendas-productos-en.webp',
            alt: 'A store’s Products screen in the Divoox dashboard, with the spreadsheet preview and the product list.',
            pie: 'Check the spreadsheet before saving and see each error by row.',
          },
          {
            src: '/docs/recorrido-web-tienda-foto-producto-en.webp',
            alt: 'A product form in a store’s dashboard, with the uploaded photo, name, category, and price.',
            pie: 'You upload the product photo right there, along with its name and price.',
          },
          {
            src: '/docs/recorrido-restapp-mas-productos-en.webp',
            alt: '“More” tab of the Divoox app for businesses, with the “Products” option below the store info.',
            pie: 'From your phone: “More” → “Products.”',
          },
        ],
        preguntas: [
          'How do I add a photo to a product?',
          'How do I upload my grocery store or pharmacy products?',
          'Which columns does the product spreadsheet have?',
          'What happens if I upload the spreadsheet again?',
          'Can I sell alcohol or medicine?',
        ],
        pasos: [
          'In the dashboard, open “Products (store)” and choose your business type.',
          'Tap “Download the template” and fill one row per product.',
          'Upload the file and tap “Check the spreadsheet”.',
          'Fix any rows with errors and tap “Save”.',
          'To mark a product out of stock, tap “Out of stock today”; it comes back tomorrow.',
        ],
      },
      {
        id: 'store-catalog-photo',
        titulo: 'Add your products with a photo',
        resumen:
          'Take a photo of the product and Divoox reads its name, brand, size and price. With a photo of your price list you add many products at once. You check and save.',
        explicacion: [
          'Typing in hundreds of products takes days. With “Read the photo” you snap the package or label and Divoox fills in the name, brand, category, size and price. It only fills what’s empty: anything you already typed stays as is.',
          'If you have a price list, a sign or an invoice, use “Photo of a price list”: we read each product with its price and show you the same spreadsheet preview, with how many products will be created and whether any row has an error. Nothing is saved until you confirm.',
          'It works in the dashboard on your computer and in the Divoox Merchant app on your phone.',
        ],
        capturas: [
          {
            src: '/docs/tiendas-leer-foto-en.webp',
            alt: 'A new product form in a store dashboard: the photo of a bag of rice and, below, the name, brand, category and price already filled in by “Read the photo”.',
            pie: 'Upload the photo, tap “Read the photo” and check what was filled in.',
          },
          {
            src: '/docs/tiendas-foto-lista-en.webp',
            alt: 'The preview after reading a photo of a price list: six products will be created, no rows with errors, and the Save 6 products button.',
            pie: 'With a photo of your price list you add many products at once.',
          },
        ],
        preguntas: [
          'Can I add my products with a photo?',
          'How do I upload my price list without typing it?',
          'Does Divoox save what it reads from the photo on its own?',
        ],
        pasos: [
          'Go to “Catalog” in the dashboard, or “More” → “Products” in the app.',
          'For one product: under “Add a product”, upload its photo and tap “Read the photo”.',
          'Check the name and price, fix anything needed and save.',
          'For many: under “Upload a spreadsheet” (“Bulk upload” in the app), tap “Photo of a price list” and take the photo.',
          'Check the preview and tap “Save” to create the products.',
        ],
        nota: 'A clear, straight-on photo with good light reads best. If it can’t be read, type the details by hand: nothing is lost.',
      },
      {
        id: 'store-orders',
        titulo: 'Prepare a store order: what to do if an item is out',
        resumen:
          'Under each item in the order you see what the customer wants if you don’t have it: a refund, something similar at no extra charge, or a question in the chat.',
        explicacion: [
          'A store order comes in just like a food order: the alarm rings, you accept it, prepare it and hand it to the driver. The difference is on each item: underneath it says what the customer wants if you don’t have it.',
          '“If out: refund it” means you remove it with “An item is missing” and Divoox refunds the customer what they paid for it right away, without waiting for a reply. “Something similar, no extra charge” means you pack a similar item at the same price or less: the charge doesn’t change; if you don’t have anything similar either, mark it missing and it’s refunded right away too. “Ask the customer in the chat” means you message them in the order chat: when you mark it missing, the customer decides in their app whether to remove it or cancel.',
          'Several items can be out in the same order: mark them one after another. Each one is settled before the next.',
          'When you mark an item as missing, you can search your catalog and suggest up to three replacements. If the customer asked for “something similar,” the first one you suggest goes in right away. If they asked to be asked, they pick it with one tap in their app. They never pay more than the original.',
          'If the customer chose a specific replacement, the item says “If out: <name> (chosen by the customer).” Pack it instead of the missing one; when you mark it missing, that one goes in right away. If you don’t have it either, the customer is refunded for that item.',
          'Items sold by weight have an “Actual weight” field. Weigh them while preparing, enter the weight and tap “Save weight”: the customer pays that weight. It can be up to 15% over the estimate; if it weighs more, take some off or mark it as missing.',
          'Items with alcohol or tobacco are marked: that order is handed over in person and the driver asks for ID at delivery.',
        ],
        capturas: [
          {
            src: '/docs/tiendas-panel-pedido-en.webp',
            alt: 'A store order in the Divoox dashboard, showing what the customer wants if each item is out.',
            pie: 'Under each item, what the customer wants if you don’t have it.',
          },
        ],
        preguntas: [
          'What do I do if I don’t have an item in the order?',
          'Can I swap an item for something similar?',
          'How do I charge for items sold by weight?',
        ],
        pasos: [
          'Accept the order when the alarm rings.',
          'Read under each item what the customer wants if it’s out.',
          'If one is out, tap “An item is missing” and pick it. If they asked for a refund or something similar, it’s refunded right away.',
          'If another one is out, do it again: you can mark several in the same order.',
          'If they asked for something similar, pack one at the same price or less.',
          'If they asked to be contacted, message them in the order chat.',
          'Mark the order ready and hand it to the driver.',
        ],
      },
      {
        id: 'menu',
        titulo: 'Your menu: items, prices, and photos',
        resumen: 'Every item in English and Spanish, with its price, category, and photo.',
        capturas: [
          {
            src: '/docs/recorrido-restaurante-menu-en.webp',
            alt: 'The restaurant’s menu in the dashboard with its items, categories, and prices.',
            pie: 'Your menu in the dashboard, with each item, its category, and its price.',
          },
          {
            src: '/docs/recorrido-cliente-menu-en.webp',
            alt: 'A restaurant’s menu in the Divoox customer app, with a photo of each item.',
            pie: 'Customers see the right-size photo: light in the list, large when they open the item.',
          },
        ],
        explicacion: [
          'Your photos load fast even when the customer has a weak signal. When you upload a photo, we convert it on your phone or computer, at no cost, into three sizes: a thumbnail for lists, a medium one for cards, and a large one for when the customer opens the item. Each screen asks for the size it needs, like the big delivery apps.',
          'Use a clear, well-lit photo at least 1,400 pixels wide: that’s the size the big delivery apps ask for. If you take it with an iPhone, it’s sent in the compatible format automatically.',
        ],
        preguntas: ['How do I add an item to my menu?', 'How do I change a price or a photo?'],
        pasos: [
          'In “Menu,” tap “Add item.”',
          'Write the name and description in English and Spanish. Customers see the language they chose.',
          'Set the category in English and Spanish (for example “Starters” and “Entradas”) to group the menu, and the price in the local currency of your restaurant’s city (in the cities where Divoox operates; currencies without cents, like pesos, are written as whole numbers: 12000 is twelve thousand pesos).',
          'Upload the item photo from your files or take it on the spot with “Take photo.” No photo yet? Add it later: the item is published either way.',
          'Save. What you type is saved as you go: if the window closes, it’s still there when you’re back.',
        ],
      },
      {
        id: 'menu-spreadsheet',
        titulo: 'Upload your menu from a spreadsheet',
        resumen:
          'Upload your whole menu at once with a spreadsheet, or ask our team to load it for you.',
        explicacion: [
          'At the bottom of “Menu” you’ll find “Upload your menu from a spreadsheet”. Download the template, fill it in Excel, Google Sheets or Numbers with one row per item (category, name, description and price, in Spanish and English) and save it as CSV.',
          'Upload the file and tap “Review the spreadsheet”. Before saving you see how many items will be created, how many updated, and which rows have an error, with the row number and the reason, so you can fix them.',
          'If an item already exists with the same name, it’s updated (price, description, category); it isn’t duplicated. Photos and options are added afterwards, item by item.',
          'If you’d rather not do it yourself, our team can load your menu for you during onboarding: message us from Support.',
        ],
        capturas: [
          {
            src: '/docs/restaurante-horarios-menu-en.webp',
            alt: 'The bottom of the Menu page in the Divoox restaurant panel, with the “Upload your menu from a spreadsheet” section.',
            pie: '“Upload your menu from a spreadsheet” is at the bottom of the menu.',
          },
        ],
        preguntas: ['Can I upload my menu from Excel?', 'Can Divoox load my menu for me?'],
        pasos: [
          'Menu → “Download the template”.',
          'Fill one row per item and save as CSV.',
          'Upload the file, check the preview and tap “Save”.',
        ],
      },
      {
        id: 'menu-hours',
        titulo: 'Menu hours: breakfast, lunch and dinner',
        resumen: 'Each category can have its own window: breakfast only shows in the morning.',
        explicacion: [
          'In “Menu”, under “Menu hours”, set a start and end time for each category that isn’t served all day. For example, “Breakfast” from 07:00 to 11:00.',
          'Outside its window, those items don’t show on your page and nobody can order them. The customer sees a line telling them when they’re served.',
          'An order scheduled for later is checked against the time it was ordered for. Categories without a window are served during all your hours.',
        ],
        capturas: [
          {
            src: '/docs/restaurante-horarios-menu-en.webp',
            alt: 'The Menu page of the Divoox restaurant panel with the “Menu hours” section: from and to for each category.',
            pie: 'In “Menu hours” you set a time window for each category.',
          },
        ],
        preguntas: ['Can I have a breakfast menu?', 'How do I set hours for a category?'],
        pasos: [
          'Menu → “Menu hours”.',
          'Set “From” and “To” on each category that needs it.',
          'Tap “Save menu hours”.',
        ],
      },
      {
        id: 'sold-out',
        titulo: 'Mark an item as sold out',
        resumen: 'Out of chicken? Turn it off for today in one tap and nobody can order it.',
        capturas: [
          {
            src: '/docs/recorrido-restaurante-menu-en.webp',
            alt: 'Restaurant menu with an “Available” checkbox on each item; uncheck it and the item is “Sold out.”',
            pie: 'One tap and the item is “Sold out”: customers no longer see it.',
          },
        ],
        preguntas: ['How do I mark an item as sold out?'],
        pasos: [
          'In “Menu,” each item has an “Available / Sold out” switch.',
          'Tap it to turn the item off. It disappears from the customer app instantly.',
          'When it’s back, tap again. No need to delete or recreate the item.',
        ],
        explicacion: [
          'If it ran out just for today, open the item’s three dots and choose “Sold out for today”. The item shows “Sold out until tomorrow” and comes back on its own at midnight in your city, so you don’t have to remember.',
          'With the switch (or “Sold out until I turn it on” in the app), the item stays off until you turn it back on.',
          'The owner, managers and staff can all do this, from the dashboard or the Divoox Merchant app.',
        ],
      },
      {
        id: 'orders',
        titulo: 'Receiving orders and the alarm',
        resumen: 'It rings loud until someone accepts. No order gets forgotten at rush hour.',
        capturas: [
          {
            src: '/docs/recorrido-restaurante-semaforo-rojo-en.webp',
            alt: 'Restaurant order list with the alarm, the traffic light on each order, and buttons to accept with 10, 20, or 30 minutes.',
            pie: 'Orders with their traffic light and the accept buttons.',
          },
          {
            src: '/docs/recorrido-restaurante-pedido-nuevo-en.webp',
            alt: 'New order in the dashboard with a green traffic light and buttons to accept in 10, 20, or 30 minutes.',
            pie: 'An order comes in: accept it by choosing when it will be ready.',
          },
          {
            src: '/docs/recorrido-restaurante-pedido-aceptado-en.webp',
            alt: 'Accepted order being prepared, with the “Ready!” button.',
            pie: 'When the food is ready, tap “Ready!” and we let the driver know.',
          },
          {
            src: '/docs/recorrido-cliente-rechazado-en.webp',
            alt: 'Order in the Divoox app that the restaurant couldn’t take, with the notice that all the money was refunded.',
            pie: 'If the restaurant can’t take an order, the customer sees it right away and gets their money back.',
          },
        ],
        preguntas: [
          'How do I accept an order?',
          'How do I let the driver know the food is ready?',
          'How do I decline an order?',
        ],
        pasos: [
          'In “Orders,” tap “Turn on alarm” once (the browser asks permission for sound).',
          'When a paid order comes in, it rings until you accept. Choose the prep time in minutes.',
          'Prepare the food and tap “Ready” when it’s done: that’s when we find the closest driver.',
          'Every order has its traffic light: green is on time, yellow is running late, and red needs attention now. Next to it you see how long ago it came in and why it’s late.',
          'If nobody accepts an order, we alert you on your phone at 1 and 3 minutes. At 6 we cancel it and refund the customer: an order canceled in time beats a customer left waiting.',
          'If you can’t take an order, open the three dots and choose “Reject order.” The customer gets a full refund.',
          'You can also use the Divoox Merchant app on a tablet or phone: same alarm, same orders.',
        ],
      },
      {
        id: 'tablet-mode',
        titulo: 'Tablet mode: your counter always ready',
        resumen:
          'Keep a tablet at the counter with your orders full screen, always on and with the alarm, so nobody logs out by accident.',
        explicacion: [
          'On the Orders screen of your dashboard, tap “Tablet mode”. Orders fill the screen, the screen doesn’t turn off on its own, and the alarm rings with every new order.',
          'The menu and the log-out button are hidden, so nobody on your team logs out by mistake.',
          'To go back to the regular dashboard, tap “Exit tablet mode”.',
          'In the Divoox app for restaurants, the screen already stays on while the app is open.',
        ],
        capturas: [
          {
            src: '/docs/restaurante-modo-tableta-en.webp',
            alt: 'Divoox dashboard orders in tablet mode, with the alarm on.',
            pie: 'Tablet mode: just the orders, with the alarm.',
          },
        ],
        preguntas: ['How do I keep the counter tablet always on?'],
        pasos: [
          'Open Orders in your dashboard on the tablet.',
          'Tap “Tablet mode”.',
          'Leave it plugged into the charger at the counter.',
        ],
        nota: 'If the tablet has very aggressive battery saving, it may still turn the screen off: keep it plugged in.',
      },
      {
        id: 'print-tickets',
        titulo: 'Print kitchen tickets',
        resumen:
          'Print each order for the kitchen, by hand or automatically when you accept it, from the panel or from the Divoox Merchant app on your phone or tablet, with the receipt printer you already use.',
        explicacion: [
          'In Orders, every accepted or ready order has a “Print ticket” button.',
          'If you check “Print the ticket when accepting”, printing opens every time you accept an order. The setting is saved on that device.',
          'The Divoox Merchant app (phone or tablet) works the same way: on Home, turn on “Print the ticket when accepting” and, inside any accepted or ready order, tap “Print ticket”. It prints with the device’s own printing: AirPrint on iPhone and iPad, and the print service on Android, with the printer you have paired.',
          'With the switch on, orders accepted automatically print too.',
          'To try it without a customer, tap “Send a test order” on Home and accept it: the ticket prints just like a real order.',
          'At the top, the ticket shows your restaurant’s name and the order number in large type; then whether it’s delivery, pickup or a test order, and whether it’s scheduled; the customer’s short name (first name and initial, so the driver finds the right bag); the time of the order and the time it should be ready.',
          'Each item prints with its quantity in large type and, below it, one line per selected option. Anything the customer asked to leave out prints in capitals and bold (“NO ONION”), so nobody in the kitchen misses it. The item note and what to do if a product is out also print below. At the end come allergies in a box and the total number of items.',
          'It doesn’t show the customer’s address, the delivery instructions or money.',
          'Choose your paper width above your orders, in “Paper width”: 80 mm (most kitchen printers) or 58 mm (small printers). The text adjusts to each width and your choice is saved for your restaurant on that computer.',
          'If you use Chrome or Edge on a computer, tap “Connect printer (USB)” with the receipt printer plugged in, or “Connect by serial port or Bluetooth” if it’s paired that way. Pick your printer in the browser window. You’ll see “Printer connected” and a “Print test” button to check that it prints well.',
          'With the printer connected, tickets print directly, without the print window, including “Print the ticket when accepting”. When you open the panel again, the printer reconnects on its own.',
          'If your browser can’t connect the printer, or the printer doesn’t respond, the ticket prints through the browser’s regular print window at the width you chose. No ticket is lost.',
        ],
        capturas: [
          {
            src: '/docs/restaurante-aceptar-automatico-en.webp',
            alt: 'The Orders screen in the Divoox restaurant panel, with the “Print the ticket when accepting” checkbox at the top.',
            pie: '“Print the ticket when accepting” is at the top of your orders.',
          },
          {
            src: '/docs/comanda-app-interruptor-en.webp',
            alt: 'The Divoox Merchant app on a phone, on Home, with the “Print the ticket when accepting” switch turned on.',
            pie: 'In the app, the switch is on Home and is saved on that device.',
          },
          {
            src: '/docs/comanda-app-boton-en.webp',
            alt: 'An accepted order in the Divoox Merchant app with the “Print ticket” button.',
            pie: 'Inside an accepted or ready order, “Print ticket” prints it again.',
          },
          {
            src: '/docs/comanda-ticket-80mm-en.webp',
            alt: 'The Divoox 80 mm kitchen ticket: restaurant name, order number, delivery, the customer’s short name, times, two items with their options below, “NO ONION” in bold, the allergy in a box and the item count.',
            pie: 'The 80 mm ticket: every option under its item, and anything left out in capitals and bold.',
          },
          {
            src: '/docs/comanda-ticket-58mm-en.webp',
            alt: 'The same kitchen ticket on 58 mm paper, with smaller text.',
            pie: 'The same ticket on 58 mm paper.',
          },
        ],
        preguntas: [
          'How do I print orders for the kitchen?',
          'Can I print when accepting?',
          'Can I print from the phone or tablet app?',
          'How do I connect my receipt printer?',
          'My paper is 58 mm. Does it work?',
        ],
        pasos: [
          'Open Orders in the panel, or Home in the Divoox Merchant app.',
          'In the panel, choose your paper width (80 or 58 mm) and, in Chrome or Edge, tap “Connect printer (USB)” and pick your printer.',
          'Tap “Print test” to check that it prints well.',
          'Turn on “Print the ticket when accepting” or tap “Print ticket” on an accepted order.',
          'If you didn’t connect the printer, choose it in the device’s print window.',
        ],
      },
      {
        id: 'pos-integration',
        titulo: 'Connect your POS system',
        resumen:
          'With a key from your restaurant, your POS system receives Divoox orders and accepts them or marks them ready without touching the tablet.',
        explicacion: [
          'In your panel, open “My restaurant” and scroll to “Connect your point of sale”. Only the owner sees this part.',
          'Name the key and tap “Create key”. The full key is shown only once: copy it and give it to whoever sets up your system.',
          'With it, your system reads the orders in progress (items, options, notes and whether it’s scheduled) and can accept them or mark them ready. It never sees the customer’s address, phone or money.',
          'If you change systems or lose the key, revoke it from the three dots: it stops working right away.',
        ],
        capturas: [
          {
            src: '/docs/restaurante-punto-de-venta-en.webp',
            alt: 'The “Connect your point of sale” section in My restaurant, in the Divoox panel, with the box to name the key.',
            pie: 'At the bottom of “My restaurant” you create the key for your POS system.',
          },
        ],
        preguntas: ['Can I receive orders in my POS system?', 'How do I create a key?'],
        pasos: [
          'Open “My restaurant”.',
          'Under “Connect your point of sale”, create a key.',
          'Give it to whoever sets up your system.',
        ],
      },
      {
        id: 'dashboard',
        titulo: 'Your dashboard: how your restaurant is doing',
        resumen:
          'Orders, sales, your payout, best sellers, your busiest hours, new and returning customers, your real kitchen time, and what customers think, at a glance.',
        explicacion: [
          'When you open your dashboard, the first thing you see is your overview. It’s designed so you know how business is going in ten seconds, without doing the math.',
          'At the top, how many orders are waiting right now, with a direct link to them. Below, the last 7 and 30 days: orders, sales, what you receive after commission, and your average order.',
          'Further down, your best-selling items and your real kitchen time compared with the time you promise when accepting. Cook faster than you promise and customers get their food sooner and rate you higher.',
          'At the bottom, your busiest hours and days over the last 30 days, in your city’s time, so you know when to staff up. And your customers: how many are new, how many come back, and how many orders were canceled.',
          'You also see how many orders had an issue (an item missing, wrong or damaged), what share of your orders went out without issues, and how much was refunded to customers this month. It’s the best clue for checking how bags are packed.',
          'You see the same in the Divoox Merchant app, under Stats.',
          'At the bottom of the dashboard in the web panel is “Download your orders”: pick a start and end date and get a spreadsheet with every order (date, status, items, what you sold, the commission and what you receive), ready for Excel, Numbers or Google Sheets and for your accountant. It doesn’t include your customers’ details. The owner and managers can download it.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-tablero-en.webp',
            alt: 'Divoox restaurant dashboard showing orders waiting, 7- and 30-day sales, payout, average order, best sellers, real kitchen time, and rating.',
            pie: 'Your dashboard when you sign in: the essentials of your business on one screen.',
          },
          {
            src: '/docs/restaurante-planilla-pedidos-en.webp',
            alt: '“Download your orders” at the bottom of the dashboard: the start and end dates and the “Download spreadsheet” button.',
            pie: 'Pick the dates and take the spreadsheet to Excel, Numbers, or Google Sheets.',
          },
        ],
        preguntas: ['Where can I see how much I sold today?'],
        pasos: [
          'Open your dashboard. The overview is under “Home.”',
          'If orders are waiting, tap “See orders” to handle them.',
          'Check your best sellers once a week: they’re the best guide for your promotions and gifts.',
          'Compare your real kitchen time with the promised time. If you’re always slower, promise a few more minutes when accepting: the traffic light and your customers will thank you.',
        ],
      },
      {
        id: 'panel-tour',
        titulo: 'Getting around your dashboard: menu, search and notifications',
        resumen:
          'Your restaurant’s web dashboard has a menu with icons on the left, a search box at the top, a bell with what’s waiting on you, and your account with “Sign out”. Here’s how to use it on a computer and on a phone.',
        explicacion: [
          'The menu on the left is always visible and is sorted into groups: “Operations” (home and your orders), “My business” (your restaurant, your company, the menu, products and your team), “Money” (your earnings), “Sales and marketing” (promotions, ads, gifts and reviews) and “Settings”. The section you’re in is highlighted in red.',
          'At the top there’s a search box: type a few letters (“men”, “promo”, “rev”) and it takes you straight to that section, without going through the menu.',
          'The bell counts what came in that you haven’t seen yet, like each new order. Opening it clears it back to zero, and what you’ve seen stays below, dimmed. Orders waiting for you to accept them show their number next to “Orders” in the menu: that number doesn’t go down by looking, it goes down when you accept them. Next to the bell are the language and your name: that’s where you find “Settings” and “Sign out”. Sign out is also at the bottom of the menu.',
          'On a phone the menu tucks away to leave the screen to your information: tap the three-line button at the top left and it opens on top. It closes by itself when you pick a section.',
        ],
        capturas: [
          {
            src: '/docs/panel-inicio-en.webp',
            alt: 'The Divoox restaurant web dashboard: black side menu with icons and groups, header with search, bell, language and account, and the overview with cards and charts.',
            pie: 'The menu on the left, search at the top and your overview in the middle.',
          },
          {
            src: '/docs/panel-buscador-en.webp',
            alt: 'The dashboard search box with the letters “men” typed in and, below it, the “Menu” section ready to open.',
            pie: 'Type a few letters and search shows you the section.',
          },
          {
            src: '/docs/panel-menu-celular-en.webp',
            alt: 'The dashboard menu open on a phone, with the groups “Operations”, “My business”, “Money” and “Sales and marketing”, each section with its icon.',
            pie: 'On a phone, the menu opens with the three-line button.',
          },
        ],
        preguntas: [
          'How do I find a section of the dashboard?',
          'How do I sign out of the dashboard?',
        ],
        pasos: [
          'Open your dashboard on a computer or in your phone’s browser.',
          'Pick a section in the menu on the left. On a phone, tap the three-line button first.',
          'If you don’t see it, type its name in the search box at the top and tap it.',
          'Check “Orders” in the menu: if it shows a number, orders are waiting for you to accept them. Tap it to go to them.',
          'To leave, tap your name and then “Sign out”, or use “Sign out” at the bottom of the menu.',
        ],
      },
      {
        id: 'verify',
        titulo: 'Verify your restaurant',
        resumen:
          'Four photos from your phone: your ID, your face, and your storefront. That’s how your customers know you’re real.',
        explicacion: [
          'On Divoox every restaurant is a real business, with an identified owner and a place that exists. That verification protects your customers, protects your brand from copycats, and is what makes people comfortable ordering from you for the first time.',
          'The storefront photo is taken on site: your phone records the location and we match it with the address on your profile. Once a year we ask you to retake just that photo, to confirm you’re still at the same place.',
          'Only the Divoox team that reviews verifications sees the photos. They are never published or shared, and they’re deleted if you close your account.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-verificacion-en.webp',
            alt: '“Owner and storefront verification” section of the restaurant dashboard, with the document type and “Take photo” buttons for the ID, the owner’s face, and the storefront.',
            pie: 'Everything happens in “My company,” with your phone camera.',
          },
        ],
        preguntas: ['How do I verify my restaurant?', 'Which photos do I need for verification?'],
        pasos: [
          'Open your dashboard on your phone and go to “My company.” Scroll down to “Owner and storefront verification.”',
          'Choose the owner’s document: driver’s license, government ID, or passport.',
          'Tap “Take photo” on each line: the front of the document, the back (not needed for a passport), and your face, straight on and in good light.',
          'Go to the front of your restaurant and take the photo with the sign in view. Your browser asks for location access: allow it.',
          'Tap “Send for review.” We email you as soon as it’s reviewed. If a photo isn’t clear, we tell you which one to retake.',
        ],
      },
      {
        id: 'gifts',
        titulo: 'Gifts and marketing',
        resumen: 'Set aside a share of your sales to reward loyal customers.',
        capturas: [
          {
            src: '/docs/recorrido-restaurante-regalos-en.webp',
            alt: '“Gifts and marketing” screen with accumulated, given, and available amounts, the share of sales for gifts, and the birthday gift item.',
            pie: 'You choose how much to set aside and which item to give; at the top you see what’s accumulated and available.',
          },
        ],
        preguntas: ['How do I reward my loyal customers?', 'How much does a gift cost me?'],
        pasos: [
          'In “Gifts and marketing,” choose the share of sales you set aside for gifts (we recommend 3%).',
          'Turn on the gifts you want: birthday, punch card, and win-back for customers who stopped ordering.',
          'Pick the item you give in each case and, for the punch card, how many orders complete it.',
          'We don’t hold your money: each gift used comes out of your payout on that order. At the top you see accumulated, given, and available.',
        ],
      },
      {
        id: 'earnings',
        titulo: 'Daily summary and your wallet',
        resumen: 'Orders, sales, commission, and your payout. Cash out to your bank.',
        capturas: [
          {
            src: '/docs/recorrido-restaurante-beneficios-en.webp',
            alt: '“Earnings” screen in the Divoox dashboard with today: orders delivered, sales, gifts, commission, your payout in green, the available balance, and each sale with its order number.',
            pie: '“Earnings”: your day, your balance, and every sale with its order number.',
          },
          {
            src: '/docs/restaurante-cobros-formulario-en.webp',
            alt: 'Stripe’s secure form open inside Divoox “Earnings,” with the red “Add information” button to connect the bank account.',
            pie: 'When you tap “Connect my bank account,” Stripe’s form opens right here.',
          },
        ],
        preguntas: [
          'When and how do I get paid?',
          'How do I connect my bank account?',
          'How much does Divoox charge?',
        ],
        pasos: [
          'In “Earnings” you see today: delivered orders, sales, gifts, commission, and, in green, your payout.',
          'The first time, tap “Connect my bank account”: Stripe’s secure form opens right there, inside Divoox: you enter your details once and Divoox never sees them.',
          'Your available balance grows with every delivered order, and below you see each sale with its order number. Cash out anytime, from one dollar.',
          'Your commission is 10% for your first three months after your business is approved, and 13% from month four. Those 3 points are invested in advertising to bring you more customers, priority placement in the app (higher in Divoox lists and search results), and a banner for your business in the app. The change is automatic, we let you know ahead of time, and you see it in your dashboard and on every order.',
          'In “Compared with other apps” you see, with your real sales from the last 30 days, what you keep with Divoox and what you’d keep with DoorDash or Uber Eats.',
        ],
      },
    ],
  },
  {
    id: 'drivers',
    titulo: 'For drivers',
    icono: 'moto',
    guias: [
      {
        id: 'top-up-by-mobile-payment',
        titulo: 'Topping up with your Zone Manager: not needed in the United States',
        resumen:
          'In the United States customers pay in the app, so you don’t keep a fee balance and there is nothing to top up: what you earn on each delivery shows under Earnings.',
        explicacion: [
          'A fee balance exists only in countries where drivers collect orders in person. There, a driver can pay their Zone Manager from a distance, send the receipt from the app and get the balance as soon as the Zone Manager confirms it.',
          'In the United States orders are paid by card in the app, so there is no balance to top up.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-ganancias-en.webp',
            alt: 'The Earnings tab in Divoox Driver: today’s total with base pay, bonuses and tips, in US dollars.',
            pie: 'Your earnings by day, week and month.',
          },
        ],
        preguntas: ['Do I need to top up a balance to deliver in the United States?'],
        pasos: ['In the app, tap “Earnings” to see what you earned.'],
      },
      {
        id: 'points-to-measure',
        titulo: 'Points to measure: confirm a place with «I’m here»',
        resumen:
          'If the Divoox team asks you to check places on the street, they show up in «Points to measure». Go to each one, tap «I’m here» at the exact spot and take three photos of the place with the camera. The team reviews every measurement before changing the map.',
        explicacion: [
          'When the team assigns you places to measure, you get a notification and, in Driver, your Profile shows «Points to measure» with how many are left. Only assigned drivers see it.',
          'Tap a place to see the map with your location and the point it has saved now. Go to the exact spot where riders get dropped off: the entrance, the stop or the sign people use.',
          '«I’m here» only turns on when you are within 300 meters of the point. Farther away, the button stays gray and tells you how far you have to go, for example «Get closer to the point (420 m to go)».',
          'Once you are close, the button needs your GPS accuracy to be 15 meters or better. If it isn’t yet, it stays gray with «Waiting for accuracy» and the current accuracy: wait a few seconds outdoors, away from roofs and tall buildings.',
          'Tapping «I’m here» saves your location, the accuracy and the time. Right after, you take the three photos of the place, which are required: the entrance or front, the sign or a landmark, and the view from the street. They are taken with the camera at that moment (not from the gallery) and each one keeps where and when you took it.',
          'Only the place should be in the photos: avoid people’s faces and license plates. If one didn’t come out well, tap «Retake».',
          'With all three photos, the screen says «Measurement and three photos sent». Without all three, the team can’t approve it and your list shows «Photos missing» for that place until you take them.',
          'Your measurement doesn’t change the map by itself: the team reviews and approves it. Once approved, your photos show in the customer app and in Driver as «What the place looks like», so riders and drivers recognize the spot. If they ask you to measure it again, the place says «Measure again» with the reason.',
        ],
        capturas: [
          {
            src: '/docs/puntos-por-medir-lista-en.webp',
            alt: 'Points to measure in Divoox Driver: a task with its places and the status of each one, To measure, Sent or Approved.',
            pie: 'Your places to measure and how each one is going. The places in the image are examples.',
          },
          {
            src: '/docs/estoy-aqui-lejos-en.webp',
            alt: 'A place screen with the map and the gray button «Get closer to the point (420 m to go)»: I’m here turns on within 300 meters.',
            pie: 'Far from the point, the button stays gray and tells you how far is left.',
          },
          {
            src: '/docs/estoy-aqui-esperar-en.webp',
            alt: 'A place screen with the accuracy notice and the gray button «Waiting for accuracy (40 m)».',
            pie: 'Close, but with low accuracy: wait a few seconds outdoors.',
          },
          {
            src: '/docs/estoy-aqui-listo-en.webp',
            alt: 'A place screen with the accuracy in green and the I’m here button.',
            pie: 'Within 300 m and with 15 m accuracy, «I’m here» appears.',
          },
          {
            src: '/docs/estoy-aqui-fotos-en.webp',
            alt: 'The three photos of the place: entrance or front already done, and sign or a landmark and view from the street with the Take photo button.',
            pie: 'All three photos are required and taken with the camera.',
          },
          {
            src: '/docs/estoy-aqui-enviada-en.webp',
            alt: 'Green message: Measurement and three photos sent. The team reviews it before changing the map.',
            pie: 'With all three photos, the measurement is sent.',
          },
        ],
        preguntas: [
          'What is «Points to measure»?',
          'Why don’t I see the «I’m here» button?',
          'Why is the «I’m here» button gray?',
          'Do I have to take all three photos?',
          'Does my measurement change the map right away?',
        ],
        pasos: [
          'Open Profile → «Points to measure».',
          'Tap the place and go to the exact spot where riders get dropped off.',
          'Within 300 m, wait until accuracy reaches 15 m or better and tap «I’m here».',
          'Take the three photos with «Take photo»: entrance or front, sign or a landmark, and view from the street. No faces or license plates.',
          'When it says «Measurement and three photos sent», tap «Back to the list» and go to the next one.',
        ],
        nota: 'You only see the places the team assigned to you. The team reviews each measurement before changing the map, and it is only approved with its three photos.',
      },
      {
        id: 'goal-bonuses-and-high-demand',
        titulo: 'Goal bonuses and high-demand alerts',
        resumen:
          'In Earnings you see your city’s goals with a bonus and how many trips you have left. When you reach one, the bonus goes into your balance on its own. And when your area needs drivers, we let you know so you can go online.',
        explicacion: [
          'Open Earnings in Divoox Driver. If your city has goals with a bonus, they show at the top: the goal’s name, the bonus, a bar with your progress, how many trips or deliveries you have left and until when it runs.',
          'Finished trips and deliveries count when they happen within the goal’s dates and for the services the goal names.',
          'When you reach it, the bonus goes into your Divoox balance on its own, with nothing else to do, and you get a notification in the app and on WhatsApp. Each goal pays once.',
          'Each goal has a budget. If it is fully given out before you reach it, the goal says so on its card: we never promise a bonus that is no longer available.',
          'High-demand alerts: when customers in your city are requesting and there aren’t enough drivers online (two or more requests go without a driver within 20 minutes, or one has been searching for more than 4 minutes), Divoox calls the approved drivers of that vehicle who are offline, the closest first. The alert says what is really happening, for example “3 customers are requesting a car near you in your city. Go online now.” Tap it and Divoox Driver opens on the home screen, ready for you to slide and go online.',
          'So we don’t bother you: you get it at most once every 2 hours and 3 times a day, never between 11 p.m. and 6 a.m. (your city’s time), and never while you’re paused or don’t have the balance for the commission. To stop them, open your profile and tap “High-demand alerts.”',
          'Zone Managers: every time your city is short on drivers, you get the alert on your phone (“More car drivers needed in your city: 3 requests without a driver; we called 18 drivers”), and on your panel’s home you see each call with how many went online within 15 minutes and how many requests were saved.',
          'A rider is waiting near you: if a rider requests a trip and no driver is online nearby, Camila from the Divoox team lets the closest offline drivers know, five at a time, with a message like “Camila from Divoox: a rider is waiting for a trip near you, about 2 km away. Open Divoox Driver and go online to get it.” It arrives in the app; if Divoox Driver notifications are off, by WhatsApp. We only let you know if you could take that trip (your approved vehicle, your balance for the commission, and your city), and at most once every 15 minutes. The same “High-demand alerts” switch turns them off.',
        ],
        capturas: [
          {
            src: '/docs/driver-metas-bono-en.webp',
            alt: 'Earnings in Divoox Driver with the “Goals with a bonus” card: the goal’s name, the bonus, the progress bar and how many trips are left.',
            pie: 'Your goals with a bonus and your progress. The goal in the image is an example.',
          },
          {
            src: '/docs/driver-avisos-demanda-en.webp',
            alt: 'The Divoox Driver profile with the “High-demand alerts” row turned on.',
            pie: 'This is where you turn high-demand alerts on or off.',
          },
          {
            src: '/docs/recorrido-llamado-aviso-en.webp',
            alt: 'The Divoox Driver alert on the phone: “You’re needed in Sample City. 3 customers are requesting a car near you in Sample City. Go online now.”',
            pie: 'The alert says how many customers are requesting. Tap it, slide, and go online.',
          },
          {
            src: '/docs/recorrido-llamado-gerente-en.webp',
            alt: 'The Zone Manager panel home with the “Driver calls” card: more car drivers needed, 3 requests without a driver, we called 18 drivers, how many went online and how many requests were saved.',
            pie: 'The Zone Manager sees each call in their city and its result.',
          },
        ],
        preguntas: [
          'How do I earn a goal bonus?',
          'When do I get paid a goal bonus?',
          'How do I stop high-demand alerts?',
          'Why am I told a rider is waiting near me?',
          'How often can I get the alert that I’m needed?',
        ],
        pasos: [
          'Open Earnings: your goals with a bonus are at the top.',
          'Finish the trips or deliveries the goal asks for before it ends.',
          'The bonus goes into your balance on its own and you get the notification.',
        ],
      },
      {
        id: 'invite-drivers-and-teams',
        titulo: 'Invite drivers and build your team: earn balance for each one',
        resumen:
          'With your code or link you invite other drivers. When your invitee completes their first trips, you earn balance. If you are a Zone Manager, your team stays linked to you and you see how many are signed up, approved and active.',
        explicacion: [
          'Open Account → “My team and invitations.” There you’ll find your code, your QR and the “Share my link” button.',
          'Your invitee opens the link, gets Divoox Driver and enters your code in “Invitation code” when creating their account. If they forgot, they enter it later in “My team and invitations” → “Were you invited?”, before their first trip.',
          'You earn balance when your invitee completes the trips your city’s program asks for within the time limit. The balance goes in on its own and covers your commissions.',
          'Your invitee gets their city’s starter gift, if it’s on.',
          'Trips you request from your invitee (or they from you) don’t count, nobody can invite themselves with another account or the same phone, and there’s a monthly limit of rewards per person.',
          'Zone Managers: the Divoox team creates your team with your name and city. Whoever signs up with your team code shows up in “My team” right away and you get a notification. Nobody has to accept them: they are on your team right away. As a Zone Manager, Divoox Driver puts “My team” at the very top of Account and on Home too, one tap away.',
          'At the top you see three numbers: how many are ready to work, how many have pending steps and how many are online now. Below are your people in a single list: first anyone with something pending, then those who can already work.',
          'Each person has a green check (“Ready to work”) or a red X (“2 things missing”), and a light: green if they’re online now and gray if not, with when they were last online (“Offline · 2 h ago”).',
          'Each person shows their vehicle (car or motorcycle, with its plate) and their number with the Call and WhatsApp buttons, one tap away. Tap a person to open their details: what they need to do, where to do it in the app, the sentence to tell them and what Divoox is reviewing.',
          'When someone asks you for a car or a motorcycle: above the list you have the filters All, Online now, Cars and Motorcycles, and a search by name or plate. The map shows your people online now in your city; tap a person to see their name, vehicle and number. For anyone on a trip you only see “on a trip,” and you never see where someone offline is.',
          'For anyone offline you can tap “Ask them to go online”: they get a notice, “A trip is waiting near you.” So it never becomes a nuisance, you can ask the same person once every 30 minutes.',
          'If you’re the official Zone Manager of your city, you also see the customers who joined Divoox in your city without a code: whether they confirmed their phone and whether they took their first trip, so you can help them get started.',
          'You only see your own team, and never their documents or photos. Each member sees at the top of their screen which team they’re on and who their Zone Manager is.',
        ],
        capturas: [
          {
            src: '/docs/invitar-mi-equipo-en.webp',
            alt: 'My team in Divoox Driver: at the top the ready, the ones with pending steps and the online; below each person with their green check or red X, their online light and the open details with what they’re missing and the Call and WhatsApp buttons.',
            pie: 'Your people in a single list, anyone with something pending first. The names in the image are examples.',
          },
          {
            src: '/docs/mi-equipo-mapa-en.webp',
            alt: 'The My team map in Divoox Driver with the people online now, each with a green dot, and below the list with the vehicle, the plate and the Call and WhatsApp buttons.',
            pie: 'Your people online now, on the map of your city. The names and plates in the image are examples.',
          },
          {
            src: '/docs/mi-equipo-filtros-en.webp',
            alt: 'The filters All, Online now, Cars and Motorcycles, the search by name or plate and the Ask them to go online button for someone offline.',
            pie: 'One tap shows only cars or only motorcycles. The details in the image are examples.',
          },
          {
            src: '/docs/mi-equipo-clientes-en.webp',
            alt: 'Customers in your city in My team on Divoox Driver: each customer who joined without a code with their name, whether they confirmed their phone and whether they took their first trip.',
            pie: 'Only the official Zone Manager of the city sees these customers, to help them get started. The names in the image are examples.',
          },
          {
            src: '/docs/invitar-enlace-en.webp',
            alt: 'Invitation link page: who invited you, which team, the code and the buttons to create the driver account on the web or get Divoox Driver.',
            pie: 'What your invitee sees when they open your link. The details in the image are examples.',
          },
        ],
        preguntas: [
          'How do I invite other drivers?',
          'When do I earn the balance for inviting?',
          'How do I see the drivers on my team?',
          'How do I know what each person on my team is missing?',
          'How do I know who on my team is online?',
          'Where is “My team” in Divoox Driver?',
          'How do I find someone on my team who has a car?',
          'How do I ask someone on my team to go online?',
        ],
        pasos: [
          'Open Account → “My team and invitations.”',
          'Tap “Share my link” or show your QR.',
          'Your invitee enters your code when creating their account.',
          'When they complete their trips, the balance goes in on its own.',
        ],
      },
      {
        id: 'invite-your-riders',
        titulo: 'Invite your riders: earn on every ride of the riders you bring',
        resumen:
          'Give your link or QR code to the rider in your car. When they get Divoox with your code, you earn half of Divoox’s fee on every ride they pay for, as Divoox Driver balance. No cap.',
        explicacion: [
          'Open Account → “Invite your riders.” There you’ll find your code, your QR and the “Share on WhatsApp” and “Share another way” buttons. It shows up when your city has the program turned on.',
          'Your rider scans the QR or opens your link, gets the Divoox app and creates their account with your code already filled in (or types it in “Invitation code”). From then on they’re linked to you.',
          'You earn on every PAID ride of that rider, even when you’re the one driving. The screen shows your city’s percentage. For example, on a ride in Novi, Michigan where Divoox’s fee is $1.20, at 50% you earn $0.60. The more riders you bring, the more you earn: there’s no cap.',
          'What you earn adds up and goes into your Divoox Driver balance each time it reaches your city’s minimum. It pays your fees; it can’t be cashed out.',
          'On the same screen you see how many riders you brought, how many already rode, how many paid rides, what you earned in total, this month and what’s on its way to your balance.',
          'Only a NEW rider who signs up with your code before their first ride counts. Your own account, an account on your same phone, and rides paid with a gift instead of money don’t count.',
          'Program terms: each rider counts for 6 months from the day they sign up with your code. Divoox sets the percentage and the minimum to credit in each city and may change them; what you already earned isn’t lost. Divoox reviews rides and may void anything that isn’t a real ride.',
        ],
        capturas: [
          {
            src: '/docs/invita-clientes-en.webp',
            alt: 'Invite your riders in Divoox Driver: what you earn on each ride, your code with its QR and the Share on WhatsApp and Share another way buttons.',
            pie: 'Your code and QR for the rider. The code in the image is a sample.',
          },
          {
            src: '/docs/invita-clientes-ganado-en.webp',
            alt: 'The Invite your riders figures: riders you brought, already rode, paid rides, earned in total, this month and on its way to your balance, and below how it counts.',
            pie: 'How many riders you brought and how much you’ve earned. The figures in the image are samples.',
          },
        ],
        preguntas: [
          'How do I invite my riders to Divoox?',
          'How much do I earn from the riders I bring?',
          'Where do I see how much I’ve earned from my riders?',
          'Can I cash out what I earn from my riders?',
        ],
        pasos: [
          'Open Account → “Invite your riders.”',
          'Show your QR to the rider or tap “Share on WhatsApp.”',
          'Your rider gets Divoox and creates their account with your code.',
          'On every ride they pay for, you earn your share; it goes into your balance on its own.',
        ],
      },
      {
        id: 'your-zone-manager',
        titulo:
          'Your Zone Manager: call them, join the team group and top up your balance with them',
        resumen:
          'In Divoox Driver you see your Zone Manager from the moment you sign up: their name, Call and WhatsApp, your team WhatsApp group, where to buy balance with their hours, and how to pay them. Where there is no Manager, Divoox Support helps you.',
        explicacion: [
          'Your Zone Manager is the Divoox person in your city: they help you get started, organize your team and sell you balance. You see them under Account → "My team and invitations", at the top, always.',
          'For your first days, your Manager\'s card also shows at the top of Home, with Call and WhatsApp one tap away. "See all in My team" opens the rest.',
          '"Join the team WhatsApp group" takes you to the group for drivers in your city. Only drivers in the Manager\'s city see that button: if you move to another city, you still see your Manager, but not the group.',
          '"Where to buy balance" shows your Manager\'s address or landmark, their hours and the "Directions" button, which opens your maps app.',
          'You see how to pay your Manager in person at their sales point: cash, card or bank transfer, depending on what they accept. You pay them and the balance arrives instantly.',
          'If your city does not have a Zone Manager yet, you see Divoox Support: "Message Support", the help guides and "Top up balance" in the app with the payment methods of your country. You never get an empty card.',
          'The first time, Divoox Driver asks whether your Zone Manager can see where you are. Tap “Allow” or “Not now”. If you allow it, they see you on their map only while you are online and not on a trip, so they can send you ride requests from their customers. Nothing is shared while you are offline.',
          'You can change it any time under “My team” with “My Zone Manager sees my location”. If you say no, you keep working as usual. As on any team, your Zone Manager sees your name, phone, vehicle with its plate, and whether you are online or on a trip.',
        ],
        capturas: [
          {
            src: '/docs/tu-gerente-inicio-en.webp',
            alt: 'Divoox Driver home with the Your Zone Manager card at the top: initials, name, Call and WhatsApp buttons and the See all in My team link.',
            pie: 'For your first days, your Manager shows at the top of Home. Sample data.',
          },
          {
            src: '/docs/tu-gerente-mi-equipo-en.webp',
            alt: 'My team in Divoox Driver: your Zone Manager card with Call and WhatsApp, the button to join the team WhatsApp group, and Where to buy balance with the address, hours and Directions.',
            pie: 'Always under Account → My team: your Manager, the team group and where to buy balance.',
          },
          {
            src: '/docs/tu-gerente-mi-equipo-en.webp',
            alt: 'How you pay your Manager in Divoox Driver: cash or card, in person at their sales point.',
            pie: 'How your Manager gets paid, in person at their sales point.',
          },
          {
            src: '/docs/tu-gerente-soporte-en.webp',
            alt: 'My team in a city without a Zone Manager: Divoox Support with Message Support and See help guides, and Your balance with Top up balance.',
            pie: 'With no Manager in your city, Divoox Support helps you.',
          },
          {
            src: '/docs/permiso-gerente-pregunta-en.webp',
            alt: 'The question in Divoox Driver to let the Zone Manager see your location, with the Allow and Not now buttons.',
            pie: 'You decide: “Allow” or “Not now”. The details in the image are examples.',
          },
          {
            src: '/docs/permiso-gerente-interruptor-en.webp',
            alt: 'The “My Zone Manager sees my location” switch under My team in Divoox Driver.',
            pie: 'Turn it on or off any time. The details in the image are examples.',
          },
        ],
        preguntas: [
          'Who is my Zone Manager?',
          'How do I call or message my Zone Manager?',
          'How do I join my team WhatsApp group?',
          'Where do I buy balance?',
          'How do I pay my Manager?',
          'What if my city has no Zone Manager?',
        ],
        pasos: [
          'Open Account → "My team and invitations".',
          'Your Manager is at the top: tap Call or WhatsApp.',
          'Tap "Join the team WhatsApp group".',
          'To top up, go to their sales point and pay them in person.',
        ],
      },
      {
        id: 'zone-group',
        titulo: 'Your zone group: the welcome when you sign up for Divoox Driver',
        resumen:
          'When you finish signing up for Divoox Driver, we welcome you to Divoox in your city and invite you to your zone WhatsApp group, where the Zone Manager explains how to get started. After that it is always under Account, in "Your zone group".',
        explicacion: [
          'When you finish creating your account, Home shows "Welcome to Divoox in" and your city name, once. It tells you Divoox is opening in your city and adding drivers to its team.',
          'Tap "Join the group": WhatsApp opens with your zone group. There the Zone Manager explains how to start getting trips, which documents to upload and where to buy balance.',
          'If you would rather join later, tap "Not now". The screen does not show again, on your phone or any other.',
          'The group is always at hand: open Account and tap "Your zone group", at the top.',
          'The screen only shows if your zone has its WhatsApp group. If your city does not have one yet, you see nothing: your Zone Manager or Divoox Support helps you from "My team".',
        ],
        capturas: [
          {
            src: '/docs/bienvenida-grupo-driver-en.webp',
            alt: 'The welcome in Divoox Driver after sign-up: the WhatsApp icon, "Welcome to Divoox in Sample City", the text inviting you to the zone group and the "Join the group" and "Not now" buttons.',
            pie: 'It shows once, when you finish signing up. The data in the image is sample data.',
          },
          {
            src: '/docs/bienvenida-grupo-driver-cuenta-en.webp',
            alt: 'The Account screen in Divoox Driver with "Your zone group" at the top, with the WhatsApp icon and "Divoox Sample City, on WhatsApp".',
            pie: 'Always under Account: "Your zone group".',
          },
        ],
        preguntas: [
          'How do I join my zone WhatsApp group?',
          'Where is the group for my city?',
          'Why did the group welcome not show up?',
          'How do I start working with Divoox in my city?',
        ],
        pasos: [
          'Finish signing up in Divoox Driver.',
          'On the welcome screen, tap "Join the group".',
          'In WhatsApp, join the group and read how to get started.',
          'To go back to the group: Account → "Your zone group".',
        ],
      },
      {
        id: 'zone-manager-team-details',
        titulo:
          'Zone Manager: enter the details for your team (WhatsApp, group, where you sell balance and payment)',
        resumen:
          'In your panel, "Details for my team" saves your phone, your WhatsApp, your team group link, where you sell balance and how you get paid. Every driver on your team sees it in Divoox Driver from the moment they sign up.',
        explicacion: [
          'Sign in to your panel at divoox.com/panel and open "Details for my team". You also get there from Divoox Driver: Account → "My team" → "Edit details for my team".',
          'Enter your phone for calls and your WhatsApp. Under "Zone WhatsApp group", paste the group invite link: only a group link is accepted, starting with chat.whatsapp.com. If you paste a chat link, it tells you right away.',
          'That group is the welcome of your zone: everyone who signs up in your city, driver or customer, sees "Welcome to Divoox in" your city once, with the "Join the group" button. That is where you explain how to get started. Without a link, the welcome does not show.',
          'Under "Where to buy balance", type the address of your sales point and pick a suggestion so the map marks the exact spot. Add your hours.',
          'Check what you accept in person: cash, card or bank transfer.',
          'What you type saves itself as you go, in case the page closes. On the right you see, live, how your team sees it in Divoox Driver. When it is ready, tap "Save and publish".',
          'Only drivers in your city see the WhatsApp group. If a Manager is missing details, they get the "Complete the details for your team" notice once, with a button that opens this screen.',
        ],
        capturas: [
          {
            src: '/docs/tu-gerente-panel-en.webp',
            alt: 'Details for my team in the Zone Manager panel: contact, checked WhatsApp group link, where to buy balance, how the team pays, and on the right the live preview of how the team sees it in Divoox Driver.',
            pie: 'Your details on the left; on the right, live, how your team sees them. Sample data.',
          },
          {
            src: '/docs/bienvenida-grupo-driver-en.webp',
            alt: 'The welcome people who sign up in your zone see: "Welcome to Divoox in Sample City" with the "Join the group" and "Not now" buttons.',
            pie: 'This is how the welcome invites people to your zone group. Sample data.',
          },
          {
            src: '/docs/tu-gerente-mi-equipo-en.webp',
            alt: 'What each driver on the team sees in Divoox Driver: the Manager card with Call and WhatsApp, the team group and where to buy balance.',
            pie: 'This is what each driver on your team sees once you publish.',
          },
        ],
        preguntas: [
          'How do I add my WhatsApp and the group for my team?',
          'Where do I say how my team pays me?',
          'Why is my group link not accepted?',
          'How does my team see my details?',
        ],
        pasos: [
          'Open your panel → "Details for my team".',
          'Enter your phone and WhatsApp and paste the group link.',
          'Type your sales point, your hours and how you get paid.',
          'Check the preview and tap "Save and publish".',
        ],
      },
      {
        id: 'driver-balance',
        titulo:
          'Your balance in Divoox Driver: how it works, how to top up and what each trip takes off',
        resumen:
          'In cities where the rider pays you everything in person, the Divoox commission comes out of a balance you top up in advance. Without balance you don’t get trips. Here’s how it works and how to top it up.',
        explicacion: [
          'You have two wallets. Your “balance” is the money you top up to pay the Divoox commission. Your “earnings” are what Divoox owes you, for example what your riders’ gifts cover.',
          'The rider pays you the full trip in person. Divoox never touches that money.',
          'What you collect in hand is added to your total for today, the week and the month under Earnings, in dollars and, where it applies, with what you received in local currency. Below it you see each trip collected in hand.',
          'Where riders can pay you by transfer from their phone, add your details under Earnings, “Where riders pay you”. The rider sees them when they choose that way to pay.',
          'When you accept a trip, the Divoox commission is set aside from your balance. When you finish, it’s charged. If the trip is canceled, doesn’t happen or you drop it, what was set aside goes back to your balance in full. It’s never charged twice.',
          'The commission is a percentage of the trip price. For example, with a 10% commission, a 2.00-dollar trip takes off 0.20. Under Earnings, “Balance for fees,” you see how much you have and how many trips it covers.',
          'Without balance for the commission you don’t get trips. When you’re running low, the app tells you.',
          'Your balance for fees is always on the Divoox Driver home screen: green when you have enough, and red with a notice when it’s running low. Tap it to go to Earnings and top up.',
          'To top up: buy a code at an authorized sales point and redeem it under Earnings, “Balance for fees.” The Divoox team in your city can also add balance for you, and you see it under “Balance top-ups and gifts.”',
          'When you sign up, Divoox may give you a starter gift: balance for your first trips. It arrives on its own, only once, when your account is ready to drive, and you see it in your balance with its expiration date. The gift is used first; if you don’t use it by that date, whatever is left of it is removed. Your own money is never touched.',
          'If your rider used a Divoox gift, they pay you less in person and Divoox pays you the difference in your earnings.',
          'Use your earnings as balance and keep driving without buying a top-up. When you have earnings, the Divoox Driver home screen shows a card with the “Move to my balance” button. The same button is in Earnings and at the top of your Wallet.',
          'Tap “Move to my balance.” Choose “Move all” or type how much you want to move, and confirm. You instantly see “Your $X is now in your balance to drive,” and your balance for fees goes up.',
          'It’s your money: if you’d rather withdraw it, “Withdraw to my bank” is still in your Wallet, same as always.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-saldo-inicio-driver-en.webp',
            alt: 'Divoox Driver home screen with the “Your balance for fees” card: the balance, how many trips it covers and “View my balance.”',
            pie: 'Your balance, always on the home screen.',
          },
          {
            src: '/docs/regalos-divoox-conductor-saldo-en.webp',
            alt: 'Earnings in Divoox Driver with the balance for fees, the amount set aside, rider gifts to collect with the “Move to my balance” button, and balance top-ups.',
            pie: 'Your balance, what’s set aside, gifts to collect and your top-ups.',
          },
          {
            src: '/docs/ganancias-a-saldo-inicio-en.webp',
            alt: 'Divoox Driver home screen with the card “You have $25.00 in earnings,” the text “Use your $25.00 as balance and keep driving without buying a top-up,” and the green “Move to my balance” button.',
            pie: 'When you have earnings, the home screen offers to use them as balance. Sample data.',
          },
          {
            src: '/docs/ganancias-a-saldo-monto-en.webp',
            alt: 'Divoox Driver Wallet with “How much do you move to your balance?”, the amount, “Move all,” and the green button to confirm.',
            pie: 'Move all or the amount you want, and confirm.',
          },
          {
            src: '/docs/ganancias-a-saldo-listo-en.webp',
            alt: 'Divoox Driver Wallet with the green message “Your $25.00 is now in your balance to drive.”',
            pie: 'Done: your earnings are now balance to drive.',
          },
          {
            src: '/docs/regalos-divoox-conductor-viaje-en.webp',
            alt: 'Trip in Divoox Driver with “Collect in cash” and what Divoox pays for the rider’s gift.',
            pie: 'On every trip you see how much you collect in person.',
          },
        ],
        preguntas: [
          'Why am I not getting trips?',
          'How much is taken off per trip?',
          'How do I top up my balance?',
          'Can I use my earnings as balance?',
        ],
        pasos: [
          'Check your balance on the app’s home screen; tap it to see the details under Earnings, “Balance for fees.”',
          'If you’re running low, top up with a code or ask your city team to add balance.',
          'Accept the trip: the commission is set aside. When you finish, it’s charged.',
          'If you have earnings, tap “Move to my balance,” choose “Move all” or the amount, and confirm.',
        ],
      },
      {
        id: 'driver-credit',
        titulo: 'Divoox credit for your fees: keep working even when your balance runs out',
        resumen:
          'If your balance doesn’t cover a ride’s fee, Divoox lends it up to your city’s limit. Your earnings pay it back first, and it never covers the trip price.',
        explicacion: [
          'Divoox only lends you the ride’s fee, never the trip price. The rider still pays the whole trip to you.',
          'When you accept a ride, the fee comes from your balance first. If that’s not enough, it comes from your earnings in the app, automatically. Whatever is still missing, Divoox lends you.',
          'Each city has its own credit limit. As long as you stay under it, you keep taking rides even if your balance goes below zero.',
          'When you owe, the top of the home screen shows how much you owe Divoox and how much credit you have left. If you have earnings, tap “Pay with my earnings” and the debt goes down right away. You can also tap “Top up”.',
          'Every new earning pays your debt first, so it clears on its own while you work.',
          'If you reach the limit, the app tells you clearly and you won’t get new rides until the debt goes down, with your earnings or a top-up.',
          'Credit isn’t your money: it can’t be withdrawn or sent to your bank.',
          'It doesn’t apply if you have a withdrawal in progress, your account is under review, or you never had a balance. To start, top up your balance or use your welcome gift.',
        ],
        capturas: [
          {
            src: '/docs/credito-debe-en.webp',
            alt: 'Divoox Driver home with the “You owe Divoox” notice, the credit left and the “Pay with my earnings” and “Top up” buttons.',
            pie: 'When you owe, you see how much and the credit you have left.',
          },
          {
            src: '/docs/credito-pagado-en.webp',
            alt: 'Divoox Driver notice confirming the debt was paid with earnings.',
            pie: 'One tap and your earnings pay the debt.',
          },
          {
            src: '/docs/credito-limite-en.webp',
            alt: 'Divoox Driver notice “You reached your credit limit”, with the amount owed and the “Top up” button.',
            pie: 'At the limit, the app tells you how to keep going.',
          },
        ],
        preguntas: [
          'What happens if my balance runs out?',
          'Does Divoox lend me the trip price?',
          'How do I pay what I owe Divoox?',
          'Why am I not getting rides if I have credit?',
        ],
        pasos: [
          'Accept the ride: the fee comes from your balance, then your earnings, and last from credit.',
          'Check on the home screen how much you owe and how much credit is left.',
          'Tap “Pay with my earnings” or “Top up” to lower the debt.',
          'If you reached the limit, pay or top up and rides start coming again.',
        ],
      },
      {
        id: 'zone-price-list',
        titulo: 'Your zone price list (Zone Manager)',
        resumen:
          'If you are a Zone Manager, you save your city fixed prices in Divoox. Reasonable prices go live in the app right away; Divoox reviews the rest.',
        explicacion: [
          'The price list holds the fixed moto and car prices from your city starting point to each area. You find it in the Divoox web dashboard, under “My zone price list.” It only shows up if you are a Zone Manager.',
          'Type the area and pick it from the list, so it gets its point on the map. Choose Moto or Car, type the price and tap “Save price.”',
          'If the price is between half and double what your city fare charges for that distance, it goes live right away and riders see it in the app. If it is outside that range, Divoox reviews it.',
          'If the area has no point on the map, it shows “To review” and no fixed price applies until it is placed.',
          'Some prices may already be proposed by Divoox. If you agree, tap “Confirm” and it becomes yours. If not, save your own: the new price replaces the old one.',
          'If you use the reference price page, tap “Guardar en Divoox”: the dashboard opens with your prices and you send them in one tap.',
          'Survey your team: on the same screen you create a link with YOUR prices. Your team opens it and only votes: agree or disagree with each area, and if they disagree they say what they would charge. Nobody can change a price from that link, so nobody can sabotage the list.',
          'Once they vote, on that same screen you see how many voted for and against each area, who they were and what price they suggest. You approve one or all, and the price is charged in the app right away.',
        ],
        capturas: [
          {
            src: '/docs/tabulador-gerente-celular-en.webp',
            alt: 'The “My zone price list” screen on a phone, with the area, the service, the price and the “Save price” button.',
            pie: 'Type the area, choose the service and enter the price.',
          },
          {
            src: '/docs/tabulador-gerente-escritorio-en.webp',
            alt: 'The price list on a computer, with the current prices of each area and your latest changes with their status.',
            pie: 'See the current prices and how each change ended up.',
          },
        ],
        preguntas: [
          'How do I set my city prices?',
          'Why does my price say “Divoox is reviewing it”?',
          'What do I do with the prices Divoox proposed?',
        ],
        pasos: [
          'Sign in to the Divoox web dashboard and open “My zone price list.”',
          'Type the area and pick it from the list.',
          'Choose Moto or Car, type the price and tap “Save price.”',
          'Check “Your latest changes” to see whether it went live or Divoox is reviewing it.',
          'To ask your team: create the survey, share the link and, once they vote, approve the prices.',
        ],
      },
      {
        id: 'cash-out-with-a-divoox-agent',
        titulo: 'Cash out your earnings with your Zone Manager',
        resumen:
          'In cities with a Zone Manager, you can collect your earnings in cash. Get a code in your app, go to the Zone Manager, show it, and they hand you the money.',
        explicacion: [
          'The Zone Manager is the person in your city authorized by Divoox to pay out your earnings in cash and sell you balance. If your city has a Zone Manager, you’ll see the “Cash out” card under Earnings.',
          'You choose how much to collect. There’s a minimum amount and a daily maximum, and the app shows both. If your city pays in dollars, you get whole dollars and the cents stay in your wallet. If it pays in local currency, you get the exact amount at the day’s rate, which is locked in the moment you get the code.',
          'When you get the code, that money is set aside from your earnings. The code has 6 digits and also comes as a QR. It’s valid for 24 hours and works only once. You can have only one active code at a time.',
          'At the location, show the code to the Zone Manager and bring your ID. The Zone Manager sees your name and photo, hands you the cash, and marks the payout. You get a notification with the receipt number.',
          'If you don’t go, nothing is lost: when the code expires, the money goes back to your earnings automatically. You can also cancel it yourself with “Cancel the code.”',
          'Don’t give your code to anyone else or send it in a message. Anyone who has the code and shows up as you could collect it. The Zone Manager will never ask for your password.',
          '“Move to my balance” is still there: if you’d rather use your earnings for your commissions, you don’t need to visit the Zone Manager.',
        ],
        capturas: [
          {
            src: '/docs/agente-cobrar-tarjeta-en.webp',
            alt: 'The “Cash out” card under Earnings in Divoox Driver, showing the earnings you can collect and the “Cash out” button.',
            pie: 'Under Earnings, you see how much you can cash out.',
          },
          {
            src: '/docs/agente-cobrar-monto-en.webp',
            alt: 'The form to choose the amount, with the minimum, the maximum, and the note about whole dollars.',
            pie: 'Choose the amount you want to collect.',
          },
          {
            src: '/docs/agente-cobrar-codigo-en.webp',
            alt: 'A sample cash-out code with its QR, the amount set aside, how long it’s valid, and where to collect.',
            pie: 'Your code and its QR. The code in the image is a sample.',
          },
          {
            src: '/docs/agente-cobrar-historial-en.webp',
            alt: 'The “Cash out” card with the completed payout under “Your cash-outs.”',
            pie: 'Every cash-out stays in your history.',
          },
        ],
        preguntas: [
          'How do I collect my earnings in cash?',
          'What happens if my code expires?',
          'Why don’t I see “Cash out”?',
        ],
        pasos: [
          'Open Earnings and tap “Cash out.”',
          'Enter the amount and tap “Get my code.”',
          'Go to the Zone Manager with your ID and show the code.',
          'Collect your cash. You’ll get a notification with the receipt number.',
        ],
      },
      {
        id: 'withdraw-to-mobile-payment',
        titulo: 'Withdraw your earnings through your Zone Manager',
        resumen:
          'In countries where withdrawals are paid by your Zone Manager, you request them from your Divoox Driver wallet. The money is set aside and your Zone Manager sends it to your account within 24 to 72 hours.',
        explicacion: [
          'Under Earnings, in your wallet, tap “Withdraw to my bank.” A form opens for your payment details: your bank, your ID number, and your phone number. You enter them the first time; next time they’re already saved.',
          'Enter how much you want to withdraw or tap “All.” There’s a minimum and a maximum, and the app shows both.',
          'Tap “Withdraw.” The app tells you that your Zone Manager will send the money to that account within 24 to 72 hours. That money is set aside from your earnings so it can’t be used for anything else.',
          'While you wait, you see your withdrawal “In process,” with the amount set aside and your details. You can have only one withdrawal on its way at a time.',
          'When your Zone Manager pays you, you get the notification “Your withdrawal was paid.” In your history the withdrawal shows as paid, and “See the screenshot” shows the transfer receipt.',
          'Check your details before you tap “Withdraw”: your Zone Manager sends the money to what you entered. If you made a mistake, write to us through Help before you’re paid.',
          'If you prefer cash, tap “I’d rather collect at my Zone Manager’s office”: you get a code and collect in person. That money is also “In process” until you collect it.',
          'Only your earnings can be withdrawn: what you earned on your trips, including what the rider paid with a gift. The welcome bonus and promotional balance are for use in the app and can’t be withdrawn.',
          'In the United States, withdrawals go straight to your bank account through Divoox, without your Zone Manager.',
        ],
        capturas: [
          {
            src: '/docs/retiro-pm-boton-en.webp',
            alt: 'The Divoox Driver wallet with the balance and the “Withdraw to my bank” button for withdrawals paid by the Zone Manager.',
            pie: 'In your wallet, tap “Withdraw to my bank.”',
          },
          {
            src: '/docs/retiro-pm-formulario-en.webp',
            alt: 'The form with a sample bank, ID number, phone number, and the amount to withdraw.',
            pie: 'Your payment details are saved for next time.',
          },
          {
            src: '/docs/retiro-pm-pendiente-en.webp',
            alt: 'The “In process” card with the amount set aside and the note that the Zone Manager pays within 24 to 72 hours.',
            pie: 'The money stays set aside until your Zone Manager pays you.',
          },
          {
            src: '/docs/retiro-pm-pagado-en.webp',
            alt: 'The withdrawal history with a paid withdrawal and the “See the screenshot” button for the receipt.',
            pie: 'Paid withdrawals show in your history with their screenshot.',
          },
        ],
        preguntas: [
          'How do I withdraw my earnings through my Zone Manager?',
          'How long does my withdrawal take?',
          'How do I know my withdrawal was paid?',
        ],
        pasos: [
          'Open Earnings, go to your wallet, and tap “Withdraw to my bank.”',
          'Enter your bank, your ID number, your phone number, and the amount.',
          'Tap “Withdraw.” The money is set aside.',
          'Wait for the “Your withdrawal was paid” notification and see the screenshot in your history.',
        ],
      },
      {
        id: 'top-up-with-a-divoox-agent',
        titulo: 'Top up your balance in cash with your Zone Manager',
        resumen:
          'If your city has a Zone Manager, you can top up your commission balance by paying cash at their location. The balance arrives right away.',
        explicacion: [
          'Your balance is the money that covers the Divoox commission on each trip. Without balance, you don’t get trips. With your Zone Manager you top it up in cash, with no transfers or codes.',
          'Go to the Zone Manager’s location and tell them how much you want to add. The Zone Manager looks you up by your full phone number or your invite code (it’s under Profile, “My team and invitations”).',
          'The Zone Manager checks your name, you pay in cash, and they confirm. If your city pays in local currency, the Zone Manager tells you the amount at the day’s rate.',
          'The balance reaches your account right away. You get a notification with the receipt number, and the top-up shows under Earnings, in “Balance for fees.”',
          'Pay only the amount you’re adding. The Zone Manager doesn’t charge you anything extra for the top-up. If someone asks for more, message us through Help.',
          'Under Earnings, in your wallet, “Zone Managers near you” shows the Zone Manager in your city from nearest to farthest, with their address, hours and a button to message them on WhatsApp before you go.',
          'If the Zone Manager made a mistake, they can reverse the top-up within its first 10 minutes, as long as you haven’t used that balance. You get a notification and they hand your money back.',
        ],
        capturas: [
          {
            src: '/docs/agente-recarga-recibo-en.webp',
            alt: 'The “Balance credited” receipt in the Zone Manager’s panel, with the amount, receipt number, sample driver, and their new balance.',
            pie: 'The Zone Manager confirms and your balance is credited right away.',
          },
          {
            src: '/docs/agente-recarga-saldo-en.webp',
            alt: '“Balance for fees” under Earnings in Divoox Driver, showing the top-up made with your Zone Manager.',
            pie: 'The top-up shows in your balance for commissions.',
          },
          {
            src: '/docs/agente-cerca-en.webp',
            alt: 'The “Zone Managers near you” card in the Divoox Driver wallet with a sample Zone Manager, their address, hours and the WhatsApp button.',
            pie: 'The Zone Manager in your city, with their WhatsApp.',
          },
        ],
        preguntas: [
          'How do I top up my balance in cash?',
          'How long does the balance take to arrive?',
          'Does the Zone Manager charge a fee for topping up?',
        ],
        pasos: [
          'Go to the Zone Manager’s location in your city.',
          'Give them your phone number or invite code and tell them how much you’re adding.',
          'Pay in cash. The Zone Manager confirms.',
          'Check the notification in your app: the balance is already there.',
        ],
      },
      {
        id: 'divoox-gift-trips',
        titulo: 'Trips with a Divoox gift: collect the difference and Divoox pays the rest',
        resumen:
          'When the rider has a Divoox gift, you collect in person only the difference. Divoox pays you what the gift covers: it goes to your earnings when the trip ends.',
        explicacion: [
          'The offer shows “With a Divoox gift” and how much Divoox pays you. What you earn is the same as on any trip.',
          'During the trip, the top of the card shows “Collect from the rider” with the amount they pay you in person, in large green numbers. Right under it, separately, “Divoox pays you” shows what the gift covers.',
          'When you finish, what Divoox paid goes into your earnings. Divoox pays it out to you, or you move it to your balance with one tap in Earnings, “Move to my balance,” for your next commissions.',
          'Food orders work the same: the amount to collect already takes off the gift and the app tells you how much Divoox pays you. It’s credited once the payment is closed.',
          'To protect gifts: you can’t take a gift trip requested from your own account or phone, and there’s a daily limit of gift trips. If you reach it, the trip goes to another driver.',
          'A gift trip always starts with the code your rider reads to you, even in cities where other trips don’t ask for one.',
          'The gift is credited when the trip is completed in full: you pick up your rider, drive them and finish at the drop-off, with your phone’s location on. If Divoox can’t confirm the route, the trip still ends and you collect the same amount in person, but the gift stays under review: in Earnings you’ll see “Divoox is reviewing this gift.” Our team reviews it and lets you know. Until then, that amount can’t be cashed out or moved to your balance. There’s nothing you need to do.',
        ],
        capturas: [
          {
            src: '/docs/regalos-divoox-conductor-viaje-en.webp',
            alt: 'Divoox Driver screen with “Collect from the rider” in large green numbers and, separately, “Divoox pays you” for the rider’s gift.',
            pie: 'You collect the difference in person; Divoox pays you the gift.',
          },
          {
            src: '/docs/regalos-divoox-conductor-revision-en.webp',
            alt: 'Divoox Driver Earnings with the line “Divoox is reviewing this gift,” its amount and the text saying the team reviews it and lets you know.',
            pie: 'A gift under review: you see it in Earnings and we let you know the result.',
          },
        ],
        preguntas: [
          'How much do I collect if the rider has a gift?',
          'When does Divoox pay me the gift?',
          'Why couldn’t I take a gift trip?',
          'Why does it say “Divoox is reviewing this gift”?',
        ],
        pasos: [
          'Accept the offer: it says if it has a Divoox gift.',
          'At pickup, ask your rider for the code and enter it to start.',
          'Collect in person the amount shown in “Collect in cash.”',
          'Drive your rider and finish the trip at the drop-off: what the gift covered goes to your earnings.',
        ],
      },
      {
        id: 'destination-mode',
        titulo: 'Destination mode: orders on your way home',
        resumen:
          'Set your destination —home, for example— and Divoox Driver only offers you orders whose drop-off takes you closer. You can use it twice a day, and it turns off on its own when you arrive.',
        // MOCKUP (BRE-R2): replace with the real Divoox Driver capture in BRE-6b.
        capturas: [
          {
            src: '/docs/driver-modo-destino-en.webp',
            alt: 'Divoox Driver Home with the “Destination mode” card under the map: the “Your destination” box, the “Head there” button, and “2 uses left today.”',
            pie: 'Type your destination, pick it from the list, and tap “Head there.”',
          },
          {
            src: '/docs/driver-modo-destino-encendido-en.webp',
            alt: 'The “Destination mode” card turned on: “Only orders toward” the chosen address, the “Turn off” button, and “1 use left today.”',
            pie: 'When it’s on, you only get orders toward your destination. Turn it off anytime.',
          },
        ],
        preguntas: [
          'How do I get orders on my way home?',
          'How many times a day can I use destination mode?',
          'When does destination mode turn off?',
        ],
        pasos: [
          'In Divoox Driver, on Home, find the “Destination mode” card.',
          'Type your destination and pick it from the suggestions so we have the exact spot.',
          'Tap “Head there.” From then on you only get offers whose drop-off leaves you closer to your destination.',
          'When you arrive, the mode turns off on its own. If your plans change, tap “Turn off.”',
        ],
        explicacion: [
          'You can turn it on twice a day. The count resets at midnight, your city’s time, and the card shows how many uses you have left.',
          'Each time you turn it on counts as one use, even if you turn it off before arriving.',
          'With the mode on you may get fewer offers, especially when few orders are headed your way.',
        ],
      },
      {
        id: 'heading-home',
        titulo: 'Heading home: get back to your city with a rider',
        resumen:
          'After a long trip that leaves you far from your city, tap “Heading home to your city” and Divoox Driver offers you trips going that way first. You don’t drive back empty. What you earn per trip doesn’t change.',
        capturas: [
          {
            src: '/docs/recorrido-driver-regreso-tarjeta-en.webp',
            alt: 'Divoox Driver Home with the “Back to your city” card: how far you are from your city, the “Heading home to” your city button, and the uses you have left today.',
            pie: 'Far from your city, the card shows up. One tap and you’re set.',
          },
          {
            src: '/docs/recorrido-driver-regreso-encendido-en.webp',
            alt: 'The card turned on says “Heading home to” your city, explains you only get trips going there, shows the latest time it turns off, and has the “Turn off” button.',
            pie: 'When it’s on, you only get trips toward your city. Turn it off anytime.',
          },
          {
            src: '/docs/recorrido-driver-regreso-oferta-en.webp',
            alt: 'A trip offer in Divoox Driver while heading home: what you earn, the distance to pickup, and the rider’s route, which goes toward your city.',
            pie: 'Riders going your way reach you first.',
          },
        ],
        preguntas: [
          'How do I get back to my city with a rider after a long trip?',
          'What is “Heading home”?',
          'How many times a day can I use “Heading home”?',
          'Do I earn less when I’m heading home?',
          'What is my home city and how do I change it?',
        ],
        pasos: [
          'Finish your trip. If it left you far from your city, the “Back to your city” card shows up on Home.',
          'Tap “Heading home to” your city.',
          'From then on you only get trips and deliveries that start near you and head toward your city. And when a rider requests one going that way, it reaches you first.',
          'Accept the offer as usual. When you get to your city, Heading home turns off on its own. If your plans change, tap “Turn off.”',
        ],
        explicacion: [
          'Your home city is the city where you drive: the one you picked when you signed up, or where you first went online. If you moved, contact support and we’ll change it.',
          'You can use it twice a day. Turning it on costs nothing: a use counts when you accept the first trip of that ride home. The count resets at midnight, your city’s time.',
          'It turns off on its own when you reach your city, when you go offline, or six hours after you turned it on at the latest. The card shows you the time.',
          'What you earn per trip is the same as always: Heading home only changes which trips you get, not the price or the fee.',
          'With Heading home on you may get fewer trips, since you only get the ones going toward your city. It’s for Moto, Car and Deliveries; food orders don’t change.',
          'If you want to go to another address instead of your city, use destination mode.',
        ],
      },
      {
        id: 'my-route-packages',
        titulo: 'My route: delivering company packages with Divoox Driver',
        resumen:
          'Companies assign or offer you package routes. You accept, load by scanning every package, follow the stops in order, deliver with a photo, PIN or signature, and bring back to the hub whatever couldn’t be delivered.',
        explicacion: [
          'All of Divoox Flex is blue, the logistics color, so it never gets confused with a food order. During the route you have four views: Map (with All, Apartments and Priority filters), List (each delivered stop shows the time), Timeline and Summary (what you have left, and how many stops are pending, done or with problems).',
          'To get to a stop, tap “Get directions” (it’s right there at every stop) and pick your maps app: Apple Maps, Google Maps or Waze. When you arrive, slide the bar “Slide when you’ve parked” and go on with the delivery.',
          'To deliver you must be within 200 meters of the address. If you’re farther away, the app tells you how many meters and won’t let you finish. If the address is wrong, message support from the same stop.',
          'When you deliver, choose where you left the package: with the person or someone at home, receptionist or doorman, front door or porch, secure mailbox, or another safe place. Check the photo (the spot is clear and no people show) and use “Slide to finish”: you finish by sliding, not with a tap, so you don’t close it by mistake.',
          'If there was an earlier delivery at the same address, the stop shows that delivery’s photo (“Earlier delivery at this door”) so you recognize the place.',
          'If you work for a delivery company, it invites you: you get a text or email (or they send you the link by WhatsApp). Install Divoox Driver, sign in with that same phone or email and, on the home screen, tap “Accept” on your company’s invitation. If you already use that phone or email in another Divoox account, create your Driver account with different ones and tap “Did a company invite you? Paste its link.”',
          'In the Divoox Driver menu, open “My route (packages)”. There you see the routes a company you work with assigned to you and the ones offered to you (with the time the offer expires). A route is an exclusive block: as soon as you take it, the app takes you offline for everything else (food, deliveries and rides) and won’t let you go back online until you finish or decline it. The home screen switches entirely to block mode, with a blue band that says “You’re doing a Flex block.” The guide “Your Divoox Flex block” explains it.',
          'Distances show in miles or kilometers, whichever you prefer: in your profile, under “Distances in,” tap “Miles” or “Kilometers.” It applies to the whole app: offers, My route and alerts.',
          'When you have a route, the app’s home screen shows it in a blue card with “Continue route.” Inside the route the screen is dark and uses the full space, so it’s easy on your eyes during long shifts. In the list, stops are connected by a line: each time you deliver one, the line and the number turn green with the delivery time, and the next stop is highlighted.',
          'We notify your phone when a company offers or assigns you a route, when your offer is about to expire, if it is withdrawn or canceled, and when you are authorized to retry a delivery. Tap the notification and that route opens directly.',
          'After accepting, go to the company’s hub and slide the bar “Slide when you reach the hub”. Scan every package with the camera (the label’s QR code and barcode both work) or type its code. If a package isn’t there, mark it “Not at the hub”. When everything is loaded, slide the bar “Slide to start the route”.',
          'Go through the stops in the order the company set. Each one shows the address, instructions, number of packages and time window. “Get directions” opens your maps app. The recipient’s details appear once you’re on route.',
          'To deliver, the app tells you what the company requires: a photo, the PIN the recipient gives you, or their signature with a finger. If allowed, you can deliver contactless by leaving the package at the door with a photo.',
          'If a delivery can’t be made, tap “Couldn’t deliver”, pick the reason and the next step. If the company allows it, you can retry later on the same route.',
          'When you finish, tap “Finish deliveries and go back to the hub”: you’ll see the list of what you’re returning. At the hub, scan each package as you drop it off, then slide the bar “Slide to close the route”. You’ll see your route summary.',
          'No signal is fine: what you do is saved on the phone and sent automatically when you’re back online, without duplicates. Meanwhile the app tells you it’s pending confirmation.',
        ],
        capturas: [
          {
            src: '/docs/flex-driver-mis-rutas-en.webp',
            alt: 'The My routes screen in the Divoox Driver app.',
            pie: 'Your assigned package routes.',
          },
          {
            src: '/docs/flex-driver-ruta-en.webp',
            alt: 'Package route detail in Divoox Driver.',
            pie: 'Every stop in order.',
          },
          {
            src: '/docs/flex-driver-cobrar-v2-en.webp',
            alt: 'A stop in Divoox Driver: scan the packages and confirm the delivery.',
            pie: 'At each stop, scan the packages and confirm the delivery.',
          },
        ],
        preguntas: [
          'Where do I see package routes?',
          'How do I load the packages?',
          'What do I do if I can’t deliver a package?',
          'What happens if I lose signal?',
        ],
        pasos: [
          'Open the menu, go to “My route (packages)” and accept the route.',
          'At the hub, scan every package and slide the bar “Slide to start the route”.',
          'At each stop, deliver with the proof the company requires or report the exception.',
          'Go back to the hub, scan what you return and close the route.',
        ],
      },
      {
        id: 'background-location',
        titulo: 'Your location with the screen off',
        resumen:
          'While you’re online, Divoox keeps sending your position even if you lock the phone or open the map: the customer and the restaurant see where you are without you coming back to the app.',
        explicacion: [
          'The first time you go online, the phone asks you to allow location “Always” (iPhone) or “All the time” (Android). It’s only while you’re online: when you go offline it turns off.',
          'On Android you’ll see a fixed notification “Divoox is active” while you’re online: it’s the sign your position keeps being sent.',
          'If you don’t grant it, the app still works, but only sends your position with the screen open.',
          'Even when you’re standing still (waiting at the restaurant or at home), while you’re online the app sends your position every two minutes. That way you keep receiving offers and don’t lose an order you already accepted. On iPhone, keep the app open while you wait for offers.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-llamar-en.webp',
            alt: 'Location-off warning in Divoox Driver.',
            pie: 'The app warns you if location is off.',
          },
        ],
        preguntas: ['Why does it ask for location “Always”?', 'Why is there a fixed notification?'],
        pasos: [
          'Go online and accept the always-on location permission.',
          'When you finish, go offline: the notification goes away.',
        ],
      },
      {
        id: 'id-check-deliveries',
        titulo: 'Deliveries with an age check',
        resumen:
          'If the order has items for people over 21, you hand it over in person, check the ID and note the ID type, its last four digits and the name of the person receiving.',
        explicacion: [
          'The app tells you when an order has age-restricted items. It can’t be left at the door or in a safe spot: hand delivery only.',
          'Ask for the ID, turn on “I checked the ID”, choose the type (driver’s license, passport, other), enter its last four digits and the person’s name as on the ID. That stays in the delivery evidence.',
          'If the person is underage, shows no ID or it looks altered, don’t deliver: use “Help with this order”.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-foto-identidad-en.webp',
            alt: 'ID check at delivery in Divoox Driver.',
            pie: 'ID is checked at delivery.',
          },
        ],
        preguntas: ['What if the customer has no ID?', 'Why does it ask for the last digits?'],
        pasos: [
          'Hand it over in person and ask for the ID.',
          'Mark the type, the last four digits and the name.',
          'Slide the bar “Slide: handed to the customer”.',
        ],
      },
      {
        id: 'cash-orders-and-top-ups',
        titulo: 'Orders collected in person and your balance for fees',
        resumen:
          'In cities where it’s active, some orders are paid on delivery: the customer pays you in cash or by transfer, you pay for the food at the counter, and Divoox’s fee comes out of a balance you top up in advance.',
        explicacion: [
          'The offer tells you before you accept: whether the customer pays in cash or by transfer, and how much you’ll pay at the store with your own money. You decide with everything in view.',
          'Before accepting an order paid in person you need balance for the fee. You top it up by buying a code at an authorized sales point and redeeming it under Earnings → “Balance for fees”. Without balance you don’t get cash-order offers (card orders still come).',
          'When you accept, the fee is reserved from your balance; when you deliver and confirm the payment, it’s charged. If the order is canceled or you drop it, it goes back to your balance in full.',
          'At the restaurant the app tells you how much to pay at the counter: the food minus Divoox’s fee. You pay with your own money, in cash or with your card (it’s your working capital: Divoox doesn’t lend it), and under “Pay for the food at the restaurant” you enter what you paid and the receipt total. Without that record the order can’t leave. You can also take a photo of the receipt: the restaurant, the customer and support can see it if there’s a claim. If something doesn’t match, it’s noted and support reviews it; it doesn’t stop you.',
          'Hand the receipt to the customer with the order. At the door you see how much they owe you (without the tip). Tap “Collected” and enter what you received. It’s your own confirmation, not a bank check: who confirmed, how much and when are recorded. If they paid less, the difference becomes the customer’s debt, not yours; if they paid more (for example, a repeated transfer), it’s recorded that you owe them the difference back.',
          'If it’s a transfer and you don’t see it in your bank yet, tap “The transfer hasn’t reached me yet”: you can deliver, the payment stays pending and your fee stays reserved. When you see it, confirm what arrived; if it never arrives, confirm 0 and the customer gets a debt (they can file a claim).',
          'If the order is canceled after you paid for the food, that payment stays recorded under your name as a loss pending review; it never disappears. Once you paid for the food you can’t drop the order on your own: deliver it or contact support.',
          'If the customer doesn’t pay, tap “The customer didn’t pay”: the order is canceled, the customer gets a debt and your reserved fee goes back to your balance. Take the food back to the restaurant.',
          'An order paid in person can’t be left in a safe place: if the customer doesn’t show up, use “The customer didn’t pay.” Once you’ve confirmed the payment, that button no longer applies.',
          'To receive transfers, publish your account in your profile: account holder’s name and number. The first one you publish is live right away. Changing it asks for your password, emails you, and takes effect in 24 hours (or sooner if the team confirms it). You confirm each transfer by checking your own bank: Divoox never accesses your account.',
          'A cash tip is yours and isn’t counted in the payment.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-prepago-en.webp',
            alt: 'Wallet in the driver app with the “Balance for fees” block: available, reserved in orders and the top-up code box.',
            pie: 'Your balance for fees and where to redeem a top-up code.',
          },
          {
            src: '/docs/recorrido-pago-local-repartidor-en.webp',
            alt: 'Driver app at the restaurant: “Pay for the food at the restaurant” with the amount to pay at the counter, cash or my card, what you paid, the receipt total, and the “Record the payment” button.',
            pie: 'At the counter: you pay with your own money and enter what you paid and the receipt.',
          },
          {
            src: '/docs/recorrido-restapp-cobro-repartidor-en.webp',
            alt: 'Divoox Merchant app with an order paid in hand: “Charge the driver” with the amount and whether the driver already recorded the payment.',
            pie: 'The restaurant sees how much to charge you and whether you recorded the payment.',
          },
          {
            src: '/docs/recorrido-oferta-cobro-en-mano-en.webp',
            alt: 'An offer in Divoox Driver warning that the customer pays in cash and how much you pay at the restaurant.',
            pie: 'Before accepting you see the customer pays in cash and how much you pay up front.',
          },
          {
            src: '/docs/recorrido-pago-local-registrado-en.webp',
            alt: 'An order in Divoox Driver with “Pay for the food at the restaurant” and the payment already recorded, with the receipt amount.',
            pie: 'You record what you paid and the receipt; the customer pays you back on delivery.',
          },
        ],
        preguntas: [
          'Why don’t I get cash orders?',
          'How do I top up my balance?',
          'What if the customer doesn’t pay me?',
        ],
        pasos: [
          'Buy a top-up code at a sales point and redeem it under Earnings.',
          'Accept the cash order: the fee is reserved from your balance.',
          'Pay for the food at the counter and enter what you paid and the receipt total.',
          'Hand the receipt over with the order.',
          'At the door, collect the total without the tip and tap “Collected” with what you received.',
        ],
      },
      {
        id: 'offer-timing-and-pickup-code',
        titulo: 'When an offer reaches you and how you pick up with the code',
        resumen:
          'Offers reach you so you arrive when the food is ready, not before. At the restaurant you scan the code on their screen and take the photo: the order goes out on its own.',
        explicacion: [
          'We don’t offer you an order the moment the restaurant accepts it: we calculate your trip and offer it when that many minutes plus three remain until it’s ready. So you don’t wait unpaid. The offer shows “Ready in X min.”',
          'If the restaurant finishes early and taps “Ready,” the offer goes out right then.',
          'When you arrive, the restaurant’s screen shows a QR code next to the order. Scan it from your app (or type the 4 characters) and the app confirms it’s your order.',
          'Then photograph the closed bag. With the code verified, the order goes out without the restaurant touching anything. If you couldn’t scan, the restaurant confirms by looking at your photo.',
          'The code is read only once: if the camera picks it up twice in a row, you see no error and the order carries on.',
          'Your arrival at the restaurant is set by your location: the restaurant sees how many minutes away you are and, if they keep you waiting, how long; if you’re the one who’s early, that’s recorded too.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-oferta-en.webp',
            alt: 'New offer with the pay, the restaurant, the address, the distance and “Ready in X min.”',
            pie: 'The offer tells you what you earn and how long until it’s ready.',
          },
          {
            src: '/docs/recorrido-repartidor-foto-recogida-en.webp',
            alt: 'Driver app at the restaurant: field to type the order number, verify button and the bag photo sent.',
            pie: 'Scan or type the code, take the photo and go.',
          },
        ],
        preguntas: [
          'Why did the offer arrive so late?',
          'What is the restaurant’s QR code?',
          'What if I can’t scan the code?',
        ],
        pasos: [
          'Accept the offer and head to the restaurant: you’ll arrive when it’s ready.',
          'Tap “Scan the restaurant’s code” and point at the code on their screen. Without a camera, type the 4 characters.',
          'Tap “Take a photo of the order” with the bag closed. Done: you’re on your way.',
        ],
      },
      {
        id: 'complete-delivery',
        titulo: 'Complete the delivery: photo and slide',
        resumen:
          'At the customer’s door, take the delivery photo and slide “Slide to complete delivery.” That closes the order, just like the biggest delivery apps.',
        explicacion: [
          'When you reach the address and GPS confirms you’re at the door, “Take the delivery photo” appears.',
          'Leave the food and take the photo from the side: show the food and the entrance, never anyone’s face.',
          'The photo uploads on its own in a second or two: the app shrinks it on your phone before sending, so it uses little data even with a weak signal. You’ll see a thumbnail with “Delivery photo ready.” If you don’t like it, tap “Retake photo” to replace it.',
          'With the photo ready, the bar below turns green: slide the ball all the way from left to right. The order is delivered and the customer gets the photo.',
          'Sliding instead of tapping keeps you from closing an order by accident with the phone in your pocket. If you use your phone’s screen reader, just activate the bar.',
          'If you have no signal at the door, the photo and the completion are saved on your phone and sent on their own when the signal comes back. Meanwhile you see “Pending confirmation.”',
          'If the customer chose “hand it to me” and takes it, slide the bar “Slide: handed to the customer”: no photo needed. Orders with a PIN or with 21+ items are always handed over in person.',
          'While you have an order in progress, “Destination mode” is hidden: you set it between orders.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-driver-entrega-foto-en.webp',
            alt: 'Driver app at the door: green “Take the delivery photo” button and, below it, the gray bar “Take the photo first.”',
            pie: 'At the door: photo first. The bar waits in gray.',
          },
          {
            src: '/docs/recorrido-driver-entrega-lista-en.webp',
            alt: 'Photo thumbnail with “Delivery photo ready,” the “Retake photo” link and the green bar “Slide to complete delivery.”',
            pie: 'With the photo ready, the bar turns green: slide to complete.',
          },
          {
            src: '/docs/recorrido-repartidor-sin-senal-en.webp',
            alt: 'The “Pending confirmation: 2” card with the photo and the completion saved on the phone, waiting for signal.',
            pie: 'No signal: the photo and the completion go out on their own when it returns.',
          },
        ],
        preguntas: [
          'How do I complete a delivery at the door?',
          'Why do I have to slide instead of tap?',
          'Can I retake the delivery photo?',
          'What if I have no signal when I deliver?',
        ],
        pasos: [
          'At the door, tap “Take the delivery photo” and shoot from the side, no faces.',
          'Check the thumbnail. If it’s not good, tap “Retake photo.”',
          'Slide the green “Slide to complete delivery” bar all the way.',
        ],
      },
      {
        id: 'cant-continue',
        titulo: 'If you can’t continue with an order or the customer isn’t there',
        resumen:
          'Before pickup you can release the order with a reason, no penalty. At the door, if the customer isn’t there, there’s a 5-minute protocol.',
        explicacion: [
          'Flat tire, an emergency call: before pickup, write the reason and tap “Release the order.” It’s offered to another driver and your level doesn’t change.',
          'Once picked up it can’t be released: the food belongs to the customer. If there’s a problem, report it from “I have a problem.”',
          'If your phone goes 10 minutes without sending its location before you reach the restaurant, the order is reassigned automatically.',
          'At the door, if nobody comes out: tap “Customer isn’t here.” They get a notice and you can message them in the chat. After 5 minutes, write where you’re leaving it, take the photo and tap “Leave in a safe spot.” You get paid the same.',
          'If the customer chose “hand it to me” and takes it from you, slide the bar “Slide: handed to the customer”. It only works at the door.',
          'If the in-hand order has a PIN, ask whoever receives it for the 4-digit PIN and type it in: with a PIN the order isn’t delivered with a photo or left in a safe spot, and the app explains it on that screen.',
          'If the order has a PIN and the customer doesn’t show up: tap “Customer isn’t here,” call them or message them in the chat and wait the 5 minutes the app shows. When the wait is over, “Customer didn’t show: close with photo” appears. Take a photo of the door or the spot as proof: the food isn’t left behind, the order is closed, you get paid like any delivery and support is notified. The same applies to an order with items for people over 21.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-llegada-en.webp',
            alt: 'Driver app at the door: “Take the delivery photo” and “Customer isn’t here” buttons and the “Slide: handed to the customer” bar.',
            pie: 'At the door: photo, in hand, or report the customer isn’t there.',
          },
          {
            src: '/docs/repartidor-pin-sin-foto-en.webp',
            alt: 'In-hand delivery with a PIN: the notice “This order is handed over in person with the PIN: ask the customer for it and enter it. It can’t be left with a photo,” the PIN box and the “Slide: handed to the customer” bar.',
            pie: 'With a PIN there is no photo: you ask for the PIN and type it in.',
          },
        ],
        preguntas: [
          'Can I decline an order I already accepted?',
          'What do I do if the customer doesn’t come out?',
          'Do I need a photo if I hand it to them?',
          'Can I deliver an in-hand order with a PIN using a photo?',
        ],
        pasos: [
          'Before pickup: write the reason and tap “Release the order.”',
          'At the door with no answer: “Customer isn’t here,” message them, wait 5 minutes.',
          'Then: note where you leave it, photo and “Leave in a safe spot” (only if the order has no PIN).',
          'With a PIN: when the wait is over, “Customer didn’t show: close with photo” and the photo of the spot.',
        ],
      },
      {
        id: 'get-started',
        titulo: 'Start delivering',
        resumen:
          'Create your account, go online when you want, and accept only what works for you.',
        capturas: [
          {
            src: '/docs/recorrido-repartidor-registro-en.webp',
            alt: 'First step of “Create account” in Divoox Driver: the green “Step 1 of 5” bar, “What’s your name?”, and the “Back” and “Next” buttons.',
            pie: 'You create your account in the app step by step: your name, email, phone, and a password.',
          },
          {
            src: '/docs/recorrido-conectar-desconectado-en.webp',
            alt: 'Divoox Driver home while offline: the green “Slide to go online” slider and, below, each service with “Slide → to go online.”',
            pie: 'To go online, slide from left to right all the way: a tap won’t do it.',
          },
          {
            src: '/docs/recorrido-conectar-a-medio-deslizar-en.webp',
            alt: 'The slider’s circle halfway: if you let go there, it slides back without going online.',
            pie: 'If you let go halfway, it slides back and you stay offline.',
          },
          {
            src: '/docs/recorrido-conectar-conectado-en.webp',
            alt: 'Divoox Driver online: “Online for 3 services,” the cards in green and “Slide to go offline” below.',
            pie: 'Online, in green. Going offline is a slide too.',
          },
        ],
        preguntas: [
          'How do I start delivering with Divoox?',
          'Do I have a fixed schedule?',
          'How do I go online to get orders?',
        ],
        pasos: [
          'Download the Divoox driver app and create your account.',
          'Connect your bank from your wallet with “Connect my bank account” (Stripe, once) so you can cash out your earnings.',
          'When you want to work, slide “Slide to go online” from left to right all the way. A tap doesn’t take you online (so your phone can’t do it from your pocket); if you let go halfway, it slides back. The app uses your location only while you’re online.',
          'No schedules, no minimums: go online and offline whenever you like.',
        ],
      },
      {
        id: 'verify',
        titulo: 'Verify your identity',
        resumen:
          'Your ID and a photo of your face, right from the app. It’s what gives customers peace of mind when they open the door.',
        explicacion: [
          'When customers get their food, they want to know the person at their door is who they say they are. That’s why every Divoox driver goes through an identity check before delivering.',
          'All you need is your ID and a photo of your face. The Divoox team that reviews verifications sees your ID and it also goes through an automated review, with an artificial intelligence service that helps review it, as the “We verify your documents in seconds” screen explains before the first photo. It’s never published and it’s deleted if you close your account.',
          'Once approved, the photo of your face is your profile photo: our team compares it with your ID, and the customer of the order you’re carrying and the rider on your trip see it, so they know who’s arriving. The automated review compares it with your ID too, unless you chose review by a person only. Beyond that, it isn’t shown to anyone. If you want a different one, change it in the app and we’ll review it before it goes live (guide “Change your profile photo”).',
          'If you deliver by car or motorcycle, under “My details and vehicle” you also enter your license and your insurance, each with its expiration date. They must be valid to go online: if one expires, the app tells you when you go online and where to update it. On foot or by bike, neither is required.',
          'If a photo is hard to read (blurry, cropped or with glare) or isn’t the document we asked for, the app tells you right away with the reason and asks you to take it again. Meanwhile, nothing changes for you. And before your license or your insurance expires, we let you know 30 and 7 days ahead, so you can renew in time.',
          'The minimum age to deliver depends on where and how you deliver, like other delivery apps: 18 in general, 19 in Florida and Texas, 21 in California, and 19 if you deliver by motorcycle or car. To carry passengers in the United States, it’s 21. Your age comes from the date of birth on your ID.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-verificacion-en.webp',
            alt: '“Verify your identity” screen in the driver app, with the document type and “Take photo” buttons for the front, the back, and your face.',
            pie: 'You’ll find it under “Account,” in “My details and vehicle.”',
          },
        ],
        preguntas: ['How do I verify my identity?'],
        pasos: [
          'Open the driver app, tap “Account” in the bottom bar, and go to “My details and vehicle.”',
          'Under “Verify your identity,” choose your document: driver’s license, government ID, or passport.',
          'Take the photo of the front and the back (a passport only needs the front). If your country’s ID card has no details on the back, the app only asks for the front. Where the front of the driver’s license is enough, the back is optional: you can upload it too. Make sure the details are readable, with no glare.',
          'Take the photo of your face: straight on, in good light, no cap or sunglasses.',
          'Once your ID and your face photo are in, they reach us on their own; you don’t need to tap anything else (“Send for review” still works if you tap it). We email you when it’s approved, or tell you which photo to retake.',
        ],
      },
      {
        id: 'change-profile-photo',
        titulo: 'Change your profile photo',
        resumen:
          'Take a new photo in the app. We review it and, if everything looks right, it becomes your profile photo. Meanwhile you keep working as usual.',
        explicacion: [
          'Your profile photo is what the customer of each order and the rider of each trip see. If you don’t like the one you have, or you look different now, take another one in the app.',
          'The photo is taken on the spot with the camera; you can’t upload one from your gallery. Before it goes live, a person on our team compares it with your current one to confirm it’s you.',
          'While we review it nothing changes: your current photo is still shown, your verification stays approved and you keep getting orders and trips. Only one photo can be under review at a time.',
          'If we don’t accept it, we tell you why, your current photo stays and you can take another one.',
        ],
        capturas: [
          {
            src: '/docs/driver-photo-perfil-en.webp',
            alt: 'My profile in the driver app, with the verified photo and the “Take a new photo” button.',
            pie: 'The button is in “My profile,” next to your photo.',
          },
          {
            src: '/docs/driver-photo-revision-en.webp',
            alt: 'My profile with the notice “Your new photo is under review.”',
            pie: 'While we review it you keep working as usual.',
          },
        ],
        preguntas: [
          'How do I change my profile photo?',
          'Can I work while my new photo is reviewed?',
        ],
        pasos: [
          'Open the driver app and go to “My profile.”',
          'Tap “Take a new photo.”',
          'Face forward, good light, wearing a shirt, no cap or sunglasses, then confirm.',
          'Wait for the notice. If we accept it, it’s your profile photo; if not, read the reason and take another one.',
        ],
      },
      {
        id: 'food-activation',
        titulo: 'Activated for Food: vehicle and documents',
        resumen:
          'To get Food orders, your account has to be activated for Food and, if you deliver by car or motorcycle, have an approved vehicle and a current license and insurance. If something is missing, the app tells you when you go online.',
        explicacion: [
          'Like the big delivery apps, every Food order is offered only to drivers activated for Food. If you deliver on foot or by bike, a verified account is enough. If you deliver by car or motorcycle, your vehicle also has to be approved and your license and insurance reviewed and current.',
          'If something is missing (an activation under review, a document pending approval, a vehicle not yet approved, or a paused account), you don’t get Food offers, so you never accept an order you couldn’t deliver. If you can’t deliver any service, when you slide to go online the app tells you exactly what’s missing and where to fix it. If you deliver other services, like Delivery, you still go online and keep getting those orders.',
          'Divoox turns this on city by city. Where it isn’t on yet, dispatch works as always.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-conectado-en.webp',
            alt: 'Home screen of the driver app while online, waiting for order offers.',
            pie: 'With everything in order, you go online and Food offers start coming in.',
          },
          {
            src: '/docs/recorrido-repartidor-verificacion-en.webp',
            alt: '“Verify your identity” screen in the driver app, under “My details and vehicle.”',
            pie: 'Your documents and vehicle are reviewed under “My details and vehicle.”',
          },
        ],
        preguntas: [
          'Why am I not getting Food orders?',
          'What do I need to deliver by car or motorcycle?',
        ],
        pasos: [
          'Open the driver app and slide “Slide to go online” all the way.',
          'If the app says something is missing, go to “Account,” then “My details and vehicle,” and complete what it asks for: your verification, your vehicle, your license, or your insurance.',
          'Once our team approves it, go online again: Food offers come in as usual.',
          'If your account is paused, write to us from Help and we’ll review it with you.',
        ],
      },
      {
        id: 'offers',
        titulo: 'Offers: see what you earn before you accept',
        resumen:
          'You see the pay, the distance, and the pickup spot. Declining never counts against you.',
        capturas: [
          {
            src: '/docs/recorrido-repartidor-oferta-en.webp',
            alt: 'New offer in the driver app: what you earn including the tip, where to pick up, where to deliver, and the distance.',
            pie: 'Before accepting you see what you earn and where you’re going.',
          },
          {
            src: '/docs/recorrido-repartidor-en-camino-en.webp',
            alt: 'Order on the way to delivery, with the green “Directions” button and how far there is left to go.',
            pie: 'On the way, “Directions” takes you to the customer’s door.',
          },
        ],
        preguntas: [
          'How do I accept a delivery?',
          'Does declining an offer lower my level?',
          'How do I mark pickup and delivery?',
        ],
        explicacion: [
          'The offer takes the whole screen, like in the big delivery apps: the guaranteed earnings big at the top (tip included, and the bonus if there is one), and below it four facts to decide at a glance: the distance to the restaurant, the total trip, the approximate minutes, and how many items it carries.',
          'You have 45 seconds and you see them counting down. While the offer is open, the phone rings loud and keeps vibrating until you accept it, decline it, or time runs out; with the app closed, the phone alert rings for almost 30 seconds. If you don’t answer, the offer goes to the next driver and counts as a decline in your acceptance rate, but it doesn’t lower your level.',
          'If you decline an offer or let it expire and no other driver is free nearby, the same offer may come back to you shortly after (about a minute), so the customer isn’t left waiting. If another driver is available, the offer goes to them and doesn’t come back to you.',
          'If you tap “Accept” twice in a row nothing bad happens: the order is already yours and you see no error.',
          'The earnings you see are the guaranteed minimum: if the customer adds a tip after delivery, you see it added under Earnings and you get a notification.',
        ],
        pasos: [
          'When there’s an order nearby, the app rings and vibrates until you answer, and shows you the offer full screen: earnings, distance to the store, total trip, minutes, and items.',
          'You have 45 seconds to accept. If it doesn’t work for you, decline or let it pass: it doesn’t lower your level.',
          'After accepting, head to the restaurant. Take a photo of the closed order and wait for the restaurant to confirm it on their screen. At the customer’s door, take the delivery photo.',
          'Tap “Directions” and pick your maps app: Google Maps, Waze or, on iPhone, Apple Maps. It opens with the address already set.',
          'The customer’s tip is 100% yours: it never tops up your pay.',
        ],
      },
      {
        id: 'ratings',
        titulo: 'My ratings: what customers see about you',
        resumen:
          'Under Account → “My ratings” you see your customer rating, your acceptance, completion, and on-time rates, and how many deliveries you have. With the big apps’ reference next to each.',
        explicacion: [
          'Customer rating: the average stars from your last 100 rated deliveries. If the customer doesn’t rate, it doesn’t count. The big apps ask for 4.2 or higher.',
          'Acceptance rate: out of the last 100 offers, how many you accepted. Letting one expire counts as a decline. No minimum: it counts toward your level.',
          'Completion rate: of the orders you accepted, how many you delivered. Dropping an order counts against you. The big apps ask for 90% or higher.',
          'On-time rate: how many deliveries arrived within the time promised to the customer. If the restaurant runs late and you arrived on time, it’s not on you.',
          'Deliveries in 30 days and lifetime: your history at a glance.',
          'Your compliments: what customers highlighted when they gave you 5 stars (“Friendly,” “Fast,” “Handled the food with care,” “Followed instructions”), most picked first. They also show in “My level.”',
          'At Divoox these numbers are your guide and count toward your level; nobody is deactivated because of them.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-calificaciones-en.webp',
            alt: '“My ratings” screen in the driver app with customer rating, acceptance rate, completion rate, on-time rate, and deliveries.',
            pie: 'Your numbers, with the market reference next to them.',
          },
        ],
        preguntas: [
          'Where do I see my rating as a driver?',
          'Does declining offers affect my rating?',
          'What is the completion rate?',
        ],
        pasos: [
          'Go to Profile and tap “My ratings”.',
          'Check each card: the big number is yours and the market reference is below.',
          'To go up: deliver what you accept, arrive on time, and take care of the delivery.',
        ],
      },
      {
        id: 'earnings-breakdown',
        titulo: 'Earnings breakdown: base pay, bonuses, and tips',
        resumen:
          'Under Earnings you see, by day, week, or month, how much was base pay, how much bonuses, and how much tips, and every order with its breakdown. A tip that arrives after delivery is added there too.',
        explicacion: [
          'At the top, the period total split into base pay, bonuses, and tips, plus the number of deliveries. Base pay never changes because of the tip: the tip is added on top.',
          'Below, every order with the restaurant, the time, and its total. Tap “See breakdown” for that order’s base, bonus, and tip.',
          '“Export as a spreadsheet (CSV)” sends the period’s deliveries (date, order, restaurant, base pay, bonuses, tips, and total) wherever you choose: your email, your notes, or your files. Use it to keep your books or give them to your accountant.',
          'If the customer tips after delivery, you get a notification and it shows as “tip after delivery” on that order and in the tips total.',
          'Further down is your wallet: available balance, payouts, and activity.',
          'Each order is shown in the local currency of its city, in the cities where Divoox operates. If you deliver in cities with different currencies, you see one total per currency: they are never added together.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-ganancias-en.webp',
            alt: 'Earnings tab in the driver app with the period total split into base pay, bonuses, and tips, and an order with its breakdown open.',
            pie: 'Every order with its base pay, bonus, and tip.',
          },
          {
            src: '/docs/driver-ganancias-planilla-en.webp',
            alt: 'Earnings in Divoox Driver: base pay, tips, and the period total, the “Export as a spreadsheet (CSV)” button, and each delivery with “See breakdown.”',
            pie: '“Export as a spreadsheet (CSV)” sends your deliveries to your email, notes, or files.',
          },
        ],
        preguntas: [
          'How is my pay per order calculated?',
          'Where do I see tips?',
          'What happens if the customer tips later?',
        ],
        pasos: [
          'Tap Earnings in the bottom bar and pick Today, Week, or Month.',
          'Tap an order and “See breakdown”.',
          'Withdraw from your wallet whenever you want.',
        ],
      },
      {
        id: 'driver-home-screen',
        titulo: 'The Divoox Driver screen: the map, the bottom sheet and the four tabs',
        resumen:
          'Divoox Driver looks like the biggest driver apps: the map fills the screen, what matters sits in a white sheet at the bottom, and everything else is one tap away in the bottom bar.',
        explicacion: [
          'Above the map you have three things: the safety shield on the left, what you earned today in the middle (one tap takes you to Earnings) and the destination-mode flag on the right, to get only offers that take you closer to where you’re headed.',
          'While something from your sign-up is still missing, “Activate your account” shows on the map, with a green bar for how far along you are and what’s left. One tap takes you to your documents.',
          'The bottom sheet shows your status: “Offline” with a gray dot, or “Online for” your services with a pulsing green dot and a moving line while we look for offers. That’s where you go online by sliding, see your services and today’s summary.',
          'When an offer comes in, a sheet opens with the service at the top (deliveries in petrol blue), the time left, what you earn in green, the distance to pickup, the trip, the minutes and the route from pickup to drop-off. You accept with one tap; “Decline” sits below.',
          'During the trip, a three-step bar shows where you are: head to pickup, pick up and drop off. At pickup, if a code is needed, “Ask your rider for their code” shows at the top with the box ready; and new messages show at the top with their red number. Arriving, starting and finishing are done by sliding, never by a stray tap.',
          'At the bottom there are four tabs: Home, Earnings (with Earnings and Wallet), Inbox (with the number of things you haven’t seen) and Account, with your documents, your details and vehicle, your deliveries, your shifts, your regular riders, safety, help, language and sign out.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-driver-rediseno-inicio-en.webp',
            alt: 'Divoox Driver home with the full map, the shield, today’s earnings, the destination flag, the “Activate your account” bar and the white sheet at the bottom.',
            pie: 'The full map, with what matters in the bottom sheet.',
          },
          {
            src: '/docs/recorrido-driver-rediseno-conectado-en.webp',
            alt: 'Divoox Driver online: green dot, the line looking for offers and the connected service card.',
            pie: 'Online: the green dot pulses while we look for offers.',
          },
          {
            src: '/docs/recorrido-driver-rediseno-oferta-en.webp',
            alt: 'Ride offer in Divoox Driver with the service label, the time left, earnings in green, three numbers and the route.',
            pie: 'The offer: what you earn first, and the whole route.',
          },
          {
            src: '/docs/recorrido-driver-rediseno-recoger-en.webp',
            alt: 'Trip in progress in Divoox Driver with the three-step bar and the “Go pick up” title.',
            pie: 'The three-step bar tells you which part of the trip you’re on.',
          },
          {
            src: '/docs/recorrido-driver-codigo-a-la-vista-en.webp',
            alt: 'Divoox Driver at pickup: the large “Ask your rider for their code” notice with the four-digit box at the top, visible with the keyboard open.',
            pie: 'At pickup, the code is asked at the top, no scrolling.',
          },
          {
            src: '/docs/recorrido-driver-chat-sin-leer-en.webp',
            alt: 'Trip in Divoox Driver with the messages card at the top: the rider’s latest message and a red number with the ones you haven’t read.',
            pie: 'New messages show at the top, with their red number.',
          },
          {
            src: '/docs/recorrido-driver-rediseno-cuenta-en.webp',
            alt: 'Divoox Driver Account tab with the name, level and rows for documents, details and vehicle, deliveries, shifts, safety, help and language.',
            pie: 'Everything about your account, one or two taps away.',
          },
        ],
        preguntas: [
          'Where is the menu in Divoox Driver?',
          'Where do I see what I earned today?',
          'How do I change the language in Divoox Driver?',
        ],
        pasos: [
          'Open Divoox Driver: home is the map with the bottom sheet.',
          'Slide to go online and wait for the offer in the sheet.',
          'Use the bottom bar to go to Earnings, Inbox or Account.',
        ],
      },
      {
        id: 'alerts-and-pause',
        titulo: 'The bell and pause: your notifications and when not to receive offers',
        resumen:
          'The bell shows your real notifications from the last seven days: order ready, cancellations, address changes, tips, check-in photo. And with “Pause offers” you stay online without receiving offers.',
        explicacion: [
          'Notifications that reach your phone and stay in the bell: the restaurant finished your order (“Order ready for pickup”), the restaurant or the customer canceled (you’re free for the next one), the customer changed the delivery address (with the new address), support approved your delivery without GPS, a tip that came after delivery, offers that expired on you today, and a pending check-in photo.',
          'Everything that came to your phone also stays there, with its time: each offer, a regular rider’s (“Regular rider: name”), messages, a canceled ride, your top-up, and your documents. So even if you missed it at the moment, you’ll find it there.',
          'Notifications arrive in the language you have in the app: switch to English and they switch too. The red dot on the bell means there are notifications you haven’t seen: opening the bell clears it, on your other devices too, and it only comes back with a new notification.',
          'Pause: when you’re online with no order, “Pause offers” keeps you online (our team sees you) but sends no offers, for example to eat or get gas. Sliding “Slide to resume offers” puts you back in line. Going online again clears the pause.',
          'If you go online outside our coverage area, the app tells you: you’re online, but no offers arrive there.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-avisos-en.webp',
            alt: '“Your notifications” screen in the driver app with an order ready for pickup and other recent notifications.',
            pie: 'Everything that happened with your orders, in one place.',
          },
        ],
        preguntas: [
          'How do I stop receiving offers without going offline?',
          'Do I get notified if the restaurant cancels?',
          'What’s in the bell of the driver app?',
        ],
        pasos: [
          'Tap “Inbox” in the bottom bar to see your notifications: the number goes back to zero when you open it.',
          'On the home screen, online with no order, tap “Pause offers” when you need a break.',
          'Slide “Slide to resume offers” all the way to receive again.',
        ],
      },
      {
        id: 'arrived-not-ready-and-help',
        titulo:
          '“Slide when you reach the restaurant”, “order isn’t ready”, and help with the order',
        resumen:
          'The active order has three new buttons: to say you arrived at the restaurant, to record that the order isn’t ready, and to get help with clear reasons or call emergency services.',
        explicacion: [
          '“Slide when you reach the restaurant”: confirms your arrival with your position. It works within 200 meters of the store; if you’re farther, the app tells you how many meters. GPS also marks the arrival on its own, but with the bar it’s recorded right away and the restaurant knows you’re there.',
          '“Order isn’t ready”: if you arrived and the restaurant hasn’t finished, tap it. The restaurant gets a notification and it goes on the order’s record: that wait doesn’t count against you.',
          '“Help with this order”: pick the reason (the restaurant is closed, the order is wrong or incomplete, I can’t find the address, I had an accident or a vehicle problem, something else), add details if you want, and your conversation with support opens with the order attached.',
          'Emergency: calls 911 from the app and Divoox is notified.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-llegue-en.webp',
            alt: 'Active order in the driver app with the “Slide when you reach the restaurant” bar, the “Help with this order” button and the item list.',
            pie: 'You arrived: tap it and the restaurant knows.',
          },
        ],
        preguntas: [
          'How do I say I arrived at the restaurant?',
          'What do I do if the order isn’t ready?',
          'How do I get help during a delivery?',
        ],
        pasos: [
          'When you get to the restaurant, slide the bar “Slide when you reach the restaurant”.',
          'If it isn’t ready, tap “Order isn’t ready”.',
          'For any problem, tap “Help with this order” and pick the reason.',
        ],
      },
      {
        id: 'levels',
        titulo: 'Levels: Bronze, Silver, Gold, and Diamond',
        resumen:
          'Higher levels see bigger orders first. You level up with deliveries and good ratings.',
        capturas: [
          {
            src: '/docs/recorrido-repartidor-nivel-en.webp',
            alt: '“Your level” card in the driver app with the level, points, how many points to the next level, and the progress bar in green.',
            pie: 'Your level on the home screen, with the green progress bar.',
          },
        ],
        preguntas: ['How do I level up?', 'What are levels for?'],
        pasos: [
          'Every completed ride or delivery earns points: one point for every US$0.10 Divoox earns on it, whoever pays it (you from your balance, or the passenger through the service fee). You see them on your level as soon as you finish.',
          'Rides you request yourself, and rides with an approved refund claim, don’t count.',
          'If a customer rates you low because of the restaurant (late food, missing items), that rating doesn’t count.',
          'At equal distance, the order is offered first to the higher-level driver.',
          'On the home screen, the “Your level” card shows your points, how far you are from the next level, and a green bar with your progress.',
        ],
      },
      {
        id: 'wallet',
        titulo: 'Your wallet: what you earn and how you cash out',
        resumen:
          'Like a banking app: your balance, earnings, tips, and every movement with its order. Cash out to your bank whenever you want.',
        explicacion: [
          'Every delivery adds two movements: the delivery pay and the tip, which is 100% yours and never used to top up your pay. Everything is logged with the date and order number, so you can check it anytime.',
          'At the top you see what’s available to withdraw and, below, what you earned, your tips, and what you withdrew this month. You enter your bank details in Stripe, our payment processor: Divoox never sees them.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-billetera-en.webp',
            alt: 'Wallet in the Divoox driver app with the available balance, earnings, tips, and withdrawals for the month, and each delivery and tip with its order.',
            pie: 'Your wallet: what you have, what you earned this month, and every transaction.',
          },
          {
            src: '/docs/recorrido-repartidor-retiro-en.webp',
            alt: 'Driver wallet after cashing out: “Cash-out on its way to your bank,” the balance at zero, and the withdrawal in the activity.',
            pie: 'Cash out everything with one tap and the money heads to your bank.',
          },
        ],
        preguntas: ['How do I cash out my earnings?', 'Do I keep the whole tip?'],
        pasos: [
          'Tap “Earnings” in the bottom bar and choose “Wallet,” or tap “See my wallet” on the home screen.',
          'The first time, tap “Connect my bank account” and fill in your details in Stripe. You only do this once.',
          'Cash out whenever you want, from one dollar. The money reaches your bank through Stripe.',
          'If a movement doesn’t look right, tap “I have a problem” and a real person will answer.',
        ],
      },
    ],
  },
  {
    id: 'trust',
    titulo: 'How we look after every order',
    icono: 'listo',
    guias: [
      {
        id: 'talk-to-support',
        titulo: 'Talk to our support team',
        resumen:
          'Write to us through the chat on divoox.com, the chat in Divoox Driver or by email. It is the same conversation on every channel, Camila Campos from the support team replies, and a person on the team does whenever you ask.',
        explicacion: [
          'Camila Campos, from the Divoox support team, helps you sign up, send your documents, understand your balance and the commission, get your starter gift when it applies, and check what your account still needs to be activated.',
          'In the chat on the website you write right away. Below the box, a line tells you how we process your messages, with the privacy link and “I’d rather talk to a person”: if you tap it, your message goes to the team and a person replies, right here. In Divoox Driver, the permission you gave on the “We verify your documents in seconds” screen applies; change it anytime under Profile.',
          'If you ask whether she is a person, she always tells you the truth. And if you would rather talk to someone on the team, write “talk to a person”: she opens a case and a person on the team replies in the same conversation.',
          'There is one conversation per person. If you start by email and continue in the app chat, Camila already knows what you talked about. On the web, without signing in, you can link the chat to your email with a six-digit code.',
          'To look at your account, Camila needs to know it is yours: open the chat from Divoox Driver with your account, or write from the email you signed up with. She never asks for your password.',
          'Whatever she cannot answer, she writes down and passes to the team. Every week the team reviews those questions and approves the new answers: Camila only uses what the team approved.',
          'If you are a Zone Manager, your team’s link and QR code are in Divoox Driver, “My team.” Camila sends you the plan to sign up your people and tells you every time someone signs up and every time someone is approved, with how many you have.',
          'If something in the app or on the site is broken (it won’t load, it closes, it won’t let you pay, or you can’t see something that should be there), tell Camila in your own words, the way you would tell a person. There is no form: Camila reads what you write and only asks for what is missing, one thing at a time.',
          'You can add a screenshot. Tap “Attach screenshot” and choose “Upload from files” or “Take photo.” The screenshot stays next to your message, as a small image with an X to remove it, and it is sent when you tap Send, together with what you write. Before attaching it, cover any password or card number.',
          'To report it, Camila gathers four things: what happened, where it happened, your name, and an email or phone number to notify you. If you give her several in one message, she notes them all and does not ask again. If you signed in with your account, she already has your name and your contact. If you would rather not give your name or a contact, tell her: the report is filed anyway.',
          'When she is done, Camila tells you what she understood, gives you your case number (it starts with F-) and tells you how she will notify you. When the team fixes it, the notice goes to that contact and stays written in your chat.',
          'Camila remembers you: if you come back from the same device or with your account, she does not ask for your name or contact again, and if you ask “how is my case going?” she tells you where it stands.',
          'Your screenshots are private: the Divoox team sees them and our assistant reads them too, to understand the problem, unless you chose to be helped by a person (in the app, only if you gave your permission). They’re deleted automatically after 90 days and when you delete your account.',
        ],
        capturas: [
          {
            src: '/docs/camila-web-chat-en.webp',
            alt: 'The Divoox website with the support chat open at the bottom right: Camila’s answer, a message from the Support Team and the notice “A person on our team will reply to you here.”',
            pie: 'On divoox.com, the chat opens at the bottom right and keeps the same conversation.',
          },
          {
            src: '/docs/camila-web-chat-movil-en.webp',
            alt: 'The website support chat on a phone, full screen, with a message from the Divoox Support Team.',
            pie: 'On your phone, the chat fills the whole screen.',
          },
          {
            src: '/docs/camila-driver-ayuda-en.webp',
            alt: 'The Help screen in Divoox Driver with “Talk to support,” “My cases and reports” and “Docs guides.”',
            pie: 'In Divoox Driver, open the menu and tap “Help.”',
          },
          {
            src: '/docs/camila-permiso-web-en.webp',
            alt: 'The web support chat ready to write, with the privacy line and “I’d rather talk to a person” below the box.',
            pie: 'On the website you write right away; the line below explains how we process your messages.',
          },
          {
            src: '/docs/camila-permiso-driver-en.webp',
            alt: 'The “Talk to support” chat in Divoox Driver with the same permission notice and its two buttons.',
            pie: 'In Divoox Driver the notice is the same. You can change your answer later under Account → “My details and vehicle.”',
          },
          {
            src: '/docs/camila-driver-chat-en.webp',
            alt: 'The “Talk to support” chat in Divoox Driver with a question about the balance and the answer from Camila Campos of the Support Team.',
            pie: 'Write your question and Camila answers on the same screen.',
          },
          {
            src: '/docs/camila-web-adjuntar-en.webp',
            alt: 'The support chat on the website showing “Attach your screenshot”: the “Upload from files” and “Take photo” buttons, and the notice to cover passwords and cards.',
            pie: 'Tap “Attach screenshot” and choose the image or take the photo.',
          },
          {
            src: '/docs/camila-web-adjuntada-en.webp',
            alt: 'The support chat on the website with the screenshot attached: a small image with its X, the text “Screenshot ready. It’s sent with your message.” and the message typed in the box, before sending.',
            pie: 'The screenshot stays next to your message and is sent when you tap Send.',
          },
          {
            src: '/docs/camila-web-reporte-en.webp',
            alt: 'The support chat on the website with a finished report: Camila noted the email, asked only where it happened and the name, and closed with what she understood, the case number and how she will notify.',
            pie: 'Camila asks only for what is missing and closes with your case number.',
          },
          {
            src: '/docs/camila-driver-captura-en.webp',
            alt: 'The “Talk to support” chat in Divoox Driver with a screenshot attached to the message: the small image with its X and the text typed, before sending.',
            pie: 'It works the same in Divoox Driver: attach, write and send.',
          },
          {
            src: '/docs/camila-driver-reporte-en.webp',
            alt: 'The “Talk to support” chat in Divoox Driver with the finished report: the message with its screenshot and Camila’s reply with the case number.',
            pie: 'With your account, Camila already knows your name and how to notify you.',
          },
        ],
        preguntas: [
          'How do I contact Divoox support?',
          'Is Camila a person?',
          'How do I talk to a person on the team?',
          'How do I sign up my team of drivers?',
          'How do I report a problem with the app?',
          'What happens to the screenshot I send?',
        ],
        pasos: [
          'In the Divoox Driver app, open the menu and tap “Help,” “Talk to support.” On the web, tap “Talk to our support team” at the bottom right.',
          'Write your question the way you would ask a person.',
          'If you want to talk to someone on the team, write “talk to a person.”',
          'By email, reply to any email from Camila: it continues the same conversation and she answers right there.',
          'If a reply from Camila doesn’t seem right, tap “Report reply” under it: our team reviews it.',
          'If something is broken, tell Camila in your own words. If you have a screenshot, tap “Attach screenshot,” choose the image or take the photo, and send it together with your message.',
          'Answer what Camila asks: she only asks for what is missing. At the end she gives you your case number and tells you how she will notify you.',
        ],
      },
      {
        id: 'support-by-email',
        titulo: 'Write to us by email: we answer right there',
        resumen:
          'Reply to any Divoox support email, or write to us by email, and Camila Campos answers in that same thread. It is the same conversation as your chat.',
        explicacion: [
          'Email works just like the chat. If you reply to an email from Camila Campos, from the support team, your message lands in your conversation and the answer comes back by email, in the same thread, with the same subject.',
          'By email the answer is more complete than in the chat: it explains what is happening, gives you every numbered step and, when there is a Docs guide for your question, includes the “See the guide with screenshots” button.',
          'It is one conversation per person. What you wrote by email shows up in your chat in the app and on the web, and Camila remembers what you discussed in the chat when you write by email.',
          'If you would rather be helped by a person on the team, say so in the email (“I want to talk to a person”). Their reply also reaches you by email, in the same thread, signed with their name.',
          'You can attach an image, for example a screenshot of an error. Camila reads it just as in the chat and, if it is an app issue, reports it to the technical team with your case number.',
          'To protect your account, Camila only looks at an account’s data when the email comes from that account’s confirmed address. If you write from another address, she helps with everything else, but does not look at or share anything about the account. She never asks for your password by email.',
          'Automatic replies (for example, “out of office” messages) do not get an answer.',
        ],
        capturas: [
          {
            src: '/docs/camila-correo-respuesta-en.webp',
            alt: 'A reply email from Camila Campos, Divoox Support Team: the greeting, the numbered steps to top up the balance, the “See the guide with screenshots” button, the signature and the line “You can reply to this email and we will answer you right here.”',
            pie: 'By email, Camila answers in full: the steps, the guide and the invitation to reply.',
          },
          {
            src: '/docs/camila-correo-bienvenida-en.webp',
            alt: 'The Divoox Driver welcome email with the steps to start, Camila Campos’s signature and, at the end, the line “You can reply to this email and we will answer you right here.”',
            pie: 'The welcome email already says it: you can reply and the conversation continues there.',
          },
        ],
        preguntas: [
          'Can I reply to an email from Divoox?',
          'How do I write to support by email?',
          'Are email and chat the same conversation?',
          'Can I send a screenshot by email?',
          'Why didn’t Camila give me my account details by email?',
        ],
        pasos: [
          'Open any Divoox support email (for example, your welcome email) and tap “Reply.”',
          'Write your question the way you would ask a person. Attach a screenshot if you like.',
          'Send it. The answer arrives in the same email thread, usually within a few minutes.',
          'If you need to continue, reply to that email again: the conversation carries on there.',
          'So Camila can check your account, write from the email you signed up with and already confirmed.',
          'If you would rather have a person on the team, write “I want to talk to a person” in the email.',
        ],
      },
      {
        id: 'complete-details-with-camila',
        titulo: 'Complete your details and send your documents with Camila',
        resumen:
          'Write “I want to complete my details” to Camila and she asks for what your account is missing, one question at a time, and saves it to your profile. On WhatsApp you can also send her the photos of your ID and your vehicle, and apply to be a Zone Manager.',
        explicacion: [
          'Camila Campos, from the support team, asks for one detail per message: the city you will work in, whether it is a motorcycle or a car, the make, model, color, year and license plate (and, in the United States, the state that issued the plate). She checks each answer with the same rules as the app and asks again if something does not fit.',
          'When you finish, she tells you what was saved to your profile and what you still need before you can work.',
          'On WhatsApp, write “I want to send my documents.” Camila asks for one photo at a time: the front and back of your ID and, if you already added your vehicle, a photo of the front with the plate visible and a close-up of the plate.',
          'Each photo goes into your verification and the team reviews it just as if you had uploaded it in Divoox Driver. The photo of your face is taken live in the app.',
          'Want to be a Zone Manager? Write “I want to become a Zone Manager.” Camila asks the application questions one by one and, at the end, asks you to accept the Terms and the Privacy Policy. Divoox Management reviews it and contacts you by phone or email.',
          'Camila only saves details to the account you are writing from: your app session, or your account’s phone number on WhatsApp. Your email and phone number are never changed in a conversation: you change them inside the app, with the verification code.',
          'Write “cancel” anytime: what you already told her stays saved and you can continue later.',
        ],
        capturas: [
          {
            src: '/docs/camila-ficha-una-pregunta-en.webp',
            alt: 'The “Divoox Support” chat in Divoox Driver: Camila asks whether it is a motorcycle or a car, then the make, then the model, one question per message.',
            pie: 'Camila asks for one detail per message. The details in the image are examples.',
          },
          {
            src: '/docs/camila-ficha-guardado-en.webp',
            alt: 'The “Divoox Support” chat in Divoox Driver with Camila’s summary: “Done. Saved:”, the vehicle with its plate, and “You still need:” with the list of what is pending.',
            pie: 'When you finish: what was saved and what you still need. The plate in the image is an example.',
          },
          {
            src: '/docs/camila-ficha-gerente-en.webp',
            alt: 'The “Divoox Support” chat in Divoox Driver: the person writes “I want to become a Zone Manager” and Camila starts the application with the first question.',
            pie: 'The Zone Manager application, also one question at a time.',
          },
        ],
        preguntas: [
          'Can I complete my details on WhatsApp?',
          'How do I send my ID on WhatsApp?',
          'How do I apply to be a Zone Manager on WhatsApp?',
          'Can Camila change my email or phone number?',
        ],
        pasos: [
          'In Divoox Driver, open Account → “Help” → “Talk to support,” or message Divoox on WhatsApp from your account’s phone. Type your question in a message: we do not listen to voice messages on WhatsApp.',
          'Write “I want to complete my details.”',
          'Answer each question. Camila tells you what was saved and what you still need.',
          'On WhatsApp, write “I want to send my documents” and send each photo when Camila asks for it.',
        ],
      },
      {
        id: 'no-signal-delivery',
        titulo: 'If you lose signal when delivering',
        resumen:
          'The delivery photo (or “Slide: handed to the customer”) is saved on your phone and sent on its own when the signal is back. Don’t redo it.',
        explicacion: [
          'In a basement, an elevator, or an area with no coverage, the delivery photo may not go through. The app doesn’t lose it: it saves it on your phone and shows “Pending confirmation.”',
          'When the signal is back, the app sends it on its own, in the background, and tells you “Delivery sent: it’s now confirmed.” No need to retake the photo or tap anything.',
          'If the server rejects it (for example, because your arrival wasn’t confirmed yet), the app shows you the reason so you can sort it out.',
          'The same goes for “Slide: handed to the customer”: it’s saved and confirmed once the signal is back.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-sin-senal-en.webp',
            alt: 'Driver app with the “Pending confirmation: 1” card and the notice that the delivery was saved on the phone and will be sent on its own when the signal is back.',
            pie: 'With no signal, the delivery is saved and sent on its own.',
          },
        ],
        preguntas: [
          'What happens if I have no signal when I deliver?',
          'Do I have to retake the photo if it failed because of the connection?',
        ],
        pasos: [
          'Take the delivery photo as usual.',
          'If there’s no signal, you’ll see “Pending confirmation.” Carry on with your day.',
          'When the signal is back, the app sends it on its own and lets you know.',
        ],
      },
      {
        id: 'year-summary',
        titulo: 'Your year: deliveries, miles and earnings by month',
        resumen:
          'In Earnings you see your year month by month: how many deliveries you made, the estimated distance and what you earned, and you can share it with your accountant as a file.',
        explicacion: [
          'Below your earnings you’ll find “Your year”: each month with its deliveries, miles and what you earned (base pay, bonuses and tips).',
          'The distance is an estimate: from the restaurant to the customer’s address, in a straight line. It doesn’t include the drive to the restaurant. For taxes, keep your own mileage log too.',
          '“Share with my accountant” builds a CSV file that opens in Excel or Google Sheets.',
        ],
        capturas: [
          {
            src: '/docs/repartidor-tu-ano-en.webp',
            alt: '“Your year” in Divoox Driver Earnings: deliveries, miles and earnings by month.',
            pie: 'Your year, month by month, ready for your accountant.',
          },
        ],
        preguntas: ['Where do I see what I earned this year?', 'How do I get my miles for taxes?'],
        pasos: [
          'Open the Earnings tab.',
          'Scroll down to “Your year”.',
          'Tap “Share with my accountant” and choose how to send it.',
        ],
      },
      {
        id: 'driver-shifts',
        titulo: 'Shifts: book your hours',
        resumen:
          'Book your hours up to 7 days ahead. During your shift, while online, offers reach you before drivers without a shift.',
        explicacion: [
          'In the app menu, tap “My shifts”. Pick the day, the start time (on the hour or half hour) and the length: 1 to 8 hours from the app.',
          'During your shift, while online, when two drivers are the same distance from the restaurant, the offer goes first to the one with a shift.',
          'Go online within the first half hour of your shift. Otherwise the shift is marked as missed and opens up for others.',
          'You can cancel a booked shift until it starts. Shifts are optional: you can also go online whenever you want.',
        ],
        capturas: [
          {
            src: '/docs/driver-turnos-en.webp',
            alt: 'The “My shifts” screen in Divoox Driver, to book a shift by picking the day, the start time, and how long it lasts.',
            pie: 'In “My shifts” you pick the day, the time, and how long.',
          },
        ],
        preguntas: [
          'How do I book a shift?',
          'What do I get from having a shift?',
          'What happens if I don’t go online on time?',
        ],
        pasos: [
          'Open the menu and tap “My shifts”.',
          'Pick the day, start time and length, and tap “Book”.',
          'Go online when your shift starts.',
        ],
      },
      {
        id: 'earn-by-time',
        titulo: 'Earn by Time: get paid per active hour instead of per offer',
        resumen:
          'When Divoox turns it on in your area, you choose before going online whether to earn per offer or by time: a guaranteed minimum for each active hour.',
        explicacion: [
          'There are two ways to earn. Per offer: you see what each order pays before accepting it. By time: you’re guaranteed an amount per active hour, from accepting an order until you deliver it, plus a per-mile amount if Divoox includes one.',
          'If the offer pays more than the guarantee, you get the offer: by-time pay is a floor, never a ceiling. Tips and Peak Pay are added on top, in full.',
          'You choose it on the Divoox Driver home screen, under “How do you want to earn today?”, before going online. While you’re online it can’t be changed; go offline to change it.',
          'When Earn by Time isn’t available in your area, that card doesn’t show and you earn per offer, as usual.',
        ],
        capturas: [
          {
            src: '/docs/driver-ganar-por-tiempo-elegido-en.webp',
            alt: 'The “How do you want to earn today?” card on the Divoox Driver home screen, with “Per offer” selected.',
            pie: 'Before going online you choose how to earn.',
          },
          {
            src: '/docs/driver-ganar-por-tiempo-elegido-en.webp',
            alt: 'The same card with “By time” selected and the guaranteed amount per active hour.',
            pie: 'With “By time” you see your guaranteed amount per active hour.',
          },
        ],
        preguntas: [
          'What is Earn by Time?',
          'How do I switch between earning per offer and by time?',
          'Are tips counted separately?',
        ],
        pasos: [
          'Open Divoox Driver without going online.',
          'Under “How do you want to earn today?”, tap “Per offer” or “By time.”',
          'Go online. When you deliver, your pay is calculated with the mode you chose.',
        ],
      },
      {
        id: 'busy-areas',
        titulo: 'Busy areas: where to head for more orders',
        resumen:
          'The Driver app map highlights in red the areas of your city with the most orders in the last hour, so you know where the work is, just like the big delivery apps.',
        explicacion: [
          'On the Driver app home screen, the map shows translucent red circles over the areas with the most orders in the last hour. The deeper the red, the more orders.',
          'On the web version of the app, the map opens when you tap “See on the map.” When there are busy areas, the “Busy areas right now” legend shows above the map.',
          'The map refreshes on its own every minute. An area with a single order isn’t shown: only areas with real activity are highlighted.',
          'Areas are based on restaurant locations, never customer locations. No names, addresses, or specific orders are shown.',
          'Being in a highlighted area doesn’t guarantee offers: it’s a guide to where demand is right now. Offers still come by distance, shifts, and level.',
          'Peak Pay: when Divoox turns it on, the busiest areas show on the map how much is added to each order (for example, “+$2.00 per order”). An offer from that area says “Includes Peak Pay” with the amount, and you’re paid on delivery along with the rest. There’s a daily budget: once it runs out, the amount stops showing.',
        ],
        capturas: [
          {
            src: '/docs/driver-zonas-mapa-en.webp',
            alt: 'The Divoox Driver home screen with your city’s map and a busy area highlighted with a red circle.',
            pie: 'The red circle marks the area with the most orders in the last hour.',
          },
          {
            src: '/docs/driver-zonas-detalle-en.webp',
            alt: 'A highlighted area on the Divoox Driver map with the label showing how many orders it had in the last hour.',
            pie: 'Tap the area to see how many orders it had in the last hour.',
          },
          {
            src: '/docs/driver-zonas-pico-en.webp',
            alt: 'A highlighted area on the Divoox Driver map with the Peak Pay amount on top: plus two dollars per order.',
            pie: 'With Peak Pay on, the extra amount per order shows right on the area.',
          },
        ],
        preguntas: [
          'Where are the most orders right now on Divoox?',
          'What are the red circles on the map?',
          'Does the map show where customers live?',
        ],
        pasos: [
          'Open the Driver app and allow location access.',
          'Check the home map: red circles are the busiest areas.',
          'For more offers, head toward a highlighted area and go online.',
        ],
      },
      {
        id: 'top-driver',
        titulo: 'Top driver',
        resumen:
          'Meet all five requirements and you’re a top driver: at the same distance, offers reach you first.',
        explicacion: [
          'The requirements are: a customer rating of 4.7 or higher, 70% or higher acceptance, 95% or more completed orders, 100 deliveries in the last 30 days and 200 deliveries in total.',
          'Under “Ratings” you see each requirement with your number and the goal; the ones you meet show in green.',
          'We check it every time you go online or open your ratings. If you stop meeting one, you stop being a top driver until you get it back; nobody is deactivated for this.',
          'If you also have a booked shift, the shift comes first.',
        ],
        capturas: [
          {
            src: '/docs/driver-calificaciones-en.webp',
            alt: 'The “My ratings” screen in Divoox Driver with customer rating, acceptance, completion, and on-time rate.',
            pie: '“My ratings” shows each number with its benchmark.',
          },
          {
            src: '/docs/driver-destacado-en.webp',
            alt: 'The “Top driver” section in Divoox Driver, with the five requirements and how close the driver is on each one.',
            pie: 'The requirements you already meet show in green.',
          },
        ],
        preguntas: ['How do I become a top driver?', 'What do I get as a top driver?'],
        pasos: [
          'Open “Ratings” in the app.',
          'See which requirements you’re missing.',
          'Meet all five and you’re a top driver.',
        ],
      },
      {
        id: 'rate-customer',
        titulo: 'Rate the customer',
        resumen:
          'After delivering, you can rate the customer with stars and, if something went wrong, say what happened.',
        explicacion: [
          'Under “Account” → “My deliveries” you see today’s deliveries you haven’t rated yet. Tap the stars and, if it’s 3 or fewer, pick what happened: didn’t come out, wrong address, rude or made you wait.',
          'It’s optional. Only our support team sees it, to look after drivers; the customer doesn’t see your rating and nobody is blocked over one rating.',
          'Each delivery can be rated once, on the same day.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-driver-calificar-cliente-en.webp',
            alt: 'The Orders tab in Divoox Driver with “Rate today’s customers”: the first name and the order number, with the stars to rate.',
            pie: 'In “My deliveries” you can rate the people who received today’s deliveries, if you want.',
          },
        ],
        preguntas: ['Can I rate a customer?', 'Does the customer see my rating?'],
        pasos: [
          'Tap “Account” at the bottom and open “My deliveries”.',
          'Tap the stars for the delivery.',
          'If needed, pick what happened and send.',
        ],
      },
      {
        id: 'driver-safety',
        titulo: 'Driver safety',
        resumen:
          'Emergency button, share your trip with someone you trust and report an incident, all from “Safety”.',
        explicacion: [
          'In the app menu, tap “Safety”.',
          'Emergency: instantly alerts our team with your location and shows the button to call your country’s emergency number.',
          'Share my trip: send a link to someone you trust. They see your first name and where you are, without an account, for 12 hours.',
          'Report an incident: an accident, harassment, a robbery or a loose animal. Tell us what happened and our team will contact you.',
          'I’m deaf or hard of hearing: when you turn it on, the customer and the restaurant of each order see that they should text you in the chat instead of calling, and offers vibrate longer and more times. Only you can turn it on or off.',
        ],
        capturas: [
          {
            src: '/docs/driver-seguridad-en.webp',
            alt: 'The “Safety” screen in Divoox Driver with the emergency button, share my trip, and report an incident.',
            pie: 'From “Safety” you get help, share your trip, or report an incident.',
          },
          {
            src: '/docs/driver-seguridad-auditiva-en.webp',
            alt: 'Safety in Divoox Driver: the emergency button and the “I’m deaf or hard of hearing” switch, with what changes when you turn it on.',
            pie: 'Turn it on and customers and restaurants will know to text you in the chat.',
          },
        ],
        preguntas: ['What do I do in an emergency while delivering?', 'How do I share where I am?'],
        pasos: ['Open the menu and tap “Safety”.', 'Choose: emergency, share or report.'],
      },
      {
        id: 'driver-level',
        titulo: 'Your Divoox level: how it’s calculated and how to move up',
        resumen:
          'A score from 0 to 100 made of five parts. Depending on your score you’re Starter, Silver, Gold or Diamond, and higher levels get nearby offers first and can earn rewards.',
        explicacion: [
          'On the app’s home screen you see your level and your score, for example “Gold · 81.2 out of 100”, and how many points you need for the next one.',
          'The score comes from your latest deliveries, in five parts: completed deliveries (up to 30 points), on time (25), problem-free orders (20), customer rating (15) and offers accepted (10). Under your level, “How your score is built” shows what each part adds.',
          'What isn’t your fault doesn’t bring you down: ratings caused by restaurant delays, no-show customers with proof and excused offers don’t count. If you’re new, your score starts in the middle and gets sharper with your deliveries.',
          'You move up as soon as you reach the score. To move down you have to stay below it for several days in a row: one bad day won’t take your level away.',
          'Rewards: when you complete a number of deliveries that count, you earn a reward that is a share of what those deliveries left to Divoox. It’s paid to your wallet a few days later, once there are no claims.',
          'Something wasn’t your fault? In “My level” you pick the delivery, tell us what happened and our team reviews it. If you’re right, that delivery stops counting.',
        ],
        capturas: [
          {
            src: '/docs/driver-nivel-en.webp',
            alt: 'Divoox driver app showing “Your level: Gold · 77.6 out of 100”, what’s left for Diamond and the five parts of the score.',
            pie: 'Your level, what you need next and how your score is built.',
          },
        ],
        preguntas: [
          'How is my driver level calculated?',
          'What if a customer rates me badly because of the restaurant?',
          'How do I earn a reward?',
        ],
        pasos: [
          'Open the driver app: your level is on the home screen.',
          'Read “How your score is built” to see which part you can improve.',
          'If a delivery wasn’t your fault, ask for a review right there.',
        ],
      },
      {
        id: 'open-offer-bonus',
        titulo: 'Bonus for taking an order others passed on',
        resumen:
          'If three drivers decline or let an order expire, it’s offered to everyone at once with 1 dollar extra. Whoever delivers it gets it.',
        explicacion: [
          'Normally each order is offered to one driver at a time, the closest one, with 45 seconds to accept. Declining doesn’t count against you.',
          'If three drivers pass on it, the order becomes an “open offer”: every available driver in the area sees it at the same time, with a 1-dollar bonus paid by Divoox. The offer card says “Includes a bonus of $1.”',
          'The first to accept takes it; it disappears from everyone else’s screen. The bonus is added to your earnings when you deliver.',
          'Also, if an order goes 5 minutes without a driver, our team gets an alert to help sort it out.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-oferta-bono-en.webp',
            alt: 'Offer in the driver app showing the earnings and the green line “Includes a bonus of $1.00 for taking an order others passed on.”',
            pie: 'The open offer shows the bonus before you accept.',
          },
        ],
        preguntas: [
          'Why does an offer include a bonus?',
          'What happens if nobody accepts an order?',
        ],
        pasos: [
          'Check the offer: if it says “Includes a bonus,” you earn 1 dollar more.',
          'Accept before the others: the first one takes it.',
          'Deliver as usual; the bonus comes with your pay.',
        ],
      },
      {
        id: 'call-customer-masked',
        titulo: 'Call the customer without seeing their number (or showing yours)',
        resumen:
          'On the way, tap “Call the customer (masked number)”: we call you and connect you with the customer. You both see Divoox’s number.',
        explicacion: [
          'If you can’t find the address or the customer isn’t answering the chat, tap “Call the customer (masked number).” Divoox calls your phone and, when you answer, dials the customer. They see Divoox’s number, not yours, and you don’t see theirs.',
          'For that, your account needs your mobile number (it’s under “My details”). If the customer has no mobile number on file, the app tells you and leaves you the chat.',
          'The customer can call you the same way. Every call is noted on the order in case of a claim.',
          'The customer also gets their alerts automatically: “arriving in 5 minutes,” “come out to meet your driver” (hand delivery) and “at your door,” by SMS as well.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-llamar-en.webp',
            alt: 'Driver app on the way with the “Call the customer (masked number)” button and the notice “We’re calling you now. Answer and we’ll connect you with the customer.”',
            pie: 'Divoox calls you and connects you: nobody sees the other’s number.',
          },
        ],
        preguntas: [
          'How do I call the customer if I can’t find them?',
          'Does the customer see my phone number?',
        ],
        pasos: [
          'On the way, tap “Call the customer (masked number).”',
          'Answer Divoox’s call: it connects you with the customer.',
          'If they have no mobile number, message them through the order chat.',
        ],
      },
      {
        id: 'payout-failed',
        titulo: 'If a payout to your bank fails',
        resumen:
          'If the bank rejects a deposit, we let you know in the app and by email, and the money stays in your Divoox balance. Check your bank details under “Wallet” and withdraw again.',
        explicacion: [
          'When you withdraw your balance, the money goes out to your bank account. Sometimes the bank rejects it: closed account, mistyped number, name mismatch.',
          'If that happens, you get a phone notification and an email with the reason. The money isn’t lost: it goes back to your Divoox balance.',
          'Open “Wallet,” check or fix your bank account details and withdraw again.',
          'Our team gets the alert too and checks every day that all the money adds up: sales, charges, refunds and payouts.',
        ],
        capturas: [
          {
            src: '/docs/driver-billetera-en.webp',
            alt: 'The Divoox Driver wallet with earnings, the amount available to withdraw, and the button to connect a bank account.',
            pie: 'Your wallet shows what you can withdraw and lets you connect or change your bank account.',
          },
        ],
        preguntas: [
          'Why didn’t my withdrawal arrive?',
          'What do I do if the bank rejected my payout?',
        ],
        pasos: [
          'Read the notice: it says why it was rejected.',
          'Open “Wallet” and fix your account details.',
          'Tap “Withdraw” again.',
        ],
      },
      {
        id: 'background-check-and-identity',
        titulo: 'Background check with Checkr and the identity check photo',
        resumen:
          'Like the big platforms: we check criminal records and driving history with a provider, and every so often we ask for a photo of your face before you go online.',
        explicacion: [
          'Background check: under “My details and vehicle,” tap “Start the background check.” The Checkr form opens, a specialized provider, where you enter your sensitive details (never in Divoox). It usually takes 1 to 3 days. When the result is clear, your account is approved automatically; if something needs review, our team looks at it.',
          'Identity check photo: every so often (no more than once a week, at random), when you slide to go online the app asks for a photo of your face. It’s quick: face the camera in good light. Our team compares it with the photo on file to confirm the person delivering is you.',
          'While the check photo is pending, you can’t go online. As soon as you send it, you can continue.',
          'When you come back after 14 days or more without going online, you also confirm your phone: tap “Send the code,” you’ll get a text with six digits, and you type it in the app. The code expires in 10 minutes. That way nobody can use your account with another number.',
          'These two measures protect customers, restaurants and you: nobody can deliver using someone else’s account.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-foto-identidad-en.webp',
            alt: 'Driver app with the “Identity check photo: confirm it’s you” card and the “Take my photo now” button before going online.',
            pie: 'Before going online, we sometimes ask for an identity check photo.',
          },
        ],
        preguntas: [
          'Why am I asked for a photo before going online?',
          'How do I do the background check?',
        ],
        pasos: [
          'Under “My details and vehicle,” tap “Start the background check” and complete the Checkr form.',
          'If “Identity check photo” shows up when going online, tap “Take my photo now.”',
          'Once the photo is sent, slide again to go online.',
        ],
      },
      {
        id: 'grouped-orders-and-age-check',
        titulo: 'Two orders in one trip and the age check',
        resumen:
          'If you already have an order you haven’t picked up and another comes in from the same restaurant with a nearby delivery, we offer it to you for the same trip. Orders with 21+ items are handed over in person only, with an ID check.',
        explicacion: [
          'Grouped orders: when you haven’t picked up your order yet and the same restaurant has another one ready for an address less than 5 minutes out of the way, you get the offer. If you accept, both leave together when the main pickup is confirmed, and your screen shows each one with its address, its “Directions” and its delivery photo. You get paid for both.',
          'Age check: if an order has 21+ items, you’ll see it flagged. Hand delivery only: ask for the ID, confirm in the app “I checked the ID: the recipient is 21 or older,” and only then slide the bar “Slide: handed to the customer.” Without that confirmation the app won’t let you deliver.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-foto-identidad-en.webp',
            alt: 'ID check at delivery in Divoox Driver.',
            pie: 'The age check.',
          },
        ],
        preguntas: ['Can I carry two orders at once?', 'What do I do if the order has alcohol?'],
        pasos: [
          'Accept the second offer from the same restaurant if it works for you.',
          'Pick up both and deliver each to its own address.',
          'For 21+ orders: check the ID, confirm in the app and hand it over in person.',
        ],
      },
      {
        id: 'gps-arrival',
        titulo: 'How we know you reached the door (and what to do if GPS fails)',
        resumen:
          'The deliver button appears once GPS confirms you’re at the address. If a building or garage throws it off, request the exception and support authorizes you.',
        explicacion: [
          'To protect the customer and you, “delivered” can only be marked at the door. A single point on the map isn’t enough: the app sends your location with the GPS accuracy, and it takes two consecutive readings, precise (under 30 meters of error) and consistent, about 80 meters from the address. Keeping the phone still for a few seconds is enough. A mock location (an app that changes your GPS) never counts: the app asks you to turn it off. If GPS won’t work inside a building, tap “I can’t confirm my location” and support approves it.',
          'If the phone reports an impossible location (a jump of several miles in seconds, typical of a spoofed or broken GPS), that reading doesn’t count and is noted on the order.',
          'In a tall building, a garage, or an area with no signal, GPS may place you on another street. That’s what “I can’t confirm my location” is for: you write what’s going on, support reviews it and authorizes the delivery. Who authorized it and when is recorded.',
          'While support reviews, if GPS confirms you, the button appears on its own. When you arrive we also let the customer know you’re at their door.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-llamar-en.webp',
            alt: 'Driver app on the way: under “Directions,” the notice “Support is reviewing your case” after requesting the “I can’t confirm my location” exception.',
            pie: 'You requested the exception: support reviews and authorizes it.',
          },
        ],
        preguntas: [
          'Why doesn’t the deliver button show up if I’m already at the door?',
          'What do I do if GPS doesn’t place me at the address?',
          'What happens if my location jumps around?',
        ],
        pasos: [
          'Reach the address and keep the phone still for a few seconds: GPS confirms with two readings.',
          'If it doesn’t confirm, write what’s going on and tap “I can’t confirm my location.”',
          'Support reviews and authorizes; the app notifies you and the deliver button appears.',
        ],
      },
      {
        id: 'order-photos',
        titulo: 'Each order’s photos: at pickup and at drop-off',
        resumen:
          'In each order’s details, your restaurant sees both photos the driver takes: the sealed order leaving your place and the food at the customer’s door. Use them to handle any complaint.',
        explicacion: [
          'When the driver leaves with the order, it moves to “On the way” in your app and panel, and the “At pickup” photo appears.',
          'When it’s delivered, the order moves to “Delivered to the customer” and the second photo, “At drop-off,” appears.',
          'Tap either one to open it full size. Tap “Close” to go back.',
          'If the customer took it in person, the second box says “Handed over: no photo.”',
          'They’re the same photos the customer sees and our support team keeps: if someone says their order never arrived or arrived open, you have them right on your screen.',
          'You’ll find them in the details of the last 24 hours of orders, in the “Orders” tab of the app and in “Orders” in the panel.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restapp-fotos-del-pedido-en.webp',
            alt: 'Divoox Merchant app: order “Delivered to the customer” with the two thumbnails “At pickup” and “At drop-off.”',
            pie: 'In the app: the delivered order with both photos.',
          },
          {
            src: '/docs/recorrido-restapp-foto-en-grande-en.webp',
            alt: 'The “At drop-off” photo open full size, with the “Close” button.',
            pie: 'Tap a photo to see it full size.',
          },
          {
            src: '/docs/recorrido-restaurante-fotos-del-pedido-en.webp',
            alt: 'Restaurant panel on the computer: the delivered order with “Order photos,” at pickup and at drop-off.',
            pie: 'On the computer panel, the same two photos.',
          },
        ],
        preguntas: [
          'Where do I see an order’s delivery photo?',
          'How do I handle a complaint about an order that never arrived?',
          'Why doesn’t an order have a delivery photo?',
        ],
        pasos: [
          'Open “Orders” and tap the order.',
          'Check “Order photos”: “At pickup” and “At drop-off.”',
          'Tap a photo to see it full size.',
        ],
      },
      {
        id: 'pickup-and-delivery-photos',
        titulo: 'Photo at pickup, delivery at the door',
        resumen:
          'Every order leaves two photos: the closed order as it leaves the restaurant, confirmed by the restaurant, and the delivery at the door.',
        explicacion: [
          'That way no one walks off with a bag without a trace, and no one marks an order “delivered” from somewhere else.',
          'At the restaurant, the driver takes a photo of the closed bag with the seal or receipt showing. The app only accepts it at the restaurant.',
          'The driver also scans the QR code on the restaurant’s screen, which confirms it’s the right order; with the code and the photo, the order goes out on its own. If they didn’t scan, the restaurant sees the photo on its screen, checks that it’s their order, and taps “Confirm: I handed it to the driver.” Only then does the order go out: everyone knows who has it, the driver sees the route, and the customer sees the photo of their closed order with the estimated time.',
          'On the way, the green “Directions” button guides the driver. At the door (about 80 meters from the address, confirmed by GPS with two precise readings), that button goes away and “Take the delivery photo” appears. With the photo ready, the driver slides “Slide to complete delivery.” It can’t be delivered from far away. If you chose “hand it to me,” the driver slides the bar “Slide: handed to the customer” and no photo is needed.',
          'The delivery photo shows no faces: the food is left at the door or in the customer’s hands, and the photo is taken from the side, showing the hands, the food, and the home’s entrance.',
          'Only the customer, the restaurant, and the driver of that order can see the photos, plus our support team if there’s a claim. The restaurant has both together in the order details: “At pickup” and “At drop-off.”',
          'When the order is delivered, the customer also gets an email with the delivery photo and a link to rate it. That photo link belongs to their order only and stops working after 7 days.',
          'Before we store any photo on Divoox (deliveries, dishes, chat, complaints), we remove the hidden data the phone adds: the exact location, the phone model and the time. That way nobody can pull your address out of a photo. For the delivery photo, the place is kept separately, only as proof that it was delivered.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-repartidor-foto-recogida-en.webp',
            alt: 'Photo of the closed order taken by the driver at the restaurant, with the notice “Photo sent. Wait for the restaurant to confirm it on their screen.”',
            pie: 'The driver photographs the closed bag at the restaurant.',
          },
          {
            src: '/docs/recorrido-restaurante-confirmar-recogida-en.webp',
            alt: 'Restaurant panel with the driver’s photo and the green “Confirm: I handed it to the driver” button.',
            pie: 'The restaurant sees the photo and confirms. Only then does the order go out.',
          },
          {
            src: '/docs/recorrido-cliente-sellado-en.webp',
            alt: 'Order on the way in the customer app, with the photo of the closed order confirmed by the restaurant.',
            pie: 'The customer sees their order left closed and in good shape.',
          },
          {
            src: '/docs/recorrido-repartidor-llegada-en.webp',
            alt: 'Driver app at the customer’s door: “Directions” is gone and the green “Take the delivery photo” button appears, with the reminder not to photograph faces.',
            pie: 'At the door, the button to deliver with a photo appears.',
          },
        ],
        preguntas: [
          'Why does the driver take a photo of the order?',
          'How do I confirm I handed the order to the driver?',
          'Why can’t I mark the order delivered?',
          'Who can see the delivery photo?',
        ],
        pasos: [
          'Driver: at the restaurant, tap “Take a photo of the order” and photograph the closed bag.',
          'Restaurant: look at the photo on your screen and tap “Confirm: I handed it to the driver.”',
          'Driver: follow “Directions” to the customer’s door.',
          'Driver: at the door, tap “Take the delivery photo.” No faces: from the side, with the hands, the food, and the entrance.',
          'Driver: slide “Slide to complete delivery” all the way.',
          'Customer: sees the photo of the closed order when it leaves and the delivery photo when it arrives.',
        ],
      },
      {
        id: 'order-journey',
        titulo: 'An order from start to finish',
        resumen:
          'What happens from the moment the customer pays until the food reaches the door, who does what at each step, and how the money is split.',
        explicacion: [
          'It all starts in the customer app: they pick a restaurant, build their cart, and see the full breakdown before paying. When they pay, the card is only authorized: the actual charge happens when the order is delivered (if it’s canceled before that, there’s nothing to refund). The order reaches the restaurant with an alarm and a green traffic light.',
          'The restaurant accepts it by choosing the prep time. That’s when we look for the closest driver: they get an offer with what they’ll earn and the distance, before accepting. Declining never lowers their level.',
          'When the food is ready, the restaurant taps “Ready!” The driver takes a photo of the closed order and the restaurant confirms it on their screen: only then does it go out. At the door, the driver takes the delivery photo. The customer follows every step live, with the driver on the map, and rates the food and the delivery separately at the end.',
          'The money is split at delivery and everyone can see their share. An example: the customer pays $28.18 (food $18.50, delivery $3.99, service $1.99, and a $3.70 tip). The restaurant, in its first three months, receives $16.65: its food minus the 10% commission. The driver receives $8.70: the delivery pay plus 100% of the tip. Divoox keeps $2.83, out of which it pays the card processing fee.',
          'And if something runs late, the Manager steps in; if the restaurant doesn’t confirm within 6 minutes, it cancels and refunds automatically.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-carrito-en.webp',
            alt: 'Cart with the delivery address, the driver tip, and the full breakdown before paying.',
            pie: 'Before paying you see the exact total: food, delivery, service, and tip.',
          },
          {
            src: '/docs/recorrido-cliente-pagado-en.webp',
            alt: 'Paid order in the Divoox app, waiting for the restaurant to accept, with the progress bar.',
            pie: 'You pay and the order reaches the restaurant instantly.',
          },
          {
            src: '/docs/recorrido-restaurante-pedido-nuevo-en.webp',
            alt: 'New order in the dashboard with a green traffic light and buttons to accept in 10, 20, or 30 minutes.',
            pie: 'An order comes in: accept it by choosing when it will be ready.',
          },
          {
            src: '/docs/recorrido-restaurante-pedido-aceptado-en.webp',
            alt: 'Accepted order being prepared, with the “Ready!” button.',
            pie: 'When the food is ready, tap “Ready!” and we let the driver know.',
          },
          {
            src: '/docs/recorrido-repartidor-oferta-en.webp',
            alt: 'New offer in the driver app: what you earn including the tip, where to pick up, where to deliver, and the distance.',
            pie: 'Before accepting you see what you earn and where you’re going.',
          },
          {
            src: '/docs/recorrido-repartidor-en-camino-en.webp',
            alt: 'Order on the way to delivery, with the green “Directions” button and how far there is left to go.',
            pie: 'On the way, “Directions” takes you to the customer’s door.',
          },
          {
            src: '/docs/mapa-dia-en-camino-en.webp',
            alt: 'Live tracking: “Your driver is on the way,” the green bar, the map with the driver, and the estimated time.',
            pie: 'Follow your driver on the map all the way to your door.',
          },
          {
            src: '/docs/recorrido-cliente-calificar-en.webp',
            alt: 'Delivered order with star ratings for the food and the driver.',
            pie: 'When it arrives, you rate the food and the driver separately.',
          },
        ],
        preguntas: [
          'What happens to my order after I pay?',
          'How is the money from an order split?',
        ],
        pasos: [
          'Customer: chooses, pays, and follows the order live.',
          'Restaurant: accepts with a prep time and taps “Ready!”',
          'Driver: accepts the offer, takes the order photo at the restaurant and the delivery photo at the door.',
          'Customer: rates. Everyone sees their money in their wallet.',
        ],
      },
      {
        id: 'manager',
        titulo: 'The Manager: no order gets forgotten',
        resumen:
          'An automatic watcher follows every order from payment to the door, and steps in only when something runs late.',
        explicacion: [
          'In food delivery, what upsets people most isn’t a mistake: it’s waiting with no answer. That’s why every Divoox order has a Manager that follows it from start to finish, minute by minute, around the clock.',
          'The Manager knows how long each stage should take. If the restaurant doesn’t confirm, it sends a reminder at 1 minute and again at 3. If there’s still no answer at 6 minutes, it cancels the order and refunds the customer, so nobody is left with a paid order and no news.',
          'When an order is ready and no driver has picked it up, the Manager alerts our operations team so they can find someone nearby. And everything that happens is logged with its time: who accepted, when it left, when it arrived.',
          'For customers, that means peace of mind. For restaurants, an assistant that flags what’s urgent at rush hour. For drivers, orders that don’t get stuck. And for our team, a live board of every order where the ones that need help show up first.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-semaforo-rojo-en.webp',
            alt: 'Restaurant orders with one in red: “In trouble, 4 min without being accepted (cancels on its own at 6 min).”',
            pie: 'An unaccepted order turns red and says how long until it cancels on its own.',
          },
          {
            src: '/docs/recorrido-cliente-manager-cancela-en.webp',
            alt: 'Order in the Divoox app that the Manager canceled on its own because the restaurant didn’t confirm in time, with the refund notice.',
            pie: 'If the restaurant doesn’t confirm within 6 minutes, the Manager cancels the order and refunds the money.',
          },
        ],
        preguntas: ['What happens if the restaurant doesn’t accept my order?'],
        pasos: [],
        nota: 'This first version of the Manager works with fixed, clear rules that are the same for everyone. The same rules you see in each order’s traffic light.',
      },
      {
        id: 'traffic-light',
        titulo: 'The traffic light on every order',
        resumen:
          'Green, yellow, or red: at a glance you know which order is fine and which one needs attention.',
        explicacion: [
          'At rush hour a kitchen can have ten orders at once. The traffic light sorts out that urgency: each order shows a colored dot, how many minutes it has been in its stage, and, if it’s running late, why.',
          'Green: on time. Yellow: running late, worth a look. Red: needs attention now.',
          'The times depend on the stage. A new order turns yellow after 1 minute without being accepted and red at 3. In the kitchen it’s measured against the time the restaurant itself promised when accepting: yellow once it’s past, red ten minutes later. A ready order with no driver turns yellow at 5 minutes and red at 15. And on the way, yellow at 30 and red at 45.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-semaforo-rojo-en.webp',
            alt: 'Order list in the Divoox restaurant dashboard: one order “On time” in green, one “Running late” in yellow not yet accepted, and one “In trouble” in red, ready with no driver.',
            pie: 'This is how restaurants see it in their order list: the color, the minutes, and the reason.',
          },
          {
            src: '/docs/recorrido-restaurante-semaforo-rojo-en.webp',
            alt: 'Restaurant orders with one in red: “In trouble, 4 min without being accepted (cancels on its own at 6 min).”',
            pie: 'An unaccepted order turns red and says how long until it cancels on its own.',
          },
        ],
        preguntas: ['What do the colors on each order mean?'],
        pasos: [
          'Merchants: open “Orders” on the dashboard or the tablet. The traffic light shows under each order.',
          'Handle the red ones first, then the yellow ones. A new order in yellow is accepted in one tap by choosing the prep time.',
          'When you accept, promise a realistic time: the kitchen light is measured against that number.',
        ],
      },
      {
        id: 'verification',
        titulo: 'Verified merchants and drivers',
        resumen:
          'Every restaurant is a real business and every driver is who they say they are. We check it before they start.',
        explicacion: [
          'Before selling on Divoox, each restaurant owner shows an ID, a photo of their face, and a photo of the storefront taken on site, which we match with the registered address. That keeps out fake businesses and places that have moved.',
          'Before delivering, each driver shows an ID and a photo of their face. They also register their vehicle, license, and insurance, and the system flags anything about to expire.',
          'Restaurant photos are reviewed by a person on our team. Driver photos go through an automated check: if everything matches, it can approve them without a person; a machine never rejects anyone, and anything that doesn’t match is reviewed by a person on our team. They’re never published, never used for anything else, and they’re deleted when the person closes their account.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-verificacion-en.webp',
            alt: '“Owner and storefront verification” section in the Divoox restaurant dashboard, with the ID, the face photo, and the storefront.',
            pie: 'Merchants verify the owner and the location with photos taken from a phone.',
          },
          {
            src: '/docs/recorrido-repartidor-verificacion-en.webp',
            alt: '“Verify your identity” screen in the Divoox driver app, with the ID and the face photo.',
            pie: 'Drivers verify their identity with their ID and a photo of their face.',
          },
        ],
        preguntas: ['Are restaurants and drivers verified?'],
        pasos: [],
        nota: 'If you’re a restaurant or a driver, see the guides “Verify your restaurant” and “Verify your identity”: four and three photos from your phone.',
      },
      {
        id: 'compare',
        titulo: 'Divoox compared with other delivery apps',
        resumen:
          'How much each app keeps from the restaurant, what the customer pays, and what the driver gets. With public numbers, so everyone can decide.',
        explicacion: [
          'We believe everyone should be able to compare before choosing. That’s why we publish what Divoox charges next to what DoorDash and Uber Eats publish on their own pages.',
          'To the restaurant, per order: Divoox charges everyone the same, with every feature included: 10% for the first three months after the business is approved and 13% from month four. Those 3 points are invested in advertising to bring it more customers, priority placement in the app (higher in Divoox lists and search results), and a banner for its business in the app. DoorDash publishes 15% (Basic), 25% (Plus), and 30% (Premier). Uber Eats publishes 20% (Lite, from 15% in some cities), 25% (Plus), and 30% (Premium).',
          'An example with a $30 food order: with Divoox the restaurant receives $27.00 for the first three months and $26.10 from month four; with DoorDash Basic, $25.50; with Uber Eats Lite, $24.00; with DoorDash Plus or Uber Eats Plus, $22.50.',
          'To the customer: Divoox charges delivery from $3.99 (up 50 cents per kilometer after the first 3, capped at $7.99) and a service fee of 5% of the order, with a $1.99 minimum and a $4.99 maximum. Orders under $10 add a $2 small order fee. DoorDash publishes a service fee of 15% of the order in several cities and a variable one elsewhere, plus a delivery fee that depends on the restaurant. Uber Eats publishes a service fee that is a percentage of the order with a minimum and maximum by region, plus a delivery fee that changes with the area and available drivers.',
          'To the driver: on Divoox every delivery pays at least $5, and the tip is 100% theirs and is never used to reach that minimum. DoorDash publishes base pay per offer of $2 to $10+, and that drivers keep 100% of tips.',
        ],
        capturas: [
          {
            src: '/docs/web-comparar-restaurante-en.webp',
            alt: 'The calculator on the Divoox website, Restaurant tab: what a restaurant keeps each month with Divoox, DoorDash Basic, and Uber Eats Lite.',
            pie: 'On the website calculator you see, with your own numbers, how much you keep with each app.',
          },
          {
            src: '/docs/web-comparar-cliente-en.webp',
            alt: 'The calculator on the Divoox website, Customer tab, with what a person pays per order on each app.',
            pie: 'The Customer tab compares what you pay per order.',
          },
        ],
        preguntas: [
          'How much does Divoox charge restaurants compared with DoorDash and Uber Eats?',
          'How much does the customer pay on Divoox?',
          'How much does a driver earn per delivery on Divoox?',
        ],
        pasos: [
          'Merchants: in your dashboard, under “Earnings,” you see this comparison worked out with your own sales from the last 30 days.',
          'Customers: on Divoox you see the full breakdown before paying (food, delivery, service, tip), with no surprises at the end.',
          'Drivers: before accepting each offer you see what you earn, tip included.',
        ],
        nota: 'DoorDash and Uber Eats figures are the ones they publish on their official pricing and help pages, checked in October 2026; they may change and vary by city. Divoox figures are the ones currently in the app.',
      },
    ],
  },
  {
    id: 'business',
    titulo: 'For entrepreneurs',
    icono: 'resumen',
    guias: [
      {
        id: 'zone-manager',
        titulo: 'Zone Manager: what the role is and how to apply',
        resumen:
          'A Zone Manager leads Divoox in their area: they welcome and organize drivers, serve customers and businesses, solve issues on site, sell balance and open the city. You apply online at divoox.com/zone-managers.',
        explicacion: [
          'They are the Divoox person in their area, like the area coordinators at the major mobility and delivery platforms. Each Zone Manager has their own team code, and a large area can have more than one.',
          'We are looking for entrepreneurs or business owners with a shop or office, with leadership, time for their area, and who know their city. No vehicle is needed: a Zone Manager does not work as a driver.',
          'Everyone who signs up with their code joins their team. Drivers, motorbike owners, and taxi or moto-taxi lines that want to work with Divoox join the Zone Manager’s team. In Divoox Driver, “My team” shows them live who signed up, who is approved and who is online.',
          'Businesses too: a restaurant, a supermarket, an auto parts store or any business that signs up in Divoox Merchant with their code joins “My businesses,” inside “My team.” There the Zone Manager sees each business with its phone number, whether it’s approved, whether it uploaded its products, its balance and whether it got its first order, with what’s missing and WhatsApp and Call buttons with the message ready.',
          'A Zone Manager is an entrepreneur: they invest their own time and resources in their operation, from getting around and their shop or office to meetings with their people and the local advertising that keeps their team moving. The more they move their team, the more people work with them and the more their earnings grow.',
          'A Zone Manager earns 10% of the balance they sell and 15% of what Divoox earns from the drivers on their team, for as long as they are Zone Manager and with no end date. Everything they do is in the “Zone Manager handbook,” in Docs.',
          'You apply with a form: your details, your area, whether you have a shop, your experience and why you want the role. What you type is saved automatically in case the page closes. When you send it, you get a confirmation email, and Divoox Management contacts you if your profile is a fit.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-web-gerentes-pagina-en.webp',
            alt: 'The Divoox Zone Manager page with the title, the role description and the Apply now button.',
            pie: 'The role page explains what a Zone Manager does and how the role works.',
          },
          {
            src: '/docs/recorrido-web-gerentes-formulario-en.webp',
            alt: 'The Apply to be a Zone Manager form with name, ID number, mobile number with country code, email, country and area.',
            pie: 'The application form, with every field checked in your language.',
          },
          {
            src: '/docs/recorrido-web-gerentes-enviado-en.webp',
            alt: 'The green notice confirming that Divoox received the application and sent a confirmation email.',
            pie: 'Once you send it, you see the confirmation and get an email.',
          },
        ],
        preguntas: [
          'What does a Divoox Zone Manager do?',
          'How do I apply to be a Zone Manager?',
          'Do I need a vehicle to be a Zone Manager?',
          'How does a Zone Manager earn?',
        ],
        pasos: [
          'Open divoox.com/zone-managers and read what the role involves.',
          'Tap “Apply now” and fill out the form with your details and your area.',
          'Check the terms box and tap “Send my application.”',
          'Check your email for the confirmation. Divoox Management will contact you if your profile is a fit.',
        ],
      },
      {
        id: 'zone-manager-withdrawals',
        titulo: 'Zone Manager: pay your drivers’ withdrawals',
        resumen:
          'When a driver in your zone requests a withdrawal paid by you, it shows up in the “Payouts” tab of your panel. You send the transfer, upload the payment screenshot, and mark it as paid.',
        explicacion: [
          'Open your Zone Manager panel and go to the “Payouts” tab. You see each payout to pay with the driver’s name, the amount, and their payment details: bank, ID number, and phone number.',
          'Each detail has its own “Copy” button so you can paste it into your banking app. Send the exact amount.',
          'Upload the payment screenshot with “Take photo” or “Upload image,” and enter the amount you sent, exactly as it shows on your screenshot. Both are required: without them, “Mark as paid” stays disabled and the screen tells you why. You can also add the reference number.',
          'At the top of the tab you see “Divoox money on hand”: what Divoox sent you to pay payouts, minus the payouts you paid here with their screenshot. Only what is in the system counts: a payment you make outside the panel isn’t deducted. If the amount on your screenshot doesn’t match what had to be sent, the payout is marked paid but stays under review until Divoox checks your screenshot.',
          'Tap “Mark as paid.” The driver gets the notification “Your withdrawal was paid” and sees your screenshot in their history.',
          'A payout is paid only once. If you tap twice, the app tells you it’s already paid so you don’t send the money again.',
          'You have 24 to 72 hours to pay. Payouts older than 72 hours are reviewed by the Divoox team. If a driver’s details are wrong, write to us through Help before sending the transfer.',
        ],
        capturas: [
          {
            src: '/docs/gerente-en-mano-en.webp',
            alt: 'The “Divoox money on hand” box at the top of the “Payouts” tab in the Zone Manager panel, with a sample amount.',
            pie: 'The Divoox money you hold to pay payouts.',
          },
          {
            src: '/docs/gerente-retiros-lista-en.webp',
            alt: 'The “Payouts” tab in the Zone Manager panel with two payouts to pay for sample drivers.',
            pie: 'The payouts to pay in your zone.',
          },
          {
            src: '/docs/gerente-retiros-sin-captura-en.webp',
            alt: 'A payout to pay with the payment details to copy and the note that the payment screenshot is missing.',
            pie: 'Without the screenshot, “Mark as paid” stays disabled.',
          },
          {
            src: '/docs/gerente-retiros-con-captura-en.webp',
            alt: 'The same payout with the payment screenshot uploaded and the amount sent and reference entered, with “Mark as paid” enabled.',
            pie: 'With the screenshot uploaded, you can mark it as paid.',
          },
          {
            src: '/docs/gerente-retiros-pagado-en.webp',
            alt: 'The message that the payout was marked as paid and the driver was notified.',
            pie: 'The driver gets the notification and sees your screenshot.',
          },
        ],
        preguntas: [
          'How do I pay a driver’s withdrawal?',
          'Why is “Mark as paid” disabled?',
          'How long do I have to pay a withdrawal?',
          'How much Divoox money do I have on hand?',
        ],
        pasos: [
          'Open your panel and tap the “Payouts” tab.',
          'Copy the bank, ID number, phone number, and amount, and send the transfer.',
          'Upload the payment screenshot with “Take photo” or “Upload image.”',
          'Enter the amount you sent, as it shows on your screenshot.',
          'Tap “Mark as paid.”',
        ],
      },
      {
        id: 'zone-panic-contact',
        titulo: 'Zone and Operations Managers: your zone’s panic contact',
        resumen:
          'When your zone has no panic contact, the task shows up at the top of your panel. With one tap, after checking that you agree, your phone starts receiving your zone’s emergencies.',
        explicacion: [
          'Every zone needs someone in the city who receives emergencies: if a driver or a rider taps the panic button, that person gets a text and a call so they can get there in minutes.',
          'If your zone doesn’t have one, “Tasks” for your city shows up at the top of your Home with what’s missing. The task belongs to the zone’s Operations Managers; if the zone has none, it belongs to the Zone Manager.',
          'To take it, check “I agree to receive my zone’s panic alerts on my phone” and tap “Make me the panic contact.” It uses the phone number in your profile, the one ending in the digits shown next to the checkbox. No one can add someone else’s number: each person agrees for themselves.',
          'The Zone Manager sees a report with what’s missing and who has it. If no one in the zone solves it within 24 hours, it goes to the Divoox central team.',
          'If you can no longer respond, tap “Stop being the contact.” Only the person who added themselves can remove themselves.',
          'Each manager only sees and changes their own zone.',
        ],
        capturas: [
          {
            src: '/docs/gerente-tarea-panico-en.webp',
            alt: 'The city “Tasks” card at the top of the panel Home, with the missing panic contact alert, the checkbox to agree and the “Make me the panic contact” button.',
            pie: 'The task shows up at the top of your Home.',
          },
          {
            src: '/docs/gerente-tarea-panico-listo-en.webp',
            alt: 'The same card after agreeing: it says you are your zone’s panic contact and offers “Stop being the contact.”',
            pie: 'Done: your zone’s emergencies come to you.',
          },
          {
            src: '/docs/gerente-reporte-zona-en.webp',
            alt: 'The zone report in the Zone Manager’s panel: the missing panic contact and who on their team has it.',
            pie: 'The Zone Manager sees what’s missing and who has it.',
          },
        ],
        preguntas: [
          'How do I set my zone’s panic contact?',
          'Who receives my city’s emergencies?',
          'What happens if no one takes the task?',
          'How do I stop being the panic contact?',
        ],
        pasos: [
          'Open your panel: the task shows up at the top of Home.',
          'Check the box to agree to receive your zone’s emergencies.',
          'Tap “Make me the panic contact.”',
        ],
      },
      {
        id: 'zone-tasks-drivers-group',
        titulo:
          'Zone and Operations Managers: verifications, businesses to approve and the WhatsApp group',
        resumen:
          'New drivers in your zone with an unfinished verification, new businesses waiting for approval and a missing WhatsApp group show up as tasks at the top of your panel, so they get solved in the city.',
        explicacion: [
          '“Tasks” for your city shows up at the top of your Home with what the zone needs. Each task says how long it has been open and how much time the zone has to solve it before it goes to the Divoox central team.',
          'Verifications to complete: drivers who signed up in your zone in the last two weeks and are missing their ID or face photo, their vehicle, or a photo the team asked for again. The task belongs to the Operations Managers with the “Can verify drivers” permission; if none has it, it belongs to the Zone Manager, if they have it.',
          'Tap “Complete” next to the driver and take what’s missing in person, with the same verification screen as always. You complete it: approving is still up to the Divoox team. If no one completes it within 48 hours, that driver goes to the central team.',
          'Businesses to approve: every new business in your zone that signed up with Divoox and is waiting for approval shows up for the Zone Manager, with what it’s missing (the cover photo, the opening hours, the map location) and how long it has been waiting. Tap “Call” and help them finish it. Approving it is up to the Divoox team. If it’s still waiting after 24 hours, it goes to the central team.',
          'Zone WhatsApp group: if your zone has drivers and no group yet, the task belongs to the Zone Manager. Paste the group’s invite link (it starts with chat.whatsapp.com) and tap “Save the group.” From then on, new drivers and customers in your zone see “Join the group.” If it isn’t added within 72 hours, it goes to the central team.',
          'The Zone Manager sees what their team has under “Your zone report”: how many drivers are waiting and who has it, without the list of names.',
          'Each manager only sees and changes their own zone.',
        ],
        capturas: [
          {
            src: '/docs/gerente-tarea-verificacion-en.webp',
            alt: 'The “Tasks” card for the city with new drivers whose verification is unfinished, what each one is missing, and their “Complete” button.',
            pie: 'Each driver with what’s missing and their “Complete” button.',
          },
          {
            src: '/docs/gerente-tarea-comercio-en.webp',
            alt: 'The businesses-to-approve task in the Zone Manager’s panel: each new business with what it’s missing, how long it has been waiting, and its “Call” button.',
            pie: 'Each new business with what it’s missing and its “Call” button.',
          },
          {
            src: '/docs/gerente-tarea-grupo-en.webp',
            alt: 'The WhatsApp group task in the Zone Manager’s panel, with the field to paste the group link and the “Save the group” button.',
            pie: 'The Zone Manager pastes the group link right there.',
          },
          {
            src: '/docs/gerente-reporte-verificacion-en.webp',
            alt: 'The zone report in the Zone Manager’s panel: how many new drivers are waiting for their verification and who on their team has it.',
            pie: 'The Zone Manager sees how many are waiting and who has it.',
          },
        ],
        preguntas: [
          'How do I complete a driver’s verification in my zone?',
          'Why don’t I see the verifications task?',
          'What do I do with a new business in my zone?',
          'Where do I add my zone’s WhatsApp group?',
          'What happens if no one does the task?',
        ],
        pasos: [
          'Open your panel: tasks show up at the top of Home.',
          'In the verifications task, tap “Complete” next to the driver and take what’s missing.',
          'In the businesses task, tap “Call” and help the business finish what’s missing.',
          'In the group task, paste the invite link and tap “Save the group.”',
        ],
      },
      {
        id: 'flex-recipient-location',
        titulo: 'Divoox Flex: each recipient’s exact location',
        resumen:
          'Before the route leaves, every package has its exact delivery spot: the recipient confirms it with a WhatsApp link or their Divoox app, or you mark it with the pin.',
        explicacion: [
          'A written address often isn’t enough to reach the door. That’s why every Divoox Flex shipment shows its location status: confirmed, waiting for the recipient, or written address only.',
          'With “Ask the recipient for their location” we prepare a message with a link you can send on WhatsApp or copy. The recipient opens it, marks the exact delivery spot on the map and adds a landmark (“blue house across from the bakery”). No account needed. The link lasts 7 days and, while it lasts, it’s the same every time you ask.',
          'If the recipient already uses the Divoox app with the same phone or email, the shipment shows up in “My packages”. If they marked their home in the app, the package arrives already located without you asking.',
          'You can also mark the spot yourself with the pin on the map from the shipment detail.',
          'Each country works its own way. In the United States the written address is enough and the pin is optional: the route can leave without it. In countries where many addresses are informal, the route can’t leave until every stop has a confirmed location, and a landmark is required.',
          'To search for an address, type the number and the street, then the city: for example, “123 Main Street” followed by your city. Pick the suggestion. If the door is hard to find (a back entrance, a suite or a large building), mark it with the pin and add a landmark.',
          'The package label carries the landmark and the plus code of the exact spot: a short code Google Maps understands even offline.',
          'For privacy, the link only shows who is sending the package and the address; never the phone or other details. Once the package leaves on the route, the location can no longer change.',
        ],
        capturas: [
          {
            src: '/docs/flex-panel-pedir-ubicacion-en.webp',
            alt: 'Shipment detail in Divoox Flex with the location status and the message ready for WhatsApp.',
            pie: 'Ask for the location with one tap and send it on WhatsApp.',
          },
          {
            src: '/docs/flex-destinatario-confirmar-en.webp',
            alt: 'Page where the recipient marks on the map where they receive their package: the map is on their current location, with the address below.',
            pie: 'The recipient marks their door on the map, no account needed.',
          },
          {
            src: '/docs/flex-app-mis-paquetes-en.webp',
            alt: '“My packages” in the Divoox app: the package on its way with its tracking number, the address, the landmark and “Location confirmed”.',
            pie: 'The recipient confirms where they’ll receive it from “My packages” in their app.',
          },
          {
            src: '/docs/flex-panel-ubicacion-app-en.webp',
            alt: 'Shipment detail in the Divoox Flex dashboard with the delivery location confirmed by the recipient in their app.',
            pie: 'In the dashboard you see the recipient confirmed the location in their app.',
          },
        ],
        preguntas: [
          'How do I ask the recipient for their exact location?',
          'Does every stop need a confirmed location before the route leaves?',
          'Does the recipient need the app?',
          'What is the plus code on the label?',
        ],
        pasos: [
          'Open the shipment in “Shipments”.',
          'In “Delivery location”, tap “Ask the recipient for their location” and send the message on WhatsApp.',
          'When the recipient confirms, the status changes to “Confirmed”.',
          'Or tap “Mark the spot myself” and save the spot on the map.',
        ],
      },
      {
        id: 'flex-cash-on-delivery',
        titulo: 'Divoox Flex: cash on delivery, country by country',
        resumen:
          'Cash on delivery is turned on country by country. In the United States your customers pay when they order: the driver delivers with the proof you require, and your dashboard shows every delivery with no cash to reconcile.',
        explicacion: [
          'Each country works its own way. In countries where customers pay when they receive, you can set an amount to collect on each shipment and the label shows it in large letters.',
          'In the United States cash on delivery isn’t used: your customers pay you when they order, so a shipment never carries an amount to collect and the new-shipment form doesn’t ask for one.',
          'At the door, the driver opens the stop in Divoox Driver: who receives it, the address, the packages to scan and the proof you require. There’s no payment to record before marking it delivered.',
          'In “Routes”, the route page shows the progress in green and every stop delivered. There’s no route cash: nothing comes back to the hub but the packages that weren’t delivered.',
          'Each shipment keeps its chain of custody: created, assigned, loaded, in transit and delivered, with the time and who recorded each step.',
          'Where cash on delivery is turned on, the driver can’t mark a package delivered without recording how the customer paid and how much, and your company marks the cash as received when the driver hands it over at the hub. Divoox never touches that money: it only records it.',
        ],
        capturas: [
          {
            src: '/docs/flex-driver-cobrar-v2-en.webp',
            alt: 'A stop in Divoox Driver: the recipient, the address, the package to scan and Get directions, with nothing to collect.',
            pie: 'At the stop, the driver scans the package and confirms the delivery: there’s nothing to collect.',
          },
          {
            src: '/docs/flex-panel-caja-v2-en.webp',
            alt: 'A route in the Divoox Flex dashboard with 2 of 2 packages delivered, the route by road and both stops marked Delivered.',
            pie: 'The route with every stop delivered and no cash to receive.',
          },
          {
            src: '/docs/flex-panel-cobro-envio-v2-en.webp',
            alt: 'Details of a delivered shipment in the Divoox Flex dashboard: the confirmed delivery location and the chain of custody up to Delivered.',
            pie: 'Each shipment shows its delivery, step by step.',
          },
        ],
        preguntas: [
          'Is cash on delivery available in the United States?',
          'How do my customers pay in the United States?',
          'What does the driver record at the door?',
          'Does Divoox keep the money collected?',
        ],
        pasos: [
          'Create the shipment as usual: in the United States there’s no amount to collect.',
          'The driver delivers and records the proof you require.',
          'In “Routes”, open the route and check that every stop is delivered.',
          'Open the shipment to see its chain of custody up to “Delivered”.',
        ],
      },
      {
        id: 'flex-pickup-point',
        titulo: 'Divoox Flex: pickup at your hub, with a deadline',
        resumen:
          'The package stays at your hub and the recipient picks it up with the tracking number within 5 business days. If someone else picks it up for them, it’s recorded.',
        explicacion: [
          'Besides home delivery, each shipment can be picked up at one of your hubs, like at an agency. When you create it, choose “Pickup at the hub” and the hub.',
          'When the package is at the hub, tap “It’s at the hub: notify the recipient” and Divoox prepares the WhatsApp message: where to pick it up, until which day and what to bring.',
          'At the counter you enter the tracking number the person brings and tap “Confirm the handover”. If someone other than the recipient picks it up, check “Someone else authorized is picking up”: they’re marked as an authorized third party and it’s recorded.',
          'There are 5 business days to pick it up. If the deadline passes and nobody picked it up, the package goes back to the sender with one tap.',
          'What’s picked up at a hub never goes on a delivery route.',
        ],
        capturas: [
          {
            src: '/docs/flex-panel-retiro-v2-en.webp',
            alt: 'Hub pickup in the Divoox Flex dashboard: ready for pickup until its date, the button to notify the recipient and the counter handover with the tracking number.',
            pie: 'Notify the recipient and hand it over at the counter.',
          },
        ],
        preguntas: [
          'How do I let the customer pick up the package at my store?',
          'How long do they have to pick it up?',
          'Can someone else pick it up?',
        ],
        pasos: [
          'When you create the shipment, under “How it’s delivered”, choose “Pickup at the hub” and the hub.',
          'When the package is at the hub, open the shipment and tap “It’s at the hub: notify the recipient”.',
          'At the counter, enter the tracking number, check “Someone else authorized is picking up” if it applies, and tap “Confirm the handover”.',
          'If 5 business days pass, tap “Deadline passed: return to sender”.',
        ],
      },
      {
        id: 'flex-tracking',
        titulo: 'Divoox Flex: track a package with its tracking number',
        resumen:
          'Whoever receives a package enters its tracking number and sees where it is: received at the hub, ready, on its way, delivered.',
        explicacion: [
          'Every package has a tracking number that starts with DVX and is printed on the label. With it, anyone can see the package status and every step with its date and time.',
          'For privacy, tracking never shows names, phones or addresses: only the statuses.',
          'If you use the Divoox app with the same phone or email the company has, you get a phone alert, with its sound, when your package leaves, when you’re the next stop, when it’s delivered and when it’s ready for pickup.',
        ],
        capturas: [
          {
            src: '/docs/flex-rastreo-en.webp',
            alt: 'Divoox tracking page with the current status and history of a package.',
            pie: 'The package history, without personal details.',
          },
        ],
        preguntas: ['How do I track my package?', 'Where is my tracking number?'],
        pasos: [
          'Go to “Track a package” on divoox.com.',
          'Enter the tracking number (it starts with DVX) and tap “Track”.',
        ],
      },
      {
        id: 'flex-routes',
        titulo: 'Divoox Flex: assign routes and follow every delivery',
        resumen:
          'Build a route with its stops in order, assign it to your own driver or offer it to a network driver, and follow loading, deliveries, exceptions and returns live.',
        explicacion: [
          'A route is a run with several stops: it can carry 30, 40 or more packages. For the driver it is a single job: while doing it, they get no other routes or food orders.',
          'You assign a route directly to your company’s own driver. A Divoox network driver gets an offer for a limited time (for example, 60 minutes) and decides whether to accept it. If two companies try to book the same driver at the same time, only one gets them.',
          'Before the route goes out you can change the stop order. Every stop needs verified coordinates: if one is missing, Divoox won’t let the route leave until you fix it in the shipment details. In countries that require it, each location must also be confirmed (see the guide on each recipient’s exact location).',
          'At the hub, the driver scans every package (the label’s QR code or barcode). A package from another route isn’t loaded, and scanning it twice doesn’t count twice. If one is missing, they mark it and it’s recorded.',
          'In “Routes” you see progress in green, every stop with its status, the driver’s last location while working, delivery photos and signatures, and exceptions. The screen refreshes itself every 20 seconds.',
          'You decide which proof you require on every delivery: photo, recipient PIN, signature, or allowing contactless delivery with a photo. A shipment can ask for something different. Without the required proof, the driver can’t mark it delivered.',
          'When a delivery can’t be made, the driver picks the reason (nobody there, wrong address, couldn’t get in, refused, damaged package, safety issue or other) and the next step: retry on the same route, reschedule or return to sender. You can authorize a retry from the exception.',
          'Whatever isn’t delivered goes back to the hub. The driver scans it when dropping it off and your team confirms reception in “Returns”: until then the return isn’t complete. When the route closes there’s a summary with deliveries, exceptions and returns.',
        ],
        capturas: [
          {
            src: '/docs/flex-panel-rutas-en.webp',
            alt: 'The Routes list in the Divoox Flex dashboard: an assigned route and a draft, with their hub, driver and stops resolved.',
            pie: 'Your routes and their status.',
          },
          {
            src: '/docs/flex-driver-ruta-en.webp',
            alt: 'The same route seen in the driver app, Divoox Driver.',
            pie: 'What the driver sees.',
          },
        ],
        preguntas: [
          'How do I assign a route to a driver?',
          'What happens if a package couldn’t be delivered?',
          'How do I confirm a package was returned to me?',
          'Can I require the recipient’s PIN or signature?',
        ],
        pasos: [
          'In “Routes,” tap “New route”: pick the shipments in stop order and the hub it leaves from.',
          'Once created, its page opens: pick the driver and tap “Assign” (own) or “Offer” (network).',
          'Follow progress and exceptions; authorize a retry if needed.',
          'When the driver returns, confirm each package they hand you in “Returns”.',
        ],
        nota: 'Divoox Flex commissions are charged from your wallet (see “your wallet, top-ups, commissions and receipts”).',
      },
      {
        id: 'flex-sorting',
        titulo: 'Divoox Flex: sort the lot into groups and bags',
        resumen:
          'Split the truck that arrived into groups by area of the city and into bags that are consecutive stretches of a route. Scan each package and the screen tells you, in big letters and out loud, which bag it goes in. Closing a bag creates its route, in order.',
        explicacion: [
          'A lot is what arrives on a truck to a city. Before drivers head out, it has to be split up in the warehouse: that is sorting. It is the same job the big delivery stations do, guided by the screen and with no machines.',
          'Groups are built automatically from each shipment’s address, within a radius of your hub: a group is a corridor of the city. Each group has a number and a color.',
          'Each group is split into bags: bag A holds the first stops of the group’s route, bag B the next ones, and so on. A bag is always one consecutive stretch from a single group: it never mixes areas.',
          'Each package gets its sort code, for example “G2-B·14”: group 2, bag B, stop 14. You can print the sort label with that code in big letters, the group color, the lot and the QR code.',
          'Scan with your phone camera or with a scanner gun plugged into the computer. Anything outside the radius, without a location or picked up at a point goes into no bag: the screen tells you to set it aside.',
          'When a bag has all its packages, close it: its route is created with the stops in order, ready to assign to a driver. If one is missing, you can close it without it: it is set aside and the route carries only what arrived.',
        ],
        capturas: [
          {
            src: '/docs/flex-clasificar-1-en.webp',
            alt: 'Sort screen with four colored groups and their bags.',
            pie: 'The lot’s groups, each with its color and bags.',
          },
          {
            src: '/docs/flex-clasificar-2-en.webp',
            alt: 'A scanned package: the code G2-B·14 in big letters on group 2’s blue.',
            pie: 'When you scan, the package’s destination in big letters.',
          },
          {
            src: '/docs/flex-clasificar-3-en.webp',
            alt: 'The closed bag with its twenty-stop route in order.',
            pie: 'Bag closed: its route in order, ready to assign.',
          },
        ],
        preguntas: [
          'How do I sort a lot in the warehouse?',
          'What does the code G2-B·14 on the label mean?',
          'Can I use a scanner gun?',
          'What do I do with a package missing from a bag?',
        ],
        pasos: [
          'Create the lot with the packages that arrived and choose its hub.',
          'Go to “Sort”, choose the lot and tap “Sort lot”.',
          'Scan each package and put it in the bag the screen shows.',
          'When the bag is complete, tap “Close bag” and assign the route to your driver.',
        ],
      },
      {
        id: 'flex-operations',
        titulo: 'Divoox Flex: notifications, suggested order, capacity and operations metrics',
        resumen:
          'Divoox notifies the right people on their phones, suggests the best stop order, checks whether a route fits the vehicle, notifies your own system of every change and shows how your operation is doing.',
        explicacion: [
          'Phone notifications: the driver is notified when a route is offered or assigned, when an offer is about to expire, if it is withdrawn or canceled, and when you authorize a retry. Tapping the notification opens the route directly. Your team is notified when the driver accepts or declines, leaves the hub, reports an exception, finishes all stops, heads back with returns and closes the route. Each notification arrives only once and never includes the recipient’s name, phone or address.',
          'Offers that expire on their own: if nobody accepts an offer in time, the route goes back to draft by itself, its packages are free for another route and we let you know. If the driver accepts at that exact moment, only one of the two wins: nothing is left halfway.',
          'Suggested order: in the details of a route that hasn’t left yet, tap “Suggest order”. Divoox computes a shorter path starting at your hub, respects each delivery’s time window and puts the stops you mark as urgent first. It shows the approximate distance before and after; it is straight-line, not driving distance, and it never makes up times. Nothing changes until you tap “Apply”. A route already on the street is never reordered.',
          'Vehicle capacity: in “Vehicles” you declare how much each of your drivers’ vehicles carries (packages, weight, volume and the longest side of a package). When you assign or offer a route with that vehicle, Divoox warns you first if it doesn’t fit and only continues if you confirm. Whatever you don’t declare stays “no data”: Divoox doesn’t guess.',
          'Integrations: in “Integrations” you register your system’s secure (https) address and choose which changes you want: package created, assigned, loaded, on the way, delivered, not delivered or returned; route assigned, accepted, on the way or finished; and exceptions. Divoox notifies your system every time, signed with a secret shown only once. If your system doesn’t respond, it retries for almost a day and, if it keeps failing, the integration pauses itself. You can send a test, see every attempt and change the secret without interrupting the service.',
          'Operations: in “Operations” you see, for the dates you choose, routes on the street, open offers, delivered and undelivered packages, the share delivered on the first attempt, the share delivered within the time window (only if your shipments have one), exceptions by reason and the average route duration. These are operations metrics: there are no charges or payments here.',
        ],
        capturas: [
          {
            src: '/docs/flex-operacion-en.webp',
            alt: 'The Operations page in the Divoox Flex panel: routes on the street, open offers, packages delivered and not delivered, and delivery rates for the dates you choose.',
            pie: 'Your operations metrics for the dates you pick.',
          },
          {
            src: '/docs/flex-vehiculos-en.webp',
            alt: 'The Vehicles page in the Divoox Flex panel, where you declare how much each driver’s vehicle can carry.',
            pie: 'How much each vehicle can carry.',
          },
          {
            src: '/docs/flex-integraciones-en.webp',
            alt: 'The Integrations page in the Divoox Flex panel, where you register your system’s secure address and choose which changes it receives.',
            pie: 'Updates sent to your system.',
          },
        ],
        preguntas: [
          'How do I know when a driver accepts or finishes a route?',
          'What happens if nobody accepts a route offer?',
          'How do I order stops by the shortest path?',
          'How do I avoid assigning more packages than a vehicle can carry?',
          'How does my system receive changes to my packages?',
          'Where do I see how my operation is doing?',
        ],
        pasos: [
          'In “Vehicles”, declare the capacity of your drivers’ vehicles.',
          'In the route details, tap “Suggest order”, review the distance and tap “Apply” if it helps.',
          'When assigning, pick the vehicle: if the route doesn’t fit, decide whether to assign it anyway.',
          'In “Integrations”, register your system’s address, save the secret and send a test.',
          'In “Operations”, pick the dates and review your metrics.',
        ],
        nota: 'Divoox Flex commissions are charged from your wallet (see “your wallet, top-ups, commissions and receipts”).',
      },
      {
        id: 'flex-wallet',
        titulo: 'Divoox Flex: your wallet, top-ups, commissions and receipts',
        resumen:
          'Top up with your card, Divoox charges its commission only for delivered packages, and you see every movement with its receipt.',
        explicacion: [
          'Your wallet shows three figures: the available balance (what you can use), the amount reserved for routes (the commission set aside for routes already out) and the total. Everything comes from Divoox’s activity record: nothing is added or subtracted without its own line.',
          'Top up: in “Wallet”, “Top up”, pick a suggested amount (for example 10, 20, 50 or 100 dollars) or another within your country’s limits, and pay with your card on the same screen. Payments are processed by Stripe; Divoox never sees or stores your card number. The balance is added only when Stripe confirms the charge, just once even if you tap twice.',
          'Commissions: your rate appears in the wallet (for example, 0.25 dollars per delivered package). When you assign or offer a route, Divoox sets aside the estimated commission; if it isn’t enough, the route doesn’t go out and you’re told why. Each delivered package is charged only once, even if the driver retries or the phone loses signal. Whatever wasn’t delivered or loaded goes back to your available balance when the route leaves and when it closes.',
          'Example: you top up 50 dollars; a 40-package route sets aside 10; delivering all 40 charges the 10 and leaves you 40 available. If 38 had been delivered, 9.50 is charged and the other 0.50 goes back to your available balance.',
          'The rate is locked when the route goes out: if the rate changes later, that route is charged with the one it had. Rates never change retroactively.',
          'Receipts: every top-up, refund, adjustment and each route’s commissions have a numbered receipt with date and amount. You can print it or save it as PDF. They are wallet receipts, not tax invoices.',
          'Settings: choose the balance at which we alert you, whether you also want email alerts and, if your country allows it, automatic top-up: when the available balance drops below the threshold, we top up the amount you choose with your saved card (at most once an hour).',
          'If a refund or a chargeback leaves an outstanding balance, new routes won’t go out until you top up (the next top-up pays the outstanding amount first). Routes already on the street finish normally.',
        ],
        capturas: [
          {
            src: '/docs/flex-billetera-en.webp',
            alt: 'A company wallet in the Divoox Flex panel: available balance, amount reserved for routes, total, the Top up button, and recent activity.',
            pie: 'Your balance, top-ups, and receipts.',
          },
        ],
        preguntas: [
          'How do I top up in Divoox Flex?',
          'When is a package’s commission charged?',
          'What happens if my balance isn’t enough for a route?',
          'Where do I download my receipts?',
          'How do I turn on automatic top-up?',
        ],
        pasos: [
          'In your company panel open “Wallet” and check your available balance and your rate.',
          'Tap “Top up”, choose the amount and pay with your card on the same screen.',
          'Assign your routes as usual: Divoox sets aside the commission and charges only what’s delivered.',
          'In “Receipts” filter by date and download the ones you need.',
          'In “Settings” choose your balance alert and, if you like, automatic top-up.',
        ],
        nota: 'Card top-ups are turned on country by country.',
      },
      {
        id: 'flex-panel-tour',
        titulo: 'The Divoox Flex dashboard: menu, search and your account',
        resumen:
          'Your company’s Divoox Flex dashboard is blue, with a grouped menu, a search box, a bell with your pending packages and sign out always in view.',
        explicacion: [
          'Divoox Flex has its own color, logistics blue, so you can tell at a glance that you’re in your company’s dashboard and not the food one. The top always says “Divoox Flex”.',
          'The menu on the left shows your company and your role, in three groups: “Day to day” (home, shipments, routes, labels, returns and incidents), “Setup” (hubs, drivers, vehicles, team and profile) and “More”. You only see the sections your role can use.',
          'Home sums up your operation in cards (shipments, packages, delivered, pending, drivers, hubs and team), a chart of your packages and your getting-started steps with their progress bar.',
          'At the top you have the section search, the bell with pending packages, the language, your account and “Sign out”.',
        ],
        capturas: [
          {
            src: '/docs/flex-panel-inicio-en.webp',
            alt: 'The Divoox Flex dashboard home: blue side menu with icons, cards for shipments, packages, delivered and pending, and the getting-started steps with their progress bar.',
            pie: 'Your company’s home: your operation in cards and your getting-started steps.',
          },
          {
            src: '/docs/flex-panel-cuenta-en.webp',
            alt: 'The account menu open in the Divoox Flex dashboard, with “Settings” and “Sign out”.',
            pie: 'Your account, top right: settings and sign out.',
          },
          {
            src: '/docs/flex-panel-menu-celular-en.webp',
            alt: 'The Divoox Flex dashboard menu open on a phone, with the company, the role and the groups “Day to day” and “Setup”.',
            pie: 'On a phone, the menu opens with the three-line button.',
          },
        ],
        preguntas: ['How do I get around the Divoox Flex dashboard?'],
        pasos: [
          'Open the Divoox Flex dashboard and pick your company.',
          'Use the menu on the left to go to shipments, routes, labels or drivers. On a phone, open it with the three-line button.',
          'Type in the search box at the top to get to a section faster.',
          'To switch companies, tap “My companies” above the menu. To leave, “Sign out”.',
        ],
      },
      {
        id: 'flex-getting-started',
        titulo:
          'Get started with Divoox Flex: a step-by-step guide for your company, your drivers and your customers',
        resumen:
          'Divoox Flex is the technology for your company to deliver its packages with its own drivers and vehicles. This guide takes you from sign-up to the first delivery, with the real screens.',
        explicacion: [
          'Who uses what: your company works in the Divoox Flex web dashboard (it also opens in the Divoox app, under Delivery → “Logistics block”). Your drivers use the Divoox Driver app, under “My route (packages)”. Recipients don’t need to install anything: they get alerts with a link to follow the package; if they want, they use the Divoox app under “My packages”.',
          'Divoox doesn’t provide vehicles or drivers: you do. It works the same with trucks, cars or motorcycles (by motorcycle, envelopes and small boxes). Each vehicle has its capacity and the dashboard warns you if a route won’t fit.',
          '1. Register your company with its real legal details (your country’s tax ID, registered address, legal representative and phone) and your first loading hub: the place where your drivers pick up the packages.',
          '2. On the home screen you’ll see “Getting started”: steps check off on their own as you go, and each one has its button.',
          '3. Invite your drivers in “Drivers” with their name and phone or email. They get a text or email with the link, and you see it too so you can send it by WhatsApp. They install Divoox Driver, sign in with that same phone or email and accept.',
          '4. Load your shipments in “Shipments”: one by one or hundreds at once with a CSV sheet (saved from Excel or Google Sheets).',
          '5. Print the labels in “Labels” and stick one on each package. Your driver scans them when loading and delivering.',
          '6. In “Routes”, tap “New route”: pick the shipments in stop order and the hub it leaves from. We suggest the best order.',
          '7. Once created, its page opens: assign it to your driver (or offer it with a deadline to accept).',
          '8. Your driver arrives at the hub, scans each package and heads out. At each stop they scan, take the photo, signature or PIN you require, and swipe to finish. Deliveries far from the address aren’t allowed.',
          '9. Recipients get the alerts: on the way, arriving soon (with the driver’s name, vehicle and plate) and delivered, with the proof. You follow everything in “Routes”, stop by stop.',
        ],
        capturas: [
          {
            src: '/docs/flex-tutorial-01-registro-en.webp',
            alt: 'Registering a company on Divoox Flex: legal details and first loading hub.',
            pie: 'Step 1: register your company with its real details and your first hub.',
          },
          {
            src: '/docs/flex-tutorial-02-inicio-en.webp',
            alt: 'Company home with “Getting started” and its green progress bar.',
            pie: 'Step 2: home tells you what’s missing and takes you to each step.',
          },
          {
            src: '/docs/flex-tutorial-04-invitar-conductor-en.webp',
            alt: 'Inviting a driver with their name and phone or email; the link shows up to copy or send by WhatsApp.',
            pie: 'Step 3: invite your drivers; you also see the link for WhatsApp.',
          },
          {
            src: '/docs/flex-tutorial-11-invitacion-conductor-en.webp',
            alt: 'The page the driver opens: who invites them and how to sign in to Divoox Driver.',
            pie: 'What your driver sees when they open the link.',
          },
          {
            src: '/docs/flex-tutorial-05-nuevo-envio-en.webp',
            alt: 'Form to create a shipment: recipient, address, packages and delivery method.',
            pie: 'Step 4: load your shipments one by one…',
          },
          {
            src: '/docs/flex-tutorial-06-importar-en.webp',
            alt: 'Importing shipments from a CSV sheet, with the accepted columns.',
            pie: '…or hundreds at once with a CSV sheet.',
          },
          {
            src: '/docs/flex-tutorial-07-etiquetas-en.webp',
            alt: 'Labels ready to print, with a QR code and a barcode.',
            pie: 'Step 5: print one label per package.',
          },
          {
            src: '/docs/flex-tutorial-09-nueva-ruta-en.webp',
            alt: 'Creating a route: shipments in stop order and the hub it leaves from.',
            pie: 'Step 6: build the route with its shipments and its hub.',
          },
          {
            src: '/docs/flex-tutorial-10-asignar-ruta-en.webp',
            alt: 'The route page, to assign it to your own driver or offer it.',
            pie: 'Step 7: assign it to your driver right there.',
          },
          {
            src: '/docs/flex-tutorial-08-rutas-en.webp',
            alt: 'The list of routes with their status: draft, assigned, in progress or finished.',
            pie: 'Step 8: follow all your routes in “Routes”.',
          },
          {
            src: '/docs/flex-tutorial-12-rastreo-en.webp',
            alt: 'Public tracking of a package with its tracking number.',
            pie: 'Recipients follow their package without installing anything.',
          },
        ],
        preguntas: [
          'How do I get started with Divoox Flex?',
          'Which app do my company, my drivers and my customers use?',
          'Does Divoox provide the drivers?',
          'How do I invite my drivers?',
        ],
        pasos: [
          'Register your company and your first hub in the business dashboard.',
          'Invite your drivers in “Drivers”.',
          'Load your shipments and print the labels.',
          'In “Routes”, create the route and assign it to your driver.',
          'Follow every delivery in “Routes”.',
        ],
        nota: 'Divoox Flex doesn’t charge for now. Each country has its own rules: in the United States, for example, the written address is enough and there’s no cash on delivery.',
      },
      {
        id: 'flex-company-and-team',
        titulo: 'Divoox Flex: your delivery business, your team and your hubs',
        resumen:
          'Divoox Flex is last-mile logistics for businesses: register your company, invite your team with permissions and create the hubs your packages leave from.',
        explicacion: [
          'Divoox Flex is for businesses that move many packages: an online store, a distributor, a courier company. From the panel (or from the Divoox app, under Delivery → “Logistics block”) you register your company with its real legal details —business name, legal name, country, currency, the country’s tax ID, registered address, legal representative and phone— and your first loading hub, and you become its owner.',
          'You invite your team by email with the role each person needs: operations admin, operator, finance or integration. The person receives a link that expires in seven days and works only with their own Divoox account, with a confirmed email. Nobody gets into your company just by registering an email address.',
          'Distribution hubs are the places packages leave from: a warehouse, a store, a pickup point. Each shipment can state its origin hub.',
          'Your drivers join by invitation: in “Drivers” you enter their name and phone or email. They get a text or email with the link, and you see it too so you can send it by WhatsApp. They install Divoox Driver, sign in with that same phone or email and accept. You assign routes directly to your own drivers; network drivers get an offer and accept it.',
        ],
        capturas: [
          {
            src: '/docs/flex-panel-inicio-en.webp',
            alt: 'A company’s home in the Divoox Flex dashboard.',
            pie: 'Your company home.',
          },
        ],
        preguntas: [
          'How do I register my company on Divoox Flex?',
          'How do I invite someone from my team?',
          'What can each role do?',
        ],
        pasos: [
          'Open the business panel and create your company account; register your company with its legal details and your first hub.',
          'In “Hubs”, register your first distribution hub with its address.',
          'In “Team”, type the person’s email, pick their role and send the invitation; they sign in with their account and accept.',
          'In “Drivers”, invite each driver with their name and phone or email; they accept in Divoox Driver.',
        ],
        nota: 'Commissions are charged from your wallet balance (see the guide on your wallet, top-ups, commissions and receipts).',
      },
      {
        id: 'flex-import-and-labels',
        titulo: 'Divoox Flex: create shipments, import packages from a sheet and label them',
        resumen:
          'Create shipments one at a time or import hundreds from a CSV file; every package gets its code, its label with QR and barcode, and its chain of custody.',
        explicacion: [
          'A shipment is one destination with one or more packages: who receives it, the address, the instructions and, if you want, your own order number as a reference.',
          'For many packages, import a CSV sheet. Columns can be in English or Spanish: reference, recipient, phone, address, latitude, longitude, instructions, packages, weight and description. Only recipient and address are required.',
          'First you see a preview: how many rows are valid and which have errors (an empty address, a reference repeated in the sheet or that already exists). You confirm and only the valid rows are created; the same sheet is never imported twice.',
          'Every package has a tracking code and a label with a QR code and a barcode. None of them carries private data: they are identifiers only your company can resolve in the panel.',
          'In each package’s details you see its chain of custody: created, received at hub, ready, loaded, in transit, delivered or returned, with the time and who recorded it.',
        ],
        capturas: [
          {
            src: '/docs/flex-panel-nuevo-envio-en.webp',
            alt: 'The form to create a shipment in the Divoox Flex dashboard.',
            pie: 'Create a shipment.',
          },
          {
            src: '/docs/flex-panel-etiquetas-en.webp',
            alt: 'Package labels with QR and barcode in Divoox Flex.',
            pie: 'The label with QR and barcode.',
          },
          {
            src: '/docs/flex-panel-custodia-en.webp',
            alt: 'A package’s chain of custody in the Divoox Flex dashboard: created, received at the hub, ready and assigned, each with its time and who recorded it.',
            pie: 'Each package’s chain of custody, step by step.',
          },
        ],
        preguntas: [
          'How do I import many packages at once?',
          'Which columns does the file accept?',
          'How do I print the labels?',
        ],
        pasos: [
          'In “Shipments” tap “New shipment” for a single one, or open “Import” and choose your CSV file.',
          'Review the preview, fix the rows with errors if you want, and confirm.',
          'In “Labels”, check the packages and tap “Print”: two per sheet, ready to stick.',
          'Track every package in “Packages” and record its steps from the details.',
        ],
      },
      {
        id: 'flex-api',
        titulo: 'Divoox Flex: the API to connect your own system',
        resumen:
          'If your business already runs its own system, it can create and query shipments and packages directly with an integration key, without the panel.',
        explicacion: [
          'In “API” you create an integration key. It is shown only once: copy it and store it in your system. Each key has scoped permissions (create shipments, read them, record steps, import, manage hubs and batches) and can never manage your team or money. You can revoke it at any time.',
          'The key travels in a header on every call. Calls that create something also require an idempotency key with a unique value per operation: if you repeat the same call, you get the same response with nothing duplicated. We hand the full technical reference, with paths and examples, to your integrator from the panel.',
          'Available operations: create one shipment or several in a single call (up to twenty-five), list and read shipments and packages, record a custody step, get label data, resolve a scanned code, import a sheet in two steps (preview and confirm) and manage draft batches and routes.',
          'There is a limit of sixty calls per minute per key. Errors come in plain words, in the language you ask for with the “x-idioma” header (en or es).',
          'The recipient can check the status of their package with its tracking code; that query shows only the status and dates, never personal data.',
        ],
        capturas: [
          {
            src: '/docs/flex-panel-claves-en.webp',
            alt: 'The “Integration keys (API)” screen in the Divoox Flex dashboard: the key’s name and the permissions it will have.',
            pie: 'You create one key per system and pick only the permissions it needs; it’s shown only once.',
          },
        ],
        preguntas: [
          'How do I connect my system to Divoox Flex?',
          'What can an API key do?',
          'How do I avoid creating duplicate shipments?',
        ],
        pasos: [
          'In your company panel open “API”, create a key with the permissions you need and copy it.',
          'Send your calls with your key and, on the ones that create things, with an idempotency key unique per operation.',
          'Create shipments with the recipient name, the address and the number of packages; store the codes that come back.',
          'Query each package’s status whenever you need it and record its steps from your system.',
        ],
        nota: 'Divoox can also notify your system of every change: set it up in “Integrations” (see “notifications, suggested order, capacity and operations metrics”).',
      },
      {
        id: 'calculator',
        titulo: 'Calculator: how much you earn and save with Divoox',
        resumen: 'A calculator for everyone: the restaurant, the driver, and the customer.',
        explicacion: [
          'On the “Calculator” page you pick who you are and move the numbers. Everything is calculated with the prices Divoox uses in the app today and with public market data, and the page shows where each number comes from.',
          'Restaurant: enter what you sell per month on delivery apps and see what you keep with Divoox, DoorDash, and Uber Eats on the equivalent plan. With your city’s size, how many restaurants are on Divoox, and the share of the market we reach, you also see how many monthly orders we can bring you.',
          'Driver: choose hours per day, days per week, deliveries per hour, your average tip, and distance, and see what you earn per delivery, per day, per week, and per month. Divoox pays the same in every city; what changes is how many orders there are per hour.',
          'Customer: with how many orders you place per month and how much you spend on food, see how much you save on the service fee versus the 15% DoorDash publishes in several cities.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-web-calculadora-restaurante-en.webp',
            alt: 'Divoox calculator for restaurants: with $10,000 in monthly sales, the restaurant keeps $9,250 with Divoox, $8,500 with DoorDash Basic, and $8,000 with Uber Eats Lite, plus the orders Divoox can bring based on its city.',
            pie: 'Restaurant: what you keep on each app and how many orders we can bring you.',
          },
        ],
        preguntas: [
          'How much does a restaurant earn with Divoox?',
          'How many customers can Divoox bring to my restaurant?',
          'How much does a driver earn per day with Divoox?',
          'How much do I save ordering with Divoox?',
          'How much does Divoox move in a city?',
        ],
        pasos: [
          'Go to divoox.com and tap “Calculator” in the top menu.',
          'Pick your tab: Restaurant, Driver, or Customer.',
          'Replace the numbers with yours. What you type is saved in your browser.',
          'To share a tab, copy the address: it carries the tab at the end.',
        ],
        nota: 'These are projections, not promises: they depend on how many people order in each city and how Divoox grows there.',
      },
      {
        id: 'team-training',
        titulo: 'Launch team training',
        resumen:
          'The reading list for everyone on the team: what to read, in what order, and what they should be able to explain at the end. It covers restaurants, drivers, customers and package companies.',
        explicacion: [
          'At every cold launch, the local team delivers tablets to restaurants, trains drivers, and helps the first customers. To do it well, everyone needs to know the product the way a customer does. These guides are the material: each one explains a feature with real screenshots, in English and Spanish.',
          'The assignment is to read the guides for their area, in order, and at the end be able to explain them in their own words to a restaurant, a driver, or a customer. Every guide has its own link: it can be sent in a message and opened on a phone.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-restaurante-verificacion-en.webp',
            alt: 'Owner and storefront verification in the restaurant dashboard.',
            pie: 'An example of what the team teaches during the restaurant visit.',
          },
        ],
        preguntas: ['What should each team member read before a launch?'],
        pasos: [
          'Whole team: “An order from start to finish,” “The Manager,” “The traffic light on every order,” and “Verified merchants and drivers.”',
          'Restaurant visits: “Put your restaurant on Divoox,” “Verify your restaurant,” “Your menu,” “Receiving orders and the alarm,” “Your dashboard,” “Gifts and marketing,” and “Daily summary and your wallet.”',
          'Driver training: “Start delivering,” “Verify your identity,” “Offers,” “Levels,” and “Your wallet.”',
          'Customer support: “How to place your first order,” “Track your order live,” “Cancel an order,” “My account,” and “Help from a real person.”',
          'Package companies (Divoox Flex), in this order: “your package company, your team and your hubs,” “create shipments, import packages from a spreadsheet and label them,” “each recipient’s exact location,” “assign routes and follow every delivery,” “My route: delivering company packages with Divoox Driver,” “cash on delivery, country by country,” “your wallet, top-ups, fees and receipts,” “notifications, suggested order, capacity and operations metrics,” and “track a package with its tracking number.”',
          'To finish: walk another team member through a full order, phone in hand, and what happens if the restaurant doesn’t answer.',
        ],
      },
    ],
  },
  {
    id: 'account',
    titulo: 'Your account',
    icono: 'proteccion',
    guias: [
      {
        id: 'create-account',
        titulo: 'Create your account',
        resumen:
          'One Divoox account to order, drive and run your restaurant, with the same email and password. It takes a minute.',
        explicacion: [
          'Divoox has three front doors, one for each way to use it. People who order food sign up in the Divoox app. Restaurants and other businesses create their account in the Divoox Merchant app or in the web dashboard. Drivers sign up in the Divoox Driver app.',
          'You have just one account. If you already drive and want to order, sign in to the Divoox app with the same email and password: the app offers “Activate my customer account.” If you already order and want to drive, sign in to Divoox Driver the same way and tap “Start my driver sign-up.” We explain it in “One account for everything.”',
          'All three ask for the same things: your name, where you live, your email, your phone, and a password, which you can check with the eye icon before saving. In the Divoox app and in Divoox Driver you go step by step, one question per screen, like in the big apps: “What’s your name?”, “Where do you live?”, “What’s your email?”, “What’s your mobile number?”, “Create your password,” and “Last step.” On “Where do you live?” you can tap “Use my location” and the app picks your city; if it can’t find it, you choose it. A green bar at the top shows how many steps are left, and “Back” and “Next” are at the bottom.',
          'Your mobile number is required: the account isn’t created without it. When you tap “Create my account,” the app takes you straight to “Confirm your cell phone,” with a 6-digit code by WhatsApp or SMS. Until you enter it, the account isn’t ready. If you close the app and come back, it asks for the code again; it doesn’t drop you on the home screen. If the code doesn’t arrive, you can ask for it by SMS, change the number, or contact support.',
          'If something is missing or wrong, the step doesn’t move on: the field turns red with what happened right next to it, and next to the button we tell you what to check. If the screen closes halfway, when you come back you’re on the same step with everything you typed (except your password, which we never save, for your security).',
          'Nothing is sent on its own. When you tap “Continue,” you see “Review your details”: your email at the top in large type, because that’s where we send the link to activate your account, and your other details below, each with “Edit.” If your email looks misspelled (for example, “gmial.com”), we suggest the right one and you fix it with one tap. Your account is created only when you tap “Create my account.” If something is wrong, tap “Edit” (or “Edit details”) and you’re back on the form with everything you typed, so you don’t start over.',
          'While you see “Review your details,” your account doesn’t exist yet: the screen says so at the top. If you leave there, nothing was created. And if a field is wrong when you tap “Next” or “Continue,” we tell you which one right next to the button (“Check what’s marked in red: Mobile phone”), so you don’t have to hunt for it.',
          'When you sign in, if something goes wrong we tell you exactly what happened. “There’s no account with that email” means no account was ever created with that email: check the spelling or tap “Create account,” and your email is already filled in. “That password isn’t correct” means the account exists but the password doesn’t match: tap “Forgot your password?” For your security, after several tries with the wrong password we pause sign-in to that account for 15 minutes.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-registro-en.webp',
            alt: 'First step of “Create account” in the Divoox app: the green “Step 1 of 6” bar, the question “What’s your name?”, the name typed in, the birthday, and the “Back” and “Next” buttons.',
            pie: 'You sign up step by step, starting with your name.',
          },
          {
            src: '/docs/registro-cliente-ciudad-ubicacion-en.webp',
            alt: 'The “Where do you live?” step with the “Choose your country” window and the “Use my location” button above the list of countries.',
            pie: 'If you don’t know your city’s name in the list, tap “Use my location” and the app picks it.',
          },
          {
            src: '/docs/recorrido-pasos-registro-cliente-error-en.webp',
            alt: 'The first step without a name: the field in red with “Enter your name.” and, next to the “Next” button, “Check what’s marked in red: Name.”',
            pie: 'If something is missing, the step doesn’t move on and we tell you what to check.',
          },
          {
            src: '/docs/recorrido-pasos-registro-cliente-3-en.webp',
            alt: 'The “What’s your mobile number?” step with the phone’s country, the number, and the box to get text messages.',
            pie: 'One question per screen; the green bar shows how much is left.',
          },
          {
            src: '/docs/recorrido-pasos-registro-cliente-5-en.webp',
            alt: 'The “Last step” with the optional invite code, the terms box checked, and the “Continue” button.',
            pie: 'On the last step you accept the terms and go on to review your details.',
          },
          {
            src: '/docs/recorrido-restaurante-registro-en.webp',
            alt: 'Form to create a restaurant account in the Divoox dashboard, with your name, email, phone, and password.',
            pie: 'Merchants create their account in the web dashboard or in the app.',
          },
          {
            src: '/docs/recorrido-repartidor-registro-en.webp',
            alt: 'First step of “Create account” in Divoox Driver: the green “Step 1 of 5” bar, “What’s your name?”, and the “Back” and “Next” buttons.',
            pie: 'Drivers sign up the same way, step by step, in the Divoox Driver app.',
          },
          {
            src: '/docs/recorrido-registro-revisa-tus-datos-en.webp',
            alt: 'The “Review your details” screen with the email at the top in large type, your name and mobile phone below, each with “Edit,” and the “Create my account” and “Edit details” buttons.',
            pie: 'Before your account is created you review your details; your email is at the top in large type.',
          },
          {
            src: '/docs/acceso-correo-sin-cuenta-en.webp',
            alt: 'Divoox “Sign in” screen with the message “There’s no account with that email.” under the email and a “Create account” button under “Sign in.”',
            pie: 'If the email has no account we say so, and “Create account” creates it with that same email.',
          },
          {
            src: '/docs/acceso-clave-incorrecta-en.webp',
            alt: 'Divoox “Sign in” screen with the message “That password isn’t correct.” under the password and a “Forgot your password?” button under “Sign in.”',
            pie: 'If the account exists but the password doesn’t match, “Forgot your password?” is right there.',
          },
        ],
        preguntas: [
          'How do I sign up for Divoox?',
          'How do I create a restaurant account?',
          'How do I create a driver account?',
        ],
        pasos: [
          'To order: open the Divoox app, tap “New here? Create your account,” fill in your details (name, where you live, email, mobile number, and password), tap “Continue,” check that your email is spelled right, and tap “Create my account.” When you create it, confirm your mobile number with the 6-digit code; until you enter it, the account isn’t ready. If you add your birthday, your favorite restaurants can send you a gift.',
          'For your restaurant: go to divoox.com, tap “Dashboard,” then “Restaurant not on Divoox yet? Create your account,” and fill in your details.',
          'To deliver: open the Divoox Driver app, tap “New here? Create your account,” and fill in your details.',
          'Your email is confirmed in the background. Meanwhile, you can already use Divoox.',
        ],
      },
      {
        id: 'zone-group',
        titulo: 'Your zone group: the welcome when you create your Divoox account',
        resumen:
          'When you create your account in the Divoox app or on the web, we welcome you to Divoox in your city and invite you to your zone WhatsApp group, where we explain how to get started. After that it is under "My account", in "Your zone group".',
        explicacion: [
          'When you finish creating your account, the app shows "Welcome to Divoox in" and your city name, once, with the invitation to your zone WhatsApp group.',
          'Tap "Join the group": WhatsApp opens with the group. There the Divoox team in your city, with the Zone Manager, explains how to order, which services are available and what is new in your zone.',
          'If you would rather join later, tap "Not now". The screen does not show again, in the app or on the web.',
          'The group is always at hand: open "My account" and tap "Your zone group".',
          'The screen only shows if your zone has its WhatsApp group. If your city does not have one yet, you see nothing and the app works the same.',
        ],
        capturas: [
          {
            src: '/docs/bienvenida-grupo-app-en.webp',
            alt: 'The welcome in the Divoox app after creating the account: the WhatsApp icon, "Welcome to Divoox in Sample City", the invitation to the group and the "Join the group" and "Not now" buttons.',
            pie: 'It shows once, when you create your account. The data in the image is sample data.',
          },
          {
            src: '/docs/bienvenida-grupo-app-cuenta-en.webp',
            alt: '"My account" in the Divoox app with "Your zone group" at the top, with the WhatsApp icon and "Divoox Sample City, on WhatsApp".',
            pie: 'Always under "My account": "Your zone group".',
          },
        ],
        preguntas: [
          'How do I join the Divoox WhatsApp group in my city?',
          'Where do I find my zone group?',
          'Why did the group invitation not show up?',
        ],
        pasos: [
          'Create your account in the Divoox app or on the web.',
          'On the welcome screen, tap "Join the group".',
          'To go back to the group: "My account" → "Your zone group".',
        ],
      },
      {
        id: 'map-colors',
        titulo: 'Map colors: day and night',
        resumen:
          'The Divoox map switches on its own: blue by day, dark at night. If you’d rather keep one, choose it in your account.',
        explicacion: [
          'Every Divoox map (tracking your order or your ride, the map where you set your address, the pickup locations map, and the ones in Divoox Driver) has two styles. By day it uses blue tones with crisp white streets. At night it turns dark, with main roads in light blue, so the screen is easy on your eyes.',
          'The switch is automatic: the map knows when the sun sets and rises in the place you’re looking at. It also turns dark if your phone or computer is in dark mode.',
          'Your driver always shows up as the Divoox symbol, which stands out just as well on the day map and on the night map. Your home and the restaurant keep their usual pins.',
        ],
        capturas: [
          {
            src: '/docs/mapa-ajuste-cuenta-en.webp',
            alt: 'The account screen in the Divoox app with the “Map colors” card and its three options: Automatic, Light, and Dark.',
            pie: 'In your account, choose Automatic, Light, or Dark.',
          },
          {
            src: '/docs/mapa-dia-en-camino-en.webp',
            alt: 'An order being tracked on the daytime map, in blue tones, with the driver shown as the Divoox symbol.',
            pie: 'By day: blue tones and white streets.',
          },
          {
            src: '/docs/mapa-noche-en-camino-en.webp',
            alt: 'The same tracking screen on the night map, in dark tones with main roads in light blue.',
            pie: 'At night: dark, with main roads in light blue.',
          },
          {
            src: '/docs/mapa-ajuste-conductor-en.webp',
            alt: 'The Divoox Driver profile screen with the “Map colors” card and its three options.',
            pie: 'In Divoox Driver, the setting is under “Account” → “My details and vehicle.”',
          },
        ],
        preguntas: [
          'Why did the map turn dark?',
          'How do I keep the map always light?',
          'How do I turn on night mode for the map?',
        ],
        pasos: [
          'Open your account: in the Divoox app, the “My account” tab; in Divoox Driver, the “Account” tab and then “My details and vehicle.”',
          'Find the “Map colors” card.',
          'Tap “Automatic” to let it switch by time of day, “Light” to keep it on day, or “Dark” to keep it on night.',
          'Done: every map changes right away, and your choice is saved on that phone or browser.',
          'On iPhone, the app uses Apple’s map: it switches between light and dark the same way, in Apple’s own colors.',
        ],
      },
      {
        id: 'install-from-browser',
        titulo: 'Install Divoox from your phone’s browser',
        resumen:
          'No app store needed: open Divoox in Chrome or Safari, add it to your Home Screen, and it opens full screen, like an app.',
        explicacion: [
          'All three Divoox apps also work in your phone’s browser: Divoox to order (divoox.com/app), Divoox Driver to deliver (divoox.com/driver), and Divoox Merchant for your restaurant (divoox.com/restaurant). On iPhone it’s how you get Divoox without downloading anything, and on Android it’s for anyone who’d rather not install from a store.',
          'Once it’s on your Home Screen, it has its own name, icon, and color, and it opens full screen, without the browser bar. You sign in with the same account as always.',
          'Notifications: installed from the browser, Divoox can also notify you with the app closed, if you allow it. Merchants see the explanation when they sign in, drivers when they go online, and customers after placing an order: tap “Turn on notifications” and accept your phone’s prompt. We never ask until you tap the button.',
          'On Android (Chrome), notifications work in the browser or with the app on your Home Screen. On iPhone (iOS 16.4 or later), they only work with Divoox added to your Home Screen and opened from that icon: in Safari, without adding it, they don’t exist, and the app tells you so in one line. If you said no, turn them back on in the site settings (the lock next to the address) or, on iPhone, in Settings, Notifications, Divoox.',
          'If you don’t allow notifications (or on iPhone without adding Divoox to your Home Screen), you won’t get them: in that case keep Divoox open to see each new order. Also, installed this way, drivers don’t share their location with the screen off (keep the app open while delivering), and the restaurant’s pickup code is typed in instead of scanned with the camera. On Android, the Google Play app has none of these limits.',
        ],
        capturas: [
          {
            src: '/docs/iphone-web-abrir-en.webp',
            alt: 'Safari on an iPhone with Divoox open at divoox.com/app.',
            pie: '1. Open divoox.com/app in Safari (to drive, divoox.com/driver).',
          },
          {
            src: '/docs/iphone-web-menu-en.webp',
            alt: 'The Safari menu open with Share at the top.',
            pie: '2. Tap the three-line button next to the address, then “Share.”',
          },
          {
            src: '/docs/iphone-web-vermas-en.webp',
            alt: 'The Safari share options with Add to Home Screen.',
            pie: '3. Tap “View More,” then “Add to Home Screen.”',
          },
          {
            src: '/docs/iphone-web-agregar-en.webp',
            alt: 'The Add to Home Screen window with the name Divoox, the address divoox.com/app, Open as Web App turned on, and the Add button.',
            pie: '4. Leave “Open as Web App” on and tap “Add.”',
          },
          {
            src: '/docs/iphone-web-inicio-en.webp',
            alt: 'The iPhone Home Screen with the Divoox icon.',
            pie: '5. Done: Divoox is on your Home Screen and opens like an app.',
          },
          {
            src: '/docs/recorrido-instalar-cliente-navegador-en.webp',
            alt: 'The Divoox app open in a phone browser, with “Deliver to,” the search bar, and the “Sign in to order” card.',
            pie: 'Divoox for ordering, open in your phone’s browser.',
          },
          {
            src: '/docs/recorrido-instalar-driver-navegador-en.webp',
            alt: 'The Divoox Driver app open in a phone browser, on the sign-in screen with the “For drivers” label.',
            pie: 'Divoox Driver, for delivering, also opens from the browser.',
          },
          {
            src: '/docs/recorrido-instalar-restaurante-navegador-en.webp',
            alt: 'The Divoox Merchant app open in a phone browser, on the sign-in screen with the restaurant’s email and password.',
            pie: 'Divoox Merchant, to get your restaurant’s orders.',
          },
          {
            src: '/docs/recorrido-avisos-web-android-en.webp',
            alt: 'The Divoox Merchant app in the browser with the card “Know about every order, even with the app closed,” the green “Turn on notifications” button, and “Not now.”',
            pie: 'Before asking for permission, the app explains what notifications are for. Your phone’s prompt only appears when you tap “Turn on notifications.”',
          },
          {
            src: '/docs/recorrido-avisos-web-iphone-en.webp',
            alt: 'The same card on an iPhone, explaining that notifications work with Divoox added to the Home Screen.',
            pie: 'On iPhone, first add Divoox to your Home Screen and open it from that icon.',
          },
          {
            src: '/docs/recorrido-web-avisos-restaurante-computadora-en.webp',
            alt: 'The Divoox Merchant panel open on a computer with the card “Know about every order, even with the app closed,” the green “Turn on notifications” button, and “Not now.”',
            pie: 'On the restaurant’s computer, the same card: notifications arrive even with the tab closed.',
          },
        ],
        preguntas: [
          'How do I install Divoox on my iPhone if it isn’t in the App Store?',
          'Can I use Divoox without downloading it from a store?',
          'How do I add Divoox to my Home Screen?',
          'What doesn’t work in the browser version?',
          'Do I get notifications with Divoox installed from the browser?',
        ],
        pasos: [
          'Open your app’s address in your phone’s browser: divoox.com/app to order, divoox.com/driver to deliver, or divoox.com/restaurant for your restaurant.',
          'On iPhone (Safari): tap the three-line button next to the address, then “Share,” “View More,” and “Add to Home Screen.” Leave “Open as Web App” on and tap “Add.”',
          'On Android (Chrome): tap the three dots in the top right, choose “Install app” or “Add to Home screen,” and confirm.',
          'Find the Divoox icon on your Home Screen and open it: it opens full screen. Sign in with your account.',
          'When the app explains it, tap “Turn on notifications” and accept: that way orders reach you with the app closed. If you deliver, still keep Divoox open while you work so your location keeps coming through.',
        ],
        nota: 'The Share, Add to Home Screen, and Install app menus belong to your phone and their names can vary a little by version. If you don’t see them, update your browser.',
      },
      {
        id: 'password',
        titulo: 'Recover your account by WhatsApp or email',
        resumen:
          'We send you a 6-digit code by WhatsApp (the fastest way) or by email. It expires in 5 minutes and works only once.',
        capturas: [
          {
            src: '/docs/recuperar-cuenta-inicio-en.webp',
            alt: 'Divoox “Recover your account” page with “With my cell phone” and “With my email,” the country code, the cell phone box, the “By WhatsApp” (Recommended) and “By email” options, and the “Send me the code” button.',
            pie: 'Enter your cell phone or your email and choose how to get the code. WhatsApp comes first.',
          },
          {
            src: '/docs/recuperar-cuenta-codigo-en.webp',
            alt: 'Divoox “Enter the code” page with the notice that the code expires in 5 minutes, the “6-digit code” box, the “Verify the code” button and, under “Didn’t get it?”, the “Send it by text” and “Send it by email” buttons.',
            pie: 'Enter the code. Didn’t get it? Ask for it by text or by email with one tap.',
          },
          {
            src: '/docs/recuperar-cuenta-clave-en.webp',
            alt: 'Divoox “Create your new password” page with “New password” and “Repeat the password,” each with the eye icon to show it, and the “Save password” button.',
            pie: 'Create your new password. The eye icon shows what you type.',
          },
          {
            src: '/docs/recorrido-restaurante-clave-en.webp',
            alt: '“Password” card in Divoox settings with the current password, the new one, and its repeat, each with the eye icon to show it.',
            pie: 'If you remember it, change it in “Settings,” with the eye icon to see what you type.',
          },
        ],
        preguntas: [
          'What if I forgot my password?',
          'How do I recover my account by WhatsApp?',
          'How do I change my password?',
        ],
        pasos: [
          'On the sign-in screen, tap “Forgot your password?”',
          'Tap “With my cell phone” or “With my email” and enter it. For your cell phone, choose the country first.',
          'Choose how to get the code. “By WhatsApp” is the fastest: the message comes with a “Copy code” button. “By email” is handy if you’re abroad. Tap “Send me the code.”',
          'Enter the 6-digit code and tap “Verify the code.” It expires in 5 minutes and works only once.',
          'Didn’t get it? Tap “Send it by text” or “Send it by email.” You’re never stuck.',
          'If your cell phone is on more than one account (for example, your customer and your Driver accounts), choose which one to recover.',
          'Enter your new password twice and tap “Save password.” We sign out the open sessions and let you know on your other channel that it changed.',
        ],
        nota: 'For your security, the page never says whether a cell phone or an email has an account: it always answers “If the account exists, we sent you a code.” The code only goes to a cell phone or an email that’s already confirmed. You can ask for up to 3 codes an hour and enter it up to 5 times. If you don’t have an account, tap “Create account.”',
      },
      {
        id: 'confirm-email',
        titulo: 'Confirm your email',
        resumen:
          'Your account is ready once your cell phone is confirmed with a code. You confirm your email later, whenever you like: a banner reminds you without holding you up.',
        capturas: [
          {
            src: '/docs/recorrido-cliente-aviso-correo-en.webp',
            alt: 'Divoox app home screen with the “Confirm your email” banner, the address the link was sent to, “You can keep using the app: confirm it whenever you like,” “Send the link again,” and “Wrong email? Change it.”',
            pie: 'After you create your account, the home screen reminds you to confirm your email with a banner that doesn’t get in the way.',
          },
          {
            src: '/docs/recorrido-cliente-franja-cambiar-correo-en.webp',
            alt: 'The “Confirm your email” banner open with the “New email” and “Your password, to confirm” fields and the “Change email and send the link” button.',
            pie: 'Typed the wrong email? Change it right there, with your password.',
          },
          {
            src: '/docs/recorrido-cliente-franja-correo-verificado-en.webp',
            alt: 'Divoox app home screen with the green notice “Your email is verified.”',
            pie: 'Once you tap the link in the email, the banner turns green on its own.',
          },
          {
            src: '/docs/recorrido-repartidor-franja-correo-en.webp',
            alt: 'Divoox Driver home screen with the “Confirm your email” banner above the rest of the sign-up steps.',
            pie: 'Divoox Driver works the same way: keep going with your sign-up and confirm your email whenever you like.',
          },
          {
            src: '/docs/recorrido-cliente-confirma-correo-en.webp',
            alt: '“Confirm your email” screen in the Divoox app with the address the link was sent to and the buttons “I already confirmed it,” “Send the link again,” and “Wrong email? Change it.”',
            pie: 'Only if your cell phone couldn’t be confirmed with a code does the app ask for a confirmed email before you pay.',
          },
          {
            src: '/docs/recorrido-restaurante-correo-en.webp',
            alt: '“Email” card in Divoox settings with the notice “Your email isn’t confirmed yet” and the “Send the link again” link.',
            pie: 'In “Settings” you see whether your email is confirmed and can ask for the link again.',
          },
        ],
        preguntas: [
          'How do I confirm my email?',
          'I didn’t get the confirmation email. What do I do?',
          'Can I order without confirming my email?',
        ],
        pasos: [
          'Browse restaurants and menus without an account. When you’re ready to pay, sign in or create your account.',
          'When you create your account, confirm your cell phone with the 6-digit code you get by WhatsApp or text. That’s all your account needs: you can order and pay right away.',
          'Your email is confirmed in the background. On the home screen you’ll see the “Confirm your email” banner with the address you typed; you can keep using the app. Look in that inbox for “Confirm your Divoox email” (check spam too) and tap the link on your phone. On the page that opens, tap “Open the Divoox app.”',
          'The app notices on its own and the banner says “Your email is verified.” Confirming it makes sure your receipts and account notices reach you.',
          'Didn’t get it, or did it expire? Tap “Send the link again” in the banner: we send you a new link, even if the previous one already expired (each link lasts two days).',
          'Typed the wrong email? Tap “Wrong email? Change it,” enter the right one and your password, and we’ll send the link there.',
          'If the address doesn’t exist or can’t receive mail, the banner tells you in red (“We couldn’t deliver the email to this address”) and opens the box to change it. If the email couldn’t go out because of a problem on our side, we tell you that too and you can try again in a few minutes: you’ll never see “We sent you a new link” when it didn’t go out.',
          'If your cell phone couldn’t be confirmed because the code has no way to reach you, the app asks for a confirmed email when you go to pay, on the “Confirm your email” screen. Once you tap the link, it says “Your email is verified” and you go on with your order.',
        ],
      },
      {
        id: 'text-messages',
        titulo: 'Text messages (SMS): how to opt in or out',
        resumen:
          'A separate, unchecked box when you create your account and in “My account.” You only get account and order texts if you check it yourself.',
        capturas: [
          {
            src: '/docs/sms-consentimiento-en.webp',
            alt: 'Divoox “Create account” screen with the terms checkbox and a separate, unchecked “Text messages (SMS)” checkbox.',
            pie: 'The text message box is separate from the terms box and starts unchecked.',
          },
        ],
        preguntas: [
          'How do I stop text messages from Divoox?',
          'Do I have to accept texts to order?',
        ],
        pasos: [
          'When you create your account you’ll see two boxes. The first one accepts the Terms and the Privacy Policy. The second one, “Text messages (SMS),” is separate and starts unchecked.',
          'If you check it, Divoox texts you about your account and orders: verification codes, order status, and delivery updates. We don’t send marketing by text.',
          'It’s optional: you can create your account and order without checking it. You still get updates inside the app.',
          'To change your mind, go to “My account” and check or uncheck the text message box. You can also reply STOP to any message to opt out, START to opt back in, and HELP for help.',
          'Message frequency depends on your orders, and message and data rates from your carrier may apply. More details at divoox.com/sms-consent.',
        ],
      },
      {
        id: 'delete',
        titulo: 'Delete your account',
        resumen:
          'From the three dots in “My account,” without leaving the app. Your personal data is removed.',
        capturas: [
          {
            src: '/docs/recorrido-cliente-borrar-cuenta-en.webp',
            alt: '“Delete account” window inside the Divoox app, with the word DELETE typed and the “Delete my account” button.',
            pie: 'Type DELETE and tap “Delete my account.” Everything happens inside the app.',
          },
          {
            src: '/docs/recorrido-cliente-cuenta-borrada-en.webp',
            alt: '“Your account was deleted” notice with the “OK” button.',
            pie: 'The app confirms your account was deleted.',
          },
          {
            src: '/docs/recorrido-web-borrar-cuenta-en.webp',
            alt: '“Delete your Divoox account” page with the “Delete my account now” button and the first option explained.',
            pie: 'Without the app, you can also delete it from this page.',
          },
        ],
        preguntas: ['How do I delete my account?'],
        pasos: [
          'In the app, go to “My account,” open the three dots, and tap “Delete my account.”',
          'A small window opens on top, without leaving the app. Type DELETE and tap “Delete my account.”',
          'The app tells you “Your account was deleted.” When you tap “OK,” you’re back at the sign-in screen.',
          'Your name, email, phone, birthday, order addresses, and rating comments are deleted. Order amounts remain without your name, for tax obligations. This can’t be undone.',
          'Without the app: email soporte+divoox@windoce.com from your account’s email and we’ll delete it within 30 days.',
        ],
      },
      {
        id: 'send-screenshot-to-support',
        titulo: 'How to send a screenshot to support',
        resumen:
          'In “My help cases” you can attach up to three screenshots per message, so our team sees exactly what you see.',
        explicacion: [
          'A screenshot is worth many words: it shows the error, the order or the screen just as you see it. Divoox keeps it private: the support team sees it, through a link that expires, and our assistant reads it too, unless you chose to be helped by a person (in the app, only if you gave your permission).',
          'First take the screenshot on your phone: on iPhone, press the side button and volume up together; on Android, power and volume down together. It goes to your gallery.',
          'Open your case in “My help cases” (customers: in your account; drivers: in Support; restaurants: in Settings) and tap “Attach screenshot.” Pick up to three images from your gallery.',
          'Before sending you see a thumbnail of each one; if you picked the wrong one, tap “Remove.” You can write a message or send just the screenshots.',
          'JPG, PNG and WebP are accepted, up to 10 MB each. Before we store them we remove the hidden data (the location and the phone model). From the app, the iPhone already sends them as JPG. We don’t store HEIC photos (the iPhone format) because they carry your location: if you send one from the web, we tell you right away; send it as JPG (on the iPhone: Settings → Camera → Formats → Most Compatible) or take a screenshot. If the signal drops while uploading, what you wrote and the screenshots stay on screen so you can try again.',
        ],
        capturas: [
          {
            src: '/docs/cliente-casos-ayuda-en.webp',
            alt: 'My help cases in My account in the Divoox app, with an answered case.',
            pie: 'Your help cases are in My account, with their status.',
          },
          {
            src: '/docs/cliente-caso-con-captura-en.webp',
            alt: 'An open help case with the attached screenshot and support’s reply.',
            pie: 'Attach up to three screenshots per message and support replies in the same case.',
          },
        ],
        preguntas: [
          'How do I send a screenshot to support?',
          'Who can see my screenshots?',
          'How many screenshots can I send?',
        ],
        pasos: [
          'Take a screenshot of what you want to show.',
          'Open your case in “My help cases.”',
          'Tap “Attach screenshot” and pick up to three images.',
          'Check the thumbnails and tap “Send.”',
        ],
        nota: 'Your screenshots are never published: the Divoox support team sees them and so does our assistant, unless you chose to be helped by a person (in the app, only if you gave your permission).',
      },
      {
        id: 'support',
        titulo: 'Help from a real person, with your own link',
        resumen:
          'Report a problem from the app or write to us: every case gets its own private conversation, and we email you every time we reply.',
        explicacion: [
          'When something goes wrong, the last thing you want is to repeat the story. That’s why every report opens a case with its own private link: there you see what you wrote and what we answered, and you can reply anytime, from any device.',
          'The link is long on purpose so nobody can guess it, and it never shows up in search engines. If the report is about an order, the order number travels with it: no need to explain.',
          'Merchants also have a help bubble in their dashboard, with instant answers and the option to talk to a person.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-cliente-ticket-en.webp',
            alt: 'Private conversation of a Divoox report: the customer’s message and the Divoox team’s reply, with the box to answer.',
            pie: 'Your case has its own private page: read our reply and answer right there.',
          },
          {
            src: '/docs/recorrido-version-cliente-en.webp',
            alt: 'Bottom of “My account” in the Divoox customer app, with the gray “Version … · commit” line below “Sign out.”',
            pie: 'Customers: the version is at the bottom of “My account.”',
          },
          {
            src: '/docs/recorrido-version-driver-en.webp',
            alt: 'Bottom of “My details and vehicle” in Divoox Driver, with the gray “Version … · commit” line below “Your account.”',
            pie: 'Drivers: under “Account” → “My details and vehicle,” at the bottom.',
          },
          {
            src: '/docs/recorrido-version-restaurante-app-en.webp',
            alt: 'Bottom of “More” in the Divoox Merchant app, with the gray “Version … · commit” line below “Sign out.”',
            pie: 'Merchants: at the bottom of “More.”',
          },
        ],
        preguntas: [
          'How do I talk to a person at Divoox?',
          'How do I report a problem with an order?',
        ],
        pasos: [
          'From an order, tap “Problems with your order? Tell us.” Drivers: “I have a problem.” Merchants: the order’s three-dot menu, “Report a problem.”',
          'Describe what happened and send it. You get an email with the link to your case.',
          'When we reply, we notify your phone and email you “We replied to your case” with its number.',
          'In the app, open “My help cases” (in your account; drivers: in Support; restaurants: in Settings) to read the reply and answer without leaving the app.',
          'You can also write to soporte+divoox@windoce.com (drivers: soporte+divoox.driver@windoce.com; restaurants: soporte+divoox.restaurantes@windoce.com).',
          'If we ask which version you have: it’s at the bottom of your account, in gray, for example “Version 0.1.47 (47)”: the last number changes with every app store update (drivers: at the bottom of Profile; restaurants: at the bottom of More). On the web, in the page footer.',
        ],
      },
      {
        id: 'social-media',
        titulo: 'Follow us: Facebook, Instagram, TikTok and YouTube',
        resumen:
          'Divoox posts its videos and news on Facebook, Instagram, TikTok and YouTube. The four icons are in the website footer and in your account, in all three apps.',
        explicacion: [
          'On the website, at the bottom of every page, the “Follow us” block has the four icons. On the home page, above the footer, the “Watch our videos” strip has the same ones.',
          'Each icon opens the official Divoox account in a new tab, without closing the page you were on.',
          'In the apps (Divoox, Divoox Driver and Divoox Merchant), the “Follow us on social media” row is at the bottom of your account, right before “Sign out.” Customers: My account. Drivers: Profile. Merchants: More.',
          'When you tap an icon on your phone, that network’s app opens if you have it installed; if not, it opens in the browser.',
        ],
        capturas: [
          {
            src: '/docs/recorrido-web-redes-pie-en.webp',
            alt: 'Divoox website footer with the “Follow us” block and the Facebook, Instagram, TikTok and YouTube icons.',
            pie: 'On the website: “Follow us,” at the bottom of every page.',
          },
          {
            src: '/docs/recorrido-web-redes-franja-en.webp',
            alt: 'The “Watch our videos” strip on the Divoox home page with the four social media icons.',
            pie: 'On the home page: “Watch our videos,” above the footer.',
          },
          {
            src: '/docs/recorrido-version-cliente-en.webp',
            alt: 'My account in the Divoox app with the “Follow us on social media” row and its four icons, before “Sign out.”',
            pie: 'Customers: at the bottom of My account.',
          },
          {
            src: '/docs/recorrido-version-driver-en.webp',
            alt: 'Divoox Driver Profile with the “Follow us on social media” row before “Sign out.”',
            pie: 'Drivers: at the bottom of Profile.',
          },
          {
            src: '/docs/recorrido-version-restaurante-app-en.webp',
            alt: 'The More tab of the Divoox Merchant app with the “Follow us on social media” row before “Sign out.”',
            pie: 'Merchants: at the bottom of More.',
          },
        ],
        preguntas: [
          'Is Divoox on Instagram?',
          'Where can I watch Divoox videos?',
          'How do I follow Divoox on TikTok or YouTube?',
        ],
        pasos: [
          'On the website: scroll to the footer and tap the network’s icon under “Follow us.”',
          'In the app: open your account (My account, Profile or More) and scroll to “Follow us on social media.”',
          'Tap the icon: the network’s app or the browser opens.',
        ],
      },
    ],
  },
];

/**
 * C-DOCS-MOTO y C-DOCS-SEMANA (14 nov 2026): las guías que viven en su propio archivo, con capturas
 * reales, se suman al final de su sección: Moto y Carro (pasajero en «Para pedir», conductor en
 * «Repartidores») y las demás de la semana, cada una en la sección que dice su archivo.
 */
function conExtras(secciones: SeccionDocs[], idioma: Idioma): SeccionDocs[] {
  const moto = idioma === 'es' ? GUIAS_MOTO.es : GUIAS_MOTO.en;
  const carro = idioma === 'es' ? GUIAS_CARRO.es : GUIAS_CARRO.en;
  const extras = new Map(Object.entries(idioma === 'es' ? GUIAS_SEMANA.es : GUIAS_SEMANA.en));
  const de = (id: SeccionDocs['id']) => extras.get(id) ?? [];
  // C-MISMA-RUTA: entra en Docs cuando sus capturas reales existen (ver mismaRuta.ts).
  const mismaRuta = MISMA_RUTA_PUBLICADA
    ? [idioma === 'es' ? GUIA_MISMA_RUTA.es : GUIA_MISMA_RUTA.en]
    : [];
  // C-VIAJES-FIJOS: conductor de confianza y viajes fijos (pasajero) y clientes fijos (conductor).
  const vf = idioma === 'es' ? GUIAS_VIAJES_FIJOS.es : GUIAS_VIAJES_FIJOS.en;
  const fijosPasajero = VIAJES_FIJOS_PUBLICADA ? [vf.confianza, vf.fijos] : [];
  const fijosConductor = VIAJES_FIJOS_PUBLICADA ? [vf.conductor] : [];
  // C-LINEAS-TAXI: «Registra tu línea» y «Tu línea en Divoox Driver», con capturas reales (ver lineas.ts).
  const lin = idioma === 'es' ? GUIAS_LINEAS.es : GUIAS_LINEAS.en;
  const lineasDocs = LINEAS_PUBLICADA ? [lin.registro, lin.conductor] : [];
  // C-PERFIL-PERU: pagar y cobrar con Yape o Plin, recargar con tarjeta y los papeles de Perú (ver peru.ts).
  const pe = idioma === 'es' ? GUIAS_PERU.es : GUIAS_PERU.en;
  const peruPasajero = PERU_PUBLICADA ? [pe.pagar] : [];
  const peruConductor = PERU_PUBLICADA ? [pe.cobrar, pe.recargar, pe.papeles] : [];
  // C-ESPERA-VEHICULO: la espera de cada servicio, con sus capturas reales.
  const espera = idioma === 'es' ? GUIA_ESPERA.es : GUIA_ESPERA.en;
  // C-PROMO-CONDUCTOR-FUNDADOR: «El Aguinaldo Divoox», para el cliente y para el conductor.
  const aguinaldo = idioma === 'es' ? GUIAS_AGUINALDO.es : GUIAS_AGUINALDO.en;
  // C-AVISOS-VIAJE: qué avisos recibe el pasajero en cada paso de su viaje.
  const avisosViaje = idioma === 'es' ? GUIA_AVISOS_VIAJE.es : GUIA_AVISOS_VIAJE.en;
  // C-CANCELACION-JUSTA: cuándo es gratis cancelar y cómo cobra el conductor las cancelaciones.
  const cancelacion = idioma === 'es' ? GUIAS_CANCELACION.es : GUIAS_CANCELACION.en;
  // C-AVISOS-COMIDA y C-SALDO-BAJO: «Qué avisos recibes», una guía por actor.
  const avisosActor = idioma === 'es' ? GUIAS_AVISOS_QUE_RECIBES.es : GUIAS_AVISOS_QUE_RECIBES.en;
  // C-QUIEN-PAGA-VIAJES: la tarifa de servicio de Divoox, para el pasajero y para el conductor.
  const ts = idioma === 'es' ? GUIAS_TARIFA_SERVICIO.es : GUIAS_TARIFA_SERVICIO.en;
  const tarifaPasajero = TARIFA_SERVICIO_PUBLICADA ? [ts.pasajero] : [];
  const tarifaConductor = TARIFA_SERVICIO_PUBLICADA ? [ts.conductor] : [];
  // C-ESPERA-PUNTOS: los puntos por esperar al conductor pagan el Servicio Divoox.
  const esperaPuntos = ESPERA_PUNTOS_PUBLICADA
    ? [idioma === 'es' ? GUIA_ESPERA_PUNTOS.es : GUIA_ESPERA_PUNTOS.en]
    : [];
  // C-PRECIO-ZONA: el precio fijo de la zona (etiquetas de ruta) y la ida y vuelta.
  const precioZona = PRECIO_ZONA_PUBLICADA
    ? [idioma === 'es' ? GUIA_PRECIO_ZONA.es : GUIA_PRECIO_ZONA.en]
    : [];
  // C-FOTO-CARA-A-LA-VISTA y C-QUE-TE-FALTA: la foto de la cara y «qué te falta para recibir carreras».
  const fc = idioma === 'es' ? GUIAS_FOTO_CARA.es : GUIAS_FOTO_CARA.en;
  const fotoCara = FOTO_CARA_PUBLICADA ? [fc.cara, fc.falta] : [];
  // C-CUENTA-UNICA: «Una cuenta para todo» y los restaurantes de una persona, con capturas reales.
  const cu = idioma === 'es' ? GUIAS_CUENTA_UNICA.es : GUIAS_CUENTA_UNICA.en;
  const cuentaUnica = CUENTA_UNICA_PUBLICADA ? [cu.cuenta] : [];
  const restaurantesUnica = CUENTA_UNICA_PUBLICADA ? [cu.restaurantes] : [];
  // C-CAMBIAR-DESTINO: cambiar el destino con el viaje en curso (pasajero) y el aviso (conductor).
  const cd = idioma === 'es' ? GUIAS_CAMBIAR_DESTINO.es : GUIAS_CAMBIAR_DESTINO.en;
  const destinoPasajero = CAMBIAR_DESTINO_PUBLICADA ? [cd.pasajero] : [];
  const destinoConductor = CAMBIAR_DESTINO_PUBLICADA ? [cd.conductor] : [];
  // C-MOVER-RECOGIDA: mover el punto de recogida (pasajero) y el aviso (conductor).
  const mr = idioma === 'es' ? GUIAS_MOVER_RECOGIDA.es : GUIAS_MOVER_RECOGIDA.en;
  const recogidaPasajero = MOVER_RECOGIDA_PUBLICADA ? [mr.pasajero] : [];
  const recogidaConductor = MOVER_RECOGIDA_PUBLICADA ? [mr.conductor] : [];
  // C-PIN-MATA-MAPA: con el PIN del pasajero, el mapa no bloquea el inicio.
  const pm = idioma === 'es' ? GUIAS_PIN_MATA_MAPA.es : GUIAS_PIN_MATA_MAPA.en;
  const pinPasajero = PIN_MATA_MAPA_PUBLICADA ? [pm.pasajero] : [];
  const pinConductor = PIN_MATA_MAPA_PUBLICADA ? [pm.conductor] : [];
  // C-CAMIONETA: pedir una Camioneta (pasajero) y registrar camioneta, van o camión (conductor).
  const cam = idioma === 'es' ? GUIAS_CAMIONETA.es : GUIAS_CAMIONETA.en;
  const camionetaPasajero = CAMIONETA_PUBLICADA ? [cam.pasajero] : [];
  const camionetaConductor = CAMIONETA_PUBLICADA ? [cam.conductor] : [];
  // C-AGUA-RECARGA: el agua en botellón (cliente, comercio y Driver), con capturas reales.
  const ag = idioma === 'es' ? GUIAS_AGUA.es : GUIAS_AGUA.en;
  const aguaCliente = AGUA_PUBLICADA ? [ag.cliente] : [];
  const aguaComercio = AGUA_PUBLICADA ? [ag.comercio] : [];
  const aguaDriver = AGUA_PUBLICADA ? [ag.driver] : [];
  // C-ANUNCIO-FLOTA-PESADA: registrar el camión para mudanzas y fletes (el anuncio y su botón).
  const anuncioFlota = ANUNCIO_FLOTA_PUBLICADA
    ? [idioma === 'es' ? GUIA_ANUNCIO_FLOTA.es : GUIA_ANUNCIO_FLOTA.en]
    : [];
  // C-MOTOCARRO: pedir un Motocarro y registrar el motocarro (Venezuela), con capturas reales.
  const mcr = idioma === 'es' ? GUIAS_MOTOCARRO.es : GUIAS_MOTOCARRO.en;
  const motocarroCliente = MOTOCARRO_PUBLICADA ? [mcr.cliente] : [];
  const motocarroConductor = MOTOCARRO_PUBLICADA ? [mcr.conductor] : [];
  // C-MOTOCARGA: pedir una Motocarga y registrar la motocarga (Venezuela), con capturas reales.
  const mc = idioma === 'es' ? GUIAS_MOTOCARGA.es : GUIAS_MOTOCARGA.en;
  const motocargaCliente = MOTOCARGA_PUBLICADA ? [mc.cliente] : [];
  const motocargaConductor = MOTOCARGA_PUBLICADA ? [mc.conductor] : [];
  // C-CARGA-REFRIGERADA: pedir carga refrigerada y registrar el camión refrigerado, con capturas reales.
  const rf = idioma === 'es' ? GUIAS_REFRIGERADO.es : GUIAS_REFRIGERADO.en;
  const refrigeradoCliente = REFRIGERADO_PUBLICADA ? [rf.cliente] : [];
  const refrigeradoConductor = REFRIGERADO_PUBLICADA ? [rf.conductor] : [];
  // C-VIAJE-TERCERO: «Pide un viaje para otra persona» (quien pide, la persona sin app y Driver).
  const paraOtraPersona = VIAJE_TERCERO_PUBLICADA
    ? [idioma === 'es' ? GUIA_VIAJE_TERCERO.es : GUIA_VIAJE_TERCERO.en]
    : [];
  // C-MAPA-SIN-SENAL: el mapa de su zona en Google Maps y «Navegar con».
  const mapaSinSenal = MAPA_SIN_SENAL_PUBLICADA
    ? [idioma === 'es' ? GUIA_MAPA_SIN_SENAL.es : GUIA_MAPA_SIN_SENAL.en]
    : [];
  const base = secciones.map((s) => {
    if (s.id === 'ordering')
      return {
        ...s,
        guias: [
          ...s.guias,
          ...moto.pasajero,
          ...carro.pasajero,
          ...camionetaPasajero,
          ...aguaCliente,
          idioma === 'es' ? GUIA_CARGA.es : GUIA_CARGA.en,
          ...refrigeradoCliente,
          ...motocarroCliente,
          ...motocargaCliente,
          ...destinoPasajero,
          ...recogidaPasajero,
          ...pinPasajero,
          ...paraOtraPersona,
          espera,
          avisosViaje,
          cancelacion.pasajero,
          avisosActor.cliente,
          ...tarifaPasajero,
          ...esperaPuntos,
          aguinaldo.cliente,
          ...precioZona,
          ...mismaRuta,
          ...fijosPasajero,
          ...peruPasajero,
          ...de(s.id),
        ],
      };
    if (s.id === 'drivers')
      return {
        ...s,
        guias: [
          ...s.guias,
          ...fotoCara,
          avisosActor.conductor,
          // C-AVISOS-GENERALES: las novedades de Divoox en «Avisos» de Driver.
          GUIA_AVISOS_DIVOOX[idioma === 'es' ? 'es' : 'en'],
          cancelacion.conductor,
          // C-AJUSTE-CON-NOMBRE: qué es cada movimiento y por qué un saldo sale en negativo.
          idioma === 'es' ? GUIA_MOVIMIENTOS.es : GUIA_MOVIMIENTOS.en,
          ...moto.conductor,
          ...carro.conductor,
          ...camionetaConductor,
          ...refrigeradoConductor,
          ...aguaDriver,
          ...anuncioFlota,
          ...motocarroConductor,
          ...motocargaConductor,
          ...destinoConductor,
          ...recogidaConductor,
          ...pinConductor,
          ...mapaSinSenal,
          ...tarifaConductor,
          aguinaldo.conductor,
          ...fijosConductor,
          ...lineasDocs,
          ...peruConductor,
          ...de(s.id),
        ],
      };
    if (s.id === 'restaurants')
      return {
        ...s,
        guias: [
          // C-CARTA-FACIL: «Sube tu carta en minutos», lo primero que lee un comercio nuevo.
          idioma === 'es' ? GUIA_CARGA_RAPIDA.es : GUIA_CARGA_RAPIDA.en,
          ...s.guias,
          avisosActor.restaurante,
          ...restaurantesUnica,
          ...aguaComercio,
          ...de(s.id),
        ],
      };
    // C-DOCS-LUPA (15 nov 2026): cómo buscar en Docs y ampliar una captura, al final de «Tu cuenta».
    if (s.id === 'account')
      return {
        ...s,
        guias: [
          ...s.guias,
          // C-TELEFONO-AL-REGISTRARSE: «Confirma tu celular», con sus capturas reales.
          ...(VERIFICAR_CELULAR_PUBLICADA
            ? [idioma === 'es' ? GUIA_VERIFICAR_CELULAR.es : GUIA_VERIFICAR_CELULAR.en]
            : []),
          ...cuentaUnica,
          ...de(s.id),
          ...(idioma === 'es' ? GUIAS_DOCS.es : GUIAS_DOCS.en),
        ],
      };
    // C-GUIA-GERENTE: el manual del Gerente de Zona (la portada va antes de «Gerente de Zona»).
    if (s.id === 'business') {
      const manual = idioma === 'es' ? GUIAS_MANUAL_GERENTE.es : GUIAS_MANUAL_GERENTE.en;
      const portada = manual.filter((g) => g.id === PORTADA_MANUAL_GERENTE);
      const partes = manual.filter((g) => g.id !== PORTADA_MANUAL_GERENTE);
      const i = s.guias.findIndex((g) => g.id === 'zone-manager');
      return {
        ...s,
        guias: [
          ...s.guias.slice(0, i),
          ...portada,
          ...s.guias.slice(i, i + 1),
          ...partes,
          // C-CONTRATO-FIRMA: cómo firma el Gerente de Zona su contrato en línea.
          idioma === 'es' ? GUIA_FIRMAR_CONTRATO.es : GUIA_FIRMAR_CONTRATO.en,
          // C-CAMISA-OFICIAL: dónde baja el Gerente el modelo de la camisa de sus conductores.
          idioma === 'es' ? GUIA_CAMISA_OFICIAL.es : GUIA_CAMISA_OFICIAL.en,
          ...s.guias.slice(i + 1),
          ...de(s.id),
        ],
      };
    }
    return { ...s, guias: [...s.guias, ...de(s.id)] };
  });
  // C-AYUDA-INTERNA (16 nov 2026, Richard): Docs es solo para clientes y terceros. Las guías del
  // panel de operaciones (el superadmin) viven en la ayuda interna «?», no aquí.
  // C-REGISTRO-TODO-EL-PAIS: «Cómo registrarte desde cualquier ciudad», con sus capturas reales.
  return conRegistroCiudad(base, idioma);
}

export const DOCS: Record<Idioma, SeccionDocs[]> = {
  // C-TUTORIALES-VIDEO: el «Manual de arranque», arriba, después de los cursos.
  es: conManualArranque(conExtras(es, 'es'), 'es'),
  en: conManualArranque(conExtras(en, 'en'), 'en'),
};

export const TEXTOS_DOCS = {
  es: {
    titulo: 'Docs',
    subtitulo:
      'Guías cortas para pedir, para restaurantes, para repartidores y para los equipos que abren cada ciudad.',
    buscar: 'Buscar en Docs',
    atajo: '⌘K',
    sinResultados: 'No encontramos nada con eso. Prueba con otra palabra.',
    sugerencias: 'Resultados que coinciden',
    volver: '← Docs',
    pasos: 'Pasos',
    comoFunciona: 'Cómo funciona',
    anterior: 'Anterior',
    siguiente: 'Siguiente',
    enEstaSeccion: 'En esta sección',
    menu: 'Secciones de Docs',
    menuBoton: 'Menú de Docs',
    migas: 'Dónde estás',
    relacionadas: 'Guías relacionadas',
    comoHago: '¿Cómo hago…?',
    comoHagoInvita: '¿Tienes una pregunta? Mira «¿Cómo hago…?»',
    comoHagoResumen:
      'Las preguntas que más nos hacen, cada una con su guía paso a paso y capturas reales de la pantalla.',
    responde: 'Esta guía responde',
    noExiste: 'Esa página no existe o cambió de nombre. Búscala arriba o elige una del menú.',
  },
  en: {
    titulo: 'Docs',
    subtitulo:
      'Short guides for ordering, for merchants, for drivers, and for the teams that open each city.',
    buscar: 'Search Docs',
    atajo: '⌘K',
    sinResultados: 'Nothing matched. Try another word.',
    sugerencias: 'Matching results',
    volver: '← Docs',
    pasos: 'Steps',
    comoFunciona: 'How it works',
    anterior: 'Previous',
    siguiente: 'Next',
    enEstaSeccion: 'In this section',
    menu: 'Docs sections',
    menuBoton: 'Docs menu',
    migas: 'Breadcrumb',
    relacionadas: 'Related guides',
    comoHago: 'How do I…?',
    comoHagoInvita: 'Have a question? See “How do I…?”',
    comoHagoResumen:
      'The questions we get asked most, each with a step-by-step guide and real screenshots.',
    responde: 'This guide answers',
    noExiste:
      'That page doesn’t exist or was renamed. Search for it above or pick one from the menu.',
  },
};
