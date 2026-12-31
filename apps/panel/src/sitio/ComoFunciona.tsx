import { type Idioma, enIdioma } from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { Icono } from './Icono';
import { BannerArriba } from './BannerCarretera';

/**
 * «Cómo funciona Divoox» (/how-it-works): el modelo completo de la empresa en una sola página,
 * para clientes, restaurantes, repartidores, futuros franquiciados y buscadores (Google y los de IA).
 * Dictado por Richard el 12 oct 2026. Las cifras de dinero son las ya publicadas en la portada;
 * C-SIN-FRANQUICIAS (30 nov 2026): Divoox no vende franquicias; cada zona abre con un Gerente de Zona.
 */
const T = {
  es: {
    etiqueta: 'Cómo funciona',
    titulo: 'Cómo funciona Divoox',
    intro:
      'Divoox es una plataforma de reparto: una app para pedir comida a domicilio hecha para que ganen los tres: el que tiene hambre, el restaurante del barrio y el repartidor. Aquí explicamos todo, sin letra pequeña: cómo pides, cómo vende un restaurante, cómo gana un repartidor, a dónde va cada dólar y cómo abrimos una ciudad nueva desde cero.',
    indice: 'En esta página',
    tres: {
      titulo: 'Tres personas, una sola entrega',
      partes: [
        {
          id: 'customers',
          img: '/docs/recorrido-cliente-inicio-es.webp',
          alt: 'Pantalla real de la app de Divoox con los servicios y los restaurantes cercanos',
          titulo: 'Si tienes hambre',
          puntos: [
            'Abres la app, ves los restaurantes abiertos cerca de ti y eliges.',
            'Antes de pagar ves todo el desglose: comida, envío, servicio y propina. Sin sorpresas.',
            'Pagas dentro de la app con tu tarjeta, sin salir a otra página; queda guardada si quieres.',
            'Sigues el pedido en vivo en el mapa, desde la cocina hasta tu puerta.',
            'Si se acabó algo de tu pedido, el restaurante te pregunta antes de prepararlo: tú decides y no pagas lo que no llega.',
            'Tu restaurante favorito te premia: regalo de cumpleaños, tarjeta de sellos y sorpresas cuando vuelves.',
          ],
        },
        {
          id: 'restaurants',
          img: '/docs/recorrido-restapp-nuevo-es.webp',
          alt: 'Pantalla real de la app Divoox Merchant con un pedido nuevo y el tiempo para aceptarlo',
          titulo: 'Si tienes un restaurante',
          puntos: [
            'Comisión baja y clara: 10 % tus tres primeros meses para ayudarte a conseguir clientes, y 13 % desde el cuarto mes. Algunas ciudades tienen un porcentaje fijo, que ves en tu panel. Las grandes plataformas cobran del 15 al 30 %.',
            'Esos 3 puntos de más se invierten completos en tres cosas para ti: publicidad que te trae más clientes, de más calidad, y muchas más ventas; prioridad en el posicionamiento dentro de la app, más arriba en las listas y en las búsquedas; y un banner de tu negocio en la app.',
            'Todas las funciones incluidas y sin contratos de permanencia. Cada pedido trae el desglose exacto de lo que pagó el cliente y lo que recibes.',
            'Los pedidos llegan a una tablet con una alarma que suena hasta que alguien los acepta.',
            'Ves lo que te toca en cada pedido. Los pagos van por Stripe: tus datos bancarios nunca pasan por nosotros.',
            '¿Se acabó un plato de un pedido? Se lo preguntas al cliente desde la app y esperas su respuesta antes de marcarlo listo.',
            'Decides cuánto invertir en fidelidad: tú pones los regalos y nosotros traemos de vuelta a tus clientes.',
          ],
        },
        {
          id: 'drivers',
          img: '/docs/recorrido-repartidor-oferta-es.webp',
          alt: 'Pantalla real de la app del repartidor con una oferta: ganancia, distancia y minutos',
          titulo: 'Si repartes',
          puntos: [
            'Ves cuánto ganas antes de aceptar cada pedido. Si no te conviene, lo rechazas y no te baja de nivel.',
            'Te quedas con el 100 % de la propina, siempre.',
            'Hay un pago mínimo por pedido: si envío y propina no llegan, Divoox pone la diferencia.',
            'Los pedidos te llegan por cercanía y tu nivel te da prioridad en los pedidos grandes.',
            'Llegas con la app de mapas que prefieras: Google Maps, Waze o Apple Maps.',
            'Si el cliente pide entrega en mano con PIN, se lo entregas solo con su código de 4 dígitos.',
          ],
        },
      ],
    },
    dinero: {
      titulo: 'A dónde va cada dólar',
      texto:
        'La transparencia es nuestra ventaja. Así se reparte un pedido típico de 30 dólares de comida en un restaurante en sus tres primeros meses (10 % de comisión), a 2 km y con 4 dólares de propina. El cliente paga 39,98 USD: comida 30,00, envío 3,99, servicio 1,99 y propina 4,00.',
      filas: [
        ['El restaurante recibe', 'la comida menos su comisión del 10 %', '27,00 USD'],
        [
          'El repartidor recibe',
          'su pago mínimo de 5 dólares más el 100 % de la propina',
          '9,00 USD',
        ],
        [
          'Divoox recibe',
          'la comisión y el servicio, menos lo que completa al repartidor (de ahí paga la tarjeta)',
          '3,98 USD',
        ],
      ],
      nota: 'Desde el cuarto mes la comisión es del 13 %: el restaurante recibe 26,10 USD y los 0,90 USD de diferencia se invierten en publicidad para traerle más clientes, prioridad en el posicionamiento dentro de la app (más arriba en las listas y en las búsquedas de Divoox) y un banner de su negocio en la app. Cada pedido muestra su propio desglose antes de pagar.',
    },
    frio: {
      titulo: 'El arranque en frío, paso a paso',
      texto:
        'Toda app de reparto tiene el mismo problema al empezar: los restaurantes no entran si no hay clientes, los clientes no piden si no hay restaurantes y los repartidores no se quedan si no hay pedidos. Lo resolvemos en este orden:',
      pasos: [
        [
          'Restaurantes primero',
          'Firmamos entre 20 y 40 restaurantes de la zona y les entregamos su kit antes de abrir.',
        ],
        [
          'La flota lista',
          'Las motos y los primeros repartidores, entrenados y con la app probada en la calle.',
        ],
        [
          'Clientes esperando',
          'Lista de espera y campaña local semanas antes, con una promoción para el primer pedido.',
        ],
        [
          'Día de apertura',
          'Se abre la zona con todo junto: restaurantes, repartidores y vecinos con hambre.',
        ],
        [
          'Los primeros 90 días',
          'Medimos tiempos, quejas y ventas por restaurante, y ajustamos cada semana hasta que la ciudad camine sola.',
        ],
      ],
    },
    sinergia: {
      titulo: 'La rueda que se empuja sola',
      texto:
        'Cuando la ciudad arranca, cada parte empuja a la otra: más restaurantes atraen más clientes; más clientes hacen más pedidos; más pedidos le dan más ganancia a los repartidores; más repartidores hacen las entregas más rápidas; y las entregas rápidas traen todavía más clientes.',
      rueda: ['Restaurantes', 'Clientes', 'Pedidos', 'Repartidores', 'Entregas rápidas'],
    },
    distintos: {
      titulo: 'Lo que nos hace distintos',
      items: [
        [
          'Comisión baja, con publicidad y prioridad incluidas',
          '10 % los tres primeros meses y 13 % después, con 3 puntos que van a publicidad, prioridad en la app y un banner para el restaurante.',
        ],
        ['El 100 % de la propina', 'Es del repartidor. Siempre.'],
        [
          'Fidelidad pagada por el restaurante',
          'Cada restaurante decide cómo premiar a sus clientes.',
        ],
        ['Bilingüe de verdad', 'Español e inglés en todo: apps, menús, recibos y soporte.'],
      ],
    },
    preguntas: {
      titulo: 'Preguntas frecuentes',
      items: [
        [
          '¿En qué ciudades está Divoox?',
          'Abrimos ciudad por ciudad. En el pie de esta página están todos los países y ciudades, con su estado.',
        ],
        [
          '¿Cuánto cobra Divoox a los restaurantes?',
          '10 % de comisión los tres primeros meses desde que tu comercio queda aprobado y 13 % desde el cuarto mes. Esos 3 puntos se invierten en publicidad para traerte más clientes, prioridad en el posicionamiento dentro de la app (más arriba en las listas y en las búsquedas de Divoox) y un banner de tu negocio en la app. El cambio es automático y no hay contratos de permanencia. En algunas ciudades la comisión es un solo porcentaje fijo desde el primer día: lo ves en tu panel, en «Tu comisión».',
        ],
        [
          '¿El repartidor se queda con la propina?',
          'Sí, con el 100 %. Además hay un pago mínimo por pedido que pone Divoox si hace falta.',
        ],
        [
          '¿Cómo se abre Divoox en mi ciudad?',
          'Zona por zona, con un Gerente de Zona: un empresario local que arma el equipo, lo organiza y lo atiende en sitio. Si te interesa llevar Divoox a tu ciudad, postúlate en «Sé Gerente de Zona», al pie de la página.',
        ],
        [
          '¿Divoox funciona en otros países?',
          'Sí. El modelo es el mismo en cualquier país: la app es bilingüe y cada ciudad tiene sus restaurantes y sus repartidores, con soporte en tu idioma.',
        ],
      ],
    },
    cta: 'Avísame cuando Divoox llegue a mi ciudad',
  },
  en: {
    etiqueta: 'How it works',
    titulo: 'How Divoox works',
    intro:
      'Divoox is a delivery platform: an app to order food delivery built so all three win: the hungry customer, the neighborhood restaurant, and the driver. Here we explain everything, no fine print: how you order, how a restaurant sells, how a driver earns, where every dollar goes, and how we launch a new city from scratch.',
    indice: 'On this page',
    tres: {
      titulo: 'Three people, one delivery',
      partes: [
        {
          id: 'customers',
          img: '/docs/recorrido-cliente-inicio-en.webp',
          alt: 'Real Divoox app screen with services and restaurants nearby',
          titulo: 'If you’re hungry',
          puntos: [
            'Open the app, see the restaurants open near you, and pick one.',
            'Before you pay you see the full breakdown: food, delivery, service, and tip. No surprises.',
            'Pay inside the app with your card, without leaving to another page; it stays saved if you want.',
            'Follow your order live on the map, from the kitchen to your door.',
            'If something in your order runs out, the restaurant asks you before making it: you decide, and you don’t pay for what doesn’t arrive.',
            'Your favorite restaurant rewards you: a birthday gift, a punch card, and surprises when you come back.',
          ],
        },
        {
          id: 'restaurants',
          img: '/docs/recorrido-restapp-nuevo-en.webp',
          alt: 'Real Divoox Merchant app screen with a new order and the time to accept it',
          titulo: 'If you own a restaurant',
          puntos: [
            'A low, clear commission: 10% for your first three months to help you build your customer base, and 13% from month four. Some cities have a fixed rate, shown in your dashboard. The big platforms charge 15% to 30%.',
            'Those extra 3 points go entirely into three things for you: advertising that brings you more customers, better customers, and a lot more sales; priority placement in the app, higher in lists and search results; and a banner for your business in the app.',
            'Every feature included and no long-term contracts. Every order shows exactly what the customer paid and what you receive.',
            'Orders arrive on a tablet with an alarm that keeps ringing until someone accepts.',
            'See what you’re owed on every order. Payments go through Stripe: your bank details never go through us.',
            'Out of an item in an order? Ask the customer from the app and wait for their answer before marking it ready.',
            'You decide how much to invest in loyalty: you set the gifts and we bring your customers back.',
          ],
        },
        {
          id: 'drivers',
          img: '/docs/recorrido-repartidor-oferta-en.webp',
          alt: 'Real driver app screen with an offer: earnings, distance, and minutes',
          titulo: 'If you deliver',
          puntos: [
            'See what you’ll earn before accepting each order. If it’s not worth it, decline and your level stays the same.',
            'Keep 100% of the tip, always.',
            'There’s a minimum pay per order: if delivery and tip fall short, Divoox makes up the difference.',
            'Orders come to you by proximity, and your level gives you priority on larger orders.',
            'Get there with the maps app you prefer: Google Maps, Waze, or Apple Maps.',
            'When the customer asks for a hand-off with a PIN, you hand over the order only with their 4-digit code.',
          ],
        },
      ],
    },
    dinero: {
      titulo: 'Where every dollar goes',
      texto:
        'Transparency is our edge. Here’s how a typical $30 food order from a restaurant in its first three months (10% commission), 2 km away with a $4 tip, is split. The customer pays $39.98: food $30.00, delivery $3.99, service $1.99, and a $4.00 tip.',
      filas: [
        ['The restaurant gets', 'the food minus its 10% commission', '$27.00'],
        ['The driver gets', 'their $5 minimum pay plus 100% of the tip', '$9.00'],
        [
          'Divoox gets',
          'the commission and service fee, minus what it adds to the driver’s pay (card processing comes out of this)',
          '$3.98',
        ],
      ],
      nota: 'From month four the commission is 13%: the restaurant gets $26.10, and the $0.90 difference is invested in advertising to bring it more customers, priority placement in the app (higher in Divoox lists and search results), and a banner for its business in the app. Every order shows its own breakdown before you pay.',
    },
    frio: {
      titulo: 'The cold start, step by step',
      texto:
        'Every delivery app has the same problem at the start: restaurants won’t join without customers, customers won’t order without restaurants, and drivers won’t stay without orders. We solve it in this order:',
      pasos: [
        [
          'Restaurants first',
          'We sign 20 to 40 local restaurants and deliver their kit before opening.',
        ],
        [
          'The fleet, ready',
          'The motorbikes and the first drivers, trained and with the app tested on the street.',
        ],
        [
          'Customers waiting',
          'A waitlist and a local campaign weeks ahead, with a first-order promotion.',
        ],
        [
          'Opening day',
          'The area opens with everything together: restaurants, drivers, and hungry neighbors.',
        ],
        [
          'The first 90 days',
          'We track times, complaints, and sales per restaurant, and adjust every week until the city runs on its own.',
        ],
      ],
    },
    sinergia: {
      titulo: 'The wheel that pushes itself',
      texto:
        'Once a city starts, each part pushes the next: more restaurants attract more customers; more customers place more orders; more orders mean more earnings for drivers; more drivers make deliveries faster; and faster deliveries bring even more customers.',
      rueda: ['Restaurants', 'Customers', 'Orders', 'Drivers', 'Fast deliveries'],
    },
    distintos: {
      titulo: 'What makes us different',
      items: [
        [
          'Low commission, advertising and priority included',
          '10% for the first three months and 13% after that, with 3 points invested in advertising, priority placement, and an in-app banner for the restaurant.',
        ],
        ['100% of the tip', 'It belongs to the driver. Always.'],
        [
          'Loyalty funded by the restaurant',
          'Each restaurant decides how to reward its customers.',
        ],
        ['Truly bilingual', 'English and Spanish everywhere: apps, menus, receipts, and support.'],
      ],
    },
    preguntas: {
      titulo: 'Frequently asked questions',
      items: [
        [
          'Which cities is Divoox in?',
          'We open city by city. The footer of this page lists every country and city with its status.',
        ],
        [
          'How much does Divoox charge restaurants?',
          'A 10% commission for the first three months after your business is approved, and 13% from month four. Those 3 points are invested in advertising to bring you more customers, priority placement in the app (higher in Divoox lists and search results), and a banner for your business in the app. The change is automatic, with no long-term contracts. In some cities the commission is a single fixed rate from day one: you see it in your dashboard, under “Your commission.”',
        ],
        [
          'Does the driver keep the tip?',
          'Yes, 100% of it. There’s also a minimum pay per order that Divoox tops up when needed.',
        ],
        [
          'How does Divoox open in my city?',
          'Zone by zone, with a Zone Manager: a local entrepreneur who builds the team, organizes it and supports it on site. If you’d like to bring Divoox to your city, apply under «Become a Zone Manager» at the bottom of the page.',
        ],
        [
          'Does Divoox work in other countries?',
          'Yes. The model is the same in any country: the app is bilingual and every city has its own restaurants and drivers, with support in your language.',
        ],
      ],
    },
    cta: 'Let me know when Divoox comes to my city',
  },
};

