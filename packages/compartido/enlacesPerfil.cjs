/* global module */
// C-ENLACES-SIN-PRUEBAS-EN-PRODUCCION (30 nov 2026): los enlaces que abren la app (C-ENLACES-ABREN-APP)
// se generan para divoox.com y para el sitio de pruebas. La compilación de TIENDA solo declara
// divoox.com: el sitio de pruebas no puede viajar en un paquete de producción (lo frenó la guardia
// C-FRANJA-SOLO-EN-PRUEBAS con Divoox Merchant 0.1.25). Las de pruebas llevan los dos.
// Lo usan los app.config.js de las tres apps.
const PRUEBAS = /staging\.tumbite\.com/;

function enlacesDelPerfil(enlaces, esPruebas) {
  if (esPruebas) return enlaces;
  return {
    associatedDomains: enlaces.associatedDomains.filter((d) => !PRUEBAS.test(d)),
    intentFilters: enlaces.intentFilters
      .map((f) => ({ ...f, data: f.data.filter((x) => !PRUEBAS.test(x.host ?? '')) }))
      .filter((f) => f.data.length > 0),
  };
}

module.exports = { enlacesDelPerfil };
