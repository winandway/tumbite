import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Alianzas, GuiasPie, Portada } from './Corporativa';
import { Flex } from './Flex';
import { presentacionDivoox } from '@tumbite/compartido';
describe('C-WEB-HTML-INICIAL', () => {
  for (const idioma of ['es', 'en'] as const)
    it('incluye las rutas y textos sin esperar a JavaScript en ' + idioma, () => {
      const inicio = renderToStaticMarkup(<Portada idioma={idioma} />);
      const inversion = renderToStaticMarkup(<Alianzas idioma={idioma} />);
      const flex = renderToStaticMarkup(<Flex idioma={idioma} />);
      const pie = renderToStaticMarkup(<GuiasPie idioma={idioma} />);
      expect(inicio).toContain(presentacionDivoox(idioma));
      expect(inicio).toContain('/investor-relations');
      for (const red of ['facebook.com', 'instagram.com', 'tiktok.com', 'youtube.com'])
        expect(inicio).toContain(red);
      expect(inicio).toContain('menu-' + idioma + '.webp');
      expect(inversion).toContain(idioma === 'es' ? 'Etapas de financiación' : 'Funding stages');
      expect(flex).toContain(
        idioma === 'es' ? 'Software sin mensualidad' : 'No monthly software fee',
      );
      expect(flex).toContain('flex-panel-rutas-' + idioma + '.webp');
      expect(pie.match(/<a /g)).toHaveLength(24);
    });
});
