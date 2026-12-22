import { afterEach, describe, expect, it, vi } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { mundo } from '../pruebas/ayuda';
import { abrirCaracas } from '../pruebas/motoVe';
import { olvidarSegundoFactor } from '../segundoFactor';
import { olvidarErrorWhatsapp, olvidarNumeroComprobado } from '../whatsapp';
import { DOMINIO_CORREO_ALTA, textoAvisoAltaEquipo } from './altaEquipo';

/**
 * C-ALTA-EQUIPO y C-ENTRAR-CON-CELULAR (29 nov 2026, prueba piloto de Richard) — todos los países.
 * El equipo registra al conductor desde el panel y la cuenta queda aprobada (identidad y moto, con las
 * mismas piezas de Verificaciones). Después el conductor entra con su celular y un código por WhatsApp,
 * aunque nunca lo haya confirmado.
 */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const META = {
  WHATSAPP_ENCENDIDO: 'si',
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
  YAD_TOKEN: 'token-de-prueba-'.padEnd(40, 'x'),
};

afterEach(() => {
  vi.unstubAllGlobals();
  olvidarSegundoFactor();
  olvidarErrorWhatsapp();
  olvidarNumeroComprobado();
});

function simularMeta() {
  const salidas: { para: string; plantilla: string; textos: string[] }[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.includes('graph.facebook.com') && (init?.method ?? 'GET') === 'GET')
      return new Response(JSON.stringify({ verified_name: 'Divoox' }), { status: 200 });
    if (u.includes('graph.facebook.com')) {
      const b = JSON.parse(String(init?.body)) as {
        to: string;
        template: { name: string; components: { parameters: { text: string }[] }[] };
      };
      salidas.push({
        para: b.to,
        plantilla: b.template.name,
        textos: b.template.components.flatMap((c) => c.parameters.map((p) => p.text)),
      });
      return new Response(JSON.stringify({ messages: [{ id: `wamid.${salidas.length}` }] }), {
        status: 200,
      });
    }
    return new Response('{}', { status: 200 });
  });
  return salidas;
}

function forma(extra: Record<string, string | null> = {}) {
  const f = new FormData();
  const campos: Record<string, string> = {
    nombre: 'Carlos Ejemplo Pérez',
    telefono: '04241234567',
    zonaId: CCS.id,
    fechaNacimiento: '1995-04-12',
    cedula: 'V-20.123.456',
    marca: 'Motos Ejemplo',
    modelo: 'M150',
    color: 'Azul',
    anio: '2023',
    placa: 'AB1C23D',
    consentimiento: 'si',
  };
  for (const [k, v] of Object.entries({ ...campos, ...extra })) if (v != null) f.set(k, v);
  for (const foto of ['doc_frente', 'cara', 'moto_frente', 'moto_placa', 'registro'])
    if (extra[foto] !== null) f.set(foto, new Blob([JPEG], { type: 'image/jpeg' }), `${foto}.jpg`);
  return f;
}

async function escenario(env: Record<string, unknown> = {}) {
  const m = mundo(env, { host: 'staging.tumbite.com' });
  const e = {
    m,
    admin: await m.cuenta('admin', 'Soporte Divoox'),
    cliente: await m.cuenta('cliente', 'Pasajero Caracas'),
  };
  expect((await abrirCaracas(e)).estado).toBe(201);
  const alta = async (f: FormData, token = e.admin.token) => {
    const r = await e.m.crudo('/datos/admin/kyc/alta-conductor', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: f,
    });
    return { estado: r.status, datos: (await r.json()) as Record<string, any> };
  };
  return { ...e, alta };
}

