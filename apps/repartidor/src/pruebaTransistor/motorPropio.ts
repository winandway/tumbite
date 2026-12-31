import { PruebaMotor } from '@tumbite/prueba-transistor';
import type { MotorNativo as Motor } from '../motorNativo';

/**
 * PRUEBA DE TRANSISTOR · la copia con NUESTRO motor, sin cambiarle nada: solo manda por la puerta local
 * para que sus envíos se midan con la misma vara que los del SDK.
 */
export function conMedida(nuestro: Motor): Motor {
  const medidor = PruebaMotor;
  if (!medidor) return nuestro;
  return Object.assign(Object.create(nuestro) as Motor, {
    estado: () => nuestro.estado(),
    ponerViaje: (viajeId, modo) => {
      // Al desconectarse, Driver lo apaga por aquí: el motor ya no está elegido cuando toca «detener».
      if (modo === 'apagado') medidor.desconectar('desconectado');
      return nuestro.ponerViaje(viajeId, modo);
    },
    elegirMotor: (si) => nuestro.elegirMotor(si),
    prepararRelevo: (...a) => nuestro.prepararRelevo(...a),
    solicitarUbicacionAhora: () => nuestro.solicitarUbicacionAhora(),
    anotarParadaDeSiempre: (m) => nuestro.anotarParadaDeSiempre(m),
    pedirExencionBateria: () => nuestro.pedirExencionBateria(),
    telefono: () => nuestro.telefono(),
    aparato: () => nuestro.aparato(),
    ultimaMuerte: () => nuestro.ultimaMuerte(),
    addListener: ((e: 'viajePerdido', f: (d: { viajeId: string }) => void) =>
      nuestro.addListener(e, f)) as Motor['addListener'],
    actualizarSesion: (token, servidor) => {
      if (servidor.replace(/\/+$/, '') !== 'https://staging.tumbite.com') return false;
      return medidor.guardarSesionPropia(token);
    },
    iniciar: (causa) => {
      const r = nuestro.iniciar(causa);
      if (r === 'pedido') medidor.conectar(causa);
      return r;
    },
    detener: (motivo) => {
      medidor.desconectar(motivo);
      return nuestro.detener(motivo);
    },
  } satisfies Partial<Motor>);
}
