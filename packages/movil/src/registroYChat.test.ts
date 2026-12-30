import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Lo que salió al ensayar la app del iPhone de punta a punta (30 dic 2026). */
const leer = (r: string) => readFileSync(join(__dirname, r), 'utf8');

describe('C-PUERTA-SE-ABRE-SOLA · sin canal para el código, la persona entra sin reiniciar la app', () => {
  const s = leer('PuertaTelefono.tsx');

  it('si el envío falla (503), se le pregunta al servidor y se entra ahí mismo', () => {
    const enviar = s.slice(s.indexOf('const enviar = useCallback('), s.indexOf('const primero ='));
    expect(enviar).toMatch(/x\.estado === 503/);
    expect(enviar).toMatch(/'GET', '\/datos\/cuentas\/telefono'/);
    expect(enviar).toMatch(/alSinCanalRef\.current\(\)/);
  });

  it('entrar sin canal no dice «confirmado»', () => {
    const puerta = s.slice(s.indexOf('alSinCanal={() => {'), s.indexOf('if (!montada) {'));
    expect(puerta).toContain("setEstado('dentro')");
    expect(puerta).not.toContain("setEstado('listo')");
    const cambiar = s.slice(
      s.indexOf('async function cambiar()'),
      s.indexOf('return (\n    <ScrollView'),
    );
    expect(cambiar).toMatch(/if \(!r\.puerta\) \{\s*alSinCanal\(\);/);
  });

  it('nunca dice que mandó un código que no salió', () => {
    expect(s).toMatch(/!enviado \? t\.terminaEn/);
  });
});

describe('C-CHAT-ENVIA-LO-ESCRITO · el chat manda lo último que se escribió', () => {
  const s = leer('ChatPedido.tsx');
  it('manda la referencia viva y no borra lo que se siguió escribiendo', () => {
    const enviar = s.slice(
      s.indexOf('async function enviar()'),
      s.indexOf('async function mandarFoto()'),
    );
    expect(enviar).toContain('escrito.current');
    expect(enviar).not.toMatch(/texto\.trim\(\)/);
    expect(enviar).not.toMatch(/setTexto\(''\)/);
    expect(s).toContain('onChangeText={escribir}');
  });
});

describe('C-CELULAR-PAIS-DE-LA-CIUDAD · el código de país sale de la ciudad elegida', () => {
  it('se llena cuando está vacío y nunca pisa lo elegido', () => {
    const s = leer('Acceso.tsx');
    expect(s).toMatch(/lugarDeBorrador\(v\.lugar\)\?\.pais \|\| paisSugerido/);
    expect(s).toMatch(/if \(paisDelCelular && !v\.paisTelefono\)/);
    expect(s).toMatch(/\[paisDelCelular, v\.paisTelefono\]/);
  });
});
