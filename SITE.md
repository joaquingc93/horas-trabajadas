# App horas trabajadas - Stitch Roadmap

## 1. Vision
Mejorar la UX mobile de la app para que el flujo de registro sea claro, seguro y guiado por estados del dominio (especialmente centros de trabajo).

## 2. Stitch Project
- Project: `App horas trabajadas`
- ID: `projects/14287847558911668955`

## 3. Current Focus
- Refactor visual de `Ajustes` con gestion de centros.
- Estado sin centro por defecto.
- Modal preventivo en `Registro` cuando no existe centro activo.

## 4. Sitemap
- [x] Registro
- [x] Historial
- [x] Ajustes (legacy)
- [x] Ajustes (refactor centros) - `19f2f27ec93c401f8110caaa8158d867`
- [x] Ajustes (refactor centros alternativa) - `a5e0b7e7803845fe9d7b1357d504119e`
- [x] Modal de centro requerido (registro) - `6b12520d72654184b4a6f78051c3b389`
- [x] Modal de centro requerido alternativa - `43df092d2ba7442d8260a6273fe624ed`

## 5. Roadmap
1. Integrar en Angular la variante elegida de Ajustes.
2. Integrar en Angular la variante elegida de modal en Registro.
3. Prueba de usabilidad con flujo sin centros + alta de primer centro.
