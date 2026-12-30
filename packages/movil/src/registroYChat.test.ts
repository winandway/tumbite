import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Lo que salió al ensayar la app del iPhone de punta a punta (30 dic 2026). */
const leer = (r: string) => readFileSync(join(__dirname, r), 'utf8');

describe('C-PUERTA-SE-ABRE-SOLA · sin canal para el código, la persona entra sin reiniciar la app', () => {
  const s = leer('PuertaTelefono.tsx');

  it('si el envío falla (503), pregunta al servidor y solo ofrece seguir si la puerta está abierta', () => {
    const enviar = s.slice(s.indexOf('const enviar = useCallback('), s.indexOf('const primero ='));
    expect(enviar).toMatch(/x\.estado === 503/);
    expect(enviar).toMatch(
      /'GET', '\/datos\/cuentas\/telefono'\)\s*\.then\(\(r\) => r\.puerta === null\)\s*\.catch\(\(\) => false\);\s*if \(abierta\) \{\s*setSinCanal\(true\);\s*return;/,
    );
    // `sinCanal` no se enciende en ningún otro sitio: es lo único que muestra «Continuar».
    expect(s.match(/setSinCanal\(true\)/g)).toHaveLength(1);
  });

  it('dice qué pasó y deja cambiar el número antes de seguir', () => {
    const aviso = s.slice(
      s.indexOf('{sinCanal && !cambiando ? ('),
      s.indexOf(') : !cambiando && ultimos ? ('),
    );
    expect(aviso).toContain('t.noSalio');
    expect(aviso).toMatch(/testID="seguir-sin-codigo"[^>]*alTocar=\{alSinCanal\}/);
    expect(aviso).toContain('setCambiando(true)');
    // Con la puerta ya abierta, pedir otro código da 409 y quitaba «Continuar».
    expect(aviso).not.toContain('enviar()');
  });

  it('«te mandamos» se apaga si falla o cambia el número, y WhatsApp deja de esperar', () => {
    expect(s).toMatch(
      /x\.estado === 503\) \{\s*setSalio\(false\);[\s\S]{0,160}setWaEsperando\(false\);/,
    );
    expect(s).toMatch(/setUltimos\(r\.puerta\.ultimos\);[^;]*setSalio\(false\);/);
    expect(s.match(/setSalio\(true\)/g)).toHaveLength(1);
  });

  it('abierta desde el pago pregunta una sola vez y no se cierra sola', () => {
    const ahora = s.slice(s.indexOf('export function ConfirmarCelularAhora('));
    expect(ahora).toMatch(/\}, \[api\]\);/);
    expect(ahora).toMatch(/\}, \[puerta\]\);/);
    expect(ahora).not.toMatch(/\[api, alTerminar\]/);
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
    expect(s).toMatch(/!salio \? t\.terminaEn/);
  });
});

describe('C-CHAT-ENVIA-LO-ESCRITO · ninguna letra se pierde al escribir', () => {
  const s = leer('ChatPedido.tsx');
  const casilla = (f: string) => {
    const x = f.slice(f.indexOf('<TextInput\n'));
    return x.slice(0, x.indexOf('/>'));
  };
  it('la casilla del chat y la del destino son dueñas de su texto (sin value)', () => {
    for (const f of [s, leer('../../../apps/cliente/src/viajes/BuscarDestino.tsx')]) {
      expect(casilla(f)).toContain('ref={casilla}');
      expect(casilla(f)).toMatch(/defaultValue=(""|\{devuelto\.texto\})/);
      expect(casilla(f)).not.toMatch(/\bvalue=/);
      expect(f).toContain('casilla.current?.clear()');
    }
  });
  it('se vacía al tocar «Enviar», antes de mandar, y si falla devuelve lo que no salió', () => {
    const enviar = s.slice(
      s.indexOf('async function enviar()'),
      s.indexOf('async function mandarFoto()'),
    );
    expect(enviar).toContain('const mandado = escrito.current;');
    const vaciar = enviar.indexOf('casilla.current?.clear()');
    expect(vaciar).toBeGreaterThan(0);
    expect(vaciar).toBeLessThan(enviar.indexOf("api.pedir('POST'"));
    expect(enviar).toMatch(/\[mandado, escrito\.current\][\s\S]*setDevuelto\([\s\S]*throw x;/);
    expect(casilla(s)).toContain('key={devuelto.vez}');
  });
});

describe('C-CELULAR-PAIS-DE-LA-CIUDAD · el código de país sale de la ciudad elegida', () => {
  it('se llena cuando está vacío y nunca pisa lo elegido', () => {
    const s = leer('Acceso.tsx');
    expect(s).toMatch(/lugarDeBorrador\(v\.lugar\)\?\.pais \|\| paisSugerido/);
    expect(s).toMatch(
      /if \(v\.paisTelefono && v\.paisTelefono !== paisPuestoSolo\.current\) return;/,
    );
    expect(s).toMatch(/\[paisDelCelular, v\.paisTelefono\]/);
  });
});
