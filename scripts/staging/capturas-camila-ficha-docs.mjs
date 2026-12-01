#!/usr/bin/env node
/* eslint-disable security/detect-non-literal-fs-filename -- guion de la Mac del equipo: carpetas fijas del propio guion */
// C-CAMILA-FORMULARIO (1 dic 2026): las capturas REALES de la guía de Docs «Completa tus datos con
// Camila», en el SITIO DE PRUEBAS. Un conductor de guion (correo .test, «… Ejemplo») abre Divoox
// Driver → Cuenta → Ayuda → «Habla con soporte», escribe «quiero completar mis datos» y contesta una
// pregunta a la vez (con su ciudad ya elegida: Driver la pide al entrar). En español con El Vigía y en inglés con Detroit (C-CAPTURAS-POR-IDIOMA).
// Deja tres capturas por idioma: la original en docs/capturas/camila, la WebP liviana (540 de ancho)
// en apps/panel/public/docs/ y una copia en la entrega.
// Uso: node scripts/staging/capturas-camila-ficha-docs.mjs
import { execFileSync } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { copyFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium, devices } from 'playwright';
import { sql, q } from '../aceptacion/base-pruebas.mjs';
import { pedirConReintento } from './pedirConReintento.mjs';

const URL = 'https://staging.tumbite.com';
const DOCS = join(process.cwd(), 'apps', 'panel', 'public', 'docs');
const ORIGINALES = join(process.cwd(), 'docs', 'capturas', 'camila');
const ENTREGA = join(homedir(), 'Documents', 'Entregas', 'Divoox', 'camila', 'docs');
mkdirSync(ENTREGA, { recursive: true });
mkdirSync(ORIGINALES, { recursive: true });
const vuelta = Date.now().toString(36);

const IDIOMAS = {
  es: {
    pais: 'VE',
    zona: 'VE-MER-ELVIGIA',
    nombre: 'Andrea Ejemplo',
    pide: 'Hola, quiero completar mis datos',
    gerente: 'Quiero ser Gerente de Zona',
    ayuda: 'Ayuda',
    enviar: 'Enviar',
    respuestas: [
      [/ciudad/i, 'El Vigía'],
      [/moto o carro/i, 'moto'],
      [/marca/i, 'Yamaha'],
      [/modelo/i, 'YBR 125'],
      [/color/i, 'Rojo'],
      [/año/i, '2021'],
      [/placa/i, () => `EJEMPL${String(randomInt(100)).padStart(2, '0')}`],
    ],
  },
  en: {
    pais: 'US',
    zona: 'US-MI-DETROIT',
    nombre: 'Andrea Example',
    pide: 'Hi, I want to complete my details',
    gerente: 'I want to become a Zone Manager',
    ayuda: 'Help',
    enviar: 'Send',
    respuestas: [
      [/city/i, 'Detroit'],
      [/motorcycle or car/i, 'car'],
      [/make/i, 'Toyota'],
      [/model/i, 'Corolla'],
      [/color/i, 'Gray'],
      [/year/i, '2020'],
      [/state issued/i, 'MI'],
      [/license plate/i, () => `EXAMPL${String(randomInt(100)).padStart(2, '0')}`],
    ],
  },
};

