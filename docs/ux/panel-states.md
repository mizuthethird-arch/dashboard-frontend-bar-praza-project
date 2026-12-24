# Estados del panel: vacío, carga, error y sin acceso

Una sola guía para que cada sección del panel diga lo mismo en los mismos casos. Los textos en castellano (es) son los que ya usa la vista; los marcados con * son la propuesta para cuando la vista no tiene texto propio. El gallego (gl) sigue el mismo tono corto y de tú.

## Patrones

Todas las secciones reutilizan los componentes de `src/features/dashboard/blocks.tsx`. No se inventan estados nuevos por vista.

| Estado                   | Componente                                                                 | Cuándo                                                                   | Texto                                                                                 |
| ------------------------ | -------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Cargando                 | `Skeleton` dentro de un `Block` con `busy`                                 | Mientras llega la respuesta; la tarjeta mantiene su alto                 | Sin texto, oculto para lectores de pantalla                                           |
| Error                    | `BlockFailure` con `Reintentar`                                            | La carga falla por red o servidor; las demás tarjetas siguen funcionando | es: No se pudo cargar. Inténtalo de nuevo. · gl: Non se puido cargar. Téntao de novo. |
| Sesión caducada          | Redirección al inicio de sesión                                            | Un 401 en cualquier llamada                                              | es: La sesión ha caducado. · gl: A sesión caducou.                                    |
| Sin acceso a una tarjeta | `BlockFailure` sin `Reintentar`                                            | Un 403 en una tarjeta                                                    | El texto de «Sin acceso» de cada sección                                              |
| Sin acceso a la página   | `NoAccess`                                                                 | El rol no tiene el permiso que pide la página                            | es: Tu rol no puede abrir esta página. · gl: O teu rol non pode abrir esta páxina.    |
| Vacío                    | Una frase corta dentro del `Block`, con el filtro o la búsqueda si los hay | La respuesta llega sin filas                                             | El texto de «Vacío» de cada sección                                                   |
| Sin conexión al guardar  | Mensaje con `role="alert"` y el mismo botón para reintentar                | Falla la red al guardar                                                  | es: Sin conexión. Inténtalo de nuevo. · gl: Sen conexión. Téntao de novo.             |

Reglas: el botón de reintentar repite la misma operación con la misma clave de idempotencia; un error nunca borra lo que la persona ya había escrito; los textos de error no repiten lo que dice el servidor.

## Resumen

| Estado     | es                                           | gl                                         |
| ---------- | -------------------------------------------- | ------------------------------------------ |
| Título     | Resumen                                      | Resumo                                     |
| Vacío      | No hay pedidos ahora mismo.                  | Non hai pedidos agora mesmo.               |
| Error      | No se pudo cargar. Inténtalo de nuevo.       | Non se puido cargar. Téntao de novo.       |
| Sin acceso | No tienes permiso para ver los datos de hoy. | Non tes permiso para ver os datos de hoxe. |

## Pedidos

| Estado     | es                                      | gl                                   |
| ---------- | --------------------------------------- | ------------------------------------ |
| Título     | Pedidos                                 | Pedidos                              |
| Vacío      | No hay pedidos ahora mismo.             | Non hai pedidos agora mesmo.         |
| Error      | No se pudo cargar. Inténtalo de nuevo.  | Non se puido cargar. Téntao de novo. |
| Sin acceso | No tienes permiso para ver los pedidos. | Non tes permiso para ver os pedidos. |

## Mi jornada

| Estado     | es                                     | gl                                   |
| ---------- | -------------------------------------- | ------------------------------------ |
| Título     | Mi jornada                             | A miña xornada                       |
| Vacío      | Todavía no hay registros.              | Aínda non hai rexistros.             |
| Error      | No se pudo cargar. Inténtalo de nuevo. | Non se puido cargar. Téntao de novo. |
| Sin acceso | No tienes permiso para fichar.         | Non tes permiso para fichar.         |

## Carta y productos

