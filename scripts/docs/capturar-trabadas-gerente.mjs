// C-CUENTAS-TRABADAS-GERENTE (9 dic 2026): las capturas de Docs de la pestaña «Trabadas» del panel del
// Gerente de Zona, sacadas de la pantalla REAL del panel con datos neutros fijos: las respuestas del
// servidor se fijan aquí (C-DOCS-SIN-DATOS-REALES: nombres «Soporte …», códigos imposibles, ciudades de
// ejemplo). En español con ejemplos de habla hispana; en inglés, de Estados Unidos (C-CAPTURAS-POR-IDIOMA).
// Celular de 375 px a 2x; las livianas, a 540 de ancho en apps/panel/public/docs.
//   gerente-trabadas-lista-<es|en>     → la pestaña con su número y cada conductor con su motivo
//   gerente-trabadas-revisado-<es|en>  → «Volver a revisar»: salió de la lista y el número bajó
// Uso: node scripts/docs/capturar-trabadas-gerente.mjs <url-del-panel>
//   (url: el panel local de esta rama, un sitio de pruebas o una vista previa; nunca producción)
// Después: node scripts/docs/capturas-grandes.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const [base] = process.argv.slice(2);
if (!base) {
  console.error('Uso: node scripts/docs/capturar-trabadas-gerente.mjs <url-del-panel>');
  process.exit(2);
}
const host = new URL(base).host;
if (/(^|\.)divoox\.com$|^tumbite\.com$|^www\.tumbite\.com$/.test(host))
  throw new Error('Solo contra un panel local, un sitio de pruebas o una vista previa.');
const RAIZ = join(import.meta.dirname, '..', '..');
const ORIGINALES = join(RAIZ, 'docs', 'capturas', 'gerente');
const LIVIANAS = join(RAIZ, 'apps', 'panel', 'public', 'docs');
mkdirSync(ORIGINALES, { recursive: true });

/** Hace `h` horas, como lo guarda el servidor («AAAA-MM-DD HH:MM:SS» en UTC). */
const hace = (h) =>
  new Date(Date.now() - h * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');

function datos(en) {
  const zona = en ? 'US-EJEMPLO' : 'XX-EJEMPLO';
  const tel = (n) => (en ? `+1248555${1000 + n}` : `+58414555${1000 + n}`);
  const fila = (n, nombre, motivo, horas) => ({
    conductorId: `ejemplo-${n}`,
    nombre,
    codigo: `XX-EJE-00000${n}`,
    zonaId: zona,
    zona: en ? 'Sample City' : 'Ciudad Ejemplo',
    conectado: false,
    motivos: [{ motivo, desde: hace(horas), referencia: null }],
    desde: hace(horas),
    telefono: tel(n),
  });
  const cuentas = [
    fila(1, en ? 'Support Driver One' : 'Soporte Conductor Uno', 'sin_avisos', 5),
    fila(2, en ? 'Support Driver Two' : 'Soporte Conductor Dos', 'nunca_conectado', 30),
    fila(3, en ? 'Support Driver Three' : 'Soporte Conductor Tres', 'sin_conectarse', 100),
  ];
  return {
    cuentas,
    me: {
      nombre: en ? 'Sample Manager' : 'Gerente Ejemplo',
      ciudad: en ? 'Sample City' : 'Ciudad Ejemplo',
      servicioActivo: true,
      moneda: 'USD',
      pagaEn: 'USD',
      tasa: null,
      fondo: 35_000,
      fondoBajo: false,
      deuda: 0,
      pagadoHoy: 0,
      vendidoHoy: 0,
      topePago: 10_000,
      topeDia: 50_000,
      topeVenta: 10_000,
      ventaMinima: 100,
      topeDeuda: 50_000,
      pagosBloqueados: false,
      tienePin: true,
      pais: en ? 'US' : 'XX',
    },
    team: {
      esGerente: true,
      zona: {
        id: zona,
        nombre: en ? 'Sample City' : 'Ciudad Ejemplo',
        pais: en ? 'US' : 'XX',
        tituloOpcional: false,
        recibeConductores: true,
      },
      equipo: {
        codigo: 'EJEMPLO01',
        contadores: {
          registrados: 9,
          aprobados: 7,
          listos: 7,
          conectados: 3,
          trabajando: 1,
          directos: 9,
          lesFalta: 2,
          solicitudes: 0,
          activos: 4,
          carreras: 95,
        },
        personas: [],
      },
    },
  };
}

const navegador = await chromium.launch();
try {
  for (const idioma of ['es', 'en']) {
    const en = idioma === 'en';
    const d = datos(en);
    let cuentas = d.cuentas;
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
        const json = (cuerpo, status = 200) =>
          r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) });
        if (u.pathname === '/datos/agent/me') return json({ agente: d.me });
        if (u.pathname === '/datos/agent/promo')
          return json({ disponible: 0, moneda: 'USD', soloConductores: false, movimientos: [] });
        if (u.pathname === '/datos/agent/team') return json(d.team);
        if (u.pathname === '/datos/agent/withdrawals')
          return json({ horas: 72, tasa: null, retiros: [], caja: null });
        if (u.pathname === '/datos/agent/team/stuck') return json({ cuentas });
        if (u.pathname.endsWith('/check')) {
          cuentas = cuentas.filter((c) => !u.pathname.includes(`/stuck/${c.conductorId}/`));
          return json({ ok: true, motivos: [] });
        }
        return json({});
      },
    );
    const foto = async (nombre) => {
      await pagina.waitForTimeout(500);
      const png = join(ORIGINALES, `${nombre}-${idioma}.png`);
      await pagina.screenshot({ path: png });
      execFileSync('cwebp', [
        '-quiet',
        '-q',
        '82',
        '-resize',
        '540',
        '0',
        png,
        '-o',
        join(LIVIANAS, `${nombre}-${idioma}.webp`),
      ]);
      console.log(`listo: ${nombre}-${idioma}`);
    };
    await pagina.goto(`${base}${en ? '/manager' : '/es/gerente'}`, { waitUntil: 'networkidle' });
    await pagina
      .locator('.agente-pestanas')
      .getByRole('button', { name: en ? /Stuck/ : /Trabadas/ })
      .click();
    await pagina.getByTestId('gerente-trabada').first().waitFor({ timeout: 60_000 });
    await foto('gerente-trabadas-lista');
    await pagina
      .getByRole('button', { name: en ? 'Check again' : 'Volver a revisar' })
      .first()
      .click();
    await pagina.getByRole('status').waitFor();
    await foto('gerente-trabadas-revisado');
    await ctx.close();
  }
} finally {
  await navegador.close();
}
