# Autorización para tocar la billetera: corregir o devolver un retiro por pagar

Módulo: billetera
Tipo: normal
Autor: desarrollador (rama fase-retiro-corregir-datos)
Ordenó: Gerencia
Cita: «el CONDUCTOR también puede corregir él mismo banco, cédula o celular de SU retiro pendiente (no solo ver el motivo). Constrúyelo de punta a punta»
Commit: d275bc0211585f2813cb5109d10f24584a63c034

## Qué se cambia

Aplica a los países donde el Gerente paga el retiro, hoy Venezuela. En `apps/servidor/src/retirosPagoMovil.ts`, `apps/servidor/src/rutas/retirosPagoMovil.ts` y el archivo nuevo `apps/servidor/src/retirosPagoMovilCambios.ts`:

- El Gerente de la zona o su Gerente de Operaciones, con su PIN, corrige el banco, la cédula o el celular de un retiro por pagar, o lo devuelve al conductor con un motivo.
- El conductor corrige esos mismos tres datos en su propio retiro por pagar.
- Cada cambio queda en la tabla nueva `retiros_pago_movil_cambios`: quién, cuándo, el motivo, lo de antes y lo nuevo.
- Al pedir, se propone primero la cuenta de pago móvil vigente y después el último retiro no anulado.
- El conductor deja de recibir el motivo interno que escribe el equipo al anular. Solo le llega el de su Gerente.

El monto, el conductor y la zona no se tocan. La devolución usa la misma anulación que ya usaba el equipo.

## Por qué

Un conductor de Valencia pidió su retiro con una cifra de más en la cédula. Nadie de su zona podía corregirlo ni devolverlo, y con ese retiro pendiente él no podía pedir otro. Además, la app volvía a proponer la cédula equivocada.

## Riesgo y consecuencias

El riesgo mayor es que se corrija a dónde va el dinero de otra persona. Por eso pide el PIN, solo vale en la zona del Gerente, avisa al conductor y deja anotados los datos de antes. Si el pago y la corrección llegan a la vez, gana uno solo: las dos sentencias exigen que el retiro siga por pagar. Queda un caso que el sistema no ve: el Gerente ya transfirió por fuera y todavía no lo marcó como pagado cuando alguien corrige o devuelve. La pantalla lo advierte y el registro guarda la hora y los datos de antes. En una devolución equivocada se arriesga el monto de ese retiro.

## Cómo se vuelve atrás

Se revierte el commit nombrado arriba y se publica por el tren. La tabla nueva puede quedarse: nada más la lee. Los retiros ya corregidos conservan sus datos nuevos y los devueltos siguen anulados, con su dinero en las ganancias del conductor. La app Driver nueva, contra el servidor viejo, mostraría que no pudo guardar la corrección.

## Respuesta del dueño

<!-- La contesta el tesorero. El autor no la llena. -->

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
