import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * C-TELEFONO-AL-REGISTRARSE (22 nov 2026): la puerta del celular está en las dos apps que crean cuentas
 * (cliente y Driver), la app avisa al servidor que la trae, y la casilla del código se llena sola con el
 * SMS. Si alguien la quita de una app, esta prueba se pone en rojo.
 */
const raiz = join(__dirname, '..', '..', '..');
const leer = (r: string) => readFileSync(join(raiz, r), 'utf8');

describe('C-TELEFONO-AL-REGISTRARSE · la puerta del celular en las apps', () => {
  it('el registro de las apps le dice al servidor que trae la pantalla del código', () => {
    expect(leer('packages/movil/src/Acceso.tsx')).toMatch(/verificaTelefono: true/);
  });

  it('la app del cliente y Driver pasan por la puerta', () => {
    // C-TELEFONO-AL-REGISTRARSE (4 dic 2026): en la app del cliente la cuenta nueva ve el código al
    // terminar el registro (en «Entrar»), y las pantallas de la cuenta siguen pasando por la puerta.
    expect(leer('apps/cliente/src/app/sign-in.tsx')).toMatch(
      /<PuertaTelefono[\s\S]*<DespuesDeEntrar/,
    );
    expect(leer('apps/cliente/src/ConCuenta.tsx')).toMatch(/\bexigeTelefono\b/);
    expect(leer('packages/movil/src/ConSesion.tsx')).toMatch(/<PuertaTelefono/);
    expect(leer('apps/repartidor/src/app/index.tsx')).toMatch(/<PuertaTelefono[\s\S]*<Inicio \/>/);
  });

  it('el registro de cliente y conductor no avanza sin celular, y la ciudad se puede leer del teléfono', () => {
    const acceso = leer('packages/movil/src/Acceso.tsx');
    expect(acceso).toMatch(/celularObligatorio/);
    expect(acceso).toMatch(/telefonoObligatorio: celularObligatorio/);
    expect(leer('packages/compartido/src/revisarRegistro.ts')).toMatch(/telefonoFalta/);
    expect(leer('packages/movil/src/SelectorLugar.tsx')).toMatch(/selector-lugar-ubicacion/);
    expect(leer('apps/cliente/src/ubicacion.ts')).toMatch(/lugarPorMiUbicacion/);
    expect(leer('apps/cliente/src/app/_layout.tsx')).toMatch(
      /fijarDetectorDeLugar\(lugarPorMiUbicacion\)/,
    );
  });

  it('el código se pega solo, no se guarda en el borrador y nadie queda atrapado', () => {
    const s = leer('packages/movil/src/PuertaTelefono.tsx');
    expect(s).toMatch(/textContentType="oneTimeCode"/);
    expect(s).toMatch(/autoComplete="sms-otp"/);
    // El borrador guarda el número nuevo, nunca el código de un solo uso.
    expect(s).toMatch(/inicial: \{ telefono: '', paisTelefono: '' \}/);
    // Salidas a la vista: cambiar el número, soporte y cerrar sesión.
    expect(s).toMatch(/'\/datos\/cuentas\/telefono'/);
    expect(s).toMatch(/mailto:/);
    expect(s).toMatch(/salir\(\)/);
    // Las cuentas viejas: franja que se cierra, nunca una ventana.
    expect(s).toMatch(/franja-celular/);
    // C-CODIGO-CANALES: dice si llegó por WhatsApp y ofrece «Enviármelo por SMS».
    expect(s).toMatch(/codigo-por-sms/);
    expect(s).toMatch(/Enviármelo por SMS/);
    expect(s).toMatch(/por WhatsApp al número/);
    expect(s).not.toMatch(/<Modal/);
  });

  it('C-CODIGO-LLEGA: «Verificar por WhatsApp» abre WhatsApp con el código y la puerta se cierra sola', () => {
    const s = leer('packages/movil/src/PuertaTelefono.tsx');
    expect(s).toMatch(/testID="verificar-por-whatsapp"/);
    expect(s).toMatch(/Verificar por WhatsApp/);
    expect(s).toMatch(/'\/datos\/cuentas\/telefono\/whatsapp'/);
    expect(s).toMatch(/abrirEnlaceWhatsapp\(r\.enlace\)/);
    // Se mira cada 5 segundos y, cuando el servidor ya no tiene puerta, se entra.
    expect(s).toMatch(/r\.puerta === null[\s\S]{0,80}alConfirmarRef\.current\(\)/);
    expect(s).toMatch(/whatsappVerificar/);
  });
});
