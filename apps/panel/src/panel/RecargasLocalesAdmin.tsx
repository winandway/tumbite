/* eslint-disable security/detect-object-injection -- índices sobre los textos fijos de la pantalla */
import { ListaCasos, TarjetaCaso } from './armazon/Piezas';
import { useCallback, useEffect, useState } from 'react';
import {
  almacenNavegador,
  fechaHoraLocal,
  formatearMonto,
  montoATexto,
  textoAMonto,
  useBorrador,
} from '@tumbite/compartido';
import { Campo } from './CampoClave';
import { MenuTresPuntos } from './MenuTresPuntos';
import { pedir } from './api';
import {
  type Fila,
  METODOS_LOCALES,
  TEXTOS_RECARGA_LOCAL,
} from '../../../flex/src/pantallas/RecargaLocal';
import { mensajeDe } from '../../../flex/src/pantallas/PanelEmpresa';

/**
 * C-FLEX-RECARGA-LOCAL y C-DOMINIO-DIVISIONES: la parte del equipo de Divoox (superadmin) de las
 * recargas con pago local de las empresas de Flex. Vive en el panel del equipo, nunca en el panel
 * de empresas, que es software aparte.
 */

const TA = {
  es: {
    titulo: 'Recargas de empresas con pago local',
    ayuda:
      'Revisa la referencia en el banco y la foto. Acreditar suma el saldo una sola vez; rechazar exige un motivo que ve la empresa.',
    config: 'Encender por país',
    pais: 'País (dos letras)',
    activas: 'Activas en este país',
    minimo: 'Mínimo',
    maximo: 'Máximo',
    instruccionesEs: 'Dónde pagar (español)',
    instruccionesEn: 'Dónde pagar (inglés)',
    cargar: 'Ver',
    guardar: 'Guardar',
    guardado: 'Guardado.',
    pendientes: 'Pendientes de revisar',
    sin: 'No hay recargas pendientes.',
    verFoto: 'Ver comprobante',
    acreditar: (quien: string) => `Acreditar a ${quien}`,
    rechazar: (quien: string) => `Rechazar la recarga de ${quien}`,
    motivoRechazo: 'Motivo del rechazo',
    opciones: 'Más opciones',
    acreditada: 'Acreditada.',
    rechazada: 'Rechazada.',
  },
  en: {
    titulo: 'Company top-ups with a local payment',
    ayuda:
      'Check the reference with the bank and the photo. Crediting adds the balance only once; declining needs a reason the company will see.',
    config: 'Turn on by country',
    pais: 'Country (two letters)',
    activas: 'Active in this country',
    minimo: 'Minimum',
    maximo: 'Maximum',
    instruccionesEs: 'Where to pay (Spanish)',
    instruccionesEn: 'Where to pay (English)',
    cargar: 'View',
    guardar: 'Save',
    guardado: 'Saved.',
    pendientes: 'Waiting for review',
    sin: 'No top-ups waiting.',
    verFoto: 'View receipt',
    acreditar: (quien: string) => `Credit ${quien}`,
    rechazar: (quien: string) => `Decline ${quien}’s top-up`,
    motivoRechazo: 'Reason for declining',
    opciones: 'More options',
    acreditada: 'Credited.',
    rechazada: 'Declined.',
  },
};

type Pendiente = Fila & { empresa: string; pais: string };

