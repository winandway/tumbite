## C-TARIFAS-ESPECIALES · 22 dic 2026

El tabulador no tenía vigencia temporal. El cálculo de 5aa4aa2ae8 usa el precio diurno y redondea el incremento a centavos antes del cargo por servicio. Una orden por país crea filas para sus zonas activas en una sola sentencia condicional. El intervalo incluye el inicio y excluye el fin. Nunca sumar demanda, madrugada o noche al aumento, modificar el tabulador, ni recalcular viajes aceptados al cancelar. La hora de una reserva determina la tarifa. Si cambia la orden antes de pedir, se exige nueva cotización. El canario comprueba la tabla. Probar con tarifasEspeciales.test.ts, TarifasEspeciales.test.tsx y tabuladorVigiaCircuito.test.ts. El caso de El Vigía falló con 403 antes de implementar y pasó con el aumento temporal y su cancelación.

## Control de programación · 22 dic 2026

La primera integración permitía crear aumentos con solo tener el rol. Tres pruebas fallaron antes del cambio, incluidas dos solicitudes que devolvían 201 en lugar de 403. El servidor verifica el rol y exige además el valor explícito 1 en TARIFAS_ESPECIALES_NACIONAL para administración o TARIFAS_ESPECIALES_ZONA para gerentes. Son independientes y nacen apagados. La segunda habilitación alcanza a todos los gerentes activos dentro de sus zonas. No habilitar sin autorización comercial y pruebas de pagos. El panel solo permite programar con puedeProgramar verdadero. Historial, simulación y cancelación autorizada se mantienen. Deshabilitar nuevas altas no cancela tarifas vigentes ni modifica viajes aceptados.

Verificar con tarifasEspeciales.test.ts, TarifasEspeciales.test.tsx y tabuladorVigiaCircuito.test.ts. Localizar el cambio por el primer commit con TARIFAS_ESPECIALES_NACIONAL en apps/servidor/src/env.ts.

## Salud con la base caída · 22 dic 2026

El canario solo capturaba el rechazo de la lectura. Un error al preparar la consulta o enlazar sus parámetros interrumpía el diagnóstico completo con un 500. Mantener los tres pasos dentro del mismo bloque de captura y registrar el fallo. La prueba de caída en app.test.ts debe recibir 503 con base y tarifasEspeciales en error. Antes del cambio recibió 500.

### Borrador por cuenta y alcance del 22 de diciembre

El formulario perdía la simulación al recargar porque solo usaba estado temporal.
Ahora useBorrador separa cuenta y alcance, conserva la zona original y limpia tras el alta exitosa.
Nunca recupera la ejecución inmediata. Si cambió la zona disponible, exige otra selección.
TarifasEspeciales.test.tsx reprodujo el fallo antes del cambio y verifica la recuperación sin enviar.
Mantener los controles de programación tanto en la interfaz como en el servidor.
El cambio se identifica con git log --grep='protege las simulaciones'.

El control de inglés detectó cinco avisos sin traducir en Soporte y en la programación desactivada. Se agregaron al diccionario mensajesEn.ts. Verificar mensajesEn.test.ts y conservar las claves del servidor. Buscar el commit «traduce los avisos de adjuntos».

### 22 dic 2026 · Alcance nacional venezolano

El ensayo de Navidad reprodujo +10 % en Envíos porque la consulta solo filtraba por zona y hora. Ahora especialDeServicio limita toda orden nacional VE a Moto y Carro en sugerencias, cotización y revalidación. Conservar el país y el indicador nacional al leer la orden. Sin cambios de tarifa base, órdenes zonales ni otros países. Localizar el cambio con `git log -S'especialDeServicio' -- apps/servidor/src/tarifasEspeciales.ts`.

Ejecutar las pruebas de tarifasEspeciales, tabuladorVigiaCircuito y TarifasEspeciales del panel. Verificar los 13 intervalos contiguos de Caracas desde 24 dic 2026 a las 12 hasta 26 dic a las 00, inicio incluido y fin excluido, sin acumulación. Comprobar que CO y los otros cuatro servicios quedan fuera y el viaje aceptado conserva el precio. Para revertir una programación, en Tarifas especiales → Programación e historial usar «Cancelar en todo el país» y confirmar por cada orden afectada. Verificar que ninguna siga vigente o futura. No habilitar por el solo hecho de que pase el ensayo. Ver VERIFICAR-PAGOS.md.

### 23 dic 2026 · Tarifas de Venezuela cuando un estado usa su propia base

En el ensayo con dos bases, la central aplicaba el aumento y la base de Mérida seguía cotizando 3,00 en vez de 5,10. El gerente recibía un historial vacío. La réplica de los catálogos incluye las tarifas base y deja fuera las órdenes temporales. Copiar la tabla completa a cada estado expondría filas de otras zonas y permitiría cobrar una orden cancelada hasta la siguiente sincronización.

Las órdenes especiales de Venezuela se guardan únicamente en la central. La sugerencia de precio, la cotización, el pedido, la programación y la cancelación consultan esa misma fuente. El cálculo conserva el precio de viajes aceptados. Las altas siguen sujetas a sus permisos y controles independientes. El administrador opera desde la central. La asignación del gerente se valida en su base y solo se acepta para zonas activas del mismo estado en el catálogo central. El alta condicional nacional y la de zona comparten una sola tabla para impedir solapamientos.

**Riesgos y límites.** Si falta la conexión a la central se rechaza la cotización. Una copia del estado puede estar vencida y se ignora. No añadir la tabla a la réplica ni moverla con usuarios. Antes de abrir una base independiente, comprobar su conexión central y descartar órdenes antiguas creadas allí. Revisar el tiempo de respuesta de las consultas entre bases. Los estados sin base independiente siguen operando como antes.

**Prueba.** En `tabuladorVigiaCircuito.test.ts`, los casos «la central y una base por estado» deben cubrir la cotización, las sugerencias, el rechazo del precio anterior, cancelación, reemplazo, aislamiento del gerente, asignaciones antiguas, duplicados y ausencia de central. En `tarifasEspeciales.test.ts` deben seguir pasando las trece franjas nacionales y las restricciones por servicio. Para localizar el cambio, usar `git log -S'export function baseDeEspeciales' -- apps/servidor/src/tarifasEspeciales.ts`. Ver también `VERIFICAR-PAGOS.md`.
