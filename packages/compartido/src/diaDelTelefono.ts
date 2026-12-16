/**
 * C-SIN-FORMATEADOR-POR-SEGUNDO (15 dic 2026) — todos los países · apps.
 * El día local (AAAA-MM-DD, igual que `toLocaleDateString('en-CA')`) con cuentas simples, sin Intl.
 * En Hermes cada `toLocaleDateString` crea un formateador nuevo: Driver lo hacía por cada movimiento
 * de la billetera en cada redibujo (uno por segundo con el contador de tiempo conectado). REA lo vio:
 * 35-100 % de CPU y un «no responde» a los 40 s en el fondo, y Android mató el rastreo.
 */
export function diaDelTelefono(d: Date): string {
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mes}-${dia}`;
}

/** Fecha guardada por el servidor («AAAA-MM-DD HH:MM:SS» en UTC) a su día local. */
export function diaDelTelefonoDeServidor(fecha: string): string {
  return diaDelTelefono(new Date(`${fecha.replace(' ', 'T')}Z`));
}
