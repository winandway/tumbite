import { useEffect, useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  errorNombre,
  nombreLimpio,
  useBorrador,
} from '@tumbite/compartido';
import { Pencil } from 'lucide-react';
import { AvisoBorrador } from './AvisoBorrador';
import { AyudaAqui } from './AyudaAqui';
import { pedir } from './api';
import { fechaSuper } from './horario';
import { usePermisos } from './permisosPanel';
import { puenteAdminEncendido } from './puenteAdmin';

/**
 * C-CORREGIR-NOMBRE (26 dic 2026, Richard por Gerencia) — todos los países, todo tipo de cuenta. En la
 * ficha de verificación, junto al nombre, «Corregir nombre»: abre un formulario con el nombre de ahora,
 * un motivo corto obligatorio y un paso de confirmación en el mismo formulario (sin ventanas del
 * navegador). Dice qué leyó la comprobación automática en el documento y, al guardar, si el nombre
 * nuevo ya cuadra con él. Debajo, los cambios anteriores (quién, cuándo, de cuál a cuál y por qué).
 * Lo escrito no se pierde. Esconder el botón es comodidad: quien frena de verdad es el servidor.
 */
const T = {
  es: {
    boton: 'Corregir nombre',
    titulo: 'Corregir nombre',
    ayuda:
      'Úsalo cuando la persona escribió mal su nombre (una letra cambiada, un apellido que falta). Escríbelo como está en su documento. Queda anotado quién lo cambió y la persona recibe un aviso.',
    nombre: 'Nombre y apellido',
    documento: (leido: string) => `Lo que se leyó en su documento: ${leido}`,
    motivo: 'Motivo (queda en el registro)',
    motivoEjemplo: 'Qué estaba mal escrito',
    motivoCorto: 'Escribe el motivo en pocas palabras.',
    igual: 'Es el mismo nombre que ya tiene.',
    seguir: 'Revisar el cambio',
    cancelar: 'Cancelar',
    confirmar: (de: string, a: string) => `Vas a cambiar el nombre de «${de}» a «${a}».`,
    si: (a: string) => `Sí, corregir el nombre a ${a}`,
    volver: 'Volver',
    listo: (a: string) => `Listo. Ahora se llama ${a}.`,
    cuadra: 'El nombre ya cuadra con su documento.',
    noCuadra: (leido: string) =>
      `Ojo: todavía no cuadra con lo que se leyó en su documento (${leido}).`,
    aprobo: 'La comprobación automática la miró otra vez y aprobó su identidad.',
    sinAviso: 'El aviso a la persona no salió; el cambio sí quedó guardado.',
    sinComprobar: 'El nombre quedó guardado; la comprobación automática no corrió.',
    guardando: 'Guardando…',
    historial: 'Cambios del nombre',
    cambio: (de: string, a: string) => `${de} → ${a}`,
  },
  en: {
    boton: 'Fix name',
    titulo: 'Fix name',
    ayuda:
      'Use it when the person typed their name wrong (a swapped letter, a missing surname). Write it as it appears on their document. Who changed it is logged and the person gets a notice.',
    nombre: 'First and last name',
    documento: (leido: string) => `What was read on their document: ${leido}`,
    motivo: 'Reason (kept in the log)',
    motivoEjemplo: 'What was typed wrong',
    motivoCorto: 'Write the reason in a few words.',
    igual: 'It is the same name they already have.',
    seguir: 'Review the change',
    cancelar: 'Cancel',
    confirmar: (de: string, a: string) => `You’re about to change the name from “${de}” to “${a}”.`,
    si: (a: string) => `Yes, fix the name to ${a}`,
    volver: 'Back',
    listo: (a: string) => `Done. Their name is now ${a}.`,
    cuadra: 'The name now matches their document.',
    noCuadra: (leido: string) =>
      `Careful: it still doesn’t match what was read on their document (${leido}).`,
    aprobo: 'The automatic check looked again and approved their identity.',
    sinAviso: 'The notice to the person did not go out; the change was saved.',
    sinComprobar: 'The name was saved; the automatic check did not run.',
    guardando: 'Saving…',
    historial: 'Name changes',
    cambio: (de: string, a: string) => `${de} → ${a}`,
  },
};

type Documento = { leido: string; cuadra: boolean } | null;
type Cambio = { antes: string; despues: string; motivo: string; quien: string; cuando: string };
type Estado = { nombre: string; documento: Documento; historial: Cambio[] };
type Respuesta = {
  nombre: string;
  documento: Documento;
  avisado: boolean;
  robotAprobo: boolean;
  comprobacionFallo?: boolean;
};

/**
 * ¿Sale el botón? Al equipo, con el permiso de decidir verificaciones. Al Gerente de Zona (la ficha
 * habla por su puente), solo si el servidor le abre la herramienta: su permiso propio nace cerrado.
 */
export function usePuedeCorregirNombre(id: string): boolean {
  const { puedeVer } = usePermisos();
  const porPuente = puenteAdminEncendido();
  const decide = puedeVer('kyc.decidir');
  const [abierta, setAbierta] = useState(false);
  useEffect(() => {
    if (!porPuente || !decide) return;
    let vivo = true;
    pedir<Estado>('GET', `/datos/admin/kyc/${id}/nombre`)
      .then(() => {
        if (vivo) setAbierta(true);
      })
      .catch((e: unknown) => {
        // Solo un «no» del servidor lo esconde; un tropiezo de red no quita la herramienta.
        const negado = e instanceof ErrorApi && [403, 404].includes(e.estado);
        if (vivo) setAbierta(!negado);
      });
    return () => {
      vivo = false;
    };
  }, [id, porPuente, decide]);
  return decide && (!porPuente || abierta);
}

