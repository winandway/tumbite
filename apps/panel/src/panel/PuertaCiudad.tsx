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
 */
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
  },
};

type Estado =
  { paso: 'leyendo' } | { paso: 'libre' } | { paso: 'pedir' } | { paso: 'espera'; lugar: string };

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
        if (vivo) setEstado({ paso: faltaCiudad(r) ? 'pedir' : 'libre' });
      })
      .catch((e: unknown) => {
        console.warn('ciudad de la cuenta: no se pudo leer', e);
        if (vivo) setEstado({ paso: 'libre' });
      });
    return () => {
      vivo = false;
    };
  }, [activa]);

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
        <h1>{negocio ? t.titNegocio : t.titulo}</h1>
        {estado.paso === 'espera' ? (
          <p data-testid="puerta-ciudad-espera">{t.enEspera(estado.lugar)}</p>
        ) : (
          <>
            <p className="pista">{negocio ? t.ayudaNegocio : t.ayuda}</p>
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
      </form>
    </section>
  );
}