| Estado     | es                                     | gl                                   |
| ---------- | -------------------------------------- | ------------------------------------ |
| Título     | Carta y productos                      | Carta e produtos                     |
| Vacío      | No hay platos con estos filtros.       | Non hai pratos con estes filtros.    |
| Error      | No se pudo cargar. Inténtalo de nuevo. | Non se puido cargar. Téntao de novo. |
| Sin acceso | No tienes permiso para ver la carta. * | Non tes permiso para ver a carta.    |

## Stock

| Estado     | es                                     | gl                                   |
| ---------- | -------------------------------------- | ------------------------------------ |
| Título     | Stock                                  | Stock                                |
| Vacío      | Todavía no hay artículos.              | Aínda non hai artigos.               |
| Error      | No se pudo cargar. Inténtalo de nuevo. | Non se puido cargar. Téntao de novo. |
| Sin acceso | No tienes permiso para ver el stock.   | Non tes permiso para ver o stock.    |

## Compras

| Estado     | es                                      | gl                                   |
| ---------- | --------------------------------------- | ------------------------------------ |
| Título     | Compras                                 | Compras                              |
| Vacío      | No hay pedidos a proveedores.           | Non hai pedidos a provedores.        |
| Error      | No se pudo cargar. Inténtalo de nuevo.  | Non se puido cargar. Téntao de novo. |
| Sin acceso | No tienes permiso para ver las compras. | Non tes permiso para ver as compras. |

## Inteligencia

| Estado     | es                                     | gl                                   |
| ---------- | -------------------------------------- | ------------------------------------ |
| Título     | Inteligencia                           | Intelixencia                         |
| Vacío      | Todavía no has pedido ningún texto.    | Aínda non pediches ningún texto.     |
| Error      | No se pudo cargar. Inténtalo de nuevo. | Non se puido cargar. Téntao de novo. |
| Sin acceso | No tienes permiso para ver los textos. | Non tes permiso para ver os textos.  |

## Horario y pedidos

| Estado     | es                                           | gl                                      |
| ---------- | -------------------------------------------- | --------------------------------------- |
| Título     | Horario y pedidos                            | Horario e pedidos                       |
| Vacío      | Todavía no hay pausas.                       | Aínda non hai pausas.                   |
| Error      | No se pudo cargar. Inténtalo de nuevo.       | Non se puido cargar. Téntao de novo.    |
| Sin acceso | No tienes permiso para cambiar el horario. * | Non tes permiso para cambiar o horario. |

## Reservas y mesas

| Estado     | es                                       | gl                                    |
| ---------- | ---------------------------------------- | ------------------------------------- |
| Título     | Reservas                                 | Reservas                              |
| Vacío      | Sin reservas este día                    | Sen reservas este día                 |
| Error      | No se pudo cargar. Inténtalo de nuevo.   | Non se puido cargar. Téntao de novo.  |
| Sin acceso | No tienes permiso para ver las reservas. | Non tes permiso para ver as reservas. |

## Eventos y lista de espera

| Estado     | es                                                          | gl                                                      |
| ---------- | ----------------------------------------------------------- | ------------------------------------------------------- |
| Título     | Eventos y lista de espera                                   | Eventos e lista de espera                               |
| Vacío      | No hay eventos próximos con «¿Vienes?». Actívalo en Agenda. | Non hai eventos próximos con «Vés?». Actívao en Axenda. |
| Error      | No se pudo cargar. Inténtalo de nuevo.                      | Non se puido cargar. Téntao de novo.                    |
| Sin acceso | No tienes permiso para ver las listas.                      | Non tes permiso para ver as listas.                     |

## Mesas y QR

| Estado     | es                                     | gl                                   |
| ---------- | -------------------------------------- | ------------------------------------ |
| Título     | Mesas y QR                             | Mesas e QR                           |
| Vacío      | Todavía no hay zonas.                  | Aínda non hai zonas.                 |
| Error      | No se pudo cargar. Inténtalo de nuevo. | Non se puido cargar. Téntao de novo. |
| Sin acceso | No tienes permiso para ver las mesas.  | Non tes permiso para ver as mesas.   |

## Clientes

