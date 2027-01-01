---
title: Cómo descargar vídeos de Bilibili con subtítulos
description: Cómo guardar vídeos de Bilibili con subtítulos incrustados o grabados en el vídeo. Explica la diferencia entre subtítulos suaves y duros, los subtítulos de IA, y cómo exportar archivos de subtítulos independientes.
pubDate: 2026-10-07
updated: 2027-01-01
keywords:
  [
    "bilibili subtítulos descargar",
    "descargar bilibili con subtítulos",
    "bilibili subtítulos español",
  ]
order: 3
---

Los vídeos de Bilibili suelen llevar subtítulos en chino y otros idiomas, añadidos por los autores o la comunidad. Guardarlos junto al vídeo los mantiene disponibles sin conexión y permite usar las funciones de subtítulos de tu reproductor. Esta guía explica cómo guardar vídeos con subtítulos usando la app gratuita [Bilibili Downloader GUI](/bilibili-downloader-gui/es/).

## Subtítulos suaves frente a duros

El guardado de subtítulos tiene dos modos; [Bilibili Downloader GUI](/bilibili-downloader-gui/es/) admite ambos.

| Modo   | Cómo funciona                                                                                           | Ideal para                                                       |
| ------ | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Suaves | Se incrustan en el MP4 como pistas intercambiables; el reproductor puede activarlos y cambiar de idioma | Quien quiera cambiarlos después                                  |
| Duros  | Incrustados en el vídeo; siempre visibles en cualquier dispositivo                                      | Verlos en móviles, TVs o reproductores sin soporte de subtítulos |

Por supuesto, también puedes descargar sin subtítulos.

## Pasos (ajustes de subtítulos en la app)

1. Abre la app y pega la URL del vídeo de Bilibili
2. Junto con la calidad, elige el modo de subtítulos (suaves / duros / ninguno); con subtítulos duros, el idioma se decide por prioridad (ver abajo)
3. Inicia la descarga: el modo suave incrusta los idiomas de subtítulos seleccionados como pistas intercambiables, el modo duro graba el idioma elegido en el vídeo y el modo ninguno no añade subtítulos
4. El progreso se muestra en tiempo real

**Nota**: descargar subtítulos requiere sesión iniciada en Bilibili: valen la cookie de Firefox, el código QR y el pegado manual de cookies. Detalles de sesión en la [guía principal](/bilibili-downloader-gui/es/guides/how-to-download/).

### Configura un modo de subtítulos predeterminado, una sola vez

En Configuración → Descargas, «Modo de Subtítulos Predeterminado» preselecciona tu elección (ninguno / suaves / duros) para cada vídeo que cargues, de modo que la pantalla de descarga queda lista sin tocar nada. Con **Hard Sub** activo, la lista «Prioridad de Idiomas para Hard Sub» decide qué idioma se graba: se prueban tus idiomas en el orden que definas y se usa el primero disponible en la parte. Añadir «Todos los demás idiomas» a la lista cubre las partes sin ninguno de tus idiomas.

## Idiomas admitidos y subtítulos de IA

Los vídeos de Bilibili pueden llevar subtítulos de la comunidad en muchos idiomas. Cuanto más popular es el vídeo, más completa suele ser su cobertura de subtítulos.

También se admiten los **subtítulos generados por IA (CC)**: los subtítulos en chino creados por reconocimiento de voz se guardan e incrustan igual que los hechos por personas.

Los idiomas disponibles varían por vídeo. Al cargar un vídeo, la app lista los idiomas realmente disponibles.

## Cambiar de pista en tu reproductor y exportar archivos de subtítulos

Los subtítulos suaves van dentro del MP4, así que no hay ningún archivo aparte que gestionar: en VLC, mpv, MPC-HC y otros reproductores principales, usa el menú de pistas de subtítulos para cambiar de idioma o desactivarlos.

**En móviles y TVs** sin cambio de pista, elige subtítulos duros al descargar para garantizar que se vean.

**¿Necesitas archivos `.srt` independientes** (para traducirlos o editarlos, o para cargarlos a mano con la opción «Añadir pista de subtítulos» del reproductor)? Abre **Exportar subtítulos** en Herramientas, pega la URL del vídeo, marca las partes y los idiomas y guarda. Los archivos se nombran a partir del vídeo con el código de idioma añadido, así que colocados junto a un vídeo guardado con el mismo nombre se cargan automáticamente.

## Preguntas frecuentes

### No aparecen subtítulos para elegir

O el vídeo no tiene subtítulos, o no has iniciado sesión. Inicia sesión en Bilibili en la app y vuelve a intentarlo.

### ¿Puedo guardar subtítulos en español?

Sí, si el vídeo los tiene registrados. Si no, puede que solo existan los de IA (chino).

### ¿Suaves o duros?

Duros para móviles y TVs; suaves si quieres cambiar de idioma en reproductores de escritorio.

## Resumen

- Dos modos: suaves (pista incrustada) y duros (grabados en el vídeo)
- [Bilibili Downloader GUI](/bilibili-downloader-gui/es/) admite varios idiomas más subtítulos de IA, gratis
- La descarga de subtítulos requiere sesión iniciada

Si no necesitas subtítulos, consulta la [guía principal](/bilibili-downloader-gui/es/guides/how-to-download/). Para elegir herramienta, la [comparativa de descargadores](/bilibili-downloader-gui/es/guides/best-downloaders/).
