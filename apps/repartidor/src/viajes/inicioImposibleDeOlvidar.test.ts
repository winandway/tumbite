import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CANAL_AVISOS,
  CANAL_OFERTAS,
  CANAL_SIN_INICIAR,
  canalPedidos,
  canalSinIniciar,
} from '@tumbite/compartido';
import { crearRecordatorio, llegoLejosDelPunto, loQueSeVigila } from './recordatorioLogica';
import { TEXTOS_MAPA_VIAJE } from './textosMapa';

/**
 * C-INICIO-IMPOSIBLE-DE-OLVIDAR (26 dic 2026, orden de Richard; todos los países, viajes de
 * pasajeros). Entre «Llegué» e «Iniciar viaje» no hay mapa de manejo ni ruta; el botón va en negro
 * hasta iniciar y en verde con el viaje en curso; y si rueda sin iniciar, suena, vibra y se ve.
 */
const leer = (r: string) => readFileSync(join(import.meta.dirname, '..', r), 'utf8');
const viaje = leer('viajes/ViajeActivo.tsx');
const espera = leer('viajes/ViajeSinIniciar.tsx');
const inicio = leer('Inicio.tsx');

const PUNTO = { lat: 10.5, lng: -66.9 };
const aMetros = (m: number) => ({ lat: PUNTO.lat + m / 111_195, lng: PUNTO.lng });
const TEXTOS = { titulo: 'No has iniciado el viaje', cuerpo: 'Desliza' };

function montar(guardado: string | null = null) {
  const e = {
    delante: true,
    sigue: true,
    colgada: false,
    reloj: 0,
    sono: 0,
    aviso: [] as string[],
    comoSale: 'sale' as 'sale' | 'colgado' | 'falla',
    callo: 0,
    disco: guardado,
  };
  let escrituras = 0;
  const r = crearRecordatorio({
    delante: () => e.delante,
    avisarDelante: () => void e.sono++,
    avisarDetras: (v) => {
      if (e.comoSale === 'colgado') return new Promise<void>(() => undefined);
      if (e.comoSale === 'falla') return Promise.reject(new Error('sin permiso'));
      e.aviso.push(v.textos.titulo);
    },
    ahora: () => e.reloj,
    sigue: () => (e.colgada ? new Promise<boolean>(() => undefined) : Promise.resolve(e.sigue)),
    callar: () => void e.callo++,
    guardar: (t) => {
      escrituras++;
      e.disco = t;
    },
    leer: async () => e.disco,
  });
  const rodar = async (desde: number, hasta: number, seg: number) => {
    for (let m = desde, s = seg; m <= hasta; m += 10, s++)
      await r.lectura({ ...aMetros(m), en: s * 1000, precisionM: 8, velocidad: 10 });
  };
  return { e, r, rodar, escrituras: () => escrituras };
}
const V = { viajeId: 'v1', llegada: PUNTO, recogida: PUNTO, textos: TEXTOS };

