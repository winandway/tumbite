import { useEffect, useState } from 'react';
import { type BonoBienvenida, type Idioma, enIdioma, formatearMonto } from '@tumbite/compartido';
import { Wallet } from 'lucide-react';
import { pedir } from './api';
import { BonoBienvenidaLinea } from './BonoBienvenida';
import { type Luz, T_KYC, textoFalta } from './KycSimple';
import { usePermisos } from './permisosPanel';
import { CargarSaldoConductor } from './SuperSaldoConductores';

/**
 * C-BONO-VISIBLE + C-FICHA-CABECERA (1 dic 2026, orden de Richard por Gerencia, con la ficha de un
 * conductor en Verificaciones): en la cabecera, junto al correo y el teléfono, su SALDO de ahora, el
 * botón «Cargar saldo» y la línea del bono de bienvenida («5 USD entregado el …» o «pendiente: falta
 * …»). Todo en un solo lugar. El formulario es el MISMO de «Saldo de conductores» (C-FICHA-CARGAR-SALDO)
 * y se abre debajo de la cabecera (`FormSaldoCabecera`), nunca dentro de la parte fija.
 */
const T = {
  es: { saldo: 'Saldo', cargar: 'Cargar saldo' },
  en: { saldo: 'Balance', cargar: 'Top up balance' },
};

export type SaldoPrepago = { monto: number; moneda: string; cargaMaxima?: number };

/** El saldo de la ficha (la misma lectura que la ficha de Repartidores). */
export function useSaldoConductor(id: string, activo: boolean) {
  const [saldo, setSaldo] = useState<SaldoPrepago | null>(null);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    pedir<{ repartidor?: { saldoPrepago?: SaldoPrepago | null } }>(
      'GET',
      `/datos/admin/repartidores/${id}`,
    )
      .then((r) => {
        if (vivo) setSaldo(r.repartidor?.saldoPrepago ?? null);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [id, activo, vuelta]);
  return { saldo, releer: () => setVuelta((n) => n + 1) };
}

export function SaldoCabecera({
  saldo,
  bono,
  luz,
  idioma,
  abrirCarga,
  cargando,
}: {
  saldo: SaldoPrepago | null;
  bono?: BonoBienvenida | null;
  luz: Luz | null;
  idioma: Idioma;
  abrirCarga: () => void;
  cargando: boolean;
}) {
  const t = enIdioma(T, idioma);
  const tk = enIdioma(T_KYC, idioma);
  const puedeCargar = usePermisos().puedeVer('dinero.reembolsar');
  const falta = luz && !luz.puede ? luz.faltan.map((f) => textoFalta(tk, f)).join(', ') : '';
  return (
    <div className="cab-saldo-bono">
      {saldo ? (
        <div className="cab-saldo" data-testid="cabecera-saldo">
          <span className="cab-dato-icono" aria-hidden="true">
            <Wallet size={15} />
          </span>
          <span>
            {t.saldo}: <strong>{formatearMonto(saldo.monto, saldo.moneda, idioma)}</strong>
          </span>
          {puedeCargar && saldo.cargaMaxima && !cargando ? (
            <button
              type="button"
              className="boton secundario chico"
              data-testid="cabecera-cargar-saldo"
              onClick={abrirCarga}
            >
              {t.cargar}
            </button>
          ) : null}
        </div>
      ) : null}
      <BonoBienvenidaLinea bono={bono} idioma={idioma} falta={falta || undefined} />
    </div>
  );
}

/** El formulario de carga, debajo de la cabecera fija. */
export function FormSaldoCabecera({
  conductor,
  saldo,
  idioma,
  alTerminar,
  alCancelar,
}: {
  conductor: { id: string; nombre: string };
  saldo: SaldoPrepago | null;
  idioma: Idioma;
  alTerminar: (mensaje: string) => void;
  alCancelar: () => void;
}) {
  if (!saldo?.cargaMaxima) return null;
  return (
    <CargarSaldoConductor
      conductor={conductor}
      moneda={saldo.moneda}
      tope={saldo.cargaMaxima}
      idioma={idioma}
      alTerminar={alTerminar}
      alCancelar={alCancelar}
    />
  );
}
