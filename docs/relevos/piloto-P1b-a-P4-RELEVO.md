# Relevo: PRUEBA PILOTO — después del servidor y el panel de P1 (29 nov 2026)

Sesión de origen: worktree `robots-aceptacion-027853`, rama `fase-piloto-p1` (cortada de origin/main bd91b0cb8b). Llegó al tope de fichas y se releva aquí.

## HECHO de P1 (servidor y panel) — candado C-ALTA-EQUIPO y C-ENTRAR-CON-CELULAR en CANDADOS.md

- `POST /datos/admin/kyc/alta-conductor` (rutas/altaEquipo.ts). Vive en la familia `kyc` (no `conductores`) porque permisosRutas.test.ts exige que el perfil viejo de soporte abra lo mismo que antes.
- `decidirKyc` (rutas/kyc.ts) y `decidirVehiculo` (rutas/servicios.ts) sacados de sus rutas: los usan los botones y el alta.
- `POST /datos/cuentas/entrar/codigo` y `/entrar/verificar` (rutas/cuentas.ts) sobre recuperarCodigo.ts (`verificarCodigoParaEntrar`, `CELULAR_SIRVE`). /forgot-password también acepta ya el celular de una cuenta del equipo.
- `consentimientos()` (whatsappFalta.ts) acepta la cuenta del equipo; `avisarActivadoPorWhatsapp` usa la plantilla del alta si está aprobada, si no la de «activado» (aprobada).
- Panel: `RegistrarConductor.tsx` arriba de Repartidores (permiso kyc.decidir), con useBorrador, «Tomar foto», luz al terminar y botón wa.me.

## FALTA de P1, en orden

1. Plantilla Meta `divoox_driver_alta_equipo` (es 2624309518034620, en_US 1140734415478862) salió REJECTED al crearla. Probable causa: el celular como variable {{2}}. Rehacerla con UNA variable (el nombre) y otro nombre (`divoox_driver_alta_equipo_2`), cambiar `PLANTILLAS_ALTA_EQUIPO` y la rama de `celularEnPalabras` en avisarActivadoPorWhatsapp; crear con `node scripts/whatsapp/enviar-plantilla-a-meta.mjs --enviar`.
2. Driver: botón «Entrar con mi celular» en `packages/movil/src/Acceso.tsx` (celular con su país → código de 6 números, cabecera de la app). NO tocar el alta. Se compila solo cuando Google apruebe la 0.1.82 (candado `~/.config/tumbite/play-en-revision/`).
3. Web /forgot-password: al crear la contraseña, decir con qué entrar en Driver (correo `<celular>@celular.divoox.invalid` + contraseña nueva) para cuentas con `alta_equipo_por`.
4. Guía interna (ayuda «?», nunca Docs públicas) «Registrar un conductor» con capturas reales de staging.
5. Prueba en vivo en staging: registrar uno de prueba, ver la luz, entrar con el código.
6. Ruben Mendoza: si nunca confirmó por WhatsApp, mandarle a mano su aviso de activación.
7. Bitácora de progreso (`progreso/datos.json` + `scripts/progreso/publicar.sh`), incluida la entrada de P1b de la rama local `fase-piloto` (67cef905…).

## Después: P2, P3, P4 (sin empezar)

- P2 modo piloto por ciudad. El disparador `vehiculos_aprobar_exige_documentos` (schema.sql:1451) exige el título aprobado SIEMPRE; por eso hoy el alta pide la foto del título. Para el piloto (solo cédula, cara y moto con placa) hay que recrearlo con excepción para plazo `en_plazo` en ciudad piloto: va con migración (DROP + CREATE), porque `CREATE TRIGGER IF NOT EXISTS` no cambia uno existente. El alta ya marca el plazo con origen 'equipo'.
- P3 editar vehículo y subir sus fotos desde la ficha; «Cargar saldo» reutiliza `POST /admin/conductores-ciudad/:id/saldo`.
- P4 clientes de prueba por ciudad con saldo de regalo y tablero en vivo.
