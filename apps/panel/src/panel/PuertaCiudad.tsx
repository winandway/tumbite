import { useContext, useEffect, useState, type ReactNode } from 'react';
import {
  type Idioma,
  type InvitacionGerente,
  type LugarCuenta,
  type RespuestaLugarCuenta,
  ErrorApi,
  almacenNavegador,
  enIdioma,
  faltaCiudad,
  leerLugarCuenta,
  lugarEscrito,
  mensajeInvitacionGerente,
  PAGINAS,
  enIdiomaDireccion,
  useBorrador,
} from '@tumbite/compartido';
import { SesionArmazon } from './armazon/Armazon';
import { pedir } from './api';
import { SelectorLugar } from '../SelectorLugar';

/**
 * C-SIN-CIUDAD-NO-EXISTE (29 nov 2026, orden de Richard por Gerencia) — todos los países. En el panel
 * web, la cuenta de cliente, de conductor o de negocio que no tiene ciudad (ni zona ni lugar: lo dice
 * el servidor en `falta`) no pasa de esta pantalla hasta elegir País → Estado → Ciudad, con la MISMA
 * pieza del registro. Se guarda con `PUT /datos/cuentas/lugar` y, al guardar, sigue a lo que iba.
 * Si el servidor no responde, no se bloquea a nadie: la pantalla sigue como siempre (y se vuelve a
 * mirar la próxima vez que entra).
 *
 * C-CIUDADES-MUNICIPIOS (8 dic 2026, orden de Richard) — todos los países: la cuenta que tiene zona
 * pero no dijo su ciudad (la creada en la app de comercios, cuyo formulario no se toca mientras siga
 * el caso con Apple, o una cuenta vieja) recibe la MISMA pregunta con suavidad: «Ahora no» la deja
 * pasar y no se le vuelve a preguntar en esta computadora. Así su municipio cuenta en la penetración.
 */
const LLAVE_OMITIDA = (cuenta: string) => `divoox.puerta-ciudad.omitida.${cuenta}`;
function omitida(cuenta: string): boolean {
  try {
    return window.localStorage.getItem(LLAVE_OMITIDA(cuenta)) === '1';
  } catch {
    return false; // Sin almacenamiento (modo privado): se vuelve a sugerir, nunca se bloquea.
  }
}
function omitir(cuenta: string) {
  try {
    window.localStorage.setItem(LLAVE_OMITIDA(cuenta), '1');
  } catch {
    // Sin almacenamiento: la sugerencia vuelve la próxima vez; no bloquea nada.
  }
}
/**
 * C-CANDIDATO-GERENTE (15 dic 2026) — todos los países. Su ciudad no tiene servicio o no tiene Gerente
 * de Zona: se le dan las gracias y se le invita a ser el Gerente de Zona (nunca «no hay servicio» ni
 * «no hay gerente»). «Ahora no» la guarda en esta computadora y no vuelve.
 */
const LLAVE_INVITACION = (cuenta: string) => `divoox.invitacion-gerente.${cuenta}`;
function invitacionCerrada(cuenta: string): boolean {
  try {
    return window.localStorage.getItem(LLAVE_INVITACION(cuenta)) === '1';
  } catch {
    return false;
  }
}
function cerrarInvitacion(cuenta: string) {
  try {
    window.localStorage.setItem(LLAVE_INVITACION(cuenta), '1');
  } catch {
    // Sin almacenamiento: la invitación vuelve la próxima vez; no bloquea nada.
  }
}

