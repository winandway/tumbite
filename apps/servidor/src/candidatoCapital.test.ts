import { afterEach, describe, expect, it } from 'vitest';
import { encabezadoCandidato, textosPerfilCandidato } from '@tumbite/compartido';
import { usarTransporteCorreo } from './correo';
import { correoCandidato } from './candidatoCapital';
import { mundo } from './pruebas/ayuda';

/**
 * C-CANDIDATO-CAPITAL (16 dic 2026, orden de Richard por Gerencia; todos los países). El candidato a
 * Gerente de Zona cuenta su perfil de emprendedor (con su capital de lanzamiento, de dónde saldría y
 * cuándo empieza), recibe sus correos automáticos una sola vez (al llegar, «Entrevista» y
 * «Descartado») y el superadmin ve primero a quien lleva más tiempo esperando.
 */
const ENV = {
  YAD_TOKEN: 'token-de-prueba-'.padEnd(40, 'x'),
  ADMIN_CORREOS: 'jefe@empresa-real.co',
  ADMIN_SEMILLA: 'semilla-de-prueba-larga-123456',
};
const PERFIL = {
  residencia: 'mas_5',
  ocupacion: 'negocio_propio',
  equipo: '6_20',
  negocio: 'si',
  negocioCual: 'Tienda de repuestos',
  comercios: '6_20',
  punto: 'si',
  vehiculo: 'no',
  capital: '3000_5000',
  origenCapital: 'socio',
  inicio: 'un_mes',
  aceptaCapital: true,
};
const WEB = {
  nombre: 'Andrea Rojas',
  documento: 'V-12345678',
  celular: '+58 412 000 0000',
  correo: 'andrea@negocio-real.co',
  pais: 'Venezuela',
  zona: 'Maracaibo',
  tieneLocal: 'no',
  localDireccion: '',
  dedicacion: 'Tengo una tienda de repuestos.',
  experiencia: 'Dirijo un equipo de seis vendedores desde hace cinco años.',
  horas: '5-6',
  comoConsigue: 'Con reuniones en mi local y publicidad en mis redes.',
  conoceLineas: 'no',
  lineasDetalle: '',
  redes: '',
  porque: 'Quiero crecer con una empresa de tecnología en mi ciudad.',
  acepta: true,
  idioma: 'es',
  ...PERFIL,
};
const APP = {
  nombre: 'Luisa Méndez',
  celular: '+58 412 000 0001',
  correo: 'luisa@negocio-real.co',
  pais: 'Venezuela',
  zona: 'Ciudad Ojeda',
  areas: ['ventas'],
  conoceConductores: 'no',
  conoceDetalle: '',
  horas: '3-4',
  inversion: '100_500',
  porque: 'Quiero traer Divoox a mi ciudad y armar el equipo.',
  horario: 'tarde',
  idioma: 'es',
};

type Enviado = { to: { address: string }[]; subject: string; text: string };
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
const a = (xs: Enviado[], correo: string) =>
  xs.filter((x) => x.to.some((t) => t.address === correo));