/** El botón que va junto al nombre, en la cabecera de la ficha. */
export function BotonCorregirNombre({ idioma, alTocar }: { idioma: Idioma; alTocar: () => void }) {
  const t = enIdioma(T, idioma);
  return (
    <button
      type="button"
      className="boton secundario chico"
      onClick={alTocar}
      data-testid="corregir-nombre-abrir"
    >
      <Pencil size={14} aria-hidden="true" /> {t.boton}
    </button>
  );
}

export function CorregirNombre({
  id,
  nombre,
  idioma,
  alCerrar,
  alCorregir,
}: {
  id: string;
  /** El nombre que la cuenta tiene ahora. */
  nombre: string;
  idioma: Idioma;
  alCerrar: () => void;
  /** Ya quedó corregido: el texto es lo que la ficha le dice a quien lo hizo. */
  alCorregir: (texto: string) => void;
}) {
  const t = enIdioma(T, idioma);
  const b = useBorrador({
    formulario: `corregir-nombre-${id}`,
    cuenta: 'superadmin',
    inicial: { nombre, motivo: '' },
    almacen: almacenNavegador,
  });
  const [estado, setEstado] = useState<Estado | null>(null);
  const [paso, setPaso] = useState<'llenar' | 'confirmar'>('llenar');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    let vivo = true;
    pedir<Estado>('GET', `/datos/admin/kyc/${id}/nombre`)
      .then((r) => {
        if (vivo) setEstado(r);
      })
      .catch((e: unknown) => {
        if (vivo) setError(e instanceof ErrorApi ? e.message : String(e));
      });
    return () => {
      vivo = false;
    };
  }, [id]);
  const nuevo = nombreLimpio(b.valores.nombre);
  const motivo = b.valores.motivo.trim();
  const leido = estado?.documento?.leido ?? '';

  function revisar() {
    const mal = errorNombre(nuevo, idioma, true);
    if (mal) return setError(mal);
    if (nuevo === nombre) return setError(t.igual);
    if (motivo.length < 3) return setError(t.motivoCorto);
    setError('');
    setPaso('confirmar');
  }

  async function corregir() {
    setError('');
    setEnviando(true);
    try {
      const r = await pedir<Respuesta>('POST', `/datos/admin/kyc/${id}/nombre`, {
        nombre: nuevo,
        motivo,
      });
      await b.limpiar();
      alCorregir(
        [
          t.listo(r.nombre),
          r.documento ? (r.documento.cuadra ? t.cuadra : t.noCuadra(r.documento.leido)) : '',
          r.robotAprobo ? t.aprobo : '',
          r.comprobacionFallo ? t.sinComprobar : '',
          r.avisado ? '' : t.sinAviso,
        ]
          .filter(Boolean)
          .join(' '),
      );
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
      setPaso('llenar');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form
      className="tarjeta-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (paso === 'llenar') revisar();
        else void corregir();
      }}
      data-testid="corregir-nombre"
    >
      <h2>
        {t.titulo} <AyudaAqui guia="fix-account-name" idioma={idioma} />
      </h2>
      <p className="pista">{t.ayuda}</p>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      {paso === 'llenar' ? (
        <>
          <label>
            {t.nombre}
            <input
              name="nombre"
              value={b.valores.nombre}
              onChange={(e) => b.cambiar('nombre', e.target.value)}
              autoComplete="off"
              autoCapitalize="words"
              spellCheck={false}
              maxLength={80}
              data-testid="corregir-nombre-campo"
            />
          </label>
          {leido ? (
            <p className="pista" data-testid="corregir-nombre-documento">
              {t.documento(leido)}
            </p>
          ) : null}
          <label>
            {t.motivo}
            <input
              name="motivo"
              value={b.valores.motivo}
              onChange={(e) => b.cambiar('motivo', e.target.value)}
              placeholder={t.motivoEjemplo}
              autoComplete="off"
              maxLength={200}
              data-testid="corregir-nombre-motivo"
            />
          </label>
        </>
      ) : (
        <p data-testid="corregir-nombre-confirmar">
          <strong>{t.confirmar(nombre, nuevo)}</strong>
        </p>
      )}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      <p>
        {paso === 'llenar' ? (
          <>
            <button type="submit" className="boton">
              {t.seguir}
            </button>{' '}
            <button
              type="button"
              className="enlace"
              onClick={() => {
                // Cancelar a propósito tira lo escrito (regla del borrador).
                void b.limpiar();
                alCerrar();
              }}
            >
              {t.cancelar}
            </button>
          </>
        ) : (
          <>
            <button type="submit" className="boton" disabled={enviando}>
              {enviando ? t.guardando : t.si(nuevo)}
            </button>{' '}
            <button
              type="button"
              className="enlace"
              disabled={enviando}
              onClick={() => setPaso('llenar')}
            >
              {t.volver}
            </button>
          </>
        )}
      </p>
      {estado?.historial.length ? (
        <div data-testid="corregir-nombre-historial">
          <h3>{t.historial}</h3>
          <ul className="super-lista">
            {estado.historial.map((h) => (
              <li key={`${h.cuando}-${h.despues}`}>
                {fechaSuper(h.cuando, idioma)} · <strong>{h.quien}</strong> ·{' '}
                {t.cambio(h.antes, h.despues)}
                {h.motivo ? ` · ${h.motivo}` : ''}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </form>
  );
}