describe('C-ALTA-EQUIPO: «Registrar conductor» desde el panel', () => {
  it('crea la cuenta con su identidad y su moto aprobadas, las fotos en las tablas de siempre', async () => {
    const s = await escenario();
    const r = await s.alta(forma());
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    const id = r.datos.id as string;
    const u = await s.m.DB.prepare(
      'SELECT rol, correo, telefono_canonico, alta_equipo_por, zona_id, fecha_nacimiento FROM usuarios WHERE id = ?',
    )
      .bind(id)
      .first<Record<string, string>>();
    expect(u).toMatchObject({
      rol: 'repartidor',
      telefono_canonico: '584241234567',
      alta_equipo_por: s.admin.id,
      zona_id: CCS.id,
      fecha_nacimiento: '1995-04-12',
    });
    expect(u?.correo).toBe(`584241234567@${DOMINIO_CORREO_ALTA}`);
    const k = await s.m.DB.prepare(
      'SELECT estado, revisado_por, doc_frente, selfie FROM kyc WHERE usuario_id = ?',
    )
      .bind(id)
      .first<Record<string, string>>();
    expect(k?.estado).toBe('aprobado');
    expect(k?.revisado_por).toBe(s.admin.id);
    expect(k?.doc_frente?.startsWith(`verificacion/${id}/doc_frente-`)).toBe(true);
    const ident = await s.m.DB.prepare(
      "SELECT estado FROM cumplimientos WHERE conductor_id = ? AND requisito = 'identidad'",
    )
      .bind(id)
      .first<{ estado: string }>();
    expect(ident?.estado).toBe('aprobado');
    const v = await s.m.DB.prepare(
      'SELECT id, estado, placa, marca, color, anio FROM vehiculos WHERE conductor_id = ?',
    )
      .bind(id)
      .first<Record<string, string | number>>();
    expect(v).toMatchObject({
      estado: 'aprobado',
      placa: 'AB1C23D',
      marca: 'Motos Ejemplo',
      anio: 2023,
    });
    const { results: docs } = await s.m.DB.prepare(
      'SELECT tipo, estado FROM vehiculo_documentos WHERE vehiculo_id = ? ORDER BY tipo',
    )
      .bind(v?.id)
      .all<{ tipo: string; estado: string }>();
    expect(docs.map((d) => d.tipo)).toEqual(['foto_frente', 'foto_placa', 'registro']);
    expect(docs.every((d) => d.estado === 'aprobado')).toBe(true);
    const cedula = await s.m.DB.prepare(
      'SELECT numero, estado FROM datos_documento WHERE usuario_id = ?',
    )
      .bind(id)
      .first<Record<string, string>>();
    expect(cedula).toEqual({ numero: 'V20123456', estado: 'confirmado' });
    const audit = await s.m.DB.prepare(
      "SELECT actor_id FROM auditoria_admin WHERE accion = 'conductor.alta_equipo' AND objeto = ?",
    )
      .bind(`usuario:${id}`)
      .first<{ actor_id: string }>();
    expect(audit?.actor_id).toBe(s.admin.id);
    // Lo que le falta (si algo) nunca es identidad ni vehículo: eso ya lo hizo el equipo.
    const faltan = (r.datos.luz.faltan as { clave: string }[]).map((f) => f.clave);
    for (const clave of ['identidad', 'documento', 'cara', 'vehiculo', 'vehiculo_aprobado'])
      expect(faltan).not.toContain(clave);
    expect(r.datos.aviso.texto).toContain('+58 424 123 4567');
  });

  it('sin la casilla del consentimiento no crea nada (422)', async () => {
    const s = await escenario();
    const r = await s.alta(forma({ consentimiento: null }));
    expect(r.estado).toBe(422);
    const n = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM usuarios WHERE telefono_canonico = '584241234567'",
    ).first<{ n: number }>();
    expect(Number(n?.n)).toBe(0);
  });

  it('sin una foto obligatoria no crea nada (422) y dice cuál falta', async () => {
    const s = await escenario();
    const r = await s.alta(forma({ moto_placa: null }));
    expect(r.estado).toBe(422);
    expect(r.datos.error).toContain('placa');
    const n = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM usuarios WHERE telefono_canonico = '584241234567'",
    ).first<{ n: number }>();
    expect(Number(n?.n)).toBe(0);
  });

  it('menor de la edad del país no crea nada (422)', async () => {
    const s = await escenario();
    const hoy = new Date();
    const joven = `${hoy.getUTCFullYear() - 16}-01-01`;
    const r = await s.alta(forma({ fechaNacimiento: joven }));
    expect(r.estado).toBe(422);
    expect(r.datos.campo).toBe('fechaNacimiento');
  });

  it('un celular que ya tiene cuenta: 409 con la cuenta que existe, nunca una repetida', async () => {
    const s = await escenario();
    expect((await s.alta(forma())).estado).toBe(201);
    const r = await s.alta(forma({ nombre: 'Otro Nombre Distinto', telefono: '+58 424-123-4567' }));
    expect(r.estado).toBe(409);
    expect(r.datos.codigo).toBe('telefono_con_cuenta');
    expect(r.datos.cuenta.nombre).toBe('Carlos Ejemplo Pérez');
  });

  it('un gerente de otra ciudad no puede registrar en esta (404) y nada se crea', async () => {
    const s = await escenario();
    const inv = await s.m.llamar(
      'POST',
      '/datos/admin/equipo/invitaciones',
      {
        correo: 'gerente-otra@ejemplo.com',
        nombre: 'Gerente Otra Ciudad',
        plantillas: ['verificador'],
        motivo: 'Gerente de zona de prueba',
        alcance: { zonas: ['US-MI-NOVI'] },
      },
      s.admin.token,
    );
    expect(inv.estado, JSON.stringify(inv.datos)).toBe(201);
    const a = await s.m.llamar('POST', '/datos/equipo-interno/invitacion/aceptar', {
      codigo: new URL(inv.datos.enlace).searchParams.get('code'),
      nombre: 'Gerente Otra Ciudad',
      clave: 'clave-segura-1',
    });
    expect(a.estado, JSON.stringify(a.datos)).toBe(201);
    const r = await s.alta(forma(), a.datos.token);
    expect(r.estado).toBe(404);
    const n = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM usuarios WHERE telefono_canonico = '584241234567'",
    ).first<{ n: number }>();
    expect(Number(n?.n)).toBe(0);
  });

  it('un conductor o un cliente no pueden usar la ruta (403)', async () => {
    const s = await escenario();
    const r = await s.alta(forma(), s.cliente.token);
    expect(r.estado).toBe(403);
  });

  it('el texto para mandarle por WhatsApp dice con qué entrar', () => {
    const t = textoAvisoAltaEquipo('Carlos Ejemplo', '+58 424 123 4567', 'es');
    expect(t).toContain('Hola Carlos');
    expect(t).toContain('Entrar con mi celular');
    expect(t).toContain('+58 424 123 4567');
  });
});

