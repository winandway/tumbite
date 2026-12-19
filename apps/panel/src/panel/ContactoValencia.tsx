import { useState } from 'react';
import { pedir } from './api';
import { usePermisos } from './permisosPanel';
type Modo = 'apagado' | 'guia' | 'directo';
type Resumen = {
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
              [en ? 'Cancelled before arrival' : 'Canceladas antes de llegar', d.canceladas],
              [en ? 'Completed' : 'Completadas', d.completadas],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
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
