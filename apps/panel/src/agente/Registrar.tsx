import { useState } from 'react';
import { type Idioma, almacenNavegador, enIdioma, useBorrador } from '@tumbite/compartido';
import { LuzTrabajo, type Luz } from '../panel/KycSimple';
import { CasillaFoto, FOTOS_REGISTRO, T_REGISTRAR } from '../panel/RegistrarConductor';
import type { ZonaGerente } from './Equipo';
import '../panel/registrarConductor.css';

/**
 * C-REGISTRO-GERENTE (7 dic 2026, Richard: «la opción de hacer el KYC») — todos los países.
 *
 * El Gerente de Zona registra y verifica a un conductor de SU ciudad desde su panel, en persona: sus
 * datos, la cédula, su cara y la moto con sus fotos. Va a `POST /datos/agent/drivers/register`, que usa
 * la MISMA alta del equipo interno (mismas reglas: celular repetido, edad del país, placa, fotos y
 * consentimiento). La ciudad es la suya y no se elige. Lo escrito se guarda solo en este navegador.
 */
const T_GERENTE = {
  es: {
    intro:
      'Verifica a la persona en persona: escribe sus datos como están en su cédula y toma las fotos con la cámara. Al terminar, entra a tu equipo y el equipo de Divoox revisa sus fotos: le avisamos por WhatsApp apenas su cuenta quede activa.',
    ciudad: 'Ciudad',
    volver: 'Volver al inicio',
    guardar: 'Registrar y enviar a Divoox',
    listo: 'Conductor registrado',
    enRevision:
      'Ya está en tu equipo. El equipo de Divoox revisa sus fotos y le avisa por WhatsApp apenas su cuenta quede activa.',
    cerrada:
      'Tu ciudad todavía no recibe conductores. Escríbele al equipo de Divoox para encenderla.',
    completar: 'Completar su verificación',
  },
  en: {
    intro:
      'Verify the person face to face: type their details exactly as on their ID and take the photos with the camera. When you finish, they join your team and the Divoox team reviews their photos: we let them know on WhatsApp as soon as their account is active.',
    ciudad: 'City',
    volver: 'Back to home',
    guardar: 'Register and send to Divoox',
    listo: 'Driver registered',
    enRevision:
      'They are already on your team. The Divoox team reviews their photos and lets them know on WhatsApp as soon as their account is active.',
    cerrada: 'Your city is not taking drivers yet. Write to the Divoox team to turn it on.',
    completar: 'Complete their verification',
  },
};

const CAMPOS = [
  'nombre',
  'telefono',
  'fechaNacimiento',
  'cedula',
  'correo',
  'marca',
  'modelo',
  'color',
  'anio',
  'placa',
  'placaEstado',
] as const;
type Campo = (typeof CAMPOS)[number];
type CampoFoto = (typeof FOTOS_REGISTRO)[number][0];
const VACIO: Record<Campo, string> = {
  nombre: '',
  telefono: '',
  fechaNacimiento: '',
  cedula: '',
  correo: '',
  marca: '',
  modelo: '',
  color: '',
  anio: '',
  placa: '',
  placaEstado: '',
};
type Resultado = {
  id: string;
  codigo: string | null;
  luz: Luz;
  aviso: { whatsappEnviado: boolean; texto: string; telefono: string };
};

