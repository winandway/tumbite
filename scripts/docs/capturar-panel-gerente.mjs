/* global document, window */
// C-PANEL-GERENTE (7 dic 2026): las capturas de Docs y de la guía de entrega del panel del Gerente de
// Zona («En vivo», «Mi equipo», «Registrar conductor», la entrada y «¿Olvidaste tu PIN?»), sacadas de
// la pantalla REAL del panel con datos neutros fijos: la respuesta del servidor se fija aquí, sin
// nombres de ciudades reales ni personas reales (C-DOCS-SIN-DATOS-REALES). 375 px a 2x.
// Uso: node scripts/docs/capturar-panel-gerente.mjs <url-del-panel> <carpeta-de-salida>
//   (url: un panel local de esta rama, un sitio de pruebas o una vista previa; nunca producción)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

// Con «vehiculo-sin-fotos» de tercer argumento toma SOLO la lista «Vehículo sin fotos» de «Mi equipo»
// (C-VEHICULO-SIN-FOTOS): las demás capturas no cambian.
const [base, salida, solo] = process.argv.slice(2);
if (!base || !salida) {
  console.error('Uso: node scripts/docs/capturar-panel-gerente.mjs <url> <carpeta>');
  process.exit(2);
}
const host = new URL(base).host;
if (/(^|\.)divoox\.com$|^tumbite\.com$|^www\.tumbite\.com$/.test(host))
  throw new Error('Solo contra un panel local, un sitio de pruebas o una vista previa.');
// eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta de salida que da quien corre el guion
mkdirSync(salida, { recursive: true });

const persona = (id, nombre, extra) => ({
  id,
  nombre,
  telefono: null,
  estado: 'miembro',
  desde: '2026-12-01 10:00:00',
  aprobado: true,
  conectado: false,
  trabajando: false,
  directo: true,
  puede: true,
  enEspera: false,
  faltan: [],
  hechos: 6,
  total: 6,
  carreras: 0,
  activo: false,
  vistoEn: null,
  ubicacion: null,
  vehiculo: null,
  ...extra,
});

