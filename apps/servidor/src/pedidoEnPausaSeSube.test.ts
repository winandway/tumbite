import { describe, expect, it } from 'vitest';
import { subirA } from './pruebas/motoVe';
import { escenarioPedido } from './pruebas/pedidoSeSube';
import { vencerPedidos } from './pedidosReemplazo';

/**
 * C-PEDIDO-SE-SUBE (27 dic 2026) — todos los países. En pausa porque venció el plazo de la cédula o la
 * cara: con Driver YA publicada (0.1.197 y 0.1.200), la tarjeta del inicio abre el asistente en ESA foto,
 * con su botón, el servidor la recibe y la pausa se levanta. Aquí se repite lo que decide esa app
 * (`papeles/logica.ts` y `AsistentePapeles.tsx`) con lo que contesta el servidor.
 */
type Foto = { estado: string; motivo: string } | null;
type Vista = {
  asistente: boolean;
  plazo: { estado: string };
  consentimiento: boolean;
  puedeEnviar: boolean;
  pasos: { paso: string; papel: string; opcional: boolean; foto: Foto }[];
  papeles: { papel: string; estado: string; motivo: string }[];
};
const ORDEN = [
  'cara',
  'doc_frente',
  'doc_reverso',
  'licencia_frente',
  'licencia_reverso',
  'seguro',
];
const PIEZAS = [
  { clave: 'cedula', paso: 'doc_frente', falta: 'identidad', columna: 'doc_frente' },
  { clave: 'cara', paso: 'cara', falta: 'cara', columna: 'selfie' },
  // La licencia no lleva tarjeta en «qué te falta»: la suya es «Hay que repetir una foto» (`tarjeta`).
  { clave: 'licencia', paso: 'licencia_frente', falta: null, columna: 'licencia' },
] as const;

/** `tarjetaPapeles` de la app publicada: ¿sale «Hay que repetir una foto», con «Repetirla» y su motivo? */
const tarjeta = (v: Vista) =>
  v.asistente && v.plazo.estado !== 'vencido'
    ? (v.papeles.find((p) => p.estado === 'repetir')?.motivo ?? null)
    : null;

/** Lo que enseña el asistente publicado al abrirse: el paso donde se para y su botón principal. */
function alAbrir(v: Vista) {
  const estado = (papel: string) => v.papeles.find((p) => p.papel === papel)?.estado;
  const p = [...v.pasos]
    .sort((a, b) => ORDEN.indexOf(a.paso) - ORDEN.indexOf(b.paso))
    .find((x) => !x.opcional && x.foto?.estado !== 'vigente' && estado(x.papel) !== 'aprobado');
  if (!p) return { paso: null, boton: v.puedeEnviar ? 'Enviar a revisión' : 'Ir al inicio' };
  // El permiso de la cara solo se pide cuando no hay foto («horma»), nunca en «repetir».
  const pide = p.paso === 'cara' && !v.consentimiento && !p.foto;
  return { paso: p.paso, boton: pide ? 'Acepto y sigo' : 'Tomar foto' };
}

async function enPausa(
  x: (typeof PIEZAS)[number],
  o: { kyc: string; foto: 'ninguna' | 'suya' | 'releida'; permiso: boolean },
) {
  const s = await escenarioPedido('moto');
  await s.q(
    `INSERT INTO kyc (usuario_id, estado, doc_frente, selfie, enviado_en, consentimiento_en)
     VALUES (?1, ?2, 'kyc/doc', 'kyc/cara', CASE WHEN ?2 = 'sin_enviar' THEN NULL ELSE datetime('now', '-20 days') END, ?3)
     ON CONFLICT(usuario_id) DO UPDATE SET estado = excluded.estado, doc_frente = excluded.doc_frente,
       selfie = excluded.selfie, enviado_en = excluded.enviado_en, consentimiento_en = excluded.consentimiento_en`,
    s.cond.id,
    o.kyc,
    o.permiso ? '2026-11-20 10:00:00' : null,
  );
  await s.q('DELETE FROM verificacion_fotos WHERE conductor_id = ?', s.cond.id);
  // Lo demás ya lo tiene: así el asistente no se para antes en otra foto.
  const foto = (paso: string, clave: string) =>
    s.q(
      "INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, ia_color) VALUES (?, ?, ?, ?, 'US', 'verde')",
      `f-${paso}-${Math.random()}`,
      s.cond.id,
      paso,
      clave,
    );
  for (const p of ORDEN) if (p !== x.paso) await foto(p, `verificacion/x/${p}`);
  if (o.foto === 'suya') await foto(x.paso, `verificacion/x/${x.paso}`);
  expect((await s.pedir(x.clave)).estado).toBe(200);
  // El sistema lee la foto de antes y le crea su fila después de pedida (no es una foto nueva).
  if (o.foto === 'releida') await foto(x.paso, `kyc/${x.columna}`);
  await s.q(
    "UPDATE pedidos_reemplazo SET creado_en = datetime('now', '-9 days'), vence_en = datetime('now', '-2 days')",
  );
  await vencerPedidos(s.env, s.m.DB);
  expect(await s.pausas(), 'quedó en pausa').toBe(1);
  const ver = async () =>
    (await s.yo('/datos/conductor/verificacion?opcionales=1')).datos as unknown as Vista;
  return { ...s, ver };
}

