# Autorización para tocar la billetera: corregir o devolver un retiro por pagar

Módulo: billetera
Tipo: normal
Autor: desarrollador (rama fase-retiro-corregir-datos)
Ordenó: Gerencia
Cita: «el CONDUCTOR también puede corregir él mismo banco, cédula o celular de SU retiro pendiente (no solo ver el motivo). Constrúyelo de punta a punta»
Commit: d275bc0211585f2813cb5109d10f24584a63c034, 7e57dc7b87f07633c44f7a73d7afbf059ba769b2

## Qué se cambia

Aplica a los países donde el Gerente paga el retiro, hoy Venezuela. En `apps/servidor/src/retirosPagoMovil.ts`, `apps/servidor/src/rutas/retirosPagoMovil.ts` y el archivo nuevo `apps/servidor/src/retirosPagoMovilCambios.ts`:

- El Gerente de la zona o su Gerente de Operaciones, con su PIN, corrige el banco, la cédula o el celular de un retiro por pagar, o lo devuelve al conductor con un motivo.
- El conductor corrige esos mismos tres datos en su propio retiro por pagar.
- Cada cambio queda en la tabla nueva `retiros_pago_movil_cambios`: quién, cuándo, el motivo, lo de antes y lo nuevo.
- «Marcar como pagado» exige que el banco, la cédula y el celular sigan siendo los que el Gerente tenía a la vista. Si cambiaron, no lo marca pagado y la pantalla explica qué hacer.
- Cuando el Gerente de Operaciones corrige o devuelve, al Gerente de Zona le llega un aviso con quién, qué retiro y qué cambió, sin la cédula completa.
- Al pedir, se propone lo más reciente entre la cuenta de pago móvil activa y la última corrección. Lo que es igual a un retiro devuelto sale aparte, con el aviso de revisarlo. La cuenta de cobro no se toca.
- El conductor deja de recibir el motivo interno que escribe el equipo al anular. Solo le llega el de su Gerente.

El monto, el conductor y la zona no se tocan. La devolución usa la misma anulación que ya usaba el equipo.

## Por qué

Un conductor de Valencia pidió su retiro con una cifra de más en la cédula. Nadie de su zona podía corregirlo ni devolverlo, y con ese retiro pendiente él no podía pedir otro. Además, la app volvía a proponer la cédula equivocada.

## Riesgo y consecuencias

El riesgo mayor es que se corrija a dónde va el dinero de otra persona. Por eso pide el PIN, solo vale en la zona del Gerente, avisa al conductor y deja anotados los datos de antes. Si el pago y la corrección llegan a la vez, gana uno solo: las dos sentencias exigen que el retiro siga por pagar. Queda un caso que el sistema no ve: el Gerente ya transfirió por fuera y todavía no lo marcó como pagado cuando alguien corrige o devuelve. Si lo corrigieron, «Marcar como pagado» se rechaza con los datos viejos y la pantalla dice qué hacer; si lo devolvieron, la pantalla lo advierte antes y el registro guarda la hora y los datos. Un Gerente de Operaciones puede poner su propia cuenta: queda registrado y lo saben en el momento el conductor y el Gerente, pero nada lo frena. En una devolución equivocada se arriesga el monto de ese retiro.

## Cómo se vuelve atrás

Se revierten los commits nombrados arriba, del más nuevo al más viejo, y se publica por el tren. La tabla nueva puede quedarse: nada más la lee. Los retiros ya corregidos conservan sus datos nuevos y los devueltos siguen anulados, con su dinero en las ganancias del conductor. La app Driver nueva, contra el servidor viejo, mostraría que no pudo guardar la corrección.

## Respuesta del dueño

Contesta: tesorero
Qué gana: un retiro por pagar con banco, cédula o celular mal escritos se corrige o se devuelve desde la zona, con registro de quién, cuándo y el dato anterior; destraba el caso de Valencia y el conductor puede volver a pedir. No cambia montos ni tasas.
Qué puede romper: un Gerente de Operaciones puede cambiar el destino a su propia cuenta, transferirse y marcarlo pagado; queda registrado y el conductor recibe aviso, pero nada lo frena y no se alerta al Gerente. Si el Gerente ya transfirió y aún no lo marcó, una devolución hace que el conductor cobre dos veces (hasta 500 USD), y una corrección deja el pago anotado con datos distintos de los usados.
¿Puede esperar a la 1.0?: no, hay un conductor con dinero trabado y sin otra salida desde su zona.
Decisión del tesorero: sí al cambio. Antes de la firma se cierran dos cosas: que «Marcar como pagado» se rechace si los datos cambiaron desde que el Gerente los vio, y que el Gerente reciba aviso cuando su Gerente de Operaciones corrija o devuelva un retiro.
