## C-KYC-CODIGO-FOTO (29 oct 2026) — EE. UU.

- `leerCodigoDeFoto` (`apps/verificador/src/codigoBarras.ts`): pasa la foto a grises con sharp (Apache 2.0) y decodifica el PDF417 con ZXing (Apache 2.0); prueba también girada 90, 180 y 270 grados. Una foto sin código devuelve null.
- **Prueba:** `codigoBarras.test.ts` (un PDF417 real dibujado con bwip-js, MIT, derecho y de lado).
