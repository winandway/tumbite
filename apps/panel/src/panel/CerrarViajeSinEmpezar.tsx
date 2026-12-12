import { useState } from 'react';
import { type Idioma, enIdioma } from '@tumbite/compartido';

const T = {
  es: {
    abrir: 'Cerrar el viaje trabado',
    pregunta: '¿Qué pasó con este viaje?',
    explica:
      'En los dos casos el conductor queda libre y no se cobra ni se paga nada de forma automática.',
    noSeHizo: 'El viaje no se hizo',
    noSeHizoNota: 'Se cancela sin cargo para nadie.',
    siSeHizo: 'El viaje sí se hizo',
    siSeHizoNota:
      'El conductor llevó al pasajero y no pudo iniciarlo en la app. Se cierra y pasa a revisión del equipo, que confirma el pago.',
    cancelar: 'Volver',
  },
  en: {
    abrir: 'Close the stuck trip',
    pregunta: 'What happened with this trip?',
    explica: 'Either way the driver is freed and nothing is charged or paid automatically.',
    noSeHizo: 'The trip didn’t happen',
    noSeHizoNota: 'It is canceled at no charge to anyone.',
    siSeHizo: 'The trip did happen',
    siSeHizoNota:
      'The driver took the rider and couldn’t start it in the app. It is closed and goes to the team for review, who confirm the payment.',
    cancelar: 'Back',
  },
};

/**
 * C-ESPERA-CON-TOPE (12 dic 2026) — todos los países. El cierre de un viaje que no empezó, igual en
 * Cuentas trabadas, en la ficha del viaje y en el panel del Gerente de Zona. Quien cierra dice qué
 * pasó: «no se hizo» (se cancela) o «sí se hizo» (se cierra y pasa a revisión; nada de dinero solo).
 */
export function CerrarViajeSinEmpezar({
  idioma,
  enviar,
  ocupado = false,
  testid = 'cerrar-viaje',
  clase = 'boton chico',
}: {
  idioma: Idioma;
  /** Hace el cierre; `hecho` es «el viaje sí se hizo». */
  enviar: (hecho: boolean) => Promise<void> | void;
  ocupado?: boolean;
  testid?: string;
  clase?: string;
}) {
  const t = enIdioma(T, idioma);
  const [abierto, setAbierto] = useState(false);
  if (!abierto)
    return (
      <button
        type="button"
        className={clase}
        data-testid={testid}
        disabled={ocupado}
        onClick={() => setAbierto(true)}
      >
        {t.abrir}
      </button>
    );
  const elegir = (hecho: boolean) => {
    setAbierto(false);
    void enviar(hecho);
  };
  return (
    <div
      className="cerrar-viaje"
      role="group"
      aria-label={t.pregunta}
      data-testid={`${testid}-caja`}
    >
      <strong>{t.pregunta}</strong>
      <small className="suave">{t.explica}</small>
      <div className="cerrar-viaje-opciones">
        <button
          type="button"
          className="boton chico"
          data-testid={`${testid}-no-se-hizo`}
          disabled={ocupado}
          onClick={() => elegir(false)}
        >
          {t.noSeHizo}
        </button>
        <small className="suave">{t.noSeHizoNota}</small>
        <button
          type="button"
          className="boton chico"
          data-testid={`${testid}-si-se-hizo`}
          disabled={ocupado}
          onClick={() => elegir(true)}
        >
          {t.siSeHizo}
        </button>
        <small className="suave">{t.siSeHizoNota}</small>
      </div>
      <button type="button" className="enlace" onClick={() => setAbierto(false)}>
        {t.cancelar}
      </button>
    </div>
  );
}
