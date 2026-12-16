# Autorización: robot de verificación · el título del vehículo y lo de «Tus papeles» (C-LECTURA-PAPELES)

Módulo: robot de verificación (no está en la lista de congelados; el papel queda como constancia)
Tipo: normal
Autor: sesión de Verificaciones (rama fase-verificacion-mas-vieja)
Ordenó: Gerencia, dentro de la orden permanente de Richard, 16 dic 2026
Cita: «el robot aprueba lo claro, pide de nuevo la foto mala y nunca rechaza… Título del vehículo: SÍ… Lectura automática de lo que suben por "Tus papeles" (licencia y seguro): SÍ, con el mismo tope diario de IA y la misma regla de confianza.»
Commit: el de esta rama que trae este archivo.
Países: todos · servidor y panel

## Qué se cambia

El robot aprueba también el título del vehículo, solo si se lee claro, con confianza alta, la placa leída en él es igual a la escrita y a la de la foto de la placa, y el dueño que dice el título es el mismo conductor. Si el dueño es otro, no lo aprueba: lo deja a una persona con la marca «dueño distinto», porque puede ser un familiar. Si el título no se lee, le pide la foto otra vez. Además, la vuelta del robot lee la licencia y el seguro que se subieron por «Tus papeles» y que nadie había leído, y los decide con la misma regla de la licencia y el seguro del asistente. Sin moto ni carro, la licencia subida por «Tus papeles» ahora tiene su tarjeta en la ficha (antes no aparecía).

## Por qué

Richard se quejó el 16 dic de que el robot no hace lo acordado. Tres casos de ese día: el título de Jonás Guillén siempre esperaba a una persona porque el robot no lo decidía, y la licencia de moto de Gustavo Torres llevaba catorce horas en «Por revisar» porque llegó por «Tus papeles» sin lectura y sin tarjeta en su ficha. Medición en producción, solo lectura, de los últimos siete días: unos 313 títulos, 81 seguros y 33 licencias sin lectura.

## Riesgo y consecuencias

Si sale mal, el robot podría aprobar un título de otra persona; por eso el dueño se compara con el nombre de la cuenta y con el leído de la cédula, y ante la duda va a una persona. Nunca rechaza nada. Gasto de IA: unas sesenta lecturas al día en días normales y unas noventa en el pico de la semana, más una sola vez lo pendiente de hoy (unos ciento diez papeles), todo con el modelo barato y el mismo tope de gasto diario. La base no recibe consultas nuevas por minuto: todo corre en la vuelta del robot (al subir y cada hora), como mucho diez lecturas por vuelta.

## Cómo se vuelve atrás

Apagar las fotos del vehículo del robot en Verificaciones → engranaje (deja de decidir el título al instante) o revertir el commit y publicarlo por el tren. Lo ya aprobado queda con la marca del robot y una persona puede quitarlo desde la ficha.
