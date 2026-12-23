import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-CAMARA-CARA-TRASERA (23 dic 2026, Gerencia) — todos los países · Driver. Si la cámara de adelante
 * no abre en la foto de la cara, la app ofrece la de atrás con un botón (nunca archivos:
 * C-PAPELES-SOLO-CAMARA). Y cada intento avisa al servidor UNA sola vez: ese día un teléfono mandó
 * diez avisos en cinco segundos. Lee el código (no hay renderizador de RN en las pruebas). Vista en
 * ROJO antes del arreglo.
 */
const codigo = readFileSync(join(__dirname, 'CamaraConMarco.tsx'), 'utf8');

describe('C-CAMARA-CARA-TRASERA', () => {
  it('la cara usa la de adelante salvo que la persona pida la de atrás', () => {
    expect(codigo).toMatch(/facing=\{redonda && !trasera \? 'front' : 'back'\}/);
  });
  it('si la de adelante no abre o no arranca, hay un botón para la de atrás (en los dos idiomas)', () => {
    expect(codigo).toMatch(/testID="camara-usar-trasera"/);
    expect(codigo).toMatch(/usarTrasera: 'Usar la cámara de atrás'/);
    expect(codigo).toMatch(/usarTrasera: 'Use the back camera'/);
    expect(codigo).toMatch(/redonda && !trasera && \(noArranca \|\| error === t\.sinCamara\)/);
  });
  it('nunca ofrece archivos ni la galería', () => {
    expect(codigo).not.toMatch(/ImagePicker|launchImageLibrary|DocumentPicker|getDocumentAsync/);
  });
  it('cada intento avisa una sola vez por motivo (al embudo y al reporte de errores)', () => {
    expect(codigo).toMatch(/function avisarUnaVez\(/);
    expect(codigo).toMatch(/avisados\.current\.has\(llave\)/);
    // «No abrió» (montaje) y «no arrancó» comparten la llave del intento: uno solo entre los dos.
    expect(codigo).toMatch(/`\$\{intento\}:\$\{motivo === 'disparo' \? 'disparo' : 'abrir'\}`/);
    // Ningún aviso suelto: alFallo y avisarFalloApp solo se llaman dentro de avisarUnaVez.
    const fuera = codigo.replace(/function avisarUnaVez\([\s\S]*?\n {4}\},\n/, '');
    expect(fuera).not.toMatch(/alFallo(Ref\.current)?\?\.\(/);
    expect(fuera).not.toMatch(/avisarFalloApp\(\s*'repartidor'/);
  });
});
