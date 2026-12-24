import { useEffect, useState } from 'react';
import { type Idioma, bonoBienvenidaVigente, enIdioma, videosVigentes } from '@tumbite/compartido';
import { DesfileFlota } from './DesfileFlota';
import { Portada } from './Corporativa';
import { Icono, type NombreIcono } from './Icono';
import { BotonDescargas, BotonGooglePlay, TEXTOS_TIENDAS } from './Tiendas';
import { TresFormas } from './TresFormas';
import { CONTACTO, TEXTOS_SITIO } from './textos';
import { fraseCiudadConRegalo, useCiudadesConRegalo, useFinBono } from './finBonoWeb';
import './portada.css';
import { FranjaVideos } from './RedesSociales';
import { Lanzamientos } from './Lanzamientos';
import { CarruselShorts } from './CarruselShorts';
import { AnuncioInternoWeb } from './AnuncioInternoWeb';

/**
 * Fotos del kit de marca aprobado (public/marca) y, para las pantallas de la app, SOLO capturas
 * originales del recorrido real (public/docs/recorrido-*, regla de Richard del 18 oct 2026: nada
 * de pantallas inventadas donde se presente «así es la app»).
 */
const IMG = {
  mascota: '/marca/mascota.webp',
};

const ALT = {
  es: {
    servicios: 'Moto · Carro · Envíos · Comida',
    // C-PORTADA-CAMPANA: una descripción por pantalla real (en el orden de PANTALLAS_PORTADA).
    app: {
      moto: 'Pantalla real de la app Divoox: pedir un viaje en moto con el precio fijo antes de pedir',
      carro: 'Pantalla real de la app Divoox: las categorías de Carro con su precio',
      envios: 'Pantalla real de la app Divoox: un envío con su precio antes de pedirlo',
      comida: 'Pantalla real de la app Divoox: el menú de un restaurante',
      bienvenida:
        'Pantalla real de la app Divoox: el aviso «Bienvenido a Divoox: tienes un regalo» de 5 US$',
      registro: 'Pantalla real de Divoox Driver: el registro del conductor',
      oferta:
        'Pantalla real de Divoox Driver: una oferta de viaje con lo que ganas antes de aceptar',
      ganancias: 'Pantalla real de Divoox Driver: tus ganancias',
      equipo: 'Pantalla real de Divoox Driver: tu equipo del Gerente de Zona',
      merchant: 'Pantalla real de Divoox Merchant: los pedidos del negocio',
    },
    restaurante:
      'Un repartidor de Divoox recoge un pedido en el mostrador de un restaurante de comida rápida',
    repartidor: 'Repartidora de Divoox en bicicleta por la ciudad',
    miami: 'Cartel de Divoox en una autopista',
    local: 'Local de Divoox',
    mascota: 'Mascota de Divoox',
  },
  en: {
    servicios: 'Moto · Car · Delivery · Food',
    app: {
      moto: 'Real Divoox app screen: requesting a motorcycle ride with the fixed price shown first',
      carro: 'Real Divoox app screen: the Car categories with their prices',
      envios: 'Real Divoox app screen: a delivery with its price before you request it',
      comida: 'Real Divoox app screen: a restaurant menu',
      bienvenida: 'Real Divoox app screen: your Divoox Balance with the $5 welcome gift',
      registro: 'Real Divoox Driver screen: driver sign-up',
      oferta: 'Real Divoox Driver screen: a ride offer showing what you earn before you accept',
      ganancias: 'Real Divoox Driver screen: your earnings',
      equipo: 'Real Divoox Driver screen: your Zone Manager team',
      merchant: 'Real Divoox Merchant screen: the business’s orders',
    },
    restaurante: 'A Divoox driver picks up an order at a fast-food restaurant counter',
    repartidor: 'Divoox driver riding a bike through the city',
    miami: 'Divoox billboard on a highway',
    local: 'Divoox storefront',
    mascota: 'Divoox mascot',
  },
};

