import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PARAMETROS_DE_LLEGADA } from '@tumbite/compartido';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Candado C-META-MEDICION (30 nov 2026): el guion /medicion.js de divoox.com. PageView en cada página
 * (también al cambiar de página sin recargar), ViewContent en /join/<código>, Lead al tocar Google
 * Play con el origen en `referrer`, y cada evento con el MISMO id en el píxel y en el servidor.
 */
const guion = readFileSync(join(__dirname, '..', '..', 'public', 'medicion.js'), 'utf8');
const PIXEL = '4631060977137296';

type Fbq = { queue: unknown[][] };
function cargar(ruta: string, conPixel = true, prueba = false) {
  delete (window as unknown as Record<string, unknown>).divooxMeta;
  delete (window as unknown as Record<string, unknown>).fbq;
  delete (window as unknown as Record<string, unknown>)._fbq;
  document.head.innerHTML =
    (conPixel ? `<meta name="divoox-meta-pixel" content="${PIXEL}">` : '') +
    (prueba ? '<meta name="divoox-meta-prueba" content="1">' : '') +
    '<script></script>';
  document.body.innerHTML = '';
  window.history.replaceState(null, '', ruta);
  const beacons: { url: string; cuerpo: Blob }[] = [];
  Object.defineProperty(navigator, 'sendBeacon', {
    configurable: true,
    value: (url: string, cuerpo: Blob) => {
      beacons.push({ url, cuerpo });
      return true;
    },
  });
  new Function(guion)();
  return { beacons, fbq: () => (window as unknown as { fbq: Fbq }).fbq };
}
const llamadas = (f: Fbq) => f.queue.map((a) => Array.from(a));

afterEach(() => {
  document.cookie = 'divoox_origen=; Max-Age=0; Path=/';
  vi.restoreAllMocks();
});

