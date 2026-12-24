// El servidor de archivos puede quitar la extensión HTML mediante un 307.
export function esRutaLector(sitio: string, url: string) {
  const ruta = sitio + '/lector/movil';
  return url === ruta || url === ruta + '.html';
}
// Android WebMessageListener entrega sourceOrigin. iOS entrega la URL completa.
export function esMensajeLector(sitio: string, url: string, inyectado: boolean) {
  if (!inyectado || typeof url !== 'string') return false;
  const origen = url.endsWith('/') ? url.slice(0, -1) : url;
  return (
    origen === sitio ||
    (sitio.startsWith('https://') && origen === sitio + ':443') ||
    esRutaLector(sitio, url)
  );
}

// FileReader de Android usa application/octet-stream si el proveedor no informa el tipo.
export function imagenLector(valor: unknown) {
  if (typeof valor !== 'string') return null;
  const i = valor.indexOf(',');
  if (i < 0 || i > 100) return null;
  const header = valor.slice(0, i).toLowerCase();
  if (
    !/^data:image\/[a-z0-9.+-]+;base64$/.test(header) &&
    header !== 'data:application/octet-stream;base64' &&
    header !== 'data:;base64'
  )
    return null;
  const datos = valor.slice(i + 1);
  const tipo = datos.startsWith('/9j/')
    ? 'jpeg'
    : datos.startsWith('iVBORw0KGgo')
      ? 'png'
      : /^UklGR.{6}XRUJQ/.test(datos)
        ? 'webp'
        : null;
  return tipo ? 'data:image/' + tipo + ';base64,' + datos : null;
}

// Solo se inyecta después de verificar la URL nativa. Comprobarla también en el documento
// evita procesar datos tras una navegación. No devolver excepciones, direcciones ni imágenes.
export function solicitudLector(sitio: string, imagen: string) {
  const ruta = sitio + '/lector/movil';
  return `(function(){
    const responder=(datos)=>window.ReactNativeWebView.postMessage(JSON.stringify(datos));
    if(!${JSON.stringify([ruta, ruta + '.html'])}.includes(location.href))return responder({fallo:'documento'});
    if(typeof window.leerPagoLocal!=='function')return responder({fallo:'motor-ausente'});
    Promise.resolve().then(()=>window.leerPagoLocal(${JSON.stringify(imagen)}))
      .then(texto=>responder({texto}),error=>{
        const codigo=error && error.message;
        const fallo=codigo==='timeout'||codigo==='tiempo-lectura'?'tiempo-lectura':
          codigo==='carga-motor'?'carga-motor':'motor-error';
        responder({fallo});
      });
  })();true;`;
}
