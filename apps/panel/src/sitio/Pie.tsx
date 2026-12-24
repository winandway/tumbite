import { GuiasPie } from './Corporativa';
import { VersionPublicada } from '../VersionPublicada';
import { MARCA, type Idioma, enIdioma } from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { EstadoPie } from './EstadoPie';
import { SiguenosPie } from './RedesSociales';
import { BotonGooglePlay } from './Tiendas';
import { TEXTOS_SITIO } from './textos';
import {
  CANAL_YOUTUBE,
  TEXTOS_VIDEO,
  VIDEOS,
  type VideoDocs,
  canalConVideos,
  videosEnIdioma,
} from './docs/videos';

/**
 * Pie de página: fondo oscuro con muchos enlaces reales (estilo DoorDash).
 * C-WEB-SIN-LISTA-DE-CIUDADES (30 nov 2026, orden de Richard por Gerencia): el pie NO lista ciudades,
 * países ni dónde funciona o no Divoox, y nunca dice «muy pronto». Dónde funciona lo dicen Camila y
 * los correos, no una lista pública.
 */
export function Pie({
  idioma,
  videos: todosLosVideos = VIDEOS,
}: {
  idioma: Idioma;
  /** C-DOCS-VIDEO: los videos de Docs (por defecto, los publicados). */
  videos?: readonly VideoDocs[];
}) {
  const t = enIdioma(TEXTOS_SITIO, idioma).pie;
  const tv = enIdioma(TEXTOS_VIDEO, idioma);
  const videos = videosEnIdioma(todosLosVideos, idioma);
  return (
    <footer className="pie">
      <div className="pie-columnas">
        <nav aria-label={idioma === 'en' ? 'Company' : 'Empresa'}>
          <h3>{idioma === 'en' ? 'Company' : 'Empresa'}</h3>
          <Enlace a="/#company">{idioma === 'en' ? 'Our company' : 'Nuestra empresa'}</Enlace>
          <Enlace a="/investor-relations">
            {idioma === 'en' ? 'Investors and partners' : 'Inversionistas y alianzas'}
          </Enlace>
          <Enlace a="/contact">{t.contacto}</Enlace>
          <Enlace a="/docs">{t.docs}</Enlace>
          {/* C-DOCS-VIDEO: «Videos» aparece con el primer video; el canal, cuando ya tiene videos. */}
          {videos.length > 0 ? <Enlace a="/docs/videos">{tv.titulo}</Enlace> : null}
          {canalConVideos(videos) ? (
            <a href={CANAL_YOUTUBE} target="_blank" rel="noopener noreferrer">
              {tv.canalCorto}
            </a>
          ) : null}
          <Enlace a="/support">{t.soporte}</Enlace>
          {/* C-PAGINA-ESTADO: el estado de la plataforma, como los grandes. */}
          <Enlace a="/status">{idioma === 'en' ? 'System status' : 'Estado del sistema'}</Enlace>
          <Enlace a="/how-it-works">{t.sobre}</Enlace>
          {/* C-CENTRO-MARCA: logotipos, colores y paquetes de publicidad para descargar. */}
          <Enlace a="/docs/marketing">
            {idioma === 'es' ? 'Campañas y videos' : 'Campaigns and videos'}
          </Enlace>
          <Enlace a="/brand">{idioma === 'en' ? 'Brand center' : 'Centro de marca'}</Enlace>
        </nav>
        <nav aria-label={t.ayuda}>
          <h3>{t.ayuda}</h3>
          <Enlace a="/docs/account/create-account">
            {idioma === 'es' ? 'Crear una cuenta' : 'Create an account'}
          </Enlace>
          <Enlace a="/docs/ordering/report-a-problem">
            {idioma === 'es' ? 'Reportar un problema' : 'Report an issue'}
          </Enlace>
          <Enlace a="/docs/ordering/first-order">{t.comoPedir}</Enlace>
          <Enlace a="/docs/ordering/track-order">{t.seguir}</Enlace>
          <Enlace a="/docs/account/password">{t.clave}</Enlace>
          <Enlace a="/docs/account/support">{t.soporteHumano}</Enlace>
          <Enlace a="/panel">{t.panel}</Enlace>
        </nav>
        <nav aria-label={t.negocios}>
          <h3>{t.negocios}</h3>
          <Enlace a="/#restaurants">{t.restaurante}</Enlace>
          <Enlace a="/#drivers">{t.repartir}</Enlace>
          <Enlace a="/docs/restaurants/get-started">{t.guiaRestaurante}</Enlace>
          <Enlace a="/docs/drivers/get-started">{t.guiaRepartidor}</Enlace>
          <Enlace a="/calculator">{t.calculadora}</Enlace>
          {/* C-POSTULACION-GERENTE: el cargo de Gerente de Zona y su postulación. */}
          <Enlace a="/zone-managers">
            {idioma === 'en' ? 'Become a Zone Manager' : 'Sé Gerente de Zona'}
          </Enlace>
          <Enlace a="/flex">Divoox Flex</Enlace>
          <Enlace a="/track">{idioma === 'en' ? 'Track a package' : 'Rastrear un paquete'}</Enlace>
          <Enlace a="/how-it-works#launch">{t.arranque}</Enlace>
        </nav>
        <div className="pie-apps">
          <h3>{t.apps}</h3>
          {/* C-ENLACES-TIENDAS: las tres apps, publicadas en Google Play (el logo dice la tienda). El App
              Store, al aprobarse. */}
          <BotonGooglePlay app="cliente" texto="Divoox" className="pie-tienda" />
          <BotonGooglePlay app="driver" texto="Divoox Driver" className="pie-tienda" />
          <BotonGooglePlay app="restaurantes" texto="Divoox Merchant" className="pie-tienda" />
          <Enlace a="/download">{idioma === 'en' ? 'All the apps' : 'Todas las apps'}</Enlace>
          {/* Las apps también funcionan en el navegador. */}
          <Enlace a="/docs/account/install-from-browser">
            {idioma === 'es' ? 'Instalar desde el navegador' : 'Install from your browser'}
          </Enlace>
          <a href="/app/">{t.appWeb}</a>
          <a href="/driver/">{t.repartidorWeb}</a>
        </div>
      </div>

      {/* C-REDES-SOCIALES: «Síguenos» con los cuatro íconos, en el pie de todas las páginas. */}
      <GuiasPie idioma={idioma} />
      <SiguenosPie idioma={idioma} />

      <div className="pie-legal">
        <nav aria-label="Legal">
          <Enlace a="/privacy">{t.privacidad}</Enlace>
          <Enlace a="/terms">{t.terminos}</Enlace>
          <Enlace a="/restaurant-terms">{t.terminosRestaurantes}</Enlace>
          <Enlace a="/driver-terms">{t.terminosRepartidores}</Enlace>
          <Enlace a="/promo-terms">{t.condicionesPromo}</Enlace>
          <Enlace a="/delete-account">{t.borrarCuenta}</Enlace>
          <Enlace a="/support">{t.soporte}</Enlace>
          <Enlace a="/sms-consent">
            {idioma === 'en' ? 'Text messages (SMS)' : 'Mensajes de texto (SMS)'}
          </Enlace>
        </nav>
        {/* C-ESTADO-PIE-EN-VIVO: el estado real de la plataforma, en vivo, en todas las páginas. */}
        <EstadoPie idioma={idioma} />
        <p>
          © {new Date().getFullYear()} divoox.com | {t.derechos} {t.desarrollo}{' '}
          <a href={MARCA.sitioEmpresa} target="_blank" rel="noopener noreferrer">
            {MARCA.empresa}
          </a>
        </p>
        <VersionPublicada idioma={idioma} />
      </div>
    </footer>
  );
}
