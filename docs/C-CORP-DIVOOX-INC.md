# Divoox, Inc. — pasar el negocio de Windoce, LLC a la C-Corp

Fecha: 6 dic 2026. Pendiente de Richard. **No tocar nada de esto hasta que la C-Corp exista.**

Hoy la plataforma (divoox.com) está bajo **Windoce, LLC**. El dominio divoox.com y la solicitud de
marca ya están bajo control. Cuando se constituya **Divoox, Inc.**, hay tres cosas que dejar listas.

## 1. Cesión de activos (IP assignment)

Firmar un acuerdo de cesión entre Windoce, LLC y Divoox, Inc. que incluya:

- [ ] La solicitud de marca ante la USPTO, con el cambio registrado en su Assignment Center.
- [ ] El dominio divoox.com.
- [ ] Las cuentas de desarrollador (Google Play y App Store) y las redes sociales.
- [ ] El código fuente y los activos gráficos de la plataforma.

## 2. Cuentas de terceros

- [ ] Stripe: actualizar la entidad legal y el EIN (o abrir la cuenta corporativa con la Inc.).
- [ ] Google Play: las tres apps (Divoox, Divoox Driver, Divoox Merchant) con la entidad nueva.
- [ ] App Store, cuando toque.
- [ ] Cuentas de servidor y servicios (correo, SMS, mapas) a nombre de la Inc.

## 3. Aviso legal en la web

- [ ] Pie de página de divoox.com, hoy «Developed by Windoce, LLC» → Divoox, Inc.
- [ ] Términos y condiciones.
- [ ] Política de privacidad.
- [ ] Términos de comercios (Merchant terms).
- [ ] Términos de conductores (Driver terms).

Dónde vive en el código: el pie de página y los textos legales están en el panel
(`apps/panel/src/sitio/`), en el mismo archivo de legales que ya usamos para privacidad y términos.

## Nota

Para redactar la cesión de propiedad intelectual entre la LLC y la Inc. sin efectos fiscales raros,
conviene un abogado corporativo en EE. UU. o una plataforma como Stripe Atlas o Clerky.

Falta decidir el estado de constitución (Delaware, Wyoming, o donde ya está Windoce, LLC).

## Regla mientras tanto

La web y las apps siguen diciendo Windoce, LLC. **No se cambia ninguna razón social hasta que la
cesión esté firmada y la C-Corp exista**, porque un aviso legal que nombra a una empresa que todavía
no es dueña del negocio es un problema, no una mejora.
