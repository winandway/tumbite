import { describe, expect, it } from 'vitest';
// @ts-expect-error módulo .mjs sin tipos (lo usa el guion de vistas previas)
import * as reglas from '../../../scripts/vista-previa/reglas.mjs';

/**
 * C-STRIPE-AVISOS-PODA (1 dic 2026, Gerencia; segunda vez que frena): Stripe de prueba admite 16
 * avisos (webhooks) y cada vista previa de rama crea el suyo. Las ramas que se fusionan a main y
 * nunca se borran dejaban su aviso para siempre (el 30 nov se borraron 12 a mano; el 1 dic volvió a
 * frenar). La regla: al abrir una vista previa y cada día se borran los avisos de vistas previas cuya
 * rama ya no existe o ya está entera en main; si aun así quedan menos de 3 lugares, alarma.
 */
type Aviso = { id: string; url: string; created: number };
const r = reglas as {
  urlAvisoStripe: (nombre: string) => string;
  planPodaAvisos: (
    avisos: Aviso[],
    o: {
      vivas: string[];
      existentes?: string[];
      fusionadas?: string[];
      propio?: string;
      tope?: number;
      margen?: number;
      ahora?: number;
    },
  ) => { borrar: string[]; libres: number; alarma: boolean };
  TOPE_AVISOS_STRIPE: number;
};
const DIA = 86_400;
const AHORA = 1_800_000_000;
const aviso = (nombre: string, created: number): Aviso => ({
  id: `we_${nombre}`,
  url: r.urlAvisoStripe(nombre),
  created,
});

