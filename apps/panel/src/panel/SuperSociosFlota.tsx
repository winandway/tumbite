import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  useBorrador,
} from '@tumbite/compartido';
import { AvisoBorrador } from './AvisoBorrador';
import { FlotaAgregar } from './FlotaAgregar';
import { SelectorCiudad, zonasConPais } from './SelectorCiudad';
import { pedir } from './api';

/**
 * C-SOCIO-FLOTA (16 dic 2026, orden escrita de Richard por Gerencia): el superadmin crea al Socio de
 * Flota (persona y ciudad). Nace con su código, su enlace /join y su QR listo para imprimir. Quien se
 * registra con ese código queda en su flota Y sigue con el Gerente de Zona de su ciudad. Sin tope.
 */
const T = {
  es: {
    titulo: 'Fleet Partners',
    ayuda:
      'Cada Fleet Partner tiene su código y su QR. Quien se registra con ese código, con cualquier vehículo, aparece en su flota y sigue siendo del Gerente de Zona de su ciudad. El Fleet Partner ve su flota en su panel; no aprueba verificaciones ni saca a nadie.',
    crear: 'Crear un Fleet Partner',
    nombre: 'Nombre del Fleet Partner',
    ciudad: 'Ciudad',
    boton: 'Crear el Fleet Partner',
    creado: 'Fleet Partner creado.',
    vacio: 'Todavía no hay Fleet Partners.',
    codigo: 'Código',
    conductores: 'Conductores',
    cuenta: 'Cuenta',
    sinCuenta: 'Sin cuenta todavía',
    ver: 'Ver',
    cerrar: 'Cerrar',
    enlace: 'Enlace',
    descargar: 'Descargar el QR para imprimir',
    unir: 'Su cuenta de Divoox: correo o celular con el que entra',
    unirBoton: 'Unir la cuenta',
    agregarConductores: 'Agregar conductores',
    cerrarAgregar: 'Cerrar «Agregar conductores»',
    unida: (n: string) => `Cuenta unida: ${n}. Ya ve «Fleet Partner» en su panel.`,
  },
  en: {
    titulo: 'Fleet Partners',
    ayuda:
      'Each Fleet Partner has a code and a QR. Anyone who signs up with that code, with any vehicle, shows up in their fleet and still belongs to their city’s Zone Manager. The Fleet Partner sees the fleet in their panel; they don’t approve verifications or remove anyone.',
    crear: 'Create a Fleet Partner',
    nombre: 'Fleet Partner name',
    ciudad: 'City',
    boton: 'Create the Fleet Partner',
    creado: 'Fleet Partner created.',
    vacio: 'There are no Fleet Partners yet.',
    codigo: 'Code',
    conductores: 'Drivers',
    cuenta: 'Account',
    sinCuenta: 'No account yet',
    ver: 'View',
    cerrar: 'Close',
    enlace: 'Link',
    descargar: 'Download the QR to print',
    unir: 'Their Divoox account: the email or cell phone they sign in with',
    unirBoton: 'Link the account',
    agregarConductores: 'Add drivers',
    cerrarAgregar: 'Close “Add drivers”',
    unida: (n: string) => `Account linked: ${n}. They now see “Fleet Partner” in their panel.`,
  },
};
type Textos = (typeof T)['es'];

type Zona = { id: string; nombre: string; pais: string };
type Socio = {
  id: string;
  nombre: string;
  codigo: string;
  ciudad: string;
  cuenta: string | null;
  conductores: number;
  enlace: string;
};

/** El QR grande (1200 px) con el código debajo, para imprimir. */
export async function qrParaImprimir(enlace: string, codigo: string) {
  const lienzo = document.createElement('canvas');
  await QRCode.toCanvas(lienzo, enlace, { margin: 2, width: 1200 });
  const final = document.createElement('canvas');
  final.width = 1200;
  final.height = 1380;
  const ctx = final.getContext('2d');
  if (!ctx) return QRCode.toDataURL(enlace, { margin: 2, width: 1200 });
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, final.width, final.height);
  ctx.drawImage(lienzo, 0, 0);
  ctx.fillStyle = '#101010';
  ctx.font = 'bold 96px Poppins, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(codigo, 600, 1300);
  return final.toDataURL('image/png');
}

