import { type ReactNode, useEffect, useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';
import { Check, Clock, Copy, Mail, Phone, X } from 'lucide-react';
import type { Luz } from './KycSimple';
import { type TipoDato, VerDato } from './DatoProtegido';
import { MarcaVerificado } from './MarcaVerificado';
import './cabeceraFicha.css';

/**
 * C-FICHA-CABECERA (1 dic 2026, orden de Richard por Gerencia: «hay que bajar y bajar… ni siquiera
 * encontré el correo»). Arriba de la ficha de verificación, FIJA al bajar: la foto redonda de la cara,
 * el nombre, el código, la ciudad, el CORREO y el TELÉFONO completos con su botón de copiar, y el
 * estado («Puede trabajar» / «Le falta»). Se ve entera a 375 px y en escritorio. Todos los países.
 */
const T = {
  es: {
    copiar: (q: string) => `Copiar ${q}`,
    copiado: 'Copiado',
    correo: 'el correo',
    telefono: 'el teléfono',
    sinTelefono: 'Sin teléfono',
    sinCorreo: 'Sin correo',
    puede: 'Puede trabajar',
    recibiendo: 'Trabajando ahora',
    gerente: 'Gerente de Zona',
    leFalta: (n: number) => (n === 1 ? 'Le falta 1 paso' : `Le faltan ${n} pasos`),
    esperaCiudad: 'En espera de su ciudad',
    foto: (n: string) => `Foto de la cara de ${n}`,
  },
  en: {
    copiar: (q: string) => `Copy ${q}`,
    copiado: 'Copied',
    correo: 'the email',
    telefono: 'the phone number',
    sinTelefono: 'No phone',
    sinCorreo: 'No email',
    puede: 'Can work',
    recibiendo: 'Working now',
    gerente: 'Zone Manager',
    leFalta: (n: number) => (n === 1 ? '1 step missing' : `${n} steps missing`),
    esperaCiudad: 'Waiting for their city',
    foto: (n: string) => `Face photo of ${n}`,
  },
};

/**
 * La cabecera fija va justo debajo de la barra de arriba del panel, que en celular baja de renglón y
 * cambia de alto: se mide y se guarda en --pd-alto-barra.
 */
function useAltoBarra() {
  useEffect(() => {
    const barra = document.querySelector<HTMLElement>('.pd-cabecera');
    if (!barra || typeof ResizeObserver === 'undefined') return;
    const poner = () =>
      document.documentElement.style.setProperty('--pd-alto-barra', `${barra.offsetHeight}px`);
    poner();
    const ro = new ResizeObserver(poner);
    ro.observe(barra);
    return () => ro.disconnect();
  }, []);
}

/** Las iniciales para cuando todavía no hay foto de la cara. */
export const iniciales = (nombre: string) =>
  nombre
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('') || '?';

/** El servidor tapa el dato a quien no es el dueño («v···@…»): entonces va el ojito de «Ver dato». */
const TAPADO = /[·•…]/;

function DatoCopiar({
  valor,
  vacio,
  que,
  icono,
  idioma,
  testId,
  protegido,
  verificado,
}: {
  valor: string;
  vacio: string;
  que: string;
  icono: ReactNode;
  idioma: Idioma;
  testId: string;
  /** Para «Ver dato» cuando llega tapado (C-PERMISOS-FINOS: verlo completo queda registrado). */
  protegido: { tipo: TipoDato; id: string; campo: 'correo' | 'telefono' };
  /** C-CELULAR-VERIFICADO: chulito verde o «Sin verificar» (null o undefined: sin marca). */
  verificado?: boolean | null;
}) {
  const t = enIdioma(T, idioma);
  const [copiado, setCopiado] = useState(false);
  // El «Copiado» se apaga solo; al cerrar la ficha, su reloj se apaga con ella.
  useEffect(() => {
    if (!copiado) return;
    const reloj = setTimeout(() => setCopiado(false), 1600);
    return () => clearTimeout(reloj);
  }, [copiado]);
  const limpio = valor.trim();
  if (limpio && TAPADO.test(limpio))
    return (
      <span className="cab-dato" data-testid={testId}>
        <span className="cab-dato-icono" aria-hidden="true">
          {icono}
        </span>
        <VerDato {...protegido} mascara={limpio} idioma={idioma} verificado={verificado} />
      </span>
    );
  return (
    <span className="cab-dato" data-testid={testId}>
      <span className="cab-dato-icono" aria-hidden="true">
        {icono}
      </span>
      <span className={limpio ? 'cab-dato-valor' : 'cab-dato-valor suave'}>{limpio || vacio}</span>
      {limpio ? (
        <button
          type="button"
          className="cab-copiar"
          aria-label={copiado ? t.copiado : t.copiar(que)}
          title={copiado ? t.copiado : t.copiar(que)}
          onClick={() => {
            void navigator.clipboard?.writeText(limpio).then(
              () => setCopiado(true),
              () => undefined,
            );
          }}
        >
          {copiado ? <Check size={15} strokeWidth={2.5} /> : <Copy size={15} />}
        </button>
      ) : null}
      {limpio ? (
        <MarcaVerificado
          tipo={protegido.campo === 'telefono' ? 'celular' : 'correo'}
          verificado={verificado}
          idioma={idioma}
        />
      ) : null}
    </span>
  );
}

/** El estado en una píldora: verde si puede trabajar, roja con cuántos pasos le faltan. */
export function PildoraLuz({ luz, idioma }: { luz: Luz | null; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  if (!luz) return null;
  const verde = luz.puede || (luz.gerente && !luz.faltan.length);
  // C-WHATSAPP-FALTA-COHERENTE: si su ciudad todavía no abre y no le falta nada, nunca «Le faltan 0
  // pasos»: se dice que espera a su ciudad. Si algo suyo le falta, se cuenta igual (y el WhatsApp lo
  // dice con las mismas palabras).
  const esperaSinFaltas = !verde && luz.enEspera && !luz.faltan.length;
  return (
    <span
      className={`cab-luz ${verde ? 'cab-luz-verde' : esperaSinFaltas ? 'cab-luz-espera' : 'cab-luz-roja'}`}
      data-testid="cabecera-luz"
      data-puede={verde ? 'si' : 'no'}
      data-espera={esperaSinFaltas ? 'si' : undefined}
    >
      <span className="cab-luz-icono" aria-hidden="true">
        {verde ? (
          <Check size={13} strokeWidth={3} />
        ) : esperaSinFaltas ? (
          <Clock size={13} strokeWidth={3} />
        ) : (
          <X size={13} strokeWidth={3} />
        )}
      </span>
      {luz.puede
        ? luz.recibiendo
          ? t.recibiendo
          : t.puede
        : verde
          ? t.gerente
          : esperaSinFaltas
            ? t.esperaCiudad
            : t.leFalta(luz.faltan.length)}
    </span>
  );
}

export function CabeceraFicha({
  id,
  tipo,
  nombre,
  detalle,
  correo,
  telefono,
  correoConfirmado,
  telefonoVerificado,
  foto,
  insignias,
  luz,
  acciones,
  debajo,
  idioma,
}: {
  /** La cuenta y su tipo, para «Ver dato» si el correo o el teléfono llegan tapados. */
  id: string;
  tipo: TipoDato;
  nombre: string;
  /** Código · ciudad · tipo de cuenta, ya armado. */
  detalle: ReactNode;
  correo: string;
  telefono: string;
  /** C-CELULAR-VERIFICADO: si la cuenta verificó su correo y su celular (sin el dato, sin marca). */
  correoConfirmado?: boolean | null;
  telefonoVerificado?: boolean | null;
  /** La dirección de la foto de la cara, o null si todavía no la tomó. */
  foto: string | null;
  /** Chulito de Gerente, etiqueta de prueba… junto al nombre. */
  insignias?: ReactNode;
  luz: Luz | null;
  /** Estado de la identidad, «Ficha completa», tres puntos. */
  acciones?: ReactNode;
  /** C-BONO-VISIBLE: debajo del correo y el teléfono, el saldo y el bono de bienvenida. */
  debajo?: ReactNode;
  idioma: Idioma;
}) {
  const t = enIdioma(T, idioma);
  const [sinFoto, setSinFoto] = useState(false);
  useAltoBarra();
  return (
    <header className="cab-ficha" data-testid="cabecera-ficha">
      <div className="cab-foto">
        {foto && !sinFoto ? (
          <img src={foto} alt={t.foto(nombre)} onError={() => setSinFoto(true)} />
        ) : (
          <span className="cab-iniciales" aria-hidden="true">
            {iniciales(nombre)}
          </span>
        )}
      </div>
      <div className="cab-cuerpo">
        <div className="cab-fila-nombre">
          <h1 className="cab-nombre">{nombre}</h1>
          {insignias}
          <PildoraLuz luz={luz} idioma={idioma} />
        </div>
        <p className="cab-detalle">{detalle}</p>
        <div className="cab-contacto">
          <DatoCopiar
            valor={correo}
            vacio={t.sinCorreo}
            que={t.correo}
            icono={<Mail size={15} />}
            idioma={idioma}
            testId="cabecera-correo"
            protegido={{ tipo, id, campo: 'correo' }}
            verificado={correoConfirmado}
          />
          <DatoCopiar
            valor={telefono}
            vacio={t.sinTelefono}
            que={t.telefono}
            icono={<Phone size={15} />}
            idioma={idioma}
            testId="cabecera-telefono"
            protegido={{ tipo, id, campo: 'telefono' }}
            verificado={telefonoVerificado}
          />
        </div>
        {debajo}
      </div>
      {acciones ? <div className="cab-acciones">{acciones}</div> : null}
    </header>
  );
}
