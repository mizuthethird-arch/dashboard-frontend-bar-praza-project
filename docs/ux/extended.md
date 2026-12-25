# Pantallas ampliadas: textos y errores

Textos en castellano (es) y gallego (gl) de las seis pantallas ampliadas, con su imagen de diseño. Los datos de las imágenes son de ejemplo. Los textos en gallego necesitan la revisión de una persona que lo hable antes de publicarse.

La revisión con el encargado en tableta y móvil queda para la fase 2. Los cambios que pida se anotan al final.

## Pagar ahora

Aplicación: web pública, pago del pedido. Imagen: [pub-checkout-pago](../design/extended/pub-checkout-pago-390.png).

| Estado               | es                                                                                                            | gl                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Título               | ¿Cómo pagas?                                                                                                  | Como pagas?                                                                                                          |
| Opción               | Pagar ahora con tarjeta, Bizum o wallet                                                                       | Pagar agora con tarxeta, Bizum ou wallet                                                                             |
| Ayuda                | Pagas en la página segura del banco. Nunca vemos tu tarjeta.                                                  | Pagas na páxina segura do banco. Nunca vemos a túa tarxeta.                                                          |
| Cargando             | Abriendo el pago…                                                                                             | Abrindo o pagamento…                                                                                                 |
| Pago rechazado       | El pago no se ha completado. No se ha cobrado nada.                                                           | O pagamento non se completou. Non se cobrou nada.                                                                    |
| Salidas tras rechazo | Reintentar · Elegir otro método · Pagar al recoger en barra                                                   | Tentar de novo · Escoller outro método · Pagar ao recoller na barra                                                  |
| Pago no disponible   | No hemos podido abrir el pago. Tu pedido no se confirmará sin pagar: vuelve a probar o elige pago al recoger. | Non puidemos abrir o pagamento. O teu pedido non se confirmará sen pagar: volve probar ou escolle pagar ao recoller. |

## Pago guardado

Aplicación: web pública, cuenta del cliente. Imagen: [pub-cuenta-tarjetas](../design/extended/pub-cuenta-tarjetas-390.png). Los datos de la tarjeta se escriben siempre en los campos del proveedor de pago.

| Estado            | es                                                                                               | gl                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Título            | Tarjetas                                                                                         | Tarxetas                                                                                       |
| Ayuda             | Guardamos solo un identificador seguro del proveedor de pagos, la marca y los 4 últimos dígitos. | Gardamos só un identificador seguro do provedor de pagamentos, a marca e os 4 últimos díxitos. |
| Vacío             | Todavía no tienes tarjetas guardadas.                                                            | Aínda non tes tarxetas gardadas.                                                               |
| Añadir            | Añadir tarjeta · Guardar tarjeta                                                                 | Engadir tarxeta · Gardar tarxeta                                                               |
| Tarjeta caducada  | Caducada {mes}/{año}                                                                             | Caducada {mes}/{ano}                                                                           |
| Confirmar quitar  | ¿Quitar {tarjeta}? Tendrás que volver a añadirla para pagar con ella.                            | Quitar {tarxeta}? Terás que engadila de novo para pagar con ela.                               |
| Botones de quitar | Mantener · Quitar                                                                                | Manter · Quitar                                                                                |
| Tarjeta rechazada | Tu banco no ha aceptado esta tarjeta. Prueba con otra.                                           | O teu banco non aceptou esta tarxeta. Proba con outra.                                         |
| Error             | No se pudo guardar. Inténtalo de nuevo.                                                          | Non se puido gardar. Téntao de novo.                                                           |

## Tarjeta de sellos

Aplicación: web pública, cuenta del cliente. Imagen: [pub-cuenta-fidelidad](../design/extended/pub-cuenta-fidelidad-390.png). Los números de la regla salen del programa que configura el bar.

| Estado         | es                                                                    | gl                                                                    |
| -------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Título         | Tarjeta de sellos                                                     | Tarxeta de selos                                                      |
| Avance         | {sellos} de {total}                                                   | {selos} de {total}                                                    |
| Regla          | Cada pedido de más de {importe} suma un sello. Con {total}, {premio}. | Cada pedido de máis de {importe} suma un selo. Con {total}, {premio}. |
| Vacío          | Tu primer sello llega con tu próximo pedido.                          | O teu primeiro selo chega co teu próximo pedido.                      |
| Falta          | Faltan {n}                                                            | Faltan {n}                                                            |
| Premio listo   | Canjéala en barra enseñando esta pantalla                             | Cambiaa na barra amosando esta pantalla                               |
| Premio usado   | Canjeada el {fecha}                                                   | Cambiada o {data}                                                     |
| Pedido anulado | Pedido {número} cancelado: no suma sello                              | Pedido {número} cancelado: non suma selo                              |
| Error          | No se pudo cargar. Inténtalo de nuevo.                                | Non se puido cargar. Téntao de novo.                                  |
| Sin sesión     | Entra en tu cuenta para ver tus sellos.                               | Entra na túa conta para ver os teus selos.                            |

