import type { Idioma } from '@tumbite/compartido';

/**
 * C-ESTADO-SEO (16 dic 2026, Richard por Gerencia) — todos los países. Lo que Google muestra de la
 * página de estado, pensado para lo que la gente busca: «¿Divoox no funciona?», «Divoox caído», «is
 * Divoox down», «Divoox status». El H1 se queda como los grandes («Divoox Status», «Estado de Divoox»:
 * status.claude.com, githubstatus.com y status.stripe.com usan «<Marca> Status» y «real-time and
 * historical data on system performance» [REA, evidencia-rea-2026-12-16-claude-status-ventanita.json]);
 * el título y la descripción suman la pregunta que se escribe en el buscador. Los datos estructurados
 * dicen que es una página de la organización Divoox sobre el estado de su plataforma. Nada promete
 * cifras: la página solo muestra lo medido.
 */
export const SEO_ESTADO = {
  en: {
    titulo: 'Divoox Status: Is Divoox down? Live system status',
    descripcion:
      'Is Divoox down? Live and historical status of the Divoox app, Divoox Driver, Merchant, payments, the website and notifications.',
    nombre: 'Divoox Status',
  },
  es: {
    titulo: 'Estado de Divoox: ¿Divoox no funciona o está caído?',
    descripcion:
      '¿Divoox no funciona o está caído? Estado en vivo e historial de la app Divoox, Divoox Driver, Merchant, los pagos, la web y las notificaciones.',
    nombre: 'Estado de Divoox',
  },
} satisfies Record<Idioma, { titulo: string; descripcion: string; nombre: string }>;

/** Los datos estructurados (JSON-LD) de /status y /es/status. */
export function datosEstado(idioma: Idioma, canonica: string, dominio: string) {
  const s = idioma === 'en' ? SEO_ESTADO.en : SEO_ESTADO.es;
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      url: canonica,
      name: s.nombre,
      headline: s.titulo,
      description: s.descripcion,
      inLanguage: idioma,
      isPartOf: { '@type': 'WebSite', name: 'Divoox', url: `${dominio}/` },
      about: { '@type': 'Organization', name: 'Divoox', url: `${dominio}/` },
      publisher: { '@type': 'Organization', name: 'Divoox', url: `${dominio}/` },
    },
  ];
}
