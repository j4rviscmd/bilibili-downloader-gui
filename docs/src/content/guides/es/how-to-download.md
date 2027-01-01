---
title: Cómo descargar vídeos de Bilibili [Actualizado {year}] — Gratis y fácil
description: Guía completa para descargar y guardar vídeos de Bilibili en {year}. Cubre paso a paso la app gratuita y de código abierto Bilibili Downloader GUI, cómo la calidad (480p–8K) depende del inicio de sesión, guardar con subtítulos, herramientas online frente a apps de escritorio, y soluciones a errores comunes.
pubDate: 2026-10-07
updated: 2027-01-01
keywords:
  [
    "descargar bilibili",
    "descargar vídeos de bilibili",
    "downloader bilibili {year}",
  ]
order: 1
---

Bilibili es una de las mayores plataformas de vídeo de China, con anime, música, gaming, cursos y mucho más. Sin embargo, apenas ofrece a los usuarios la posibilidad de guardar vídeos para verlos sin conexión. Si quieres conservar tus favoritos o verlos sin una conexión estable, necesitas un descargador.

Esta guía repasa las formas de descargar y guardar vídeos de Bilibili en tres enfoques: apps de escritorio gratuitas, herramientas online y apps móviles. Todo explicado paso a paso para principiantes.

## ¿Qué es Bilibili?

Fundada en 2009, Bilibili es una plataforma china de vídeo conocida por sus comentarios danmu que se desplazan por la pantalla. Su contenido central incluye anime, bangumi (anime y series con licencia oficial), gaming, música y vídeos educativos. Para quienes están fuera de China, Bilibili suele ser la única fuente de ciertos animes y música VOCALOID.

El contenido se divide en tres grandes tipos:

- **Vídeos de usuarios (UGC)**: subidos por usuarios normales
- **Bangumi**: anime y series con licencia oficial, organizados por episodios
- **Cursos**: contenido de pago o gratuito dividido en varias partes

Bilibili Downloader GUI cubre los vídeos de usuarios, el bangumi y los cursos gratuitos subidos como vídeos normales de varias partes; los enlaces de la plataforma de cursos (`/cheese/...`) no son compatibles. Ten en cuenta que parte del contenido está bloqueado por región (solo China continental) y no se puede acceder desde el extranjero.

## Antes de descargar: derechos de autor y términos del servicio

Descargar solo es aceptable para **uso personal**. Respeta los términos de Bilibili y la ley de derechos de autor, y evita:

- Re-subir o redistribuir vídeos sin permiso del titular de los derechos
- Compartir contenido de pago guardado con terceros
- Cualquier uso comercial de los vídeos guardados

Todo lo que se explica aquí asume un guardado offline exclusivamente para tu propio visionado.

## Método 1: la app gratuita «Bilibili Downloader GUI» (recomendado)

El primer método es **Bilibili Downloader GUI**, una app de escritorio gratuita y de código abierto desarrollada por el autor de este artículo. Funciona en Windows, macOS y Linux (con soporte de la comunidad), sin anuncios y sin registro. El código fuente está íntegramente publicado en GitHub.

Por qué la recomendamos:

- Totalmente gratuita (sin anuncios, sin registro)
- Descargas de hasta 8K (según el nivel de membresía)
- Subtítulos integrados en varios idiomas
- Selección de episodios y descarga por lotes de bangumi
- Extracción a MP3/M4A de los vídeos guardados (Herramientas → Audio)
- Una cola de descargas que sigue avanzando mientras navegas, con varias partes a la vez

### Instalación (Windows / macOS / Linux)

