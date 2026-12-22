/* global document, window */
// Manual de arranque de Divoox Flex para importadoras (Somos China, 22 dic 2026) — todos los países.
// Toma las capturas REALES del panel de empresas contra un servidor LOCAL propio (nunca el sitio de
// pruebas ni producción) con datos de ejemplo neutros, en tres pasadas:
//   es → importadora con su centro en Valencia (Venezuela), panel en español;
//   en → importadora con su centro en Novi, Michigan, panel en inglés (C-CAPTURAS-POR-IDIOMA);
//   zh → importadora con su almacén en Yiwu y su centro en Shenzhen, panel en inglés (el panel todavía
//        no tiene chino) y productos con su nombre en chino.
// Se corre desde una copia de la rama que tiene el panel de Flex para China (fase-flex-china-21dic),
// con el servidor local y el panel ya encendidos:
//   SOLO_SERVIDOR=1 PUERTO_RECORRIDO=8799 node scripts/recorrido/preparar.mjs
//   npx wrangler dev -c .recorrido/wrangler.jsonc --port 8799 --persist-to .recorrido/estado
//   (apps/panel) DATOS_URL=http://localhost:8799 npx vite --port 5199 --strictPort
// Uso: SALIDA=<carpeta> PANEL=http://localhost:5199 node <este guion>
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas; claves es/en/zh propias */
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const RAIZ = process.cwd();
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const SERVIDOR = DATOS.url;
const PANEL = process.env.PANEL ?? 'http://localhost:5199';
const SALIDA = process.env.SALIDA ?? join(RAIZ, '.capturas-manual');
const SOLO = process.env.SOLO_IDIOMA;
mkdirSync(SALIDA, { recursive: true });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