describe('candidato a Gerente de Zona: perfil, capital y correos (C-CANDIDATO-CAPITAL)', () => {
  afterEach(() => usarTransporteCorreo(null));

  it('los textos dicen qué prepara el Gerente sin monto fijo, sin «gratis» ni «franquicia»', () => {
    for (const idioma of ['es', 'en'] as const) {
      const todo = [
        ...encabezadoCandidato('Maracaibo', idioma),
        ...Object.values(textosPerfilCandidato(idioma)),
        ...(['recibida', 'entrevista', 'descartada'] as const).flatMap((t) =>
          Object.values(correoCandidato(t, 'Andrea Rojas', 'Maracaibo', idioma)),
        ),
      ].join('\n');
      expect(todo).not.toMatch(/gratis|free|franquicia|franchis|no calificas|not qualif/i);
      expect(todo).not.toMatch(/(pagar|paga|pay) (a|to) Divoox|cuota de entrada|entry fee/i);
    }
    const [uno, dos] = encabezadoCandidato('Maracaibo', 'es');
    expect(uno).toContain('Buscamos al Gerente de Zona de Maracaibo');
    expect(dos).toContain('capital de lanzamiento propio');
    expect(dos).toContain('te damos el monto estimado');
    expect(dos).not.toMatch(/\d/);
    expect(encabezadoCandidato('Novi', 'en')[0]).toContain('Zone Manager for Novi');
  });

  it('en la web el perfil es obligatorio, con la casilla del capital marcada', async () => {
    buzon();
    const m = mundo(ENV);
    const malos: [Record<string, unknown>, string][] = [
      [{ capital: undefined }, 'capital'],
      [{ capital: '7' }, 'capital'],
      [{ origenCapital: undefined }, 'origenCapital'],
      [{ inicio: undefined }, 'inicio'],
      [{ residencia: undefined }, 'residencia'],
      [{ negocio: 'si', negocioCual: '' }, 'negocioCual'],
      [{ aceptaCapital: false }, 'aceptaCapital'],
    ];
    for (const [cambio, campo] of malos) {
      const r = await m.llamar('POST', '/datos/publico/gerentes/postulaciones', {
        ...WEB,
        ...cambio,
      });
      expect(r.estado, campo).toBe(400);
      expect(r.datos.campo, campo).toBe(campo);
    }
    // Sin ninguna pregunta del perfil (lo que mandaba la web de antes): tampoco pasa.
    const sinPerfil = Object.fromEntries(
      Object.entries(WEB).filter(([k]) => !Object.keys(PERFIL).includes(k)),
    );
    const vacia = await m.llamar('POST', '/datos/publico/gerentes/postulaciones', sinPerfil);
    expect(vacia.estado).toBe(400);
    expect(vacia.datos.campo).toBe('residencia');
    const en = await m.llamar('POST', '/datos/publico/gerentes/postulaciones', {
      ...WEB,
      aceptaCapital: false,
      idioma: 'en',
    });
    expect(en.datos.error).toBe('Check this box to send your application.');
  });

  it('la app vieja sigue enviando sin perfil; la nueva lo guarda; el equipo lo recibe', async () => {
    const enviados = buzon();
    const m = mundo(ENV);
    const cliente = await m.cuenta('cliente');
    const viejo = await m.llamar('POST', '/datos/cuentas/candidato-gerente', APP, cliente.token);
    expect(viejo.estado).toBe(201);
    const aMedias = await m.llamar(
      'POST',
      '/datos/cuentas/candidato-gerente',
      { ...APP, correo: 'otra@negocio-real.co', capital: '1000_3000' },
      cliente.token,
    );
    expect(aMedias.estado).toBe(400);
    const nuevo = await m.llamar(
      'POST',
      '/datos/cuentas/candidato-gerente',
      { ...APP, correo: 'luisa2@negocio-real.co', ...PERFIL },
      cliente.token,
    );
    expect(nuevo.estado).toBe(201);
    const aJefe = enviados.filter((e) => e.to.some((t) => t.address === 'jefe@empresa-real.co'));
    expect(aJefe.at(-1)?.text).toContain('Capital para el lanzamiento: 3.000 a 5.000 US$');
    expect(aJefe.at(-1)?.text).toContain('De dónde saldría: Con un socio');
    expect(aJefe.at(-1)?.text).toContain('Cuándo podría empezar: En un mes');
    expect(aJefe[0]?.text).toContain('no lo trae');

    const admin = await m.cuenta('admin');
    const ficha = await m.llamar(
      'GET',
      `/datos/admin/postulaciones-gerente/${String(nuevo.datos.id)}`,
      undefined,
      admin.token,
    );
    expect(ficha.datos.postulacion).toMatchObject({
      capital: '3000_5000',
      origenCapital: 'socio',
      inicio: 'un_mes',
      perfil: { residencia: 'mas_5', negocioCual: 'Tienda de repuestos', vehiculo: 'no' },
    });
    const sinPerfil = await m.llamar(
      'GET',
      `/datos/admin/postulaciones-gerente/${String(viejo.datos.id)}`,
      undefined,
      admin.token,
    );
    expect(sinPerfil.datos.postulacion).toMatchObject({ capital: '', perfil: null });
  });

  it('cada correo al candidato sale una sola vez y queda en su ficha', async () => {
    const enviados = buzon();
    const m = mundo(ENV);
    const r = await m.llamar('POST', '/datos/publico/gerentes/postulaciones', WEB);
    expect(r.estado).toBe(201);
    const llegada = a(enviados, 'andrea@negocio-real.co');
    expect(llegada).toHaveLength(1);
    expect(llegada[0]?.subject).toBe('Recibimos tu postulación como Gerente de Zona');
    expect(llegada[0]?.text).toContain(
      'Recibimos tu postulación. Revisamos cada una con atención y te escribimos en los próximos días.',
    );

    const admin = await m.cuenta('admin');
    const lista = await m.llamar(
      'GET',
      '/datos/admin/postulaciones-gerente',
      undefined,
      admin.token,
    );
    const id = String(lista.datos.postulaciones[0].id);
    const poner = (estado: string) =>
      m.llamar('PUT', `/datos/admin/postulaciones-gerente/${id}`, { estado }, admin.token);

    await poner('en_revision');
    expect(a(enviados, 'andrea@negocio-real.co')).toHaveLength(1);
    await poner('entrevista');
    await poner('en_revision');
    await poner('entrevista');
    const entrevista = a(enviados, 'andrea@negocio-real.co').filter((e) =>
      e.subject.includes('Conversemos'),
    );
    expect(entrevista).toHaveLength(1);
    expect(entrevista[0]?.text).toContain('dos o tres horarios');

    const fin = await poner('rechazada');
    await poner('nueva');
    await poner('rechazada');
    const descartada = a(enviados, 'andrea@negocio-real.co').filter((e) =>
      e.subject.startsWith('Tu postulación para llevar Divoox'),
    );
    expect(descartada).toHaveLength(1);
    expect(descartada[0]?.text).toContain('Por ahora buscamos un perfil distinto para tu ciudad.');
    expect(descartada[0]?.text).not.toMatch(/no calificas/i);
    expect(
      (fin.datos.postulacion.correos as { tipo: string; resultado: string }[]).map(
        (c) => `${c.tipo}:${c.resultado}`,
      ),
    ).toEqual(['recibida:enviado', 'entrevista:enviado', 'descartada:enviado']);
  });

  it('en inglés le llegan en inglés; sin correo queda anotado «sin correo»', async () => {
    const enviados = buzon();
    const m = mundo(ENV);
    await m.llamar('POST', '/datos/publico/gerentes/postulaciones', {
      ...WEB,
      correo: 'andy@business-real.co',
      zona: 'Novi',
      pais: 'United States',
      celular: '+1 248 555 0100',
      idioma: 'en',
    });
    expect(a(enviados, 'andy@business-real.co')[0]?.subject).toBe(
      'We received your Zone Manager application',
    );
    const cliente = await m.cuenta('cliente');
    const sinCorreo = await m.llamar(
      'POST',
      '/datos/cuentas/candidato-gerente',
      { ...APP, correo: '' },
      cliente.token,
    );
    const admin = await m.cuenta('admin');
    const ficha = await m.llamar(
      'GET',
      `/datos/admin/postulaciones-gerente/${String(sinCorreo.datos.id)}`,
      undefined,
      admin.token,
    );
    expect(ficha.datos.postulacion.correos).toMatchObject([
      { tipo: 'recibida', resultado: 'sin_correo' },
    ]);
  });

  it('por defecto arriba va quien más espera; lo resuelto va al final', async () => {
    buzon();
    const m = mundo(ENV);
    const admin = await m.cuenta('admin');
    const ids: string[] = [];
    for (const [i, zona] of ['Maracaibo', 'Cabimas', 'Valencia', 'Maracay'].entries()) {
      await m.llamar('POST', '/datos/publico/gerentes/postulaciones', {
        ...WEB,
        zona,
        correo: `persona${i}@negocio-real.co`,
      });
      const l = await m.llamar(
        'GET',
        `/datos/admin/postulaciones-gerente?zona=${zona}`,
        undefined,
        admin.token,
      );
      ids.push(String(l.datos.postulaciones[0].id));
    }
    // Las fechas en orden de llegada (la base guarda por segundo).
    for (const [i, id] of ids.entries())
      await m.DB.prepare(
        `UPDATE postulaciones_gerente SET creado_en = datetime('now', ?) WHERE id = ?`,
      )
        .bind(`-${10 - i} hours`, id)
        .run();
    await m.llamar(
      'PUT',
      `/datos/admin/postulaciones-gerente/${ids[0]}`,
      { estado: 'rechazada' },
      admin.token,
    );
    const orden = async (q = '') =>
      (
        await m.llamar('GET', `/datos/admin/postulaciones-gerente${q}`, undefined, admin.token)
      ).datos.postulaciones.map((p: { id: string }) => p.id);
    expect(await orden()).toEqual([ids[1], ids[2], ids[3], ids[0]]);
    expect(await orden('?orden=nuevo')).toEqual([ids[3], ids[2], ids[1], ids[0]]);
  });
});
