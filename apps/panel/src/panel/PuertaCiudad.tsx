import { useContext, useEffect, useState, type ReactNode } from 'react';
import {
  type Idioma,
  type LugarCuenta,
  type RespuestaLugarCuenta,
  ErrorApi,
  almacenNavegador,
  enIdioma,
  faltaCiudad,
  leerLugarCuenta,
  lugarEscrito,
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
 * C-GERENTE-SOLO-EN-LA-PAGINA (23 dic 2026, orden de Richard por Gerencia) — todos los países. Aquí ya no
 * se invita a nadie a ser Gerente de Zona. Quien espera su ciudad lee un mensaje amable, sin tapar su
 * pantalla (C-INVITACION-SIN-EMPUJAR), hasta que toca «Entendido» en esta computadora.
 */
const LLAVE_ESPERA = (cuenta: string) => `divoox.espera-ciudad.vista.${cuenta}`;
function esperaVista(cuenta: string): boolean {
  try {
    return window.localStorage.getItem(LLAVE_ESPERA(cuenta)) === '1';
  } catch {
    return false;
  }
}
function marcarEsperaVista(cuenta: string) {
  try {
    window.localStorage.setItem(LLAVE_ESPERA(cuenta), '1');
  } catch {
    // Sin almacenamiento: el mensaje vuelve la próxima vez; no bloquea nada.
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
      `Eres de los primeros en ${l}. Te avisamos apenas lleguemos. Mientras tanto, puedes seguir.`,
    entendido: 'Entendido',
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
      `You’re one of the first in ${l}. We’ll let you know as soon as we arrive. Meanwhile, you can continue.`,
    entendido: 'Got it',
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
  | { paso: 'espera'; lugar: string }
  | { paso: 'franja'; lugar: string };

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
        // Al entrar, quien espera su ciudad lo lee en una franja arriba de su pantalla, nunca en una
        // pantalla que la tapa (C-INVITACION-SIN-EMPUJAR).
        else if (r.enEspera && r.lugar && !esperaVista(cuenta))
          setEstado({ paso: 'franja', lugar: r.lugar.ciudad });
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
      if (r.enEspera) setEstado({ paso: 'espera', lugar: lugarEscrito(r.lugar ?? lugar) });
      else setEstado({ paso: 'libre' });
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setEnviando(false);
    }
  }

  if (estado.paso === 'libre') return <>{children}</>;
  if (estado.paso === 'leyendo') return null;
  if (estado.paso === 'franja')
    return (
      <>
        <div className="aviso tarjeta-celular" data-testid="espera-ciudad" role="status">
          <span>{t.enEspera(estado.lugar)}</span>{' '}
          <button
            type="button"
            className="boton terciario chico"
            onClick={() => {
              marcarEsperaVista(cuenta);
              setEstado({ paso: 'libre' });
            }}
            data-testid="espera-ciudad-entendido"
          >
            {t.entendido}
          </button>
        </div>
        {children}
      </>
    );
  return (
    <section className="super puerta-ciudad" data-testid="puerta-ciudad">
      <form
        className="tarjeta-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (estado.paso === 'espera') {
            marcarEsperaVista(cuenta);
            setEstado({ paso: 'libre' });
          } else void guardar();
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