## Fichar con PIN

Aplicación: panel, "Mi jornada". Imágenes: [take-m-clock](../design/extended/take-m-clock-390.png) y el teclado de [auth-con-pin](../design/auth/auth-con-pin-1280.png). El botón "Pausa" del diseño no existe en la aplicación: una pausa se registra fichando la salida y otra entrada.

| Estado         | es                                                                                  | gl                                                                             |
| -------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Título         | Mi jornada                                                                          | A miña xornada                                                                 |
| Botones        | Fichar entrada · Fichar salida                                                      | Fichar entrada · Fichar saída                                                  |
| Formato        | El PIN tiene de 4 a 8 cifras.                                                       | O PIN ten de 4 a 8 cifras.                                                     |
| PIN incorrecto | PIN incorrecto. Quedan {n} intentos.                                                | PIN incorrecto. Quedan {n} intentos.                                           |
| PIN bloqueado  | PIN bloqueado hasta las {hora}.                                                     | PIN bloqueado ata as {hora}.                                                   |
| Sin PIN        | Todavía no tienes PIN.                                                              | Aínda non tes PIN.                                                             |
| Sin respuesta  | No pudimos comprobar el PIN. Inténtalo de nuevo.                                    | Non puidemos comprobar o PIN. Téntao de novo.                                  |
| Corrección     | Si algo está mal, pide la corrección al encargado: el cambio queda en el historial. | Se algo está mal, pide a corrección ao encargado: o cambio queda no historial. |

## Aprobación del encargado

Aplicación: consola y panel. Imágenes: [con-cancel](../design/console/con-cancel-1280.png) y [con-comp](../design/console/con-comp-1280.png). La petición dura 10 minutos y cinco PIN incorrectos lo bloquean.

| Estado            | es                                                              | gl                                                         |
| ----------------- | --------------------------------------------------------------- | ---------------------------------------------------------- |
| Pedir             | Pedir cancelación · Pedir aprobación                            | Pedir cancelación · Pedir aprobación                       |
| Quién y PIN       | Quién aprueba · PIN de quien aprueba                            | Quen aproba · PIN de quen aproba                           |
| Botones           | Aprobar · Rechazar                                              | Aprobar · Rexeitar                                         |
| PIN incorrecto    | PIN incorrecto. Quedan {n} intentos.                            | PIN incorrecto. Quedan {n} intentos.                       |
| PIN bloqueado     | PIN bloqueado hasta las {hora}.                                 | PIN bloqueado ata as {hora}.                               |
| Petición repetida | Esta acción ya espera una aprobación.                           | Esta acción xa agarda unha aprobación.                     |
| Petición caducada | La petición ha caducado. Pídela otra vez.                       | A petición caducou. Pídea outra vez.                       |
| Ya respondida     | Otra persona ya respondió a esta petición.                      | Outra persoa xa respondeu a esta petición.                 |
| Pedido cambiado   | El pedido ha cambiado y ya no lo permite.                       | O pedido cambiou e xa non o permite.                       |
| Nadie puede       | Ahora mismo nadie del equipo puede aprobarlo.                   | Agora mesmo ninguén do equipo pode aprobalo.               |
| Sin respuesta     | No pudimos comprobarlo ahora. Inténtalo de nuevo en un momento. | Non puidemos comprobalo agora. Téntao de novo nun momento. |

## Pantalla de recogida

Aplicación: televisor del local. Imagen: [con-tv-ready](../design/console/con-tv-ready-1280.png). Muestra solo el número del pedido, nunca el nombre.

| Estado       | es                                                | gl                                               |
| ------------ | ------------------------------------------------- | ------------------------------------------------ |
| Título       | Recogida                                          | Recollida                                        |
| Columnas     | En preparación · Listo, pasa a por él             | En preparación · Listo, pasa por el              |
| Vacío        | No hay pedidos ahora mismo.                       | Non hai pedidos agora mesmo.                     |
| Sin conexión | Sin conexión. Pregunta en la barra por tu pedido. | Sen conexión. Pregunta na barra polo teu pedido. |
| Pie          | Pide en la app o escaneando el QR de tu mesa      | Pide na app ou escaneando o QR da túa mesa       |

## Cambios tras la revisión

**DEMO, pendiente de confirmar.** El encargado no ha hecho la revisión y nadie que hable gallego ha leído los textos. La parte 1 usa las seis pantallas y los textos tal como están. Los cambios se anotan aquí en la fase 2.
