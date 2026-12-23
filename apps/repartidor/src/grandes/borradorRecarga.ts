import { limpiarRecarga, persistirRecarga, recuperarRecarga, vigencia } from './recargaLocal';
import { useEffect, useState, type SetStateAction } from 'react';
import type { Lectura } from '@tumbite/compartido/src/comprobante';

function nuevo(cuenta?: string) {
  return {
    cuenta,
    sesion: {},
    vence: 0,
    restaurado: false,
    abierto: false,
    monto: '',
    pagadoEn: 'VES' as 'VES' | 'USD',
    referencia: '',
    banco: '',
    sugerencia: {} as Lectura,
    captura: '',
    subiendo: false,
    enviando: false,
  };
}
// La captura y sus sugerencias se quedan en memoria.
export function useBorradorRecarga(cuenta?: string) {
  const [datos, guardar] = useState(() => nuevo(cuenta));
  const actual = datos.cuenta === cuenta ? datos : nuevo(cuenta);
  if (actual !== datos) guardar(actual);
  useEffect(() => {
    if (!cuenta) return;
    let vivo = true;
    recuperarRecarga(cuenta, (d) => {
      if (vivo)
        guardar((prev) =>
          prev.cuenta === cuenta && !prev.vence
            ? { ...prev, ...d, abierto: true, restaurado: true }
            : prev,
        );
    });
    return () => {
      vivo = false;
    };
  }, [cuenta]);
  const { monto, referencia, banco, pagadoEn, vence, sesion } = actual;
  useEffect(() => {
    if (!cuenta || !vence) return;
    persistirRecarga(sesion, { cuenta, monto, referencia, banco, pagadoEn, vence });
    const reloj = setTimeout(
      () => {
        guardar((prev) => (prev.vence === vence ? nuevo(cuenta) : prev));
        limpiarRecarga(sesion);
      },
      Math.max(0, vence - Date.now()),
    );
    return () => clearTimeout(reloj);
  }, [cuenta, monto, referencia, banco, pagadoEn, vence, sesion]);
  // Una respuesta tardía no puede restaurar un borrador descartado o de otra sesión.
  function campo<K extends keyof typeof actual>(
    clave: K,
    obtener: (d: typeof actual) => (typeof actual)[K],
  ) {
    return (valor: SetStateAction<(typeof actual)[K]>) => {
      const limite = Date.now() + vigencia;
      guardar((prev) => {
        if (prev.sesion !== actual.sesion) return prev;
        const anterior = obtener(prev);
        return {
          ...prev,
          vence: prev.vence || limite,
          [clave]: typeof valor === 'function' ? valor(anterior) : valor,
        };
      });
    };
  }
  return {
    ...actual,
    setAbierto: campo('abierto', (d) => d.abierto),
    setMonto: campo('monto', (d) => d.monto),
    setPagadoEn: campo('pagadoEn', (d) => d.pagadoEn),
    setReferencia: campo('referencia', (d) => d.referencia),
    setBanco: campo('banco', (d) => d.banco),
    sugerir: campo('sugerencia', (d) => d.sugerencia),
    setCaptura: campo('captura', (d) => d.captura),
    setSubiendo: campo('subiendo', (d) => d.subiendo),
    setEnviando: campo('enviando', (d) => d.enviando),
    descartar: () => {
      limpiarRecarga(sesion);
      guardar((prev) => (prev.sesion === actual.sesion ? nuevo(cuenta) : prev));
    },
  };
}
export type BorradorRecarga = ReturnType<typeof useBorradorRecarga>;
