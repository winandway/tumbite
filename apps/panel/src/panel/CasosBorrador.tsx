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
 * la IA deja preparada para un caso: se manda tal cual, se corrige antes o se descarta. Lo informativo sale
 * solo (C-CASOS-SOPORTE-SOLO): aquí se apaga, se mide y se corrige.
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
    /** Por qué no salió sola, en las claves de `envioSolo.ts`. */
    detenida: 'No salió sola porque',
    motivos: {
      dinero: 'habla de dinero',
      reclamo_dinero: 'habla de dinero y no es solo una pregunta de por qué',
      decide_dinero: 'la respuesta decide o insinúa algo de dinero',
      cifra: 'no quedó claro qué movimientos lo explican',
      no_cuadra: 'esa cuenta no se leyó completa, está en revisión o no cuadra',
      identidad: 'habla de identidad o de una aprobación',
      sancion: 'habla de una sanción o una queja',
      precio: 'habla de precios',
      seguridad: 'habla de la seguridad de una persona',
      legal: 'habla de algo legal',
      persona: 'pide o pregunta por una persona',
      sin_resolver: 'habla de la ubicación o de desconectarse, que todavía se está resolviendo',
      urgente: 'es urgente',
      tema: 'el tema lo decide el equipo',
      falta: 'queda algo de nuestro lado',
      promesa: 'promete algo',
      archivo: 'trae un archivo que no se pudo leer',
      otra_direccion: 'escribió alguien desde otra dirección o sin el cargo vigente',
      sin_fuente: 'no se sabe de dónde salió la respuesta',
      sin_mirar: 'dice que se revisó algo que no se revisó',
      delicado: 'la segunda revisión vio un tema delicado',
      dudosa: 'la segunda revisión no la dio por buena',
      numeros: 'trae números sin comprobar',
      cambio: 'dice que se hizo un cambio',
      seguidas: 'ya salieron varias seguidas en este caso',
      tope_dia: 'se llegó al tope del día',
    },
    salioSola: 'La última respuesta salió sola',
    salioSolaAyuda:
      'La escribió la IA y se le mandó a la gerencia sin que nadie la revisara. Si está mal, corrígela: le llega la correcta y la IA aprende de ella.',
    corregirSola: (n: string) => `Corregir la respuesta que le llegó a ${n}`,
    corrigiendoSola: 'Escribe la respuesta correcta en «Anotar un paso», abajo, y guárdala.',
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
    solaEncendida:
      'Lo informativo sale solo. Dinero, identidad, sanciones, precios, seguridad y legal siempre esperan al equipo.',
    solaApagada: 'Nada sale solo: cada respuesta espera a que el equipo la envíe.',
    cuentaSolas: (m: MedidaIa) =>
      `En 30 días: ${m.solas} salieron solas, ${m.solasCorregidas} de esas se corrigieron, y ${m.detenidas} esperaron al equipo.`,
    apagarSola: 'Que ninguna respuesta salga sola',
    encenderSola: 'Que lo informativo salga solo',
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
    detenida: 'It wasn’t sent on its own because',
    motivos: {
      dinero: 'it’s about money',
      reclamo_dinero: 'it’s about money and isn’t just asking why',
      decide_dinero: 'the reply decides or hints at something about money',
      cifra: 'it isn’t clear which transactions explain it',
      no_cuadra: 'that account wasn’t fully read, is under review or doesn’t add up',
      identidad: 'it’s about identity or an approval',
      sancion: 'it’s about a penalty or a complaint',
      precio: 'it’s about prices',
      seguridad: 'it’s about someone’s safety',
      legal: 'it’s about something legal',
      persona: 'they ask for, or about, a person',
      sin_resolver: 'it’s about location or going offline, which is still being fixed',
      urgente: 'it’s urgent',
      tema: 'the team decides on this topic',
      falta: 'something is left on our side',
      promesa: 'it promises something',
      archivo: 'it has a file that couldn’t be read',
      otra_direccion: 'someone wrote from another address or no longer holds the role',
      sin_fuente: 'we don’t know where the answer came from',
      sin_mirar: 'it says something was checked that wasn’t',
      delicado: 'the second check saw a sensitive topic',
      dudosa: 'the second check didn’t approve it',
      numeros: 'it has unverified numbers',
      cambio: 'it says a change was made',
      seguidas: 'several already went out in a row in this case',
      tope_dia: 'today’s limit was reached',
    },
    salioSola: 'The last reply was sent on its own',
    salioSolaAyuda:
      'AI wrote it and it was sent to the person without anyone checking it. If it’s wrong, correct it: they get the right one and AI learns from it.',
    corregirSola: (n: string) => `Correct the reply that ${n} received`,
    corrigiendoSola: 'Write the right reply in “Add an update,” below, and save it.',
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
    solaEncendida:
      'Informational replies are sent on their own. Money, identity, penalties, prices, safety and legal always wait for the team.',
    solaApagada: 'Nothing is sent on its own: the team sends every reply.',
    cuentaSolas: (m: MedidaIa) =>
      `In 30 days: ${m.solas} were sent on their own, ${m.solasCorregidas} of those were corrected, and ${m.detenidas} waited for the team.`,
    apagarSola: 'Stop sending replies on their own',
    encenderSola: 'Send informational replies on their own',
    apagar: 'Turn off AI replies',
    encender: 'Turn on AI replies',
  },
};

