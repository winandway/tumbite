import { afterEach, describe, expect, it } from 'vitest';
import { usarTransporteCorreo } from '../correo';
import { mundo } from '../pruebas/ayuda';

/**
 * C-POSTULACION-GERENTE (30 nov 2026): «Postúlate como Gerente de Zona». La postulación se guarda,
 * le llega TODO a Richard (ADMIN_CORREOS) con el enlace a su ficha, a la persona un correo de
 * confirmación en su idioma, y el superadmin la ve con su número en el menú y sus cuatro estados.
 */
type Enviado = {
  from: { address: string };
  to: { address: string }[];
  subject: string;
  text: string;
};
function buzon() {
  const enviados: Enviado[] = [];
  usarTransporteCorreo(async (_url, init) => {
    enviados.push(JSON.parse(String(init.body)) as Enviado);
    return new Response(JSON.stringify({ success: true, message_id: 'm', rebotados: [] }), {
      status: 200,
    });
  });
  return enviados;
}
const para = (xs: Enviado[], correo: string) =>
  xs.filter((x) => x.to.some((t) => t.address === correo));
const ENV = {
  YAD_TOKEN: 'token-de-prueba-'.padEnd(40, 'x'),
  ADMIN_CORREOS: 'jefe@empresa-real.co',
  ADMIN_SEMILLA: 'semilla-de-prueba-larga-123456',
};
const POSTULACION = {
  nombre: 'Andrea Rojas',
  documento: 'V-12345678',
  celular: '+58 412 000 0000',
  correo: 'andrea@negocio-real.co',
  pais: 'Venezuela',
  zona: 'Zona de prueba',
  tieneLocal: 'si',
  localDireccion: 'Avenida principal, local 4',
  dedicacion: 'Tengo una tienda de repuestos.',
  experiencia: 'Dirijo un equipo de seis vendedores desde hace cinco años.',
  horas: '5-6',
  comoConsigue: 'Con reuniones en mi local y publicidad en mis redes.',
  conoceLineas: 'si',
  lineasDetalle: 'Conozco dos líneas de mototaxi.',
  redes: '',
  porque: 'Quiero crecer con una empresa de tecnología en mi ciudad.',
  acepta: true,
  idioma: 'es',
  horario: 'tarde',
  // C-CANDIDATO-CAPITAL: el perfil de emprendedor, obligatorio en la web.
  cargo: 'dueno_empleados',
  aCargo: '1_10',
  anios: 'mas_3',
  estimado: '18000',
  publicidad: 'redes',
  publicidadMes: 'menos_300',
  conductores: '20_100',
  comercios: 'menos_10',
  lineas: 'conozco',
  empresa: 'personal',
  local: 'si',
  instagram: '',
  lanzar: '1_3',
  plan: 'Primero reúno a los conductores que ya conozco y a los comercios de mi calle. Luego hago publicidad en redes y en la calle con el equipo uniformado, y un evento de lanzamiento con los restaurantes aliados para que toda la ciudad conozca Divoox.',
  aceptaCapital: true,
};

