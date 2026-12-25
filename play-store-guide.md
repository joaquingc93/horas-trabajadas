# Guia para publicar la app en Google Play Store

## Objetivo

- Publicar la app en Google Play.
- Venderla como app de pago unico.
- Precio recomendado: `1,99 EUR`.

## Importante

- La app debe crearse en Play Console como `Paid` desde el inicio.
- Si la publicas como gratis, luego no podras convertirla en app de pago.
- Para Google Play debes subir un archivo `AAB`, no un `APK debug`.

## Que necesitas antes de publicar

- Cuenta de desarrollador en `Google Play Console`.
- Perfil de pagos configurado.
- Cuenta bancaria y datos fiscales.
- Nombre final de la app.
- `appId` definitivo.
- Icono `512x512`.
- Feature graphic `1024x500`.
- Capturas de pantalla.
- Politica de privacidad publica.
- Un `keystore` para firmar la app.
- Un `AAB` release firmado.

## Que debes revisar en tu proyecto antes de publicar

- Cambiar el identificador generico actual por uno real en `capacitor.config.ts`.
  - Ejemplo: `com.tumarca.horastrabajadas`
- Dejar el nombre comercial final de la app tambien en `capacitor.config.ts`.
- Confirmar que la version y build de Android esten listas para release.
- Probar en release:
  - registro de sesiones,
  - historial,
  - edicion y borrado,
  - exportacion PDF,
  - exportacion Excel,
  - compartir archivos.

## Precio

- Recomendacion: `1,99 EUR`
- Es un precio bueno para empezar:
  - accesible,
  - facil de probar,
  - razonable para una app de productividad simple.

## Orden exacto que debes seguir

## 1. Crear la cuenta

- Entra en `Google Play Console`.
- Paga la tasa unica de alta.
- Configura el perfil de pagos.
- Anade tu cuenta bancaria.
- Completa informacion fiscal.

## 2. Preparar la app

- Define nombre final.
- Define `appId` final.
- Prepara assets:
  - icono,
  - capturas,
  - feature graphic.
- Prepara una politica de privacidad publica.

## 3. Generar la version de publicacion

- Sincroniza Android:

```bash
npx cap sync android
```

- Abre `android/` en Android Studio.
- Genera el `keystore` si aun no lo tienes:
  - `Build > Generate Signed Bundle / APK`
  - `Android App Bundle`
  - `Create new...`
- Guarda muy bien:
  - archivo `.jks`,
  - alias,
  - contrasena del keystore,
  - contrasena del alias.
- Genera el `AAB` release firmado.

## 4. Crear la app en Play Console

- `Create app`
- Idioma principal
- Nombre de la app
- Tipo: `App`
- Distribucion: `Paid`

## 5. Completar la ficha de tienda

- Titulo
- Descripcion corta
- Descripcion larga
- Icono
- Feature graphic
- Capturas
- Categoria

## Textos exactos para Play Console

### Titulo

`Horas Trabajadas`

### Descripcion corta

`Registra jornadas, calcula horas e ingresos y exporta informes facilmente.`

### Descripcion larga

```text
Horas Trabajadas te ayuda a registrar tu jornada laboral de forma simple, rapida y clara.

Con la app puedes:

- Registrar hora de inicio y fin de cada jornada
- Asignar tarifa por hora
- Gestionar varios centros de trabajo
- Ver historial de jornadas
- Consultar horas totales e ingresos
- Exportar informes en PDF y Excel
- Trabajar con una interfaz clara y optimizada para movil

Pensada para trabajadores que necesitan llevar un control real de sus horas trabajadas y sus ingresos sin complicaciones.

Ideal para:
- empleados por horas
- personal de apoyo
- docentes
- profesionales con varios centros de trabajo
- cualquier persona que quiera controlar su tiempo laboral

La app guarda tus registros para que puedas consultar tu historial cuando lo necesites y generar reportes de forma rapida.
```

### Notas de version inicial

```text
Primera version publica.

Incluye:
- registro de jornadas laborales
- gestion de centros de trabajo
- historial de sesiones
- exportacion de reportes en PDF y Excel
- modo oscuro
```

## Politica de privacidad base

Usa este texto como base para publicarlo en una URL publica antes de subir la app a Play Console.

