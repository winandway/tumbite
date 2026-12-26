import type { Idioma } from '@tumbite/compartido';
import { Insignia } from './diseno/Insignia';
import { fechaSuper } from './horario';
import './bonoBienvenida.css';

/**
 * C-TIMBRE-BIENVENIDA (18 dic 2026, Richard por Gerencia): en la ficha del conductor, «Timbre: probado ✓ /
 * falló / sin probar» con su fecha, la versión de su app y, si falló, por qué. Sale de la prueba del
 * propio conductor (la de bienvenida) y de la de la ciudad: lo que importa es si alguna vez le llegó.
 * Una sola pieza; el servidor manda el diagnóstico (`timbreDeConductor`).
 */
export type TimbreConductor = {
  estado: 'verificado' | 'fallo' | 'sin_probar' | 'en_curso';
  en: string | null;
  segundos: number | null;
  versionApp: string | null;
  diagnostico:
    | 'ok'
    | 'esperando'
    | 'en_curso'
    | 'sin_aviso'
    | 'aviso_fallo'
    | 'aviso_llego_sin_oferta'
    | 'vista_sin_aceptar'
    | 'sin_senal'
    | 'abandonada'
    | null;
  intentos: number;
  origen: 'bienvenida' | 'ciudad' | 'equipo' | 'automatica' | null;
  canalOfertas: boolean | null;
};

const TEXTO = {
  es: {
    etiqueta: 'Timbre',
    probado: 'Probado ✓',
    fallo: 'Falló',
    sinProbar: 'Sin probar',
    enCurso: 'Probando ahora',
    llego: (cuando: string, s: number | null) =>
      `le llegó el ${cuando}${s != null ? ` y respondió en ${s} s` : ''}`,
    version: (v: string) => `app ${v}`,
    origen: {
      bienvenida: 'prueba de bienvenida',
      ciudad: 'prueba de la ciudad',
      equipo: 'carrera de prueba',
      automatica: 'carrera de prueba automática',
    },
    sinProbarDetalle: 'Todavía no se probó que le suene el timbre de las ofertas.',
    enCursoDetalle: 'La oferta de prueba está en su pantalla.',
    porque: {
      sin_aviso: 'no tiene un celular registrado para avisos',
      aviso_fallo: 'el servicio de avisos no pudo entregarla',
      aviso_llego_sin_oferta:
        'el aviso llegó pero la app no mostró la oferta (app cerrada, sin internet o sonido apagado)',
      vista_sin_aceptar: 'la oferta salió en su pantalla pero no tocó Aceptar',
      sin_senal: 'no hay señal de que haya llegado',
    } as Record<string, string>,
    intentos: (n: number) => (n === 1 ? '1 intento' : `${n} intentos`),
  },
  en: {
    etiqueta: 'Ring test',
    probado: 'Tested ✓',
    fallo: 'Failed',
    sinProbar: 'Not tested',
    enCurso: 'Testing now',
    llego: (cuando: string, s: number | null) =>
      `it reached them on ${cuando}${s != null ? ` and they answered in ${s} s` : ''}`,
    version: (v: string) => `app ${v}`,
    origen: {
      bienvenida: 'welcome test',
      ciudad: 'city test',
      equipo: 'test ride',
      automatica: 'automatic test ride',
    },
    sinProbarDetalle: 'The offer ring has not been tested on their phone yet.',
    enCursoDetalle: 'The test offer is on their screen.',
    porque: {
      sin_aviso: 'no phone registered for notifications',
      aviso_fallo: 'the notification service could not deliver it',
      aviso_llego_sin_oferta:
        'the notification arrived but the app did not show the offer (app closed, offline or sound off)',
      vista_sin_aceptar: 'the offer showed on their screen but they did not tap Accept',
      sin_senal: 'there is no sign it arrived',
    } as Record<string, string>,
    intentos: (n: number) => (n === 1 ? '1 attempt' : `${n} attempts`),
  },
} as const;

export function TimbreBienvenidaLinea({
  timbre,
  idioma,
}: {
  timbre?: TimbreConductor | null;
  idioma: Idioma;
}) {
  if (!timbre) return null;
  const t = idioma === 'en' ? TEXTO.en : TEXTO.es;
  const cuando = timbre.en ? fechaSuper(timbre.en, idioma, { estilo: 'fecha' }) : '';
  const cabeza =
    timbre.estado === 'verificado'
      ? t.probado
      : timbre.estado === 'fallo'
        ? t.fallo
        : timbre.estado === 'en_curso'
          ? t.enCurso
          : t.sinProbar;
  const tono =
    timbre.estado === 'verificado'
      ? 'hecho'
      : timbre.estado === 'fallo'
        ? 'problema'
        : timbre.estado === 'en_curso'
          ? 'pendiente'
          : 'apagado';
  const detalle =
    timbre.estado === 'verificado'
      ? t.llego(cuando, timbre.segundos)
      : timbre.estado === 'fallo'
        ? `${cuando} · ${t.porque[timbre.diagnostico ?? 'sin_senal'] ?? t.porque.sin_senal}`
        : timbre.estado === 'en_curso'
          ? t.enCursoDetalle
          : t.sinProbarDetalle;
  const extra = [
    timbre.versionApp ? t.version(timbre.versionApp) : null,
    timbre.origen ? t.origen[timbre.origen] : null,
    timbre.intentos > 1 ? t.intentos(timbre.intentos) : null,
  ].filter(Boolean);
  return (
    <p
      className="bono-bienvenida timbre-bienvenida"
      data-testid="timbre-bienvenida"
      data-estado={timbre.estado}
    >
      <span>{t.etiqueta}:</span> <Insignia tono={tono}>{cabeza}</Insignia>{' '}
      <span className="bono-detalle">
        {detalle}
        {extra.length ? ` · ${extra.join(' · ')}` : ''}
      </span>
    </p>
  );
}