| Estado     | es                                       | gl                                    |
| ---------- | ---------------------------------------- | ------------------------------------- |
| Título     | Clientes                                 | Clientes                              |
| Vacío      | Ningún cliente con estos filtros.        | Ningún cliente con estes filtros.     |
| Error      | No se pudo cargar. Inténtalo de nuevo.   | Non se puido cargar. Téntao de novo.  |
| Sin acceso | No tienes permiso para ver los clientes. | Non tes permiso para ver os clientes. |

## Turnos y jornada

| Estado     | es                                                 | gl                                              |
| ---------- | -------------------------------------------------- | ----------------------------------------------- |
| Título     | Registro de jornada                                | Rexistro de xornada                             |
| Vacío      | Nadie ha fichado este mes                          | Ninguén fichou este mes                         |
| Error      | No se pudo cargar. Inténtalo de nuevo.             | Non se puido cargar. Téntao de novo.            |
| Sin acceso | No tienes permiso para ver el registro de jornada. | Non tes permiso para ver o rexistro de xornada. |

## Informes

| Estado     | es                                       | gl                                    |
| ---------- | ---------------------------------------- | ------------------------------------- |
| Título     | Informes                                 | Informes                              |
| Vacío      | Sin pedidos en este periodo.             | Sen pedidos neste período.            |
| Error      | No se pudo cargar. Inténtalo de nuevo.   | Non se puido cargar. Téntao de novo.  |
| Sin acceso | No tienes permiso para ver los informes. | Non tes permiso para ver os informes. |

## Datos del bar

| Estado     | es                                                  | gl                                            |
| ---------- | --------------------------------------------------- | --------------------------------------------- |
| Título     | Datos del bar                                       | Datos do bar                                  |
| Vacío      | Todavía no hay cambios                              | Aínda non hai cambios                         |
| Error      | No se pudo cargar. Inténtalo de nuevo.              | Non se puido cargar. Téntao de novo.          |
| Sin acceso | No tienes permiso para cambiar los datos del bar. * | Non tes permiso para cambiar os datos do bar. |

## Personal y ajustes

| Estado     | es                                            | gl                                       |
| ---------- | --------------------------------------------- | ---------------------------------------- |
| Título     | Personal y ajustes                            | Persoal e axustes                        |
| Vacío      | Todavía no hay dispositivos vinculados.       | Aínda non hai dispositivos vinculados.   |
| Error      | No se pudo cargar. Inténtalo de nuevo.        | Non se puido cargar. Téntao de novo.     |
| Sin acceso | No tienes permiso para gestionar el equipo. * | Non tes permiso para xestionar o equipo. |

## Agenda

| Estado     | es                                            | gl                                     |
| ---------- | --------------------------------------------- | -------------------------------------- |
| Título     | Agenda                                        | Axenda                                 |
| Vacío      | No hay eventos con estos filtros.             | Non hai eventos con estes filtros.     |
| Error      | No se pudo cargar. Inténtalo de nuevo.        | Non se puido cargar. Téntao de novo.   |
| Sin acceso | No tienes permiso para editar el contenido. * | Non tes permiso para editar o contido. |

## Página Historia

| Estado     | es                                            | gl                                     |
| ---------- | --------------------------------------------- | -------------------------------------- |
| Título     | Página Historia                               | Páxina Historia                        |
| Vacío      | Todavía no hay texto publicado. *             | Aínda non hai texto publicado.         |
| Error      | No se pudo cargar. Inténtalo de nuevo.        | Non se puido cargar. Téntao de novo.   |
| Sin acceso | No tienes permiso para editar el contenido. * | Non tes permiso para editar o contido. |

## Anuncios

| Estado     | es                                            | gl                                     |
| ---------- | --------------------------------------------- | -------------------------------------- |
| Título     | Anuncios                                      | Anuncios                               |
| Vacío      | No hay anuncios. *                            | Non hai anuncios.                      |
| Error      | No se pudo cargar. Inténtalo de nuevo.        | Non se puido cargar. Téntao de novo.   |
| Sin acceso | No tienes permiso para editar el contenido. * | Non tes permiso para editar o contido. |

