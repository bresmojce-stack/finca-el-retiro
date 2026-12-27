# Finca El Retiro — guía para Claude

**Primero leer `MANUAL.md` (reglas de Brian para todas las apps, 2026-10-26): manda sobre esta guía si chocan.**

App web (PWA) de la finca El Retiro (Pradera, Valle del Cauca) de Brian Roberto Escobar Morales (C.C. 1.113.524.335).
Se habla siempre en español, claro y sin tecnicismos.

## Proyecto
- `index.html`: toda la app (JS sin frameworks). `sw.js`: modo sin conexión.
- En cada cambio de la app subir `CACHE_VERSION` en `sw.js` y la versión del `<title>` de `index.html` (hoy v13.7).
- Publicar: trabajar en la rama asignada, push, crear PR y hacer merge a `main` con el MCP de GitHub. Netlify publica `main` en https://finca-el-retiro.netlify.app
- `informes/`: informe del préstamo en PDF (ver abajo). `informes/salida/` no se sube (está en `.gitignore`).

## Funciona sin internet (desde v13.1)
- Todo cambio se guarda primero en el teléfono (`db.from(...)` en vez de `sb.from(...)` para escribir) y entra a la bandeja `finca_outbox_v2` (localStorage); `Sync` lo sube en orden cuando hay señal y luego baja todo (`refreshAll`). La copia de los datos está en IndexedDB (`finca-retiro`/`kv`/`cache`).
- Filas nuevas nacen con su id (UUID; en `ingresos` un número grande), y se suben con upsert que ignora repetidos: subir dos veces no duplica.
- Si el servidor rechaza un cambio, queda marcado (no se bota) y se ve tocando el estado de la nube en la barra de arriba (reintentar o descartar).
- Fotos y soportes se guardan en IndexedDB y se suben con la bandeja (`db.subirArchivo`). Los otros teléfonos se enteran por Supabase Realtime o cada minuto.
- **Nunca escribir con `sb.from(...).insert/update/delete` en la app**: usar `db.from(...)`.
- Bodega: entradas y salidas se mandan como suma/resta con `db.ajustarInventario` (función `inv_ajustar` en la base de datos), nunca como "quedan tantos", para que dos teléfonos sin señal no se pisen.
- Prueba de la sincronización: `node pruebas/sin_senal.mjs` (simula la base de datos; debe terminar en "TODO BIEN"). Correrla antes de publicar si se toca la sincronización o la bodega.

## Lotes
- «Terminar lote» (desde v13.4; v13.3 era solo cosecha): estado `terminado`, `lotes.fecha_fin` (día del cierre), `fin_motivo` (`cosecha` | `danado` = se dañó o se perdió | `otro`) y `fin_nota` (qué pasó; obligatoria si no es cosecha). Un lote terminado no cuenta días ni da avisos (ciclo, fumigación); sus días quedan fijos de la siembra al cierre (`diasLote`) y muestra el motivo. Se puede cambiar el motivo o reabrir (vuelve a producción y borra los campos de cierre). Por texto: «terminamos la cosecha del tomate» o «se nos dañó el frijol» (no si trae cantidad cosechada ni si habla de equipos).

## Base de datos (Supabase)
- Proyecto `sueramxzbibijuaamzbi`, URL `https://sueramxzbibijuaamzbi.supabase.co`, llave publicable `sb_publishable_z94UVtLm_UN4rJUuGMGS4w_FwTc79Fc`.
- Tablas principales: `compras` (gastos; `items` jsonb `[{c,u,d,v,r}]`, `numero_factura`, `proyecto_id`, `origen` manual|consumo, `categoria`), `inventario` (bodega), `jornales`, `proyectos`, `soportes`, `cosechas`, `tramites`.
- `tramites` (desde v13.7, pestaña «Trámites»): trámites y documentos de la finca (`tipo` tramite|documento, `estado` por_hacer|en_curso|hecho, `siguiente`, `enlace`). **La app no pide contraseña, la base se lee con la llave publicable y este repositorio es público: nunca guardar ahí cédula, RUT, claves ni datos personales; solo enlaces a Gmail o Drive.**
- Soportes: subir el archivo al bucket público `soportes` (POST `/storage/v1/object/soportes/<carpeta>/<ts>-<nombre>`) y crear la fila en `soportes` (url, ruta, nombre, tipo, descripcion, compra_id/jornal_id, proyecto_id si es del préstamo).
- El MCP `execute_sql` suele colgarse en borrados: usar la API REST (`DELETE /rest/v1/<tabla>?id=in.(...)`). Antes de borrar, guardar respaldo JSON de las filas.

