// C-PLANTILLA-UTILITY (6 dic 2026, orden de Richard): ninguna plantilla de WhatsApp del repositorio
// lleva una palabra que Meta lea como promoción («regalo», «bono», «gratis»…), en español ni en inglés.
import { describe, expect, it } from 'vitest';
import { palabrasProhibidasEn } from './plantillaPalabras';
import { TODAS_LAS_PLANTILLAS } from './whatsappPlantillaFalta';
import {
  AVISO,
  LEGADO_CON_PALABRA_PROHIBIDA,
  PLANTILLAS_AVISOS,
  REEMPLAZO_UTILITY,
  plantillaParaMandar,
} from './whatsappPlantillasAvisos';

// Las mismas que sigue el servidor (PLANTILLAS_SEGUIDAS en whatsappFalta.ts), sin importar ese archivo.
const PLANTILLAS_SEGUIDAS = [...TODAS_LAS_PLANTILLAS, ...PLANTILLAS_AVISOS];
type EstadoPlantilla = { estado: string; categoria: string | null };
// La misma regla que plantillaUsable (whatsappFalta.ts): aprobada y UTILITY.
const plantillaUsable = (e: EstadoPlantilla) =>
  e.estado === 'APPROVED' && e.categoria === 'UTILITY';
type ConTexto = { nombre: string; idioma: string; cuerpo?: string; boton?: { texto: string } };
const textoDe = (p: ConTexto) => [p.cuerpo ?? '', p.boton?.texto ?? ''].join(' ');

describe('C-PLANTILLA-UTILITY: palabras prohibidas', () => {
  it('ninguna plantilla seguida por el servidor lleva una palabra prohibida', () => {
    const malas = (PLANTILLAS_SEGUIDAS as readonly ConTexto[])
      .filter((p) => !LEGADO_CON_PALABRA_PROHIBIDA.includes(p.nombre))
      .map((p) => ({ p: `${p.nombre} (${p.idioma})`, palabras: palabrasProhibidasEn(textoDe(p)) }))
      .filter((x) => x.palabras.length > 0);
    expect(malas).toEqual([]);
  });

  it('la lista de viejas con palabra prohibida no crece y cada una tiene su variante limpia', () => {
    expect([...LEGADO_CON_PALABRA_PROHIBIDA]).toEqual([AVISO.bonoMeta]);
    for (const vieja of LEGADO_CON_PALABRA_PROHIBIDA) {
      const nueva = REEMPLAZO_UTILITY[vieja as keyof typeof REEMPLAZO_UTILITY];
      expect(nueva).toBeTruthy();
      for (const p of PLANTILLAS_AVISOS.filter((x) => x.nombre === nueva))
        expect(palabrasProhibidasEn(textoDe(p))).toEqual([]);
    }
  });

  it('detecta las palabras en español y en inglés (regalo, bono, gratis, gift, free, 🎁…)', () => {
    for (const t of [
      'Te regalamos saldo',
      'tu regalo de bienvenida',
      'viaje gratis',
      'tu bono',
      'bienvenida de 5 USD',
      'tarjeta regalo',
      'promoción',
      'oferta',
      'descuento',
      'aprovecha',
      'no te lo pierdas',
      'últimos días',
      'campaña',
      'a free ride',
      'your gift',
      'bonus added',
      'special offer',
      'discount',
      "don't miss",
      'last days',
      'campaign',
      'listo 🎁',
    ])
      expect(palabrasProhibidasEn(t), t).not.toEqual([]);
    expect(palabrasProhibidasEn('Tu conductor ya llegó a tu punto de recogida.')).toEqual([]);
  });
});

describe('C-PLANTILLA-UTILITY: la variante aprobada sale primero', () => {
  const estado = (aprobadas: string[]) => async (d: { nombre: string; idioma: string }) =>
    ({
      estado: aprobadas.includes(d.nombre) ? 'APPROVED' : 'PENDING',
      categoria: 'UTILITY',
      motivo: null,
      actualizadoEn: '',
      fuente: 'equipo',
    }) as EstadoPlantilla;

  it('si la variante está aprobada como UTILITY, sale la variante', async () => {
    const d = await plantillaParaMandar(
      AVISO.bonoMeta,
      'es',
      estado([AVISO.metaCumplida, AVISO.bonoMeta]),
      plantillaUsable,
    );
    expect(d?.nombre).toBe(AVISO.metaCumplida);
  });

  it('si la variante no está aprobada, sale la vieja; si ninguna, nada', async () => {
    expect(
      (
        await plantillaParaMandar(
          AVISO.ciudadAbierta,
          'en',
          estado([AVISO.ciudadAbierta]),
          plantillaUsable,
        )
      )?.nombre,
    ).toBe(AVISO.ciudadAbierta);
    expect(
      await plantillaParaMandar(AVISO.ciudadAbierta, 'es', estado([]), plantillaUsable),
    ).toBeNull();
  });

  it('una plantilla que Meta pasó a MARKETING nunca sale', async () => {
    const marketing = async () =>
      ({
        estado: 'APPROVED',
        categoria: 'MARKETING',
        motivo: null,
        actualizadoEn: '',
        fuente: 'equipo',
      }) as EstadoPlantilla;
    expect(
      await plantillaParaMandar(AVISO.ciudadAbierta, 'es', marketing, plantillaUsable),
    ).toBeNull();
  });
});
