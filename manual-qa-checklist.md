# Manual QA Checklist

## Objetivo

Validar manualmente los flujos que TestSprite no consigue comprobar de forma fiable en esta app Ionic/Angular, sobre todo por modales `ion-datetime` y confirmaciones en modales.

## Preparacion

- Abrir la app con datos locales disponibles.
- Tener al menos un centro activo en `Ajustes`.
- Si no existe, crear uno antes de empezar.
- Para las pruebas de Historial, crear al menos 2 jornadas en `Registro`.

## 1. Registro - Fin antes que inicio

### Pasos
- Ir a `Registro`.
- Seleccionar una `Fecha y Hora de Inicio`.
- Seleccionar una `Fecha y Hora de Fin` anterior a la de inicio.
- Introducir una tarifa valida.
- Pulsar `Guardar sesión`.

### Resultado esperado
- No se guarda la sesión.
- Aparece el mensaje: `La fecha y hora de salida debe ser posterior a la de entrada.`
- No aparece `Sesión guardada correctamente.`

## 2. Registro - Tarifa vacia

### Pasos
- Ir a `Registro`.
- Seleccionar inicio y fin validos.
- Vaciar el campo `Tarifa por hora`.

### Resultado esperado
- Se muestra la validación actual de la app.
- El texto esperado es: `La tarifa por hora debe ser numerica y positiva.`
- La sesión no se debe guardar.

## 3. Registro - Inicio y fin iguales

### Pasos
- Ir a `Registro`.
- Elegir una hora de inicio.
- Elegir exactamente la misma fecha y hora para el fin.
- Introducir una tarifa valida.
- Pulsar `Guardar sesión`.

### Resultado esperado
- No se guarda la sesión.
- Aparece el mensaje: `La fecha y hora de salida debe ser posterior a la de entrada.`

## 4. Historial - Editar jornada

### Pasos
- Ir a `Historial`.
- Pulsar el icono `Editar` de una jornada.
- Cambiar la tarifa o una fecha.
- Pulsar `Guardar cambios`.

### Resultado esperado
- Aparece `Sesión actualizada correctamente.`
- La card se actualiza.
- Los totales cambian si la duración o tarifa cambió.

## 5. Historial - Borrar jornada confirmando

### Pasos
- Ir a `Historial`.
- Pulsar el icono `Eliminar` de una jornada.
- En el modal, pulsar `Marcar confirmación`.
- Pulsar `Eliminar`.

### Resultado esperado
- Aparece `Sesión eliminada.`
- La jornada desaparece del listado.
- Los totales se recalculan.

## 6. Historial - Cancelar borrado

### Pasos
- Ir a `Historial`.
- Pulsar el icono `Eliminar` de una jornada.
- Pulsar `Cancelar`.

### Resultado esperado
- El modal se cierra.
- La jornada sigue visible.
- Los totales no cambian.

## 7. Historial - Filtro por fechas

### Pasos
- Ir a `Historial`.
- En `Desde`, elegir el dia actual de una jornada existente.
- En `Hasta`, elegir el mismo dia.

### Resultado esperado
- Se ve al menos una jornada del dia filtrado.
- `Total Horas` y `Ganancias` coinciden con el rango.

## 8. Historial - Filtro futuro vacio

### Pasos
- Ir a `Historial`.
- Elegir en `Desde` un dia futuro sin registros.

### Resultado esperado
- Aparece `No hay registros en el rango seleccionado.`
- El filtro `Desde` muestra la fecha elegida.

## 9. Ajustes - Eliminar centro y cancelar

### Pasos
- Ir a `Ajustes`.
- Crear un centro nuevo si hace falta.
- Pulsar el icono `Eliminar` del centro.
- En la confirmación inline, pulsar `No`.

### Resultado esperado
- El centro sigue apareciendo en la lista.
- No se elimina ninguna jornada asociada.

## 10. Ajustes - Centro activo requerido

### Pasos
- Dejar la app sin centro activo si es posible, o simular el caso de datos vacíos.
- Ir a `Registro`.

### Resultado esperado
- Aparece la advertencia de centro requerido.
- No se puede guardar una jornada hasta activar o crear un centro.

## Cierre rapido

Si estos 10 puntos pasan manualmente, la app queda mucho mejor validada que con los fallos actuales de TestSprite, porque cubren justo los flujos donde el runner está siendo inestable.