const T = {
  es: {
    titulo: '¿En qué ciudad estás?',
    ayuda:
      'Para mostrarte lo que hay en tu ciudad, elige tu país, tu estado y tu ciudad. Solo te lo pedimos una vez.',
    titNegocio: '¿En qué ciudad está tu negocio?',
    ayudaNegocio:
      'Para que tu negocio aparezca en su ciudad, elige el país, el estado y la ciudad donde atiendes.',
    etiqueta: 'Tu ciudad',
    guardar: 'Guardar y seguir',
    guardando: 'Guardando…',
    falta: 'Elige tu ciudad de la lista.',
    enEspera: (l: string) =>
      `Listo. Todavía no estamos en ${l}; te avisamos apenas abramos. Mientras tanto, puedes seguir.`,
    seguir: 'Seguir',
    titSuave: '¿En qué ciudad y municipio vives?',
    ayudaSuave: 'Elige tu estado y tu ciudad para mostrarte lo que hay cerca. Es un momento.',
    titSuaveNegocio: '¿En qué ciudad y municipio está tu negocio?',
    ayudaSuaveNegocio:
      'Elige el estado y la ciudad de tu negocio para que aparezca en su municipio. Es un momento.',
    ahoraNo: 'Ahora no',
  },
  en: {
    titulo: 'Which city are you in?',
    ayuda:
      'To show you what is available in your city, pick your country, state and city. We only ask once.',
    titNegocio: 'Which city is your business in?',
    ayudaNegocio:
      'So your business shows up in its city, pick the country, state and city where you serve.',
    etiqueta: 'Your city',
    guardar: 'Save and continue',
    guardando: 'Saving…',
    falta: 'Pick your city from the list.',
    enEspera: (l: string) =>
      `Done. We are not in ${l} yet; we will let you know as soon as we open. Meanwhile, you can continue.`,
    seguir: 'Continue',
    titSuave: 'Which city and municipality do you live in?',
    ayudaSuave:
      'Pick your state and city so we can show you what is nearby. It only takes a moment.',
    titSuaveNegocio: 'Which city and municipality is your business in?',
    ayudaSuaveNegocio:
      'Pick the state and city of your business so it shows up in its municipality. It only takes a moment.',
    ahoraNo: 'Not now',
  },
};

type Estado =
  | { paso: 'leyendo' }
  | { paso: 'libre' }
  | { paso: 'pedir' }
  | { paso: 'sugerir' }
  | { paso: 'espera'; lugar: string; invitacion?: InvitacionGerente | null }
  | { paso: 'invitar'; invitacion: InvitacionGerente }
  | { paso: 'franja'; invitacion: InvitacionGerente };

