import { type Locator, type Page, expect } from '@playwright/test';

/** Los deslizadores que conectan leyendo la ubicación: el general y el de cada servicio. */
const PIDE_UBICACION = /^(conectarme$|servicio-)/;

/**
 * C-DESLIZAR-RECIBE-EL-TOQUE (26 dic 2026): el GPS simulado conserva la hora en que se fijó y Driver
 * no se conecta con una lectura de 60 s o más. Se vuelve a fijar el MISMO punto que el navegador ya
 * tiene, con la hora de ahora, como hace un teléfono de verdad. Sin permiso o sin punto no toca nada:
 * la app enseña su propio aviso.
 */
export async function refrescarUbicacion(p: Page) {
  const punto = await p.evaluate(async () => {
    const permiso = await navigator.permissions.query({ name: 'geolocation' });
    if (permiso.state !== 'granted') return null;
    return new Promise<{ latitude: number; longitude: number; accuracy: number } | null>((listo) =>
      navigator.geolocation.getCurrentPosition(
        ({ coords }) =>
          listo({
            latitude: coords.latitude,
            longitude: coords.longitude,
            accuracy: coords.accuracy,
          }),
        () => listo(null),
        { maximumAge: Infinity, timeout: 5_000 },
      ),
    );
  });
  if (punto) await p.context().setGeolocation(punto);
}

/**
 * C-CONECTAR-DESLIZANDO (18 nov 2026): en Driver, conectarse, desconectarse y volver de la pausa se
 * deslizan (nunca se tocan). Arrastra el pulgar de la pieza `testID` hasta `fraccion` del recorrido
 * (1 = hasta el final) y suelta.
 */
export async function deslizar(p: Page, testID: string, fraccion = 1) {
  const riel = p.getByTestId(testID).filter({ visible: true }).first();
  const pulgar = p.getByTestId(`${testID}-pulgar`).filter({ visible: true }).first();
  await expect(pulgar).toBeVisible({ timeout: 30_000 });
  // C-DESLIZAR-NO-OCUPADO (16 dic 2026): mientras el deslizador espera lo anterior (conectar, cargar
  // el inicio), ignora el gesto. La tarjeta ya dice «Conectado a 3» antes de que termine de cargar el
  // resto, y en las máquinas lentas de GitHub la prueba deslizaba en ese rato y no pasaba nada.
  await expect(riel).not.toHaveAttribute('aria-busy', 'true', { timeout: 30_000 });
  if (PIDE_UBICACION.test(testID)) await refrescarUbicacion(p);
  await riel.scrollIntoViewIfNeeded();
  // C-DESLIZAR-RECIBE-EL-TOQUE (27 nov 2026): el pulgar tiene que ser el que de verdad recibe el
  // toque. Justo después de cerrar una oferta, en las máquinas lentas de GitHub algo lo tapaba unos
  // segundos y el arrastre caía encima de otra cosa sin hacer nada. La prueba «de ensayo» espera a
  // que nada lo tape (y si algo lo tapa para siempre, el error dice qué es).
  await pulgar.click({ trial: true, timeout: 30_000 });
  // C-INICIO-CUENTA-CARGADA (2 dic 2026): el pulgar tiene que estar QUIETO antes de arrastrar. Si algo
  // que llega tarde (la barra de activación, la tarjeta regalo, el saldo) empuja la hoja, el arrastre
  // sale de donde estaba el pulgar y cae en el vacío sin hacer nada. Se espera a que su lugar no cambie.
  await esperarQuieto(pulgar);
  const caja = (await riel.boundingBox())!;
  const ini = (await pulgar.boundingBox())!;
  const y = ini.y + ini.height / 2;
  const x0 = ini.x + ini.width / 2;
  const recorrido = caja.width - ini.width - 12;
  await p.mouse.move(x0, y);
  await p.mouse.down();
  const pasos = 14;
  for (let i = 1; i <= pasos; i++)
    await p.mouse.move(x0 + (recorrido * fraccion * i) / pasos + (fraccion >= 1 ? 8 : 0), y);
  await p.mouse.up();
}

