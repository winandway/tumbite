import { useEffect, useState, useRef } from 'react';
import { type Idioma, enIdioma, useBorrador, almacenNavegador } from '@tumbite/compartido';
import { T_MOTO } from '../panel/SuperMoto';
import { T_KYC, textoFalta, type Luz } from '../panel/KycSimple';
import { pedir, verFotoAgente } from './zonaPanel';
import './fichaZona.css';

type Persona = {
  rol?: 'cliente' | 'repartidor' | 'restaurante';
  contacto?: string;
  nombre: string;
  id: string;
  codigo: string | null;
  placa: string | null;
};
type Documento = {
  clave: string;
  tipo?: string;
  estado: string;
  opcional: boolean;
  fotos: string[];
  quien: string | null;
  frena: boolean;
};
type Caso = {
  persona: Persona;
  servicios?: { nombre: string; motivo: string; requisitos: string[] }[];
  luz: Luz;
  pedidos: { clave: string; motivo: string; bloquea: boolean; venceEn: string }[];
  documentos: Documento[];
  corregir: boolean;
  pago?: {
    estado: 'banco' | 'pendiente' | 'sinGerente' | 'minimo' | 'solicitar';
    metodo: boolean;
    minimo: number;
    moneda: string;
  };
};
type Props = {
  alRevisar?: (id: string) => void;
  idioma: Idioma;
  alVerificar?: (id: string) => void;
};
const ruta = '/datos/agent/drivers/';
function Original({ url, en }: { url: string; en: boolean }) {
  const [abrir, setAbrir] = useState(false);
  const [imagen, setImagen] = useState('');
  useEffect(() => {
    if (!abrir) return;
    let vivo = true;
    let recurso = '';
    void verFotoAgente(url).then(
      (x) => {
        recurso = x;
        if (vivo) setImagen(x);
        else URL.revokeObjectURL(x);
      },
      () => {
        if (vivo) setImagen('error');
      },
    );
    return () => {
      vivo = false;
      if (recurso) URL.revokeObjectURL(recurso);
    };
  }, [url, abrir]);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setImagen('');
          setAbrir(!abrir);
        }}
      >
        {abrir ? (en ? 'Close' : 'Cerrar') : en ? 'View original' : 'Ver original'}
      </button>
      {abrir &&
        (imagen === 'error' ? (
          <p role="alert">
            {en
              ? 'Access failed. Close and try again.'
              : 'No se pudo abrir. Cierra y vuelve a intentar.'}
          </p>
        ) : imagen ? (
          <img
            loading="lazy"
            decoding="async"
            src={imagen}
            alt={en ? 'Private document' : 'Documento privado'}
          />
        ) : (
          '…'
        ))}
    </>
  );
}
export function FichaZona({ idioma, alVerificar, alRevisar }: Props) {
  const en = idioma === 'en';
  const t = enIdioma(T_KYC, idioma);
  // Puede contener cédula o teléfono. Ninguna búsqueda se persiste.
  const busqueda = useBorrador({
    formulario: 'gerente-consulta',
    inicial: { texto: '' },
    sensibles: ['texto'],
    almacen: almacenNavegador,
  });
  const texto = busqueda.valores.texto;
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function enfocar(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !campo.current?.disabled) {
        e.preventDefault();
        campo.current?.focus();
        campo.current?.select();
      }
    }
    window.addEventListener('keydown', enfocar);
    return () => window.removeEventListener('keydown', enfocar);
  }, []);
  const [consulta, setConsulta] = useState<{ texto: string; desde: number } | null>(null);
  const [lista, mostrar] = useState<{ personas: Persona[]; mas: boolean } | null>(null);
  const [id, setId] = useState('');
  const [caso, abrir] = useState<Caso | null>(null);
  const [error, fallo] = useState('');
  const [actualizar, recargar] = useState(0);
  const [corregir, seleccionar] = useState('');
  const [ocupado, enviar] = useState(false);
  const mensaje = en
    ? 'Could not load this information. Try again.'
    : 'No se pudo consultar. Vuelve a intentarlo.';
  function elegir(nuevo: string) {
    fallo('');
    abrir(null);
    seleccionar('');
    setId(nuevo);
  }
  function buscar(nueva: typeof consulta) {
    elegir('');
    mostrar(null);
    setConsulta(nueva);
  }
  const valida = texto.trim().length >= 2 && /[a-zA-Z0-9À-ž]/.test(texto);
  useEffect(() => {
    if (!valida || consulta || id) return;
    const timer = setTimeout(() => setConsulta({ texto: texto.trim(), desde: 0 }), 350);
    return () => clearTimeout(timer);
  }, [texto, valida, consulta, id]);
  useEffect(() => {
    const ctrl = new AbortController();
    if (id)
      void pedir<Caso>('GET', ruta + encodeURIComponent(id) + '/case', undefined, {
        senal: ctrl.signal,
      }).then(
        (r) => {
          if (!ctrl.signal.aborted) abrir(r);
        },
        () => {
          if (!ctrl.signal.aborted) fallo(mensaje);
        },
      );
    else if (consulta) {
      void pedir<{ personas: Persona[]; mas: boolean }>(
        'POST',
        ruta + 'search',
        { ...consulta, cuentas: true },
        {
          senal: ctrl.signal,
        },
      ).then(
        (r) => {
          if (!ctrl.signal.aborted) mostrar(r);
        },
        () => {
          if (!ctrl.signal.aborted) fallo(mensaje);
        },
      );
    }
    return () => ctrl.abort();
  }, [consulta, id, mensaje, actualizar]);
  const requisitos = new Map(Object.entries(enIdioma(T_MOTO, idioma).requisitos));
  const nombre = (k: string) =>
    k === 'foto_frente'
      ? en
        ? 'Vehicle front photo'
        : 'Foto frontal del vehículo'
      : k === 'licencia_conducir'
        ? en
          ? 'Driver’s license'
          : 'Licencia de conducir'
        : (requisitos.get(k) ?? new Map(Object.entries(t.titulo)).get(k) ?? k.replaceAll('_', ' '));
  const pago = caso?.pago;
  const estados = {
    banco: en ? 'Check the bank withdrawal in Driver.' : 'Consulta el retiro bancario en Driver.',
    pendiente: en
      ? 'Requested. Check pending payouts.'
      : 'Solicitud recibida. Revisa Retiros por pagar.',
    sinGerente: en
      ? 'No active payout manager. Contact Divoox.'
      : 'Sin gerente activo para pagar. Consulta con Divoox.',
    minimo:
      (en ? 'Below withdrawal minimum of ' : 'No alcanza el mínimo de ') +
      (pago
        ? new Intl.NumberFormat(en ? 'en-US' : 'es-US', {
            style: 'currency',
            currency: pago.moneda,
          }).format(pago.minimo / 100)
        : ''),
    solicitar: en
      ? 'No pending request. The driver can request a withdrawal in Driver.'
      : 'Sin solicitud pendiente. El conductor puede pedir el retiro en Driver.',
  };
  return (
    <section className="ficha-zona">
      <h3>{en ? 'Search your zone' : 'Buscar en tu zona'}</h3>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valida) buscar({ texto: texto.trim(), desde: 0 });
        }}
      >
        <label>
          {en
            ? 'Name, email, phone, plate, ID or code'
            : 'Nombre, correo, celular, placa, cédula o código'}
          <input
            type="search"
            ref={campo}
            aria-keyshortcuts="Meta+k Control+k"
            placeholder={
              en ? 'Drivers, customers or merchants' : 'Conductores, clientes o comercios'
            }
            disabled={ocupado}
            required
            minLength={2}
            maxLength={80}
            autoComplete="off"
            value={texto}
            onChange={(e) => {
              busqueda.cambiar('texto', e.target.value);
              buscar(null);
            }}
          />
        </label>
        <button disabled={!valida || ocupado}>{en ? 'Search' : 'Buscar'}</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {!error && ((id && !caso) || (!id && consulta && !lista)) && (
        <p role="status">{en ? 'Loading…' : 'Consultando…'}</p>
      )}
      {!id && lista && consulta && (
        <>
          {!lista.personas.length && (
            <p>{en ? 'No matches in this zone.' : 'Sin resultados en esta zona.'}</p>
          )}
          {lista.personas.map((p) =>
            p.rol && p.rol !== 'repartidor' ? (
              <div key={p.id} className="fz-fila">
                <strong>{p.nombre}</strong>
                <small>
                  {p.rol === 'cliente'
                    ? en
                      ? 'Customer'
                      : 'Cliente'
                    : en
                      ? 'Merchant'
                      : 'Comercio'}{' '}
                  · {p.contacto}
                </small>
              </div>
            ) : (
              <button type="button" className="fz-fila" key={p.id} onClick={() => elegir(p.id)}>
                {[p.nombre, p.placa, p.codigo].filter(Boolean).join(' · ')} ›
                <small>
                  {[en ? 'Driver' : 'Conductor', p.contacto].filter(Boolean).join(' · ')}
                </small>
              </button>
            ),
          )}
          {consulta.desde > 0 && (
            <button onClick={() => buscar({ ...consulta, desde: consulta.desde - 20 })}>
              {en ? 'Previous' : 'Anterior'}
            </button>
          )}
          {lista.mas && (
            <button onClick={() => buscar({ ...consulta, desde: consulta.desde + 20 })}>
              {en ? 'Next' : 'Siguiente'}
            </button>
          )}
        </>
      )}
      {id && (
        <button disabled={ocupado} onClick={() => elegir('')}>
          {en ? '← Results' : '← Resultados'}
        </button>
      )}
      {id && caso && caso.persona.id === id && (
        <article>
          <h3>{caso.persona.nombre}</h3>
          {alRevisar && (
            <button disabled={ocupado} onClick={() => alRevisar(id)}>
              {en ? 'Review documents' : 'Revisar documentos'}
            </button>
          )}
          <strong>
            {caso.luz.puede
              ? en
                ? 'Can work'
                : 'Puede trabajar'
              : caso.luz.enEspera
                ? en
                  ? 'Waiting for zone opening'
                  : 'En espera de apertura'
                : en
                  ? 'Cannot work yet'
                  : 'Todavía no puede trabajar'}
          </strong>
          {caso.pedidos.map((p) => (
            <div className="fz-pedido" key={p.clave}>
              <b>{nombre(p.clave)}</b>
              <p>{p.motivo}</p>
              {p.bloquea
                ? en
                  ? 'Paused. The driver must resubmit this in Driver.'
                  : 'En pausa. El conductor debe volver a enviarlo en Driver.'
                : (en ? 'Resubmit by ' : 'Reenviar antes del ') + p.venceEn + ' UTC'}
            </div>
          ))}
          {caso.luz.faltan
            .filter((f) => !f.reemplazo && !(f.clave === 'requisitos' && caso.servicios?.length))
            .map((f) => (
              <p key={f.clave}>
                {f.quien === 'conductor' ? (en ? 'Driver' : 'Conductor') : 'Divoox'} ·{' '}
                {textoFalta(t, f)}
              </p>
            ))}
          {caso.servicios?.map((s) => (
            <p key={s.nombre}>
              <b>{s.nombre}</b> ·{' '}
              {s.motivo === 'vehiculo_incompatible'
                ? en
                  ? 'Check the selected vehicle'
                  : 'Revisar el vehículo seleccionado'
                : s.motivo === 'requisitos_faltantes'
                  ? en
                    ? 'Pending requirements'
                    : 'Requisitos pendientes'
                  : en
                    ? 'Divoox must review service approval'
                    : 'Divoox debe revisar la habilitación'}
              {s.requisitos.length > 0 ? ' · ' + s.requisitos.map(nombre).join(', ') : ''}
            </p>
          ))}
          {pago && (
            <div className="fz-pago">
              <b>{en ? 'Withdrawal' : 'Retiro de ganancias'}</b>
              <p>{estados[pago.estado]}</p>
              {pago.estado !== 'banco' &&
                (pago.metodo
                  ? en
                    ? 'Payment details on file'
                    : 'Datos de pago registrados'
                  : en
                    ? 'Enter payment details when requesting'
                    : 'Ingresa los datos de pago al solicitarlo')}
            </div>
          )}
          <h4>{en ? 'Documents' : 'Documentos'}</h4>
          {caso.documentos.map((d, i) => (
            <div className="fz-doc" key={d.clave + i}>
              <b>{nombre(d.tipo ?? d.clave)}</b> ·{' '}
              {new Map(Object.entries(t.estados)).get(d.estado)}{' '}
              {d.opcional && (en ? '(optional)' : '(opcional)')}
              {d.fotos.map((url) => (
                <Original key={url} url={url} en={en} />
              ))}
              {caso.corregir &&
                d.estado === 'revision' &&
                d.clave !== 'papel_vehiculo' &&
                (corregir !== d.clave ? (
                  <button onClick={() => seleccionar(d.clave)}>
                    {en ? 'Request correction' : 'Pedir corrección'}
                  </button>
                ) : (
                  <Correccion
                    key={id + d.clave}
                    id={id}
                    clave={d.clave}
                    en={en}
                    ocupado={ocupado}
                    enviar={enviar}
                    fallo={fallo}
                    cancelar={() => seleccionar('')}
                    completado={() => {
                      elegir(id);
                      recargar((n) => n + 1);
                    }}
                  />
                ))}
            </div>
          ))}
          {alVerificar && (
            <button onClick={() => alVerificar(id)}>
              {en ? 'Complete in person' : 'Completar en persona'}
            </button>
          )}
        </article>
      )}
    </section>
  );
}