/** C-VEHICULO-SIN-FOTOS: dos conductores de ejemplo con el vehículo guardado y sin su foto. */
function sinFotos(en) {
  const hace = (h) =>
    new Date(Date.now() - h * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');
  const fila = (n, nombre, tipo, horas) => ({
    conductorId: `ejemplo-${n}`,
    nombre,
    telefono: en ? `+1248555010${n}` : `+58414555010${n}`,
    zonaId: 'XX-EJEMPLO',
    ciudad: en ? 'North Zone' : 'Zona Norte',
    tipo,
    desde: hace(horas),
    identidad: 'aprobado',
    conApp: n === 1,
    ultimoMensajeEn: null,
  });
  return [
    fila(1, en ? 'Daniel Sample' : 'Daniel Ejemplo', 'moto', 70),
    fila(2, en ? 'Laura Sample' : 'Laura Ejemplo', 'carro', 30),
  ];
}

function datos(en) {
  const tel = (n) => (en ? `+1248555${String(1000 + n)}` : `+58414555${String(1000 + n)}`);
  const moto = (placa, marca = en ? 'Sample Moto' : 'Moto Ejemplo', modelo = '150') => ({
    tipo: 'moto',
    placa,
    marca,
    modelo,
  });
  const personas = [
    persona('p1', 'Andrés Ejemplo', {
      telefono: tel(1),
      conectado: true,
      trabajando: true,
      carreras: 41,
      activo: true,
      vehiculo: moto('EJ1A23'),
    }),
    persona('p2', en ? 'Brenda Sample' : 'Brenda Muestra', {
      telefono: tel(2),
      conectado: true,
      carreras: 27,
      activo: true,
      vehiculo: moto('EJ2B34'),
    }),
    persona('p3', en ? 'Carlos Sample' : 'Carlos Ejemplo', {
      telefono: tel(3),
      conectado: true,
      carreras: 18,
      activo: true,
      vehiculo: {
        tipo: 'carro',
        placa: 'EJ3C45',
        marca: en ? 'Sample Car' : 'Carro Ejemplo',
        modelo: 'Sedán',
      },
    }),
    persona('p4', en ? 'Diana Sample' : 'Diana Muestra', {
      telefono: tel(4),
      carreras: 9,
      activo: true,
      vehiculo: moto('EJ4D56'),
    }),
    persona('p5', en ? 'Eduardo Sample' : 'Eduardo Ejemplo', {
      telefono: tel(5),
      puede: false,
      aprobado: false,
      hechos: 4,
      faltan: [{ clave: 'saldo', quien: 'conductor', falta: 'sin_saldo' }],
      vehiculo: moto('EJ5E67'),
    }),
    persona('p6', en ? 'Fabiola Sample' : 'Fabiola Muestra', {
      telefono: tel(6),
      puede: false,
      aprobado: false,
      hechos: 3,
      faltan: [{ clave: 'identidad', quien: 'equipo' }],
      vehiculo: moto('EJ6F78'),
    }),
  ];
  return {
    verif: {
      conductor: { id: 'p6', nombre: en ? 'Fabiola Sample' : 'Fabiola Muestra' },
      identidad: 'pedido_de_nuevo',
      motivo: null,
      vehiculo: {
        estado: 'en_revision',
        tipo: 'moto',
        descripcion: `${en ? 'Sample Moto' : 'Moto Ejemplo'} · 150 · EJ6F78`,
      },
      tiene: {
        doc_frente: true,
        doc_reverso: true,
        cara: true,
        moto_frente: true,
        moto_placa: true,
        registro: true,
      },
      pedidos: [
        {
          clave: 'cara',
          motivo: en ? 'it was blurry' : 'salió borrosa',
          venceEn: '2026-12-14 00:00:00',
        },
      ],
    },
    me: {
      nombre: en ? 'Sample Manager' : 'Gerente Ejemplo',
      ciudad: en ? 'Sample City' : 'Ciudad Ejemplo',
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
    },
    promo: { disponible: 5_000, moneda: 'USD', soloConductores: false, movimientos: [] },
    team: {
      esGerente: true,
      zona: {
        id: 'ZONA-EJEMPLO',
        nombre: en ? 'Sample City' : 'Ciudad Ejemplo',
        pais: 'US',
        tituloOpcional: false,
        recibeConductores: true,
      },
      equipo: {
        codigo: 'EJEMPLO01',
        contadores: {
          registrados: 6,
          aprobados: 4,
          listos: 4,
          conectados: 3,
          trabajando: 1,
          directos: 6,
          lesFalta: 2,
          solicitudes: 0,
          activos: 4,
          carreras: 95,
        },
        personas,
      },
    },
    alta: {
      id: 'nuevo',
      codigo: 'EJEMPLO07',
      luz: {
        puede: false,
        faltan: [
          { clave: 'identidad', quien: 'equipo' },
          { clave: 'vehiculo', quien: 'equipo' },
        ],
      },
      aviso: {
        whatsappEnviado: false,
        telefono: en ? '12485551007' : '584145551007',
        texto: en
          ? 'Hi Gabriel 👋 You are now registered on Divoox Driver and you are on my team.\n\n1. Install Divoox Driver from Google Play.\n2. Tap «Sign in with my phone» and enter your phone number.\n3. Type the code we send you on WhatsApp.\n\nThe Divoox team reviews your details and lets you know on WhatsApp as soon as your account is active. Then swipe to go online.'
          : 'Hola Gabriel 👋 Ya quedaste registrado en Divoox Driver y estás en mi equipo.\n\n1. Instala Divoox Driver desde Google Play.\n2. Toca «Entrar con mi celular» y escribe tu número.\n3. Escribe el código que te llega por WhatsApp.\n\nEl equipo de Divoox revisa tus datos y te avisa por WhatsApp apenas tu cuenta quede activa. Después desliza para conectarte.',
      },
    },
  };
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
  let dentro = false;
  await pagina.route(
    (u) => u.pathname.startsWith('/datos/'),
    async (r) => {
      const u = new URL(r.request().url());
      const json = (cuerpo, status = 200) =>
        r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) });
      if (u.pathname === '/datos/agent/me')
        return dentro ? json({ agente: d.me }) : json({ error: 'Tu sesión terminó.' }, 401);
      if (u.pathname === '/datos/agent/promo') return json(d.promo);
      if (u.pathname === '/datos/agent/team') return json(d.team);
      if (u.pathname === '/datos/agent/team/disconnections') return json({ eventos: [] });
      if (u.pathname === '/datos/agent/team/stuck') return json({ cuentas: [] });
      if (u.pathname === '/datos/agent/team/no-photos')
        return json({ conductores: solo === 'vehiculo-sin-fotos' ? sinFotos(en) : [] });
      if (u.pathname === '/datos/agent/cities') return json({ ciudades: [] });
      if (u.pathname === '/datos/agent/withdrawals') return json({ retiros: [] });
      if (u.pathname.endsWith('/verification')) return json(d.verif);
      if (u.pathname === '/datos/agent/login/phone')
        return json({ paso: 'codigo', canal: 'whatsapp', pidePin: true });
      if (u.pathname === '/datos/agent/drivers/register') return json(d.alta, 201);
      // Lo que el panel pide hoy además de lo de arriba: vacío, con la forma que espera.
      if (u.pathname === '/datos/agent/zone-tasks')
        return json({
          zona: null,
          plazoHoras: 24,
          tareas: [],
          reporte: null,
          contactoPanico: null,
          miNumeroFinal: '',
        });
      if (u.pathname === '/datos/agent/panic/alerts')
        return json({
          tienePermiso: false,
          activo: false,
          correo: null,
          celular: false,
          zonaCubierta: true,
          equipo: [],
          panicos: null,
        });
      if (u.pathname === '/datos/agent/recharges') return json({ pendientes: [], atendidas: [] });
      if (u.pathname === '/datos/agent/oferta')
        return json({ esperando: [], avisos24h: 0, conectados24h: 0, resumen: null });
      return json({});
    },
  );
  const foto = async (nombre, completa = false) => {
    if (solo) return;
    await pagina.waitForTimeout(400);
    await pagina.screenshot({ path: join(salida, `${nombre}-${idioma}.png`), fullPage: completa });
    console.log(`listo: ${nombre}-${idioma}.png`);
  };

  // 1. Entrar con el celular.
  await pagina.goto(`${base}${ruta}`, { waitUntil: 'networkidle' });
  await pagina
    .getByRole('textbox')
    .first()
    .fill(en ? '(248) 555-1000' : '0414 555 1000');
  await foto('gerente-entrar');
  // 2. El código y el PIN, con «¿Olvidaste tu PIN?».
  await pagina
    .getByRole('button', { name: en ? /code/i : /código/i })
    .first()
    .click();
  await pagina.getByTestId('agente-codigo').waitFor();
  await pagina.locator('#agente-codigo-entrada').fill('482913');
  await pagina.getByTestId('agente-pin-entrada').fill('7351');
  await foto('gerente-codigo-pin');
  // 3. El inicio con «En vivo».
  dentro = true;
  await pagina.goto(`${base}${ruta}`, { waitUntil: 'networkidle' });
  await pagina.getByTestId('gerente-en-vivo').waitFor();
  await pagina.evaluate(() => {
    const el = document.querySelector('[data-testid="agente-cabecera"]');
    if (el) el.scrollIntoView();
  });
  await foto('gerente-en-vivo');
  await foto('gerente-inicio-completo', true);
  // 4. «Mi equipo».
  await pagina.getByTestId('gerente-ver-equipo').click();
  await pagina.getByTestId('gerente-equipo').waitFor();
  if (solo === 'vehiculo-sin-fotos') {
    const lista = pagina.getByTestId('vehiculos-sin-fotos');
    await lista.getByTestId('vehiculo-sin-fotos').first().waitFor();
    await lista.scrollIntoViewIfNeeded();
    await pagina.waitForTimeout(400);
    await lista.screenshot({ path: join(salida, `gerente-vehiculo-sin-fotos-${idioma}.png`) });
    console.log(`listo: gerente-vehiculo-sin-fotos-${idioma}.png`);
    await ctx.close();
    continue;
  }
  await foto('gerente-mi-equipo');
  await foto('gerente-mi-equipo-completo', true);
  // 4b. La verificación de una persona (C-GERENTE-COMPLETA-VERIFICACION).
  await pagina.getByTestId('gerente-ver-verificacion').last().click();
  await pagina.getByTestId('gerente-verificacion').waitFor();
  await pagina.evaluate(() => window.scrollTo(0, 0));
  await foto('gerente-verificacion');
  await pagina.getByRole('button', { name: en ? 'Back' : 'Volver' }).click();
  // 5. Registrar conductor.
  await pagina.getByRole('button', { name: en ? 'Home' : 'Inicio' }).click();
  await pagina.getByTestId('gerente-ir-registrar').click();
  const forma = pagina.getByTestId('gerente-registrar');
  await forma.waitFor();
  const llenar = async (nombre, valor) => forma.locator(`input[name="${nombre}"]`).fill(valor);
  await llenar('nombre', en ? 'Gabriel Sample' : 'Gabriel Ejemplo');
  await llenar('telefono', en ? '(248) 555-1007' : '0414 555 1007');
  await llenar('fechaNacimiento', '1996-05-14');
  await llenar('cedula', en ? 'D123456789' : 'V12345678');
  await llenar('marca', en ? 'Sample Moto' : 'Moto Ejemplo');
  await llenar('modelo', '150');
  await llenar('color', en ? 'Red' : 'Rojo');
  await llenar('anio', '2023');
  await llenar('placa', 'EJ7G89');
  if (en) await llenar('placaEstado', 'MI').catch(() => undefined);
  await pagina.evaluate(() => {
    document.activeElement?.blur();
    window.scrollTo(0, 0);
  });
  await foto('gerente-registrar-datos');
  await forma.locator('fieldset').nth(2).scrollIntoViewIfNeeded();
  await foto('gerente-registrar-fotos');
  // 6. Lo que ve al terminar (la respuesta fija del servidor).
  await pagina.evaluate(() => {
    const f = document.querySelector('[data-testid="gerente-registrar"]');
    const casilla = f?.querySelector('input[type="checkbox"]');
    if (casilla && !casilla.checked) casilla.click();
    f?.querySelectorAll('button[type="submit"]').forEach((b) => b.removeAttribute('disabled'));
  });
  await forma.locator('button[type="submit"]').click();
  await pagina.getByTestId('gerente-registro-hecho').waitFor();
  await pagina.evaluate(() => window.scrollTo(0, 0));
  await foto('gerente-registro-hecho');
  await ctx.close();
}
await navegador.close();