/** Un toque simple en el pulgar (para comprobar que NO conecta). */
export async function tocarPulgar(p: Page, testID: string) {
  await p.getByTestId(`${testID}-pulgar`).filter({ visible: true }).first().click();
}

/**
 * Deja al conductor conectado o desconectado y COMPRUEBA que quedó así (19 nov 2026). En el sitio de
 * pruebas, más lento, un «desliza para desconectarte» sin comprobar se quedaba a medias: el
 * conductor seguía conectado y el paso siguiente buscaba un deslizador de conectarse que no existía.
 * Si ya está como se pide, no desliza nada; si el primer intento no prende, lo repite.
 */
export async function dejarConectado(p: Page, conectado: boolean) {
  const quiero = conectado ? 'desconectarme' : 'conectarme';
  const deslizo = conectado ? 'conectarme' : 'desconectarme';
  const visible = (id: string) => p.getByTestId(`${id}-pulgar`).filter({ visible: true }).first();
  await expect(visible(quiero).or(visible(deslizo))).toBeVisible({ timeout: 30_000 });
  await expect(async () => {
    if (await visible(quiero).isVisible()) return;
    // C-DESLIZAR-RECIBE-EL-TOQUE: se espera la respuesta REAL del servidor (conectar o desconectar),
    // no un tiempo fijo. Si el gesto no mandó nada, se dice así y se vuelve a intentar.
    const respuesta = p
      .waitForResponse(
        (r) => r.url().includes('/datos/repartidor/conectar') && r.request().method() === 'POST',
        { timeout: 15_000 },
      )
      .catch(() => null);
    await deslizar(p, deslizo);
    const r = await respuesta;
    expect(r, `el deslizador «${deslizo}» no mandó nada al servidor`).not.toBeNull();
    expect(r!.ok(), `el servidor no aceptó «${deslizo}»: ${r!.status()}`).toBe(true);
    await expect(visible(quiero)).toBeVisible({ timeout: 10_000 });
  }).toPass({ timeout: 90_000 });
}

/**
 * C-ESPERA-EN-MAPA (20 dic 2026): conectado y esperando carreras, la hoja del inicio va recogida
 * sobre el mapa. Lo de adentro (los servicios, el día, el nivel) se ve al abrir la solapa.
 */
export async function abrirHojaInicio(p: Page) {
  await expect(p.getByTestId('espera-en-mapa')).toBeVisible({ timeout: 30_000 });
  await p.getByTestId('hoja-inicio-abrir').click();
  await expect(p.getByTestId('hoja-inicio-cerrar')).toBeVisible({ timeout: 10_000 });
}

/** Espera a que el elemento no se mueva: la misma caja en dos lecturas seguidas, separadas 250 ms. */
export async function esperarQuieto(l: Locator) {
  await expect(async () => {
    const a = await l.boundingBox();
    await new Promise((r) => setTimeout(r, 250));
    const b = await l.boundingBox();
    expect(a).not.toBeNull();
    expect(b).toEqual(a);
  }).toPass({ timeout: 30_000 });
}

/**
 * C-MENU-SE-ESCONDE-EN-ESPERA (21 dic 2026): en Driver, conectado y esperando con la hoja recogida,
 * el menú de abajo está escondido; la flecha de la hoja lo trae. Va a la pestaña pedida esté o no
 * escondido el menú (y aguanta el instante en que la pantalla todavía no sabe si está conectado).
 */
export async function irAPestanaDriver(p: Page, clave: string, timeout = 60_000) {
  const pestana = p.getByTestId(`pestana-${clave}`);
  const abrir = p.getByTestId('hoja-inicio-abrir');
  await expect(async () => {
    if (!(await pestana.isVisible()) && (await abrir.isVisible()))
      await abrir.click({ timeout: 2_000 });
    await pestana.click({ timeout: 2_000 });
  }).toPass({ timeout });
}

/** El menú de abajo de Driver o, en plena espera, la flecha que lo trae: la pantalla ya cargó. */
export async function menuDriverCargado(p: Page, timeout = 45_000) {
  await expect(
    p.getByTestId('pestana-cuenta').or(p.getByTestId('hoja-inicio-abrir')).first(),
  ).toBeVisible({ timeout });
}