describe('C-PEDIDO-SE-SUBE: en pausa por la cédula o la cara, con la app publicada', () => {
  for (const x of PIEZAS)
    for (const kyc of ['aprobado', 'pendiente', 'rechazado', 'sin_enviar'])
      for (const foto of ['ninguna', 'suya', 'releida'] as const)
        for (const permiso of [true, false])
          it(`${x.clave}, identidad ${kyc}, foto ${foto}, ${permiso ? 'con' : 'sin'} permiso`, async () => {
            const s = await enPausa(x, { kyc, foto, permiso });
            // Con foto o ya decidida, la tarjeta de siempre; si nunca la mandó, la de «qué te falta».
            const t = tarjeta(await s.ver());
            if (foto !== 'ninguna' || kyc === 'aprobado' || kyc === 'pendiente')
              if (x.falta || foto !== 'ninguna') expect(t).toBe('La foto salió borrosa');
            expect(t !== null || x.falta !== null, 'hay una tarjeta que tocar').toBe(true);
            if (x.falta)
              expect((await s.faltas())[0], 'la primera tarjeta tiene botón').toMatchObject({
                clave: x.falta,
                quien: 'conductor',
              });
            const v = await s.ver();
            // «Repetir», o «falta» si nunca hubo foto: con cualquiera de los dos hay botón.
            const papel = v.pasos.find((p) => p.paso === x.paso)?.papel;
            expect(v.papeles.find((p) => p.papel === papel)?.estado).toMatch(
              /^(repetir|pendiente)$/,
            );
            let a = alAbrir(v);
            expect(a.paso, 'se abre en la foto pedida').toBe(x.paso);
            if (a.boton === 'Acepto y sigo') {
              await s.m.llamar('POST', '/datos/kyc/consentimiento', { acepto: true }, s.cond.token);
              a = alAbrir(await s.ver());
              expect(a.paso).toBe(x.paso);
            }
            expect(a.boton).toBe('Tomar foto');
            const r = await subirA(
              { m: s.m } as never,
              `/datos/conductor/verificacion/foto/${x.paso}?origen=camara`,
              s.cond.token,
            );
            expect(r.estado).toBe(201);
            expect(await s.abiertos()).toBe(0);
            expect(await s.pausas(), 'vuelve a trabajar').toBe(0);
            expect(alAbrir(await s.ver()).paso, 'no se la pide otra vez').not.toBe(x.paso);
          });

  it('sin pausa también sale la tarjeta, y al llegar la foto el país vuelve a lo suyo', async () => {
    for (const x of PIEZAS) {
      const s = await escenarioPedido('moto');
      const ver = async () =>
        (await s.yo('/datos/conductor/verificacion?opcionales=1')).datos as unknown as Vista;
      await s.q(
        "INSERT INTO kyc (usuario_id, estado, consentimiento_en) VALUES (?, 'aprobado', datetime('now')) ON CONFLICT(usuario_id) DO UPDATE SET estado = 'aprobado', consentimiento_en = excluded.consentimiento_en",
        s.cond.id,
      );
      expect((await ver()).asistente, 'Estados Unidos no usa el asistente').toBe(false);
      // Lo del vehículo tiene su propia tarjeta: no enciende la de los papeles.
      await s.pedir('foto_placa');
      expect((await ver()).asistente).toBe(false);
      await s.pedir(x.clave);
      expect(tarjeta(await ver()), x.clave).toBe('La foto salió borrosa');
      expect(await s.pausas()).toBe(0);
      const r = await subirA(
        { m: s.m } as never,
        `/datos/conductor/verificacion/foto/${x.paso}?origen=camara`,
        s.cond.token,
      );
      expect(r.estado).toBe(201);
      expect((await ver()).asistente).toBe(false);
    }
  });
});