export function PuertaCiudad({
  activa,
  negocio,
  idioma,
  children,
}: {
  /** Solo para las cuentas de clientes, conductores y negocios (nunca el equipo). */
  activa: boolean;
  negocio: boolean;
  idioma: Idioma;
  children: ReactNode;
}) {
  const t = enIdioma(T, idioma);
  const [estado, setEstado] = useState<Estado>({ paso: activa ? 'leyendo' : 'libre' });
  // Lo elegido no se pierde si se recarga la página (borrador por cuenta).
  const cuenta = useContext(SesionArmazon).usuario?.id ?? 'sin-sesion';
  const b = useBorrador<{ lugar: LugarCuenta | null }>({
    formulario: 'puerta-ciudad',
    cuenta,
    inicial: { lugar: null },
    almacen: almacenNavegador,
  });
  const lugar = leerLugarCuenta(b.valores.lugar);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!activa) return;
    let vivo = true;
    pedir<RespuestaLugarCuenta>('GET', '/datos/cuentas/lugar')
      .then((r) => {
        if (!vivo) return;
        if (faltaCiudad(r)) setEstado({ paso: 'pedir' });
        // Tiene zona pero no su lugar: se sugiere, sin bloquear (C-CIUDADES-MUNICIPIOS). Solo si el
        // servidor lo dice de verdad (lugar null y zona puesta); una respuesta sin esos datos no cuenta.
        else if (r.lugar === null && r.zona && !omitida(cuenta)) setEstado({ paso: 'sugerir' });
        // C-INVITACION-SIN-EMPUJAR: al volver a entrar, la invitación es una franja arriba de su
        // pantalla, nunca una pantalla que la tapa (un restaurante no llegaba a «Mis repartidores»).
        else if (r.invitarGerente && !invitacionCerrada(cuenta))
          setEstado({ paso: 'franja', invitacion: r.invitarGerente });
        else setEstado({ paso: 'libre' });
      })
      .catch((e: unknown) => {
        console.warn('ciudad de la cuenta: no se pudo leer', e);
        if (vivo) setEstado({ paso: 'libre' });
      });
    return () => {
      vivo = false;
    };
  }, [activa, cuenta]);

  async function guardar() {
    if (!lugar) {
      setError(t.falta);
      return;
    }
    setError('');
    setEnviando(true);
    try {
      const r = await pedir<RespuestaLugarCuenta>('PUT', '/datos/cuentas/lugar', { lugar });
      await b.limpiar();
      if (r.invitarGerente && !invitacionCerrada(cuenta))
        setEstado({ paso: 'invitar', invitacion: r.invitarGerente });
      else if (r.enEspera) setEstado({ paso: 'espera', lugar: lugarEscrito(r.lugar ?? lugar) });
      else setEstado({ paso: 'libre' });
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setEnviando(false);
    }
  }

  if (estado.paso === 'libre') return <>{children}</>;
  if (estado.paso === 'leyendo') return null;
  if (estado.paso === 'franja') {
    const m = mensajeInvitacionGerente(estado.invitacion, idioma);
    return (
      <>
        <div className="aviso tarjeta-celular" data-testid="invitacion-gerente" role="status">
          <strong>{m.titulo}</strong> <span>{m.texto}</span> <strong>{m.pregunta}</strong>{' '}
          <a
            className="boton chico"
            href={`${enIdiomaDireccion(PAGINAS.zoneManagers, idioma)}?zona=${encodeURIComponent(estado.invitacion.zona)}`}
            onClick={() => cerrarInvitacion(cuenta)}
            data-testid="invitacion-gerente-abrir"
          >
            {m.boton}
          </a>{' '}
          <button
            type="button"
            className="boton terciario chico"
            onClick={() => {
              cerrarInvitacion(cuenta);
              setEstado({ paso: 'libre' });
            }}
            data-testid="invitacion-gerente-ahora-no"
          >
            {t.ahoraNo}
          </button>
        </div>
        {children}
      </>
    );
  }
  if (estado.paso === 'invitar') {
    const m = mensajeInvitacionGerente(estado.invitacion, idioma);
    const cerrar = () => {
      cerrarInvitacion(cuenta);
      setEstado({ paso: 'libre' });
    };
    return (
      <section className="super puerta-ciudad" data-testid="invitacion-gerente">
        <div className="tarjeta-form">
          <h1>{m.titulo}</h1>
          <p>{m.texto}</p>
          <p>
            <strong>{m.pregunta}</strong>
          </p>
          <a
            className="boton"
            href={`${enIdiomaDireccion(PAGINAS.zoneManagers, idioma)}?zona=${encodeURIComponent(estado.invitacion.zona)}`}
            onClick={() => cerrarInvitacion(cuenta)}
            data-testid="invitacion-gerente-abrir"
          >
            {m.boton}
          </a>
          <button
            type="button"
            className="boton secundario"
            onClick={cerrar}
            data-testid="invitacion-gerente-ahora-no"
          >
            {t.ahoraNo}
          </button>
        </div>
      </section>
    );
  }
  return (
    <section className="super puerta-ciudad" data-testid="puerta-ciudad">
      <form
        className="tarjeta-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (estado.paso === 'espera') setEstado({ paso: 'libre' });
          else void guardar();
        }}
      >
        <h1>
          {estado.paso === 'sugerir'
            ? negocio
              ? t.titSuaveNegocio
              : t.titSuave
            : negocio
              ? t.titNegocio
              : t.titulo}
        </h1>
        {estado.paso === 'espera' ? (
          <p data-testid="puerta-ciudad-espera">{t.enEspera(estado.lugar)}</p>
        ) : (
          <>
            <p className="pista">
              {estado.paso === 'sugerir'
                ? negocio
                  ? t.ayudaSuaveNegocio
                  : t.ayudaSuave
                : negocio
                  ? t.ayudaNegocio
                  : t.ayuda}
            </p>
            <SelectorLugar
              valor={lugar}
              alElegir={(l) => {
                b.cambiar('lugar', l);
                setError('');
              }}
              idioma={idioma}
              etiqueta={t.etiqueta}
              error={error || undefined}
            />
          </>
        )}
        <button
          type="submit"
          className="boton"
          disabled={enviando}
          data-testid="puerta-ciudad-guardar"
        >
          {estado.paso === 'espera' ? t.seguir : enviando ? t.guardando : t.guardar}
        </button>
        {estado.paso === 'sugerir' ? (
          <button
            type="button"
            className="boton secundario"
            onClick={() => {
              omitir(cuenta);
              setEstado({ paso: 'libre' });
            }}
            data-testid="puerta-ciudad-ahora-no"
          >
            {t.ahoraNo}
          </button>
        ) : null}
      </form>
    </section>
  );
}
