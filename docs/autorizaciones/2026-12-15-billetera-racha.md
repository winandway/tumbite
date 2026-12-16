# Autorización: billetera · fase-racha-divoox

Módulo: billetera
Tipo: normal
Autor: sesión de la rama fase-racha-divoox
Redactó: sesión «versión estable», por encargo de Gerencia
Ordenó: Gerencia (por orden de Richard, 15 dic 2026)
Cita: «cada rama que ya está en camino y toca módulos congelados (la página de estado toca la web; el registro fuera de zona toca la web y el superadmin) necesita su papel en docs/autorizaciones citando a Richard»
Rama: fase-racha-divoox

## Qué se cambia

En finanzas/conductor.ts, al cobrar la comisión de un viaje (cobrarReservaViaje) se llama a aplicarRachaAViaje: lo ganado con la racha paga hasta la mitad de esa comisión y vuelve al saldo prepago del conductor; lo pone Divoox. Si falla, el viaje queda cobrado igual.

## Por qué

Es la racha de conductores (C-RACHA-DIVOOX, 14 de diciembre): premia estar conectado con centavos de descuento en la comisión. De fábrica, encendida solo en Venezuela y configurable por ciudad.

## Riesgo y consecuencias

Toca el cobro de cada viaje: si el canje sale mal, Divoox puede devolver de más al saldo de los conductores o no devolver lo prometido. El cobro del viaje en sí no se cae: el canje va aparte y su fallo solo se anota. Hay que mirar la conciliación de viajes el primer día.

## Cómo se vuelve atrás

Se apaga la racha en la configuración de la ciudad (efecto inmediato, sin publicar) o se revierte la llamada en finanzas/conductor.ts y se publica por el tren.