/**
 * C-PORTADA-CAMPANA (30 nov 2026): las pantallas de la portada son capturas REALES de las apps de
 * hoy (cliente, Divoox Driver y Divoox Merchant), con datos neutros, en public/portada/ y en WebP
 * livianas (se cargan en un celular de Venezuela). Español con ejemplos de Venezuela; inglés con
 * ejemplos de Estados Unidos (C-CAPTURAS-POR-IDIOMA). Originales en docs/capturas/portada/.
 */
export const PANTALLAS_PORTADA = [
  'moto',
  'carro',
  'envios',
  'comida',
  'bienvenida',
  'registro',
  'oferta',
  'ganancias',
  'equipo',
  'merchant',
] as const;
export type PantallaPortada = (typeof PANTALLAS_PORTADA)[number];
export const pantallaPortada = (nombre: PantallaPortada, idioma: Idioma) =>
  `/portada/${nombre}-${idioma}.webp`;

/** La descripción de una pantalla real, en el idioma de la página. */
const altPantalla = (a: (typeof ALT)['es'], nombre: PantallaPortada) =>
  new Map(Object.entries(a.app)).get(nombre) ?? '';

/** Un teléfono con una pantalla real. */
function Pantalla({
  nombre,
  idioma,
  alt,
  prioridad = false,
  arriba = prioridad,
  clase = '',
}: {
  nombre: PantallaPortada;
  idioma: Idioma;
  alt: string;
  /** La pantalla principal de arriba: se pide primero. */
  prioridad?: boolean;
  /** Se ve sin bajar: se carga de entrada (no perezosa). */
  arriba?: boolean;
  clase?: string;
}) {
  return (
    <img
      className={`ld-app ld-app-real ${clase}`.trim()}
      src={pantallaPortada(nombre, idioma)}
      alt={alt}
      width={360}
      height={782}
      loading={arriba ? 'eager' : 'lazy'}
      decoding="async"
      {...(prioridad ? { fetchPriority: 'high' as const } : {})}
    />
  );
}

/** C-FIN-BONO-12DIC: la pregunta frecuente del regalo de bienvenida (sale junto con su sección). */
export const esPreguntaDelBono = (p: string | undefined) =>
  /bienvenida|welcome gift/i.test(p ?? '');

