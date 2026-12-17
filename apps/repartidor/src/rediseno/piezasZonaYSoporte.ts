/**
 * C-WHATSAPP-EN-CUENTA (16 dic 2026, orden de Richard por Gerencia) — todos los países · Driver.
 * Qué lleva el bloque «Tu zona y soporte» de Cuenta. Sin nada que mostrar, el bloque no aparece
 * (nunca un título solo).
 *
 * - El grupo de WhatsApp de su zona, si la zona tiene grupo (C-BIENVENIDA-GRUPO-ZONA).
 * - Quien lo atiende, con Llamar y WhatsApp: su Gerente de Zona o el Gerente de operaciones que el
 *   Gerente eligió (C-GERENTE-CONTACTO, C-CONTACTO-DE-ATENCION). En Cuenta se ve siempre, no solo los
 *   primeros días como en el inicio de antes. El propio Gerente no se ve a sí mismo; sin Gerente
 *   (Soporte Divoox), su ayuda sigue en «Ayuda» y en «Mi equipo».
 * - Los Agentes Divoox de su ciudad, con su WhatsApp (C-AGENTES-CERCA), si la ciudad los tiene.
 */
export type EntradaZonaYSoporte = {
  grupoUrl: string | null | undefined;
  miGerente: {
    tipo: 'gerente' | 'soporte';
    gerente: { esUsted: boolean } | null;
  } | null;
  agentes: number;
};

export type PiezasZonaYSoporte = {
  grupo: boolean;
  gerente: boolean;
  agentes: boolean;
  visible: boolean;
};

export function piezasZonaYSoporte({
  grupoUrl,
  miGerente,
  agentes,
}: EntradaZonaYSoporte): PiezasZonaYSoporte {
  const grupo = Boolean(grupoUrl);
  const gerente = Boolean(
    miGerente?.tipo === 'gerente' && miGerente.gerente && !miGerente.gerente.esUsted,
  );
  const conAgentes = agentes > 0;
  return { grupo, gerente, agentes: conAgentes, visible: grupo || gerente || conAgentes };
}

/**
 * C-FLEET-PARTNER-VISIBLE (17 dic 2026, Richard por Gerencia) — todos los países · Driver. Quien está en
 * la flota de un Fleet Partner ve su nombre en este bloque: «Tu flota: Luis Villamizar · Fleet Partner».
 * El nombre lo dice el servidor (`/repartidor/mi-gerente`); sin flota, sin fila. Nunca llega al pasajero.
 */
export const flotaDelConductor = (
  miGerente: { flota?: { nombre: string } | null } | null | undefined,
): string | null => {
  const n = miGerente?.flota?.nombre?.trim();
  return n ? n : null;
};
