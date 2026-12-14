import { useEffect, useState } from 'react';
import { type Idioma, almacenNavegador, enIdioma, useBorrador } from '@tumbite/compartido';
import { pedir } from './zonaPanel';
import { FranjaAutomatica } from './Soporte';
import { CasillaFoto, FOTOS_REGISTRO, T_REGISTRAR } from '../panel/RegistrarConductor';
import type { ZonaGerente } from './Equipo';
import '../panel/registrarConductor.css';

/**
 * C-GERENTE-COMPLETA-VERIFICACION (7 dic 2026, orden de Richard) — todos los países.
 *
 * La verificación de UN conductor de la ciudad del Gerente: en qué va cada paso (falta, en revisión,
 * aprobado, pedido de nuevo), lo que el equipo de Divoox pidió de nuevo y las fotos que el Gerente
 * puede tomar en persona para completarla. Lee `GET /datos/agent/drivers/:id/verification` y envía a
 * `POST` la misma ruta. Nunca aprueba: lo completado queda en revisión de Divoox.
 */
export type EstadoPaso = 'falta' | 'en_revision' | 'aprobado' | 'pedido_de_nuevo';
type CampoFoto = 'doc_frente' | 'doc_reverso' | 'cara' | 'moto_frente' | 'moto_placa' | 'registro';
type Estado = {
  conductor: { id: string; nombre: string };
  identidad: EstadoPaso;
  motivo: string | null;
  vehiculo: { estado: EstadoPaso; tipo: string | null; descripcion: string };
  tiene: Record<CampoFoto, boolean>;
  pedidos: { clave: string; motivo: string; venceEn: string }[];
};

export const T_VERIFICACION = {
  es: {
    titulo: 'Verificación',
    // C-SOPORTE-GERENTE: la franja de lo automático.
    automatico:
      'La revisión de documentos es automática. Aquí te quedan solo los casos que el sistema no pudo aprobar solo.',
    identidad: 'Identidad',
    vehiculo: 'Vehículo',
    estados: {
      falta: 'Falta',
      en_revision: 'En revisión de Divoox',
      aprobado: 'Aprobado',
      pedido_de_nuevo: 'Divoox pidió una foto nueva',
    } satisfies Record<EstadoPaso, string>,
    pedido: 'Divoox pidió de nuevo',
    claves: {
      cedula: 'la cédula',
      cara: 'la foto de la cara',
      licencia: 'la licencia',
      foto_frente: 'la moto de frente',
      foto_placa: 'la placa',
      foto_interior: 'el interior',
      // C-CARGA-REFRIGERADA
      foto_equipo_frio: 'la foto del equipo de frío',
      permiso_sanitario: 'el permiso sanitario',
      registro: 'el título o carnet',
      seguro: 'el seguro',
      vehiculo: 'las fotos de la moto',
    } as Record<string, string>,
    intro:
      'Con la persona a tu lado, toma las fotos que faltan. Al enviarlas, el equipo de Divoox las revisa y le avisa por WhatsApp.',
    todoListo:
      'No falta ninguna foto. El equipo de Divoox se encarga del resto y le avisa por WhatsApp.',
    datosMoto: 'Datos de la moto (no tiene vehículo registrado)',
    enviar: 'Enviar a revisión de Divoox',
    enviando: 'Enviando…',
    enviado: 'Listo: quedó en revisión de Divoox.',
    volver: 'Volver',
    cargando: 'Cargando…',
    error: 'No pudimos abrir su verificación. Revisa tu conexión e intenta de nuevo.',
  },
  en: {
    titulo: 'Verification',
    automatico:
      'Document review is automatic. Here you only get the cases the system could not approve on its own.',
    identidad: 'Identity',
    vehiculo: 'Vehicle',
    estados: {
      falta: 'Missing',
      en_revision: 'In review by Divoox',
      aprobado: 'Approved',
      pedido_de_nuevo: 'Divoox asked for a new photo',
    } satisfies Record<EstadoPaso, string>,
    pedido: 'Divoox asked again for',
    claves: {
      cedula: 'the ID',
      cara: 'the photo of their face',
      licencia: 'the license',
      foto_frente: 'the motorcycle, front',
      foto_placa: 'the plate',
      foto_interior: 'the interior',
      // C-CARGA-REFRIGERADA
      foto_equipo_frio: 'the cooling unit photo',
      permiso_sanitario: 'the health permit',
      registro: 'the title or registration',
      seguro: 'the insurance',
      vehiculo: 'the motorcycle photos',
    } as Record<string, string>,
    intro:
      'With the person next to you, take the photos that are missing. When you send them, the Divoox team reviews them and lets them know on WhatsApp.',
    todoListo:
      'No photo is missing. The Divoox team takes it from here and lets them know on WhatsApp.',
    datosMoto: 'Motorcycle details (no vehicle on file)',
    enviar: 'Send to Divoox for review',
    enviando: 'Sending…',
    enviado: 'Done: it is now in review by Divoox.',
    volver: 'Back',
    cargando: 'Loading…',
    error: 'We could not open their verification. Check your connection and try again.',
  },
};

