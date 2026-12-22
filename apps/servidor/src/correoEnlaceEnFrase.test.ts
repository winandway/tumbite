import { describe, expect, it } from 'vitest';
import { aHtml } from './correo';

// C-ENLACE-EN-FRASE (22 dic 2026, prueba en producción de Camila en chino): la dirección que era
// parte de la frase pasaba al botón y la frase quedaba con un hueco («企业面板是 。»). Ahora la
// dirección se queda escrita en la frase y el botón sale igual debajo.
const PANEL = 'https://divoox.com/panel/business';
const GUIA = 'https://divoox.com/docs/flex-etiquetas';
const enlaceEnTexto = (u: string) => `<a href="${u}" style="color:#101010">${u}</a>`;

describe('C-ENLACE-EN-FRASE: la frase con su dirección queda completa y el botón sale', () => {
  it('chino: «企业面板是 <dirección>。» no deja el hueco', () => {
    const html = aHtml(
      `你好，Windoce：\n\n企业面板是 ${PANEL}。用平时的 Divoox 账号登录；如果有人忘了密码，可以在登录界面通过 WhatsApp 找回。`,
      'en',
    );
    expect(html).toContain(`企业面板是 ${enlaceEnTexto(PANEL)}。用平时的 Divoox 账号登录`);
    expect(html).not.toContain('是 。');
    expect(html).toContain(`<a href="${PANEL}" style="display:inline-block`);
    expect(html).toContain('>打开我的后台</a>');
  });

  it('español: «El panel es <dirección>. Entra…» no deja el hueco', () => {
    const html = aHtml(`El panel de empresas es ${PANEL}. Entra con tu cuenta de siempre.`, 'es');
    expect(html).toContain(`El panel de empresas es ${enlaceEnTexto(PANEL)}. Entra con tu cuenta`);
    expect(html).not.toContain('es . Entra');
    expect(html).toContain('>Abrir mi panel</a>');
  });

  it('inglés: «Your panel is <dirección>. Sign in…» no deja el hueco', () => {
    const html = aHtml(`Your business panel is ${PANEL}. Sign in with your usual account.`, 'en');
    expect(html).toContain(`Your business panel is ${enlaceEnTexto(PANEL)}. Sign in with`);
    expect(html).not.toContain('is . Sign');
    expect(html).toContain('>Open my panel</a>');
  });

  it('entre paréntesis la dirección se va con ellos y la frase sigue entera, en los tres idiomas', () => {
    const es = aHtml(`Entra a tu panel (${PANEL}) y marca los paquetes.`, 'es');
    expect(es).toContain('Entra a tu panel y marca los paquetes.');
    expect(es).toContain('>Abrir mi panel</a>');
    const en = aHtml(`Open your panel (${PANEL}) and select the packages.`, 'en');
    expect(en).toContain('Open your panel and select the packages.');
    expect(en).toContain('>Open my panel</a>');
    const zh = aHtml(
      `向你们说明一下企业面板（${PANEL}）中标签的打印方式，标签尺寸为 4×6 英寸，每个包裹一张。`,
      'en',
    );
    expect(zh).toContain('向你们说明一下企业面板中标签的打印方式');
    expect(zh).toContain('>打开我的后台</a>');
  });

  it('dos direcciones en la misma frase: las dos se quedan escritas y salen los dos botones', () => {
    const es = aHtml(`Entra a ${PANEL} y lee la guía en ${GUIA} antes de imprimir.`, 'es');
    expect(es).toContain(
      `Entra a ${enlaceEnTexto(PANEL)} y lee la guía en ${enlaceEnTexto(GUIA)} antes de imprimir.`,
    );
    expect(es).toContain('>Abrir mi panel</a>');
    expect(es).toContain('>Ver la guía con capturas</a>');
    const zh = aHtml(
      `你好，Somos China 团队：\n\n先打开 ${PANEL}，再看 ${GUIA} 里的指南，然后打印标签。每个包裹一张标签，司机在装货和交付时扫描它。`,
      'en',
    );
    expect(zh).toContain(`先打开 ${enlaceEnTexto(PANEL)}，再看 ${enlaceEnTexto(GUIA)} 里的指南`);
    expect(zh).toContain('>打开我的后台</a>');
    expect(zh).toContain('>查看带截图的指南</a>');
  });

  it('entre comillas o entre «<…>» el enlace escrito y el botón llevan solo la dirección', () => {
    const comillas = aHtml(`El panel es "${PANEL}" y entra con tu cuenta.`, 'es');
    expect(comillas).toContain(`El panel es &quot;${enlaceEnTexto(PANEL)}&quot; y entra`);
    expect(comillas).not.toMatch(/href="[^"]*&/);
    const angulos = aHtml(`Escribió <${PANEL}> en el mensaje.`, 'es');
    expect(angulos).toContain(`Escribió &lt;${enlaceEnTexto(PANEL)}&gt; en el mensaje.`);
    expect(angulos).not.toMatch(/href="[^"]*&/);
    expect(angulos).not.toContain('&gt;;');
  });

  it('el botón no se lleva el signo de pregunta ni la comilla del final', () => {
    const pregunta = aHtml(`¿Ya viste ${PANEL}?`, 'es');
    expect(pregunta).toContain(`<a href="${PANEL}" style="display:inline-block`);
    expect(pregunta).not.toContain(`${PANEL}?"`);
    expect(aHtml(`Mira "${PANEL}"`, 'es')).toContain(
      `<a href="${PANEL}" style="display:inline-block`,
    );
  });

  it('la dirección sola tras «:» o «→» al final sigue yendo solo al botón', () => {
    const es = aHtml(`Entra aquí: ${PANEL}`, 'es');
    expect(es).toContain('Entra aquí:');
    expect(es).not.toContain(enlaceEnTexto(PANEL));
    expect(es).toContain('>Abrir mi panel</a>');
    const guia = aHtml(`Ver la guía con capturas → ${GUIA}`, 'es');
    expect(guia).not.toContain(enlaceEnTexto(GUIA));
    expect(guia).toContain('>Ver la guía con capturas</a>');
  });
});
