# Design System: App horas trabajadas
**Project ID:** `projects/14287847558911668955`

## 1. Visual Theme & Atmosphere
Interfaz mobile oscura, compacta y enfocada en productividad. El estilo combina superficies grafito con acentos neon frios para resaltar acciones primarias. La lectura prioriza claridad de flujo sobre decoracion, con jerarquia fuerte en titulos de seccion y controles tactiles grandes.

## 2. Color Palette & Roles
- **Grafito Profundo (`#121212`)**: fondo principal de pantallas.
- **Carbon Suave (`#1E1E1E`)**: contenedores/card de primer nivel.
- **Antracita de Campo (`#2D2D2D`)**: inputs y controles interactivos en reposo.
- **Borde Tenue (`#404040`)**: delineado de campos y separadores.
- **Violeta Neon (`#A855F7`)**: CTA principal, estados activos e iconografia destacada.
- **Violeta Glow (`rgba(168, 85, 247, 0.4)`)**: borde luminoso y estados de enfoque.
- **Texto Primario (`#FFFFFF`)**: titulos y contenido clave.
- **Texto Secundario (`#D1D5DB`)**: etiquetas y ayuda contextual.
- **Texto Inactivo (`#6B7280`)**: navegacion no activa y metadatos.
- **Peligro Controlado (`#DC2626`)**: acciones destructivas (eliminar).

## 3. Typography Rules
- Familia principal: **Inter**.
- Titulos de pantalla: semibold/bold, tracking ligeramente abierto.
- Etiquetas de formulario: small/medium, alto contraste.
- Texto operativo: regular/medium con line-height contenido para listas y formularios.

## 4. Component Stylings
- **Buttons:** bordes suavemente redondeados (8-10px), alto minimo tactil (34-44px), primario en violeta neon; destructivo en rojo semantico.
- **Cards/Containers:** esquinas generosas (16-24px), fondo carbon, capas por bordes luminosos y sombra suave.
- **Inputs/Forms:** fondos antracita, borde gris tenue, foco con halo violeta.
- **Status/Feedback:** avisos en bloques compactos, mensaje directo y accionable.
- **Bottom Nav:** fija, icono + label, activo con glow violeta.

## 5. Layout Principles
- Estructura vertical en bloques con respiracion consistente (8/12/16/24).
- Header centrado y estable; contenido en tarjetas por seccion.
- Una tarea por bloque visual para reducir carga cognitiva.
- Priorizacion de estado de sistema en la parte alta (por ejemplo: centro activo o ausencia de centro).

## 6. Design System Notes for Stitch Generation
- Platform: Mobile-first (390x844 aprox), dark UI.
- Theme: Productividad, foco operativo, minimalismo funcional.
- Background: `#121212`; surfaces: `#1E1E1E`; controls: `#2D2D2D`.
- Primary accent: `#A855F7` para CTA, tabs activas y foco.
- Danger accent: `#DC2626` para eliminacion.
- Roundness: suave-media, evitando esquinas duras.
- Motion: transiciones cortas y claras (no decorativas).
- Accessibility: contraste AA, labels visibles, estados disabled/active diferenciados.
