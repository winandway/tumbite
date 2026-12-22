import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { rutaDelViaje } from '../../../cliente/src/viajes/rutaDelViaje';

/**
 * C-CODIGO-A-LA-VISTA y C-CHAT-VIAJE-LLEGA (24 nov 2026, Gerencia tras pruebas reales; todos los
 * países), del lado de las apps. La prueba del servidor (los dos sentidos del chat) está en
 * apps/servidor/src/rutas/chatViajeLlega.test.ts; la de pantalla a 360 px con el teclado abierto, en
 * e2e/recorrido/redisenoDriver.spec.ts.
 */
const SRC = join(import.meta.dirname, '..');
const RAIZ = join(SRC, '..', '..', '..');
const leer = (r: string) => readFileSync(join(RAIZ, r), 'utf8');
const viaje = leer('apps/repartidor/src/viajes/ViajeActivo.tsx');

describe('C-CODIGO-A-LA-VISTA', () => {
  // C-VIAJE-MAPA-COMPLETO (20 dic 2026): el código ya no es una tarjeta arriba de un formulario: es
  // una pantalla entera, con teclas propias (el teclado del teléfono no tapa nada), que se abre con
  // «Escribir el código» desde la hoja corta del mapa.
  it('al llegar, «Pídele el código al pasajero» a pantalla completa, con los intentos que quedan', () => {
    // C-VIAJE-TERCERO: si el viaje es para otra persona, el aviso dice su nombre.
    // C-PIN-MATA-MAPA: lejos del punto, el mismo aviso dice «¿Ya estás con el pasajero? Pídele su PIN».
    const aviso = viaje.indexOf('tt.pideCodigo(tercero.nombre)');
    expect(aviso).toBeGreaterThan(0);
    expect(viaje.slice(aviso - 400, aviso)).toContain('t.pinLejosTitulo');
    const bloque = viaje.slice(viaje.lastIndexOf('<PantallaCodigo', aviso), aviso + 1400);
    expect(bloque).toContain('testIDEntrada="viaje-pin"');
    expect(bloque).toContain('t.quedanIntentos(viaje.intentos_pin_quedan)');
    expect(viaje).toContain(
      "testID={pideCodigoEntrega ? 'envio-escribir-codigo' : 'viaje-escribir-codigo'}",
    );
    // El deslizador de «iniciar» se pinta dentro de la pantalla del código.
    expect(bloque).toContain('accion={accionDeLaHoja}');
  });

  it('al entregar un envío, «Pídele el código de entrega» en la misma pantalla', () => {
    const aviso = viaje.indexOf('titulo={t.avisoCodigoEntrega}');
    expect(aviso).toBeGreaterThan(0);
    expect(viaje.slice(aviso, aviso + 900)).toContain('testIDEntrada="envio-pin-entrega"');
  });

  it('la pantalla del código trae sus teclas y no abre el teclado del teléfono', () => {
    const p = leer('apps/repartidor/src/viajes/PantallaViajeMapa.tsx');
    expect(p).toContain('testID={`tecla-${k}`}');
    expect(p).toContain("editable={Platform.OS === 'web'}");
    expect(p).toContain('showSoftInputOnFocus={false}');
    expect(p).not.toContain('autoFocus');
  });

  it('tras un código equivocado se relee el viaje (los intentos que quedan)', () => {
    expect(viaje).toMatch(
      /setError\([^)]*\)\);\s*\/\/ C-CODIGO-A-LA-VISTA[^\n]*\n\s*if \(!final\) alCambiar\(\);/,
    );
  });

  it('comida con PIN: «Pídele el código de entrega» arriba de la entrega', () => {
    const i = leer('apps/repartidor/src/Inicio.tsx');
    expect(i).toMatch(/<CodigoALaVistaDriver[\s\S]{0,200}t\.pinAviso/);
  });

  it('los textos en los dos idiomas', () => {
    const t = leer('apps/repartidor/src/viajes/textos.ts');
    expect(t).toContain("avisoCodigo: 'Pídele el código al pasajero'");
    expect(t).toContain("avisoCodigo: 'Ask your rider for their code'");
    expect(t).toContain("avisoCodigoEntrega: 'Pídele el código de entrega'");
    expect(t).toContain("avisoCodigoEntrega: 'Ask for the delivery code'");
  });
});

