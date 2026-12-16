# Autorización: web · fase-socio-flota (Socio de Flota, fase 1)

Módulo: web
Tipo: normal
Riesgo: medio
Autor: sesión del Socio de Flota (rama fase-socio-flota)
Ordenó: Richard (por Gerencia, 16 dic 2026)
Cita: «Lo que necesitamos para él urgente es el código QR, para que ya todas las personas que él inscriba vayan apareciéndole a él en su equipo… le vamos a dejar libre que registre todos los que él quiera… moto carga, moto, de todo»
Commit: (el de la rama fase-socio-flota que trae este papel)

## Qué se cambia

En apps/panel/src/sitio/Invitacion.tsx, la página del enlace /join/<código> reconoce el código de un Socio de Flota: dice «Entras a la flota de …, Socio de Flota de Divoox en …» (español e inglés) y, como con un equipo, lleva solo a crear la cuenta de conductor con el código ya puesto o a bajar Divoox Driver, nunca a la app de pedir.

El resto del Socio de Flota vive fuera de los módulos congelados: dos tablas nuevas (socios_flota y flota_socio), el módulo socioFlota.ts, sus rutas, la sección «Socios de Flota» en «Referidos y equipos» y la pantalla «Mi flota».

## Por qué

Es una orden urgente de Richard del 16 de diciembre: el primer Socio de Flota, en El Vigía, necesita su código y su QR para inscribir conductores con cualquier vehículo, sin tope, y verlos en su panel. Quien entra con su código sigue siendo también del Gerente de Zona y del Gerente de Operaciones de su ciudad (excepción escrita en docs/MODELO-GERENTE-DE-ZONA.md).

## Riesgo y consecuencias

Riesgo medio. Si la página o el menú salieran mal, un conductor invitado por un socio vería el texto genérico de invitación o el socio no vería su «Mi flota»; el registro en sí no se toca y el código igual lo deja en la flota y con su Gerente (lo prueba C-SOCIO-FLOTA en el servidor). No mueve dinero: la participación del socio es la fase 2, que no se empieza.

## Cómo se vuelve atrás

Se revierte el commit de la rama fase-socio-flota y se publica por el tren. Las tablas nuevas quedan vacías sin estorbar a nadie.
