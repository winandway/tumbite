import { describe, expect, it } from 'vitest';
import { aHtml } from './correo';

// C-CORREO-CHINO (22 dic 2026, prueba en producción de Camila en chino): el enlace pegado a la
// puntuación china («（https://…）中标签») se tragaba la frase entera, el botón quedaba roto y el
// botón y el pie salían en inglés en un correo escrito en chino.
const CORREO_ZH = `你好，Somos China 团队：

感谢来信。向你们说明一下企业面板（https://divoox.com/panel/business）中标签的打印方式，标签尺寸为 4×6 英寸，每个包裹一张，带有其代码和二维码。

要一次打印多张标签：
1. 进入企业面板并打开「包裹」（«Packages»）。
2. 点击「打印标签」（«Print labels»）。

Camila Campos，Divoox 客服团队`;

describe('C-CORREO-CHINO: un correo en chino sale entero y en chino', () => {
  it('el enlace termina donde empieza la puntuación china: el botón lleva solo la dirección', () => {
    const html = aHtml(CORREO_ZH, 'en');
    expect(html).toContain('href="https://divoox.com/panel/business"');
    expect(html).not.toMatch(/href="[^"]*[（）中标]/);
    // La frase no se parte ni pierde su final, y no quedan paréntesis vacíos.
    expect(html).toContain('中标签的打印方式，标签尺寸为 4×6 英寸');
    expect(html).not.toContain('（）');
  });

  it('el botón y el pie van en chino aunque el idioma llegue como inglés', () => {
    const html = aHtml(CORREO_ZH, 'en');
    expect(html).toContain('>打开我的后台</a>');
    expect(html).toContain('需要帮助？');
    expect(html).not.toContain('Open my panel');
    expect(html).not.toContain('Need help?');
  });

  it('un correo en español o en inglés con un nombre chino sigue en su idioma', () => {
    expect(aHtml('Hola, 王伟: tu panel https://divoox.com/panel/business', 'es')).toContain(
      '>Abrir mi panel</a>',
    );
    expect(aHtml('Hi 王伟, your dashboard: https://divoox.com/panel/business', 'en')).toContain(
      '>Open my panel</a>',
    );
  });

  it('el enlace en español al final de una frase sigue igual', () => {
    const html = aHtml('Entra aquí: https://divoox.com/panel/business.', 'es');
    expect(html).toContain('href="https://divoox.com/panel/business"');
  });
});