export function RegistrarGerente({
  idioma,
  zona,
  alTerminar,
  alVolver,
  alCompletar,
}: {
  idioma: Idioma;
  zona: ZonaGerente;
  alTerminar: () => void;
  alVolver: () => void;
  /** C-GERENTE-COMPLETA-VERIFICACION: el celular ya es de un conductor: completar su verificación. */
  alCompletar?: (id: string) => void;
}) {
  const t = enIdioma(T_REGISTRAR, idioma);
  const tg = enIdioma(T_GERENTE, idioma);
  const b = useBorrador({
    formulario: 'gerente-registrar-conductor',
    inicial: VACIO,
    almacen: almacenNavegador,
  });
  const datos = b.valores;
  const [fotos, setFotos] = useState<Partial<Record<CampoFoto, File>>>({});
  const [acepto, setAcepto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<{
    texto: string;
    campo?: string;
    conductor?: string;
  } | null>(null);
  const [hecho, setHecho] = useState<Resultado | null>(null);
  const [copiado, setCopiado] = useState(false);

  const reiniciar = () => {
    void b.limpiar();
    setFotos({});
    setAcepto(false);
    setError(null);
    setHecho(null);
    setCopiado(false);
  };

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      const f = new FormData();
      // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
      for (const c of CAMPOS) if (datos[c]) f.set(c, String(datos[c]).trim());
      f.set('zonaId', zona.id);
      f.set('idioma', idioma);
      if (acepto) f.set('consentimiento', 'si');
      for (const [c, archivo] of Object.entries(fotos)) if (archivo) f.set(c, archivo);
      const r = await fetch('/datos/agent/drivers/register', {
        method: 'POST',
        credentials: 'same-origin',
        body: f,
      });
      const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
      if (!r.ok) {
        const cuenta = j.cuenta as { id?: string; rol?: string } | undefined;
        setError({
          texto: typeof j.error === 'string' && j.error ? j.error : t.noSe,
          campo: typeof j.campo === 'string' ? j.campo : undefined,
          // Ya se registró solo: en vez de otra cuenta, se completa la que tiene.
          conductor:
            j.codigo === 'telefono_con_cuenta' && cuenta?.rol === 'repartidor'
              ? cuenta.id
              : undefined,
        });
        return;
      }
      setHecho(j as unknown as Resultado);
      void b.limpiar();
      alTerminar();
    } catch {
      setError({ texto: t.sinConexion });
    } finally {
      setEnviando(false);
    }
  }

  if (!zona.recibeConductores)
    return (
      <section className="agente-flujo">
        <p className="agente-aviso">{tg.cerrada}</p>
        <button type="button" className="boton secundario" onClick={alVolver}>
          {tg.volver}
        </button>
      </section>
    );

  if (hecho) {
    const wa = `https://wa.me/${hecho.aviso.telefono.replace(/\D/g, '')}?text=${encodeURIComponent(hecho.aviso.texto)}`;
    return (
      <section className="registrar-conductor" data-testid="gerente-registro-hecho">
        <h2>{tg.listo}</h2>
        <p className="aviso-ok" role="status">
          {tg.enRevision}
        </p>
        {hecho.codigo ? (
          <p>
            {t.codigo}: <strong>{hecho.codigo}</strong>
          </p>
        ) : null}
        <LuzTrabajo luz={hecho.luz} idioma={idioma} />
        <p className={hecho.aviso.whatsappEnviado ? 'aviso-ok' : 'aviso'} role="status">
          {hecho.aviso.whatsappEnviado ? t.whatsappSalio : t.whatsappNo}
        </p>
        <pre className="registrar-mensaje">{hecho.aviso.texto}</pre>
        <div className="fila-botones">
          <a className="boton" href={wa} target="_blank" rel="noopener noreferrer">
            {t.mandar}
          </a>
          <button
            type="button"
            className="boton secundario"
            onClick={() => {
              void navigator.clipboard?.writeText(hecho.aviso.texto).then(() => setCopiado(true));
            }}
          >
            {copiado ? t.copiado : t.copiar}
          </button>
          <button type="button" className="boton secundario" onClick={reiniciar}>
            {t.otro}
          </button>
          <button type="button" className="boton secundario" onClick={alVolver}>
            {tg.volver}
          </button>
        </div>
      </section>
    );
  }

  const casilla = (c: Campo, etiqueta: string, extra: Record<string, unknown> = {}) => (
    <label className={`campo${error?.campo === c ? ' con-error' : ''}`}>
      <span>{etiqueta}</span>
      <input
        name={c}
        // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
        value={datos[c] ?? ''}
        onChange={(e) => b.cambiar(c, e.target.value)}
        aria-invalid={error?.campo === c}
        {...extra}
      />
    </label>
  );
  const obligatoriaAqui = (c: CampoFoto, obligatoria: boolean) =>
    obligatoria && !(c === 'registro' && zona.tituloOpcional);
  const faltaFoto = FOTOS_REGISTRO.some(
    // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
    ([c, obligatoria]) => obligatoriaAqui(c, obligatoria) && !fotos[c],
  );
  return (
    <form
      className="registrar-conductor"
      onSubmit={(e) => void enviar(e)}
      noValidate
      data-testid="gerente-registrar"
    >
      <h2>{t.titulo}</h2>
      <p className="suave">{tg.intro}</p>
      <fieldset>
        <legend>{t.persona}</legend>
        {casilla('nombre', t.nombre, { autoComplete: 'off', maxLength: 80 })}
        {casilla('telefono', t.telefono, { type: 'tel', inputMode: 'tel', maxLength: 20 })}
        <label className="campo">
          <span>{tg.ciudad}</span>
          <input value={zona.nombre} readOnly aria-readonly="true" />
        </label>
        {casilla('fechaNacimiento', t.nacimiento, { type: 'date' })}
        {casilla('cedula', t.cedula, { inputMode: 'numeric', maxLength: 20 })}
        {casilla('correo', t.correo, { type: 'email', autoComplete: 'off', maxLength: 120 })}
        <small className="suave">{t.correoAyuda}</small>
      </fieldset>
      <fieldset>
        <legend>{t.moto}</legend>
        {casilla('marca', t.marca, { maxLength: 40 })}
        {casilla('modelo', t.modelo, { maxLength: 40 })}
        {casilla('color', t.color, { maxLength: 30 })}
        {casilla('anio', t.anio, { inputMode: 'numeric', maxLength: 4 })}
        {casilla('placa', t.placa, { maxLength: 10, style: { textTransform: 'uppercase' } })}
        {zona.pais === 'US' && casilla('placaEstado', t.placaEstado, { maxLength: 2 })}
      </fieldset>
      <fieldset>
        <legend>{t.fotos}</legend>
        <div className="registrar-fotos">
          {FOTOS_REGISTRO.map(([c, , camara]) => (
            <CasillaFoto
              key={c}
              etiqueta={
                c === 'registro' && zona.tituloOpcional
                  ? t.registroPiloto
                  : // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
                    t[c]
              }
              // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
              archivo={fotos[c]}
              conError={error?.campo === c}
              idioma={idioma}
              camara={camara}
              textos={{ elegir: t.elegir, cambiar: t.cambiar }}
              cambiar={(a) => setFotos((f) => ({ ...f, [c]: a }))}
              alFallar={(m) => setError({ texto: m })}
            />
          ))}
        </div>
      </fieldset>
      <label className={`casilla${error?.campo === 'consentimiento' ? ' con-error' : ''}`}>
        <input type="checkbox" checked={acepto} onChange={(e) => setAcepto(e.target.checked)} />
        <span>{t.consentimiento}</span>
      </label>
      {error ? (
        <p className="error-campo" role="alert">
          {error.texto}
        </p>
      ) : null}
      {error?.conductor && alCompletar ? (
        <button
          type="button"
          className="boton"
          onClick={() => alCompletar(error.conductor!)}
          data-testid="gerente-completar-existente"
        >
          {tg.completar}
        </button>
      ) : null}
      <small className="suave">{t.borrador}</small>
      <div className="fila-botones">
        <button type="submit" className="boton" disabled={enviando || !acepto || faltaFoto}>
          {enviando ? t.guardando : tg.guardar}
        </button>
        <button type="button" className="boton secundario" onClick={alVolver}>
          {t.cancelar}
        </button>
      </div>
    </form>
  );
}