export function Landing({ idioma, ahora }: { idioma: Idioma; ahora?: Date }) {
  const t = enIdioma(TEXTOS_SITIO, idioma);
  // C-FIN-BONO-12DIC (orden de Richard): desde el 12 dic 2026 a las 00:00 de Venezuela la portada deja
  // de anunciar los 5 US$ sola (la sección y su pregunta frecuente). Nadie tiene que tocar la web.
  // C-PROMOCIONES-PANEL: con la fecha que Richard fija en el panel (la misma del servidor).
  const finBono = useFinBono();
  const conRegalo = useCiudadesConRegalo();
  const bono =
    finBono === undefined
      ? bonoBienvenidaVigente(ahora ?? new Date())
      : bonoBienvenidaVigente(ahora ?? new Date(), finBono);
  const tt = enIdioma(TEXTOS_TIENDAS, idioma);
  const a = enIdioma(ALT, idioma);
  const prefijo = idioma === 'es' ? '/es' : '';
  // El WhatsApp de soporte lo da el servidor (variable del sitio): aparece solo cuando exista.
  const [whatsapp, setWhatsapp] = useState('');
  useEffect(() => {
    fetch('/datos/publico')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { whatsapp?: string } | null) => setWhatsapp(d?.whatsapp ?? ''))
      .catch(() => setWhatsapp(''));
  }, []);
  return (
    <main className="ld">
      {/* C-ANUNCIO-INTERNO: el anuncio del día (una vez al día por navegador; se cierra con un toque). */}
      <AnuncioInternoWeb idioma={idioma} ahora={ahora} />
      <Portada idioma={idioma} />
      {/* C-PORTADA-LANZAMIENTOS: las ciudades con fecha confirmada y la invitación a Gerente de Zona. */}
      <Lanzamientos idioma={idioma} />

      {/* C-BIENVENIDA-UNA-CIUDAD: solo la ciudad que el dueño abrió, y solo mientras tiene cupo. */}
      {conRegalo.map((c) => (
        <p key={c.ciudad} className="ld-regalo-ciudad" data-testid="regalo-ciudad">
          {fraseCiudadConRegalo(c, idioma)}{' '}
          <a href={idioma === 'es' ? '/es/promo-terms' : '/promo-terms'}>
            {idioma === 'en' ? 'Terms' : 'Condiciones'}
          </a>
        </p>
      ))}

      <details
        className="mas-servicios"
        open={
          typeof window !== 'undefined' &&
          ['#customers', '#restaurants', '#drivers'].includes(window.location.hash)
        }
      >
        <summary>
          {idioma === 'en'
            ? 'More about rides, stores and drivers'
            : 'Más sobre viajes, comercios y conductores'}
        </summary>
        <DesfileFlota lema={t.hero.etiqueta} servicios={a.servicios} />
        <section className="ld-hero">
          <div className="ld-hero-texto">
            {' '}
            <div className="ld-ctas">
              {/* Los tres botones del hero bajan a su sección (qué es y cómo empezar); el botón de
                la sección lleva a crear la cuenta. Antes mandaban directo a entrar, sin explicar. */}
              <a className="ld-cta" href="#customers">
                <Icono nombre="pizza" tamano={18} /> {t.hero.pedir}
              </a>
              <a className="ld-cta" href="#restaurants">
                <Icono nombre="chef" tamano={18} /> {t.hero.restaurante}
              </a>
              <a className="ld-cta" href="#drivers">
                <Icono nombre="moto" tamano={18} /> {t.hero.repartir}
              </a>
            </div>
            <div className="ld-tiendas">
              {/* C-DESCARGAS: del banner principal a la zona de descarga, donde cada quien elige. */}
              <BotonDescargas idioma={idioma} />
            </div>
          </div>
          <div className="ld-hero-apps">
            <Pantalla
              nombre="carro"
              idioma={idioma}
              alt={a.app.carro}
              clase="ld-app-atras"
              arriba
            />
            <Pantalla nombre="moto" idioma={idioma} alt={a.app.moto} prioridad />
          </div>
        </section>

        {/* Los tres caminos, claros y arriba: nadie tiene que adivinar ni bajar. */}
        <section className="ld-entradas" aria-label={t.hero.pedir}>
          {t.hero.entradas.map(([titulo, texto, boton], i) => {
            const destino = ['/app/', '/panel', '/driver/'].at(i) ?? '/';
            // C-ENTRADAS-CON-FOTO (8 nov 2026): foto real arriba, sin íconos rojos.
            const foto = ['comida', 'restaurante', 'repartir'].at(i) ?? 'comida';
            return (
              <a key={titulo} className="ld-entrada-tarjeta" href={destino}>
                <div className="ld-entrada-foto">
                  <img
                    src={`/marca/entradas/${foto}.webp`}
                    alt=""
                    width={960}
                    height={540}
                    loading={i === 0 ? 'eager' : 'lazy'}
                  />
                  <span>{t.hero.publicos.at(i)}</span>
                </div>
                <div className="ld-entrada-cuerpo">
                  <strong>{titulo}</strong>
                  <p>{texto}</p>
                  <span className="boton">
                    {boton} <span aria-hidden="true">→</span>
                  </span>
                </div>
              </a>
            );
          })}
        </section>

        <ul className="ld-ventajas">
          {t.ventajas.map(([icono, fuerte, suave]) => (
            <li key={fuerte}>
              <span className="ld-icono">
                <Icono nombre={icono as NombreIcono} />
              </span>
              <strong>{fuerte}</strong>
              <small>{suave}</small>
            </li>
          ))}
        </ul>

        {/* 2 · C-PORTADA-CAMPANA: los cuatro servicios, cada uno con su pantalla real. */}
        <section id="customers" className="ld-seccion">
          <span className="ld-etiqueta">{t.servicios.etiqueta}</span>
          <h2>{t.servicios.titulo}</h2>
          <ul className="ld-servicios">
            {t.servicios.lista.map(([titulo, texto], i) => {
              const nombre = (['moto', 'carro', 'envios', 'comida'] as const).at(i) ?? 'moto';
              return (
                <li key={titulo} data-testid={`servicio-${nombre}`}>
                  <Pantalla nombre={nombre} idioma={idioma} alt={altPantalla(a, nombre)} />
                  <div className="ld-paso-texto">
                    <h3>{titulo}</h3>
                    <p>{texto}</p>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="ld-accion" data-testid="accion-comensal">
            <h3>{t.acciones.comensal.titulo}</h3>
            <p>{t.acciones.comensal.texto}</p>
            <a className="boton" href="/app/">
              {t.acciones.comensal.boton}
            </a>
            {/* C-DESCARGAS-TRES-FORMAS: Google Play, en iPhone desde la web y (cuando exista) el App Store. */}
            <TresFormas app="cliente" idioma={idioma} compacta />
          </div>
        </section>

        {/* 2b · C-PORTADA-CAMPANA: los 5 US$ de bienvenida, con la pantalla real del aviso. */}
        {bono ? (
          <section
            id="welcome"
            className="ld-seccion ld-clara ld-bienvenida"
            data-testid="bienvenida"
          >
            <div className="ld-bienvenida-texto">
              <span className="ld-etiqueta">{t.bienvenida.etiqueta}</span>
              <h2>{t.bienvenida.titulo}</h2>
              <p className="ld-entrada">{t.bienvenida.texto}</p>
              <ol className="ld-bienvenida-pasos">
                {t.bienvenida.pasos.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ol>
              <p className="ld-bienvenida-nota">
                {t.bienvenida.nota}{' '}
                <a href={`${prefijo}/promo-terms`}>{t.bienvenida.condiciones}</a>
              </p>
              <a className="boton" href="/app/">
                {t.bienvenida.boton}
              </a>
            </div>
            <Pantalla nombre="bienvenida" idioma={idioma} alt={a.app.bienvenida} />
          </section>
        ) : null}

        {/* 2c · C-PORTADA-SHORTS: los shorts publicados (la misma lista de Camila y Docs). */}
        <CarruselShorts idioma={idioma} lista={videosVigentes(ahora ?? new Date(), finBono)} />

        {/* 3 · Restaurantes */}
        <section id="restaurants" className="ld-seccion ld-clara">
          <span className="ld-etiqueta">{t.restaurantes.etiqueta}</span>
          <h2>{t.restaurantes.titulo}</h2>
          <p className="ld-entrada">{t.restaurantes.texto}</p>
          <div className="ld-planes">
            {/* C-COMISION-10-13: las dos etapas de la comisión y, destacada, la parte que va a publicidad. */}
            {t.restaurantes.planes.map(([nombre, cifra, unidad, otros, texto], i, lista) => (
              <article key={nombre} className={i === lista.length - 1 ? 'destacado' : undefined}>
                <h3>{nombre}</h3>
                <p className="ld-precio">
                  {cifra}
                  <small> {unidad}</small>
                </p>
                {otros ? <p className="ld-tachado">{otros}</p> : null}
                <p>{texto}</p>
              </article>
            ))}
          </div>
          <div className="ld-con-pantalla">
            <Pantalla nombre="merchant" idioma={idioma} alt={a.app.merchant} />
            <ul className="ld-funciones">
              {t.restaurantes.funciones.map(([icono, titulo, texto]) => (
                <li key={titulo}>
                  <span className="ld-icono">
                    <Icono nombre={icono as NombreIcono} />
                  </span>
                  <div>
                    <strong>{titulo}</strong>
                    <p>{texto}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="ld-accion" data-testid="accion-restaurante">
            <h3>{t.acciones.restaurante.titulo}</h3>
            <p>{t.acciones.restaurante.texto}</p>
            <a className="boton" href="/panel">
              {t.acciones.restaurante.boton}
            </a>
            <BotonGooglePlay app="restaurantes" texto={tt.restaurantes} />
          </div>
          <div className="ld-accion" data-testid="accion-tienda">
            <h3>{t.acciones.tienda.titulo}</h3>
            <p>{t.acciones.tienda.texto}</p>
            <a className="boton" href="/panel/products">
              {t.acciones.tienda.boton}
            </a>{' '}
            <a href={`${prefijo}/docs/restaurants/store-catalog`}>{t.acciones.tienda.guia}</a>
          </div>
        </section>

        {/* 4 · Repartidores */}
        <section id="drivers" className="ld-seccion">
          <span className="ld-etiqueta">{t.repartidores.etiqueta}</span>
          <h2>{t.repartidores.titulo}</h2>
          <p className="ld-entrada">{t.repartidores.texto}</p>
          {/* Se desliza en el celular: con el teclado también (tabIndex), C-PORTADA-CAMPANA. */}
          <ul
            className="ld-telefonos"
            data-testid="pantallas-driver"
            tabIndex={0}
            aria-label={t.repartidores.etiqueta}
          >
            {(['registro', 'oferta', 'ganancias', 'equipo'] as const).map((nombre, i) => (
              <li key={nombre}>
                <Pantalla nombre={nombre} idioma={idioma} alt={altPantalla(a, nombre)} />
                <span>{t.repartidores.pantallas.at(i)}</span>
              </li>
            ))}
          </ul>
          <div className="ld-funciones-sola">
            <ul className="ld-funciones">
              {t.repartidores.puntos.map(([icono, titulo, texto]) => (
                <li key={titulo}>
                  <span className="ld-icono">
                    <Icono nombre={icono as NombreIcono} />
                  </span>
                  <div>
                    <strong>{titulo}</strong>
                    <p>{texto}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="ld-accion" data-testid="accion-repartidor">
            <h3>{t.acciones.repartidor.titulo}</h3>
            <p>{t.acciones.repartidor.texto}</p>
            <a className="boton" href="/driver/">
              {t.acciones.repartidor.boton}
            </a>
            <TresFormas app="driver" idioma={idioma} compacta />
          </div>
        </section>

        {/* 7 · Preguntas */}
        <section className="ld-seccion">
          <h2>{t.preguntas.titulo}</h2>
          <div className="ld-preguntas">
            {t.preguntas.lista
              .filter(([p]) => bono || !esPreguntaDelBono(p))
              .map(([p, r]) => (
                <details key={p}>
                  <summary>{p}</summary>
                  <p>{r}</p>
                </details>
              ))}
          </div>
        </section>

        {/* 8 · Soporte humano */}
        <section className="ld-seccion ld-soporte">
          <img
            className="ld-mascota"
            src={IMG.mascota}
            alt={a.mascota}
            width={260}
            height={172}
            loading="lazy"
          />
          <h2>{t.soporte.titulo}</h2>
          <p className="ld-entrada">{t.soporte.texto}</p>
          <div className="fila-botones">
            {whatsapp && (
              <a
                className="boton ld-whatsapp"
                href={`https://wa.me/${whatsapp}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t.soporte.whatsapp}
              </a>
            )}
            <a className="boton secundario" href={`mailto:${CONTACTO}`}>
              {t.soporte.correo}
            </a>
          </div>
        </section>

        {/* 9 · C-REDES-SOCIALES: franja discreta «Mira nuestros videos», arriba del pie. */}
        <FranjaVideos idioma={idioma} ahora={ahora} />
      </details>
    </main>
  );
}