## Reglas de cuentas (muy importante)
- **El préstamo del invernadero va aparte de la finca.** Préstamo = proyecto `20bf624c-f465-4156-afbc-f4b157067aaa` (Banco Agrario, crédito N° 725069400241371, FINAGRO inversión ordinaria; desembolso 19/05/2026 de $42.988.194). Solo lleva lo pagado para construir el invernadero y poner en marcha su primer cultivo (turba, bandejas).
- **Finca y cultivos** = `proyecto_id` nulo: insumos de bodega, jornales del campo, semillas (Tronus, Lesvos), fletes de cosecha.
- La bodega y sus consumos son siempre de la finca; nunca entran al préstamo.
- Toda plata enviada al Nequi 318 540 5823 (Andrés Felipe Escobar, hermano) es gasto de la finca: registrar como categoría `Por verificar`, concepto "Gasto por verificar · transferencia a Andrés Escobar (banco · concepto)". No duplicar si ya hay un gasto registrado por esa misma transferencia.
- Las transferencias entre cuentas propias (Bancolombia @brian335, Nequi 3137527038, Davivienda 2357, Falabella) no son gasto.
- Salidas de Davivienda sin destino conocido: por decisión del usuario quedan fuera (respaldo en el scratchpad de la sesión del 17/10/2026).

## Cómo registrar facturas
- **Memoria de facturas: `facturas/consecutivos.md`.** Ahí está cada factura que llegó al correo, su total y si está en la app. Al revisar el correo, empezar desde la fecha de la última revisión, comparar el total de cada factura con la suma de sus filas en la app y actualizar el archivo.
- Una factura = un gasto, con su lista de productos (`items`) y precio neto con IVA. En orden de fecha, sin partirla por rubros.
- Revisar duplicados antes (número de factura, valor y fecha). Compra anotada a mano con el mismo precio que una factura del mismo día, o un día antes o después = la misma compra; si no coincide con ninguna factura, es compra aparte en efectivo. Subir siempre el PDF o la foto como soporte.
- **Fechas claras:** cada pago va en su propio gasto con la fecha real del pago (abonos, adelanto y saldo, pagos por partes = un gasto por pago, "pago 1 de 3"…), cada uno con su comprobante. Nunca juntar en una fila pagos de fechas distintas. Si no se sabe la fecha, decirlo en el concepto ("fecha por confirmar") y preguntar.
- Facturas electrónicas de proveedores agrícolas (Agroinsumos Pradera, Cenagro, Cafioccidente, Agroindustrial JE, Agropinos, Hidroequipos, semillas…) casi siempre son de la finca o del invernadero; las de Éxito, Ktronix/Alkosto, Claro, Celsia, seguros, etc. son personales.
- **Regla de Brian (22/11/2026): las facturas personales NO van a la app**, salvo que sean de algo comprado para la finca. En una factura de tienda personal, mirar los productos: si alguno parece de la finca (herramienta, manguera, repuesto, etc.), preguntarle antes de cargarlo; si no, solo anotarla como personal en `facturas/consecutivos.md`.
- Lo que se reutiliza (bandejas de germinación, palas, mangueras, filtros) es equipo, no consumible: va a la bodega en `Equipos y Herramientas` (las bandejas, en `Herramientas Manuales`). Regla de Brian, 08/12/2026.
- Entrada a bodega: sumar en `inventario` (cantidad_actual, total_ingresado, precio_total, costo_unitario, ultimo_precio) y crear el gasto con el formato de la app: "Producto (cantidad UNIDAD)" o "Producto (reposición: cantidad UNIDAD)", categoría = la del inventario, con proveedor y número de factura.
- Lo del lote del invernadero que pague el préstamo va al proyecto; lo demás a la finca.

