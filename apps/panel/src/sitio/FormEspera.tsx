import { useId, useState } from 'react';
import { Icono } from './Icono';
import {
  correoEjemplo,
  ErrorApi,
  nombreRubro,
  RUBROS_NEGOCIO,
  type Idioma,
  type TipoEspera,
  almacenNavegador,
  enIdioma,
  useBorrador,
} from '@tumbite/compartido';
import { api } from '../panel/api';
import { TEXTOS_SITIO } from './textos';
import { CampoDireccion } from './CampoDireccion';
import { type UbicacionElegida, UbicacionEspera } from './UbicacionEspera';

const INICIAL = {
  nombre: '',
  correo: '',
  telefono: '',
  ciudad: '',
  codigoPostal: '',
  negocio: '',
  vehiculo: '',
  // C-ESPERA-TIPO-CLARO: lo del negocio.
  rubro: '',
  direccionNegocio: '',
  telefonoNegocio: '',
};

/** Formulario de lista de espera. Nunca pierde lo escrito: si falla, todo se queda en pantalla. */
export function FormEspera({
  tipo,
  idioma,
  titulo,
}: {
  tipo: TipoEspera;
  idioma: Idioma;
  titulo: string;
}) {
  const t = enIdioma(TEXTOS_SITIO, idioma).form;
  const b = useBorrador({
    formulario: `espera-${tipo}`,
    inicial: INICIAL,
    almacen: almacenNavegador,
  });
  const [estado, setEstado] = useState<'libre' | 'enviando' | 'listo'>('libre');
  const [error, setError] = useState<{ mensaje: string; campo?: string } | null>(null);
  const id = useId();
  const v = b.valores;
  // C-ESPERA-LUGAR-REAL: la ubicación (con su ciudad real) y el punto de la dirección del negocio.
  const [ubicacion, setUbicacion] = useState<UbicacionElegida | null>(null);
  const [puntoNegocio, setPuntoNegocio] = useState<{ lat: number; lng: number } | null>(null);
  const negocio = tipo === 'restaurante';

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setEstado('enviando');
    try {
      await api.pedir('POST', '/datos/lista-espera', {
        tipo,
        idioma,
        ...v,
        // Con su ubicación, la ciudad la pone el servidor con el punto (lo escrito no cuenta).
        ciudad: ubicacion?.lugar ? '' : v.ciudad,
        lat: ubicacion?.lugar ? ubicacion.lat : null,
        lng: ubicacion?.lugar ? ubicacion.lng : null,
        vehiculo: tipo === 'repartidor' ? v.vehiculo : '',
        rubro: negocio ? v.rubro : '',
        direccionNegocio: negocio ? v.direccionNegocio : '',
        telefonoNegocio: negocio ? v.telefonoNegocio : '',
        negocioLat: negocio ? (puntoNegocio?.lat ?? null) : null,
        negocioLng: negocio ? (puntoNegocio?.lng ?? null) : null,
      });
      await b.limpiar();
      setEstado('listo');
    } catch (x) {
      setError(
        x instanceof ErrorApi ? { mensaje: x.message, campo: x.campo } : { mensaje: String(x) },
      );
      setEstado('libre');
    }
  }

  const campo = (
    clave: keyof typeof INICIAL,
    valor: string,
    etiqueta: string,
    extra: Partial<React.InputHTMLAttributes<HTMLInputElement>> = {},
  ) => (
    <div className="campo">
      <label htmlFor={`${id}-${clave}`}>{etiqueta}</label>
      <input
        id={`${id}-${clave}`}
        value={valor}
        onChange={(e) => b.cambiar(clave, e.target.value)}
        aria-invalid={error?.campo === clave}
        placeholder={etiqueta}
        {...extra}
      />
      {error?.campo === clave && <p className="error-campo">{error.mensaje}</p>}
    </div>
  );

  if (estado === 'listo') {
    return (
      <div className="ld-form ld-form-listo" role="status">
        <Icono nombre="listo" tamano={40} />
        <p>{t.listo}</p>
      </div>
    );
  }

  return (
    <form className="ld-form" onSubmit={enviar} noValidate aria-label={titulo}>
      <h3>{titulo}</h3>
      {b.recuperado && (
        <p className="aviso-borrador">
          {t.recuperado}{' '}
          <button type="button" className="enlace" onClick={() => void b.empezarDeNuevo()}>
            {t.empezar}
          </button>
        </p>
      )}
      {negocio && campo('negocio', v.negocio, t.negocio, { autoComplete: 'organization' })}
      {negocio && (
        <div className="campo">
          <label htmlFor={`${id}-rubro`}>{t.rubro}</label>
          <select
            id={`${id}-rubro`}
            value={v.rubro}
            onChange={(e) => b.cambiar('rubro', e.target.value)}
            aria-invalid={error?.campo === 'rubro'}
          >
            <option value="">{t.elegir}</option>
            {RUBROS_NEGOCIO.map((r) => (
              <option key={r} value={r}>
                {nombreRubro(r, idioma)}
              </option>
            ))}
          </select>
          {error?.campo === 'rubro' && <p className="error-campo">{error.mensaje}</p>}
        </div>
      )}
      {negocio && (
        <div className="campo">
          <label htmlFor={`${id}-direccionNegocio`}>{t.direccionNegocio}</label>
          <CampoDireccion
            id={`${id}-direccionNegocio`}
            valor={v.direccionNegocio}
            cambiar={(x) => {
              b.cambiar('direccionNegocio', x);
              setPuntoNegocio(null);
            }}
            alElegir={(d) => {
              b.cambiar('direccionNegocio', d.direccion);
              setPuntoNegocio(d.punto);
            }}
            placeholder={t.direccionNegocio}
          />
          {error?.campo === 'direccionNegocio' && <p className="error-campo">{error.mensaje}</p>}
        </div>
      )}
      {negocio &&
        campo('telefonoNegocio', v.telefonoNegocio, t.telefonoNegocio, {
          type: 'tel',
          autoComplete: 'tel',
        })}
      {campo('nombre', v.nombre, t.nombre, { autoComplete: 'name' })}
      {campo('correo', v.correo, t.correo, {
        type: 'email',
        autoComplete: 'email',
        placeholder: correoEjemplo(idioma),
      })}
      {tipo !== 'comensal' &&
        campo('telefono', v.telefono, t.telefono, { type: 'tel', autoComplete: 'tel' })}
      <UbicacionEspera idioma={idioma} valor={ubicacion} cambiar={setUbicacion} />
      <div className="ld-dos">
        {ubicacion?.lugar
          ? null
          : campo('ciudad', v.ciudad, t.ciudad, { autoComplete: 'address-level2' })}
        {campo('codigoPostal', v.codigoPostal, t.codigoPostal, {
          autoComplete: 'postal-code',
          inputMode: 'numeric',
          // La etiqueta ya dice «(opcional)»; el texto de ayuda corto cabe en el celular.
          placeholder: '12345',
        })}
      </div>
      {tipo === 'repartidor' && (
        <div className="campo">
          <label htmlFor={`${id}-vehiculo`}>{t.vehiculo}</label>
          <select
            id={`${id}-vehiculo`}
            value={v.vehiculo}
            onChange={(e) => b.cambiar('vehiculo', e.target.value)}
            aria-invalid={error?.campo === 'vehiculo'}
          >
            <option value="">{t.elegir}</option>
            <option value="carro">{t.vehiculos.carro}</option>
            <option value="moto">{t.vehiculos.moto}</option>
            <option value="bicicleta">{t.vehiculos.bicicleta}</option>
            <option value="otro">{t.vehiculos.otro}</option>
          </select>
          {error?.campo === 'vehiculo' && <p className="error-campo">{error.mensaje}</p>}
        </div>
      )}
      {error && !error.campo && (
        <p className="error-general" role="alert">
          {error.mensaje}
        </p>
      )}
      <button type="submit" className="boton ancho" disabled={estado === 'enviando'}>
        {estado === 'enviando' ? t.enviando : t.enviar}
      </button>
      <small>{t.privacidad}</small>
    </form>
  );
}
