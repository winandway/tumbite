## C-FLEX-SSRF · Ninguna integración apunta a una red interna

- Qué: `revisarFormaDestino` + `revisarDestino` + `ipPrivada` (`flex/integraciones.ts`): solo HTTPS 443, sin usuario ni IP escritas, sin sufijos internos ni dominios propios; DNS sobre HTTPS y rechazo si alguna IP es privada o reservada (v4, v6, v4 en v6). Al registrar Y antes de cada envío.
- Candado: `flexFase3.test.ts` (bloque «anti-SSRF»), comprobado en rojo quitando la comprobación de las IP.
