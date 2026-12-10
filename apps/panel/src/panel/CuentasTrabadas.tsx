import { useCallback, useEffect, useState } from 'react';
import {
  arregloTrabada,
  ErrorApi,
  type Idioma,
  textoMotivoTrabada,
  type MotivoTrabada,
  enIdioma,
  mensajeConductorTrabado,
} from '@tumbite/compartido';
import { Enlace } from '../Enlace';
import { pedir } from './api';
import { AyudaAqui } from './AyudaAqui';
import { HistorialDesconexiones } from './HistorialDesconexiones';
import { haceCuanto } from './armazon/Campana';
import { EncabezadoPagina, EsqueletoTabla, EstadoVacio, Pastilla } from './armazon/Piezas';
import { usePermisos } from './permisosPanel';

/**
 * C-CUENTAS-TRABADAS (8 dic 2026, emergencia de Fabián en Guayana) — todos los países. Los
 * conductores que el sistema da por «Puede trabajar» y que en la práctica no trabajan, cada uno con
 * el motivo exacto en palabras, desde cuándo y el botón de lo que lo arregla. La llena el reloj cada
 * hora; mirarla no escribe nada. La usan el superadmin (Operación → Cuentas trabadas) y, con su
 * ciudad, el Gerente de Zona (`soloLeer` sin las acciones del equipo, solo WhatsApp).
 */
export type CuentaTrabada = {
  conductorId: string;
  nombre: string;
  codigo: string | null;
  zonaId: string | null;
  zona: string;
  conectado: boolean;
  motivos: { motivo: MotivoTrabada; desde: string; referencia: string | null }[];
  desde: string;
};

const T = {
  es: {
    titulo: 'Cuentas trabadas',
    detalle:
      'Conductores que pueden trabajar y no trabajan, con el motivo y lo que lo arregla. Se revisa sola cada hora.',
    vacio: 'Ninguna cuenta trabada. Todos los que pueden trabajar están recibiendo viajes.',
    cargando: 'Cargando las cuentas trabadas',
    error: 'No pudimos leer la lista. Vuelve a intentar en un momento.',
    desde: 'Desde',
    conectado: 'Conectado',
    revisar: 'Volver a revisar',
    desconectar: 'Desconectarlo',
    cerrarViaje: 'Cerrar el viaje trabado',
    whatsapp: 'WhatsApp',
    whatsappA: (n: string) => `Escribir por WhatsApp a ${n}`,
    sinPermisoTel: 'Tu acceso no incluye su número.',
    confirmarCerrar:
      '¿Cerrar este viaje? Se cancela sin cargo para nadie y el conductor queda libre. Hazlo solo si el viaje no se hizo.',
    hecho: 'Listo. La lista ya se actualizó.',
    sinCiudad: 'Sin ciudad',
  },
  en: {
    titulo: 'Stuck accounts',
    detalle:
      'Drivers who can work but aren’t working, with the reason and what fixes it. Checked automatically every hour.',
    vacio: 'No stuck accounts. Everyone who can work is getting trips.',
    cargando: 'Loading stuck accounts',
    error: 'We couldn’t load the list. Try again in a moment.',
    desde: 'Since',
    conectado: 'Online',
    revisar: 'Check again',
    desconectar: 'Take offline',
    cerrarViaje: 'Close the stuck trip',
    whatsapp: 'WhatsApp',
    whatsappA: (n: string) => `WhatsApp ${n}`,
    sinPermisoTel: 'Your access doesn’t include their number.',
    confirmarCerrar:
      'Close this trip? It’s canceled at no charge for anyone and the driver is free. Only do it if the trip didn’t happen.',
    hecho: 'Done. The list is up to date.',
    sinCiudad: 'No city',
  },
};

