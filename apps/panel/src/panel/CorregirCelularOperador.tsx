import { useState } from 'react';
import {
  ErrorApi,
  type Idioma,
  almacenNavegador,
  enIdioma,
  telefonoParaMostrar,
  useBorrador,
} from '@tumbite/compartido';
import { SugerenciaCelular, useSugerenciaCelular } from '../agente/BienvenidaOperador';
import { AvisoBorrador } from './AvisoBorrador';
import { Campo } from './CampoClave';
import { pedir } from './api';
import type { OperadorEquipo } from './SuperOperaciones';

/**
 * C-OPERACIONES-BIENVENIDA (12 dic 2026, fallo real: Fernando en Valencia) — todos los países. El
 * equipo de Divoox corrige el celular de un Gerente de Operaciones desde la ficha de su Gerente de
 * Zona: con motivo obligatorio (queda en la auditoría), su sesión se cierra en el acto y le sale la
 * bienvenida al número nuevo.
 */
export const TEXTOS_CORREGIR_CELULAR = {
  es: {
    corregir: 'Corregir celular',
    titulo: (n: string) => `Corregir el celular de ${n}`,
    ayuda:
      'Su sesión se cierra en el acto y le mandamos la bienvenida por WhatsApp al número nuevo. Queda anotado con tu nombre y el motivo.',
    guardado: (n: string) => `Número guardado: ${n}`,
    nuevo: 'Celular nuevo con WhatsApp',
    motivo: 'Motivo',
    motivoEjemplo: 'Por ejemplo, su Gerente escribió mal el prefijo',
    motivoFalta: 'Escribe el motivo.',
    guardar: 'Guardar el celular',
    guardando: 'Guardando…',
    cancelar: 'Cancelar',
    listo: (n: string) => `Listo. El celular de ${n} quedó corregido y su sesión se cerró.`,
  },
  en: {
    corregir: 'Fix mobile number',
    titulo: (n: string) => `Fix ${n}’s mobile number`,
    ayuda:
      'Their session ends right away and we send the WhatsApp welcome to the new number. It’s logged with your name and the reason.',
    guardado: (n: string) => `Saved number: ${n}`,
    nuevo: 'New mobile number with WhatsApp',
    motivo: 'Reason',
    motivoEjemplo: 'For example, their manager typed the wrong prefix',
    motivoFalta: 'Write the reason.',
    guardar: 'Save number',
    guardando: 'Saving…',
    cancelar: 'Cancel',
    listo: (n: string) => `Done. ${n}’s mobile number is fixed and their session was closed.`,
  },
};
export const textosCorregirCelular = (idioma: Idioma) => enIdioma(TEXTOS_CORREGIR_CELULAR, idioma);

export function CorregirCelularOperador({
  idioma,
  agenteId,
  operador,
  pais,
  alCancelar,
  alListo,
}: {
  idioma: Idioma;
  agenteId: string;
  operador: Pick<OperadorEquipo, 'id' | 'nombre' | 'telefono'>;
  pais: string | null;
  alCancelar: () => void;
  alListo: (operaciones: OperadorEquipo[], aviso: string) => void;
}) {
  const t = textosCorregirCelular(idioma);
  // reglas-formularios: lo escrito se guarda solo, por persona (no se mezcla con otra corrección).
  const b = useBorrador({
    formulario: `super-operaciones-celular:${agenteId}:${operador.id}`,
    inicial: { telefono: '', motivo: '' },
    almacen: almacenNavegador,
  });
  const { telefono, motivo } = b.valores;
  const setTelefono = (x: string) => b.cambiar('telefono', x);
  const setMotivo = (x: string) => b.cambiar('motivo', x);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const sugerencia = useSugerenciaCelular(
    `/datos/admin/agentes/${agenteId}/operaciones/phone-check`,
    telefono,
  );
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!motivo.trim()) {
      setError(t.motivoFalta);
      return;
    }
    setOcupado(true);
    try {
      const r = await pedir<{ operaciones: OperadorEquipo[] }>(
        'PUT',
        `/datos/admin/agentes/${agenteId}/operaciones/${operador.id}/telefono`,
        { telefono, motivo: motivo.trim() },
      );
      await b.limpiar();
      alListo(r.operaciones, t.listo(operador.nombre.split(' ')[0] ?? operador.nombre));
    } catch (x) {
      setError(x instanceof ErrorApi ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <form
      className="flex-tarjeta"
      onSubmit={(e) => void guardar(e)}
      noValidate
      data-testid="super-op-corregir-celular"
    >
      <h4>{t.titulo(operador.nombre)}</h4>
      <p className="pista">{t.ayuda}</p>
      <p className="pista">
        <strong>{t.guardado(telefonoParaMostrar(operador.telefono))}</strong>
      </p>
      <AvisoBorrador
        visible={b.recuperado}
        idioma={idioma}
        empezar={() => void b.empezarDeNuevo()}
      />
      <Campo
        casilla="celular"
        pais={pais}
        etiqueta={t.nuevo}
        tipo="tel"
        valor={telefono}
        cambiar={setTelefono}
        idioma={idioma}
        obligatorio
      />
      <SugerenciaCelular idioma={idioma} sugerencia={sugerencia} usar={setTelefono} />
      <Campo
        etiqueta={t.motivo}
        valor={motivo}
        cambiar={setMotivo}
        placeholder={t.motivoEjemplo}
        idioma={idioma}
        obligatorio
      />
      {error ? (
        <p className="error-general" role="alert">
          {error}
        </p>
      ) : null}
      <div className="fila-botones">
        <button
          type="submit"
          className="boton"
          data-testid="super-op-corregir-guardar"
          disabled={ocupado || !telefono.trim() || !motivo.trim()}
        >
          {ocupado ? t.guardando : t.guardar}
        </button>
        <button type="button" className="boton secundario" onClick={alCancelar}>
          {t.cancelar}
        </button>
      </div>
    </form>
  );
}
