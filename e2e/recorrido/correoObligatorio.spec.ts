import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { devices, expect, test, type Page } from './fixtures';
import { sqlLocal } from './sqlLocal';
import { cruzarPuertaCelular } from './puertaCelular';
import { TEXTOS } from './textos';
import { aceptarTerminos, enPaso } from './registroPorPasos';

/**
 * C-CORREO-NO-FRENA (23 nov 2026, decisión de Richard: el correo en segundo plano), C-CORREO-FRANJA,
 * C-CORREO-OBLIGATORIO (donde el código del celular no tiene por dónde salir) y C-BORRAR-EN-LA-APP:
 * 0) sin cuenta se mira la portada (C-MIRAR-SIN-CUENTA, Apple 5.1.1 v);
 * 1) al crear la cuenta, la portada muestra la franja del correo; al ir a pagar, se confirma el celular
 *    con el código y se sigue al carrito SIN confirmar el correo. La franja trae «Mandar el enlace otra
 *    vez» y «¿Correo equivocado? Cámbialo», y se pone verde cuando la persona toca el enlace;
 * 2) donde el código no pudo salir por ningún canal (C-TELEFONO-SIN-CANAL), al ir a pagar «Confirma tu
 *    correo» frena como siempre y, al tocar el enlace, dice «Tu correo quedó verificado»;
 * 3) «Borrar mi cuenta» de los tres puntos se hace dentro de la app (DELETE / BORRAR);
 * 4) Driver: la misma franja en el inicio, sin frenar nada.
 * Solo en esta computadora (las cuentas «verificar.» son las que tienen correo por confirmar fuera de
 * producción).
 */
const RAIZ = join(__dirname, '..', '..');
const STAGING = Boolean(process.env.RECORRIDO_URL);
const DATOS = STAGING
  ? null
  : (JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8')) as {
      url: string;
      clave: string;
    });
const CAPTURAS = process.env.CAPTURAS === '1' && !process.env.TIENDA;

test.skip(STAGING, 'solo en esta computadora');

async function foto(p: Page, nombre: string) {
  if (!CAPTURAS) return;
  const dir = join(RAIZ, 'docs', 'capturas', 'recorrido');
  mkdirSync(dir, { recursive: true });
  await p.waitForTimeout(600);
  await p.screenshot({ path: join(dir, `${nombre}.png`) });
}

const celular = () => `+1305555${String(Date.now()).slice(-4)}`;
const idDe = (correo: string) =>
  String(sqlLocal(`SELECT id FROM usuarios WHERE correo = '${correo}'`)[0]?.id ?? '');

async function crearCuenta(p: Page, idioma: 'en' | 'es', correo: string) {
  const L = TEXTOS[idioma];
  await p.getByText(L.appCrear).click();
  await (await enPaso(p, p.getByLabel(L.nombreCompleto))).fill('Ana García');
  await (await enPaso(p, p.getByLabel(L.correo))).fill(correo);
  // C-TELEFONO-AL-REGISTRARSE: el celular es obligatorio en el formulario; la puerta lo confirma.
  await (await enPaso(p, p.getByLabel(L.celular))).fill(celular());
  await (await enPaso(p, p.getByLabel(L.clave, { exact: true }))).fill(DATOS!.clave);
  await aceptarTerminos(p); // acepta los términos (último paso)
  // C-REVISA-TUS-DATOS: «Continuar» abre «Revisa tus datos»; la cuenta se crea con «Crear mi cuenta».
  await p.getByTestId('registro-continuar').click();
  await p.getByTestId('crear-mi-cuenta').click();
}

async function borrarCuenta(p: Page, idioma: 'en' | 'es', correo: string) {
  await p.goto('/app/account');
  await p
    .getByRole('button', {
      name: idioma === 'en' ? 'More account options' : 'Más opciones de la cuenta',
    })
    .last()
    .click();
  await p.getByTestId('menu-borrar-cuenta').click();
  await expect(p.getByTestId('confirmar-borrado')).toBeVisible();
  await p
    .getByLabel(idioma === 'en' ? 'Type DELETE to confirm' : 'Escribe BORRAR para confirmar')
    .fill(idioma === 'en' ? 'DELETE' : 'BORRAR');
  await foto(p, `cliente-borrar-cuenta-${idioma}`);
  expect(new URL(p.url()).pathname).toBe('/app/account');
  await p
    .getByRole('button', { name: idioma === 'en' ? 'Delete my account' : 'Borrar mi cuenta' })
    .click();
  await expect(p.getByTestId('cuenta-borrada')).toBeVisible({ timeout: 20_000 });
  await foto(p, `cliente-cuenta-borrada-${idioma}`);
  // La dirección ya no está en ninguna cuenta: se borró de verdad.
  expect(sqlLocal(`SELECT id FROM usuarios WHERE correo = '${correo}'`)).toEqual([]);
  await p.getByRole('button', { name: idioma === 'en' ? 'OK' : 'Entendido' }).click();
  await expect(p.getByText(TEXTOS[idioma].appCrear)).toBeVisible({ timeout: 20_000 });
}

