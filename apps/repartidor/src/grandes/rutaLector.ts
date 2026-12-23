// El servidor de archivos puede quitar la extensión HTML mediante un 307.
export function esRutaLector(sitio: string, url: string) {
  const ruta = sitio + '/lector/movil';
  return url === ruta || url === ruta + '.html';
}
// Android WebMessageListener entrega sourceOrigin. iOS entrega la URL completa.
export function esMensajeLector(sitio: string, url: string, inyectado: boolean) {
  return inyectado && (url === sitio || esRutaLector(sitio, url));
}
