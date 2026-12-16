import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { EncabezadoPagina, Metricas, TarjetaMetrica } from './armazon/Piezas';
import { qrParaImprimir } from './SuperSociosFlota';
import { pedir } from './api';

/**
 * C-SOCIO-FLOTA (16 dic 2026, orden escrita de Richard por Gerencia): «Mi flota» del Socio de Flota.
 * Cada conductor que entró con su código, su vehículo y su estado (registrado, en verificación,
 * aprobado, conectado ahora). Solo mira: no aprueba verificaciones, no saca a nadie y no ve a nadie
 * que no venga de su código (eso lo decide el servidor).
 */
const T = {
  es: {
    titulo: 'Mi flota',
    detalle: (c: string | null) =>
      `Los conductores que entraron con tu código${c ? ` en ${c}` : ''}. También son parte del equipo del Gerente de Zona de su ciudad.`,
    total: 'Conductores',
    conectados: 'Conectados ahora',
    aprobados: 'Aprobados',
    revisando: 'En verificación',
    tuCodigo: 'Tu código',
    tuEnlace: 'Tu enlace',
    descargar: 'Descargar mi QR para imprimir',
    comoSumar:
      'Quien se registre en Divoox Driver con tu código, o abra tu enlace, entra a tu flota con cualquier vehículo: moto, moto de carga, carro o camión.',
    persona: 'Conductor',
    vehiculo: 'Vehículo',
    estado: 'Estado',
    desde: 'Desde',
    vacio: 'Todavía nadie entró con tu código. Comparte tu QR o tu enlace.',
    cargando: 'Cargando…',
    sinVehiculo: 'Sin registrar',
    vehiculos: {
      auto: 'Carro',
      moto: 'Moto',
      motocarga: 'Moto de carga',
      motocarro: 'Motocarro',
      camioneta: 'Camioneta',
      camion: 'Camión',
      otro: 'Otro',
    } as Record<string, string>,
    estados: {
      registrado: 'Registrado',
      en_verificacion: 'En verificación',
      aprobado: 'Aprobado',
    } as Record<string, string>,
    conectado: 'Conectado ahora',
  },
  en: {
    titulo: 'My fleet',
    detalle: (c: string | null) =>
      `The drivers who joined with your code${c ? ` in ${c}` : ''}. They’re also part of their city’s Zone Manager team.`,
    total: 'Drivers',
    conectados: 'Online now',
    aprobados: 'Approved',
    revisando: 'Being verified',
    tuCodigo: 'Your code',
    tuEnlace: 'Your link',
    descargar: 'Download my QR to print',
    comoSumar:
      'Anyone who signs up in Divoox Driver with your code, or opens your link, joins your fleet with any vehicle: motorcycle, cargo motorcycle, car or truck.',
    persona: 'Driver',
    vehiculo: 'Vehicle',
    estado: 'Status',
    desde: 'Since',
    vacio: 'No one has joined with your code yet. Share your QR or your link.',
    cargando: 'Loading…',
    sinVehiculo: 'Not added yet',
    vehiculos: {
      auto: 'Car',
      moto: 'Motorcycle',
      motocarga: 'Cargo motorcycle',
      motocarro: 'Motorcycle with cart',
      camioneta: 'Pickup',
      camion: 'Truck',
      otro: 'Other',
    } as Record<string, string>,
    estados: {
      registrado: 'Signed up',
      en_verificacion: 'Being verified',
      aprobado: 'Approved',
    } as Record<string, string>,
    conectado: 'Online now',
  },
};

type Vista = {
  socio: { nombre: string; codigo: string; ciudad: string | null; enlace: string };
  resumen: { total: number; conectados: number; aprobados: number; enVerificacion: number };
  conductores: {
    id: string;
    nombre: string;
    desde: string;
    vehiculo: string | null;
    estado: 'registrado' | 'en_verificacion' | 'aprobado';
    conectado: boolean;
  }[];
};