const IDENTIDAD: CampoFoto[] = ['doc_frente', 'doc_reverso', 'cara'];
const VEHICULO: CampoFoto[] = ['moto_frente', 'moto_placa', 'registro'];
/** Qué pedido del equipo cierra cada foto (pedidosReemplazo.ts). */
const PEDIDO_DE: Record<CampoFoto, string[]> = {
  doc_frente: ['cedula'],
  doc_reverso: ['cedula'],
  cara: ['cara'],
  moto_frente: ['foto_frente', 'vehiculo'],
  moto_placa: ['foto_placa', 'vehiculo'],
  registro: ['registro'],
};
const CAMARA = new Map<string, 'environment' | 'user'>(
  FOTOS_REGISTRO.map(([c, , cam]) => [c, cam]),
);

export function VerificacionConductor({
  idioma,
  conductorId,
  zona,
  alVolver,
}: {
  idioma: Idioma;
  conductorId: string;
  zona: ZonaGerente;
  alVolver: () => void;
}) {
  const t = enIdioma(T_VERIFICACION, idioma);
  const tr = enIdioma(T_REGISTRAR, idioma);
  const [estado, setEstado] = useState<Estado | null>(null);
  const [fallo, setFallo] = useState(false);
  const [fotos, setFotos] = useState<Partial<Record<CampoFoto, File>>>({});
  // Los datos de la moto se guardan solos en este navegador mientras termina (reglas de formularios).
  const borrador = useBorrador({
    formulario: `gerente-verificacion-moto-${conductorId}`,
    inicial: { marca: '', modelo: '', color: '', anio: '', placa: '', placaEstado: '' },
    almacen: almacenNavegador,
  });
  const moto = borrador.valores;
  const [acepto, setAcepto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<{ texto: string; campo?: string } | null>(null);
  const [hecho, setHecho] = useState(false);

  useEffect(() => {
    let vivo = true;
    pedir<Estado>(
      'GET',
      `/datos/agent/drivers/${encodeURIComponent(conductorId)}/verification`,
    ).then(
      (r) => {
        if (!vivo) return;
        setEstado(r);
        setFallo(false);
      },
      () => {
        if (vivo) setFallo(true);
      },
    );
    return () => {
      vivo = false;
    };
  }, [conductorId]);

  if (!estado)
    return (
      <section className="agente-flujo">
        <p className={fallo ? 'agente-aviso peligro' : 'pista'} role="status">
          {fallo ? t.error : t.cargando}
        </p>
        <button type="button" className="boton secundario" onClick={alVolver}>
          {t.volver}
        </button>
      </section>
    );

  // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
  const pedida = (c: CampoFoto) => estado.pedidos.some((p) => PEDIDO_DE[c].includes(p.clave));
  // Se ofrecen las que faltan y las que Divoox pidió de nuevo; nunca las de un paso ya aprobado.
  const ofrecer = (c: CampoFoto, paso: EstadoPaso) =>
    paso !== 'aprobado' && paso !== 'en_revision'
      ? // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
        !estado.tiene[c] || pedida(c)
      : paso === 'en_revision' && pedida(c);
  const deIdentidad = IDENTIDAD.filter((c) => ofrecer(c, estado.identidad));
  const deVehiculo = VEHICULO.filter((c) => ofrecer(c, estado.vehiculo.estado));
  const campos = [...deIdentidad, ...deVehiculo];
  // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
  const pideDatosMoto = !estado.vehiculo.tipo && deVehiculo.some((c) => fotos[c]);
  // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
  const algunaFoto = campos.some((c) => fotos[c]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      const f = new FormData();
      if (acepto) f.set('consentimiento', 'si');
      for (const c of campos) {
        // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
        const a = fotos[c];
        if (a) f.set(c, a);
      }
      if (pideDatosMoto)
        for (const [k, v] of Object.entries(moto)) if (v) f.set(k, String(v).trim());
      const r = await fetch(
        `/datos/agent/drivers/${encodeURIComponent(conductorId)}/verification`,
        {
          method: 'POST',
          credentials: 'same-origin',
          body: f,
        },
      );
      const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
      if (!r.ok) {
        setError({
          texto: typeof j.error === 'string' && j.error ? j.error : tr.noSe,
          campo: typeof j.campo === 'string' ? j.campo : undefined,
        });
        return;
      }
      setEstado(j as unknown as Estado);
      setFotos({});
      setAcepto(false);
      setHecho(true);
      void borrador.limpiar();
    } catch {
      setError({ texto: tr.sinConexion });
    } finally {
      setEnviando(false);
    }
  }

  const chip = (paso: EstadoPaso) => (
    <span
      className={`gerente-estado ${paso === 'aprobado' ? 'puede' : paso === 'en_revision' ? 'espera' : 'falta'}`}
    >
      {new Map(Object.entries(t.estados)).get(paso)}
    </span>
  );
  const casillaMoto = (
    k: keyof typeof moto,
    etiqueta: string,
    extra: Record<string, unknown> = {},
  ) => (
    <label className={`campo${error?.campo === k ? ' con-error' : ''}`}>
      <span>{etiqueta}</span>
      <input
        name={k}
        // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
        value={moto[k]}
        onChange={(ev) => borrador.cambiar(k, ev.target.value)}
        {...extra}
      />
    </label>
  );

  return (
    <form
      className="registrar-conductor"
      onSubmit={(e) => void enviar(e)}
      noValidate
      data-testid="gerente-verificacion"
    >
      <h2>
        {t.titulo} · {estado.conductor.nombre}
      </h2>
      <FranjaAutomatica texto={t.automatico} />
      <ul className="gerente-pasos" data-testid="gerente-verificacion-pasos">
        <li>
          <strong>{t.identidad}</strong> {chip(estado.identidad)}
          {estado.motivo ? <small className="suave">{estado.motivo}</small> : null}
        </li>
        <li>
          <strong>{t.vehiculo}</strong> {chip(estado.vehiculo.estado)}
          {estado.vehiculo.descripcion ? (
            <small className="suave">{estado.vehiculo.descripcion}</small>
          ) : null}
        </li>
      </ul>
      {estado.pedidos.length ? (
        <p className="agente-aviso" role="status">
          {t.pedido}:{' '}
          {estado.pedidos
            .map((p) => {
              const nombre = new Map(Object.entries(t.claves)).get(p.clave) ?? p.clave;
              return p.motivo ? `${nombre} (${p.motivo})` : nombre;
            })
            .join(', ')}
        </p>
      ) : null}
      {hecho ? (
        <p className="aviso-ok" role="status">
          {t.enviado}
        </p>
      ) : null}
      {campos.length === 0 ? (
        <p className="pista">{t.todoListo}</p>
      ) : (
        <>
          <p className="suave">{t.intro}</p>
          <fieldset>
            <legend>{tr.fotos}</legend>
            <div className="registrar-fotos">
              {campos.map((c) => (
                <CasillaFoto
                  key={c}
                  // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
                  etiqueta={c === 'registro' && zona.tituloOpcional ? tr.registroPiloto : tr[c]}
                  // eslint-disable-next-line security/detect-object-injection -- llave fija de una lista del propio código
                  archivo={fotos[c]}
                  conError={error?.campo === c}
                  idioma={idioma}
                  camara={CAMARA.get(c) ?? 'environment'}
                  textos={{ elegir: tr.elegir, cambiar: tr.cambiar }}
                  cambiar={(a) => setFotos((f) => ({ ...f, [c]: a }))}
                  alFallar={(m) => setError({ texto: m })}
                />
              ))}
            </div>
          </fieldset>
          {pideDatosMoto ? (
            <fieldset>
              <legend>{t.datosMoto}</legend>
              {casillaMoto('marca', tr.marca, { maxLength: 40 })}
              {casillaMoto('modelo', tr.modelo, { maxLength: 40 })}
              {casillaMoto('color', tr.color, { maxLength: 30 })}
              {casillaMoto('anio', tr.anio, { inputMode: 'numeric', maxLength: 4 })}
              {casillaMoto('placa', tr.placa, {
                maxLength: 10,
                style: { textTransform: 'uppercase' },
              })}
              {zona.pais === 'US' && casillaMoto('placaEstado', tr.placaEstado, { maxLength: 2 })}
            </fieldset>
          ) : null}
          <label className={`casilla${error?.campo === 'consentimiento' ? ' con-error' : ''}`}>
            <input type="checkbox" checked={acepto} onChange={(e) => setAcepto(e.target.checked)} />
            <span>{tr.consentimiento}</span>
          </label>
        </>
      )}
      {error ? (
        <p className="error-campo" role="alert">
          {error.texto}
        </p>
      ) : null}
      <div className="fila-botones">
        {campos.length ? (
          <button type="submit" className="boton" disabled={enviando || !acepto || !algunaFoto}>
            {enviando ? t.enviando : t.enviar}
          </button>
        ) : null}
        <button type="button" className="boton secundario" onClick={alVolver}>
          {t.volver}
        </button>
      </div>
    </form>
  );
}
