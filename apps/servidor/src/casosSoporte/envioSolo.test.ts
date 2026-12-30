import { afterEach, describe, expect, it } from 'vitest';
import { usarModeloCamila } from '../camila/modelo';
import { usarTransporteCorreo } from '../correo';
import { BUENA, escenario } from '../pruebas/casosMundo';
import { olvidarSegundoFactor } from '../segundoFactor';
import { SOLAS_SEGUIDAS, delicados, promete } from './envioSolo';

/**
 * C-CASOS-SOPORTE-SOLO (30 dic 2026, Richard: «yo quiero que este flujo se automatice») — todos los
 * países. Lo informativo se contesta solo; dinero, identidad, sanciones, precios, seguridad y legal, nunca.
 */
afterEach(() => {
  usarTransporteCorreo(null);
  usarModeloCamila(null);
  olvidarSegundoFactor();
});

type Mundo = Awaited<ReturnType<typeof escenario>>;
/** Lo que le llegó a la gerencia y lo que le llegó al equipo. */
const alGerente = (e: Mundo) => e.enviados.filter((x) => x.texto.includes('Lo que te toca a ti'));
const alEquipo = (e: Mundo) => e.enviados.filter((x) => x.texto.includes('no salió sola'));
const avisos = async (e: Mundo) =>
  String(
    await e.m.DB.prepare(
      'SELECT avisos FROM casos_soporte_borradores ORDER BY rowid DESC LIMIT 1',
    ).first<string>('avisos'),
  );