describe('C-META-MEDICION: medicion.js', () => {
  it('inicia el píxel, cuenta la página y, en /join, ViewContent con el mismo id en el servidor', async () => {
    const { beacons, fbq } = cargar(
      '/join/EQUIPOYBH?utm_source=meta&utm_campaign=guayana_dic&fbclid=AbC',
    );
    const c = llamadas(fbq());
    expect(c[0]).toEqual(['init', PIXEL]);
    expect(c[1]).toEqual(['track', 'PageView']);
    const vista = c.find((x) => x[1] === 'ViewContent')!;
    expect(vista[2]).toEqual({ content_name: 'join_driver', content_category: 'EQUIPOYBH' });
    const id = (vista[3] as { eventID: string }).eventID;
    expect(beacons).toHaveLength(1);
    const enviado = JSON.parse(await beacons[0]!.cuerpo.text());
    expect(enviado).toMatchObject({ evento: 'ViewContent', eventId: id });
    // El origen queda en la cookie propia (la lee el servidor al crear la cuenta).
    const cookie = decodeURIComponent(/divoox_origen=([^;]+)/.exec(document.cookie)![1]!);
    expect(cookie).toContain('utm_source=meta');
    expect(cookie).toContain('team=EQUIPOYBH');
  });

  it('cuenta una página nueva cuando la web cambia de ruta sin recargar', async () => {
    const { fbq } = cargar('/');
    window.history.pushState(null, '', '/download');
    await new Promise((r) => setTimeout(r, 5));
    expect(llamadas(fbq()).filter((x) => x[1] === 'PageView')).toHaveLength(2);
  });

  it('al tocar Google Play: Lead y el enlace lleva el origen para el Play Install Referrer', async () => {
    const { beacons, fbq } = cargar('/join/EQUIPOYBH?utm_source=meta&utm_campaign=guayana_dic');
    const a = document.createElement('a');
    a.href = 'https://play.google.com/store/apps/details?id=com.windoce.tumbite.driver';
    a.addEventListener('click', (e) => e.preventDefault());
    document.body.appendChild(a);
    a.click();
    const lead = llamadas(fbq()).find((x) => x[1] === 'Lead')!;
    expect(lead[2]).toEqual({ content_name: 'play_driver', content_category: 'EQUIPOYBH' });
    const referrer = new URLSearchParams(new URL(a.href).searchParams.get('referrer')!);
    expect(referrer.get('utm_source')).toBe('meta');
    expect(referrer.get('utm_campaign')).toBe('guayana_dic');
    expect(referrer.get('team')).toBe('EQUIPOYBH');
    const ultimo = JSON.parse(await beacons[beacons.length - 1]!.cuerpo.text());
    expect(ultimo).toMatchObject({
      evento: 'Lead',
      eventId: (lead[3] as { eventID: string }).eventID,
    });
  });

  it('C-META-ORIGEN-PLAY: el Lead fuera de /join lleva el código de equipo que quedó del anuncio, también en el servidor', async () => {
    // Llegó por /join/EQUIPOYBH y después tocó Google Play desde la portada.
    cargar('/join/EQUIPOYBH?utm_source=meta&fbclid=AbC');
    const { beacons, fbq } = cargar('/');
    const a = document.createElement('a');
    a.href = 'https://play.google.com/store/apps/details?id=com.windoce.tumbite.driver';
    a.addEventListener('click', (e) => e.preventDefault());
    document.body.appendChild(a);
    a.click();
    const lead = llamadas(fbq()).find((x) => x[1] === 'Lead')!;
    expect(lead[2]).toEqual({ content_name: 'play_driver', content_category: 'EQUIPOYBH' });
    const ultimo = JSON.parse(await beacons[beacons.length - 1]!.cuerpo.text());
    expect(ultimo).toMatchObject({
      evento: 'Lead',
      params: { content_name: 'play_driver', content_category: 'EQUIPOYBH' },
    });
  });

  it('con la señal GPC del navegador no carga Meta', () => {
    Object.defineProperty(navigator, 'globalPrivacyControl', { configurable: true, value: true });
    try {
      const { beacons } = cargar('/join/EQUIPOYBH');
      expect((window as unknown as { fbq?: unknown }).fbq).toBeUndefined();
      expect(beacons).toHaveLength(0);
    } finally {
      Object.defineProperty(navigator, 'globalPrivacyControl', {
        configurable: true,
        value: undefined,
      });
    }
  });

  it('sin ID del píxel no carga Meta, pero sí guarda el origen y marca el enlace', () => {
    const { beacons } = cargar('/?utm_source=meta&utm_campaign=x', false);
    expect((window as unknown as { fbq?: unknown }).fbq).toBeUndefined();
    const a = document.createElement('a');
    a.href = 'https://play.google.com/store/apps/details?id=com.windoce.tumbite';
    a.addEventListener('click', (e) => e.preventDefault());
    document.body.appendChild(a);
    a.click();
    expect(a.href).toContain('referrer=');
    expect(beacons).toHaveLength(0);
  });

  it('C-META-SOLO-PRODUCCION: en pruebas el píxel no manda nada si no se abrió desde «Probar eventos»', () => {
    sessionStorage.clear();
    const { beacons } = cargar('/join/EQUIPOYBH', true, true);
    expect((window as unknown as { fbq?: unknown }).fbq).toBeUndefined();
    expect(beacons).toHaveLength(0);
  });

  it('C-META-SOLO-PRODUCCION: en pruebas, con ?meta_prueba=1 sí mide (y lo recuerda en la pestaña)', () => {
    sessionStorage.clear();
    const { fbq } = cargar('/?meta_prueba=1', true, true);
    expect(llamadas(fbq())[0]).toEqual(['init', PIXEL]);
    const otra = cargar('/download', true, true);
    expect(llamadas(otra.fbq())[0]).toEqual(['init', PIXEL]);
    sessionStorage.clear();
  });

  it('C-META-FUERA-DE-LA-APP: dentro de la vista web de la app (agente con «DivooxApp») no carga Meta', () => {
    const ua = navigator.userAgent;
    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      value: `${ua} DivooxApp`,
    });
    try {
      const { beacons } = cargar('/join/EQUIPOYBH');
      expect((window as unknown as { fbq?: unknown }).fbq).toBeUndefined();
      expect(beacons).toHaveLength(0);
    } finally {
      Object.defineProperty(navigator, 'userAgent', { configurable: true, value: ua });
    }
  });

  // C-DATOS-FUERA-DE-LA-CONSULTA y C-ENLACE-SECRETO-NO-SALE: segundo seguro, dentro del guion.
  it('con la ubicación, la dirección o un código en la consulta, el píxel no manda la página', () => {
    for (const ruta of [
      '/app/?lat=8.62&lng=-71.65',
      '/app/?direccion=Av.%2015',
      '/driver/?invitacion=codigo-inventado',
      '/reset-password?token=codigo-inventado',
    ]) {
      const { fbq } = cargar(ruta);
      expect(llamadas(fbq()).filter((x) => x[1] === 'PageView')).toHaveLength(0);
    }
    // Sin esos datos se sigue contando, y al pasar a una dirección que los lleva, no.
    const { fbq } = cargar('/app/');
    expect(llamadas(fbq()).filter((x) => x[1] === 'PageView')).toHaveLength(1);
    window.history.pushState(null, '', '/app/?lat=1&lng=2');
    return new Promise<void>((listo) =>
      setTimeout(() => {
        expect(llamadas(fbq()).filter((x) => x[1] === 'PageView')).toHaveLength(1);
        listo();
      }, 10),
    );
  });

  it('la copia del servidor de un evento va sin esos parámetros, y los nombra todos', async () => {
    for (const p of [...PARAMETROS_DE_LLEGADA, 'invitacion', 'token', 'code'])
      expect(guion).toContain(`'${p}'`);
    const { beacons } = cargar('/join/EQUIPOYBH?utm_source=meta&direccion=Av.%2015&lat=1&lng=2');
    expect(beacons).toHaveLength(1);
    const enviado = JSON.parse(await beacons[0]!.cuerpo.text()) as { url: string };
    expect(enviado.url).toContain('utm_source=meta');
    expect(enviado.url).not.toMatch(/direccion|lat=|lng=/);
  });
});