let ip = 0;
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${SERVIDOR}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.93.0.${++ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(metodo === 'GET' ? {} : { 'idempotency-key': randomBytes(12).toString('hex') }),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${JSON.stringify(d).slice(0, 300)}`);
  return d;
}
const sql = (s) =>
  pedir('POST', '/datos/interno/diagnostico/sql', { sql: s }, undefined, {
    'x-reloj-secreto': DATOS.relojSecreto,
  });
const FLEX = '/datos/v1/flex';

const L = {
  es: {
    idioma: 'es',
    locale: 'es-VE',
    zona: 'America/Caracas',
    empresa: {
      nombre: 'Importadora Andina',
      razonSocial: 'Importadora Andina, C.A.',
      pais: 'VE',
      moneda: 'USD',
      numeroFiscal: '',
      direccionFiscal: 'Zona Industrial Castillito, Valencia, Carabobo',
      representante: 'Carmen Rojas',
      telefono: '',
    },
    centro: {
      nombre: 'Centro Valencia',
      direccion: 'Centro Industrial y Empresarial, Zona Industrial Castillito, Valencia, Carabobo',
      ciudad: 'Valencia',
      lat: 10.1351,
      lng: -67.9857,
    },
    dueno: { nombre: 'Carmen Rojas', correo: 'carmen@importadora-andina.example.com' },
    manifiesto: 'Contenedor 12 de enero',
    contenedor: 'MSKU1234567',
    producto: 'Fundas para celular',
    ciudadOrigen: 'Shenzhen',
    destinatarios: [
      ['María José Pérez', '04140000001', 'Av. Bolívar Norte 120, Valencia, Carabobo'],
      ['Luis Hernández', '04120000002', 'Calle 137, Prebo, Valencia, Carabobo'],
      ['Carmen Díaz', '04240000003', 'Av. Cedeño 45, Valencia, Carabobo'],
      ['Pedro Suárez', '04160000004', 'Urb. El Viñedo, calle 5, Valencia, Carabobo'],
      ['Rosa Mendoza', '04140000005', 'Av. Lara 310, Valencia, Carabobo'],
      ['José Ramírez', '04120000006', 'Urb. Trigal Norte, Valencia, Carabobo'],
    ],
    nuevo: ['Ana Gómez', '04140000007', 'Av. Andrés Eloy Blanco, Naguanagua, Carabobo'],
    ruta: 'Ruta Valencia norte',
  },
  en: {
    idioma: 'en',
    locale: 'en-US',
    zona: 'America/Detroit',
    empresa: {
      nombre: 'Pacific Trade Imports',
      razonSocial: 'Pacific Trade Imports LLC',
      pais: 'US',
      moneda: 'USD',
      numeroFiscal: '',
      direccionFiscal: '43000 Grand River Ave, Novi, MI 48375',
      representante: 'Jordan Smith',
      telefono: '',
    },
    centro: {
      nombre: 'Novi Warehouse',
      direccion: '43000 Grand River Ave, Novi, MI 48375',
      ciudad: 'Novi',
      lat: 42.4775,
      lng: -83.4766,
    },
    dueno: { nombre: 'Jordan Smith', correo: 'jordan@pacifictrade.example.com' },
    manifiesto: 'Container January 12',
    contenedor: 'MSKU7654321',
    producto: 'Phone cases',
    ciudadOrigen: 'Shenzhen',
    destinatarios: [
      ['Riley Johnson', '2485550101', '24600 Taft Rd, Novi, MI 48375'],
      ['Avery Wilson', '2485550102', '43100 Crescent Blvd, Novi, MI 48375'],
      ['Jordan Miller', '2485550103', '45255 W 10 Mile Rd, Novi, MI 48375'],
      ['Taylor Brooks', '2485550104', '41800 W 11 Mile Rd, Novi, MI 48375'],
      ['Morgan Davis', '2485550105', '26000 Meadowbrook Rd, Novi, MI 48375'],
      ['Casey Green', '2485550106', '39500 Orchard Hill Pl, Novi, MI 48375'],
    ],
    nuevo: ['Sam Carter', '2485550107', '44575 W 12 Mile Rd, Novi, MI 48375'],
    ruta: 'Novi north route',
  },
  zh: {
    idioma: 'en',
    locale: 'zh-CN',
    zona: 'Asia/Shanghai',
    empresa: {
      nombre: 'Yiwu Global Trading',
      razonSocial: 'Yiwu Global Trading Co., Ltd.',
      pais: 'US',
      moneda: 'USD',
      numeroFiscal: '',
      direccionFiscal: 'Futian Market District 2, Yiwu, Zhejiang',
      representante: 'Li Wei',
      telefono: '',
    },
    centro: {
      nombre: 'Shenzhen Hub',
      direccion: 'Bao’an District, Shenzhen, Guangdong',
      ciudad: 'Shenzhen',
      lat: 22.5553,
      lng: 113.8832,
    },
    dueno: { nombre: 'Li Wei', correo: 'li.wei@yiwu-global.example.com' },
    manifiesto: 'Yiwu container 0112',
    contenedor: 'CSLU2026112',
    // La etiqueta 4×6 todavía no imprime letras chinas (aviso a la sesión de Flex, 22 dic 2026).
    producto: 'Phone cases',
    ciudadOrigen: 'Yiwu',
    destinatarios: [
      ['Wang Fang', '', 'Futian District, Shenzhen, Guangdong'],
      ['Zhang Wei', '', 'Nanshan District, Shenzhen, Guangdong'],
      ['Chen Jing', '', 'Luohu District, Shenzhen, Guangdong'],
      ['Liu Yang', '', 'Longgang District, Shenzhen, Guangdong'],
      ['Zhao Lei', '', 'Bao’an District, Shenzhen, Guangdong'],
      ['Sun Li', '', 'Longhua District, Shenzhen, Guangdong'],
    ],
    nuevo: ['Zhou Min', '', 'Futian Market, Yiwu, Zhejiang'],
    ruta: 'Shenzhen north route',
  },
};

const CRUDO = /\b(undefined|NaN|\[object Object\])\b/;
const fallos = [];
let navegador;

try {
  const reg = await pedir('POST', '/datos/cuentas/registro', {
    nombre: 'Soporte Divoox',
    correo: DATOS.correoEquipo,
    clave: DATOS.clave,
    rol: 'cliente',
    idioma: 'es',
  }).catch(() => null);
  if (reg) await pedir('POST', '/datos/cuentas/hacer-admin', { semilla: DATOS.semilla }, reg.token);
  const admin = (
    await pedir('POST', '/datos/cuentas/entrar', { correo: DATOS.correoEquipo, clave: DATOS.clave })
  ).token;
  navegador = await chromium.launch();

  for (const clave of Object.keys(L)) {
    if (SOLO && SOLO !== clave) continue;
    const T = L[clave];
    // 1 · El equipo de Divoox crea la empresa y su invitación (el correo no sale en local).
    const lista0 = await pedir('GET', '/datos/admin/flex/empresas', undefined, admin);
    let empresa = lista0.empresas.find((x) => x.nombre === T.empresa.nombre);
    if (!empresa) {
      const creada = await pedir(
        'POST',
        '/datos/admin/flex/empresas',
        {
          empresa: T.empresa,
          centro: { ...T.centro, zonaHoraria: T.zona },
          dueno: T.dueno,
          idioma: T.idioma,
        },
        admin,
      );
      empresa = creada.empresa;
    }
    const enlace = randomBytes(24).toString('base64url');
    const huella = createHash('sha256').update(enlace).digest('hex');
    await sql(
      `UPDATE empresa_invitaciones_dueno SET token_hash = '${huella}' WHERE empresa_id = '${empresa.id}' AND estado = 'pendiente'`,
    );

    const contexto = (sesion) =>
      navegador
        .newContext({
          viewport: { width: 1280, height: 860 },
          deviceScaleFactor: 2,
          locale: T.locale,
        })
        .then(async (ctx) => {
          await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), T.idioma);
          if (sesion)
            await ctx.addCookies([
              { name: 'tumbite_sesion', value: sesion, domain: 'localhost', path: '/' },
            ]);
          return ctx;
        });
    const vigilar = (p) => {
      p.on('pageerror', (e) => fallos.push(`${clave}: ${e.message.slice(0, 200)}`));
    };
    const foto = async (p, nombre, objetivo, margen = 24) => {
      await p.addStyleTag({
        content:
          'header, .pd-cabecera, [class*="cabecera"] { position: static !important; } *{scroll-behavior:auto !important}',
      });
      if (objetivo) {
        await objetivo.scrollIntoViewIfNeeded();
        await objetivo.evaluate((el, m) => {
          const y = el.getBoundingClientRect().top + window.scrollY - m;
          window.scrollTo(0, Math.max(0, y));
          const contenedores = [
            ...document.querySelectorAll('main, .armazon-contenido, [class*="contenido"]'),
          ];
          for (const c of contenedores) {
            const r = el.getBoundingClientRect();
            const rc = c.getBoundingClientRect();
            if (c.scrollHeight > c.clientHeight) c.scrollTop += r.top - rc.top - m;
          }
        }, margen);
      }
      await espera(700);
      const texto = await p.evaluate(() => document.body.innerText);
      const crudo = CRUDO.exec(texto);
      if (crudo) fallos.push(`${clave} ${nombre}: texto crudo en pantalla: ${crudo[0]}`);
      const png = join(SALIDA, `${nombre}-${clave}.png`);
      await p.screenshot({ path: png });
      console.log(`captura: ${nombre}-${clave}`);
    };
    let pagActual = null;
    const paso = async (nombre, fn) => {
      if (
        process.env.SOLO_PASOS &&
        !process.env.SOLO_PASOS.split(',').some((x) => nombre.startsWith(x))
      )
        return;
      try {
        await fn();
      } catch (e) {
        fallos.push(`${clave} ${nombre}: ${String(e).slice(0, 300)}`);
        await pagActual
          ?.screenshot({ path: join(SALIDA, `FALLO-${nombre}-${clave}.png`) })
          .catch(() => {});
        console.error(`FALLÓ ${clave} ${nombre}: ${String(e).slice(0, 300)}`);
      }
    };

    // El dueño ya tiene su cuenta de Divoox de siempre (Gerencia, 22 dic 2026: entra con ella, sin clave
    // nueva): la cuenta existe ANTES de abrir la invitación, y la página le pide «Entrar».
    const claveDueno = `Manual-${randomBytes(5).toString('hex')}`;
    let dueno = await pedir('POST', '/datos/cuentas/registro', {
      nombre: T.dueno.nombre,
      correo: T.dueno.correo,
      clave: claveDueno,
      rol: 'cliente',
      idioma: T.idioma,
    }).catch(() => null);
    if (!dueno) {
      await sql(
        `UPDATE usuarios SET clave_hash = (SELECT clave_hash FROM usuarios WHERE correo = '${DATOS.correoEquipo}') WHERE correo = '${T.dueno.correo}'`,
      );
      dueno = await pedir('POST', '/datos/cuentas/entrar', {
        correo: T.dueno.correo,
        clave: DATOS.clave,
      });
    }
    // 01 · La página que abre el dueño desde su correo: entrar con su cuenta y aceptar la empresa.
    const sinSesion = await contexto(null);
    const d = await sinSesion.newPage();
    vigilar(d);
    await paso('01-invitacion', async () => {
      await d.goto(`${PANEL}/panel/business/owner/${enlace}`);
      await d.locator('input[type="email"]').first().waitFor({ timeout: 30_000 });
      await foto(d, '01-invitacion');
    });
    await sinSesion.close();

    const token = dueno.token;
    await pedir('POST', `${FLEX}/invitacion-dueno/${enlace}/aceptar`, {}, token).catch((e) => {
      if (!/409|404|410/.test(String(e))) throw e;
    });
    const E = `${FLEX}/empresas/${empresa.id}`;
    const centros = (await pedir('GET', `${E}/centros`, undefined, token)).centros;
    const centro = centros[0];

    // Datos de ejemplo: una importación por CSV (por la API, como la hace el panel).
    const filas = T.destinatarios.map(
      ([n, tel, dir], i) =>
        `SC-2026-${String(i + 1).padStart(4, '0')},${n},"${dir}",${tel},1,450,${T.producto}`,
    );
    const csv = [
      'referencia,destinatario,direccion,telefono,paquetes,peso_g,descripcion',
      ...filas,
    ].join('\n');
    const imps = (await pedir('GET', `${E}/importaciones`, undefined, token)).importaciones;
    let imp = imps.find((x) => x.estado === 'terminada');
    if (!imp) {
      const pre = await pedir(
        'POST',
        `${E}/importaciones/previsualizar`,
        { csv, nombreArchivo: 'contenedor-0112.csv', centroId: centro.id },
        token,
      );
      const impId = pre.importacion?.id ?? pre.id;
      await pedir('POST', `${E}/importaciones/${impId}/confirmar`, {}, token);
      for (let i = 0; i < 30; i++) {
        imp = (await pedir('GET', `${E}/importaciones/${impId}`, undefined, token)).importacion;
        if (imp?.estado === 'terminada') break;
        await espera(1000);
      }
    }
    const paquetes = (await pedir('GET', `${E}/paquetes`, undefined, token)).paquetes ?? [];

    const ctx = await contexto(token);
    const p = await ctx.newPage();
    pagActual = p;
    vigilar(p);
    const ir = async (ruta, esperar) => {
      await p.goto(`${PANEL}/panel/business/${empresa.id}${ruta}`);
      await (esperar ?? p.locator('main')).first().waitFor({ timeout: 30_000 });
      await espera(900);
    };

    await paso('02-inicio', async () => {
      await ir('', p.getByText(T.empresa.nombre));
      await foto(p, '02-inicio');
    });
    await paso('03-perfil', async () => {
      await ir('/profile', p.locator('form, input').first());
      await foto(p, '03-perfil');
    });
    await paso('04-centros', async () => {
      await ir('/hubs', p.getByText(T.centro.nombre));
      await foto(p, '04-centros');
    });
    await paso('05-nuevo-envio', async () => {
      await ir('/shipments/new', p.locator('input').first());
      const casillas = p.locator('main input:visible');
      const [n, tel, dir] = T.nuevo;
      const porEtiqueta = async (re, valor) => {
        const c = p.getByLabel(re).first();
        if (await c.count()) await c.fill(valor).catch(() => {});
      };
      await porEtiqueta(/referencia|reference/i, 'SC-2026-0007');
      await porEtiqueta(
        /^(nombre|destinatario|recipient)|nombre de quien recibe|recipient name/i,
        n,
      );
      if (tel) await porEtiqueta(/tel[eé]fono|phone/i, tel);
      await porEtiqueta(/direcci[oó]n|address/i, dir);
      await porEtiqueta(/descripci[oó]n|description/i, T.producto);
      void casillas;
      await foto(p, '05-nuevo-envio');
    });
    await paso('06-importar', async () => {
      await ir('/import', p.locator('#flex-csv'));
      const archivo = join(SALIDA, `contenedor-0112-${clave}.csv`);
      writeFileSync(archivo, csv);
      await p.locator('#flex-csv').setInputFiles(archivo);
      await espera(600);
      const centroSel = p.locator('#flex-csv-centro');
      if (await centroSel.count()) await centroSel.selectOption({ index: 1 }).catch(() => {});
      await p.getByRole('button', { name: /previsualizar|preview/i }).click();
      await p
        .getByText(/V[aá]lidas|Valid/)
        .first()
        .waitFor({ timeout: 20_000 });
      await foto(p, '06-importar', p.locator('h1').first());
    });
    await paso('07-foto-producto', async () => {
      const paq = paquetes[0];
      await ir(`/packages/${paq.id}`, p.getByTestId('foto-producto'));
      const jpg = join(SALIDA, 'producto.jpg');
      const muestra = await navegador.newPage({ viewport: { width: 600, height: 600 } });
      await muestra.setContent(
        '<body style="margin:0;display:grid;place-items:center;height:100vh;background:#f2f2f2"><div style="width:260px;height:470px;border-radius:44px;background:#1f4d69;box-shadow:0 20px 40px #0003;position:relative"><div style="position:absolute;top:26px;left:26px;width:70px;height:70px;border-radius:20px;background:#0d2a3b"></div></div></body>',
      );
      await muestra.screenshot({ path: jpg, type: 'jpeg', quality: 85 });
      await muestra.close();
      const zona = p.getByTestId('foto-producto');
      await zona.locator('input[type="file"]').first().setInputFiles(jpg);
      await espera(500);
      const subir = zona.getByRole('button', { name: /subir|upload/i });
      if ((await subir.count()) && (await subir.isEnabled())) await subir.click();
      await zona
        .getByText(/foto guardada|photo saved/i)
        .waitFor({ timeout: 15_000 })
        .catch(() => fallos.push(`${clave}: no salió «foto guardada»`));
      await foto(p, '07-foto-producto', zona);
    });
    await paso('08-etiquetas', async () => {
      await ir(`/labels?importacion=${imp.id}`, p.getByTestId('pdf-termico'));
      await foto(p, '08-etiquetas');
      const [descarga] = await Promise.all([
        p.waitForEvent('download', { timeout: 30_000 }),
        p.getByTestId('pdf-termico').click(),
      ]);
      const pdf = join(SALIDA, `etiquetas-${clave}.pdf`);
      await descarga.saveAs(pdf);
      execFileSync('pdftoppm', [
        '-png',
        '-r',
        '220',
        '-f',
        '1',
        '-l',
        '1',
        pdf,
        join(SALIDA, `09-etiqueta-${clave}`),
      ]);
    });

    // Manifiesto de la carga que llega al centro, con los paquetes de la importación.
    const ms = (await pedir('GET', `${E}/manifiestos`, undefined, token)).manifiestos ?? [];
    let m = ms.find((x) => x.nombre === T.manifiesto);
    if (!m) {
      m = (
        await pedir(
          'POST',
          `${E}/manifiestos`,
          {
            nombre: T.manifiesto,
            tipo: 'origen',
            centroDestinoId: centro.id,
            referenciaCarga: T.contenedor,
            transportista: '',
            bultos: 6,
          },
          token,
        )
      ).manifiesto;
      await pedir(
        'POST',
        `${E}/manifiestos/${m.id}/paquetes`,
        { importacionId: imp.id, bulto: 'S-01' },
        token,
      );
    }
    await paso('10-manifiesto', async () => {
      await ir(`/manifests/${m.id}`, p.getByTestId('detalle-manifiesto'));
      await foto(p, '10-manifiesto');
    });
    await paso('11-etapas', async () => {
      await ir(`/manifests/${m.id}`, p.getByTestId('detalle-manifiesto'));
      const titulo = p
        .getByRole('heading', { name: /etapas internacionales|international stages/i })
        .first();
      await titulo.waitFor({ timeout: 15_000 });
      const seccion = titulo.locator('xpath=ancestor::*[self::section or self::div][1]');
      const sel = seccion.locator('select').first();
      if (await sel.count()) await sel.selectOption({ index: 1 }).catch(() => {});
      const ciudad = p.getByLabel(/^(ciudad \(opcional\)|city \(optional\))$/i).first();
      if (await ciudad.count()) await ciudad.fill(T.ciudadOrigen).catch(() => {});
      const marcar = seccion.getByRole('button', { name: /marcar|mark/i }).first();
      await marcar.click();
      await seccion
        .getByText(/listo|done/i)
        .first()
        .waitFor({ timeout: 15_000 })
        .catch(() => fallos.push(`${clave}: no salió «listo» al marcar la etapa`));
      await foto(p, '11-etapas', titulo);
    });
    await paso('12-recibir', async () => {
      await pedir('POST', `${E}/manifiestos/${m.id}/enviar`, {}, token).catch(() => {});
      await ir(`/manifests/${m.id}`, p.locator('#man-escaneo'));
      const i = Number(process.env.INDICE_ESCANEO ?? 2);
      const codigo =
        paquetes[i]?.codigoEtiqueta ??
        paquetes[i]?.codigo_etiqueta ??
        paquetes[0].codigoSeguimiento;
      const casilla = p.locator('#man-escaneo');
      await casilla.fill(String(codigo));
      await casilla.press('Enter');
      await p.getByTestId('ultimo-escaneo').waitFor({ timeout: 15_000 });
      await foto(
        p,
        '12-recibir',
        p
          .getByRole('heading', { name: /recibir en el centro|receive at the hub|receive/i })
          .first(),
        90,
      );
    });
    await paso('13-ubicacion', async () => {
      await ir(`/manifests/${m.id}`, p.getByTestId('detalle-manifiesto'));
      const boton = p.getByRole('button', { name: /ubicaci[oó]n|location/i }).first();
      await foto(p, '13-ubicacion', boton, 260);
    });
    await paso('14-rutas', async () => {
      const envios = (await pedir('GET', `${E}/envios`, undefined, token)).envios ?? [];
      const rs = (await pedir('GET', `${E}/rutas`, undefined, token)).rutas ?? [];
      if (!rs.length)
        await pedir(
          'POST',
          `${E}/rutas`,
          { nombre: T.ruta, centroId: centro.id, envioIds: envios.slice(0, 5).map((x) => x.id) },
          token,
        );
      await ir('/routes', p.locator('main h1').first());
      await foto(p, '14-rutas');
    });
    await paso('15-ruta-detalle', async () => {
      const rs = (await pedir('GET', `${E}/rutas`, undefined, token)).rutas ?? [];
      await ir(`/operativas/${rs[0].id}`, p.locator('main h1').first());
      await foto(p, '15-ruta-detalle');
    });
    await ctx.close();
  }
} finally {
  await navegador?.close();
}
if (fallos.length) {
  console.error(`\n${fallos.length} avisos:\n${fallos.join('\n')}`);
  process.exitCode = 1;
}
console.log(`Capturas del manual en ${SALIDA}`);
