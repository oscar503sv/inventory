# Diseño del frontend

Decisiones de diseño aprobadas el 2026-12-14. Complementan el stack de [arquitectura.md](arquitectura.md) y los requisitos de [producto.md](producto.md). Estilo de referencia: SaaS operativo, sobrio y denso (espacios de trabajo claros, barra lateral discreta, bordes sutiles, tablas compactas y poco color intencional). Se toma el lenguaje visual, no la identidad de ninguna aplicación concreta.

## Principios

- Tareas diarias de inventario primero: tablas, filtros, formularios de movimientos y kardex. Poca decoración.
- Una superficie principal por pantalla; sin tarjetas anidadas ni métricas inventadas. Los KPI solo muestran datos reales de la API.
- Estados de carga, vacío, error y éxito en cada pantalla.
- Accesibilidad WCAG 2.2 AA: teclado completo, foco visible, etiquetas en todos los controles, estado nunca solo por color. Se verifica con herramientas antes de afirmar cumplimiento.

## Tecnología de estilos

- **Tailwind CSS + shadcn/ui** (Radix) como única estrategia de estilos; iconos Lucide. Sin mezclar CSS Modules ni styled-components.
- Tokens como variables CSS en `:root` y `.dark`, mapeadas a la configuración de Tailwind. Nada de colores, radios o espacios sueltos en componentes.
- Sin librería de animación: transiciones CSS con opacidad y `transform`, 120–280 ms, y `prefers-reduced-motion` las desactiva.

## Tokens iniciales (a validar contra contraste)

| Token | Claro | Oscuro |
|---|---|---|
| `--canvas` | `#fafafa` | `#09090b` |
| `--surface` | `#ffffff` | `#111113` |
| `--surface-muted` | `#f4f4f5` | `#18181b` |
| `--text` | `#18181b` | `#fafafa` |
| `--text-muted` | `#52525b` | `#a1a1aa` |
| `--border` | `#e4e4e7` | `#27272a` |
| `--accent` | `#2563eb` | `#3b82f6` |

Estados semánticos: éxito (verde), advertencia/stock bajo (ámbar), error (rojo) e información (azul), siempre con icono o texto además del color. Radios 6/10/14 px, ritmo de 8 px, tipografía Inter o la del sistema (13–15 px en tablas, 14–16 px general, títulos 20–28 px). El modo oscuro se verifica por separado, no es una inversión.

## Estructura de pantalla

- **Barra lateral** de 220–260 px, colapsable; en ≤768 px pasa a cajón. Secciones agrupadas (Operación, Catálogo, Administración) que aparecen solo si el usuario tiene el permiso efectivo; la ruta activa se indica con más que color.
- **Cabecera:** migas de pan, selector de bodega (limitado a las bodegas del usuario), selector de idioma, tema y menú de cuenta.
- **Contenido:** un contenedor principal con título, acciones primarias a la derecha y filtros visibles con su estado aplicado y botón de limpiar.
- **Tablas** con TanStack Table: columnas numéricas alineadas a la derecha, paginación de servidor con la API v2, desbordamiento horizontal con indicio visible en móvil, orden solo donde la API lo soporte.
- **Formularios** con React Hook Form y Zod, etiquetas siempre visibles, errores en línea con `aria-describedby`, envío deshabilitado mientras se procesa. Los movimientos envían `idempotencyKey` generada una vez por intento y reutilizada en los reintentos.
- **Diálogos y cajones** con título accesible, foco atrapado y restaurado, y cierre con Escape.

## Idioma (i18n)

- **Español por defecto, inglés disponible.** Selector en la cabecera; la preferencia se guarda en `localStorage` (no es un dato sensible) y, si no existe, se usa `es`.
- Librería: `i18next` + `react-i18next`, justificada por el requisito de dos idiomas con interpolación y plurales. Claves tipadas para que `typecheck` detecte las que faltan; archivos por feature (`features/<x>/locales/{es,en}.json`) y comunes en `shared/`.
- Ningún texto de interfaz va escrito directamente en componentes. Fechas, números y moneda con `Intl` según el idioma activo; las cantidades siguen la precisión `numeric(18,4)` de la API.
- Los mensajes de la API (ProblemDetails) están en inglés y no se muestran tal cual: se traducen por código de estado y tipo de error a mensajes comprensibles en el idioma activo, y el detalle técnico solo se registra en consola.
- `<html lang>` se actualiza al cambiar de idioma.

## Fuera de alcance por ahora

Aplicación móvil, panel de reportes (fase 2) y personalización de marca por empresa (fase 4).
