# Autorización para tocar un módulo congelado

<!--
Copia este archivo a docs/autorizaciones/AAAA-MM-DD-<modulo>.md (o AAAA-MM-DD-<modulo>-<apellido>.md
si hay dos el mismo día). El <modulo> es el id de docs/MODULOS-CONGELADOS.json. Va en el MISMO cambio.
- Autor: la sesión o el puesto que hizo el cambio. Ordenó: Richard o Gerencia. Cita: sus palabras.
- Riesgo bajo (textos marcados en la lista): no hace falta papel.
- Riesgo medio: además, OTRO puesto (el dueño o el suplente del módulo) firma en un commit aparte:
    Revisado-por: <puesto>
    Cambio: <sha del último commit que toca el módulo>
- Riesgo alto (dinero, migraciones de sus tablas, el candado, descongelar): Gerencia o Richard
  firman en un commit aparte:
    Aprobado-por: Gerencia
    Cambio: <sha>
- Nadie firma su propio papel. Un cambio hecho después de la firma necesita una firma nueva.
- «Respuesta del dueño» (desde el 18 dic): la escribe el dueño o el suplente del módulo, nunca el
  autor. Si contesta que sí puede esperar, el cambio no entra: se anota en
  docs/DESPUES-DE-LA-1.0.md. Solo lo pasa Richard, con «Ordenó: Richard» y en la Cita las palabras
  exactas «autorizo romper el congelamiento de <módulo>».
- Emergencia: el commit lleva «[emergencia: motivo]» y pasa siempre; este papel llega dentro de
  24 horas con «Tipo: emergencia» y «Commit: <sha>». Si no llega, se frenan los cambios ordinarios
  de ese módulo (nunca otra emergencia).
Cada sección necesita al menos una frase real. Lo que va entre estos comentarios no cuenta.
-->

Módulo:
Tipo: normal
Autor:
Ordenó:
Cita: «»
Commit:

## Qué se cambia

<!-- Qué archivos y qué comportamiento cambian, en palabras simples. -->

## Por qué

<!-- Qué pasa hoy que obliga a tocarlo. Con el dato real (quién, cuántos, desde cuándo). -->

## Riesgo y consecuencias

<!-- Qué puede romperse si sale mal, a quién afecta y cuánto dinero o cuántas personas toca. -->

## Cómo se vuelve atrás

<!-- El paso exacto para deshacerlo (revertir el commit, apagar una bandera) y cuánto tarda. -->

## Respuesta del dueño

<!-- El trabajo del dueño es decir que NO. Carta: docs/DUENOS-DE-MODULO.md -->

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
