import { mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import type { Locator } from '@playwright/test';
import { expect, test } from './fixtures';
import { rutaSuperadmin } from './rutaSuperadmin';
import { sqlLocal } from './sqlLocal';

/**
 * C-CAMILA-AUDITOR (26 dic 2026) en el navegador, a 375 px y solo en la base local: la pestaña
 * «Auditor» del buzón de Camila en el superadmin. Asuntos inventados; el número de cada estado abre sus asuntos y
 * cada asunto abre su conversación. En español con Venezuela y en inglés con Estados Unidos.
 * Con CAPTURAS=1 guarda las de la ayuda interna en la carpeta privada (nunca en el repo):
 * camila-auditor-estados y camila-auditor-asuntos, en -es y -en.
 */
const RAIZ = join(__dirname, '..', '..');
const STAGING = Boolean(process.env.RECORRIDO_URL);
const DATOS = STAGING
  ? null
  : (JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8')) as {
      url: string;
      clave: string;
    });
test.skip(STAGING, 'solo en la base local');
const CAPTURAS = process.env.CAPTURAS === '1';
const PRIVADA = join(homedir(), 'Divoox-privado', 'ayuda-interna');
const ORIGINALES = join(PRIVADA, 'originales', 'camila');
const WEBP = join(PRIVADA, 'capturas');
if (CAPTURAS) {
  mkdirSync(ORIGINALES, { recursive: true });
  mkdirSync(WEBP, { recursive: true });
}
async function capturar(donde: Locator, nombre: string) {
  if (!CAPTURAS) return;
  const png = await donde.screenshot({ path: join(ORIGINALES, `${nombre}.png`) });
  await sharp(png)
    .webp({ quality: 86 })
    .toFile(join(WEBP, `${nombre}.webp`));
}

const TEXTOS = {
  es: {
    pais: 'VE',
    equipo: 'Soporte Divoox',
    pestana: 'Auditor',
    razon: 'Consta en su cuenta: antes estaba mal y después quedó bien',
    depende: 'Depende del equipo: 1',
    conversacion: 'Conversación',
  },
  en: {
    pais: 'US',
    equipo: 'Divoox Support',
    pestana: 'Auditor',
    razon: 'It is on their account: it was wrong before and right afterwards',
    depende: 'Up to the team: 1',
    conversacion: 'Conversation',
  },
} as const;

/** Estado, tema, razón y la señal que lo decide (clase, tabla y uso). */
const ASUNTOS = [
  ['resuelto_confirmado', 'conectarse', 'con_constancia', 'conexion', 'conexion_intentos', 'buena'],
  [
    'resuelto_confirmado',
    'saldo_recarga',
    'con_constancia',
    'recarga_aprobada',
    'recargas_pago_movil',
    'buena',
  ],
  [
    'resuelto_persona',
    'documentos_aprobacion',
    'con_constancia',
    'documento_aprobado',
    'auditoria_admin',
    'buena',
  ],
  ['pendiente', 'conectarse', 'plazo_corre', '', '', ''],
  ['sin_evidencia', 'como_funciona_info', 'tema_sin_senal', '', '', ''],
  [
    'fallido',
    'conectarse',
    'senal_contraria:equipo',
    'rechazo_conexion',
    'conexion_intentos',
    'contraria',
  ],
] as const;

