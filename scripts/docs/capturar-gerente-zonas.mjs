/* global document */
// C-GERENTE-DOS-ZONAS (8 dic 2026): las capturas de Docs del Gerente con varias zonas: el selector de
// zona arriba del panel y «Todas mis zonas» (el resumen de cada zona y la suma). Sacadas de la pantalla
// REAL del panel con datos neutros fijos (C-DOCS-SIN-DATOS-REALES): «Zona Norte» y «Zona Sur» en
// español, «North Zone» y «South Zone» en inglés, en dólares, sin ciudades ni personas reales. 375 px a 2x.
// Uso: node scripts/docs/capturar-gerente-zonas.mjs <url-del-panel> <carpeta-de-salida>
//   (url: un panel local de esta rama, un sitio de pruebas o una vista previa; nunca producción)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const [base, salida] = process.argv.slice(2);
if (!base || !salida) {
  console.error('Uso: node scripts/docs/capturar-gerente-zonas.mjs <url> <carpeta>');
  process.exit(2);
}
const host = new URL(base).host;
if (/(^|\.)divoox\.com$|^tumbite\.com$|^www\.tumbite\.com$/.test(host))
  throw new Error('Solo contra un panel local, un sitio de pruebas o una vista previa.');
// eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta de salida que da quien corre el guion
mkdirSync(salida, { recursive: true });

function datos(en) {
  const zonas = en
    ? [
        { id: 'ZN', nombre: 'North Zone' },
        { id: 'ZS', nombre: 'South Zone' },
      ]
    : [
        { id: 'ZN', nombre: 'Zona Norte' },
        { id: 'ZS', nombre: 'Zona Sur' },
      ];
  const me = {
    nombre: en ? 'Sample Manager' : 'Gerente Ejemplo',
    ciudad: zonas[0].nombre,
    servicioActivo: true,
    moneda: 'USD',
    pagaEn: 'USD',
    tasa: null,
    fondo: 35_000,
    fondoBajo: false,
    deuda: 12_400,
    pagadoHoy: 4_500,
    vendidoHoy: 6_000,
    topePago: 10_000,
    topeDia: 50_000,
    topeVenta: 10_000,
    ventaMinima: 100,
    topeDeuda: 50_000,
    pagosBloqueados: false,
    tienePin: true,
    pais: 'US',
    zona: 'ZN',
    zonas,
  };
  const contadores = (registrados, conectados, trabajando) => ({
    registrados,
    aprobados: registrados,
    listos: registrados,
    conectados,
    trabajando,
    directos: registrados,
    lesFalta: 0,
    solicitudes: 0,
    activos: conectados,
    carreras: 40,
  });
  const team = (zona) => ({
    esGerente: true,
    zona: {
      id: zona,
      nombre: zonas.find((z) => z.id === zona).nombre,
      pais: 'US',
      tituloOpcional: false,
      recibeConductores: true,
    },
    equipo: {
      codigo: zona === 'ZN' ? 'EJEMPLO01' : 'EJEMPLO02',
      contadores: zona === 'ZN' ? contadores(18, 7, 3) : contadores(11, 4, 2),
      personas: [],
    },
  });
  const retiros = (zona) => ({
    horas: 24,
    tasa: null,
    retiros: Array.from({ length: zona === 'ZN' ? 2 : 1 }, (_, i) => ({
      id: `r${zona}${i}`,
      estado: 'pendiente',
    })),
    caja: { enMano: 8_500, enRevision: 0 },
  });
  return { me, team, retiros };
}

const navegador = await chromium.launch();
for (const idioma of ['es', 'en']) {
  const en = idioma === 'en';
  const d = datos(en);
  const ruta = en ? '/manager' : '/es/gerente';
  const ctx = await navegador.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    locale: en ? 'en-US' : 'es-VE',
  });
  const pagina = await ctx.newPage();
  await pagina.route(
    (u) => u.pathname.startsWith('/datos/'),
    async (r) => {
      const u = new URL(r.request().url());
      const zona = r.request().headers()['x-divoox-zona'] || 'ZN';
      const json = (cuerpo, status = 200) =>
        r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) });
      if (u.pathname === '/datos/agent/me') return json({ agente: d.me });
      if (u.pathname === '/datos/agent/team') return json(d.team(zona));
      if (u.pathname === '/datos/agent/withdrawals') return json(d.retiros(zona));
      if (u.pathname === '/datos/agent/promo')
        return json({ disponible: 0, moneda: 'USD', soloConductores: false, movimientos: [] });
      return json({});
    },
  );
  const foto = async (nombre) => {
    await pagina.waitForTimeout(400);
    await pagina.screenshot({ path: join(salida, `${nombre}-${idioma}.png`) });
    console.log(`listo: ${nombre}-${idioma}.png`);
  };
  await pagina.goto(`${base}${ruta}`, { waitUntil: 'networkidle' });
  await pagina.getByTestId('agente-selector-zona').waitFor();
  await foto('gerente-zonas-selector');
  await pagina.getByTestId('agente-selector-zona').locator('select').selectOption('todas');
  await pagina.getByTestId('agente-zonas-total').waitFor();
  await pagina.evaluate(() => document.activeElement?.blur());
  await foto('gerente-zonas-todas');
  await ctx.close();
}
await navegador.close();
