# Geobloqueo de jurisdicciones sancionadas (Stripe, 16 dic 2026)

Candado: C-GEOBLOQUEO-SANCIONES (`docs/candados/C-GEOBLOQUEO-SANCIONES.md`). Todos los países.

## Qué hace Divoox (en código, ya activo al publicar)

1. **Conexión.** Desde Cuba, Irán, Corea del Norte, Siria, Crimea, Donetsk y Luhansk la web y la API responden 451. No se puede ver la web, registrarse, entrar, pedir, pedir un viaje, pagar, guardar tarjeta, conectar Stripe ni recargar saldo.
2. **Dirección.** Una entrega, recogida, destino o parada en Cuba (por el texto o por el punto en el mapa) o en otro lugar bloqueado se rechaza.
   Desde el 26 dic 2026 tampoco se puede buscar, elegir ni guardar un lugar de allá en ninguna pantalla ni ruta (candado C-LUGARES-SANCIONADOS).
3. **Tarjeta y facturación.** Si Stripe dice que la tarjeta o la dirección de facturación son de un lugar bloqueado, la autorización se anula (o el cobro se devuelve) y no se acredita nada.
4. **Pantalla.** Web y apps muestran «Divoox is not available in your region».

## Regla de Stripe Radar (para que Richard la active; la IA no toca la cuenta en vivo)

Es una segunda capa dentro de Stripe: bloquea el pago antes de autorizarlo, por el país de la IP de quien paga, el de la tarjeta y el de la facturación.

Dónde: panel de Stripe, Radar, Reglas, agregar regla, «Block».

Regla:

```
Block if :ip_country: IN ('CU', 'IR', 'KP', 'SY') OR :card_country: IN ('CU', 'IR', 'KP', 'SY') OR :billing_address_country: IN ('CU', 'IR', 'KP', 'SY')
```

Notas:

- Las reglas propias de Radar solo existen si el plan de Radar de la cuenta las incluye (Stripe lo dice en su guía de reglas: «If your Radar plan supports this feature»). Si el botón de agregar regla no aparece, la cuenta tiene el Radar básico y basta con los controles de Divoox de arriba.
- Primero se prueba en modo prueba (el mismo panel con «Test mode»), después en vivo.
- Las regiones de Crimea, Donetsk y Luhansk no tienen código de país propio en Radar; esas las cubre el control de conexión de Divoox.

Fuente: documentación de Stripe Radar, «Rules reference» y «Fraud prevention best practices» (atributos `:ip_country:` y `:card_country:`).

## Cómo probarlo sin estar en Cuba (solo el sitio de pruebas)

- Simular Cuba en el navegador: abrir `https://staging.tumbite.com/datos/geobloqueo/simular?pais=CU&volver=/` (dura dos horas).
- Volver a EE. UU.: `https://staging.tumbite.com/datos/geobloqueo/simular?pais=&volver=/`.
- Ver qué país ve el servidor: `https://staging.tumbite.com/datos/geobloqueo/estado`.
- En producción el simulador no existe (404) y la cookie se ignora.