describe('C-STRIPE-AVISOS-PODA: los avisos de Stripe de prueba de las vistas previas', () => {
  it('borra los de ramas que ya no existen o ya están en main; deja los vivos y los que no son de vistas previas', () => {
    const avisos = [
      aviso('divoox-preview-pago-dividido', 1),
      aviso('divoox-preview-gerentes-zona', AHORA - 60),
      aviso('divoox-preview-robot-c', 3),
      { id: 'we_staging', url: 'https://staging.tumbite.com/datos/stripe/aviso', created: 0 },
    ];
    const p = r.planPodaAvisos(avisos, {
      vivas: ['divoox-preview-gerentes-zona'],
      ahora: AHORA,
    });
    expect(p.borrar.sort()).toEqual([
      'we_divoox-preview-pago-dividido',
      'we_divoox-preview-robot-c',
    ]);
    expect(p.libres).toBe(r.TOPE_AVISOS_STRIPE - 2);
    expect(p.alarma).toBe(false);
  });

  it('una rama ya fusionada que nadie borró suelta su aviso a las tres horas, no a los dos días', () => {
    // Pasó el 3 dic 2026: con dos días de gracia, las ramas fusionadas y sin borrar guardaban su aviso
    // y Stripe volvió a 16 de 16. Una vuelta de vista previa dura menos de una hora.
    const p = r.planPodaAvisos([aviso('divoox-preview-fusionada', AHORA - 4 * 3600)], {
      vivas: [],
      existentes: ['divoox-preview-fusionada'],
      ahora: AHORA,
    });
    expect(p.borrar).toEqual(['we_divoox-preview-fusionada']);
    const recien = r.planPodaAvisos([aviso('divoox-preview-fusionada', AHORA - 3600)], {
      vivas: [],
      existentes: ['divoox-preview-fusionada'],
      ahora: AHORA,
    });
    expect(recien.borrar).toEqual([]);
  });

  it('un aviso de menos de tres horas no se borra aunque su rama ya esté en main: su vuelta puede estar corriendo', () => {
    // Pasó el 1 dic 2026: una rama recién subida con todo ya en main contaba como fusionada y la poda
    // le borró el aviso en medio de su vuelta (el pago con tarjeta de la comida quedó sin aviso).
    const p = r.planPodaAvisos([aviso('divoox-preview-recien', AHORA - 3600)], {
      vivas: [],
      ahora: AHORA,
    });
    expect(p.borrar).toEqual([]);
    const viejo = r.planPodaAvisos([aviso('divoox-preview-viejo', AHORA - 3 * DIA)], {
      vivas: [],
      ahora: AHORA,
    });
    expect(viejo.borrar).toEqual(['we_divoox-preview-viejo']);
  });

  it('la gracia de dos días es solo para ramas que siguen existiendo: si la rama ya se borró, su aviso se va enseguida', () => {
    // Pasó el 2 dic 2026: seis ramas se fusionaron y se borraron en horas; sus avisos tenían menos de
    // dos días, la poda no borró ninguno y Stripe llegó a 16 de 16 (ninguna vista previa podía abrirse).
    const p = r.planPodaAvisos(
      [
        aviso('divoox-preview-ya-borrada', AHORA - 3600),
        aviso('divoox-preview-existe-sin-cambios', AHORA - 3600),
      ],
      { vivas: [], existentes: ['divoox-preview-existe-sin-cambios'], ahora: AHORA },
    );
    expect(p.borrar).toEqual(['we_divoox-preview-ya-borrada']);
  });

  it('el aviso de la rama que se está abriendo nunca se borra (se rehace aparte)', () => {
    const p = r.planPodaAvisos([aviso('divoox-preview-nueva', 1)], {
      vivas: [],
      propio: 'divoox-preview-nueva',
    });
    expect(p.borrar).toEqual([]);
  });

  it('con menos de 3 lugares libres después de podar, alarma', () => {
    const vivos = Array.from({ length: 14 }, (_, i) =>
      aviso(`divoox-preview-r${i}`, AHORA - 60 - i),
    );
    const p = r.planPodaAvisos(vivos, {
      vivas: vivos.map((_, i) => `divoox-preview-r${i}`),
      ahora: AHORA,
    });
    expect(p.borrar).toEqual([]);
    expect(p.libres).toBe(2);
    expect(p.alarma).toBe(true);
    const ok = r.planPodaAvisos(vivos.slice(0, 13), {
      vivas: vivos.map((_, i) => `divoox-preview-r${i}`),
      ahora: AHORA,
    });
    expect(ok.alarma).toBe(false);
  });

  // 3 dic 2026, autorizado por Gerencia: 13 ramas activas a la vez llenaban los 13 lugares. El aviso
  // solo hace falta mientras corre la vuelta (menos de una hora) y «abrir» lo rehace en cada subida.
  it('suelta el aviso de CUALQUIER vista previa con más de 3 horas, abierta o no; nunca los de otros proyectos', () => {
    const p = r.planPodaAvisos(
      [
        aviso('divoox-preview-abierta-vieja', AHORA - 4 * 3600),
        aviso('divoox-preview-abierta-nueva', AHORA - 3600),
        { id: 'we_yadominios', url: 'https://www.yadominios.com/paymentpage.php', created: 0 },
      ],
      {
        vivas: ['divoox-preview-abierta-vieja', 'divoox-preview-abierta-nueva'],
        existentes: ['divoox-preview-abierta-vieja', 'divoox-preview-abierta-nueva'],
        ahora: AHORA,
      },
    );
    expect(p.borrar).toEqual(['we_divoox-preview-abierta-vieja']);
  });

  it('la rama ya fusionada en main suelta su aviso al instante, sin esperar las 3 horas', () => {
    const p = r.planPodaAvisos([aviso('divoox-preview-fusionada-recien', AHORA - 600)], {
      vivas: ['divoox-preview-fusionada-recien'],
      existentes: ['divoox-preview-fusionada-recien'],
      fusionadas: ['divoox-preview-fusionada-recien'],
      ahora: AHORA,
    });
    expect(p.borrar).toEqual(['we_divoox-preview-fusionada-recien']);
  });
});