describe('C-ENTRAR-CON-CELULAR: entrar con el celular y un código por WhatsApp', () => {
  it('el registrado por el equipo recibe el código sin haber confirmado su celular, entra una sola vez', async () => {
    const salidas = simularMeta();
    const s = await escenario(META);
    expect((await s.alta(forma())).estado).toBe(201);
    const pedir = await s.m.llamar('POST', '/datos/cuentas/entrar/codigo', {
      telefono: '04241234567',
      paisTelefono: 'VE',
    });
    expect(pedir.estado, JSON.stringify(pedir.datos)).toBe(200);
    const msj = salidas.find((x) => x.para.replace('+', '') === '584241234567');
    expect(msj, JSON.stringify(salidas)).toBeTruthy();
    const codigo = msj!.textos.find((t) => /^\d{6}$/.test(t))!;
    const entrar = await s.m.crudo('/datos/cuentas/entrar/verificar', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-tumbite-app': 'repartidor' },
      body: JSON.stringify({ telefono: '04241234567', paisTelefono: 'VE', codigo }),
    });
    const datos = (await entrar.json()) as { token: string; usuario: { rol: string } };
    expect(entrar.status, JSON.stringify(datos)).toBe(200);
    expect(datos.usuario.rol).toBe('repartidor');
    // La sesión sirve.
    const yo = await s.m.llamar('GET', '/datos/cuentas/yo', undefined, datos.token);
    expect(yo.estado).toBe(200);
    // El celular quedó confirmado por WhatsApp (deja pasar los avisos).
    const u = await s.m.DB.prepare(
      "SELECT u.telefono_verificado_en AS v, ct.canal FROM usuarios u JOIN codigos_telefono ct ON ct.usuario_id = u.id WHERE u.telefono_canonico = '584241234567'",
    ).first<{ v: string | null; canal: string }>();
    expect(u?.v).toBeTruthy();
    expect(u?.canal).toBe('whatsapp');
    // El mismo código no sirve dos veces.
    const otra = await s.m.llamar('POST', '/datos/cuentas/entrar/verificar', {
      telefono: '04241234567',
      paisTelefono: 'VE',
      codigo,
    });
    expect(otra.estado).toBe(409);
  });

  it('C-SESION-SOBREVIVE-ACTUALIZACION: entrar con el celular en la app de clientes no saca al conductor de Driver', async () => {
    const salidas = simularMeta();
    const s = await escenario(META);
    expect((await s.alta(forma())).estado).toBe(201);
    const entrarCon = async (app: string) => {
      const antes = salidas.length;
      const pedir = await s.m.llamar('POST', '/datos/cuentas/entrar/codigo', {
        telefono: '04241234567',
        paisTelefono: 'VE',
      });
      expect(pedir.estado, JSON.stringify(pedir.datos)).toBe(200);
      const msj = salidas.slice(antes).find((x) => x.para.replace('+', '') === '584241234567');
      const codigo = msj!.textos.find((t) => /^\d{6}$/.test(t))!;
      const r = await s.m.crudo('/datos/cuentas/entrar/verificar', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-tumbite-app': app },
        body: JSON.stringify({ telefono: '04241234567', paisTelefono: 'VE', codigo }),
      });
      return { estado: r.status, datos: (await r.json()) as { token: string } };
    };
    // Entra en Driver.
    const driver = await entrarCon('repartidor/0.1.160 android');
    expect(driver.estado, JSON.stringify(driver.datos)).toBe(200);
    // Después entra con su celular en la app de clientes del mismo teléfono.
    await entrarCon('cliente/0.1.104 android');
    // Driver sigue con su sesión (antes la cerraba como si hubiera entrado en otro teléfono).
    expect(
      (await s.m.llamar('GET', '/datos/cuentas/yo', undefined, driver.datos.token)).estado,
    ).toBe(200);
    // Entrar en Driver en otro teléfono sí la cierra (C-REPARTIDOR-UN-TELEFONO sigue igual).
    await entrarCon('repartidor/0.1.160 android');
    expect(
      (await s.m.llamar('GET', '/datos/cuentas/yo', undefined, driver.datos.token)).estado,
    ).toBe(401);
  });

  it('C-ALTA-EQUIPO-PUENTE: «¿Olvidaste tu contraseña?» con el celular dice con qué entrar en la Driver de hoy, y entra', async () => {
    // La Driver publicada solo entra con correo y contraseña. El registrado por el equipo no tiene
    // correo: la recuperación le dice el correo de su cuenta (sale de su celular) para escribirlo.
    const salidas = simularMeta();
    const s = await escenario(META);
    expect((await s.alta(forma())).estado).toBe(201);
    const pedir = await s.m.llamar('POST', '/datos/cuentas/recuperar/codigo', {
      identificador: '04241234567',
      paisTelefono: 'VE',
      canal: 'whatsapp',
    });
    expect(pedir.estado, JSON.stringify(pedir.datos)).toBe(200);
    const msj = salidas.find((x) => x.para.replace('+', '') === '584241234567');
    const codigo = msj!.textos.find((t) => /^\d{6}$/.test(t))!;
    const v = await s.m.llamar('POST', '/datos/cuentas/recuperar/verificar', {
      identificador: '04241234567',
      paisTelefono: 'VE',
      codigo,
    });
    expect(v.estado, JSON.stringify(v.datos)).toBe(200);
    const cuenta = (v.datos as { cuentas: { pase: string; entrarCon?: string | null }[] })
      .cuentas[0]!;
    expect(cuenta.entrarCon).toBe('584241234567@celular.divoox.invalid');
    const r = await s.m.llamar('POST', '/datos/cuentas/restablecer', {
      token: cuenta.pase,
      clave: 'Clave-Nueva-2026',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    const entrar = await s.m.crudo('/datos/cuentas/entrar', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-tumbite-app': 'repartidor' },
      body: JSON.stringify({ correo: cuenta.entrarCon, clave: 'Clave-Nueva-2026' }),
    });
    expect(entrar.status, await entrar.clone().text()).toBe(200);
  });

  it('una cuenta con correo de verdad no recibe «entrarCon» (su correo sigue tapado)', async () => {
    const salidas = simularMeta();
    const s = await escenario(META);
    expect((await s.alta(forma({ correo: 'carlos.ejemplo@ejemplo.com' }))).estado).toBe(201);
    await s.m.llamar('POST', '/datos/cuentas/recuperar/codigo', {
      identificador: '04241234567',
      paisTelefono: 'VE',
      canal: 'whatsapp',
    });
    const msj = salidas.find((x) => x.para.replace('+', '') === '584241234567');
    const codigo = msj!.textos.find((t) => /^\d{6}$/.test(t))!;
    const v = await s.m.llamar('POST', '/datos/cuentas/recuperar/verificar', {
      identificador: '04241234567',
      paisTelefono: 'VE',
      codigo,
    });
    const cuenta = (v.datos as { cuentas: { correo: string; entrarCon?: string | null }[] })
      .cuentas[0]!;
    expect(cuenta.entrarCon ?? null).toBeNull();
    expect(cuenta.correo).toContain('•••');
  });

  it('C-RECUPERAR-SIN-VERIFICAR: un celular sin confirmar que OTRA cuenta ya confirmó no recibe código', async () => {
    const salidas = simularMeta();
    const s = await escenario(META);
    const rep = await s.m.cuenta('repartidor', 'Conductor Normal');
    const duena = await s.m.cuenta('cliente', 'Dueña del Número');
    await s.m.DB.prepare(
      "UPDATE usuarios SET telefono = '+584249998877', telefono_canonico = '584249998877' WHERE id IN (?, ?)",
    )
      .bind(rep.id, duena.id)
      .run();
    // La dueña confirmó el número pero tiene otra cuenta (cliente): el conductor sin confirmar no entra.
    await s.m.DB.prepare(
      "UPDATE usuarios SET telefono_verificado_en = datetime('now'), activo = 0 WHERE id = ?",
    )
      .bind(duena.id)
      .run();
    const pedir = await s.m.llamar('POST', '/datos/cuentas/entrar/codigo', {
      telefono: '04249998877',
      paisTelefono: 'VE',
    });
    expect(pedir.estado).toBe(200);
    expect(salidas.filter((x) => x.para.replace('+', '') === '584249998877')).toHaveLength(0);
  });

  it('un código equivocado no abre sesión', async () => {
    simularMeta();
    const s = await escenario(META);
    expect((await s.alta(forma())).estado).toBe(201);
    await s.m.llamar('POST', '/datos/cuentas/entrar/codigo', {
      telefono: '04241234567',
      paisTelefono: 'VE',
    });
    const r = await s.m.llamar('POST', '/datos/cuentas/entrar/verificar', {
      telefono: '04241234567',
      paisTelefono: 'VE',
      codigo: '000000',
    });
    expect(r.estado).toBe(409);
    expect(r.datos.token).toBeUndefined();
  });
});
