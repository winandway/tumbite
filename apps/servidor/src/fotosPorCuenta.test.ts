import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { limiteFotosComercio } from './seguridad';

/**
 * C-FOTOS-POR-CUENTA (14 dic 2026, carta fácil) — todos los países. Cada foto de un plato son tres
 * subidas (completa, tarjeta y miniatura). El límite contaba por red: en Venezuela muchos celulares
 * salen a internet por la misma dirección (la red del operador o el wifi de una reunión), y once
 * dueños subiendo su carta a la vez se quedaban trabados con «Demasiados intentos». Ahora cuenta
 * por cuenta, con un techo alto por red que solo frena un abuso.
 */
function app() {
  const a = new Hono();
  a.use('/datos/mi-restaurante/fotos', limiteFotosComercio);
  a.post('/datos/mi-restaurante/fotos', (c) => c.json({ url: '/media/fotos/x/y.webp' }, 201));
  return a;
}
const subir = (a: Hono, token: string | null, ip = '200.44.32.12') =>
  a.request('/datos/mi-restaurante/fotos', {
    method: 'POST',
    headers: {
      'cf-connecting-ip': ip,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
  });

describe('C-FOTOS-POR-CUENTA: el límite de fotos cuenta por cuenta, no por red', () => {
  it('doce dueños en la misma red suben una foto cada uno (tres subidas) sin trabarse', async () => {
    const a = app();
    for (let d = 1; d <= 12; d++)
      for (let k = 0; k < 3; k++) expect((await subir(a, `token-dueno-${d}`)).status).toBe(201);
  });

  it('un mismo dueño puede subir diez fotos seguidas en un minuto', async () => {
    const a = app();
    for (let k = 0; k < 30; k++)
      expect((await subir(a, 'token-uno', '200.44.32.13')).status).toBe(201);
  });

  it('una sola cuenta que dispara sin parar se frena con un aviso que no la culpa', async () => {
    const a = app();
    let ultimo = 0;
    for (let k = 0; k < 120; k++) ultimo = (await subir(a, 'token-rafaga', '200.44.32.14')).status;
    expect(ultimo).toBe(429);
  });

  it('sin sesión, la red cuenta como una sola cuenta', async () => {
    const a = app();
    let ultimo = 0;
    for (let k = 0; k < 100; k++) ultimo = (await subir(a, null, '10.0.0.9')).status;
    expect(ultimo).toBe(429);
  });

  it('la red entera tiene un techo alto que solo frena un abuso', async () => {
    const a = app();
    let frenadas = 0;
    for (let d = 0; d < 700; d++)
      if ((await subir(a, `token-abuso-${d}`, '10.0.0.10')).status === 429) frenadas++;
    expect(frenadas).toBe(100);
  });
});
