import { useState } from 'react';
import { Lock } from 'lucide-react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { SelectorCiudad, zonasConPais } from './SelectorCiudad';
import { errorEnPalabras } from './CasosFormularios';
import { type BorradorCaso, type CasoDeEquipo, type MedidaIa, numeroCaso } from './casosTipos';
import './casos.css';

/**
 * C-CASOS-SOPORTE-BORRADOR (30 dic 2026, fase 0 aprobada por Richard) — todos los países. La respuesta que
 * la IA deja preparada para un caso: se manda tal cual, se corrige antes o se descarta. Nunca sale sola.
 */
const T = {
  es: {
    titulo: 'Respuesta preparada por la IA',
    sinEnviar: 'Todavía no se ha enviado. Léela, corrígela si hace falta y envíala.',
    entendimos: 'Lo que entendimos',
    hicimos: 'Lo que hicimos',
    falta: 'Lo que falta',
    te_toca: 'Lo que le toca',
    analisis: 'Solo para el equipo',
    revisa: 'Revisa esto antes de enviar',
    numeros: (x: string) => `trae números que no están en los datos: ${x}.`,
    cambio: 'dice que se hizo un cambio, y la IA no puede hacer cambios.',
    queda: {
      espera: 'Al enviarla, el caso queda esperando al Gerente.',
      nuestro: 'Al enviarla, el caso sigue de nuestro lado.',
    },
    deQueCiudad: '¿De qué ciudad es este caso?',
    ciudadAyuda:
      'Quien lo pidió tiene varias y no dijo cuál. Ya se lo preguntamos; si lo sabes, elígela.',
    pasar: (n: string, z: string) => `Pasar el caso de ${n} a ${z}`,
    pasado: (z: string) => `El caso quedó en ${z}.`,
    enviar: (n: string) => `Enviar esta respuesta a ${n}`,
    corregir: (n: string) => `Corregirla antes de enviarla a ${n}`,
    descartar: (n: string) => `Descartar la respuesta para ${n}`,
    corrigiendo: 'La pasamos a «Anotar un paso», abajo. Cámbiala ahí y guárdala para enviarla.',
    enviada: 'Respuesta enviada.',
    descartada: 'Respuesta descartada. No se envió nada.',
    medida: 'Respuestas que prepara la IA',
    encendida: 'Encendida: prepara la respuesta de cada caso y el equipo la envía.',
    apagada: 'Apagada: no prepara respuestas.',
    cuenta: (m: MedidaIa) =>
      `En 30 días: ${m.usadas} enviadas igual, ${m.corregidas} corregidas, ${m.descartadas} descartadas y ${m.fallos} sin lograr.`,
    gasto: (m: MedidaIa) =>
      `Gasto de hoy: ${(m.gastoHoyCentavos / 100).toFixed(2)} US$ de un tope de ${(m.topeCentavos / 100).toFixed(2)} US$.`,
    apagar: 'Apagar las respuestas de la IA',
    encender: 'Encender las respuestas de la IA',
  },
  en: {
    titulo: 'Reply prepared by AI',
    sinEnviar: 'It hasn’t been sent yet. Read it, fix it if needed and send it.',
    entendimos: 'What we understood',
    hicimos: 'What we did',
    falta: 'What’s left',
    te_toca: 'What they need to do',
    analisis: 'Team only',
    revisa: 'Check this before sending',
    numeros: (x: string) => `it has numbers that aren’t in the data: ${x}.`,
    cambio: 'it says a change was made, and AI can’t make changes.',
    queda: {
      espera: 'Once sent, the case waits for the Manager.',
      nuestro: 'Once sent, the case stays on our side.',
    },
    deQueCiudad: 'Which city is this case about?',
    ciudadAyuda:
      'The person who asked has several and didn’t say which. We already asked; if you know, choose it.',
    pasar: (n: string, z: string) => `Move ${n}’s case to ${z}`,
    pasado: (z: string) => `The case is now in ${z}.`,
    enviar: (n: string) => `Send this reply to ${n}`,
    corregir: (n: string) => `Edit it before sending it to ${n}`,
    descartar: (n: string) => `Discard the reply for ${n}`,
    corrigiendo: 'We moved it to “Add an update,” below. Edit it there and save to send it.',
    enviada: 'Reply sent.',
    descartada: 'Reply discarded. Nothing was sent.',
    medida: 'Replies prepared by AI',
    encendida: 'On: it prepares the reply for each case and the team sends it.',
    apagada: 'Off: it doesn’t prepare replies.',
    cuenta: (m: MedidaIa) =>
      `In 30 days: ${m.usadas} sent as is, ${m.corregidas} edited, ${m.descartadas} discarded and ${m.fallos} failed.`,
    gasto: (m: MedidaIa) =>
      `Spent today: $${(m.gastoHoyCentavos / 100).toFixed(2)} of a $${(m.topeCentavos / 100).toFixed(2)} limit.`,
    apagar: 'Turn off AI replies',
    encender: 'Turn on AI replies',
  },
};

