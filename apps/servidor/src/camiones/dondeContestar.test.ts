import { readdirSync, readFileSync } from 'node:fs';
import { aperturaEnApp, appDeRuta, cargaDeEnlace } from '@tumbite/compartido';
import { afterEach, describe, expect, it } from 'vitest';
import { RUTAS_PRIVADAS, raizDeApp } from '../app';
import { usarTransporteCorreo } from '../correo';
import { seMide } from '../medicionMeta';
import { usarTransporteAvisos } from '../notificaciones';
import { WEB_DE_CARGAS, conSitio, sinCamionesEnSuApp } from './dondeContestar';
import { avisarA } from './avisos';
import { diaLegible } from '@tumbite/compartido';
import { CARGA, type Escena, contratar, escena } from '../pruebas/camiones';

/**
 * C-CAMIONES-AVISO-DICE-DONDE (27 dic 2026) — Venezuela. Un aviso de Camiones a una Driver que no trae
 * Camiones tiene que nombrar la web donde sí se contesta.
 */
afterEach(() => {
  usarTransporteAvisos(null);
  usarTransporteCorreo(null);
});

const telefono = (s: Escena, id: string, version: string | null, capacidades = 'ofertas-bucle') =>
  s.m.DB.prepare(
    `INSERT OR REPLACE INTO dispositivos (token, usuario_id, plataforma, app, version, idioma, capacidades)
     VALUES (?, ?, 'android', 'repartidor', ?, 'es', ?)`,
  )
    .bind(`ExponentPushToken[${id}-${version}]`, id, version, capacidades)
    .run();

function celular() {
  const llegaron: { to: string; title: string; body: string }[] = [];
  usarTransporteAvisos(async (_e, init) => {
    const m = JSON.parse(String(init.body)) as (typeof llegaron)[number][];
    llegaron.push(...m);
    return Response.json({ data: m.map(() => ({ status: 'ok', id: 't' })) });
  });
  return llegaron;
}

describe('C-CAMIONES-AVISO-DICE-DONDE · qué Driver trae Camiones', () => {
  it('la que lo declara al registrar el teléfono; el número de versión no dice nada', async () => {
    const s = await escena();
    const ana = await s.camionero('Ana Fletes');
    // Como lo manda Driver: el mismo teléfono cambia de copia y vuelve a registrarse.
    const abrir = (version: string, camiones: boolean) =>
      s.m.llamar(
        'POST',
        '/datos/cuentas/dispositivo',
        {
          token: 'ExponentPushToken[deAna]',
          plataforma: 'android',
          capacidades: ['ofertas-bucle', ...(camiones ? ['camiones'] : [])],
        },
        ana.rep.token,
        { 'x-tumbite-app': `repartidor/${version} android` },
      );
    const sinApp = async () => (await sinCamionesEnSuApp(s.m.DB, [ana.id])).has(ana.id);
    expect(await sinApp()).toBe(true);
    for (const [version, camiones] of [
      ['0.1.200', false],
      ['0.1.227', false],
      ['0.1.300', true],
      ['0.1.301', false],
    ] as const) {
      expect((await abrir(version, camiones)).estado).toBe(200);
      expect(await sinApp(), version).toBe(!camiones);
    }
  });
});