## Informe del préstamo (PDF tamaño carta)
- Generar: `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt node informes/generar_informe.mjs`
- Textos editables en `informes/prestamo_invernadero.json` (crédito, descripción de la obra, fotos, sección de cultivo; `incluir_consumos_de_bodega` debe quedar en `false`).
- El informe del préstamo lleva además el estado y los pagos del crédito (cuotas de la cuenta `Pago crédito`, saldos certificados en `estado_credito.saldos`) y la petición al banco por el sismo con su respuesta (`peticion_sismo`). Documentos que no son gastos van en `documentos_credito` (aviso de cuota, correo, petición, respuesta).
- Portada común de los dos informes: `informes/portada.mjs` (misma foto: `foto_portada` de `prestamo_invernadero.json`). El estado del crédito que certifica el banco va en `estado_credito` del JSON.
- Revisar el PDF por páginas (pdftoppm) antes de entregarlo: nada debe salirse de su casilla ni quedar hojas en blanco o casi vacías.
- Los anexos de los dos informes se acomodan con `informes/anexos.mjs`: llena cada hoja (comprobantes y tirillas lado a lado, facturas reducidas hasta 72 % para que quepan dos), quita los blancos internos y numera los anexos en el orden impreso.

## Informe del crédito de la siembra (PDF tamaño carta)
- Segundo crédito Banco Agrario N° 725069400241061 (FINAGRO siembra): capital $13.500.000, descuento $481.360, desembolsado $13.018.640 el 05/05/2026 en la misma cuenta *6101. No es un proyecto en la app: sus gastos son de la finca.
- Generar: `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt node informes/generar_informe_siembra.mjs` (datos en `informes/credito_siembra.json`).
- Contiene (decisión de Brian, 08/11/2026, opción 2): jornales de los cultivos (pagados en efectivo, sin soporte), semillas y plántulas de tomate con factura, y facturas completas de insumos en orden de fecha desde el desembolso hasta completar lo desembolsado. Lo demás que se pagó de más queda en el informe de la finca (recursos propios). Los envíos a Andrés no van.
- Escribe `informes/siembra_presentado.json` (ids presentados al banco); el informe de la finca marca esos gastos «Presentado al banco · crédito de la siembra». Subirlo al repo cada vez que se regenere.
- Los dos informes para el Banco Agrario son el del invernadero y el de la siembra.

## Informe de gastos de la finca (PDF tamaño carta)
- Generar: `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt node informes/generar_informe_finca.mjs`
- Con `--compras`: solo lo comprado para la finca (sin jornales, Por verificar, cuotas ni Lauro), con sus facturas.
- Toda la plata que ha salido de la finca (sin el préstamo), por mes y por cuenta, con lo que tiene y no tiene soporte; las facturas van como anexos.
- Cuentas especiales: `Gastos Lauro` (plata que ha salido para Lauro), `Pago crédito` (cuotas del préstamo; van en la finca, no en lo invertido del invernadero), `Por verificar`.
- `Pagos de créditos` (desde v13.6, sección propia en la pestaña Dinero): pagos de tarjetas y créditos que salen de la plata de la finca, por ejemplo la tarjeta de crédito de Diana Yela (decisión de Brian, 22/12/2026: el $1.000.000 enviado a Andrés el 19/12 va aquí, no en «Por verificar»). Es distinta de `Pago crédito` (cuotas del préstamo del Banco Agrario, que lee el informe del préstamo). No cuenta como «compra» en el informe `--compras`.

## Informe de producción de un lote (PDF tamaño carta)
- Generar: `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt node informes/generar_informe_produccion.mjs [lote] [palabra de las ventas]` (por defecto `tronus tomate`; para la cebolla: `sirius cebolla`).
- Lleva cosechas (kilos por fecha), ventas (ingresos), costos del lote y resultado. Los ingresos no dicen cuántos kilos cubren, así que el precio por kilo es un promedio.

## Pendientes conocidos
- Factura de la motobomba de Homecenter ($2.188.400, 24/05, pagada con tarjeta Falabella): hay que pedirla en Homecenter Palmira Unicentro.
- Extractos de Nequi de septiembre y octubre para revisar transferencias a Andrés.
- Verificar con Andrés en qué se gastó cada transferencia "Por verificar".
