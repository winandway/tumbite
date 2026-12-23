import { useState, type SetStateAction } from 'react';
import type { Lectura } from '@tumbite/compartido/src/comprobante';

function nuevo(cuenta?: string) {
  return {
    cuenta,
    sesion: {},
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
// Solo en memoria de Inicio. Nunca se guarda la imagen ni se escribe en disco.
export function useBorradorRecarga(cuenta?: string) {
  const [datos, guardar] = useState(() => nuevo(cuenta));
  const actual = datos.cuenta === cuenta ? datos : nuevo(cuenta);
  if (actual !== datos) guardar(actual);
  // Una respuesta tardía no puede restaurar un borrador descartado o de otra sesión.
  function campo<K extends keyof typeof actual>(
    clave: K,
    obtener: (d: typeof actual) => (typeof actual)[K],
  ) {
    return (valor: SetStateAction<(typeof actual)[K]>) =>
      guardar((prev) => {
        if (prev.sesion !== actual.sesion) return prev;
        const anterior = obtener(prev);
        return { ...prev, [clave]: typeof valor === 'function' ? valor(anterior) : valor };
      });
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
    descartar: () => guardar((prev) => (prev.sesion === actual.sesion ? nuevo(cuenta) : prev)),
  };
}
export type BorradorRecarga = ReturnType<typeof useBorradorRecarga>;