describe('C-CAMIONES-AVISO-DICE-DONDE · lo que le llega al camionero', () => {
  it('carga nueva: la 0.1.200 lee lo mismo de siempre, una más nueva sin Camiones también; la que lo trae, su app', async () => {
    const s = await escena();
    await s.encender();
    const vieja = await s.camionero('Ana Fletes');
    const nueva = await s.camionero('Beto Fletes');
    const nadie = await s.camionero('Caro Fletes');
    const tienda = await s.camionero('Dina Fletes');
    await telefono(s, vieja.id, '0.1.200');
    await telefono(s, nueva.id, '0.1.230', 'ofertas-bucle,camiones');
    await telefono(s, tienda.id, '0.1.230');
    const llegaron = celular();
    await s.publicar();
    const a = (id: string) => llegaron.find((m) => m.to.includes(id))?.body ?? '';
    // Letra por letra lo que se manda desde el 27 dic a la 0.1.200.
    expect(a(vieja.id)).toBe(
      `Paula necesita un camión: de ${CARGA.recoger} a ${CARGA.entregar}, ${diaLegible(CARGA.dia, 'es')}. Entra a divoox.com/cargas y pon tu precio.`,
    );
    expect(a(tienda.id)).toBe(a(vieja.id));
    expect(a(nueva.id)).not.toBe('');
    expect(a(nueva.id)).not.toContain('divoox.com');
    const campana = await s.m.DB.prepare(
      "SELECT cuerpo_es, cuerpo_en FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'camiones_carga'",
    )
      .bind(nadie.id)
      .first<{ cuerpo_es: string; cuerpo_en: string }>();
    expect(campana?.cuerpo_es).toContain(WEB_DE_CARGAS);
    expect(campana?.cuerpo_en).toContain(`Go to ${WEB_DE_CARGAS} and send your price.`);
  });

  it('mensaje, acuerdo, pago, calificación, saldo y su aviso también la nombran', async () => {
    const s = await escena();
    const ana = await s.camionero('Ana Fletes');
    await telefono(s, ana.id, '0.1.200');
    const llegaron = celular();
    const env = { DB: s.m.DB } as never;
    const t = { titulo: 'Título', cuerpo: 'Cuerpo.' };
    const tipos = ['mensaje', 'cambio', 'acuerdo', 'saldo', 'atraso', 'aviso'];
    for (const x of tipos)
      await avisarA(env, s.m.DB, { id: ana.id, app: 'repartidor' }, t, t, {
        tipo: `camiones_${x}`,
      });
    expect(llegaron).toHaveLength(tipos.length);
    for (const m of llegaron) expect(m.body).toContain(WEB_DE_CARGAS);
    // Con la versión que sí la trae, ninguno.
    await telefono(s, ana.id, '0.1.205', 'ofertas-bucle,camiones');
    await s.m.DB.prepare("UPDATE dispositivos SET activo = 0 WHERE version = '0.1.200'").run();
    llegaron.length = 0;
    await avisarA(env, s.m.DB, { id: ana.id, app: 'repartidor' }, t, t, {
      tipo: 'camiones_mensaje',
    });
    expect(llegaron.map((m) => m.body)).toEqual(['Cuerpo.']);
  });

  it('al cliente nunca se le nombra la web de las cargas', async () => {
    const s = await escena();
    const ana = await s.camionero('Ana Fletes');
    const t = { titulo: 'Título', cuerpo: 'Cuerpo.' };
    await avisarA({ DB: s.m.DB } as never, s.m.DB, { id: ana.id, app: 'cliente' }, t, t, {
      tipo: 'camiones_mensaje',
    });
    const f = await s.m.DB.prepare(
      "SELECT cuerpo_es FROM avisos_enviados WHERE tipo = 'camiones_mensaje'",
    ).first<{ cuerpo_es: string }>();
    expect(f?.cuerpo_es).toBe('Cuerpo.');
  });

  it('la versión de la app Divoox no cuenta: manda la de Driver', async () => {
    const s = await escena();
    const ana = await s.camionero('Ana Fletes');
    await telefono(s, ana.id, '0.1.200');
    await s.m.DB.prepare(
      `INSERT INTO dispositivos (token, usuario_id, plataforma, app, version, visto_en)
       VALUES ('ExponentPushToken[cliente]', ?, 'android', 'cliente', '0.1.300', datetime('now', '+1 minute'))`,
    )
      .bind(ana.id)
      .run();
    expect(await sinCamionesEnSuApp(s.m.DB, [ana.id])).toEqual(new Set([ana.id]));
  });

  it.each(['El cliente canceló el flete', 'El equipo de Divoox canceló el flete'])(
    '«%s» no manda a «Mis fletes», donde ya no está',
    async (titulo) => {
      const s = await escena();
      await s.encender();
      const ana = await s.camionero('Ana Fletes');
      await telefono(s, ana.id, '0.1.200');
      const { acuerdo } = await contratar(s, ana);
      if (titulo.startsWith('El cliente'))
        await s.yo('POST', `/datos/camiones/acuerdos/${acuerdo}/cancelar`, {});
      else
        await s.equipo('POST', `/datos/admin/camiones/acuerdos/${acuerdo}/cancelar`, {
          motivo: 'El camión se dañó en la vía',
        });
      const m = await s.m.DB.prepare(
        'SELECT cuerpo_es FROM avisos_enviados WHERE titulo_es = ? AND usuario_id = ?',
      )
        .bind(titulo, ana.id)
        .first<{ cuerpo_es: string }>();
      expect(m?.cuerpo_es).toBeTruthy();
      expect(m?.cuerpo_es).not.toContain('Mis fletes');
    },
  );

  it('un mensaje largo del cliente no esconde la dirección', () => {
    const largo = conSitio('a'.repeat(500), 'camiones_mensaje', 'es');
    expect(largo.length).toBeLessThan(140);
    expect(largo).toContain(WEB_DE_CARGAS);
  });

  it('manda el teléfono que usó de último, y si la base falla se nombra la web', async () => {
    const s = await escena();
    const ana = await s.camionero('Ana Fletes');
    await telefono(s, ana.id, '0.1.200');
    await telefono(s, ana.id, '0.1.202', 'camiones');
    await s.m.DB.prepare(
      "UPDATE dispositivos SET visto_en = datetime('now', '-2 days') WHERE version = '0.1.200'",
    ).run();
    expect(await sinCamionesEnSuApp(s.m.DB, [ana.id])).toEqual(new Set());
    const rota = {
      prepare: () => {
        throw new Error('sin base');
      },
    } as unknown as D1Database;
    expect(await sinCamionesEnSuApp(rota, [ana.id])).toEqual(new Set([ana.id]));
  });

  it('ningún archivo de Camiones le avisa al conductor sin pasar por la pieza que dice dónde', () => {
    const carpeta = import.meta.dirname;
    const sueltos = readdirSync(carpeta)
      .filter((f) => f.endsWith('.ts') && !/test|Pruebas/.test(f))
      .filter((f) => {
        const t = readFileSync(`${carpeta}/${f}`, 'utf8');
        return /\bnotificar\(/.test(t) && !/conSitio\(/.test(t);
      });
    expect(sueltos).toEqual([]);
  });
});

describe('C-CAMIONES-AVISO-DICE-DONDE · el enlace abre la carga en la web, nunca la app vieja', () => {
  it('/carga y /cargas no son de ninguna app instalada, y las sirve la web de Driver', () => {
    for (const r of ['/carga/abc-1', '/cargas']) {
      expect(appDeRuta(r)).toBeNull();
      expect(raizDeApp(r)).toBe('/driver/');
      // Ya dentro, la web les pone /driver delante: tampoco ahí se ofrece «Abrir en la app».
      expect(aperturaEnApp(r)).toBeNull();
      expect(aperturaEnApp(`/driver${r}`)).toBeNull();
      // Privada: ni a los buscadores ni a la medición de anuncios.
      expect(RUTAS_PRIVADAS.some((p) => r.startsWith(p))).toBe(true);
      expect(seMide(r)).toBe(false);
    }
    expect(aperturaEnApp('/driver')).not.toBeNull();
  });
  it('dice qué carga abrir', () => {
    expect(cargaDeEnlace('https://divoox.com/carga/abc-1')).toEqual({ cargaId: 'abc-1' });
    expect(cargaDeEnlace('https://divoox.com/driver/carga/abc-1/')).toEqual({ cargaId: 'abc-1' });
    expect(cargaDeEnlace('https://divoox.com/cargas?x=1')).toEqual({});
    for (const no of ['https://divoox.com/driver', '/cargador', '/carga/a/b', 'x://carga/1', null])
      expect(cargaDeEnlace(no)).toBeNull();
  });
  it('nada se pone delante de la carga: ni los permisos ni «Baja la app», que no trae Camiones', () => {
    const driver = `${import.meta.dirname}/../../../repartidor/src`;
    const raiz = readFileSync(`${driver}/app/_layout.tsx`, 'utf8');
    // Solo en la web: en la app instalada los permisos se explican siempre.
    expect(raiz).toMatch(
      /porUnaCarga = Boolean\(cargaDeEnlace\(useEnlaceEntrante\(\)\)\) && Platform\.OS === 'web'/,
    );
    expect(raiz).toContain('visible={permisosPorExplicar && !porUnaCarga}');
    expect(readFileSync(`${driver}/Inicio.tsx`, 'utf8')).toMatch(
      /vista === 'camiones' \|\| cargaDeEnlace\(enlaceEntrante\) \? null : \(?\s*<BajarApp/,
    );
  });
  it('la web de Driver tiene esas páginas y su inicio abre Camiones en esa carga', () => {
    const driver = `${import.meta.dirname}/../../../repartidor/src`;
    expect(readFileSync(`${driver}/app/cargas.tsx`, 'utf8')).toContain("from './index'");
    expect(readFileSync(`${driver}/app/carga/[id].tsx`, 'utf8')).toContain("from '../index'");
    expect(readFileSync(`${driver}/Inicio.tsx`, 'utf8')).toMatch(
      /cargaDeEnlace\(enlaceEntrante\);\s*if \(deCarga\) \{\s*setDestinoCamiones\([\s\S]{0,120}\.\.\.deCarga[\s\S]{0,40}setVista\('camiones'\)/,
    );
  });
});
