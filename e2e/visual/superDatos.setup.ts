import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type APIRequestContext, expect, test as setup } from '@playwright/test';
import { sqlLocal, sqlLocalTexto } from '../recorrido/sqlLocal';
import { rutaSuperadmin } from '../recorrido/rutaSuperadmin';
import { DATOS_SUPER } from './datosSuper';

/**
 * C-CANDADO-VISUAL-PRIVADO: los datos de las pantallas del superadmin se arman UNA sola vez, antes que
 * cualquier otra prueba visual, con nombres y teléfonos fijos de ejemplo. Así las listas
 * (Verificaciones, Repartidores, Gerentes de Zona) traen siempre las mismas filas en el mismo orden.
 * Nada real: cuentas nuevas de @recorrido.test en el sitio local de la corrida.
 */
const RAIZ = join(__dirname, '..', '..');
const ZONA = 'US-FL-MIAMI';

const clave = () =>
  (JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8')) as { clave: string })
    .clave;

let ip = 0;
async function cuenta(
  request: APIRequestContext,
  rol: 'cliente' | 'repartidor',
  nombre: string,
  correo: string,
  telefono: string,
) {
  const r = await request.post('/datos/cuentas/registro', {
    headers: { 'cf-connecting-ip': `10.78.${Math.floor(++ip / 250)}.${ip % 250}` },
    data: { nombre, correo, clave: clave(), rol, idioma: 'es' },
  });
  expect(r.ok(), await r.text()).toBe(true);
  const d = (await r.json()) as { token: string; usuario: { id: string } };
  sqlLocalTexto(
    `UPDATE usuarios SET telefono = '${telefono}', fecha_nacimiento = '1990-04-12' WHERE id = '${d.usuario.id}'`,
  );
  return { token: d.token, id: d.usuario.id };
}

/** Una foto de ejemplo dibujada en el navegador (un documento o una cara), siempre la misma. */
async function foto(
  page: import('@playwright/test').Page,
  tipo: 'doc_frente' | 'selfie',
): Promise<Buffer> {
  await page.setViewportSize({ width: 480, height: 320 });
  await page.setContent(
    tipo === 'selfie'
      ? `<body style="margin:0;background:#d9dde3;display:grid;place-items:center;height:320px">
           <div style="width:150px;height:190px;border-radius:50%;background:#b98b6e"></div></body>`
      : `<body style="margin:0;background:#eef1f5;font:600 22px sans-serif">
           <div style="margin:24px;height:272px;border-radius:14px;background:#fff;border:2px solid #9aa3ad;display:flex;gap:18px;padding:18px;box-sizing:border-box">
           <div style="width:120px;height:150px;background:#c9ced6;border-radius:8px"></div>
           <div><div>DOCUMENTO DE EJEMPLO</div><div style="margin-top:14px;font-weight:400">EJEMPLO01</div></div></div></body>`,
  );
  return page.screenshot({ type: 'png' });
}

setup('arma los datos del superadmin', async ({ request, page }) => {
  setup.setTimeout(180_000);
  const admin = await cuenta(
    request,
    'cliente',
    'Soporte Divoox',
    'soporte.visual@recorrido.test',
    '+13055550100',
  );
  sqlLocalTexto(`UPDATE usuarios SET rol = 'admin' WHERE id = '${admin.id}'`);

  // Repartidores con su ciudad: tres ya aprobados y uno que espera en Verificaciones.
  const conductores = [
    ['Valeria Ríos', 'valeria.rios.visual@recorrido.test', '+13055550111'],
    ['Mateo Herrera', 'mateo.herrera.visual@recorrido.test', '+13055550112'],
    ['Lucía Torres', 'lucia.torres.visual@recorrido.test', '+13055550113'],
  ] as const;
  const ids: string[] = [];
  const tokens: string[] = [];
  for (const [nombre, correo, tel] of conductores) {
    const c = await cuenta(request, 'repartidor', nombre, correo, tel);
    const yo = { authorization: `Bearer ${c.token}` };
    expect(
      (await request.put('/datos/conductor/ciudad', { headers: yo, data: { zonaId: ZONA } })).ok(),
    ).toBe(true);
    ids.push(c.id);
    tokens.push(c.token);
  }
  // Mateo y Lucía: identidad aprobada, sin fotos (lista de Repartidores).
  for (const id of ids.slice(1))
    sqlLocalTexto(`INSERT INTO kyc (usuario_id, estado, doc_tipo, enviado_en, revisado_en)
      VALUES ('${id}', 'aprobado', 'licencia', '2026-11-20 15:00:00', '2026-11-21 15:00:00')
      ON CONFLICT(usuario_id) DO UPDATE SET estado = 'aprobado', enviado_en = excluded.enviado_en, revisado_en = excluded.revisado_en`);

  // Valeria: sube su documento y su cara de verdad (las fotos de la ficha) y queda en revisión.
  const valeria = { authorization: `Bearer ${tokens[0]}` };
  for (const tipo of ['doc_frente', 'selfie'] as const) {
    const r = await request.post(`/datos/kyc/foto/${tipo}`, {
      headers: { ...valeria, 'content-type': 'image/png' },
      data: await foto(page, tipo),
    });
    expect(r.ok(), await r.text()).toBe(true);
  }
  sqlLocalTexto(
    `UPDATE kyc SET estado = 'pendiente', doc_tipo = 'licencia', enviado_en = '2026-11-30 14:00:00' WHERE usuario_id = '${ids[0]}'`,
  );

  // Mateo es el Gerente de Zona de Miami.
  const equipo = { authorization: `Bearer ${admin.token}` };
  const g = await request.post('/datos/admin/gerentes-zona', {
    headers: equipo,
    data: { usuarioId: ids[1], zonaId: ZONA },
  });
  expect(g.ok(), await g.text()).toBe(true);
  // Su código nace al azar y cambia el largo del enlace (y el alto de la tarjeta): se fija uno.
  sqlLocalTexto(`UPDATE equipos SET codigo = 'EQUIPO01' WHERE lider_id = '${ids[1]}'`);

  // C-ALARMA-INSISTENTE y C-CAMILA-DATO-SUELTO (1 dic 2026): Lucía le escribe a Camila sin permiso de
  // IA (su caso queda para el equipo) y después contesta solo con su número. Su celular está verificado
  // y su correo no: la conversación de Soporte muestra el chulito verde y la marca gris.
  sqlLocalTexto(
    `UPDATE usuarios SET telefono_verificado_en = '2026-11-20 15:00:00', correo_confirmado_en = NULL WHERE id = '${ids[2]}'`,
  );
  // El correo del registro salió hace días: la respuesta de Camila no dice «hace unos minutos» (el
  // candado tapa todo «hace …», y la respuesta quedaría oculta).
  sqlLocalTexto(
    `UPDATE confirmaciones SET creada_en = '2026-11-20 15:00:00' WHERE usuario_id = '${ids[2]}'`,
  );
  const lucia = { authorization: `Bearer ${tokens[2]}` };
  for (const texto of ['Hola, necesito ayuda con mi cuenta', '+1 305 555 0113']) {
    const r = await request.post('/datos/camila/mensaje', {
      headers: lucia,
      data: { texto, canal: 'app' },
    });
    expect(r.ok(), await r.text()).toBe(true);
  }
  const [conversacion] = sqlLocal(
    `SELECT id FROM camila_personas WHERE usuario_id = '${ids[2]}' LIMIT 1`,
  );

  // C-TICKET-CUENTA y C-TICKET-ESPERA (2 dic 2026): Sofía se anotó en la lista de espera de una
  // ciudad sin servicio y creó su cuenta de cliente cinco minutos después. Su ticket muestra la cuenta
  // que coincide, la nota «Ya creó su cuenta el …» y la etiqueta de la lista de espera.
  const sofia = await cuenta(
    request,
    'cliente',
    'Sofía Méndez',
    'sofia.mendez.visual@recorrido.test',
    '+13055550114',
  );
  sqlLocalTexto(
    `UPDATE usuarios SET creado_en = '2026-11-28 15:05:00', telefono_verificado_en = '2026-11-28 15:06:00' WHERE id = '${sofia.id}'`,
  );
  sqlLocalTexto(`INSERT INTO tickets (id, codigo, tipo, estado, nombre, correo, ciudad, idioma, asunto, creado_en, actualizado_en)
    VALUES ('ticket-visual-espera', 'codigo-visual-espera-000000000000000000000', 'espera_comensal', 'abierto',
      'Sofía Méndez', 'sofia.mendez.visual@recorrido.test', 'Ciudad Ejemplo', 'es',
      'Lista de espera en Ciudad Ejemplo', '2026-11-28 15:00:00', '2026-11-28 15:00:00')`);
  sqlLocalTexto(`INSERT INTO ticket_mensajes (id, ticket_id, autor, texto, creado_en)
    VALUES ('tm-visual-espera', 'ticket-visual-espera', 'persona',
      'Se anotó para pedir comida en Ciudad Ejemplo.', '2026-11-28 15:00:00')`);

  const ruta = await rutaSuperadmin(request, equipo);
  expect(ruta).toBeTruthy();
  writeFileSync(
    DATOS_SUPER,
    JSON.stringify({
      token: admin.token,
      ruta,
      verificar: ids[0],
      repartidor: ids[2],
      conversacion: String(conversacion?.id ?? ''),
    }),
  );
});