for (const idioma of ['en', 'es'] as const) {
  test(`con el celular confirmado el correo no frena: franja suave y se pide igual (${idioma})`, async ({
    browser,
  }) => {
    test.setTimeout(150_000);
    const id = `${Date.now().toString(36)}${idioma}`;
    const correo = `verificar.${id}@recorrido.test`;
    const ctx = await browser.newContext({ ...devices['Pixel 7'], baseURL: DATOS!.url });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    const p = await ctx.newPage();
    // 0. Sin cuenta se mira la portada (Apple 5.1.1 v); entrar está a mano, sin bloquear.
    await p.goto('/app/');
    await expect(p.getByTestId('entrar-invitado')).toBeVisible({ timeout: 20_000 });
    await foto(p, `cliente-portada-sin-cuenta-${idioma}`);
    await crearCuenta(p, idioma, correo);
    // C-TELEFONO-AL-REGISTRARSE: la cuenta nueva confirma el celular de una vez, antes de la portada.
    await cruzarPuertaCelular(p, correo, celular());

    // 1. Vuelve a la portada con la franja del correo (no frena nada).
    await expect(p.getByTestId('aviso-correo')).toBeVisible({ timeout: 20_000 });
    await expect(p.getByTestId('aviso-correo')).toContainText(correo);
    await expect(p.getByTestId('aviso-correo-reenviar')).toBeVisible();
    await expect(p.getByTestId('aviso-correo-cambiar')).toBeVisible();
    await foto(p, `cliente-aviso-correo-${idioma}`);

    // 2. Al ir a pagar, el celular ya está confirmado: el carrito no lo vuelve a pedir.
    await p.goto('/app/cart');
    await expect(p.getByTestId('confirma-tu-celular')).toHaveCount(0);
    await expect(
      p.getByText(idioma === 'en' ? 'Find food' : 'Buscar comida', { exact: true }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(p.getByTestId('confirma-tu-correo')).toHaveCount(0);
    await foto(p, `cliente-carrito-sin-correo-${idioma}`);

    // 3. En la portada la franja sigue: manda un enlace NUEVO y deja cambiar el correo.
    await p.goto('/app/');
    await expect(p.getByTestId('aviso-correo')).toBeVisible({ timeout: 20_000 });
    await p.getByTestId('aviso-correo-reenviar').click();
    await expect(p.getByTestId('aviso-correo')).toContainText(
      idioma === 'en' ? 'We sent you a new link' : 'Te mandamos un enlace nuevo',
    );
    await p.getByTestId('aviso-correo-cambiar').click();
    await expect(p.getByTestId('cambiar-correo')).toBeVisible();
    await foto(p, `cliente-franja-cambiar-correo-${idioma}`);
    await p.getByRole('button', { name: idioma === 'en' ? 'Cancel' : 'Cancelar' }).click();
    await expect(p.getByTestId('cambiar-correo')).toHaveCount(0);

    // 4. Toca el enlace del correo (aquí, la base lo marca): la franja se pone verde sola.
    sqlLocal(
      `UPDATE usuarios SET correo_confirmado_en = datetime('now') WHERE correo = '${correo}'`,
    );
    await expect(p.getByTestId('aviso-correo-verificado')).toBeVisible({ timeout: 30_000 });
    await foto(p, `cliente-franja-correo-verificado-${idioma}`);

    // 5. Borra la cuenta desde los tres puntos de «Mi cuenta», sin salir de la app.
    await borrarCuenta(p, idioma, correo);
    await ctx.close();
  });

  test(`sin canal para el código, el correo frena como siempre al ir a pagar (${idioma})`, async ({
    browser,
  }) => {
    test.setTimeout(150_000);
    const id = `${Date.now().toString(36)}s${idioma}`;
    const correo = `verificar.${id}@recorrido.test`;
    const ctx = await browser.newContext({ ...devices['Pixel 7'], baseURL: DATOS!.url });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    const p = await ctx.newPage();
    await p.goto('/app/');
    await expect(p.getByTestId('entrar-invitado')).toBeVisible({ timeout: 20_000 });
    await crearCuenta(p, idioma, correo);
    // C-TELEFONO-SIN-CANAL: el código no pudo salir por ningún canal (por ejemplo, el proveedor rechazó
    // el número): la puerta del celular se abre sola y queda la del correo. Se marca ANTES de que la
    // app vuelva a mirar la puerta, para que no se quede en la pantalla del código.
    await expect.poll(() => idDe(correo), { timeout: 20_000 }).not.toBe('');
    const usuario = idDe(correo);
    sqlLocal(
      `INSERT INTO codigos_telefono (usuario_id, telefono, codigo_hash, intentos, enviados_hoy, creado_en, sin_canal_en)
       VALUES ('${usuario}', '', '-', 0, 0, datetime('now'), datetime('now'))
       ON CONFLICT(usuario_id) DO UPDATE SET sin_canal_en = datetime('now')`,
    );
    // La app puede estar navegando sola tras crear la cuenta y cortar la recarga (ERR_ABORTED): se repite.
    await expect(() => p.reload()).toPass({ timeout: 20_000 });
    await expect(p.getByTestId('aviso-correo')).toBeVisible({ timeout: 20_000 });
    await p.goto('/app/cart');
    await expect(p.getByTestId('confirma-tu-correo')).toBeVisible({ timeout: 20_000 });
    await expect(p.getByTestId('correo-a-confirmar')).toHaveText(correo);
    await foto(p, `cliente-confirma-correo-${idioma}`);
    // «Ya lo confirmé» sin haberlo hecho: lo dice y sigue en la puerta.
    await p
      .getByRole('button', { name: idioma === 'en' ? 'I already confirmed it' : 'Ya lo confirmé' })
      .click();
    await expect(p.getByRole('alert')).toBeVisible();
    await expect(p.getByTestId('confirma-tu-correo')).toBeVisible();
    sqlLocal(
      `UPDATE usuarios SET correo_confirmado_en = datetime('now') WHERE correo = '${correo}'`,
    );
    await expect(p.getByTestId('correo-verificado')).toBeVisible({ timeout: 20_000 });
    await foto(p, `cliente-correo-verificado-${idioma}`);
    await p.getByRole('button', { name: idioma === 'en' ? 'Continue' : 'Continuar' }).click();
    await expect(p.getByTestId('confirma-tu-correo')).toBeHidden();
    await expect(p.getByTestId('correo-verificado')).toBeHidden();
    await borrarCuenta(p, idioma, correo);
    await ctx.close();
  });

  // C-RECUPERAR-WHATSAPP (27 nov 2026) reemplaza a C-MENSAJES-ACCESO: «Recupera tu cuenta» nunca
  // revela si una cuenta existe. Con un correo sin cuenta: ofrece crearla en la misma pantalla y, al
  // pedir el código, dice «si la cuenta existe…» (como con una que sí existe).
  test(`olvidé mi contraseña con un correo sin cuenta ofrece crearla y no revela nada (${idioma})`, async ({
    browser,
  }) => {
    const es = idioma === 'es';
    const ctx = await browser.newContext({
      viewport: { width: 1100, height: 900 },
      baseURL: DATOS!.url,
      locale: es ? 'es-US' : 'en-US',
    });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    const p = await ctx.newPage();
    await p.goto(`${es ? '/es' : ''}/forgot-password`);
    await expect(p.getByTestId('olvide-sin-cuenta')).toBeVisible({ timeout: 20_000 });
    await expect(p.getByTestId('accion-crear')).toBeVisible();
    await p.getByRole('tab', { name: es ? 'Con mi correo' : 'With my email' }).click();
    await p.getByRole('textbox').first().fill('nombre@ejemplo.com');
    await p.getByRole('radio', { name: es ? /Por correo/ : /By email/ }).check();
    await p.getByRole('button', { name: es ? 'Mandarme el código' : 'Send me the code' }).click();
    await expect(p.getByTestId('olvide-aviso')).toContainText(
      es ? 'Si la cuenta existe' : 'If the account exists',
      { timeout: 20_000 },
    );
    if (CAPTURAS) {
      mkdirSync(join(RAIZ, 'docs', 'capturas', 'recorrido'), { recursive: true });
      await p.screenshot({
        path: join(RAIZ, 'docs', 'capturas', 'recorrido', `web-olvide-codigo-${idioma}.png`),
      });
    }
    await ctx.close();
  });

  test(`Driver: la franja del correo en el inicio, sin frenar el registro (${idioma})`, async ({
    browser,
  }) => {
    test.setTimeout(150_000);
    const L = TEXTOS[idioma];
    const id = `${Date.now().toString(36)}d${idioma}`;
    const correo = `verificar.${id}@recorrido.test`;
    const ctx = await browser.newContext({
      ...devices['Pixel 7'],
      baseURL: DATOS!.url,
      geolocation: { latitude: 25.7617, longitude: -80.1918 },
      permissions: ['geolocation'],
    });
    await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
    const p = await ctx.newPage();
    await p.goto('/driver/');
    await p.getByText(L.appCrear).click();
    await (await enPaso(p, p.getByLabel(L.nombreCompleto))).fill('Luis Pérez');
    await (await enPaso(p, p.getByLabel(L.correo))).fill(correo);
    await (await enPaso(p, p.getByLabel(L.celular))).fill(celular().slice(2));
    await (await enPaso(p, p.getByLabel(L.clave, { exact: true }))).fill(DATOS!.clave);
    await aceptarTerminos(p); // acepta los términos (último paso)
    await p.getByTestId('registro-continuar').click();
    await p.getByTestId('crear-mi-cuenta').click();
    await p.getByRole('button', { name: L.permisosListo }).click({ timeout: 20_000 });
    await cruzarPuertaCelular(p, correo);
    // Con el celular confirmado sigue su registro; el correo, en la franja.
    await expect(p.getByTestId('aviso-correo')).toBeVisible({ timeout: 30_000 });
    await expect(p.getByTestId('aviso-correo')).toContainText(correo);
    await expect(p.getByTestId('aviso-correo-cambiar')).toBeVisible();
    await foto(p, `repartidor-franja-correo-${idioma}`);
    await ctx.close();
  });
}
