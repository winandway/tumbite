import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./api', () => ({
  api: { yo: vi.fn(() => Promise.reject(new Error('sin sesión'))), salir: vi.fn() },
  pedir: vi.fn(() => Promise.reject(new Error('sin red'))),
  crear: vi.fn(),
}));

import { AppFlex, PORTADA_FLEX, destinoFueraDeFlex } from './AppFlex';
import { esDelPanelFlex } from './sitio';

/**
 * C-DOMINIO-DIVISIONES (22 dic 2026): el panel de empresas de Divoox Flex es software aparte. Solo
 * dibuja el panel de empresas; la raíz lleva a él y lo demás se abre en divoox.com.
 */
describe('C-DOMINIO-DIVISIONES: el caparazón del panel de empresas', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/');
    localStorage.clear();
  });

  it('solo el panel de empresas es suyo', () => {
    expect(esDelPanelFlex('/panel/business')).toBe(true);
    expect(esDelPanelFlex('/panel/business/owner/abc')).toBe(true);
    expect(esDelPanelFlex('/es/panel/business/envios')).toBe(true);
    expect(esDelPanelFlex('/panel/businesses')).toBe(false);
    expect(esDelPanelFlex('/panel')).toBe(false);
  });

  it('la raíz va al panel; lo que no es del panel va a divoox.com', () => {
    const p = 'https://divoox.com';
    expect(destinoFueraDeFlex('/', p)).toBe(PORTADA_FLEX);
    expect(destinoFueraDeFlex('/es', p)).toBe(PORTADA_FLEX);
    expect(destinoFueraDeFlex('/panel/business/envios', p)).toBeNull();
    expect(destinoFueraDeFlex('/docs/flex-getting-started', p)).toBe(
      'https://divoox.com/docs/flex-getting-started',
    );
    expect(destinoFueraDeFlex('/panel/restaurants', p)).toBe(
      'https://divoox.com/panel/restaurants',
    );
    // En el mismo sitio (dentro del panel general o en la computadora) no se mueve nada.
    expect(destinoFueraDeFlex('/docs/x', '')).toBeNull();
  });

  it('sin sesión muestra el acceso de empresas, con su logo y su idioma', async () => {
    window.history.replaceState(null, '', '/panel/business');
    render(<AppFlex />);
    await waitFor(() => expect(screen.getByTestId('acceso-ayuda')).toBeInTheDocument());
    expect(screen.getByAltText('Divoox')).toBeInTheDocument();
  });

  it('en la raíz lleva al panel de empresas sin dibujar otra cosa', async () => {
    window.history.replaceState(null, '', '/');
    render(<AppFlex />);
    await waitFor(() => expect(window.location.pathname).toBe(PORTADA_FLEX));
  });

  // C-FLEX-IDIOMA-CHINO: con el chino elegido, la portada del panel de empresas sale en chino.
  it('en chino la portada sale en chino y la página dice zh-CN', async () => {
    localStorage.setItem('tumbite.idioma', 'zh');
    window.history.replaceState(null, '', '/panel/business');
    render(<AppFlex />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('登录 Divoox Flex'),
    );
    expect(document.documentElement.lang).toBe('zh-CN');
    expect(screen.getByRole('button', { name: /^ZH · / })).toHaveTextContent('🇨🇳 ZH');
    expect(screen.getByTestId('acceso-ayuda').textContent).toMatch(/[\u4e00-\u9fff]/);
  });
});
