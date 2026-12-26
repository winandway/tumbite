# Autorización para tocar el cobro de las flotas: el dueño de una flota puede manejar dentro de ella

Módulo: billetera
Tipo: normal
Autor: desarrollador (rama fase-fleet-partner-en-su-flota)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de billetera para el crédito, el cupón de comida del Gerente y el Fleet Partner en su flota» — escrito por Richard en el chat de control de Gerencia el 26 de diciembre de 2026, hacia las 04:29 UTC, y pasado a esta sesión por Gerencia. Antes, ese mismo día, respondió «Acepto» a la pregunta de Gerencia: «un Fleet Partner no pudo entrar a su flota: el panel no deja que un Fleet Partner se agregue a sí mismo. ¿Construyo que pueda manejar dentro de su propia flota?».
Commit:

## Qué se cambia

Aplica a todos los países y a todos los Fleet Partner. Candado C-FLOTA-DUENO-MANEJA.

- `apps/servidor/src/socioFlota.ts`: `entrarAFlota` deja entrar al dueño a su propia flota solo cuando el alta la hace el equipo desde el superadmin. Con su propio código sigue respondiendo 409, con un mensaje que lo manda al equipo. «Mi flota» marca al dueño (`tu`) y no cuenta su comisión en el 3 % que anuncia.
- `apps/servidor/src/flotaRegimen.ts`: `pagarParticipaciones` cierra el corte del propio dueño sin asiento en el libro. El de los demás conductores se paga igual que antes.
- `apps/servidor/src/mensajesEn.ts`: el mensaje nuevo en inglés.
- `apps/panel/src/panel/MiFlotaSocio.tsx`: la marca «Tú» en su fila y una frase junto a su 3 %.
- No cambia ninguna tabla, ni el tope, ni la tasa, ni el interruptor del cobro semanal. No se toca el saldo de nadie: el alta es la misma de C-FLOTA-REGIMEN.

## Por qué

Un Fleet Partner que también maneja quedó fuera de su propia flota. Richard aceptó construir que pueda manejar dentro de ella, sin perder ni mover su saldo y con las reglas de cobro que ya existen.

## Riesgo y consecuencias

El dueño queda con el crédito de la flota (hasta 50 dólares) como cualquier conductor de flota; por eso solo entra por el equipo, con autor y auditoría. Al entrar se le pone en cero el saldo que venga de un regalo, igual que a todos; su dinero propio no se toca. Paga el 15 % de la flota con corte los jueves. Decisión tomada con el tesorero y abierta para Richard: no cobra el 3 % sobre sus propios viajes. Aplicando al pie de la letra las reglas que ya existían, lo cobraría y terminaría pagando 12 % en vez de 15 %; darlo después es una línea, quitarlo es más difícil.

## Cómo se vuelve atrás

Revertir el commit por el tren. Quien ya esté en su flota sigue en ella; se saca con «Quitar de la flota» desde el superadmin, que deja su registro. Alrededor de una hora.

## Respuesta del dueño

Contesta: tesorero
Qué gana: el Fleet Partner que también maneja trabaja dentro de su flota con la misma cuenta y sin perder su saldo.
Qué puede romper: se da hasta 50 USD de crédito a sí mismo, el 3 % propio bajaría la comisión de 15 a 12, y el alta borra cualquier saldo marcado como regalo.
¿Puede esperar a la 1.0?: Sí; según el código no pierde dinero y puede seguir trabajando fuera de la flota. Richard ya lo autorizó.