for (const idioma of ['es', 'en'] as const) {
  test(`Camila · el auditor en el superadmin (${idioma})`, async ({ browser, request }) => {
    test.setTimeout(180_000);
    const T = TEXTOS[idioma];
    const id = `${Date.now().toString(36)}${idioma}`;
    const r = await request.post('/datos/cuentas/registro', {
      headers: { 'cf-connecting-ip': `10.98.${Math.floor(Math.random() * 250)}.7` },
      data: {
        nombre: T.equipo,
        correo: `camila.auditor.${id}@recorrido.test`,
        clave: DATOS!.clave,
        rol: 'cliente',
        idioma,
      },
    });
    expect(r.ok(), await r.text()).toBe(true);
    const admin = (await r.json()) as { token: string; usuario: { id: string } };
    const filas = ASUNTOS.map(([estado, tema, razon, clase, tabla, uso], i) => {
      const evidencia = clase
        ? `json_array(json_object('tema','${tema}','uso','${uso}','clase','${clase}','tabla','${tabla}','en',datetime('now','-${i + 1} days','+2 hours')))`
        : "'[]'";
      return `('rec-a-${i}-${id}', 'rec-p-${i}-${id}', 'whatsapp', '${tema}', '${tema}', '${estado}', '${razon}', ${evidencia}, ${clase ? 1 : 0}, '${estado === 'resuelto_persona' ? 'equipo' : 'camila'}', datetime('now', '-${i + 1} days'), datetime('now', '-${i + 1} days', '+1 hours'), datetime('now', '-${i + 1} days', '+1 hours'), 'rec-a-${i}-${id}', datetime('now', '-${i + 1} days'), 1)`;
    });
    // Una sola orden: cada una abre la base local desde cero y tarda.
    sqlLocal(
      [
        `UPDATE usuarios SET rol = 'admin' WHERE id = '${admin.usuario.id}'`,
        'DELETE FROM auditor_asuntos',
        `INSERT INTO camila_personas (id, nombre, pais, idioma, canal_ultimo) VALUES ${ASUNTOS.map((_, i) => `('rec-p-${i}-${id}', '${idioma === 'es' ? 'Conductor' : 'Driver'} ${i + 1}', '${T.pais}', '${idioma}', 'whatsapp')`).join(', ')}`,
        `INSERT INTO auditor_asuntos (id, persona_id, canal, tema, temas, estado, razon, evidencia, comprobable, contesto, inicio_en, fin_en, respuesta_en, ultimo_id, ultimo_en, reglas) VALUES ${filas.join(', ')}`,
      ].join('; '),
    );

    const ruta = await rutaSuperadmin(request, {
      authorization: `Bearer ${admin.token}`,
      'x-idioma': idioma,
    });
    const panel = await browser.newContext({ viewport: { width: 375, height: 812 } });
    await panel.addCookies([
      { name: 'tumbite_sesion', value: admin.token, domain: 'localhost', path: '/' },
    ]);
    await panel.addInitScript((idi) => localStorage.setItem('tumbite.idioma', idi), idioma);
    const sp = await panel.newPage();
    await sp.goto(`${DATOS!.url}/panel/${ruta ? `${ruta}/` : ''}camila?view=auditor`);
    const seccion = sp.getByTestId('camila-auditor');
    await expect(seccion).toBeVisible({ timeout: 30_000 });
    await expect(sp.getByRole('tab', { name: T.pestana })).toHaveAttribute('aria-selected', 'true');
    const confirmados = sp.getByTestId('camila-auditor-resuelto_confirmado');
    await expect(confirmados).toContainText('2');
    // Los tres números, juntos: tres con prueba, uno no resuelto y dos que no se pueden saber.
    await expect(sp.getByTestId('camila-auditor-numeros').getByRole('listitem')).toHaveText([
      /^3/,
      /^1/,
      /^2/,
    ]);
    await expect(sp.getByTestId('camila-auditor-numeros')).toContainText(T.depende);
    await capturar(seccion, `camila-auditor-estados-${idioma}`);
    await confirmados.click();
    const lista = sp.getByTestId('camila-auditor-lista');
    await expect(lista.getByRole('listitem')).toHaveCount(2, { timeout: 30_000 });
    await expect(lista.getByRole('listitem').first()).toContainText(T.razon);
    const sobra = await sp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sobra).toBeLessThanOrEqual(0);
    await capturar(lista, `camila-auditor-asuntos-${idioma}`);
    await lista.getByRole('listitem').first().getByRole('button').click();
    await expect(sp.getByRole('tab', { name: T.conversacion })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(sp.url()).toContain(`person=rec-p-0-${id}`);
    await panel.close();
  });
}