/** El botón de WhatsApp con el mensaje ya escrito para su motivo principal. */
export function BotonWhatsappTrabado({
  c,
  idioma,
  rutaTelefono,
}: {
  c: CuentaTrabada;
  idioma: Idioma;
  /** De dónde sale el número completo (el superadmin: datos personales; el Gerente: su equipo). */
  rutaTelefono: string;
}) {
  const t = enIdioma(T, idioma);
  const [error, setError] = useState('');
  const motivo = c.motivos[0]?.motivo ?? 'nunca_conectado';
  async function abrir() {
    setError('');
    // La ventana se abre en el mismo toque (si no, el navegador la bloquea) y luego se le da la dirección.
    const ventana = window.open('', '_blank');
    try {
      const r = await pedir<{ valor: string }>('GET', rutaTelefono);
      const digitos = r.valor.replace(/\D/g, '');
      // El conductor lee en el idioma de su país: Venezuela y el resto de habla hispana, en español.
      const suIdioma = c.zonaId?.startsWith('US-') ? 'en' : 'es';
      const texto = encodeURIComponent(mensajeConductorTrabado(motivo, c.nombre, suIdioma));
      if (ventana) ventana.location.href = `https://wa.me/${digitos}?text=${texto}`;
    } catch (x) {
      ventana?.close();
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }
  return (
    <>
      <button
        type="button"
        className="boton secundario chico"
        aria-label={t.whatsappA(c.nombre)}
        onClick={() => void abrir()}
      >
        {t.whatsapp}
      </button>
      {error ? (
        <span className="error-campo" role="alert">
          {error}
        </span>
      ) : null}
    </>
  );
}

/** Motivos en palabras, uno por renglón, con lo que lo arregla debajo. */
export function MotivosTrabada({ c, idioma }: { c: CuentaTrabada; idioma: Idioma }) {
  return (
    <span className="trabadas-motivos" data-testid={`trabada-motivos-${c.conductorId}`}>
      {c.motivos.map((m) => (
        <span key={m.motivo} className="trabadas-motivo">
          <strong>{textoMotivoTrabada(m.motivo, idioma)}</strong>
          <small className="suave">{arregloTrabada(m.motivo, idioma)}</small>
        </span>
      ))}
    </span>
  );
}

function Acciones({
  c,
  idioma,
  alCambiar,
}: {
  c: CuentaTrabada;
  idioma: Idioma;
  alCambiar: (aviso: string) => void;
}) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const motivos = new Set(c.motivos.map((m) => m.motivo));
  async function hacer(accion: 'revisar' | 'desconectar' | 'cerrar-viaje') {
    if (accion === 'cerrar-viaje' && !window.confirm(t.confirmarCerrar)) return;
    setOcupado(true);
    setError('');
    try {
      await pedir(
        'POST',
        `/datos/admin/repartidores/${encodeURIComponent(c.conductorId)}/trabada/${accion}`,
      );
      alCambiar(t.hecho);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <span className="trabadas-acciones">
      {motivos.has('viaje_trabado') && puedeVer('pedidos.reasignar') ? (
        <button
          type="button"
          className="boton chico"
          disabled={ocupado}
          onClick={() => void hacer('cerrar-viaje')}
        >
          {t.cerrarViaje}
        </button>
      ) : null}
      {motivos.has('ofertas_sin_respuesta') && c.conectado && puedeVer('repartidores.editar') ? (
        <button
          type="button"
          className="boton chico"
          disabled={ocupado}
          onClick={() => void hacer('desconectar')}
        >
          {t.desconectar}
        </button>
      ) : null}
      {puedeVer('clientes.datos_personales') ? (
        <BotonWhatsappTrabado
          c={c}
          idioma={idioma}
          rutaTelefono={`/datos/admin/datos-personales/repartidor/${encodeURIComponent(c.conductorId)}/telefono`}
        />
      ) : (
        <small className="suave">{t.sinPermisoTel}</small>
      )}
      <button
        type="button"
        className="boton secundario chico"
        disabled={ocupado}
        hidden={!puedeVer('repartidores.editar')}
        onClick={() => void hacer('revisar')}
      >
        {t.revisar}
      </button>
      {error ? (
        <span className="error-campo" role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}

export function CuentasTrabadas({ base, idioma }: { base: string; idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [lista, setLista] = useState<CuentaTrabada[] | null>(null);
  const [fallo, setFallo] = useState(false);
  const [aviso, setAviso] = useState('');
  const leer = useCallback(() => {
    pedir<{ cuentas: CuentaTrabada[] }>('GET', '/datos/admin/cuentas-trabadas')
      .then((r) => {
        setLista(r.cuentas);
        setFallo(false);
      })
      .catch(() => setFallo(true));
  }, []);
  useEffect(() => leer(), [leer]);
  return (
    <section className="super cuentas-trabadas" data-testid="cuentas-trabadas">
      <EncabezadoPagina titulo={t.titulo} detalle={t.detalle}>
        <AyudaAqui guia="stuck-accounts" idioma={idioma} />
      </EncabezadoPagina>
      {fallo ? (
        <p className="error-general" role="alert">
          {t.error}
        </p>
      ) : null}
      {aviso ? (
        <p className="exito-general" role="status">
          {aviso}
        </p>
      ) : null}
      {lista === null ? (
        fallo ? null : (
          <EsqueletoTabla filas={5} etiqueta={t.cargando} />
        )
      ) : lista.length === 0 ? (
        <EstadoVacio titulo={t.vacio} />
      ) : (
        <ul className="trabadas-lista">
          {lista.map((c) => (
            <li key={c.conductorId} className="trabadas-fila" data-testid="cuenta-trabada">
              <div className="trabadas-quien">
                <Enlace a={`${base}/drivers/${c.conductorId}`}>
                  <strong>{c.nombre}</strong>
                </Enlace>
                <small className="suave">
                  {[c.codigo, c.zona || t.sinCiudad].filter(Boolean).join(' · ')}
                </small>
                <small className="suave">
                  {t.desde}: {haceCuanto(c.desde, idioma)}
                </small>
                {c.conectado ? (
                  <span>
                    <Pastilla tono="exito">{t.conectado}</Pastilla>
                  </span>
                ) : null}
              </div>
              <MotivosTrabada c={c} idioma={idioma} />
              <Acciones
                c={c}
                idioma={idioma}
                alCambiar={(a) => {
                  setAviso(a);
                  leer();
                }}
              />
            </li>
          ))}
        </ul>
      )}
      <HistorialDesconexiones ruta="/datos/admin/historial-conexion" idioma={idioma} />
    </section>
  );
}
