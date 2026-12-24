import { type Idioma, enIdioma } from '@tumbite/compartido';
import { Enlace } from '../Enlace';

/**
 * Divoox Flex: la página pública del servicio de logística y entrega de última milla (pedido de
 * Richard, 28 oct 2026). Solo capturas ORIGINALES de la app real (scripts/flex/capturas.mjs) y solo
 * lo que el producto ya hace; lo que no está terminado no se muestra (C-SOLO-LO-TERMINADO). Nada técnico ni privado.
 * C-CAPTURAS-POR-IDIOMA (15 nov 2026): el español se enseña con Venezuela (Caracas) y el inglés con
 * Estados Unidos (Novi, Michigan). En inglés la sección del pago no enseña el cobro contra entrega
 * (allá no existe): enseña la recarga con tarjeta y la parada sin nada que cobrar.
 */
/**
 * C-PAQUETE-DIETA (7 dic 2026): las capturas que también usan las guías de Docs se sirven UNA sola vez,
 * desde public/docs (antes iban copiadas idénticas en public/flex y engordaban el paquete del sitio).
 * En public/flex quedan solo las que no están en Docs. Exportado para su candado.
 */
export const FLEX_EN_DOCS = new Set([
  'app-mis-paquetes',
  'destinatario-confirmar',
  'driver-mis-rutas',
  'driver-ruta',
  'panel-claves',
  'panel-etiquetas',
  'panel-nuevo-envio',
  'panel-pedir-ubicacion',
  'panel-rutas',
  'panel-ubicacion-app',
  'rastreo',
]);
/**
 * C-PAQUETE-DIETA (9 y 10 dic 2026): capturas de public/flex que eran copias exactas (mismos bytes) de
 * una captura de Docs con otro nombre. Se sirven desde Docs y la copia se borró de public/flex.
 */
export const FLEX_COPIA_DE_DOCS: Readonly<Record<string, string>> = {
  'driver-cobrar-es': '/docs/flex-driver-cobrar-v2-es.webp',
  'driver-entrega-en': '/docs/flex-driver-cobrar-v2-en.webp',
  'panel-caja-es': '/docs/flex-panel-caja-v2-es.webp',
  'panel-inicio-es': '/docs/flex-panel-inicio-es.webp',
  'panel-retiro-es': '/docs/flex-panel-retiro-v2-es.webp',
  'panel-cobro-envio-es': '/docs/flex-panel-cobro-envio-v2-es.webp',
  'panel-etiqueta-cobro-es': '/docs/flex-panel-etiqueta-cobro-es.webp',
};
export const imgFlex = (n: string, i: Idioma) =>
  FLEX_EN_DOCS.has(n)
    ? `/docs/flex-${n}-${i}.webp`
    : (new Map(Object.entries(FLEX_COPIA_DE_DOCS)).get(`${n}-${i}`) ?? `/flex/${n}-${i}.webp`);
const img = imgFlex;
/** Las capturas de celular se muestran a tamaño de celular (no estiradas al ancho). */
const deCelular = (n: string) => /^(destinatario|rastreo|driver|app)-/.test(n);