1. Descarga el instalador de tu sistema desde la [sección de descargas del sitio oficial](/bilibili-downloader-gui/es/#download)
2. En Windows ejecuta el instalador; en macOS abre el dmg y arrastra la app a Aplicaciones
3. En Linux, instala el paquete `.deb` o ejecuta el AppImage (requiere glibc 2.39+ — Debian 13+, Ubuntu 24.04+)
4. Si el sistema muestra un aviso de seguridad en el primer arranque, permítelo y abre la app

### Pasos básicos: pega la URL y descarga

1. Abre la página del vídeo en el navegador y copia la URL de la barra de direcciones
2. Pega la URL en la app; aparece la información del vídeo (título, calidades, episodios)
3. Elige la calidad deseada y empieza la descarga
4. El archivo terminado va a la carpeta configurada en los ajustes (Descargas por defecto)

Vídeo y audio se combinan automáticamente: no hacen falta pasos extra.

¿Prefieres saltarte el navegador? La app también tiene búsqueda integrada: consulta [buscar y descargar dentro de la app](/bilibili-downloader-gui/es/guides/search-and-download/).

### La cola de descargas: sigue avanzando mientras navegas

Las descargas iniciadas corren en una cola en la página de descargas, así que puedes seguir buscando y añadiendo vídeos mientras terminan. Varias partes se descargan a la vez: cuántas lo controla el ajuste «Descargas simultáneas» (Configuración → Descargas, 1–4 partes, 2 por defecto). Subirlo acaba antes con los lotes, pero más conexiones en paralelo pueden activar el límite de bilibili; si las descargas se vuelven inestables, bájalo. Dentro de cada parte, los segmentos también se descargan en paralelo — cuántos lo ajusta «Paralelismo de Descarga de Segmentos» (1/2/4/6/8, 8 por defecto); si la limitación del CDN de bilibili desestabiliza las velocidades, redúcelo.

### Elegir calidad (480p–8K y el papel del inicio de sesión)

La calidad disponible depende del estado de sesión en Bilibili y del nivel de membresía:

| Estado                 | Calidad disponible                                          |
| ---------------------- | ----------------------------------------------------------- |
| Sin sesión             | 360p–480p                                                   |
| Con sesión             | hasta 1080p                                                 |
| Gran miembro (de pago) | 1080p alto bitrate, 1080p60fps, 4K, HDR10, Dolby Vision, 8K |

Inicia sesión en tu cuenta de Bilibili dentro de la app si buscas alta calidad.

### Guardar vídeos con subtítulos

Los subtítulos se pueden guardar como suaves (incrustados en el MP4 como pistas intercambiables) o duros (grabados en el vídeo). También se procesan los subtítulos generados por IA. Consulta la [guía de descarga de subtítulos](/bilibili-downloader-gui/es/guides/download-with-subtitles/) para más detalles.

Nota: descargar subtítulos requiere iniciar sesión en Bilibili (vale cualquier método de inicio de sesión).

### Cómo iniciar sesión (cookie de Firefox / código QR / pegado manual de cookies)

La app admite tres métodos:

- **Detección automática de cookies de Firefox**: inicia sesión en Bilibili en Firefox una vez y no harás nada más
- **Inicio de sesión por código QR**: escanea el código que muestra la app con la app móvil de Bilibili
- **Pegado manual de cookies**: copia la cabecera `Cookie` desde las DevTools de tu navegador y pégala en la app; se verifica y se guarda como una sesión QR

Puedes alternar entre los métodos en cualquier momento.

### Descargar anime por lotes (bangumi)

En el bangumi puedes elegir exactamente los episodios que quieres y descargarlos en lote. Los cursos gratuitos subidos como vídeos normales de varias partes funcionan igual; los enlaces de la plataforma de cursos (`/cheese/...`) no son compatibles. Ver la [guía de descarga por lotes de bangumi](/bilibili-downloader-gui/es/guides/download-bangumi-batch/).

Las colecciones (合集) y las series (系列) funcionan igual: pega el enlace y se abre una pantalla por lotes donde eliges vídeos completos o partes sueltas con un único ajuste de calidad, subtítulos y carpeta. En las páginas de favoritos y de historial de visualización, selecciona varios vídeos (Ctrl+A / Cmd+A selecciona solo los vídeos cargados; desplázate antes para cargar el resto) y añádelos a la cola de descarga de una vez. Por defecto, los vídeos de una colección o serie se guardan en una subcarpeta con su nombre.

## Método 2: usar una herramienta online (Herramienta A–B)

Si no puedes instalar software, existen herramientas online (las llamaremos Herramienta A y Herramienta B) donde pegas una URL en el navegador y obtienes el vídeo. Cómodas, pero con contrapartidas reales:

- Los planes gratuitos suelen limitar la calidad (a menudo 720p o menos)
- Las páginas traen anuncios y botones de descarga falsos
- Envías la URL del vídeo a un servidor de terceros: algo a valorar en privacidad
- Prácticamente no admiten descarga por lotes ni subtítulos incrustados

Sirven para guardados puntuales de baja calidad. Para algo continuo, una app de escritorio es mucho más cómoda. Comparativa completa en la [guía de comparación de descargadores](/bilibili-downloader-gui/es/guides/best-downloaders/).

## Método 3: guardar con apps móviles

En iPhone/Android, la app oficial de Bilibili permite descargar parte del contenido, pero con alcance limitado y reproducción solo dentro de la app. Los descargadores móviles de terceros existen, pero las tiendas los retiran con frecuencia, así que no son una opción estable.

Si tienes PC, descargar en el escritorio y pasar el archivo al móvil es el camino más fiable.

## Solución de problemas

La mayoría de fallos se debe a una de estas causas:

1. **Bloqueo regional**: contenido exclusivo de China continental; no se puede obtener
2. **URL incorrecta**: comprueba que pegaste la URL de una página de vídeo, bangumi, colección o serie; la URL de inicio o de otro sitio no se puede resolver
3. **Sesión caducada**: si faltan calidades altas o falla el bangumi, vuelve a iniciar sesión
4. **Errores de red**: la app reintenta sola; si persiste, espera y prueba de nuevo

Si nada funciona, repórtalo en las Issues del repositorio de GitHub.

## Preguntas frecuentes

### ¿Funciona en iPhone/Android?

No. Bilibili Downloader GUI es una app de escritorio para Windows, macOS y Linux (con soporte de la comunidad). Puedes pasar los vídeos guardados del PC al móvil.

### ¿Es segura? ¿Tiene virus?

Sí. Es de código abierto, el código está publicado en GitHub y cualquiera puede auditarlo. Sin anuncios.

### ¿Puedo guardar solo el audio en MP3?

Sí. Descarga el vídeo y luego extrae la pista de audio a MP3 o M4A con la herramienta Audio de Herramientas. Ver la [guía de guardado en MP3](/bilibili-downloader-gui/es/guides/download-mp3-audio/).

## Resumen

- **Apps de escritorio** (Bilibili Downloader GUI): la opción principal para alta calidad, subtítulos y lotes
- **Herramientas online**: sin instalación, pero muy limitadas
- **Apps móviles**: cómodas pero inestables

Si quieres gratis + alta calidad + subtítulos + lotes en un solo paquete, el [Bilibili Downloader GUI](/bilibili-downloader-gui/es/) de código abierto es el primer candidato. Para comparar opciones, lee [Los mejores descargadores de Bilibili](/bilibili-downloader-gui/es/guides/best-downloaders/), y consulta las [preguntas frecuentes](/bilibili-downloader-gui/es/faq/) para otras dudas.