function Correccion({
  id,
  clave,
  en,
  ocupado,
  enviar,
  fallo,
  cancelar,
  completado,
}: {
  id: string;
  clave: string;
  en: boolean;
  ocupado: boolean;
  enviar: (v: boolean) => void;
  fallo: (v: string) => void;
  cancelar: () => void;
  completado: () => void;
}) {
  const borrador = useBorrador({
    formulario: 'gerente-correccion-' + clave,
    cuenta: id,
    inicial: { motivo: '' },
    almacen: almacenNavegador,
  });
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const motivo = String(new FormData(e.currentTarget).get('motivo') ?? '').trim();
        enviar(true);
        fallo('');
        try {
          await pedir('POST', ruta + encodeURIComponent(id) + '/correction', {
            clave: clave,
            motivo,
          });
          await borrador.limpiar();
          completado();
        } catch {
          fallo(
            en
              ? 'Could not submit. Check the document status.'
              : 'No se pudo enviar. Revisa el estado del documento.',
          );
        } finally {
          enviar(false);
        }
      }}
    >
      <label>
        {en ? 'Explain what to correct' : 'Explica qué debe corregir'}
        <textarea
          value={borrador.valores.motivo}
          onChange={(e) => borrador.cambiar('motivo', e.target.value)}
          name="motivo"
          required
          minLength={3}
          maxLength={200}
        />
      </label>
      <p>
        {en
          ? 'The driver will be notified. Missing the deadline may pause trips.'
          : 'Se avisará al conductor. Si vence el plazo, se pueden pausar los viajes.'}
      </p>
      <button disabled={ocupado}>{en ? 'Send request' : 'Enviar solicitud'}</button>
      <button
        type="button"
        disabled={ocupado}
        onClick={async () => {
          await borrador.limpiar();
          cancelar();
        }}
      >
        {en ? 'Cancel' : 'Cancelar'}
      </button>
    </form>
  );
}