/** Exportado para su candado (C-CAPTURAS-POR-IDIOMA). */
export const TEXTOS_FLEX = {
  es: {
    etiqueta: 'Divoox Flex',
    titulo: 'Servicios de logística y entrega de última milla',
    intro:
      'El software para que tu empresa controle cada paquete desde que lo recibes hasta que lo entregas en la puerta. Tu empresa pone la logística física, con sus vehículos y sus conductores; Divoox pone la tecnología. El software es gratis: Divoox cobra solo por cada paquete entregado.',
    crear: 'Crear la cuenta de mi empresa',
    rastrear: 'Rastrear un paquete',
    indice: 'En esta página',
    punta: {
      titulo: 'De punta a punta, paso a paso',
      intro:
        'Desde que la caja llega a tu centro o la recoges, hasta que el destinatario la tiene en la mano. Cada paso queda registrado con fecha, hora y quién lo hizo.',
      pasos: [
        {
          titulo: '1. Recibes el paquete y lo registras',
          texto:
            'Uno por uno o cientos a la vez con una planilla CSV (la guardas desde Excel o Google Sheets). Guardas quién lo recibe, su teléfono, la dirección, el punto de referencia y, en Venezuela, su cédula o RIF.',
          img: 'panel-nuevo-envio',
          alt: 'Formulario para crear un envío en el panel de Divoox Flex',
        },
        {
          titulo: '2. Imprimes la etiqueta y la pegas en la caja',
          texto:
            'Cada paquete lleva su número de seguimiento, un código QR y un código de barras, la referencia y el código plus del punto exacto, que Google Maps entiende aunque no haya internet. Se imprime en cualquier impresora.',
          img: 'panel-etiquetas',
          alt: 'Etiqueta de un paquete con código QR, código de barras y código plus',
        },
        {
          titulo: '3. El destinatario confirma dónde lo recibe',
          texto:
            'Le llega un mensaje por WhatsApp con un enlace: marca su casa en el mapa y escribe un punto de referencia, sin crear cuenta. Si ya usa la app de Divoox, el paquete le llega ubicado solo.',
          img: 'destinatario-confirmar',
          alt: 'Pantalla para que el destinatario marque en el mapa dónde recibe su paquete',
        },
        {
          titulo: '4. Armas la ruta y la asignas',
          texto:
            'Juntas los envíos de la zona, la ruta se ordena por paradas y se la asignas a uno de tus conductores, o se la ofreces.',
          img: 'panel-rutas',
          alt: 'Lotes y rutas en el panel de Divoox Flex',
        },
        {
          titulo: '5. El conductor carga, sale y entrega',
          texto:
            'En la app Divoox Driver ve su ruta, escanea cada caja al cargarla (si falta una, lo sabe antes de salir), navega parada por parada y entrega con prueba: foto, firma o código.',
          img: 'driver-ruta',
          alt: 'Ruta de paquetes en la app Divoox Driver',
        },
        {
          titulo: '6. Todos saben en qué va',
          texto:
            'El destinatario rastrea con su número de seguimiento y ve cada paso con fecha y hora. Para cuidar su privacidad, el rastreo no muestra nombres ni direcciones.',
          img: 'rastreo',
          alt: 'Página de rastreo de un paquete por su número de seguimiento',
        },
      ],
    },
    ubicacion: {
      titulo: 'La ubicación exacta, antes de salir',
      texto:
        'Una dirección escrita no basta para llegar a la puerta. Por eso cada envío muestra si su ubicación está confirmada, y con un toque le pides la ubicación al destinatario por WhatsApp o la marcas tú con el pin. En Venezuela la ruta no sale hasta que cada parada tenga su punto confirmado: el conductor no pierde tiempo llamando para preguntar.',
      img1: 'panel-pedir-ubicacion',
      alt1: 'Pedir la ubicación al destinatario por WhatsApp desde el panel',
      img2: 'app-mis-paquetes',
      alt2: 'Mis paquetes en la app de Divoox, con la ubicación confirmada',
      app: 'Con la app de Divoox, el destinatario marca su casa una sola vez y cada paquete que le envíen llega a ese punto. Lo ve en «Mis paquetes».',
    },
    cobro: {
      titulo: 'Cobro contra entrega, con la caja de cada ruta',
      texto:
        'En Venezuela el cliente paga al recibir. Pones el monto en el envío y el conductor no puede entregar sin registrar el cobro: cómo pagó (efectivo en dólares o bolívares, pago móvil, transferencia, Zelle o punto de venta), la referencia y la cédula de quien paga. Al volver al centro, marcas «Recibí el efectivo» y queda todo anotado. Divoox no toca ese dinero: lo registra.',
      img1: 'panel-caja',
      alt1: 'La caja de una ruta con lo cobrado y el efectivo por recibir',
      img2: 'driver-cobrar',
      alt2: 'El conductor registra el cobro en la app antes de entregar',
      app: 'El conductor registra el cobro en la app antes de marcar entregado.',
    },
    sinTecnologia: {
      titulo: 'Si tu empresa todavía no tiene tecnología',
      intro:
        'No necesitas programadores, servidores ni equipos especiales. Si tienes una computadora, una impresora y conductores con celular, empiezas hoy.',
      pasos: [
        'Crea la cuenta de tu empresa y elige tu país (Venezuela o Estados Unidos): el sistema se ajusta a cómo se trabaja allí.',
        'Registra tu centro de acopio o de distribución, desde donde salen los paquetes.',
        'Invita a tu equipo con su rol (recepción, despacho, finanzas) y a tus conductores, que usan la app Divoox Driver.',
        'Carga tus envíos uno por uno o con la planilla que ya usas, guardada como CSV.',
        'Imprime las etiquetas, pide la ubicación a cada destinatario y arma las rutas.',
        'Sigue cada entrega en vivo desde el panel. Si mañana quieres conectar tu propio sistema, hay integraciones listas.',
      ],
      panel: 'panel-inicio',
      altPanel: 'Inicio del panel de una empresa en Divoox Flex',
    },
    paises: {
      titulo: 'Cada país funciona a su manera',
      ve: {
        nombre: 'Venezuela',
        puntos: [
          'Cédula o RIF del destinatario y punto de referencia en cada envío.',
          'La ruta no sale sin la ubicación confirmada de cada parada.',
          'Código plus en la etiqueta: el punto exacto aunque no haya dirección formal.',
          'Mensajes listos para WhatsApp.',
          'Cobro contra entrega en dólares o bolívares, con la caja de cada ruta.',
          'Retiro en tu centro con 5 días hábiles, cédula y aviso por WhatsApp.',
        ],
      },
      us: {
        nombre: 'Estados Unidos',
        puntos: [
          'La dirección escrita basta; el pin es opcional.',
          'Pruebas de entrega con foto, firma o código.',
          'Saldo prepago con tarjeta para la empresa.',
        ],
      },
    },
    final: {
      titulo: '¿Lista tu empresa para entregar mejor?',
      texto:
        'Crea la cuenta gratis: sin mensualidades, Divoox cobra solo por cada paquete entregado.',
    },
  },
  en: {
    etiqueta: 'Divoox Flex',
    titulo: 'Logistics and last-mile delivery services',
    intro:
      'The software that lets your company track every package from the moment you receive it until it’s delivered to the door. Your company runs the physical logistics, with its vehicles and drivers; Divoox brings the technology. The software is free: Divoox only charges for each delivered package.',
    crear: 'Create my company account',
    rastrear: 'Track a package',
    indice: 'On this page',
    punta: {
      titulo: 'End to end, step by step',
      intro:
        'From the moment the box arrives at your hub or you pick it up, until the recipient has it in hand. Every step is recorded with date, time and who did it.',
      pasos: [
        {
          titulo: '1. You receive the package and register it',
          texto:
            'One by one or hundreds at once with a CSV sheet (saved from Excel or Google Sheets). You save who receives it, their phone, the address and a landmark for the driver.',
          img: 'panel-nuevo-envio',
          alt: 'Form to create a shipment in the Divoox Flex dashboard',
        },
        {
          titulo: '2. You print the label and stick it on the box',
          texto:
            'Each package gets its tracking number, a QR code and a barcode, the landmark and the plus code of the exact spot, which Google Maps understands even offline. It prints on any printer.',
          img: 'panel-etiquetas',
          alt: 'Package label with QR code, barcode and plus code',
        },
        {
          titulo: '3. The recipient confirms where they receive it',
          texto:
            'They get a WhatsApp message with a link: they mark their home on the map and add a landmark, no account needed. If they already use the Divoox app, the package arrives already located.',
          img: 'destinatario-confirmar',
          alt: 'Screen where the recipient marks on the map where they receive their package',
        },
        {
          titulo: '4. You build the route and assign it',
          texto:
            'You group the shipments in an area, the route is ordered by stops, and you assign it to one of your drivers or offer it.',
          img: 'panel-rutas',
          alt: 'Batches and routes in the Divoox Flex dashboard',
        },
        {
          titulo: '5. The driver loads, leaves and delivers',
          texto:
            'In the Divoox Driver app they see their route, scan every box when loading (if one is missing, they know before leaving), navigate stop by stop and deliver with proof: photo, signature or code.',
          img: 'driver-ruta',
          alt: 'Package route in the Divoox Driver app',
        },
        {
          titulo: '6. Everyone knows where it is',
          texto:
            'The recipient tracks with their tracking number and sees every step with date and time. To protect their privacy, tracking never shows names or addresses.',
          img: 'rastreo',
          alt: 'Package tracking page by tracking number',
        },
      ],
    },
    ubicacion: {
      titulo: 'The exact location, before leaving',
      texto:
        'A written address isn’t enough to reach the door. That’s why every shipment shows whether its location is confirmed, and with one tap you ask the recipient for it on WhatsApp or mark it yourself with the pin. In the United States the written address is enough and the pin is optional; with the spot confirmed, the driver doesn’t waste time calling to ask.',
      img1: 'panel-pedir-ubicacion',
      alt1: 'Asking the recipient for their location on WhatsApp from the dashboard',
      img2: 'app-mis-paquetes',
      alt2: 'My packages in the Divoox app, with the location confirmed',
      app: 'With the Divoox app, the recipient marks their home once and every package sent to them goes to that spot. They see it in “My packages”.',
    },
    cobro: {
      titulo: 'Paying in the United States: by card, with nothing to collect at the door',
      texto:
        'In the United States Divoox Flex doesn’t use cash on delivery: your customers pay you when they order, so the driver delivers with the proof you require and there’s no cash to count back at the hub. Your company keeps a prepaid wallet and tops it up by card: pick an amount, pay on the same screen and the balance shows up in your wallet. Cash on delivery is turned on country by country, where customers usually pay on receipt.',
      img1: 'panel-recarga',
      alt1: 'The wallet’s Top up tab in the Divoox Flex dashboard, with suggested amounts in dollars and Continue to payment',
      img2: 'driver-entrega',
      alt2: 'A stop in Divoox Driver: the package to scan and Confirm delivery, with nothing to collect',
      app: 'At the door, the driver scans the package and confirms the delivery. There’s nothing to collect.',
    },
    sinTecnologia: {
      titulo: 'If your company doesn’t have technology yet',
      intro:
        'You don’t need developers, servers or special equipment. With a computer, a printer and drivers with a phone, you can start today.',
      pasos: [
        'Create your company account and choose your country: the system adapts to how work is done there.',
        'Register your hub or distribution center, where packages leave from.',
        'Invite your team with their role (receiving, dispatch, finance) and your drivers, who use the Divoox Driver app.',
        'Load your shipments one by one or with the spreadsheet you already use, saved as CSV.',
        'Print the labels, ask each recipient for their location and build the routes.',
        'Follow every delivery live from the dashboard. If you want to connect your own system later, integrations are ready.',
      ],
      panel: 'panel-inicio',
      altPanel: 'Company home in the Divoox Flex dashboard',
    },
    paises: {
      titulo: 'Each country works its own way',
      ve: {
        nombre: 'Venezuela',
        puntos: [
          'Recipient’s ID number and a landmark on every shipment.',
          'The route can’t leave without each stop’s confirmed location.',
          'Plus code on the label: the exact spot even without a formal address.',
          'Messages ready for WhatsApp.',
          'Cash on delivery, with each route’s cash panel.',
          'Pickup at your hub within 5 business days, with ID and a WhatsApp notice.',
        ],
      },
      us: {
        nombre: 'United States',
        puntos: [
          'The written address is enough; the pin is optional.',
          'Proof of delivery with photo, signature or code.',
          'Prepaid balance by card for the company.',
          'No cash on delivery: your customers pay when they order.',
        ],
      },
    },
    final: {
      titulo: 'Is your company ready to deliver better?',
      texto:
        'Create your free account: no monthly fees, Divoox only charges for each delivered package.',
    },
  },
};