describe('C-CHAT-VIAJE-LLEGA (apps)', () => {
  it('Driver: arriba del viaje, la tarjeta con el último mensaje y lo no leído', () => {
    // C-VIAJE-MAPA-COMPLETO (20 dic 2026): con el mapa a pantalla completa, el mensaje nuevo sale en
    // la hoja corta (encima del mapa, antes de los detalles y del precio) y el ícono lleva su globo.
    const tarjeta = viaje.indexOf('<TarjetaChatViaje');
    expect(tarjeta).toBeGreaterThan(0);
    expect(tarjeta).toBeLessThan(viaje.indexOf('testID="viaje-precio"'));
    expect(viaje.slice(tarjeta - 200, tarjeta)).toContain(
      '!hojaAbierta && !verChat && (viaje.mensajesSinLeer ?? 0) > 0',
    );
    expect(viaje.slice(tarjeta, tarjeta + 300)).toContain('sinLeer={viaje.mensajesSinLeer ?? 0}');
    expect(viaje).toContain('globo={verChat ? 0 : (viaje.mensajesSinLeer ?? 0)}');
  });

  it('clientes: la tarjeta en el viaje en curso, en vez del botón escondido', () => {
    const v = leer('apps/cliente/src/viajes/ViajeEnCurso.tsx');
    expect(v).toContain('<TarjetaChatViaje');
    expect(v).toContain('sinLeer={viaje.mensajesSinLeer ?? 0}');
    expect(v).not.toMatch(/texto=\{verChat \? t\.ocultarMensajes : t\.mensajesConductor\}/);
  });

  it('el chat abierto marca «visto» (y el número baja a cero)', () => {
    const chat = leer('packages/movil/src/ChatPedido.tsx');
    // C-FLEX-COMPRADOR (21 dic 2026): el chat del paquete de Divoox Flex también marca visto.
    expect(chat).toMatch(/const marcaVisto = esViaje \|\| esPaquete;/);
    expect(chat).toMatch(
      /if \(marcaVisto && r\.mensajes\.some\(\(x\) => !x\.mio\)\) vistoPendiente\.current = true;[\s\S]{0,200}api\s*\.pedir\('POST', `\$\{raiz\}\/mensajes\/visto\?hasta=\$\{ultimo\.current\}`/,
    );
  });

  it('tocar un aviso de mensaje abre el viaje con el chat abierto (clientes y Driver)', () => {
    expect(rutaDelViaje({ tipo: 'viaje', viajeId: 'viaje-12345678', mensaje: '1' })).toEqual({
      pathname: '/ride',
      params: { servicio: 'moto', viaje: 'viaje-12345678', chat: expect.stringMatching(/^\d+$/) },
    });
    expect(rutaDelViaje({ tipo: 'viaje', viajeId: 'viaje-12345678' })?.params).not.toHaveProperty(
      'chat',
    );
    expect(leer('apps/cliente/src/app/ride.tsx')).toContain('abrirChat={Number(params.chat) || 0}');
    const i = leer('apps/repartidor/src/Inicio.tsx');
    expect(i).toMatch(/d\.tipo === 'viaje' && d\.mensaje === '1'/);
    expect(i).toContain('abrirChat={chatDelAviso}');
    expect(leer('apps/servidor/src/rutas/chatViaje.ts')).toContain(
      "datos: { tipo: 'viaje', viajeId: v.id, mensaje: '1' }",
    );
  });
});

describe('C-CHAT-VISTO-REINTENTA y reabrir el chat (revisión del 25 nov)', () => {
  it('cada aviso de mensaje tocado lleva un valor nuevo: el chat del pasajero se vuelve a abrir', async () => {
    const uno = rutaDelViaje({ tipo: 'viaje', viajeId: 'viaje-abc-123', mensaje: '1' });
    await new Promise((r) => setTimeout(r, 2));
    const dos = rutaDelViaje({ tipo: 'viaje', viajeId: 'viaje-abc-123', mensaje: '1' });
    expect(Number(uno?.params.chat)).toBeGreaterThan(0);
    expect(dos?.params.chat).not.toBe(uno?.params.chat);
    const pantalla = leer('apps/cliente/src/viajes/ViajeEnCurso.tsx');
    expect(pantalla).toContain('if (abrirChat !== abrirVisto)');
  });

  it('marcar «visto» nunca se traga el fallo: queda pendiente y se repite en la próxima consulta', () => {
    const chat = leer('packages/movil/src/ChatPedido.tsx');
    expect(chat).not.toMatch(/mensajes\/visto`, \{\}\)\.catch\(\(\) => undefined\)/);
    const fallo = chat.slice(chat.indexOf('mensajes/visto'));
    expect(fallo.slice(0, 300)).toContain('vistoPendiente.current = true');
  });
});
