import { useState } from 'react';
import { pedir } from './api';
import { usePermisos } from './permisosPanel';
type Modo = 'apagado' | 'guia' | 'directo';
type Resumen = {
  despacho?: {
    gps: {
      total: number;
      vigente: number;
      intermedia: number;
      antigua: number;
      vencida: number;
      sinDato: number;
    };
    motivos: { servicio: string; motivo: string; viajes: number }[];
    versiones: { app: string; plataforma: string; version: string | null; dispositivos: number }[];
    ofertas: {
      servicio: 'moto' | 'carro';
      ultimoDia: number;
      total: number;
      enviados: number;
      sinRegistro: number;
      fallidos: number;
      desconocidos: number;
      recibos: number;
      descargadas: number;
      vencidas: number;
      aceptadas: number;
    }[];
  };

  modo: Modo;
  datos: {
    reservas: number;
    envios: number;
    aceptadas: number;
    acercamientos: number;
    segundos: number | null;
    sinRespuesta: number;
    negados: number;
    llamadas: number;
    aceptadasApp: number;
    marcador: number;
    canceladas: number;
    completadas: number;
  };
};
const motivos: Record<string, [string, string]> = {
  nadie_en_el_radio: ['Sin candidato en el radio', 'No candidate in range'],
  sin_saldo: ['Saldo insuficiente', 'Insufficient balance'],
  app_vieja: ['Versión anterior', 'Outdated app'],
  bloqueado: ['Bloqueo', 'Blocked'],
  ya_ofrecido: ['Oferta previa', 'Already offered'],
  vehiculo: ['Vehículo', 'Vehicle'],
  sin_pago_movil: ['Sin Pago Móvil', 'No Pago Móvil'],
  no_apuntado: ['Sin inscripción', 'Not enrolled'],
  modo_destino: ['Modo destino', 'Destination mode'],
};
export function ContactoValencia({ en }: { en: boolean }) {
  const [r, set] = useState<Resumen>();
  const [error, fallo] = useState(false);
  const [espera, cargando] = useState(false);
  const { puedeVer } = usePermisos();
  async function cargar(modo?: Modo) {
    if (espera) return;
    if (
      modo === 'directo' &&
      !window.confirm(
        en
          ? 'Have both devices and privacy checks passed? This can reveal real phone numbers.'
          : '¿Pasaron las pruebas en ambos teléfonos y la revisión de privacidad? Se podrán revelar números reales.',
      )
    )
      return;
    cargando(true);
    fallo(false);
    const ruta = '/datos/admin/contacto-valencia';
    try {
      if (modo) await pedir('PUT', ruta, { modo });
      set(await pedir<Resumen>('GET', ruta));
    } catch {
      fallo(true);
      set(undefined);
    } finally {
      cargando(false);
    }
  }
  const d = r?.datos;
  const gps = r?.despacho?.gps;
  const opciones: Modo[] = ['apagado', 'guia', 'directo'];
  return (
    <section>
      <h3>Valencia · {en ? 'Ride contact' : 'Contacto en viajes'}</h3>
      <button type="button" disabled={espera} onClick={() => void cargar()}>
        {en ? 'Refresh last 7 days' : 'Consultar últimos 7 días'}
      </button>
      {error ? (
        <p role="alert">{en ? 'Could not verify status' : 'No se pudo verificar el estado'}</p>
      ) : null}
      {r && d ? (
        <>
          <p>
            {en
              ? 'Single assignment only. Current notification permission.'
              : 'Solo carreras con una asignación. Permiso de avisos actual.'}
          </p>
          <dl>
            {[
              [en ? 'Accepted' : 'Aceptadas', d.aceptadas],
              [en ? 'Chat backup SMS reserved' : 'SMS de chat reservados', d.reservas],
              [en ? 'SMS sent, delivery unknown' : 'SMS enviados, recepción desconocida', d.envios],
              [
                en ? 'GPS approach ≥100 m (pilot)' : 'Acercamiento GPS ≥100 m (piloto)',
                d.acercamientos,
              ],
              [
                en ? 'Mean seconds to approach' : 'Segundos promedio hasta acercarse',
                d.segundos ?? '—',
              ],
              [en ? 'No reply to driver' : 'Sin respuesta al conductor', d.sinRespuesta],
              [en ? 'Notifications denied' : 'Avisos denegados', d.negados],
              [en ? 'App calls' : 'Llamadas por la app', d.llamadas],
              [en ? 'Accepted in app' : 'Aceptadas en la app', d.aceptadasApp],
              [
                en
                  ? 'Dial requests, outcome unknown'
                  : 'Solicitudes de marcación sin resultado verificable',
                d.marcador,
              ],
              [en ? 'Canceled before arrival' : 'Canceladas antes de llegar', d.canceladas],
              [en ? 'Completed' : 'Completadas', d.completadas],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <p>
            {en
              ? 'Approach is an estimate. Drivers already near pickup may never cross 100 m.'
              : 'El acercamiento es una estimación. Quien ya está junto al punto puede no recorrer 100 m.'}
          </p>
          {gps && r.despacho ? (
            <>
              <h4>
                {en ? 'Connected drivers now' : 'Conductores conectados ahora'} · {gps.total}
              </h4>
              <p>
                {en
                  ? 'Age of stored location in minutes. This does not prove availability or physical presence.'
                  : 'Antigüedad de la ubicación guardada en minutos. No prueba disponibilidad ni presencia física.'}
              </p>
              <p>
                {en ? 'Under 3' : 'Menos de 3'} · {gps.vigente} | 3–&lt;10 · {gps.intermedia} |
                10–&lt;20 · {gps.antigua} | ≥20 · {gps.vencida} |{' '}
                {en ? 'Unknown' : 'Sin dato válido'} · {gps.sinDato}
              </p>
              <h4>{en ? 'Offers in the last 7 days' : 'Ofertas de los últimos 7 días'}</h4>
              <p>
                {en
                  ? 'Last attempt per ride and driver. A provider receipt or an app download does not confirm sound.'
                  : 'Último intento por viaje y conductor. El recibo del proveedor o la descarga en la app no confirman que sonó.'}
              </p>
              {!r.despacho.ofertas.length ? (
                <p>{en ? 'No offers recorded' : 'Sin ofertas registradas'}</p>
              ) : null}
              {r.despacho.ofertas.map((f) => (
                <details key={f.servicio + f.ultimoDia}>
                  <summary>
                    {en ? (f.servicio === 'moto' ? 'Motorcycle' : 'Car') : f.servicio} ·{' '}
                    {f.ultimoDia ? '0–24 h' : '24–168 h'} · {f.total}
                  </summary>
                  <dl>
                    {[
                      [en ? 'Sent' : 'Enviadas', f.enviados],
                      [en ? 'No registered device' : 'Sin dispositivo registrado', f.sinRegistro],
                      [en ? 'Not sent' : 'Sin enviar', f.fallidos],
                      [en ? 'Unknown status' : 'Sin estado', f.desconocidos],
                      [en ? 'Provider receipts' : 'Con recibo del proveedor', f.recibos],
                      [en ? 'Fetched by app' : 'Descargadas por la app', f.descargadas],
                      [en ? 'Expired' : 'Vencidas', f.vencidas],
                      [en ? 'Accepted' : 'Aceptadas', f.aceptadas],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              ))}
              <details>
                <summary>
                  {en
                    ? 'Rides with a round without offers · 7 days'
                    : 'Viajes con alguna ronda sin oferta · 7 días'}
                </summary>
                <p>
                  {en
                    ? 'A ride can appear under multiple reasons.'
                    : 'Un viaje puede figurar en varios motivos.'}
                </p>
                {r.despacho.motivos.map((m) => (
                  <p key={m.servicio + m.motivo}>
                    {en ? (m.servicio === 'moto' ? 'Motorcycle' : 'Car') : m.servicio} ·{' '}
                    {motivos[m.motivo]?.[en ? 1 : 0] ?? (en ? 'Other' : 'Otro')} · {m.viajes}
                  </p>
                ))}
              </details>
              <details>
                <summary>
                  {en ? 'Reported mobile versions' : 'Versiones móviles registradas'}
                </summary>
                <p>
                  {en
                    ? 'Active device registrations for connected drivers and passengers requesting rides in the last 7 days.'
                    : 'Registros activos de conductores conectados y pasajeros que pidieron viajes en los últimos 7 días.'}
                </p>
                {r.despacho.versiones.map((v) => (
                  <p key={[v.app, v.plataforma, v.version].join('-')}>
                    {v.app === 'cliente' ? 'Divoox' : 'Divoox Driver'} ·{' '}
                    {v.plataforma === 'ios' ? 'iOS' : 'Android'} · {v.version ?? '—'} ·{' '}
                    {v.dispositivos}
                  </p>
                ))}
              </details>
            </>
          ) : null}
          {opciones.map((m, i) => (
            <button
              type="button"
              key={m}
              aria-pressed={m === r.modo}
              disabled={!puedeVer('config.editar') || espera || r.modo === m}
              onClick={() => void cargar(m)}
            >
              {m === r.modo ? '✓ ' : ''}
              {(en
                ? ['Off', 'Pickup guidance', 'Guidance and phone calls']
                : ['Apagado', 'Solo orientación', 'Orientación y teléfono']
              ).at(i)}
            </button>
          ))}
        </>
      ) : null}
    </section>
  );
}
