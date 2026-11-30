/**
 * C-AGENTE-INSTALABLE (30 nov 2026, Gerencia: «el agente la instala en la pantalla») — todos los
 * países. El panel del agente se agrega a la pantalla de inicio y abre como aplicación, con su
 * nombre, su ícono y su color, igual que las tres apps web (C-APP-INSTALABLE). El panel comparte la
 * página con el resto del sitio, así que el manifiesto y las marcas de iPhone se enlazan al abrir
 * /agent (Chrome y Safari los leen en el momento de instalar).
 */
export const MANIFIESTO_AGENTE = '/manager/manifest.json';
/** C-UN-SOLO-NOMBRE: cada idioma instala su panel con su nombre y su dirección. */
export const manifiestoGerente = (idioma: 'es' | 'en') =>
  idioma === 'es' ? '/es/gerente/manifest.json' : MANIFIESTO_AGENTE;

const MARCAS: [string, string][] = [
  ['apple-mobile-web-app-capable', 'yes'],
  ['mobile-web-app-capable', 'yes'],
  ['apple-mobile-web-app-status-bar-style', 'default'],
  ['theme-color', '#101010'],
];

export function hacerInstalable(doc: Document = document, idioma: 'es' | 'en' = 'en'): () => void {
  const puestos: Element[] = [];
  const poner = (el: HTMLElement) => {
    doc.head.appendChild(el);
    puestos.push(el);
  };
  // Si otra pieza ya enlazó un manifiesto, se reemplaza mientras el agente está aquí.
  const previos = [...doc.head.querySelectorAll('link[rel="manifest"]')];
  previos.forEach((p) => p.remove());
  const enlace = doc.createElement('link');
  enlace.rel = 'manifest';
  enlace.href = manifiestoGerente(idioma);
  poner(enlace);
  for (const [nombre, valor] of [
    ...MARCAS,
    ['apple-mobile-web-app-title', idioma === 'es' ? 'Gerente de Zona' : 'Zone Manager'] as [
      string,
      string,
    ],
  ]) {
    if (doc.head.querySelector(`meta[name="${nombre}"]`)) continue;
    const m = doc.createElement('meta');
    m.name = nombre;
    m.content = valor;
    poner(m);
  }
  return () => {
    puestos.forEach((p) => p.remove());
    previos.forEach((p) => doc.head.appendChild(p));
  };
}
