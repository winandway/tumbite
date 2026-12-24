# Autorización: billetera · fase-fondo-propio-gerente-23dic (commit 40537a2adfe)

Módulo: billetera
Tipo: normal
Autor: desarrollador (rama fase-fondo-propio-gerente-23dic)
Ordenó: Richard
Cita: «agrégale bolívares para que ella pueda pagar… tienes que agregarle sin ninguna captura… no tengo esa opción yo de agregar un pago de bolívares contando con la misma cuenta de ellos, porque el contrato dice que ellos pagarán los bolívares»
Commit: 40537a2adfe

## Qué se cambia

En «Cargar saldo», caja «Para pagar conductores», el equipo elige quién pone el dinero. «Lo transfirió Divoox» sigue igual, con comprobante y captura, y viene elegido. «Lo pone el Gerente de su propia cuenta» pide solo bolívares y una nota, sin captura.

La opción nueva existe solo en Valencia (lista `ZONAS_FONDO_PROPIO`). El servidor la rechaza en las demás ciudades y el panel no la muestra. Cada carga tiene un tope: lo menor entre el máximo de la caja y el monto de la doble firma de la ciudad a la tasa de hoy. Justo en ese monto pide la segunda firma.

Archivos del módulo que cambian:

- `retirosPagoMovil.ts`: solo el mensaje cuando el fondo no alcanza y el fondo es propio. La sentencia que paga no cambia.
- `fondoBsGerente.ts`: `anotarFondoBs` acepta la carga propia con su clave `PROPIO-…`; `fondoBsDelGerente` separa `cargadoPropio` y `deDivoox`, y trae quién lo anotó y la nota. `sqlFondoBsDisponible` no cambia.
- `agentesCaja.ts`: el fondo por firmar dice si es propio y al firmarse sigue siéndolo.
- `cajaGerente.ts`: la alerta «tiene dinero en la mano» no llama dinero de Divoox al fondo propio.

Richard precisó el 24 de diciembre «Son fondos propios de la gerencia de Valencia» y pidió adjuntar una constancia. La constancia interna opcional se guarda en privado, separada de la captura bancaria. Solo administración puede adjuntarla o verla. Se conserva el identificador del intento al reabrir el panel y se protege el dinero propio frente a devoluciones concurrentes y pagos anteriores a una carga de Divoox.

No cambian tablas ni columnas.

## Por qué

En Valencia los bolívares los pone el Gerente por contrato. Divoox no le hace ningún pago, así que no hay captura. La caja está en cero, sin ninguna carga, y el servidor no deja marcar pagado ningún retiro. El 23 de diciembre hay seis retiros esperando, desde el 18.

## Riesgo y consecuencias

Es dinero: una carga propia sube el fondo que permite marcar retiros como pagados, sin una captura que la respalde. Lo que lo limita: solo el rol admin, solo Valencia, tope por carga (hoy unos 474.483 bolívares), nota obligatoria y auditoría. Cada pago a un conductor sigue pidiendo su captura y su referencia.

Si saliera mal, pueden pasar tres cosas:

- Un monto mal escrito deja el fondo más alto de lo real. No mueve dinero, pero no hay botón para bajarlo: una devolución a Divoox no puede salir del fondo propio.
- El tope es por carga, no por día: varias cargas seguidas suman sin pasar por la doble firma.
- Los pagos gastan primero lo que envió Divoox. Si un Gerente tuviera los dos fondos, lo devolvible a Divoox baja antes que lo suyo.

Las cargas que ya existen no cambian: todas llevan captura y siguen contando como envío de Divoox.

## Cómo se vuelve atrás

Se quita la ciudad de `ZONAS_FONDO_PROPIO` y se publica: la opción desaparece y lo ya anotado sigue bien separado. No revertir la clasificación contable. El código anterior permitiría devolver fondos del gerente como si fueran de Divoox.

## Respuesta del dueño

Contesta: tesorero
Qué gana: Permite registrar los 100.000 Bs propios de la gerencia de Valencia por separado de las transferencias de Divoox. Solo administración puede adjuntar y consultar la constancia interna opcional. Cada pago por Pago Móvil conserva su captura y referencia obligatorias.
Qué puede romper: Un monto equivocado o dos cargas independientes pueden inflar el fondo. Si se pierde la respuesta, hay que conciliar saldo, referencia, constancia y firmas pendientes antes de iniciar otra carga. Verifiqué que las devoluciones simultáneas respetan el fondo propio y que los pagos anteriores no consumen aportes posteriores de Divoox.
¿Puede esperar a la 1.0?: No. La caja en cero impide atender seis retiros pendientes desde el 18 de diciembre. Apruebo este cambio de Billetera para Valencia. Este dictamen no ejecuta ni autoriza pagos.
