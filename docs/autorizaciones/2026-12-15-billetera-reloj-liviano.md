# Autorización: billetera · fase-reloj-liviano (commit d0df7421c6)

Módulo: billetera
Tipo: normal
Autor: sesión de la rama fase-reloj-liviano
Redactó: sesión «versión estable», por encargo de Gerencia
Ordenó: Richard (por Gerencia, 15 dic 2026)
Cita: «solucionar la base desde el servidor de raíz»
Rama: fase-reloj-liviano (commit d0df7421c6)

## Qué se cambia

En saldoConductores.ts, la cuenta de lo regalado en la bolsa de cada ciudad cambia «NOT IN (lista de cuentas de prueba)» por «NOT EXISTS» sobre la misma cuenta, para entrar por el índice de regalos por ciudad. El resultado es el mismo; lee unas cien mil filas menos por vuelta del aviso del 80 %.

## Por qué

El reloj pesado es una de las causas de la base saturada del 15 de diciembre, que tumbó a los conductores, la billetera y Camila a la vez.

## Riesgo y consecuencias

Si la cuenta saliera distinta, el tope de regalos de bienvenida por ciudad podría dejar pasar regalos de más o cortarlos antes. Es dinero de Divoox, no del conductor. Como conductor_id nunca es NULL, NOT IN y NOT EXISTS dan el mismo resultado; el primer día se mira el aviso del 80 % de cada ciudad.

## Cómo se vuelve atrás

Se revierte el commit d0df7421c6 y se publica por el tren; la consulta vieja vuelve tal cual.
