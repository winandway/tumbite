// Capturas REALES de «Necesitamos algo otra vez» (C-PEDIDO-SE-SUBE) en Divoox Driver — todos los
// países. Usa la vista previa de la rama: crea una cuenta de conductor de prueba (correo .test) y solo
// las respuestas de lo pedido son de EJEMPLO. No toca producción y no sube ninguna foto.
//   pedido-de-nuevo-inicio-<es|en> → la tarjeta del inicio
//   pedido-de-nuevo-foto-<es|en>   → la pantalla con lo pedido y «Tomar foto»
//   pedido-de-nuevo-listo-<es|en>  → «Recibido», con la subida contestada aquí (nada llega al servidor)
//   → docs/capturas/pedido-de-nuevo/*.png y apps/panel/public/docs/recorrido-*.webp
// En español, una ciudad de habla hispana; en inglés, Novi, Michigan (C-CAPTURAS-POR-IDIOMA).
// Uso: node scripts/recorrido/capturas-pedido-de-nuevo.mjs https://divoox-preview-<rama sin «fase-»>.windoce1.workers.dev
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const URL = (process.argv[2] ?? '').replace(/\/$/, '');
if (
  !/^https:\/\/divoox-preview-[a-z0-9-]+\.windoce1\.workers\.dev$|^http:\/\/localhost:\d+$/.test(
    URL,
  )
)
  throw new Error('Dame la dirección de la vista previa de la rama (nunca producción).');
const RAIZ = join(import.meta.dirname, '..', '..');
const SALIDA = join(RAIZ, 'docs', 'capturas', 'pedido-de-nuevo');
const WEB = join(RAIZ, 'apps', 'panel', 'public', 'docs');
mkdirSync(SALIDA, { recursive: true });

const lugar = (en) =>
  en ? { latitude: 42.4806, longitude: -83.4755 } : { latitude: 8.6219, longitude: -71.6531 };
const suLugar = (en) => ({
  ...(en
    ? { pais: 'US', estado: 'MI', municipio: 'Wayne', ciudad: 'Detroit', lugarId: 'gn:4990729' }
    : {
        pais: 'VE',
        estado: 'L',
        municipio: 'Alberto Adriani',
        ciudad: 'El Vigía',
        lugarId: 'gn:3830307',
      }),
  lat: en ? 42.3314 : 8.6219,
  lng: en ? -83.0458 : -71.6531,
});
const ejemplo = (en) => {
  const motivo = en ? 'the photo came out blurry' : 'la foto salió borrosa';
  return {
    faltas: [
      {
        clave: 'vehiculo_rechazado',
        quien: 'opcional',
        vehiculoId: 'ejemplo',
        vehiculoTipo: 'carro',
        noFrena: true,
        motivo: en
          ? `Send us again the license plate photo: ${motivo}.`
          : `Mándanos otra vez la foto de la placa: ${motivo}.`,
        pedido: { clave: 'foto_placa', claves: ['foto_placa'] },
      },
    ],
    vehiculos: [
      {
        id: 'ejemplo',
        tipo: 'carro',
        carroceria: 'auto',
        marca: en ? 'Sample' : 'Ejemplo',
        modelo: 'Sedan',
        anio: 2022,
        color: en ? 'Gray' : 'Gris',
        placa: 'ABC0000',
        plazas: 4,
        estado: 'aprobado',
        motivo: '',
        activo: true,
        servicios: [],
        documentos: [{ id: 'p', tipo: 'foto_placa', estado: 'rechazado', motivo, venceEn: null }],
      },
    ],
  };
};

