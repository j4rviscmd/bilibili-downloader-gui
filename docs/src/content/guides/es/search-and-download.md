---
title: Cómo buscar y descargar vídeos de Bilibili dentro de la app (sin URLs) — Guía {year}
description: "Olvídate del navegador: busca en bilibili desde Bilibili Downloader GUI, previsualiza los vídeos y descárgalos en un solo lugar. Cubre la búsqueda por palabra clave, el feed popular, el estante «Para ti», las vistas previas y el historial de búsqueda."
pubDate: 2026-10-08
updated: 2027-01-01
keywords:
  [
    "buscar en bilibili",
    "bilibili buscar descargar",
    "búsqueda en la app bilibili",
    "bilibili vídeos populares",
  ]
order: 6
---

Descargar un vídeo de bilibili solía significar saltar entre apps: encontrar el vídeo en el navegador, copiar la URL y pegarla en el descargador. La **búsqueda integrada** de Bilibili Downloader GUI elimina ese ir y venir — escribe una palabra clave, explora el catálogo, previsualiza y descarga sin salir de la app.

Esta guía recorre toda la búsqueda integrada: búsqueda por palabra clave, feed popular, el estante personalizado «Para ti», vistas previas de vídeo e historial de búsqueda, además de cuándo usarla frente al clásico flujo de pegar una URL. Para la instalación y lo básico, empieza por la [guía de descarga](/bilibili-downloader-gui/es/guides/how-to-download/).

## Qué puede hacer la búsqueda integrada

La búsqueda integrada consulta las mismas APIs de bilibili que el sitio web, directamente desde la app. Incluye tres funciones:

- **Búsqueda por palabra clave**: encuentra vídeos por título o creador, con sugerencias en vivo mientras escribes
- **Feed popular**: con el cuadro de búsqueda vacío, los vídeos en tendencia de todo bilibili (综合热门) se cargan en desplazamiento infinito
- **«Para ti»**: con sesión iniciada, el motor de recomendaciones real de bilibili elige vídeos para ti

Haz clic en la miniatura de una tarjeta de resultado para previsualizarla, así puedes enviar a la cola de descarga justo lo que quieres.

## Buscar por palabra clave

1. Abre la app y escribe una palabra clave (p. ej. «VOCALOID» o el nombre de un juego)
2. Aparecen sugerencias mientras escribes: haz clic en una o pulsa Enter tal cual
3. Los resultados se cargan en una lista que crece al hacer scroll (desplazamiento infinito)

Al hacer clic en una miniatura se abre una vista previa corta. Cuando des con un buen candidato, abre la tarjeta para pasar a la página «Obtener por URL», elige allí calidad y subtítulos y guarda. Los límites de calidad dependen de tu sesión y nivel de membresía; consulta la sección de calidad de la [guía de descarga](/bilibili-downloader-gui/es/guides/how-to-download/).

Los resultados por palabra clave no tienen atajos de selección. Para guardar por lotes, **Ctrl+A** y **Ctrl+Enter** funcionan en la página «Obtener por URL» y en la pantalla de listas: Ctrl+A alterna todas las partes en la página «Obtener por URL» y selecciona todos los vídeos en la pantalla de listas — incluidos los vídeos cuyas partes aún no se han cargado, así que Ctrl+Enter puede añadir a la cola más partes de las cargadas. Ctrl+Enter envía la selección entera a la cola de descargas.

## Seguir tendencias con el feed popular

Deja el cuadro vacío y la app muestra lo más popular de todo bilibili. Es la herramienta adecuada cuando no tienes un vídeo concreto en mente: «guardar lo que está de moda» o «encontrar algo bueno para esta noche».

El feed sigue cargando al hacer scroll y cada tarjeta se abre en «Obtener por URL», igual que los resultados por palabra clave.

## El estante «Para ti» con sesión iniciada

Inicia sesión con cualquier método de inicio de sesión y aparecerá una sección **Para ti** sobre el feed popular. Usa el mismo motor de recomendaciones que la página principal de bilibili web — personalización real basada en lo que ves — y muestra 12 vídeos en tarjetas más grandes de lo habitual.

Sin sesión o si falla la petición, la sección simplemente no aparece.

Un botón de refresco en el estante recarga las recomendaciones al momento, así que no se quedan desfasadas mientras permaneces en la página.

La configuración del inicio de sesión está en la sección correspondiente de la [guía de descarga](/bilibili-downloader-gui/es/guides/how-to-download/).

## Previsualizar antes de descargar

La mayor ventaja de la búsqueda integrada es **comprobar antes de guardar**:

- Haz clic en la miniatura de una tarjeta y el vídeo empieza a reproducirse en un diálogo de vista previa
- Los vídeos no disponibles o bloqueados por región muestran un aviso específico desde el principio
- ¿Pegas una URL? Al pulsar una miniatura de parte en la página del vídeo se abre la misma vista previa en un diálogo

Se acabó descargar algo que solo parecía bueno en la miniatura.

## Historial de búsqueda y cambio de palabras clave

Tus palabras clave se guardan como historial y se reflejan en la URL de la app, así que reabrir la URL (o compartir la pantalla) restaura el estado de búsqueda. Los resultados de varias palabras clave se apilan y se pueden alternar: volver a «aquella búsqueda anterior» cuesta un clic.

## ¿Búsqueda integrada o pegar la URL?

| Situación                                   | Mejor herramienta                                                                                      |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Ya tienes el vídeo abierto en el navegador  | Pegar la URL                                                                                           |
| Nada concreto en mente / quieres tendencias | Búsqueda integrada (feed popular)                                                                      |
| Conoces el tema                             | Búsqueda integrada (palabra clave)                                                                     |
| Descubrir según tus gustos                  | Búsqueda integrada (sesión + Para ti)                                                                  |
| Descargar una temporada de anime            | URL + descarga por lotes ([guía de anime](/bilibili-downloader-gui/es/guides/download-bangumi-batch/)) |

En cualquier caso, el procesamiento posterior (subtítulos, extracción a MP3, fusión) es idéntico.

## Preguntas frecuentes

### ¿Necesito iniciar sesión para buscar?

No. La búsqueda por palabra clave y el feed popular funcionan sin sesión. Solo el estante «Para ti» la requiere.

### Un resultado no se descarga

Puede estar bloqueado por región (solo China continental) o tu sesión haber caducado. Consulta la [página de preguntas frecuentes](/bilibili-downloader-gui/es/faq/) para ver cómo solucionarlo.

### ¿También puedo buscar anime?

De momento la búsqueda cubre vídeos subidos por usuarios (UGC). Para anime (bangumi) usa la descarga por lotes con URL.

## Resumen

La búsqueda integrada convierte «encontrarlo → comprobarlo → guardarlo» en un solo flujo dentro de Bilibili Downloader GUI:

- **Búsqueda por palabra clave** con sugerencias y desplazamiento infinito — sin copiar URLs
- El **feed popular** para lo que está de moda
- El estante **Para ti** con sesión iniciada
- **Vistas previas** para descargar solo lo que de verdad quieres

Instala la app con la [guía de descarga](/bilibili-downloader-gui/es/guides/how-to-download/) y escribe una palabra clave para empezar.