async function api(metodo, ruta, cuerpo, token, idioma) {
  const r = await pedirConReintento(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'x-idioma': idioma,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${JSON.stringify(d).slice(0, 200)}`);
  return d;
}

const navegador = await chromium.launch();
const hechas = [];
try {
  for (const [idioma, C] of Object.entries(IDIOMAS)) {
    const cuenta = await api(
      'POST',
      '/datos/cuentas/registro',
      {
        nombre: C.nombre,
        correo: `soporte.camila.docs.${idioma}.${vuelta}@recorrido.test`,
        clave: `Cd-${vuelta}-Prueba9`,
        rol: 'repartidor',
        idioma,
      },
      undefined,
      idioma,
    );
    const id = cuenta.usuario.id;
    await sql(
      `UPDATE usuarios SET es_prueba = 1, zona_id = ${q(C.zona)}, lugar_pais = ${q(C.pais)}, correo_confirmado_en = datetime('now') WHERE id = ${q(id)}`,
    );
    // Con su ciudad ya elegida (Driver la pide al entrar): Camila sigue con el vehículo.
    await sql(
      `INSERT INTO repartidores (usuario_id, zona_id) VALUES (${q(id)}, ${q(C.zona)}) ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id`,
    );
    await api('POST', '/datos/camila/permiso-ia', { acepto: true }, cuenta.token, idioma);

    const ctx = await navegador.newContext({ ...devices['Pixel 7'], baseURL: URL });
    await ctx.addInitScript(
      ([pase, idi, cuentaId]) => {
        localStorage.setItem('tumbite.idioma', idi);
        localStorage.setItem('tumbite.sesion', pase);
        localStorage.setItem(`divoox.permisos.${cuentaId}`, '1');
      },
      [cuenta.token, idioma, id],
    );
    const p = await ctx.newPage();
    await p.goto('/driver');
    // Lo que Driver puede mostrar antes del inicio, en cualquier orden: «Cómo revisamos tus
    // documentos» (se da el permiso, como lo da la persona) y «¿Dónde vives?» (se deja para después).
    const cuentaTab = p.getByTestId('pestana-cuenta');
    const ahoraNo = p.getByText(idioma === 'en' ? 'Not now' : 'Ahora no', { exact: true });
    const aceptar = p.getByText(/^(Aceptar y continuar|Accept and continue)$/);
    // La pestaña se ve aunque una hoja la tape: se sigue solo cuando no queda ninguna hoja encima.
    for (let i = 0, libre = 0; i < 40 && libre < 2; i++) {
      if (await aceptar.isVisible().catch(() => false)) {
        await p.getByRole('checkbox').first().click();
        await aceptar.click();
        libre = 0;
      } else if (await ahoraNo.isVisible().catch(() => false)) {
        await ahoraNo.click();
        libre = 0;
      } else if (await cuentaTab.isVisible().catch(() => false)) libre += 1;
      await p.waitForTimeout(1500);
    }
    await p
      .getByTestId('pestana-cuenta')
      .click({ timeout: 60_000 })
      .catch(async (e) => {
        await p.screenshot({ path: join(ENTREGA, `fallo-${idioma}.png`) });
        throw e;
      });
    await p.getByText(C.ayuda, { exact: true }).click();
    await p.getByTestId('ayuda-hablar').click();
    await p.getByTestId('chat-soporte-casilla').waitFor({ timeout: 30_000 });
    await p.waitForTimeout(1500);
    if (process.env.DEPURAR) await p.screenshot({ path: join(ENTREGA, `depurar-${idioma}.png`) });
    const decir = async (texto) => {
      const antes = await p.getByTestId('chat-mensaje-camila').count();
      await p.getByTestId('chat-soporte-casilla').fill(texto);
      await p.getByText(C.enviar, { exact: true }).click();
      await p.getByTestId('chat-mensaje-camila').nth(antes).waitFor({ timeout: 60_000 });
      await p.waitForTimeout(800);
      return (await p.getByTestId('chat-mensaje-camila').last().innerText()).trim();
    };
    const foto = async (nombre) => {
      // La original (para la lupa) en docs/capturas/camila; la de Docs, liviana, a 540 de ancho.
      const png = join(ORIGINALES, `${nombre}-${idioma}.png`);
      await p.screenshot({ path: png });
      copyFileSync(png, join(ENTREGA, `${nombre}-${idioma}.png`));
      execFileSync('cwebp', [
        '-quiet',
        '-q',
        '82',
        '-resize',
        '540',
        '0',
        png,
        '-o',
        join(DOCS, `${nombre}-${idioma}.webp`),
      ]);
      hechas.push(png);
    };
    let resp = await decir(C.pide);
    let n = 0;
    for (; n < 12 && !/Quedó guardado|Saved:/.test(resp); n++) {
      const foco = resp.split('\n').find((l) => /[¿?]/.test(l)) ?? resp;
      const par = C.respuestas.find(([re]) => re.test(foco));
      if (!par) throw new Error(`(${idioma}) no sé qué contestar a: ${resp}`);
      const valor = typeof par[1] === 'function' ? par[1]() : par[1];
      resp = await decir(valor);
      // A mitad: se ve que pregunta una cosa a la vez.
      if (n === 1) await foto('camila-ficha-una-pregunta');
    }
    if (!/Quedó guardado|Saved:/.test(resp)) throw new Error(`(${idioma}) no cerró: ${resp}`);
    await foto('camila-ficha-guardado');
    // La postulación a Gerente de Zona empieza igual: una pregunta a la vez.
    await decir(C.gerente);
    await foto('camila-ficha-gerente');
    await ctx.close();
  }
} finally {
  await navegador.close();
}
console.log(hechas.join('\n'));