const de = (textos: Record<string, string>, clave: string) =>
  new Map(Object.entries(textos)).get(clave) ?? clave;

const CLASE_ESTADO = {
  registrado: 'insignia',
  en_verificacion: 'insignia insignia-pendiente',
  aprobado: 'insignia insignia-aprobado',
} as const;

export function MiFlotaSocio({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const [vista, setVista] = useState<Vista | null>(null);
  const [qr, setQr] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let vivo = true;
    void pedir<Vista>('GET', '/datos/socio-flota/mi-flota')
      .then(async (v) => {
        if (!vivo) return;
        setVista(v);
        const imagen = await QRCode.toDataURL(v.socio.enlace, { margin: 1, width: 200 });
        if (vivo) setQr(imagen);
      })
      .catch((x: unknown) => {
        if (vivo) setError(x instanceof ErrorApi ? x.message : String(x));
      });
    return () => {
      vivo = false;
    };
  }, []);
  async function descargar() {
    if (!vista) return;
    const a = document.createElement('a');
    a.href = await qrParaImprimir(vista.socio.enlace, vista.socio.codigo);
    a.download = `divoox-qr-${vista.socio.codigo}.png`;
    a.click();
  }
  if (error)
    return (
      <section className="super">
        <p className="error-general" role="alert">
          {error}
        </p>
      </section>
    );
  if (!vista)
    return (
      <section className="super">
        <p className="pista">{t.cargando}</p>
      </section>
    );
  return (
    <section className="super" data-testid="mi-flota">
      <EncabezadoPagina titulo={t.titulo} detalle={t.detalle(vista.socio.ciudad)} />
      <Metricas>
        <TarjetaMetrica icono="myfleet" etiqueta={t.total} valor={String(vista.resumen.total)} />
        <TarjetaMetrica
          icono="rides"
          tono="exito"
          etiqueta={t.conectados}
          valor={String(vista.resumen.conectados)}
        />
        <TarjetaMetrica
          icono="verifications"
          etiqueta={t.aprobados}
          valor={String(vista.resumen.aprobados)}
        />
        <TarjetaMetrica
          icono="verifications"
          tono="espera"
          etiqueta={t.revisando}
          valor={String(vista.resumen.enVerificacion)}
        />
      </Metricas>
      <div className="flex-tarjeta" data-testid="mi-flota-codigo">
        <div className="flex-inline" style={{ gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          {qr ? <img src={qr} alt={`QR ${vista.socio.enlace}`} width={160} height={160} /> : null}
          <div>
            <p>
              {t.tuCodigo}:{' '}
              <strong style={{ fontSize: 22, letterSpacing: 1 }}>{vista.socio.codigo}</strong>
            </p>
            <p>
              {t.tuEnlace}: <a href={vista.socio.enlace}>{vista.socio.enlace}</a>
            </p>
            <p className="pista">{t.comoSumar}</p>
            <button type="button" className="boton" onClick={() => void descargar()}>
              {t.descargar}
            </button>
          </div>
        </div>
      </div>
      {vista.conductores.length === 0 ? (
        <p className="pista">{t.vacio}</p>
      ) : (
        <div className="tabla-ancha">
          <table className="tabla" aria-label={t.titulo} data-testid="mi-flota-tabla">
            <thead>
              <tr>
                <th>{t.persona}</th>
                <th>{t.vehiculo}</th>
                <th>{t.estado}</th>
                <th>{t.desde}</th>
              </tr>
            </thead>
            <tbody>
              {vista.conductores.map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.nombre}</strong>
                  </td>
                  <td>{c.vehiculo ? de(t.vehiculos, c.vehiculo) : t.sinVehiculo}</td>
                  <td>
                    <span className={CLASE_ESTADO[c.estado]}>{de(t.estados, c.estado)}</span>{' '}
                    {c.conectado ? (
                      <span className="insignia insignia-aprobado">{t.conectado}</span>
                    ) : null}
                  </td>
                  <td>{c.desde.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