describe('C-INICIO-IMPOSIBLE-DE-OLVIDAR · el recordatorio en Driver', () => {
  it('con la app a la vista suena y muestra la franja; detrás, una notificación; cuatro en total', async () => {
    const { e, r, rodar } = montar();
    await r.fijar(V);
    await rodar(0, 400, 1);
    expect(e.sono).toBe(1);
    expect(r.rodando()).toBe(true);
    e.delante = false;
    await rodar(410, 6000, 42);
    expect(e.aviso).toHaveLength(3);
    expect(e.sono).toBe(1);
  });

  it('al iniciar (o soltar) se calla, se quita la franja y ya no vuelve a sonar', async () => {
    const { e, r, rodar } = montar();
    await r.fijar(V);
    await rodar(0, 300, 1);
    await r.fijar(null);
    expect(e.callo).toBe(1);
    expect(r.rodando()).toBe(false);
    expect(e.disco).toBeNull();
    await rodar(310, 2000, 40);
    expect(e.sono).toBe(1);
  });

  it('si Android cierra la app, la tarea de fondo sigue vigilando y no empieza la cuenta de nuevo', async () => {
    const a = montar();
    await a.r.fijar(V);
    await a.rodar(0, 6000, 1);
    expect(a.e.sono).toBe(4);
    const b = montar(a.e.disco);
    b.e.delante = false;
    await b.rodar(6010, 9000, 700);
    expect(b.e.aviso).toHaveLength(0);
    // Y con el viaje a medio vigilar, sí avisa desde atrás.
    const c = montar(JSON.stringify({ viaje: V, vigilancia: { ...VACIA } }));
    c.e.delante = false;
    await c.rodar(0, 300, 1);
    expect(c.e.aviso).toHaveLength(1);
  });

  it('cancelan el viaje con Driver detrás: ni un aviso más, no completa los cuatro', async () => {
    const { e, r, rodar } = montar();
    await r.fijar(V);
    e.delante = false;
    await rodar(0, 300, 0);
    expect(e.aviso).toHaveLength(1);
    // El pasajero canceló: la pantalla no se entera (está detrás); lo dice el servidor.
    e.sigue = false;
    await rodar(310, 3000, 31);
    expect(e.aviso).toHaveLength(1);
    expect(r.rodando()).toBe(false);
    expect(e.disco).toBeNull();
    // Y si el servidor avisa que el viaje ya no es suyo, se apaga en ese momento.
    const fondo = leer('ubicacionFondo.ts');
    const i = fondo.indexOf('function avisarPerdido');
    expect(fondo.slice(i, i + 260)).toContain('fijarViajeSinIniciar(null)');
    expect(fondo).toContain('fijarPreguntaSigue(sigueSinIniciar)');
  });

  it('«Llegué» sin señal: mide desde la primera lectura precisa', async () => {
    const { e, r, rodar } = montar();
    await r.fijar({ ...V, llegada: null });
    await r.lectura({ ...aMetros(900), en: 500, precisionM: 300 });
    await rodar(0, 140, 1);
    expect(e.sono).toBe(0);
    await rodar(150, 300, 20);
    expect(e.sono).toBe(1);
  });

  it('detrás, la tarea espera al aviso: si terminara antes, Android congela la app y el aviso se pierde', () => {
    const fondo = leer('ubicacionFondo.ts');
    const tarea = fondo.slice(fondo.indexOf('defineTask(TAREA_UBICACION'));
    expect(tarea.slice(0, tarea.indexOf('\n});'))).toContain(
      'await esperarTarea(envio, recordatorio);',
    );
    expect(leer('viajes/recordatorioInicio.ts')).toContain(
      'await Notifications.scheduleNotificationAsync',
    );
  });

  it('la pregunta al servidor se queda colgada: la lectura siguiente saca el aviso, una sola vez', async () => {
    const { e, r } = montar();
    await r.fijar(V);
    e.delante = false;
    e.colgada = true;
    const a = (m: number, s: number) => {
      e.reloj = s * 1000;
      return r.lectura({ ...aMetros(m), en: s * 1000, precisionM: 8, velocidad: 10 });
    };
    await a(200, 1);
    void a(350, 16);
    await a(360, 17);
    expect(e.aviso).toHaveLength(0);
    // Cortado a la mitad, el aviso todavía no está gastado en el teléfono.
    expect(JSON.parse(e.disco!).vigilancia.avisos).toBe(0);
    await a(500, 32);
    await a(510, 33);
    expect(e.aviso).toHaveLength(1);
  });

  it('el aviso mismo se queda colgado o falla: no cuenta como dado y la lectura siguiente lo intenta', async () => {
    const { e, r } = montar();
    await r.fijar(V);
    e.delante = false;
    const a = (m: number, s: number) => {
      e.reloj = s * 1000;
      return r.lectura({ ...aMetros(m), en: s * 1000, precisionM: 8, velocidad: 10 });
    };
    e.comoSale = 'colgado';
    await a(200, 1);
    void a(350, 16);
    void a(500, 31);
    await Promise.resolve();
    expect(e.aviso).toHaveLength(0);
    expect(JSON.parse(e.disco!).vigilancia.avisos).toBe(0);
    e.comoSale = 'falla';
    // El de la lectura 31 no quedó a medias: ya venció y este intenta de nuevo.
    await expect(a(650, 46)).rejects.toThrow('sin permiso');
    expect(JSON.parse(e.disco!).vigilancia.avisos).toBe(0);
    e.comoSale = 'sale';
    await a(800, 61);
    expect(e.aviso).toHaveLength(1);
    expect(JSON.parse(e.disco!).vigilancia.avisos).toBe(1);
    // Contado una sola vez: el siguiente toca a los 30 segundos.
    await a(950, 76);
    expect(e.aviso).toHaveLength(1);
    await a(1100, 91);
    expect(e.aviso).toHaveLength(2);
  });

  it('el aviso de fondo sale por su propio canal, que suena y vibra, creado antes de usarlo', () => {
    const c = canalSinIniciar('No has iniciado el viaje', 7);
    expect(c).toMatchObject({ importance: 7, sound: 'oferta.wav', enableVibrate: true });
    expect(c.vibrationPattern.filter((ms) => ms > 0).length).toBeGreaterThanOrEqual(3);
    // Android no deja cambiar un canal ya creado: no puede ser uno de los que ya existen.
    expect([CANAL_AVISOS, CANAL_OFERTAS]).not.toContain(CANAL_SIN_INICIAR);
    expect(canalPedidos(undefined, 7)).not.toHaveProperty('vibrationPattern');
    const pieza = leer('viajes/recordatorioInicio.ts');
    const crea = pieza.indexOf('canalSinIniciar(nombre, Notifications.AndroidImportance.MAX)');
    expect(crea).toBeGreaterThan(0);
    const avisa = pieza.indexOf('const channelId = await canalListo(');
    expect(avisa).toBeGreaterThan(crea);
    expect(pieza.indexOf('trigger: { channelId }')).toBeGreaterThan(avisa);
    expect(leer('../app.json')).toContain('./assets/sonidos/oferta.wav');
  });

  it('no escribe en el teléfono con cada lectura (solo al fijar y al avisar)', async () => {
    const { r, rodar, escrituras } = montar();
    await r.fijar(V);
    await rodar(0, 6000, 1);
    expect(escrituras()).toBe(5);
  });

  it('solo se vigila un viaje de pasajeros en «Llegué»', () => {
    const v = { id: 'v1', estado: 'conductor_llego', origen_lat: 1, origen_lng: 2 };
    expect(loQueSeVigila(v, false, TEXTOS)).toEqual({
      viajeId: 'v1',
      llegada: null,
      recogida: { lat: 1, lng: 2 },
      textos: TEXTOS,
    });
    expect(loQueSeVigila(v, true, TEXTOS)).toBeNull();
    for (const estado of ['asignado', 'en_curso', 'terminado'])
      expect(loQueSeVigila({ ...v, estado }, false, TEXTOS)).toBeNull();
    expect(loQueSeVigila(null, false, TEXTOS)).toBeNull();
  });

  it('las lecturas llegan de la pantalla y de la tarea de fondo', () => {
    expect(inicio).toContain('lecturaParaRecordatorio(p);');
    expect(leer('ubicacionFondo.ts')).toContain(
      'Promise.all(locations.map((l) => lecturaParaRecordatorio(l)))',
    );
    expect(inicio).toContain('void fijarViajeSinIniciar(v)');
    // El aviso nunca inicia el viaje: esta pieza no conoce ni los pasos ni el servidor.
    for (const f of ['viajes/recordatorioLogica.ts', 'viajes/recordatorioInicio.ts'])
      expect(leer(f)).not.toMatch(/api\.|pedir\(|'iniciar'/);
  });
});

const VACIA = {
  previa: null,
  seguidas: 0,
  avisos: 0,
  ultimoAvisoEn: null,
  pasoPorRecogida: false,
  rodando: false,
};

describe('C-INICIO-IMPOSIBLE-DE-OLVIDAR · la pantalla «Viaje sin iniciar»', () => {
  it('sin iniciar no se monta el mapa de manejo, ni el letrero, ni se pide la ruta', () => {
    const si = viaje.indexOf('{sinIniciar ? (');
    const pantalla = viaje.indexOf('<ViajeSinIniciar', si);
    const no = viaje.indexOf(') : (', pantalla);
    const mapa = viaje.indexOf('<MapaViaje', no);
    const letrero = viaje.indexOf('<LetreroViaje', mapa);
    expect(si).toBeGreaterThan(0);
    expect(pantalla).toBeGreaterThan(si);
    expect(mapa).toBeGreaterThan(no);
    expect(letrero).toBeGreaterThan(mapa);
    // Los dos viven dentro de la rama «ya no está sin iniciar», y son los únicos.
    expect(viaje.slice(no, letrero)).not.toMatch(/\n {8}\)\}/);
    expect(viaje.match(/<MapaViaje/g)).toHaveLength(1);
    expect(viaje).toContain('yo: sinIniciar ? null : yo,');
    expect(viaje).toContain("Platform.OS !== 'web' && !hojaAbierta && !sinIniciar");
    // «Navegar» sigue sin salir en «Llegué».
    expect(viaje).toContain("!hojaAbierta && viaje.estado !== 'conductor_llego' && !enParada");
  });

  it('sale solo en «Llegué» y solo con pasajeros: al iniciar vuelve el mapa, también sin señal', () => {
    // El estado que mira es el del viaje CON los pasos guardados: sin señal cambia al deslizar.
    expect(viaje).toContain('const sinIniciar = estaSinIniciar(viaje.estado, esEnvio);');
    expect(inicio).toContain('viajeConPasosGuardados(viajeActivo, sinSenal.fila)');
    expect(inicio).toMatch(/viaje=\{viajeMostrado\}/);
  });

  it('el punto de recogida se ofrece solo si marcó «Llegué» lejos, en un mapa quieto y sin ruta', () => {
    const v = { id: 'v', estado: 'conductor_llego', origen_lat: PUNTO.lat, origen_lng: PUNTO.lng };
    const llegada = { ...PUNTO, enPunto: true };
    expect(llegoLejosDelPunto({ ...v, llegada: { ...llegada, lejos: true } }, PUNTO)).toBe(true);
    expect(llegoLejosDelPunto({ ...v, llegada: { ...llegada, lejos: false } }, aMetros(900))).toBe(
      false,
    );
    // Sin señal: por dónde está.
    expect(llegoLejosDelPunto(v, aMetros(900))).toBe(true);
    expect(llegoLejosDelPunto(v, aMetros(100))).toBe(false);
    expect(espera).toContain('testID="viaje-ver-punto"');
    const mapa = espera.slice(
      espera.indexOf('<Mapa'),
      espera.indexOf('/>', espera.indexOf('<Mapa')),
    );
    expect(mapa).toContain('vistaPrevia');
    expect(mapa).toContain('yo={mapa.yo}');
    expect(mapa).not.toMatch(/ruta=|casa=\{|manejando/);
  });

  it('negro hasta iniciar, verde con el viaje en curso; los envíos conservan su azul', () => {
    const tono = (id: string) => {
      const i = viaje.indexOf(`testID="${id}"`);
      expect(i, id).toBeGreaterThan(0);
      return viaje.slice(viaje.lastIndexOf('tono=', i), i);
    };
    for (const id of ['viaje-llegue', 'viaje-iniciar'])
      expect(tono(id), id).toContain("esEnvio ? 'logistica' : 'neutro'");
    expect(tono('viaje-iniciar-pin')).toContain('"neutro"');
    expect(tono('viaje-terminar')).toContain("esEnvio ? 'logistica' : 'exito'");
    for (const id of ['bajo-antes-si', 'viaje-parada-llegue', 'viaje-parada-seguir'])
      expect(tono(id), id).toContain('"exito"');
  });

  it('dice «Viaje sin iniciar» y qué hacer, en español y en inglés', () => {
    expect(TEXTOS_MAPA_VIAJE.es.sinIniciar).toBe('Viaje sin iniciar');
    expect(TEXTOS_MAPA_VIAJE.en.sinIniciar).toBe('Ride not started');
    for (const x of ['t.sinIniciar', 't.sinIniciarAyuda', 't.recordatorioTitulo'])
      expect(espera).toContain(`{${x}}`);
    expect(espera).toContain('testID="viaje-espera"');
  });

  it('un viaje para otra persona ya no pide código; el de un menor sí', () => {
    expect(viaje).toContain(
      'const conCodigo = Number(viaje.pin_requerido) === 1 || Boolean(viaje.menor_nombre);',
    );
    // El «ya va contigo» que manda el servidor a las Driver viejas no salta «Llegué» en esta.
    expect(viaje).toContain('const abordaje = conCodigo && viaje.abordaje_confirmado === true');
  });
});