export function SuperSociosFlota({ idioma, zonas }: { idioma: Idioma; zonas: Zona[] }) {
  const t = enIdioma(T, idioma);
  const [socios, setSocios] = useState<Socio[]>([]);
  const [vuelta, setVuelta] = useState(0);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  useEffect(() => {
    let vivo = true;
    void pedir<{ socios: Socio[] }>('GET', '/datos/admin/socios-flota')
      .then((r) => {
        if (vivo) setSocios(r.socios);
      })
      .catch((x: unknown) => {
        if (vivo) setError(x instanceof ErrorApi ? x.message : String(x));
      });
    return () => {
      vivo = false;
    };
  }, [vuelta]);
  const recargar = (m: string) => {
    setOk(m);
    setError('');
    setVuelta((n) => n + 1);
  };
  const socio = socios.find((s) => s.id === abierto) ?? null;
  return (
    <section data-testid="socios-flota">
      <h3>{t.titulo}</h3>
      <p className="pista">{t.ayuda}</p>
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="texto-exito" role="status">
          {ok}
        </p>
      ) : null}
      <CrearSocio
        t={t}
        idioma={idioma}
        zonas={zonas}
        alCrear={(id) => {
          setAbierto(id);
          recargar(t.creado);
        }}
        setError={setError}
      />
      {socios.length === 0 ? (
        <p className="pista">{t.vacio}</p>
      ) : (
        <div className="tabla-ancha">
          <table className="tabla" aria-label={t.titulo} data-testid="socios-flota-tabla">
            <thead>
              <tr>
                <th>{t.nombre}</th>
                <th>{t.ciudad}</th>
                <th>{t.codigo}</th>
                <th>{t.conductores}</th>
                <th>{t.cuenta}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {socios.map((s) => (
                <tr key={s.id}>
                  <td>
                    <strong>{s.nombre}</strong>
                  </td>
                  <td>{s.ciudad}</td>
                  <td>{s.codigo}</td>
                  <td>{s.conductores}</td>
                  <td>{s.cuenta ?? <span className="pista">{t.sinCuenta}</span>}</td>
                  <td>
                    <button
                      type="button"
                      className="boton secundario"
                      onClick={() => setAbierto(abierto === s.id ? null : s.id)}
                    >
                      {abierto === s.id ? t.cerrar : t.ver}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {socio ? (
        <FichaSocio
          key={socio.id}
          socio={socio}
          t={t}
          idioma={idioma}
          alUnir={(n) => recargar(t.unida(n))}
          setError={setError}
        />
      ) : null}
    </section>
  );
}

function CrearSocio({
  t,
  idioma,
  zonas,
  alCrear,
  setError,
}: {
  t: Textos;
  idioma: Idioma;
  zonas: Zona[];
  alCrear: (id: string) => void;
  setError: (s: string) => void;
}) {
  const b = useBorrador({
    formulario: 'crear-socio-flota',
    cuenta: 'superadmin',
    inicial: { nombre: '', zonaId: '' },
    almacen: almacenNavegador,
  });
  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const r = await pedir<{ socio: Socio }>('POST', '/datos/admin/socios-flota', {
        nombre: b.valores.nombre,
        zonaId: b.valores.zonaId || zonas[0]?.id || '',
      });
      await b.limpiar();
      alCrear(r.socio.id);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }
  return (
    <div className="flex-tarjeta" data-testid="socios-flota-crear">
      <h4>{t.crear}</h4>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <form className="formulario" noValidate onSubmit={(e) => void crear(e)}>
        <label className="campo">
          {t.nombre}
          <input value={b.valores.nombre} onChange={(e) => b.cambiar('nombre', e.target.value)} />
        </label>
        <div className="campo">
          {t.ciudad}
          <SelectorCiudad
            zonas={zonasConPais(zonas)}
            valor={b.valores.zonaId || null}
            alCambiar={(id) => b.cambiar('zonaId', id ?? '')}
            idioma={idioma}
            pantalla="socios-flota-alta"
            recordar={false}
          />
        </div>
        <button type="submit" className="boton">
          {t.boton}
        </button>
      </form>
    </div>
  );
}

function FichaSocio({
  socio,
  t,
  idioma,
  alUnir,
  setError,
}: {
  socio: Socio;
  t: Textos;
  idioma: Idioma;
  alUnir: (nombre: string) => void;
  setError: (s: string) => void;
}) {
  const [qr, setQr] = useState('');
  const [agregando, setAgregando] = useState(false);
  const b = useBorrador({
    formulario: `socio-flota-cuenta-${socio.id}`,
    cuenta: 'superadmin',
    inicial: { cuenta: '' },
    almacen: almacenNavegador,
  });
  useEffect(() => {
    let vivo = true;
    void QRCode.toDataURL(socio.enlace, { margin: 1, width: 240 }).then((d) => {
      if (vivo) setQr(d);
    });
    return () => {
      vivo = false;
    };
  }, [socio.enlace]);
  async function descargar() {
    const png = await qrParaImprimir(socio.enlace, socio.codigo);
    const a = document.createElement('a');
    a.href = png;
    a.download = `divoox-qr-${socio.codigo}.png`;
    a.click();
  }
  async function unir(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const r = await pedir<{ cuenta: string }>('PUT', `/datos/admin/socios-flota/${socio.id}`, {
        cuenta: b.valores.cuenta,
      });
      await b.limpiar();
      alUnir(r.cuenta);
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    }
  }
  return (
    <div className="flex-tarjeta" data-testid="socio-flota-ficha">
      <h4>{socio.nombre}</h4>
      <div className="flex-inline" style={{ gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        {qr ? (
          <img
            loading="lazy"
            decoding="async"
            src={qr}
            alt={`QR ${socio.enlace}`}
            width={180}
            height={180}
          />
        ) : null}
        <div>
          <p>
            {t.codigo}: <strong data-testid="socio-flota-codigo">{socio.codigo}</strong>
          </p>
          <p>
            {t.enlace}: <a href={socio.enlace}>{socio.enlace}</a>
          </p>
          <div className="flex-inline" style={{ gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="boton" onClick={() => void descargar()}>
              {t.descargar}
            </button>
            <button
              type="button"
              className="boton secundario"
              aria-expanded={agregando}
              onClick={() => setAgregando((a) => !a)}
            >
              {agregando ? t.cerrarAgregar : t.agregarConductores}
            </button>
          </div>
        </div>
      </div>
      {agregando ? (
        <FlotaAgregar idioma={idioma} socio={{ id: socio.id, nombre: socio.nombre }} />
      ) : null}
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <form className="formulario" noValidate onSubmit={(e) => void unir(e)}>
        <label className="campo">
          {t.unir}
          <input value={b.valores.cuenta} onChange={(e) => b.cambiar('cuenta', e.target.value)} />
        </label>
        <button type="submit" className="boton secundario">
          {t.unirBoton}
        </button>
      </form>
    </div>
  );
}
