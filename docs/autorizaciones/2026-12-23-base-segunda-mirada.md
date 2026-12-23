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

<!-- Pendiente: la escribe guardia-produccion (dueño) o revisor-calidad (suplente), nunca el autor. -->

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