const navegador = await chromium.launch();
try {
  for (const idioma of ['es', 'en']) {
    const en = idioma === 'en';
    const r = await fetch(`${URL}/datos/cuentas/registro`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        nombre: en ? 'Sam Carter' : 'José Rojas',
        correo: `pedido-${idioma}-${Date.now().toString(36)}@recorrido.test`,
        clave: `Rec-${crypto.randomUUID()}`,
        rol: 'repartidor',
        idioma,
      }),
    });
    const cuenta = await r.json();
    if (!r.ok) throw new Error(`registro: ${r.status} ${JSON.stringify(cuenta)}`);
    // Con su ciudad, para que Driver no pregunte «¿Dónde vives?» antes de todo.
    const l = await fetch(`${URL}/datos/cuentas/lugar`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${cuenta.token}` },
      body: JSON.stringify({ lugar: suLugar(en) }),
    });
    if (!l.ok) throw new Error(`lugar: ${l.status} ${await l.text()}`);
    const datos = ejemplo(en);
    const ctx = await navegador.newContext({
      viewport: { width: 390, height: 780 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      locale: en ? 'en-US' : 'es-US',
      geolocation: lugar(en),
      permissions: ['geolocation'],
    });
    await ctx.addInitScript(
      ([pase, u, i]) => {
        localStorage.setItem('tumbite.idioma', i);
        localStorage.setItem('tumbite.sesion', pase);
        localStorage.setItem(`divoox.permisos.${u}`, '1');
        localStorage.setItem('divoox:anuncio-interno:flota-pesada-2027', '2999-12-31');
      },
      [cuenta.token, cuenta.usuario.id, idioma],
    );
    const p = await ctx.newPage();
    const errores = [];
    p.on('pageerror', (e) => errores.push(String(e)));
    // Al abrir, Driver lee todo en una sola llamada: sin ella pide cada cosa, y aquí se contesta el ejemplo.
    await p.route('**/datos/conductor/arranque*', (x) => x.fulfill({ status: 503, json: {} }));
    await p.route('**/datos/conductor/que-te-falta', (x) =>
      x.fulfill({ json: { faltas: datos.faltas, enEspera: false } }),
    );
    await p.route('**/datos/conductor/vehiculos', (x) =>
      x.request().method() === 'GET'
        ? x.fulfill({ json: { vehiculos: datos.vehiculos } })
        : x.continue(),
    );
    await p.route('**/datos/conductor/vehiculos/ejemplo/documentos*', (x) => {
      datos.vehiculos[0].documentos[0] = {
        ...datos.vehiculos[0].documentos[0],
        estado: 'en_revision',
        motivo: '',
      };
      return x.fulfill({ json: { ok: true } });
    });
    // La cuenta es nueva: sus papeles ya entregados, para que se vea solo lo pedido.
    await p.route('**/datos/conductor/verificacion*', async (x) => {
      const res = await x.fetch();
      const j = await res.json().catch(() => ({}));
      if (Array.isArray(j.papeles))
        j.papeles = j.papeles.map((k) => ({ ...k, estado: 'aprobado', fotos: k.fotos ?? [] }));
      // Es alguien que ya trabaja: con su foto puesta y sin avisos de alta por contestar.
      const perfil = { ...j.perfil, tieneCara: true };
      await x.fulfill({ response: res, json: { ...j, perfil, avisoIaPendiente: false } });
    });
    const guardar = async (nombre) => {
      const png = join(SALIDA, `${nombre}-${idioma}.png`);
      await p.screenshot({ path: png });
      await sharp(png)
        .webp({ quality: 82 })
        .toFile(join(WEB, `recorrido-${nombre}-${idioma}.webp`));
      console.log(`✓ ${nombre}-${idioma}`);
    };
    await p.goto(`${URL}/driver/`);
    try {
      const boton = p.getByTestId('falta-boton');
      await boton.waitFor({ timeout: 45_000 });
      await boton.scrollIntoViewIfNeeded();
      await p.waitForTimeout(1500);
      await guardar('pedido-de-nuevo-inicio');
      await boton.click();
      await p.getByTestId('pedido-foto_placa').waitFor({ timeout: 20_000 });
      await p.getByText(en ? 'Take photo' : 'Tomar foto', { exact: true }).waitFor();
      await p.waitForTimeout(800);
      await guardar('pedido-de-nuevo-foto');
      const elegir = p.waitForEvent('filechooser');
      await p.getByText(en ? 'Upload file' : 'Subir archivo', { exact: true }).click();
      const imagen = sharp({
        create: { width: 900, height: 600, channels: 3, background: '#999' },
      });
      await (
        await elegir
      ).setFiles({
        name: 'placa.jpg',
        mimeType: 'image/jpeg',
        buffer: await imagen.jpeg().toBuffer(),
      });
      await p
        .getByText(en ? 'Received' : 'Recibido', { exact: true })
        .first()
        .waitFor();
      await p.waitForTimeout(800);
      await guardar('pedido-de-nuevo-listo');
    } catch (e) {
      await p.screenshot({ path: join(SALIDA, `fallo-${idioma}.png`) });
      throw e;
    }
    if (errores.length) throw new Error(errores.join('\n'));
    await ctx.close();
  }
} finally {
  await navegador.close();
}