/** «retenida:dinero,falta» en palabras. Una clave que no conozca se dice como «tema». */
const motivosEnPalabras = (motivos: Record<string, string>, claves: string) => {
  const dichos = new Map(Object.entries(motivos));
  return [...new Set(claves.split(',').map((k) => dichos.get(k) ?? motivos.tema))].join(', ');
};

/** C-CASOS-SOPORTE-SOLO: la última respuesta salió sola; el equipo la puede corregir. */
export function RespuestaQueSalioSola({
  nombre,
  idioma,
  corrigiendo,
  alCorregir,
}: {
  nombre: string;
  idioma: Idioma;
  corrigiendo: boolean;
  alCorregir: () => void;
}) {
  const t = enIdioma(T, idioma);
  return (
    <div className="casos-panel casos-preparada" data-testid="caso-salio-sola">
      <h2>{t.salioSola}</h2>
      <p className="casos-suave">{corrigiendo ? t.corrigiendoSola : t.salioSolaAyuda}</p>
      {corrigiendo ? null : (
        <div className="casos-botones">
          <button type="button" className="boton secundario" onClick={alCorregir}>
            {t.corregirSola(nombre)}
          </button>
        </div>
      )}
    </div>
  );
}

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
  const lineas = borrador.avisos.split('\n').filter(Boolean);
  const detenida = lineas.find((x) => x.startsWith('retenida:'));
  const avisos = lineas.filter((x) => x !== detenida);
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
          {detenida ? (
            <p className="casos-texto">{`${t.detenida}: ${motivosEnPalabras(t.motivos, detenida.slice(9))}.`}</p>
          ) : null}
          {avisos.length ? (
            <p className="casos-texto casos-correo-mal">{`${t.revisa}: ${avisos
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
  async function poner(cambio: { encendida: boolean } | { sola: boolean }) {
    setOcupado(true);
    setError('');
    try {
      const r = await pedir<{ ia: MedidaIa }>(
        'PUT',
        '/datos/admin/casos-soporte/borradores',
        cambio,
      );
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
      <p>{ia.sola && ia.encendida ? t.solaEncendida : t.solaApagada}</p>
      <p>{t.cuentaSolas(ia)}</p>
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
            onClick={() => void poner({ encendida: !ia.encendida })}
          >
            {ia.encendida ? t.apagar : t.encender}
          </button>
          {ia.encendida ? (
            <button
              type="button"
              className="boton secundario chico"
              disabled={ocupado}
              onClick={() => void poner({ sola: !ia.sola })}
            >
              {ia.sola ? t.apagarSola : t.encenderSola}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