describe('postulaciones de Gerente de Zona (C-POSTULACION-GERENTE)', () => {
  afterEach(() => usarTransporteCorreo(null));

  it('se guarda, avisa a Richard con todo y confirma a la persona en su idioma', async () => {
    const enviados = buzon();
    const m = mundo(ENV);
    const r = await m.llamar('POST', '/datos/publico/gerentes/postulaciones', POSTULACION);
    expect(r.estado).toBe(201);
    const aJefe = para(enviados, 'jefe@empresa-real.co')[0];
    expect(aJefe?.subject).toContain('Postulación de Gerente de Zona · Andrea Rojas');
    for (const dato of [
      'V-12345678',
      '+584120000000',
      'Avenida principal, local 4',
      'Tengo una tienda de repuestos.',
      '5 a 6 horas al día',
      'Conozco dos líneas de mototaxi.',
      'Quiero crecer con una empresa de tecnología',
    ])
      expect(aJefe?.text).toContain(dato);
    expect(aJefe?.text).toMatch(/\/panel\/control-[0-9a-f]{24}\/zone-manager-applications\//);
    const aElla = para(enviados, 'andrea@negocio-real.co')[0];
    expect(aElla?.subject).toBe('Recibimos tu postulación como Gerente de Zona');
    expect(aElla?.text).toContain('Hola, Andrea');

    const enIngles = await m.llamar('POST', '/datos/publico/gerentes/postulaciones', {
      ...POSTULACION,
      correo: 'andrea.en@negocio-real.co',
      idioma: 'en',
    });
    expect(enIngles.estado).toBe(201);
    expect(para(enviados, 'andrea.en@negocio-real.co')[0]?.subject).toBe(
      'We received your Zone Manager application',
    );
  });

  it('valida cada casilla y lo dice en el idioma de la página', async () => {
    buzon();
    const m = mundo(ENV);
    const malos: [Record<string, unknown>, string, RegExp][] = [
      [{ nombre: 'andrea@correo.com' }, 'nombre', /sin números ni @/],
      [{ celular: '04120000000' }, 'celular', /código de tu país/],
      [{ correo: 'andrea' }, 'correo', /.+/],
      [{ tieneLocal: 'si', localDireccion: '' }, 'localDireccion', /dirección de tu local/],
      [{ horas: '10' }, 'horas', /horas al día/],
      [{ acepta: false }, 'acepta', /Acepta los términos/],
    ];
    for (const [cambio, campo, aviso] of malos) {
      const r = await m.llamar('POST', '/datos/publico/gerentes/postulaciones', {
        ...POSTULACION,
        ...cambio,
      });
      expect(r.estado, campo).toBe(400);
      expect(r.datos.campo, campo).toBe(campo);
      expect(r.datos.error, campo).toMatch(aviso);
    }
    const en = await m.llamar('POST', '/datos/publico/gerentes/postulaciones', {
      ...POSTULACION,
      celular: '04120000000',
      idioma: 'en',
    });
    expect(en.datos.error).toMatch(/country code/);
  });

  it('el superadmin la revisa con su número en el menú; la de prueba no cuenta', async () => {
    buzon();
    const m = mundo(ENV);
    await m.llamar('POST', '/datos/publico/gerentes/postulaciones', POSTULACION);
    await m.llamar('POST', '/datos/publico/gerentes/postulaciones', {
      ...POSTULACION,
      correo: 'prueba@ejemplo.com',
    });
    const cliente = await m.cuenta('cliente');
    expect(
      (await m.llamar('GET', '/datos/admin/postulaciones-gerente', undefined, cliente.token))
        .estado,
    ).toBe(403);
    const admin = await m.cuenta('admin');
    const lista = await m.llamar(
      'GET',
      '/datos/admin/postulaciones-gerente',
      undefined,
      admin.token,
    );
    expect(lista.estado, JSON.stringify(lista.datos)).toBe(200);
    expect(lista.datos.postulaciones).toHaveLength(2);
    // Los correos salen enmascarados al equipo (C-PERMISOS-FINOS): la real es la que no es de prueba.
    const real = lista.datos.postulaciones.find((p: { esPrueba: boolean }) => !p.esPrueba);
    expect(real).toBeTruthy();
    expect(real.correo).not.toBe('andrea@negocio-real.co');
    expect(real.estado).toBe('nueva');
    const menu = async () =>
      (
        (await m.llamar('GET', '/datos/panel/avisos', undefined, admin.token)).datos.menu as {
          clave: string;
          cantidad: number;
        }[]
      ).find((x) => x.clave === 'zone-manager-applications')?.cantidad ?? 0;
    expect(await menu()).toBe(1);

    const r = await m.llamar(
      'PUT',
      `/datos/admin/postulaciones-gerente/${real.id}`,
      { estado: 'en_revision', nota: 'Llamar el lunes.' },
      admin.token,
    );
    expect(r.datos.postulacion.estado).toBe('en_revision');
    expect(r.datos.postulacion.nota).toBe('Llamar el lunes.');
    expect(await menu()).toBe(0);
    const marcada = await m.llamar(
      'PUT',
      `/datos/admin/postulaciones-gerente/${real.id}`,
      { esPrueba: true },
      admin.token,
    );
    expect(marcada.datos.postulacion.esPrueba).toBe(true);
    const ficha = await m.llamar(
      'GET',
      `/datos/admin/postulaciones-gerente/${real.id}`,
      undefined,
      admin.token,
    );
    expect(ficha.datos.postulacion.lineasDetalle).toBe('Conozco dos líneas de mototaxi.');
  });
});