## Crecimiento

| Estado     | es                                            | gl                                         |
| ---------- | --------------------------------------------- | ------------------------------------------ |
| Título     | Códigos promo                                 | Códigos promo                              |
| Vacío      | Sin códigos promocionales                     | Sen códigos promocionais                   |
| Error      | No se pudo cargar. Inténtalo de nuevo.        | Non se puido cargar. Téntao de novo.       |
| Sin acceso | No tienes permiso para ver los códigos promo. | Non tes permiso para ver os códigos promo. |

## Tarjetas regalo

| Estado     | es                                              | gl                                           |
| ---------- | ----------------------------------------------- | -------------------------------------------- |
| Título     | Tarjetas regalo                                 | Tarxetas regalo                              |
| Vacío      | Sin tarjetas regalo                             | Sen tarxetas regalo                          |
| Error      | No se pudo cargar. Inténtalo de nuevo.          | Non se puido cargar. Téntao de novo.         |
| Sin acceso | No tienes permiso para ver las tarjetas regalo. | Non tes permiso para ver as tarxetas regalo. |

## Notificaciones

| Estado     | es                                      | gl                                     |
| ---------- | --------------------------------------- | -------------------------------------- |
| Título     | Alertas del equipo                      | Alertas do equipo                      |
| Vacío      | No hay: siempre están las cinco reglas. | Non hai: sempre están as cinco regras. |
| Error      | No se pudo cargar. Inténtalo de nuevo.  | Non se puido cargar. Téntao de novo.   |
| Sin acceso | No tienes permiso para ver las alertas. | Non tes permiso para ver as alertas.   |

## Hardware

| Estado     | es                                                                      | gl                                                                     |
| ---------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Título     | Estaciones e impresoras                                                 | Estacións e impresoras                                                 |
| Vacío      | Todavía no hay impresoras. Añade la primera para imprimir las comandas. | Aínda non hai impresoras. Engade a primeira para imprimir as comandas. |
| Error      | No se pudo cargar. Inténtalo de nuevo.                                  | Non se puido cargar. Téntao de novo.                                   |
| Sin acceso | No tienes permiso para ver las impresoras.                              | Non tes permiso para ver as impresoras.                                |

## Pantalla de cocina

| Estado     | es                                      | gl                                   |
| ---------- | --------------------------------------- | ------------------------------------ |
| Título     | Cocina                                  | Cociña                               |
| Vacío      | No hay nada pendiente.                  | Non hai nada pendente.               |
| Error      | No se pudo cargar. Inténtalo de nuevo.  | Non se puido cargar. Téntao de novo. |
| Sin acceso | No tienes permiso para ver los pedidos. | Non tes permiso para ver os pedidos. |

## Consola en vivo

| Estado     | es                                       | gl                                   |
| ---------- | ---------------------------------------- | ------------------------------------ |
| Título     | Consola en vivo                          | Consola en vivo                      |
| Vacío      | No hay pedidos ahora mismo.              | Non hai pedidos agora mesmo.         |
| Error      | No se pudo cargar. Inténtalo de nuevo.   | Non se puido cargar. Téntao de novo. |
| Sin acceso | No tienes permiso para ver la consola. * | Non tes permiso para ver a consola.  |

## Tomar pedido (móvil)

| Estado     | es                                     | gl                                   |
| ---------- | -------------------------------------- | ------------------------------------ |
| Título     | Tomar pedido                           | Tomar pedido                         |
| Vacío      | No hay cuentas abiertas.               | Non hai contas abertas.              |
| Error      | No se pudo cargar. Inténtalo de nuevo. | Non se puido cargar. Téntao de novo. |
| Sin acceso | No tienes permiso para tomar pedidos.  | Non tes permiso para tomar pedidos.  |

## Canales

