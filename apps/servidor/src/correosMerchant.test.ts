import { afterEach, describe, expect, it, vi } from 'vitest';
import { GOOGLE_PLAY } from '@tumbite/compartido';
import { RESTAURANTE_BASE, mundo } from './pruebas/ayuda';
import { aHtml, usarTransporteCorreo } from './correo';
import { pausarSinSenal } from './pausa';

/**
 * C-CORREOS-MERCHANT (26 dic 2026, Richard: «lo que está bien me diga que está bien y lo que no,
 * cómo lo arreglamos») — todos los países. Dos correos que le llegan al dueño de un comercio:
 * la respuesta de soporte con el enlace a la tienda y el aviso de «tu tienda no recibe pedidos».
 */
describe('C-CORREO-BOTON-CON-SU-NOMBRE: el botón dice qué app se descarga', () => {
  const direccionDebajo = (u: string) => `word-break:break-all">${u.replace(/&/g, '&amp;')}</p>`;

  it('el enlace a la ficha de Divoox Merchant dice «Descargar Divoox Merchant», no «Abrir Divoox»', () => {
    const es = aHtml(`Descarga la app aquí:\n${GOOGLE_PLAY.restaurantes}`, 'es');
    expect(es).toContain('>Descargar Divoox Merchant</a>');
    expect(es).not.toContain('>Abrir Divoox</a>');
    expect(aHtml(`Get the app here:\n${GOOGLE_PLAY.restaurantes}`, 'en')).toContain(
      '>Get Divoox Merchant</a>',
    );
  });

  it('cada app lleva su nombre: Driver y la de clientes', () => {
    expect(aHtml(`Descárgala:\n${GOOGLE_PLAY.driver}`, 'es')).toContain(
      '>Descargar Divoox Driver</a>',
    );
    expect(aHtml(`Descárgala:\n${GOOGLE_PLAY.cliente}`, 'es')).toContain('>Descargar Divoox</a>');
    // La ficha de la app de clientes es prefijo de las otras dos: no se confunden.
    expect(aHtml(`Descárgala:\n${GOOGLE_PLAY.cliente}`, 'es')).not.toContain('Merchant');
  });

  it('C-CORREO-ENLACE-UNA-VEZ: si la dirección ya está escrita en la frase, no se repite bajo el botón', () => {
    const html = aHtml(
      `Recuerda registrarte y crear tu cuenta: ${GOOGLE_PLAY.restaurantes}. Sigue los pasos que hay en ese enlace.`,
      'es',
    );
    // Sigue escrita en la frase y el botón sale, pero la dirección ya no va una tercera vez.
    expect(html).toContain(
      `style="color:#101010">${GOOGLE_PLAY.restaurantes}</a>. Sigue los pasos`,
    );
    expect(html).toContain('>Descargar Divoox Merchant</a>');
    expect(html).not.toContain(direccionDebajo(GOOGLE_PLAY.restaurantes));
  });

  it('el enlace solo en su línea conserva la dirección debajo, por si el botón no se ve', () => {
    const html = aHtml(`Responde aquí:\nhttps://divoox.com/t/abc123`, 'es');
    expect(html).toContain('>Ver la conversación</a>');
    expect(html).toContain(direccionDebajo('https://divoox.com/t/abc123'));
  });
});

describe('C-TIENDA-SIN-SENAL-CLARO: el aviso dice qué negocio es, trae botón y no se repite', () => {
  afterEach(() => usarTransporteCorreo(null));

  async function escenario() {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 200 }));
    const enviados: { to: string; subject: string; text: string }[] = [];
    usarTransporteCorreo(async (_e, init) => {
      const c = JSON.parse(String(init.body)) as {
        to: { address: string }[];
        subject: string;
        text: string;
      };
      enviados.push({ to: c.to[0]!.address, subject: c.subject, text: c.text });
      return new Response('{"ok":true}', { status: 200 });
    });
    const m = mundo({ YAD_TOKEN: 'x'.repeat(40) });
    const dueno = await m.cuenta('restaurante');
    const admin = await m.cuenta('admin');
    const r = await m.llamar('PUT', '/datos/mi-restaurante', RESTAURANTE_BASE, dueno.token);
    const rid = r.datos.restaurante.id as string;
    const nombre = r.datos.restaurante.nombre as string;
    await m.llamar(
      'PATCH',
      `/datos/admin/restaurantes/${rid}`,
      { estado: 'aprobado' },
      admin.token,
    );
    await m.llamar(
      'POST',
      '/datos/mi-restaurante/platos',
      { nombreEs: 'Cubano', precioCentavos: 1500 },
      dueno.token,
    );
    await m.abrir(dueno.token);
    const correo = (
      await m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
        .bind(dueno.id)
        .first<{ correo: string }>()
    )?.correo;
    const senal = (hace: string) =>
      m.DB.prepare(`UPDATE restaurantes SET senal_en = datetime('now', '${hace}') WHERE id = ?`)
        .bind(rid)
        .run();
    const env = { DB: m.DB, YAD_TOKEN: 'x'.repeat(40) } as never;
    const alDueno = () => enviados.filter((e) => e.to === correo);
    enviados.length = 0;
    return { m, env, nombre, senal, alDueno };
  }

  it('el correo nombra el negocio y trae el enlace para abrir Divoox Merchant', async () => {
    const { m, env, nombre, senal, alDueno } = await escenario();
    await senal('-6 minutes');
    await pausarSinSenal(env, m.DB);
    expect(alDueno()).toHaveLength(1);
    const c = alDueno()[0]!;
    expect(c.subject).toContain(nombre);
    expect(c.subject).toMatch(/no está recibiendo pedidos|isn’t receiving orders/);
    expect(c.text).toMatch(/https:\/\/[^\s]+\/restaurant\/$/);
    expect(aHtml(c.text)).toMatch(/>(Abrir|Open) Divoox Merchant<\/a>/);
  });

  it('se desconecta tres veces el mismo día: un solo correo al dueño', async () => {
    const { m, env, senal, alDueno } = await escenario();
    for (let i = 0; i < 3; i++) {
      await senal('-6 minutes');
      expect((await pausarSinSenal(env, m.DB)).pausados).toBe(1);
      await senal('-5 seconds');
      expect((await pausarSinSenal(env, m.DB)).reanudados).toBe(1);
    }
    expect(alDueno()).toHaveLength(1);
  });
});
