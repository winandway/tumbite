/** C-BIENVENIDA-GRUPO-ZONA (9 dic 2026): los textos de la bienvenida y de «Grupo de tu zona». */
export type RolGrupo = 'cliente' | 'repartidor';

export const TEXTOS_GRUPO_ZONA = {
  es: {
    titulo: (ciudad: string) => `Te damos la bienvenida a Divoox en ${ciudad}`,
    texto: (ciudad: string, rol: RolGrupo) =>
      rol === 'repartidor'
        ? `Divoox está abriendo en ${ciudad} y está sumando conductores a su equipo. Únete al grupo de Divoox en ${ciudad}: ahí el Gerente de Zona te explica cómo empezar a recibir viajes.`
        : `Divoox está abriendo en ${ciudad}. Únete al grupo de Divoox en ${ciudad}: ahí te explicamos cómo empezar.`,
    entrar: 'Entrar al grupo',
    ahoraNo: 'Ahora no',
    despues: 'Lo tienes siempre en tu cuenta, en «Grupo de tu zona».',
    fila: 'Grupo de tu zona',
    filaDetalle: (ciudad: string) => `Divoox en ${ciudad}, en WhatsApp`,
  },
  en: {
    titulo: (ciudad: string) => `Welcome to Divoox in ${ciudad}`,
    texto: (ciudad: string, rol: RolGrupo) =>
      rol === 'repartidor'
        ? `Divoox is opening in ${ciudad} and adding drivers to its team. Join the Divoox ${ciudad} group: that is where the Zone Manager explains how to start getting trips.`
        : `Divoox is opening in ${ciudad}. Join the Divoox ${ciudad} group: that is where we explain how to get started.`,
    entrar: 'Join the group',
    ahoraNo: 'Not now',
    despues: 'You always have it in your account, under "Your zone group".',
    fila: 'Your zone group',
    filaDetalle: (ciudad: string) => `Divoox ${ciudad}, on WhatsApp`,
  },
};
