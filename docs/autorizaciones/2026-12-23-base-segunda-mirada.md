# Autorización: base · tabla nueva de la segunda mirada de la cara (C-SEGUNDA-MIRADA)

Módulo: base
Tipo: normal
Autor: desarrollador (rama fase-kyc-segunda-mirada-23dic)
Ordenó: Gerencia
Cita: «hace la segunda mirada y guarda el resultado […] Columnas nuevas por COLUMNAS, según el CLAUDE.md. Nada de escribir por mirar.»
Commit: 5506e7232e1830190eccbd0e859518b9341ac60b

## Qué se cambia

Una tabla nueva, verificacion_segunda_mirada, con su índice por fecha, en schema.sql, y su lista de columnas regenerada en esquemaColumnas.ts. No se agrega ninguna columna a una tabla que ya existe, así que no hace falta migración: nace con CREATE TABLE IF NOT EXISTS.

## Por qué

La fila de la primera comparación se sobrescribe con cada foto nueva. Si la segunda se guardara ahí, se perdería justo el caso que el equipo rechazó, que es el dato con el que se decide si se enciende. Además la llave de la tabla es la que impide mirar dos veces la misma foto.

## Riesgo y consecuencias

Dos escrituras por mirada, unas ocho miradas al día con los números de hoy, más la del gasto del lector que ya existía. Abrir la ficha o la configuración solo lee. La ficha de un conductor suma una lectura por llave dentro de una consulta que ya se hacía. La fila se borra con la cuenta. No toca dinero.

## Cómo se vuelve atrás

Primero, en Verificaciones → Configuración, poner la segunda mirada en Apagada: deja de escribir desde la siguiente vuelta. Si además hay que revertir el código, se conservan la tabla y su índice en schema.sql, su lista en esquemaColumnas.ts y el DELETE de borrarCuenta.ts, porque las filas guardadas tienen que seguir borrándose con la cuenta. Borrar la tabla sería una orden aparte.

## Respuesta del dueño

Contesta: guardia-produccion (dueño de base). Visto bueno.
Qué gana: la segunda mirada queda guardada aparte, sin pisar la primera, y sirve para decidir con datos si se activa. La llave por par de fotos evita mirar y pagar dos veces. La tabla nace sola, sin migración.
Qué puede romper: nada de lo que existe; es una tabla nueva, con índice, unas 40 filas escritas al día, y se borra con la cuenta. El cuidado está en volver atrás: revertir sin conservar el DELETE de borrarCuenta.ts dejaría filas de cuentas borradas.
¿Puede esperar a la 1.0?: Sí. Nada se rompe si espera; las caras dudosas las sigue decidiendo una persona, como hoy. Esperar solo retrasa juntar la medición. Entrar antes es decisión de quien lo ordenó.
