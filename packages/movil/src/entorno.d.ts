// Expo reemplaza process.env.EXPO_PUBLIC_* al compilar.
declare const process: { env: Record<string, string | undefined> };

// Las imágenes que Metro empaqueta (íconos de las redes, C-REDES-SOCIALES).
declare module '*.png' {
  const imagen: number;
  export default imagen;
}
