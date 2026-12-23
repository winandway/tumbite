/* global window */
window.recibirPago = async function (datos) {
  let resultado;
  try {
    resultado = await window.leerPagoLocal(datos);
  } catch {
    resultado = '';
  }
  window.ReactNativeWebView.postMessage(resultado);
};
