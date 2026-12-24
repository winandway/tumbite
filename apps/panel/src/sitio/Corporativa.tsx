import { useRef, useState } from 'react';
import { type Idioma, presentacionDivoox } from '@tumbite/compartido';
import { IconosRedes } from './RedesSociales';
import { Buscador } from './Buscador';
import './corporativa.css';
type Props = { idioma: Idioma };
export function Portada({ idioma }: Props) {
  const en = idioma === 'en',
    base = en ? '' : '/es';
  const [foto, cambiar] = useState(0);
  const [modo, elegir] = useState(0);
  const pelicula = useRef<HTMLDialogElement>(null);
  return (
    <div className="corporativa">
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <defs>
          <symbol id="car" viewBox="0 0 24 24">
            <path d="m4 10 2-5h12l2 5 2 2v6H2v-6l2-2h16M5 14h2m10 0h2M4 18v2m16-2v2M2 9h2m16 0h2" />
          </symbol>
          <symbol id="cube" viewBox="0 0 24 24">
            <path d="m12 2 10 5.5v10L12 23 2 17.5v-10zM2 7.5 12 13l10-5.5M12 13v10M7 5l10 5.2v4" />
          </symbol>
          <symbol id="food" viewBox="0 0 24 24">
            <path d="M3 2v6a4 4 0 0 0 8 0V2M7 2v20m13 0V2q-5 3-5 12h5" />
          </symbol>
          <symbol id="loc" viewBox="0 0 24 24">
            <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0z" />
            <circle cx="12" cy="10" r="2.6" />
          </symbol>
          <symbol id="next" viewBox="0 0 24 24">
            <path d="M4 12h16m-7-7 7 7-7 7" />
          </symbol>
          <symbol id="shop" viewBox="0 0 24 24">
            <path d="M4 12v9h16v-9M2 9l3-6h14l3 6v1a3.33 3.33 0 0 1-6.66 0 3.34 3.34 0 0 1-6.68 0A3.33 3.33 0 0 1 2 10zM9 21v-5h6v5" />
          </symbol>
        </defs>
      </svg>
      <section className="wrap dv-portada">
        <div>
          <h1>
            {en ? 'Your city,' : 'Tu ciudad,'} <br />
            {en ? 'in one app' : 'en una sola app'}
            <i>.</i>
          </h1>
          <p className="lead">
            {presentacionDivoox(idioma)}{' '}
            {en
              ? 'Get a ride, send a package or order your favorite meal.'
              : 'Pide un viaje, envía un paquete o recibe tu comida favorita.'}
          </p>
          <div className="tabs">
            {['car', 'cube', 'food'].map((id, i) => (
              <button type="button" key={id} aria-pressed={modo === i} onClick={() => elegir(i)}>
                <svg>
                  <use href={'#' + id} />
                </svg>
                {(en ? ['Rides', 'Packages', 'Food'] : ['Viajes', 'Envíos', 'Comida']).at(i)}
              </button>
            ))}
          </div>
          <Buscador idioma={idioma} modo={modo} />
          <a href="#expansion" className="under">
            <svg viewBox="0 0 24 24">
              <path d="M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zm7-3v17m6-14v17" />
            </svg>
            {en ? 'Check coverage' : 'Consultar cobertura'}
          </a>
          <div className="networks">
            {en ? 'Follow us' : 'Síguenos'}
            <IconosRedes idioma={idioma} claro />
          </div>
        </div>
        <figure className="gallery">
          <img
            src={'/marca/web/' + ['facade', 'office', 'clean', 'shirt'].at(foto) + '.webp'}
            alt={(en
              ? ['Divoox office and car', 'Divoox team', 'Local drivers', 'Divoox uniform']
              : [
                  'Sede y carro de Divoox',
                  'Equipo de Divoox',
                  'Conductores locales',
                  'Uniforme de Divoox',
                ]
            ).at(foto)}
          />
          <small aria-live="polite">
            <b>0{foto + 1}</b> / 04 {en ? 'Concept image' : 'Imagen conceptual'}
          </small>
          <div className="arrows">
            {[-1, 1].map((n) => (
              <button
                type="button"
                key={n}
                onClick={() => cambiar((foto + n + 4) % 4)}
                aria-label={n === 1 ? (en ? 'Next' : 'Siguiente') : en ? 'Previous' : 'Anterior'}
              >
                <svg style={{ transform: n === 1 ? '' : 'rotate(180deg)' }}>
                  <use href="#next" />
                </svg>
              </button>
            ))}
          </div>
        </figure>
      </section>
      <section id="servicios" className="band pad">
        <div className="wrap">
          <h2>{en ? 'What do you need today?' : '¿Qué necesitas hoy?'}</h2>
          <div className="services">
            <article>
              <svg>
                <use href="#car" />
              </svg>
              <h3>{en ? 'Get a ride' : 'Viajar en moto o carro'}</h3>
              <p>
                {en
                  ? 'Choose your destination and check the fare before you book a car or motorcycle ride.'
                  : 'Indica el destino y consulta el precio antes de confirmar tu viaje.'}
              </p>
              <a className="text" href="/app/">
                {en ? 'Book a ride' : 'Pedir un viaje'}{' '}
                <svg>
                  <use href="#next" />
                </svg>
              </a>
            </article>
            <article>
              <svg>
                <use href="#cube" />
              </svg>
              <h3>{en ? 'Send a package' : 'Enviar un paquete'}</h3>
              <p>
                {en
                  ? 'Schedule a pickup and track your package all the way to its destination.'
                  : 'Coordina la recogida y sigue el envío desde la salida hasta la entrega.'}
              </p>
              <a className="text" href={base + '/flex'}>
                {en ? 'Divoox Flex for business' : 'Divoox Flex para empresas'} →
              </a>
              <br />
              <a className="text" href={base + '/track'}>
                {en ? 'Track a delivery' : 'Rastrear un envío'}{' '}
                <svg>
                  <use href="#next" />
                </svg>
              </a>
            </article>
            <article>
              <svg>
                <use href="#shop" />
              </svg>
              <h3>{en ? 'Order delivery' : 'Pedir a domicilio'}</h3>
              <p>
                {en
                  ? 'Find restaurants and stores that deliver to your address and track your order.'
                  : 'Explora restaurantes y tiendas que entregan en tu dirección y sigue tu pedido.'}
              </p>
              <a className="text" href="/app/">
                {en ? 'Explore local stores' : 'Explorar comercios'}{' '}
                <svg>
                  <use href="#next" />
                </svg>
              </a>
            </article>
          </div>
        </div>
      </section>
      <section className="wrap pair pad" id="negocios">
        <img
          className="photo"
          src="/marca/web/office.webp"
          loading="lazy"
          alt="Divoox · Atención local"
        />
        <div className="copy">
          <h2>{en ? 'Work with Divoox' : 'Trabaja con Divoox'}</h2>
          <p>
            {en
              ? 'Get help with your first orders and resolve issues in person with a team in your city.'
              : 'Un equipo en tu ciudad para ayudarte con los primeros pedidos y resolver problemas en persona.'}
          </p>
          <details open>
            <summary>{en ? 'I run a business' : 'Tengo un negocio'}</summary>
            <p>
              {en
                ? 'Use Divoox Merchant to list products, manage orders and review sales. For deliveries from your own channels, explore'
                : 'Con Divoox Merchant puedes publicar tu catálogo, recibir pedidos y revisar tus ventas. Para tus propios envíos, conoce'}{' '}
              <a href={base + '/flex'}>Divoox Flex</a>.
            </p>
            <p>
              <a href={base + '/docs/restaurants/get-started'}>
                {en ? 'List my business' : 'Registrar mi negocio'}
              </a>{' '}
              <a href={base + '/calculator'}>{en ? 'Calculator' : 'Calculadora'}</a>
            </p>
          </details>
          <details
            id="conductores"
            open={typeof window !== 'undefined' && window.location.hash === '#conductores'}
          >
            <summary>{en ? 'I want to drive or deliver' : 'Quiero conducir o repartir'}</summary>
            <p>
              {en
                ? 'Register your vehicle in Divoox Driver. Check the payout and distance before you accept a trip.'
                : 'Registra tu vehículo en Divoox Driver y consulta el pago y la distancia antes de aceptar una oferta.'}
            </p>
            <p>
              <a href={base + '/docs/drivers/get-started'}>
                {en ? 'See requirements' : 'Ver requisitos'}
              </a>
            </p>
          </details>
        </div>
      </section>
      <section id="company" className="pad">
        <div className="wrap pair">
          <article>
            <h2>{en ? 'Our company' : 'Nuestra empresa'}</h2>
            <p>
              {en
                ? 'We bring rides and local deliveries together with support from a team in each city.'
                : 'Queremos que un solo equipo local pueda resolver tanto el viaje de una persona como la entrega de una tienda.'}
            </p>
            <a href={base + '/investor-relations'} className="text">
              {en ? 'Explore our business model' : 'Conocer el modelo de negocio'}
              <svg>
                <use href="#next" />
              </svg>
            </a>
          </article>
          <ol className="timeline">
            <li>
              <h3>{en ? 'Initial product' : 'Producto inicial'}</h3>
              <small>
                {en
                  ? 'Apps for customers, drivers and merchants.'
                  : 'Apps para clientes, conductores y comercios.'}
              </small>
            </li>
            <li className="now" aria-current="step">
              <h3>{en ? 'Today · Market validation' : 'Hoy · Validación comercial'}</h3>
              <small>
                {en
                  ? 'Local launches and follow-up on early trips and orders.'
                  : 'Lanzamientos locales y seguimiento de los primeros servicios.'}
              </small>
            </li>
            <li>
              <h3>{en ? 'Next step · Expansion' : 'Próximo paso · Expansión'}</h3>
              <small>
                {en
                  ? 'Expand where demand and local service capacity align.'
                  : 'Repetir el modelo donde haya demanda y capacidad de atención.'}
              </small>
            </li>
          </ol>
        </div>
      </section>
      <section id="expansion" className="wrap pad">
        <div className="spread">
          <h2>{en ? 'City by city' : 'Ciudad por ciudad'}</h2>
          <p>
            {en
              ? 'A local manager coordinates drivers and businesses in each area. Availability depends on your address and the time of day.'
              : 'Un gerente organiza a los conductores y comercios de cada zona. La disponibilidad de viajes, comida y envíos depende de tu dirección y del horario.'}
          </p>
        </div>
        <img
          className="widepic"
          src="/marca/web/clean.webp"
          alt="Divoox · Propuesta de una sede con conductores"
          loading="lazy"
        />
        <p className="caption">
          {en
            ? 'Concept image of a local office.'
            : 'Representación conceptual de una oficina local.'}
        </p>
        <div className="spread">
          <p>
            {en
              ? 'Check the app to see what’s available at your address. A city launch doesn’t guarantee a driver is available right now.'
              : 'Consulta en la app qué servicios llegan a tu dirección. Una apertura anunciada no garantiza que haya conductores disponibles en ese momento.'}
          </p>
          <a href="/app/" className="btn">
            {en ? 'Check coverage in the app' : 'Ver cobertura en la app'}
          </a>
        </div>
      </section>
      <section className="band pad">
        <div className="wrap pair">
          <div>
            <h2>{en ? 'Lead Divoox in your city' : 'Lidera Divoox en tu ciudad'}</h2>
            <p>
              {en
                ? 'We’re looking for entrepreneurs with local experience, an office and the resources to build a team. As a zone manager, you lead the launch, partnerships and daily support.'
                : 'Buscamos emprendedores con experiencia local, oficina y recursos para formar un equipo. Como gerente de zona, coordinas el lanzamiento, las alianzas y la atención diaria.'}
            </p>
            <div className="action">
              <a className="btn red" href={base + '/zone-managers#postulacion'}>
                {en ? 'Apply now' : 'Postularme'}
              </a>
              <button type="button" className="text" onClick={() => pelicula.current?.showModal()}>
                {en ? 'Watch video in Spanish' : 'Ver video'} · 1 min
              </button>
            </div>
          </div>
          <img className="photo" loading="lazy" alt="Divoox" src="/marca/web/shirt.webp" />
        </div>
      </section>
      <dialog ref={pelicula} onClose={() => pelicula.current?.querySelector('video')?.pause()}>
        <button
          type="button"
          aria-label={en ? 'Close' : 'Cerrar'}
          onClick={() => pelicula.current?.close()}
        >
          ×
        </button>
        <video
          controls
          playsInline
          preload="none"
          src="/media/docs-video/gerencia-zona-es-6bedfac5.mp4"
        />
      </dialog>
      <section className="wrap pair pad" id="app">
        <div className="apps">
          <div className="device">
            <img
              className="phone"
              loading="lazy"
              src={en ? '/marca/web/menu-en.webp' : '/marca/web/menu-es.webp'}
              alt={en ? 'Divoox services' : 'Servicios de Divoox'}
            />
          </div>
        </div>
        <div className="copy">
          <h2>{en ? 'Your city in your pocket' : 'Tu ciudad en el bolsillo'}</h2>
          <p>
            {en
              ? 'Get Divoox on Android or open the web app on your iPhone. Enter your address to find rides, restaurants and shops nearby.'
              : 'Descarga Divoox en Android o abre la aplicación web en tu iPhone. Elige tu dirección para encontrar viajes, restaurantes y tiendas cerca de ti.'}
          </p>
          <div className="action">
            <a className="btn red" href={base + '/download'}>
              {en ? 'Get Divoox' : 'Descargar Divoox'}
            </a>
            <a className="text" href="/app/">
              {en ? 'Use the web app' : 'Usar en la web'}
            </a>
          </div>
          <p className="caption">
            {en
              ? 'Customer app home screen. Services vary by location.'
              : 'Menú de la app de clientes. Los servicios varían por zona.'}
          </p>
        </div>
      </section>
    </div>
  );
}
export function Alianzas({ idioma }: Props) {
  const en = idioma === 'en',
    base = en ? '' : '/es';
  return (
    <main className="corporativa inv">
      <section className="wrap page pad" id="inversion">
        <a className="eyebrow" href={base + '/#company'}>
          ← Divoox
        </a>
        <h1>{en ? 'Investors and partners' : 'Inversionistas y alianzas'}</h1>
        <p>
          {en
            ? 'Divoox is validating its business model. Our super app connects mobility and local commerce. In each new area we recruit businesses and drivers, test routes and assess demand before expanding coverage.'
            : 'Divoox está en validación comercial. Nuestra superapp reúne movilidad y comercio local. Para abrir una zona, primero sumamos comercios y conductores, probamos rutas y evaluamos la demanda antes de ampliar la cobertura.'}
        </p>
        <details open>
          <summary>{en ? 'Business model and growth' : 'Modelo de negocio y crecimiento'}</summary>
          <p>
            {en
              ? 'Our model combines service commissions with tools for merchants. We evaluate each market through completed trips, active businesses and repeat orders.'
              : 'El modelo combina comisiones por servicios y herramientas para comercios. Para evaluar el crecimiento de cada ciudad importan los viajes completados, los comercios activos y los clientes que vuelven a pedir.'}
          </p>
        </details>
        <details>
          <summary>{en ? 'Funding stages' : 'Etapas de financiación'}</summary>
          <p>
            {en
              ? 'Operating milestones and funding rounds are separate. Divoox is not announcing an open funding round here.'
              : 'Los hitos operativos y las rondas de capital son distintos. Divoox no anuncia una ronda abierta en esta página.'}
          </p>
          <ol>
            <li>
              {en
                ? 'Bootstrapping and pre-seed · build and test the product.'
                : 'Recursos propios y presemilla · desarrollar y probar el producto.'}
            </li>
            <li>
              {en
                ? 'Seed · validate demand and customer acquisition costs.'
                : 'Semilla · validar la demanda y el costo de adquirir clientes.'}
            </li>
            <li>
              {en
                ? 'Series A · replicate a proven business model.'
                : 'Serie A · replicar un modelo comercial probado.'}
            </li>
            <li>
              {en
                ? 'Series B and beyond · scale operations and enter new markets.'
                : 'Series B y posteriores · ampliar operaciones y mercados.'}
            </li>
          </ol>
        </details>
        <details>
          <summary>{en ? 'Product vision' : 'Visión de producto'}</summary>
          <p>
            {en
              ? 'We’re exploring Divoox TV, vertical video and subscriptions. Future financial services would depend on partnerships and approvals.'
              : 'Exploramos Divoox TV, contenido vertical y suscripciones. Los posibles servicios financieros dependerán de socios y autorizaciones. Son proyectos futuros.'}
          </p>
        </details>
        <br />
        <a className="btn" href={base + '/contact'}>
          {en ? 'Contact our team' : 'Contactar al equipo'}
        </a>
      </section>
    </main>
  );
}
export function GuiasPie({ idioma }: Props) {
  const en = idioma === 'en',
    base = en ? '' : '/es';
  return (
    <div className="pie-columnas guias-extra">
      <nav>
        <h3>{en ? 'Rides and packages' : 'Viajes y envíos'}</h3>
        <a href={base + '/docs/ordering/home-screen'} target="_blank" rel="noopener noreferrer">
          {en ? 'Super app home screen' : 'Menú de la superapp'}
        </a>
        <a
          href={base + '/docs/ordering/where-divoox-works'}
          target="_blank"
          rel="noopener noreferrer"
        >
          {en ? 'Where Divoox operates' : 'Dónde funciona Divoox'}
        </a>
        <a href={base + '/docs/ordering/ride-car'} target="_blank" rel="noopener noreferrer">
          {en ? 'Book a car' : 'Viajar en carro'}
        </a>
        <a href={base + '/docs/ordering/ride-moto'} target="_blank" rel="noopener noreferrer">
          {en ? 'Book a motorcycle ride' : 'Viajar en moto'}
        </a>
        <a href={base + '/docs/ordering/ride-seguridad'} target="_blank" rel="noopener noreferrer">
          {en ? 'Ride safety' : 'Seguridad en el viaje'}
        </a>
        <a href={base + '/docs/ordering/send-package'} target="_blank" rel="noopener noreferrer">
          {en ? 'Send a package' : 'Enviar un paquete'}
        </a>
      </nav>
      <nav>
        <h3>{en ? 'Shopping and payments' : 'Compras y pagos'}</h3>
        <a href={base + '/docs/ordering/shop-stores'} target="_blank" rel="noopener noreferrer">
          {en ? 'Shop local stores' : 'Comprar en tiendas'}
        </a>
        <a
          href={base + '/docs/ordering/schedule-an-order'}
          target="_blank"
          rel="noopener noreferrer"
        >
          {en ? 'Schedule an order' : 'Programar un pedido'}
        </a>
        <a href={base + '/docs/ordering/payment-method'} target="_blank" rel="noopener noreferrer">
          {en ? 'Payment methods' : 'Métodos de pago'}
        </a>
        <a href={base + '/docs/ordering/divoox-balance'} target="_blank" rel="noopener noreferrer">
          {en ? 'Divoox balance' : 'Saldo Divoox'}
        </a>
        <a href={base + '/docs/ordering/cancel-order'} target="_blank" rel="noopener noreferrer">
          {en ? 'Cancel an order' : 'Cancelar un pedido'}
        </a>
        <a href={base + '/docs/ordering/saved-addresses'} target="_blank" rel="noopener noreferrer">
          {en ? 'Saved addresses' : 'Direcciones guardadas'}
        </a>
      </nav>
      <nav>
        <h3>{en ? 'Selling and driving' : 'Vender y conducir'}</h3>
        <a href={base + '/docs/restaurants/menu'} target="_blank" rel="noopener noreferrer">
          {en ? 'Create a menu' : 'Crear un menú'}
        </a>
        <a
          href={base + '/docs/restaurants/store-catalog'}
          target="_blank"
          rel="noopener noreferrer"
        >
          {en ? 'Upload a catalog' : 'Subir un catálogo'}
        </a>
        <a href={base + '/docs/restaurants/orders'} target="_blank" rel="noopener noreferrer">
          {en ? 'Manage orders' : 'Gestionar pedidos'}
        </a>
        <a href={base + '/docs/restaurants/earnings'} target="_blank" rel="noopener noreferrer">
          {en ? 'Merchant earnings' : 'Ventas del comercio'}
        </a>
        <a
          href={base + '/docs/drivers/complete-delivery'}
          target="_blank"
          rel="noopener noreferrer"
        >
          {en ? 'Complete a delivery' : 'Completar una entrega'}
        </a>
        <a
          href={base + '/docs/drivers/earnings-breakdown'}
          target="_blank"
          rel="noopener noreferrer"
        >
          {en ? 'Driver earnings' : 'Ganancias del conductor'}
        </a>
      </nav>
      <nav>
        <h3>{en ? 'Operations and logistics' : 'Gestión y logística'}</h3>
        <a
          href={base + '/docs/business/zone-manager-handbook'}
          target="_blank"
          rel="noopener noreferrer"
        >
          {en ? 'Zone manager handbook' : 'Manual del gerente de zona'}
        </a>
        <a
          href={base + '/docs/business/zone-manager-live-team'}
          target="_blank"
          rel="noopener noreferrer"
        >
          {en ? 'Live team activity' : 'Mi equipo en vivo'}
        </a>
        <a
          href={base + '/docs/business/flex-getting-started'}
          target="_blank"
          rel="noopener noreferrer"
        >
          {en ? 'Get started with Flex' : 'Primeros pasos en Flex'}
        </a>
        <a href={base + '/docs/business/flex-routes'} target="_blank" rel="noopener noreferrer">
          {en ? 'Plan routes' : 'Organizar rutas'}
        </a>
        <a href={base + '/docs/business/flex-tracking'} target="_blank" rel="noopener noreferrer">
          {en ? 'Shipment tracking' : 'Seguimiento de envíos'}
        </a>
        <a href={base + '/docs/business/flex-api'} target="_blank" rel="noopener noreferrer">
          {en ? 'Divoox Flex API' : 'API de Divoox Flex'}
        </a>
      </nav>
    </div>
  );
}