| Estado               | es                                                                                 | gl                                                                              |
| -------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Título               | Canales                                                                            | Canles                                                                          |
| Vacío                | Todavía no ha entrado ningún pedido de delivery.                                   | Aínda non entrou ningún pedido de delivery.                                     |
| Plataforma con fallo | {canal} no responde. Se reintenta solo; mientras tanto, cambia la carta en su web. | {canle} non responde. Reinténtase só; mentres tanto, cambia a carta na súa web. |
| Sin conversaciones   | Todavía no ha escrito nadie.                                                       | Aínda non escribiu ninguén.                                                     |
| Sin endpoints        | Todavía no hay endpoints.                                                          | Aínda non hai endpoints.                                                        |
| Desactivado          | Los canales están desactivados.                                                    | As canles están desactivadas.                                                   |
| Sin acceso           | No tienes permiso para gestionar los canales.                                      | Non tes permiso para xestionar as canles.                                       |

## Opiniones

| Estado     | es                                                                                     | gl                                                                                     |
| ---------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Título     | Opiniones                                                                              | Opinións                                                                               |
| Vacío      | Aún no hay valoraciones. Tras recoger, el cliente recibe la pregunta «¿Qué tal todo?». | Aínda non hai valoracións. Tras recoller, o cliente recibe a pregunta «Que tal todo?». |
| Sin acceso | No tienes permiso para ver las valoraciones.                                           | Non tes permiso para ver as valoracións.                                               |

## Funciones y tareas

| Estado           | es                                     | gl                                   |
| ---------------- | -------------------------------------- | ------------------------------------ |
| Título           | Funciones y tareas                     | Funcións e tarefas                   |
| Sin tareas       | No hay tareas programadas.             | Non hai tarefas programadas.         |
| Nunca se ejecutó | Sin ejecutar                           | Sen executar                         |
| Falló            | Falló                                  | Fallou                               |
| Cierre en marcha | El cierre ya está en marcha.           | O peche xa está en marcha.           |
| Cierre hecho     | Cierre del {fecha} hecho.              | Peche do {fecha} feito.              |
| Sin acceso       | No tienes permiso para ver las tareas. | Non tes permiso para ver as tarefas. |

## Claves API e Integraciones

| Estado           | es                                                                                                                | gl                                                                                                           |
| ---------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Sin claves       | Sin claves API. Crea una para que tu gestoría o una integración lea los pedidos.                                  | Sen claves API. Crea unha para que a túa xestoría ou unha integración lea os pedidos.                        |
| Clave creada     | Es la única vez que verás este secreto. Si lo pierdes, revoca la clave y crea otra.                               | É a única vez que verás este segredo. Se o perdes, revoga a clave e crea outra.                              |
| Google con fallo | Sincronización pendiente. Google no lo ha aceptado todavía. Se reintenta solo; si urge, cambia el horario a mano. | Sincronización pendente. Google aínda non o aceptou. Reinténtase só; se corre présa, cambia o horario a man. |

## Confirmaciones

Cada acción que no se puede deshacer pide confirmar en un diálogo con foco atrapado, `Escape` para cerrar y el botón de cancelar primero.

| Acción                            | es                                               | gl                                            |
| --------------------------------- | ------------------------------------------------ | --------------------------------------------- |
| Cancelar un pedido                | Cancelar el pedido {número}                      | Cancelar o pedido {número}                    |
| Desconectar un dispositivo        | ¿Desconectar «{nombre}»? Dejará de tener acceso. | ¿Desconectar «{nome}»? Deixará de ter acceso. |
| Eliminar a una persona del equipo | ¿Eliminar a {nombre} del equipo?                 | ¿Eliminar a {nome} do equipo?                 |
| Rechazar una solicitud de datos   | Rechazar la solicitud                            | Rexeitar a solicitude                         |
| Eliminar un evento                | Eliminar evento                                  | Eliminar evento                               |
| Revocar una clave API             | ¿Revocar «{nombre}»?                             | ¿Revogar «{nome}»?                            |
| Eliminar un anuncio               | Eliminar anuncio                                 | Eliminar anuncio                              |

## Revisión en tableta y móvil

Al revisar cada vista en 1024 px y 390 px se comprueba: colores y tipografías solo de `src/styles/tokens.css`, objetivos táctiles de 44 px o más, y los cuatro estados de esta guía. Cada desviación se apunta como tarea.