export const PREGUNTAS_COMO_FUNCIONA = {
  es: T.es.preguntas.items,
  en: T.en.preguntas.items,
};

export function ComoFunciona({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const secciones: [string, string][] = [
    ['tres', t.tres.titulo],
    ['dinero', t.dinero.titulo],
    ['launch', t.frio.titulo],
    ['synergy', t.sinergia.titulo],
    ['distintos', t.distintos.titulo],
    ['faq', t.preguntas.titulo],
  ];
  return (
    <>
      <BannerArriba idioma={idioma} estilo="avenida" />
      <main className="como">
        <Enlace a="/" className="docs-volver">
          {idioma === 'en' ? '← Back to home' : '← Volver al inicio'}
        </Enlace>
        <span className="ld-etiqueta">{t.etiqueta}</span>
        <h1>{t.titulo}</h1>
        <p className="ld-entrada">{t.intro}</p>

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

        <section id="tres" className="como-seccion">
          <h2>{t.tres.titulo}</h2>
          <div className="como-tres">
            {t.tres.partes.map((p) => (
              <article key={p.id} id={p.id} className="como-parte">
                <img src={p.img} alt={p.alt} loading="lazy" width={520} height={600} />
                <h3>{p.titulo}</h3>
                <ul>
                  {p.puntos.map((x) => (
                    <li key={x}>
                      <Icono nombre="listo" tamano={16} /> {x}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        <section id="dinero" className="como-seccion">
          <h2>{t.dinero.titulo}</h2>
          <p>{t.dinero.texto}</p>
          <table className="como-dinero">
            <tbody>
              {t.dinero.filas.map(([quien, que, cuanto]) => (
                <tr key={quien}>
                  <th scope="row">{quien}</th>
                  <td>{que}</td>
                  <td className="como-monto">{cuanto}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="como-nota">{t.dinero.nota}</p>
        </section>

        <section id="launch" className="como-seccion">
          <h2>{t.frio.titulo}</h2>
          <p>{t.frio.texto}</p>
          <ol className="como-pasos">
            {t.frio.pasos.map(([titulo, texto], i) => (
              <li key={titulo}>
                <span className="como-numero" aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <h3>{titulo}</h3>
                  <p>{texto}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section id="synergy" className="como-seccion">
          <h2>{t.sinergia.titulo}</h2>
          <div className="como-sinergia">
            <p>{t.sinergia.texto}</p>
            <Rueda pasos={t.sinergia.rueda} titulo={t.sinergia.titulo} />
          </div>
        </section>

        <section id="distintos" className="como-seccion">
          <h2>{t.distintos.titulo}</h2>
          <ul className="como-tarjetas">
            {t.distintos.items.map(([titulo, texto]) => (
              <li key={titulo}>
                <h3>{titulo}</h3>
                <p>{texto}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="faq" className="como-seccion">
          <h2>{t.preguntas.titulo}</h2>
          {t.preguntas.items.map(([p, r]) => (
            <details key={p} className="como-pregunta">
              <summary>{p}</summary>
              <p>{r}</p>
            </details>
          ))}
        </section>

        <p className="como-cta">
          <Enlace a="/#customers" className="boton">
            {t.cta}
          </Enlace>
        </p>
      </main>
    </>
  );
}

/** La rueda de la sinergia, dibujada (sin imágenes externas): cinco pasos en círculo. */
function Rueda({ pasos, titulo }: { pasos: string[]; titulo: string }) {
  const r = 105;
  const c = 150;
  return (
    <svg viewBox="0 0 300 300" className="como-rueda" role="img" aria-label={titulo}>
      <circle
        cx={c}
        cy={c}
        r={r}
        fill="none"
        stroke="#101010"
        strokeWidth="2"
        strokeDasharray="6 6"
      />
      {pasos.map((p, i) => {
        const a = (i / pasos.length) * Math.PI * 2 - Math.PI / 2;
        const x = c + r * Math.cos(a);
        const y = c + r * Math.sin(a);
        return (
          <g key={p}>
            <circle cx={x} cy={y} r="35" fill={i === 0 ? '#F20D20' : '#101010'} />
            <text x={x} y={y} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#FFFFFF">
              {/* Una palabra por renglón para que quepa dentro del círculo. */}
              {p.split(' ').map((palabra, j, todas) => (
                <tspan key={palabra} x={x} dy={j === 0 ? 3 - (todas.length - 1) * 5 : 10}>
                  {palabra}
                </tspan>
              ))}
            </text>
          </g>
        );
      })}
      <text x={c} y={c + 5} textAnchor="middle" fontSize="16" fontWeight="800" fill="#101010">
        Divoox
      </text>
    </svg>
  );
}