export function RecargasLocalesAdmin({ idioma }: { idioma: 'es' | 'en' }) {
  const t = TA[idioma];
  const [lista, setLista] = useState<Pendiente[] | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [rechazando, setRechazando] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  const fb = useBorrador({
    formulario: 'super-recargas-locales-config',
    inicial: { pais: 'VE', activas: '', minimo: '', maximo: '', es: '', en: '' },
    almacen: almacenNavegador,
  });
  const moneda = 'USD';
  const cargar = useCallback(() => {
    pedir<{ recargas: Pendiente[] }>(
      'GET',
      `/datos/admin/finanzas/recargas-locales?estado=pendiente`,
    )
      .then((r) => setLista(r.recargas))
      .catch((x: unknown) => setError(mensajeDe(x)));
  }, []);
  useEffect(cargar, [cargar]);

  async function verConfig() {
    setError('');
    try {
      const r = await pedir<{
        config: {
          activas: boolean;
          minimo: number;
          maximo: number;
          instruccionesEs: string;
          instruccionesEn: string;
        };
      }>(
        'GET',
        `/datos/admin/finanzas/recargas-locales/config/${fb.valores.pais.trim().toUpperCase()}`,
      );
      fb.cargarBase({
        pais: fb.valores.pais,
        activas: r.config.activas ? '1' : '',
        minimo: montoATexto(r.config.minimo, moneda),
        maximo: montoATexto(r.config.maximo, moneda),
        es: r.config.instruccionesEs,
        en: r.config.instruccionesEn,
      });
    } catch (x) {
      setError(mensajeDe(x));
    }
  }
  async function guardarConfig(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setOk('');
    try {
      await pedir(
        'PUT',
        `/datos/admin/finanzas/recargas-locales/config/${fb.valores.pais.trim().toUpperCase()}`,
        {
          activas: fb.valores.activas === '1',
          minimo: textoAMonto(fb.valores.minimo, moneda),
          maximo: textoAMonto(fb.valores.maximo, moneda),
          metodos: [...METODOS_LOCALES],
          instruccionesEs: fb.valores.es,
          instruccionesEn: fb.valores.en,
        },
      );
      await fb.limpiar();
      setOk(t.guardado);
    } catch (x) {
      setError(mensajeDe(x));
    }
  }
  async function acreditar(id: string) {
    setError('');
    setOk('');
    try {
      // C-CONTROL-DUAL: por encima del umbral queda esperando a otra persona (202 con el aviso).
      const r = await pedir<{ pendiente?: boolean; mensaje?: string }>(
        'POST',
        `/datos/admin/finanzas/recargas-locales/${id}/acreditar`,
        {},
      );
      setOk(r.pendiente ? (r.mensaje ?? t.acreditada) : t.acreditada);
      cargar();
    } catch (x) {
      setError(mensajeDe(x));
    }
  }
  async function rechazar(id: string) {
    setError('');
    setOk('');
    try {
      await pedir('POST', `/datos/admin/finanzas/recargas-locales/${id}/rechazar`, { motivo });
      setRechazando(null);
      setMotivo('');
      setOk(t.rechazada);
      cargar();
    } catch (x) {
      setError(mensajeDe(x));
    }
  }
  return (
    <section>
      <h2>{t.titulo}</h2>
      <p className="pista">{t.ayuda}</p>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {ok ? (
        <p className="exito" role="status">
          {ok}
        </p>
      ) : null}
      <h3>{t.pendientes}</h3>
      {lista === null ? null : lista.length === 0 ? (
        <p className="pista">{t.sin}</p>
      ) : (
        <ListaCasos testId="recargas-locales-pendientes">
          {lista.map((r) => (
            <TarjetaCaso
              key={r.id}
              testId={`recarga-local-${r.id}`}
              quien={r.empresa}
              monto={formatearMonto(r.monto, r.moneda, idioma)}
              montoTono="exito"
              acciones={
                <>
                  <button type="button" className="boton" onClick={() => void acreditar(r.id)}>
                    {t.acreditar(r.empresa)}
                  </button>
                  <MenuTresPuntos
                    etiqueta={t.opciones}
                    opciones={[
                      {
                        texto: t.rechazar(r.empresa),
                        peligro: true,
                        alTocar: () => setRechazando(r.id),
                      },
                    ]}
                  />
                </>
              }
            >
              <p>
                {r.pais} · {TEXTOS_RECARGA_LOCAL[idioma].metodos[r.metodo] ?? r.metodo} ·{' '}
                {r.referencia} · {fechaHoraLocal(r.creadoEn, idioma)} ·{' '}
                <a
                  href={`/datos/admin/finanzas/recargas-locales/${r.id}/comprobante`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t.verFoto}
                </a>
              </p>
              {rechazando === r.id ? (
                <form
                  className="flex-form flex-inline"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void rechazar(r.id);
                  }}
                >
                  <Campo etiqueta={t.motivoRechazo} valor={motivo} cambiar={setMotivo} />
                  <button type="submit" className="boton peligro">
                    {t.rechazar(r.empresa)}
                  </button>
                </form>
              ) : null}
            </TarjetaCaso>
          ))}
        </ListaCasos>
      )}
      <h3>{t.config}</h3>
      <form className="flex-form" noValidate onSubmit={(e) => void guardarConfig(e)}>
        <Campo etiqueta={t.pais} valor={fb.valores.pais} cambiar={(v) => fb.cambiar('pais', v)} />
        <button type="button" className="boton secundario" onClick={() => void verConfig()}>
          {t.cargar}
        </button>
        <label>
          <input
            type="checkbox"
            checked={fb.valores.activas === '1'}
            onChange={(e) => fb.cambiar('activas', e.target.checked ? '1' : '')}
          />{' '}
          {t.activas}
        </label>
        <Campo
          etiqueta={`${t.minimo} (USD)`}
          valor={fb.valores.minimo}
          cambiar={(v) => fb.cambiar('minimo', v)}
        />
        <Campo
          etiqueta={`${t.maximo} (USD)`}
          valor={fb.valores.maximo}
          cambiar={(v) => fb.cambiar('maximo', v)}
        />
        <div className="campo">
          <label htmlFor="super-local-es">{t.instruccionesEs}</label>
          <textarea
            id="super-local-es"
            value={fb.valores.es}
            onChange={(e) => fb.cambiar('es', e.target.value)}
          />
        </div>
        <div className="campo">
          <label htmlFor="super-local-en">{t.instruccionesEn}</label>
          <textarea
            id="super-local-en"
            value={fb.valores.en}
            onChange={(e) => fb.cambiar('en', e.target.value)}
          />
        </div>
        <button type="submit" className="boton">
          {t.guardar}
        </button>
      </form>
    </section>
  );
}