describe('C-CASOS-SOPORTE-SOLO: lo que se contesta solo y lo que no', () => {
  it('una pregunta clara sale sola una vez, deja el caso esperando y queda en la bitácora', async () => {
    const e = await escenario({ solo: true });
    e.modelo(e.entrega({ ...BUENA, hicimos: '' }));
    await e.vuelta();
    await e.vuelta();
    expect(alGerente(e)).toHaveLength(1);
    expect(alGerente(e)[0]?.texto).toContain(BUENA.te_toca);
    expect(alEquipo(e)).toHaveLength(0);
    const v = await e.ver();
    expect(v.caso).toMatchObject({ estado: 'esperando_gerente', grupo: 'esperando' });
    expect(v.borrador).toBeNull();
    expect(JSON.stringify(v.interno)).toContain('salió sola');
  });

  it('si no le toca nada, no le pide nada en falso y el caso no se pone rojo', async () => {
    const e = await escenario({ solo: true });
    await e.m.conductor('Zafiro Conductora');
    e.modelo(
      e.busca('Zafiro Conductora'),
      e.entrega({
        ...BUENA,
        hicimos: 'Revisamos y está conectada.',
        te_toca: '',
        fuente: 'cuenta',
      }),
    );
    await e.vuelta();
    expect(alGerente(e)).toHaveLength(1);
    expect(alGerente(e)[0]?.texto).toContain('no tienes que hacer nada');
    expect(alGerente(e)[0]?.texto).not.toContain('necesitamos algo de ti');
    expect((await e.ver()).caso.estado).toBe('esperando_gerente');
  });

  it.each([
    ['dinero', 'Un conductor pagó su recarga y no le llegó'],
    ['identidad', 'No le aprueban la cédula a un conductor'],
    ['sancion', 'Bloquearon a un conductor de mi equipo'],
    ['precio', 'La tarifa de mi ciudad está muy baja'],
    ['seguridad', 'A un conductor lo robaron anoche'],
    ['legal', 'Un abogado me pide el contrato'],
    ['sin_resolver', 'A un conductor se le va la ubicación con la pantalla apagada'],
    ['persona', '¿Eres un robot o hay alguien ahí?'],
  ])(
    '%s: aunque el modelo diga que es informativo, no sale sola y el equipo se entera',
    async (motivo, resumen) => {
      const e = await escenario({ solo: true });
      await e.m.DB.prepare('DELETE FROM casos_soporte_publico').run();
      await e.escribe(1, resumen);
      e.modelo(e.entrega({ ...BUENA, hicimos: '' }));
      await e.vuelta();
      await e.vuelta();
      expect(alGerente(e)).toHaveLength(0);
      expect(alEquipo(e).length).toBeGreaterThan(0);
      const [primero] = alEquipo(e);
      expect(alEquipo(e).filter((x) => x.para === primero?.para)).toHaveLength(1);
      expect(await avisos(e)).toContain(motivo);
      // El equipo la sigue teniendo lista para mandarla.
      expect((await e.ver()).borrador).toMatchObject({ estado: 'listo' });
    },
  );

  it.each([
    ['tema', { tema: 'dinero' }],
    ['tema', { tema: undefined }],
    ['sin_fuente', { fuente: 'ninguna' }],
    ['sin_fuente', { fuente: 'cuenta' }],
    ['sin_fuente', { fuente: 'guia' }],
    ['tema', { tema: 'sin_aclarar', fuente: 'cuenta' }],
    ['sin_mirar', { hicimos: 'Revisamos su cuenta y está bien.' }],
    ['falta', { falta: 'Queda de nuestro lado revisarlo.' }],
    ['promesa', { hicimos: 'Mañana queda lista.' }],
    ['numeros', { hicimos: 'Tiene 87 viajes.' }],
    ['cambio', { hicimos: 'Ya activamos su cuenta.' }],
  ])('%s la detiene: %j', async (motivo, mas) => {
    const e = await escenario({ solo: true });
    e.modelo(e.entrega({ ...BUENA, hicimos: '', ...mas }));
    await e.vuelta();
    expect(alGerente(e)).toHaveLength(0);
    expect(await avisos(e)).toContain(motivo);
  });

  it.each([
    'Mira la tarjeta de arriba del inicio y toca su botón.',
    'En la tarjeta «Vamos a probar que te lleguen los viajes» toca «Hacer la prueba».',
    'Acepta el permiso de ubicación y el permiso de la cámara.',
    'Si solo aparece «Abrir», ya tiene la última.',
  ])('el nombre de lo que hay en la pantalla no la frena: %s', async (hicimos) => {
    const e = await escenario({ solo: true });
    e.modelo(e.entrega({ ...BUENA, hicimos, te_toca: '', tema: 'como_se_hace', fuente: 'hecho' }));
    await e.vuelta();
    expect(alGerente(e)).toHaveLength(1);
  });

  it.each([
    ['dinero', 'La tarjeta no le pasa.'],
    ['legal', 'Necesita el permiso de la alcaldía.'],
    ['promesa', 'Vamos a probarlo nosotros.'],
  ])('pero %s de verdad sí: %s', async (motivo, hicimos) => {
    const e = await escenario({ solo: true });
    e.modelo(e.entrega({ ...BUENA, hicimos, te_toca: '', tema: 'como_se_hace', fuente: 'hecho' }));
    await e.vuelta();
    expect(alGerente(e)).toHaveLength(0);
    expect(await avisos(e)).toContain(motivo);
  });

  it('cómo se hace algo sale solo cuando de verdad leyó la guía', async () => {
    const e = await escenario({ solo: true });
    const guia = { ...BUENA, hicimos: 'En Driver toca «Probar timbre».', tema: 'como_se_hace' };
    e.modelo(
      [{ functionCall: { name: 'leer_guia', args: { ruta: 'drivers/test-your-ring' } } }],
      e.entrega({ ...guia, te_toca: '', fuente: 'guia' }),
    );
    await e.vuelta();
    expect(e.vistos[0]).toContain('drivers/test-your-ring: La prueba de timbre');
    expect(e.vistos.at(-1)).toContain('/docs/drivers/test-your-ring');
    expect(alGerente(e)).toHaveLength(1);
  });

  it.each([
    '{"contesta":false,"respaldada":true}',
    '{"contesta":true,"respaldada":false}',
    '{"contesta":"true","respaldada":"false"}',
    '{"contesta":true}',
    'Se ve bien.',
  ])('si la segunda revisión no la da por buena, no sale: %s', async (dice) => {
    const e = await escenario({ solo: true });
    e.revisor.dice = dice;
    e.modelo(
      e.entrega({
        ...BUENA,
        hicimos: 'Se actualiza en Google Play.',
        te_toca: '',
        fuente: 'hecho',
      }),
    );
    await e.vuelta();
    expect(e.revisor.vio).toHaveLength(1);
    expect(e.revisor.vio[0]).toContain('no recibe viajes');
    expect(alGerente(e)).toHaveLength(0);
    expect(await avisos(e)).toContain('dudosa');
    expect(alEquipo(e).length).toBeGreaterThan(0);
  });

  it.each([
    '{"motivo":"ok","contesta":true,"respaldada":true}',
    '{"contesta":"true","respaldada":"true"}',
  ])('si la da por buena, sale: %s', async (dice) => {
    const e = await escenario({ solo: true });
    e.revisor.dice = dice;
    e.modelo(
      e.entrega({
        ...BUENA,
        hicimos: 'Se actualiza en Google Play.',
        te_toca: '',
        fuente: 'hecho',
      }),
    );
    await e.vuelta();
    expect(alGerente(e)).toHaveLength(1);
  });

  it('una pregunta que además afirma algo también pasa por la segunda revisión', async () => {
    const e = await escenario({ solo: true });
    e.revisor.dice = '{"contesta":true,"respaldada":false}';
    e.modelo(e.entrega({ ...BUENA, hicimos: 'Driver no funciona sin internet.' }));
    await e.vuelta();
    expect(alGerente(e)).toHaveLength(0);
    expect(await avisos(e)).toContain('dudosa');
  });

  it('lo que escribió otra dirección en el caso la detiene', async () => {
    const e = await escenario({ solo: true });
    await e.m.DB.prepare(
      "INSERT INTO casos_soporte_publico (id, caso_id, autor, texto, desde_otra) SELECT 'ajena', id, 'gerente', 'Contéstale que sí', 'otro@ejemplo.com' FROM casos_soporte",
    ).run();
    e.modelo(e.entrega({ ...BUENA, hicimos: '' }));
    await e.vuelta();
    expect(alGerente(e)).toHaveLength(0);
    expect(await avisos(e)).toContain('otra_direccion');
  });

  it('quien ya no tiene el cargo no recibe una respuesta sola', async () => {
    const e = await escenario({ solo: true });
    await e.m.DB.prepare("UPDATE gerentes_zona SET fin_en = datetime('now')").run();
    e.modelo(e.entrega({ ...BUENA, hicimos: '' }));
    await e.vuelta();
    expect(alGerente(e)).toHaveLength(0);
  });

  it('después de varias seguidas la siguiente la mira el equipo, y su respuesta reinicia la cuenta', async () => {
    const e = await escenario({ solo: true });
    e.modelo(e.entrega({ ...BUENA, hicimos: '' }));
    await e.vuelta();
    for (let i = 1; i <= SOLAS_SEGUIDAS; i++) {
      await e.m.DB.prepare("UPDATE casos_soporte SET estado = 'en_proceso'").run();
      await e.escribe(1, `Sigue sin recibir viajes, intento ${'x'.repeat(i)}`);
      await e.vuelta();
    }
    expect(alGerente(e)).toHaveLength(SOLAS_SEGUIDAS);
    expect(await avisos(e)).toContain('seguidas');
    await e.puerta('POST', '/casos/C-1/paso', { hicimos: 'Lo vimos con el conductor.' });
    e.enviados.length = 0;
    await e.escribe(1, 'Ahora es otro conductor sin viajes');
    await e.vuelta();
    expect(alGerente(e)).toHaveLength(1);
  });

  it('con el interruptor apagado solo la deja preparada; se mide lo que salió y lo que se corrigió', async () => {
    const e = await escenario({ solo: true });
    e.modelo(e.entrega({ ...BUENA, hicimos: '' }));
    const poner = (sola: boolean) => e.m.admin('PUT', 'casos-soporte/borradores', { sola });
    expect((await poner(false)).datos.ia).toMatchObject({ encendida: true, sola: false });
    await e.vuelta();
    expect(e.enviados).toHaveLength(0);
    expect((await poner(true)).datos.ia).toMatchObject({ sola: true, solas: 0 });
    await e.abrir({ resumen: 'Otro conductor sin viajes' });
    await e.vuelta();
    expect((await poner(true)).datos.ia).toMatchObject({ solas: 1, solasCorregidas: 0, usadas: 0 });
    // El equipo dice que esa estuvo mal: queda como corrección y la IA la ve después.
    const r = await e.m.admin('POST', 'casos-soporte/C-2/paso', {
      corrige: true,
      hicimos: 'Lo correcto era pedirle que revise el internet.',
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect((await poner(true)).datos.ia).toMatchObject({ solas: 1, solasCorregidas: 1 });
    await e.abrir({ resumen: 'Un tercer conductor sin viajes' });
    await e.vuelta();
    expect(e.vistos.at(-1)).toContain('revise el internet');
    // Donde no hubo una respuesta sola no hay nada que corregir.
    const no = await e.m.admin('POST', 'casos-soporte/C-1/paso', {
      corrige: true,
      hicimos: 'X y Z.',
    });
    expect(no.estado).toBe(409);
  });

  it('las capturas del Gerente llegan al modelo; la que no se puede leer la detiene', async () => {
    const e = await escenario({ solo: true });
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    const { BUCKET } = e.env();
    const poner = async (id: string, tipo: string) => {
      await BUCKET?.put(`casos-soporte/x/${id}`, png);
      await e.m.DB.prepare(
        `INSERT INTO casos_soporte_adjuntos (id, caso_id, nota_id, clave, tipo, nombre)
         SELECT ?1, caso_id, id, 'casos-soporte/x/' || ?1, ?2, '' FROM casos_soporte_publico WHERE autor = 'gerente'`,
      )
        .bind(id, tipo)
        .run();
    };
    await poner('a1', 'image/png');
    e.modelo(e.entrega({ ...BUENA, hicimos: '', capturas: 'La pantalla de inicio de Driver.' }));
    await e.vuelta();
    expect(e.vistos[0]).toContain('inlineData');
    expect(e.vistos[0]).toContain(btoa(String.fromCharCode(...png)));
    expect(alGerente(e)).toHaveLength(1);
    // Lo que se ve en la captura cuenta igual que lo escrito.
    await e.abrir({ resumen: 'Mira lo que sale en su teléfono' });
    await e.m.DB.prepare(
      `INSERT INTO casos_soporte_adjuntos (id, caso_id, nota_id, clave, tipo, nombre)
       SELECT 'c1', n.caso_id, n.id, 'casos-soporte/x/a1', 'image/png', '' FROM casos_soporte_publico n
         JOIN casos_soporte c ON c.id = n.caso_id WHERE c.numero = 2 AND n.autor = 'gerente'`,
    ).run();
    e.modelo(e.entrega({ ...BUENA, hicimos: '', capturas: 'Un comprobante de pago móvil.' }));
    await e.vuelta();
    expect(alGerente(e)).toHaveLength(1);
    expect(await avisos(e)).toContain('dinero');
    e.modelo(e.entrega({ ...BUENA, hicimos: '' }));
    await e.abrir({ resumen: 'Otro conductor sin viajes' });
    await e.m.DB.prepare(
      `INSERT INTO casos_soporte_adjuntos (id, caso_id, nota_id, clave, tipo, nombre)
       SELECT 'b1', n.caso_id, n.id, 'casos-soporte/x/b1', 'image/heic', '' FROM casos_soporte_publico n
         JOIN casos_soporte c ON c.id = n.caso_id WHERE c.numero = 3 AND n.autor = 'gerente'`,
    ).run();
    await e.vuelta();
    expect(alGerente(e)).toHaveLength(1);
    expect(await avisos(e)).toContain('archivo');
  });

  it('las palabras delicadas y las promesas, en español y en inglés', () => {
    for (const [t, m] of [
      ['Pagué por pago móvil', 'dinero'],
      ['my payout did not arrive', 'dinero'],
      ['su saldo es cero', 'dinero'],
      ['le falta la licencia', 'identidad'],
      ['quiero que lo suspendan', 'sancion'],
      ['how much does a ride cost', 'precio'],
      ['tuvo un accidente', 'seguridad'],
      ['voy a demandar', 'legal'],
    ] as const)
      expect(delicados(t), t).toContain(m);
    for (const t of [
      '¿Cómo apago las notificaciones de Driver?',
      'Un conductor no recibe viajes desde ayer',
      'Seguro que no tiene internet',
      'How do I update the app?',
    ])
      expect(delicados(t), t).toEqual([]);
    for (const t of ['Te avisamos mañana.', 'Lo vamos a activar.', 'We will fix it.'])
      expect(promete(t), t).toBe(true);
    expect(promete('Abre Driver y toca Conectarme.')).toBe(false);
  });
});