```text
Politica de privacidad de Horas Trabajadas

Ultima actualizacion: [FECHA]

Horas Trabajadas respeta la privacidad de los usuarios.

1. Datos recopilados
La aplicacion no recopila datos personales en servidores propios.
La informacion introducida por el usuario, como nombre, jornadas laborales, tarifas y centros de trabajo, se almacena localmente en el dispositivo del usuario.

2. Uso de la informacion
Los datos almacenados en la aplicacion se utilizan unicamente para el funcionamiento de la app, incluyendo el registro de jornadas, calculo de horas e ingresos, y generacion de reportes.

3. Comparticion de datos
La aplicacion no vende ni comparte datos personales con terceros.
Si el usuario decide exportar o compartir reportes mediante aplicaciones externas como correo electronico, Google Drive o Microsoft OneDrive, esa accion depende exclusivamente del usuario y de los servicios de terceros seleccionados.

4. Almacenamiento
La informacion se guarda localmente en el dispositivo del usuario. Si el usuario desinstala la aplicacion, los datos pueden perderse salvo que se hayan exportado previamente.

5. Seguridad
Se aplican medidas razonables para proteger la informacion almacenada localmente en la aplicacion, aunque ninguna medida es completamente infalible.

6. Menores
La aplicacion no esta dirigida especificamente a menores de edad.

7. Cambios en esta politica
Esta politica puede actualizarse en futuras versiones de la aplicacion. Cualquier cambio relevante se reflejara en esta misma pagina.

8. Contacto
Si tienes dudas sobre esta politica de privacidad, puedes contactar en:
[EMAIL DE SOPORTE]
```

## Checklist final de assets para Play Store

Antes de publicar, confirma que tienes preparado todo esto:

- icono de la app en `512x512`
- feature graphic en `1024x500`
- minimo 2 capturas reales de la app
- capturas de `Registro`, `Historial` y `Ajustes`
- nombre final de la app
- descripcion corta y larga revisadas
- notas de version listas
- politica de privacidad subida a una URL publica
- email de soporte definido
- `appId` definitivo configurado
- archivo `AAB` firmado
- `keystore` guardado y respaldado

## 6. Completar formularios obligatorios

- `App access`
- `Ads`
- `Content rating`
- `Target audience`
- `Privacy policy`
- `Data safety`

## 7. Configurar el precio

- En `Pricing`:
  - `Paid`
  - `1,99 EUR`

## 8. Subir la release

- En `Production` o `Testing`
- Crear nueva release
- Subir el `.aab`
- Anadir notas de version
- Enviar a revision

## 9. Publicar

- Cuando Google la apruebe, ya estara disponible para compra en Play Store.

## Sobre Data Safety

Si tu app:

- no usa backend,
- no usa anuncios,
- no usa analytics,
- no usa login,
- guarda todo localmente en el movil,

entonces normalmente la declaracion sera muy simple, cercana a:

- no recopila datos en servidores,
- no comparte datos con terceros,
- los datos permanecen en el dispositivo.

Pero debes revisarlo con cuidado dentro de Play Console.

## Sobre testing

- Si tu cuenta de Play es nueva, Google puede exigirte `Closed testing` antes de publicar.
- En algunos casos pide testers y un periodo minimo.
- Si te lo pide, no es un problema: primero haces testing y luego produccion.

## Sobre las actualizaciones de la app

- Las actualizaciones normales de la app deben conservar los datos locales del usuario.
- En esta app, los registros y preferencias se guardan localmente en el dispositivo.
- El sistema actual ya esta preparado para migrar storage sin borrar jornadas ni preferencias al actualizar.
- Para que esto se mantenga en produccion:
  - no cambies el `appId` una vez publicada la app,
  - no introduzcas reseteos globales de storage en futuras versiones,
  - usa migraciones no destructivas si cambias la estructura de datos.
- Si el usuario desinstala la app o borra sus datos manualmente, el almacenamiento local si se pierde.

## Errores que debes evitar

- Publicarla como gratis si quieres venderla.
- Subir un `APK` en vez del `AAB`.
- Perder el `keystore`.
- Cambiar el `appId` despues de publicada.
- Rellenar mal `Data safety`.

## Lo que haria en este caso

1. Cambiar `appId` y nombre final.
2. Generar `keystore`.
3. Generar `AAB` release.
4. Preparar politica de privacidad.
5. Crear la app en Play como `Paid`.
6. Poner precio `1,99 EUR`.
7. Subir la release.
8. Pasar revision o testing.
9. Publicar.

## Siguiente paso recomendado

- Primero dejar cerrados estos 4 elementos:
  1. nombre final de la app,
  2. `appId` final,
  3. email de soporte,
  4. politica de privacidad.