export function Flex({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(TEXTOS_FLEX, idioma);
  const en = idioma === 'en';
  const secciones: [string, string][] = [
    ['punta', t.punta.titulo],
    ['ubicacion', t.ubicacion.titulo],
    ['sin-tecnologia', t.sinTecnologia.titulo],
    ['paises', t.paises.titulo],
  ];
  return (
    <main>
      <div className="corporativa">
        <section className="wrap fxintro">
          <div>
            <a className="eyebrow" href={en ? '/' : '/es'}>
              Divoox
            </a>{' '}
            &nbsp; / &nbsp; Divoox Flex
            <h1>
              {en ? 'Door-to-door logistics' : 'Logística puerta a puerta'}
              <i>.</i>
            </h1>
            <p className="lead">
              {en
                ? 'With Divoox Flex, your team can register packages, plan routes and verify deliveries. Use your own fleet or ask about local motorcycle couriers in your city.'
                : 'Con Divoox Flex, tu empresa registra cada caja, organiza las rutas y comprueba la entrega. Usa tu flota o consulta si nuestras motos pueden cubrir la última milla en tu ciudad.'}
            </p>
            <div className="action">
              <a className="btn red" href="/panel/business">
                {en ? 'Create a business account' : 'Crear cuenta de empresa'}
              </a>
              <a className="text" href={(en ? '' : '/es') + '/track'}>
                {en ? 'Track a package' : 'Rastrear paquete'} ↗
              </a>
            </div>
          </div>
          <figure className="panelshot">
            <img src={img('panel-rutas', idioma)} alt={t.punta.pasos[3]?.alt} />
          </figure>
        </section>
        <div className="wrap jump">
          <a href="#rutas">{en ? 'How it works' : 'Cómo funciona'}</a>
          <a href="#flota">{en ? 'Last mile' : 'Última milla'}</a>
          <a href="#costos">{en ? 'Pricing' : 'Costos'}</a>
          <a href="#guias">Docs</a>
        </div>
        <section id="rutas" className="band pad">
          <div className="wrap">
            <h2>
              {en ? 'From the warehouse to the doorstep' : 'Del centro de distribución a la puerta'}
            </h2>
            <div className="process">
              <article>
                <h3>{en ? 'Receive and label' : 'Recibe y etiqueta'}</h3>
                <p>
                  {en
                    ? 'Enter a package or import an Excel spreadsheet. Print a label with a QR code, barcode and tracking number for each box.'
                    : 'Registra una caja o importa una hoja de Excel. Imprime una etiqueta con QR, código de barras y número de seguimiento para cada paquete.'}
                </p>
                <a
                  className="text"
                  href={(en ? '' : '/es') + '/docs/business/flex-import-and-labels'}
                >
                  {en ? 'How to print labels' : 'Ver cómo etiquetar'} ↗
                </a>
              </article>
              <article>
                <h3>{en ? 'Confirm the address' : 'Confirma la dirección'}</h3>
                <p>
                  {en
                    ? 'Recipients get a WhatsApp link to mark their exact location on a map and add a landmark without creating an account.'
                    : 'El destinatario recibe un enlace por WhatsApp. Puede marcar la puerta en el mapa y agregar una referencia sin crear una cuenta.'}
                </p>
                <a
                  className="text"
                  href={(en ? '' : '/es') + '/docs/business/flex-recipient-location'}
                >
                  {en ? 'Request a location' : 'Solicitar ubicación'} ↗
                </a>
              </article>
              <article>
                <h3>{en ? 'Plan dispatch' : 'Organiza la salida'}</h3>
                <p>
                  {en
                    ? 'Group packages by area and assign stops. Drivers scan each box in Divoox Driver to catch missing packages before departure.'
                    : 'Agrupa las cajas por zona y asigna las paradas. El conductor escanea cada paquete en Divoox Driver para detectar faltantes antes de salir.'}
                </p>
                <a className="text" href={(en ? '' : '/es') + '/docs/business/flex-routes'}>
                  {en ? 'Create a route' : 'Crear una ruta'} ↗
                </a>
              </article>
              <article>
                <h3>{en ? 'Verify delivery' : 'Verifica la entrega'}</h3>
                <p>
                  {en
                    ? 'Drivers record a photo, signature or code as proof of delivery. Customers can follow their package with a tracking number.'
                    : 'El conductor registra una foto, firma o código como comprobante. El cliente puede seguir su paquete con el número de rastreo.'}
                </p>
                <a className="text" href={(en ? '' : '/es') + '/docs/business/flex-tracking'}>
                  {en ? 'Explore tracking' : 'Ver el seguimiento'} ↗
                </a>
              </article>
            </div>
          </div>
        </section>
        <section className="wrap fxintro" id="flota">
          <div className="phones">
            <img src={img('driver-ruta', idioma)} alt={t.punta.pasos[4]?.alt} />
            <img src={img('rastreo', idioma)} alt={t.punta.pasos[5]?.alt} />
          </div>
          <div>
            <h2>{en ? 'Who handles the last mile?' : '¿Quién hace la última milla?'}</h2>
            <h3>{en ? 'Your own fleet' : 'Con tu flota'}</h3>
            <p>
              {en
                ? 'Manage hubs, invite your drivers and assign routes. Drivers see stops on their phones while your team monitors progress from the dashboard.'
                : 'Tu empresa administra centros, invita a sus conductores y asigna rutas. Cada conductor ve las paradas en su celular y tu equipo consulta el avance desde el panel.'}
            </p>
            <h3>{en ? 'Divoox motorcycle couriers' : 'Con motos de Divoox'}</h3>
            <p>
              {en
                ? 'If you ship between cities and need help delivering from the destination hub, tell us the city, daily volume and package sizes. Our team will confirm local coverage and delivery rates before dispatch.'
                : 'Si transportas cajas entre ciudades y necesitas repartirlas desde el centro de destino, indícanos la ciudad, el volumen diario y el tamaño de los paquetes. Nuestro equipo confirmará la cobertura y el costo del reparto local antes de coordinar la salida.'}
            </p>
            <a className="text" href={(en ? '' : '/es') + '/contact'}>
              {en ? 'Ask about coverage for my business' : 'Consultar cobertura para mi empresa'} ↗
            </a>
          </div>
        </section>
        <section className="band pad" id="costos">
          <div className="wrap page">
            <h2>
              {en ? 'No monthly software fee' : 'Software sin mensualidad'}
              <i>.</i>
            </h2>
            <p>
              {en
                ? 'Divoox Flex software is free. Divoox charges a fee for each delivered package. Check your rate in the dashboard wallet. If you arrange delivery with Divoox couriers, the local courier fee is additional.'
                : 'El software de Divoox Flex es gratis. Divoox cobra una comisión por cada caja entregada. Consulta la tarifa de tu empresa en la billetera del panel. Si acuerdas el reparto con motos de Divoox, suma el costo del repartidor local.'}
            </p>
            <details open>
              <summary>
                {en ? 'What if a package isn’t delivered?' : '¿Qué pasa si una caja no se entrega?'}
              </summary>
              <p>
                {en
                  ? 'Flex reserves the estimated fee when you assign or offer a route. Each delivery is charged once. When the route closes, the reserve for undelivered packages is released.'
                  : 'Al asignar u ofrecer una ruta, Flex reserva la comisión estimada. Cada entrega se cobra una sola vez. Cuando se cierra la ruta, se libera la reserva de las cajas sin entregar.'}
              </p>
              <a className="text" href={(en ? '' : '/es') + '/docs/business/flex-wallet'}>
                {en ? 'See how the wallet works' : 'Consultar la billetera'} ↗
              </a>
            </details>
            <details>
              <summary>
                {en
                  ? 'Can I collect payment on delivery in Venezuela?'
                  : '¿Puedo cobrar al destinatario en Venezuela?'}
              </summary>
              <p>
                {en
                  ? 'In Venezuela you can enter the amount when creating a shipment. The driver logs payment and your company reconciles cash at the end of the route. Divoox records the transaction and your company receives the funds.'
                  : 'En Venezuela puedes indicar el monto al crear el envío. El conductor registra el cobro y tu empresa concilia el efectivo al cierre de la ruta. Divoox registra el movimiento y tu empresa recibe el dinero.'}
              </p>
              <a className="text" href={(en ? '' : '/es') + '/docs/business/flex-cash-on-delivery'}>
                {en ? 'Payment on delivery' : 'Cobro contra entrega'} ↗
              </a>
            </details>
          </div>
        </section>
        <section id="guias" className="wrap page pad">
          <h2>Docs · Divoox Flex</h2>
          <div className="guides">
            <Enlace a="/docs/business/flex-getting-started">
              {en ? 'Getting started' : 'Primeros pasos'}
            </Enlace>
            <Enlace a="/docs/business/flex-company-and-team">
              {en ? 'Hubs and team' : 'Centros y equipo'}
            </Enlace>
            <Enlace a="/docs/business/flex-import-excel">
              {en ? 'Import from Excel' : 'Importar desde Excel'}
            </Enlace>
            <Enlace a="/docs/business/flex-sorting">
              {en ? 'Sort packages' : 'Clasificar paquetes'}
            </Enlace>
            <Enlace a="/docs/business/flex-operations">
              {en ? 'Daily operations' : 'Operación diaria'}
            </Enlace>
            <Enlace a="/docs/business/flex-api">
              {en ? 'Connect via API' : 'Integrar tu sistema'}
            </Enlace>
          </div>
        </section>
      </div>
      <details className="como fw-pagina">
        <summary>{t.titulo}</summary>
        <nav className="como-indice" aria-label={t.indice}>
          <strong>{t.indice}</strong>
          <ol>
            {secciones.map(([id, titulo]) => (
              <li key={id}>
                <a href={`#${id}`}>{titulo}</a>
              </li>
            ))}
          </ol>
        </nav>

        <section id="punta" className="como-seccion">
          <h2>{t.punta.titulo}</h2>
          <p>{t.punta.intro}</p>
          <ol className="fw-pasos">
            {t.punta.pasos.map((p) => (
              <li key={p.img} className="fw-paso">
                <div>
                  <h3>{p.titulo}</h3>
                  <p>{p.texto}</p>
                </div>
                <img
                  src={img(p.img, idioma)}
                  alt={p.alt}
                  loading="lazy"
                  className={deCelular(p.img) ? 'fw-celular' : undefined}
                />
              </li>
            ))}
          </ol>
        </section>

        <section id="ubicacion" className="como-seccion">
          <h2>{t.ubicacion.titulo}</h2>
          <p>{t.ubicacion.texto}</p>
          <div className="fw-dos">
            <img src={img(t.ubicacion.img1, idioma)} alt={t.ubicacion.alt1} loading="lazy" />
            <figure>
              <img
                src={img(t.ubicacion.img2, idioma)}
                alt={t.ubicacion.alt2}
                loading="lazy"
                className="fw-celular"
              />
              <figcaption>{t.ubicacion.app}</figcaption>
            </figure>
          </div>
        </section>

        <section id="cobro" className="como-seccion">
          <h2>{t.cobro.titulo}</h2>
          <p>{t.cobro.texto}</p>
          <div className="fw-dos">
            <img src={img(t.cobro.img1, idioma)} alt={t.cobro.alt1} loading="lazy" />
            <figure>
              <img
                src={img(t.cobro.img2, idioma)}
                alt={t.cobro.alt2}
                loading="lazy"
                className="fw-celular"
              />
              <figcaption>{t.cobro.app}</figcaption>
            </figure>
          </div>
        </section>

        <section id="sin-tecnologia" className="como-seccion">
          <h2>{t.sinTecnologia.titulo}</h2>
          <p>{t.sinTecnologia.intro}</p>
          <ol className="como-pasos">
            {t.sinTecnologia.pasos.map((x, i) => (
              <li key={x}>
                <span className="como-numero" aria-hidden="true">
                  {i + 1}
                </span>
                <p>{x}</p>
              </li>
            ))}
          </ol>
          <img
            className="fw-ancha"
            src={img(t.sinTecnologia.panel, idioma)}
            alt={t.sinTecnologia.altPanel}
            loading="lazy"
          />
        </section>

        <section id="paises" className="como-seccion">
          <h2>{t.paises.titulo}</h2>
          <div className="fw-dos">
            {/* C-CAPTURAS-POR-IDIOMA: en inglés, Estados Unidos va primero. */}
            {(idioma === 'en' ? [t.paises.us, t.paises.ve] : [t.paises.ve, t.paises.us]).map(
              (p) => (
                <article key={p.nombre} className="fw-tarjeta">
                  <h3>{p.nombre}</h3>
                  <ul>
                    {p.puntos.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </article>
              ),
            )}
          </div>
        </section>

        <section className="como-seccion fw-final">
          <h2>{t.final.titulo}</h2>
          <p>{t.final.texto}</p>
          <Enlace a="/panel/business" className="boton">
            {t.crear}
          </Enlace>
        </section>
      </details>
    </main>
  );
}