export function RespuestaPreparada({
  caso,
  borrador,
  nombre,
  idioma,
  corrigiendo,
  alCorregir,
  alDecidir,
}: {
  caso: CasoDeEquipo;
  borrador: BorradorCaso;
  nombre: string;
  idioma: Idioma;
  corrigiendo: boolean;
  alCorregir: (b: BorradorCaso) => void;
  alDecidir: (texto: string, correo: string) => void;
}) {
  const t = enIdioma(T, idioma);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  async function decidir(accion: 'enviar' | 'descartar') {
    setEnviando(true);
    setError('');
    try {
      const r = await pedir<{ correo?: string }>(
        'POST',
        `/datos/admin/casos-soporte/${numeroCaso(caso.numero)}/borrador`,
        { id: borrador.id, accion },
      );
      alDecidir(accion === 'enviar' ? t.enviada : t.descartada, r.correo ?? '');
    } catch (x) {
      setError(errorEnPalabras(x));
      setEnviando(false);
    }
  }
  const partes = [
    [t.entendimos, borrador.entendimos],
    [t.hicimos, borrador.hicimos],
    [t.falta, borrador.falta],
    [t.te_toca, borrador.te_toca],
  ] as const;
  return (
    <div className="casos-panel casos-preparada" data-testid="caso-preparada">
      <h2>{t.titulo}</h2>
      <p className="casos-suave">{corrigiendo ? t.corrigiendo : t.sinEnviar}</p>
      {partes.map(([rotulo, valor]) =>
        valor ? (
          <div key={rotulo} className="casos-parte">
            <span>{rotulo}</span>
            <p>{valor}</p>
          </div>
        ) : null,
      )}
      {borrador.analisis || borrador.avisos ? (
        <div className="casos-bloque-interno">
          <strong className="casos-rotulo">
            <Lock size={16} aria-hidden="true" />
            {t.analisis}
          </strong>
          {borrador.analisis ? <p className="casos-texto">{borrador.analisis}</p> : null}
          {borrador.avisos ? (
            <p className="casos-texto casos-correo-mal">{`${t.revisa}: ${borrador.avisos
              .split('\n')
              .map((x) => (x.startsWith('numeros:') ? t.numeros(x.slice(8)) : t.cambio))
              .join(' ')}`}</p>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {corrigiendo ? null : (
        <p className="casos-suave">{borrador.te_toca ? t.queda.espera : t.queda.nuestro}</p>
      )}
      {corrigiendo ? null : (
        <div className="casos-botones">
          <button
            type="button"
            className="boton"
            disabled={enviando}
            onClick={() => void decidir('enviar')}
          >
            {t.enviar(nombre)}
          </button>
          <button
            type="button"
            className="boton secundario"
            disabled={enviando}
            onClick={() => alCorregir(borrador)}
          >
            {t.corregir(nombre)}
          </button>
          <button
            type="button"
            className="boton secundario"
            disabled={enviando}
            onClick={() => void decidir('descartar')}
          >
            {t.descartar(nombre)}
          </button>
        </div>
      )}
    </div>
  );
}

export type CiudadPosible = { codigo: string; ciudad: string; zonaId: string };

/** C-CASOS-SOPORTE-VARIAS-CIUDADES: el equipo fija la ciudad de un caso que nació sin ella. */
export function ElegirCiudad({
  caso,
  ciudades,
  nombre,
  idioma,
  alMover,
}: {
  caso: CasoDeEquipo;
  ciudades: CiudadPosible[];
  nombre: string;
  idioma: Idioma;
  alMover: (texto: string) => void;
}) {
  const t = enIdioma(T, idioma);
  const [elegida, setElegida] = useState<CiudadPosible | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  async function pasar(x: CiudadPosible) {
    setOcupado(true);
    setError('');
    try {
      await pedir('POST', `/datos/admin/casos-soporte/${numeroCaso(caso.numero)}/paso`, {
        ciudadDe: x.codigo,
      });
      alMover(t.pasado(x.ciudad));
    } catch (e) {
      setError(errorEnPalabras(e));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <div className="casos-panel casos-preparada" data-testid="caso-ciudad">
      <h2>{t.deQueCiudad}</h2>
      <p className="casos-suave">{t.ciudadAyuda}</p>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <SelectorCiudad
        zonas={zonasConPais(ciudades.map((x) => ({ id: x.zonaId, nombre: x.ciudad })))}
        valor={elegida?.zonaId ?? null}
        alCambiar={(id) => setElegida(ciudades.find((x) => x.zonaId === id) ?? null)}
        idioma={idioma}
        pantalla="caso-ciudad"
        recordar={false}
      />
      {elegida ? (
        <div className="casos-botones">
          <button
            type="button"
            className="boton"
            disabled={ocupado}
            onClick={() => void pasar(elegida)}
          >
            {t.pasar(nombre, elegida.ciudad)}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Cómo le va a la IA y su interruptor, en «Lo aprendido». */
export function MedidaDeLaIa({
  ia,
  idioma,
  puede,
  alCambiar,
}: {
  ia: MedidaIa;
  idioma: Idioma;
  puede: boolean;
  alCambiar: (ia: MedidaIa) => void;
}) {
  const t = enIdioma(T, idioma);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function poner() {
    setOcupado(true);
    setError('');
    try {
      const r = await pedir<{ ia: MedidaIa }>('PUT', '/datos/admin/casos-soporte/borradores', {
        encendida: !ia.encendida,
      });
      alCambiar(r.ia);
    } catch (x) {
      setError(errorEnPalabras(x));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <div className="casos-panel casos-preparada" data-testid="casos-medida-ia">
      <h2>{t.medida}</h2>
      <p>{ia.encendida ? t.encendida : t.apagada}</p>
      <p>{t.cuenta(ia)}</p>
      <p className="casos-suave">{t.gasto(ia)}</p>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {puede ? (
        <div className="casos-botones">
          <button
            type="button"
            className="boton secundario chico"
            disabled={ocupado}
            onClick={() => void poner()}
          >
            {ia.encendida ? t.apagar : t.encender}
          </button>
        </div>
      ) : null}
    </div>
  );
}
