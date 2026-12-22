import { useCallback, useEffect, useState } from 'react';
import { ErrorApi, type Idioma, enIdioma } from '@tumbite/compartido';
import { pedir } from './api';
import { usePermisos } from './permisosPanel';

/**
 * C-LLAMADA-APP (16 dic 2026, sí de Richard por Gerencia). «Llamada por la app» en Configuración: en
 * qué países el pasajero y el conductor se llaman por internet desde el viaje (sin números). Nace
 * encendida en Venezuela; Estados Unidos sigue con la llamada de número oculto. Se cambia al instante,
 * sin compilar, y queda en la auditoría.
 *
 * C-LLAMADA-NUMERO (21 dic 2026, orden de Richard): debajo, «Llamar a su número»: en qué países el
 * pasajero y el conductor ven el celular del otro durante el viaje y lo llaman con su línea (sirve
 * sin internet). Nace encendida en Venezuela.
 */
type Estado = {
  paises: string[];
  paisesConCiudades: string[];
  configurada: boolean;
  llamadas24h: number;
  contestadas24h: number;
  paisesNumero: string[];
  alNumero24h: number;
  alWhatsapp24h?: number;
};
type Lista = 'paises' | 'paisesNumero';

const T = {
  es: {
    titulo: 'Llamada por la app',
    ayuda:
      'El pasajero y el conductor se llaman desde el viaje por internet, sin ver el número del otro. Solo mientras el viaje está activo. Marca los países donde está encendida.',
    sinCuenta:
      'Falta poner la cuenta de llamadas en el sitio: mientras tanto no aparece en ninguna app.',
    hoy: (n: number, c: number) => `Últimas 24 horas: ${n} llamadas, ${c} contestadas`,
    numeroTitulo: 'Llamar a su número',
    numeroAyuda:
      'El pasajero y el conductor ven el celular del otro durante el viaje. Al tocar «Llamar» eligen: por la app, con la línea de su teléfono (sirve sin internet) o por WhatsApp. Al terminar el viaje, el número ya no se ve.',
    numeroHoy: (n: number, w: number) =>
      `Últimas 24 horas: ${n} llamadas con la línea y ${w} por WhatsApp`,
    sinPermiso: 'Solo lo cambia quien tiene permiso de configuración.',
    guardado: 'Guardado. Las apps lo toman en su próxima carga del viaje.',
    falla: 'No se pudo cambiar. Inténtalo otra vez.',
  },
  en: {
    titulo: 'In-app calling',
    ayuda:
      'Riders and drivers call each other from the ride over the internet, without seeing each other’s number. Only while the ride is active. Check the countries where it is on.',
    sinCuenta:
      'The calling account is not set up on the site yet: until then it does not appear in any app.',
    hoy: (n: number, c: number) => `Last 24 hours: ${n} calls, ${c} answered`,
    numeroTitulo: 'Call their number',
    numeroAyuda:
      'Riders and drivers see each other’s phone number during the ride. When they tap “Call,” they choose: in the app, with their phone line (works without internet), or on WhatsApp. Once the ride ends, the number is hidden.',
    numeroHoy: (n: number, w: number) =>
      `Last 24 hours: ${n} calls with the phone line and ${w} on WhatsApp`,
    sinPermiso: 'Only people with configuration permission can change it.',
    guardado: 'Saved. The apps pick it up the next time they load the ride.',
    falla: 'Could not change it. Try again.',
  },
};

function nombrePais(codigo: string, idioma: Idioma) {
  try {
    return new Intl.DisplayNames([idioma], { type: 'region' }).of(codigo) ?? codigo;
  } catch {
    // Sin la lista de nombres del navegador, el código del país (VE, US…) se entiende igual.
    return codigo;
  }
}

export function LlamadaAppConfig({ idioma }: { idioma: Idioma }) {
  const t = enIdioma(T, idioma);
  const { puedeVer } = usePermisos();
  const puede = puedeVer('config.editar');
  const [estado, setEstado] = useState<Estado | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const cargar = useCallback(() => {
    pedir<Estado>('GET', '/datos/admin/llamada-app')
      .then(setEstado)
      .catch((e: unknown) => console.error('llamada por la app', e));
  }, []);
  useEffect(cargar, [cargar]);

  async function cambiar(lista: Lista, pais: string, encendida: boolean) {
    if (!estado) return;
    const antes = lista === 'paises' ? estado.paises : (estado.paisesNumero ?? []);
    const paises = encendida ? [...antes, pais] : antes.filter((p) => p !== pais);
    setEnviando(true);
    setAviso(null);
    try {
      await pedir('PUT', '/datos/admin/llamada-app', { [lista]: paises });
      setAviso({ ok: true, texto: t.guardado });
      cargar();
    } catch (e) {
      setAviso({ ok: false, texto: e instanceof ErrorApi ? e.message : t.falla });
    } finally {
      setEnviando(false);
    }
  }

  const lista = estado
    ? [
        ...new Set([...estado.paisesConCiudades, ...estado.paises, ...(estado.paisesNumero ?? [])]),
      ].sort()
    : [];
  return (
    <section
      className="tarjeta-form"
      aria-labelledby="llamada-app-titulo"
      data-testid="llamada-app"
    >
      <h2 id="llamada-app-titulo">{t.titulo}</h2>
      <p className="ficha-nota">{t.ayuda}</p>
      {estado ? (
        <>
          {!estado.configurada ? <p className="suave">{t.sinCuenta}</p> : null}
          {lista.map((pais) => (
            <label key={pais} className="casilla-fila">
              <input
                type="checkbox"
                role="switch"
                checked={estado.paises.includes(pais)}
                disabled={!puede || enviando}
                title={puede ? undefined : t.sinPermiso}
                onChange={(e) => void cambiar('paises', pais, e.target.checked)}
                data-testid={`llamada-app-${pais}`}
              />{' '}
              {nombrePais(pais, idioma)}
            </label>
          ))}
          <p className="suave">{t.hoy(estado.llamadas24h, estado.contestadas24h)}</p>
          <h3 id="llamada-numero-titulo">{t.numeroTitulo}</h3>
          <p className="ficha-nota">{t.numeroAyuda}</p>
          {lista.map((pais) => (
            <label key={`n-${pais}`} className="casilla-fila">
              <input
                type="checkbox"
                role="switch"
                checked={(estado.paisesNumero ?? []).includes(pais)}
                disabled={!puede || enviando}
                title={puede ? undefined : t.sinPermiso}
                onChange={(e) => void cambiar('paisesNumero', pais, e.target.checked)}
                data-testid={`llamada-numero-${pais}`}
              />{' '}
              {nombrePais(pais, idioma)}
            </label>
          ))}
          <p className="suave">{t.numeroHoy(estado.alNumero24h ?? 0, estado.alWhatsapp24h ?? 0)}</p>
        </>
      ) : null}
      {!puede ? <p className="suave">{t.sinPermiso}</p> : null}
      {aviso ? (
        <p
          className={aviso.ok ? 'texto-exito' : 'error-general'}
          role={aviso.ok ? 'status' : 'alert'}
        >
          {aviso.texto}
        </p>
      ) : null}
    </section>
  );
}
