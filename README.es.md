[English](README.md) | [日本語](README.ja.md) | [简体中文](README.zh.md) | [한국어](README.ko.md) | Español | [Français](README.fr.md)

<div align="center">

# Bilibili Downloader GUI

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/app-image(searched)_es.png">
  <img src="./public/app-image(searched)_es_light.png" alt="App Image">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/app-image(url)_es.png">
  <img src="./public/app-image(url)_es_light.png" alt="App Image (Fetch by URL)">
</picture>

<img src="./public/app-image(themes)_es.webp" alt="App Image (Theme Presets)">

<img src="./public/app-demo_en.webp" alt="App Demo">

[![Windows](https://img.shields.io/badge/Windows-Supported-0078D6?style=flat&logo=data:image/svg%2bxml;base64,PHN2ZyByb2xlPSJpbWciIHZpZXdCb3g9IjAgMCAyNCAyNCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU+V2luZG93cyAxMTwvdGl0bGU+PHBhdGggZmlsbD0iIzAwQTRFRiIgZD0iTTAsMEgxMS4zNzdWMTEuMzcySDBaTTEyLjYyMywwSDI0VjExLjM3MkgxMi42MjNaTTAsMTIuNjIzSDExLjM3N1YyNEgwWm0xMi42MjMsMEgyNFYyNEgxMi42MjMiLz48L3N2Zz4=)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Windows_x64-setup.exe)
[![macOS](https://img.shields.io/badge/macOS-Supported-000000?style=flat&logo=apple&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_macOS_arm64.dmg)
[![Linux](https://img.shields.io/badge/Linux-Community_Supported-FCC624?style=flat&logo=linux&logoColor=black)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Linux_x64.deb)
[![Downloads](https://img.shields.io/github/downloads/j4rviscmd/bilibili-downloader-gui/total?style=flat&color=blue&logo=github&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases)<br/>
[![Latest Release](https://img.shields.io/github/v/release/j4rviscmd/bilibili-downloader-gui?style=flat&color=green&label=Latest&logo=github&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest)
[![Last Commit](https://img.shields.io/github/last-commit/j4rviscmd/bilibili-downloader-gui/main?style=flat&color=1F6FEB&label=Last%20Update&logo=git&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/commits/main)
[![CI](https://img.shields.io/github/actions/workflow/status/j4rviscmd/bilibili-downloader-gui/ci.yml?style=flat&label=CI&color=brightgreen&logo=githubactions&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/actions/workflows/ci.yml)
[![CodeQL](https://img.shields.io/github/actions/workflow/status/j4rviscmd/bilibili-downloader-gui/codeql.yml?style=flat&label=CodeQL&color=brightgreen&logo=githubactions&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/actions/workflows/codeql.yml)
[![CodeRabbit](https://img.shields.io/badge/CodeRabbit-AI%20Code%20Review-FF5700?logo=coderabbit&logoColor=white)](https://coderabbit.ai)
[![OpenSSF Scorecard](https://img.shields.io/ossf-scorecard/github.com/j4rviscmd/bilibili-downloader-gui?style=flat&label=OpenSSF%20Scorecard)](https://scorecard.dev/viewer/?uri=github.com/j4rviscmd/bilibili-downloader-gui)
[![Codecov](https://img.shields.io/codecov/c/github/j4rviscmd/bilibili-downloader-gui?style=flat&label=Codecov&logo=codecov&logoColor=white)](https://codecov.io/gh/j4rviscmd/bilibili-downloader-gui)
[![License](https://img.shields.io/badge/License-MIT-018FF5?style=flat&logo=opensourceinitiative&logoColor=white)](LICENSE)

## Descargador de videos de Bilibili para Windows, macOS y Linux

Sin anuncios, sin seguimiento. 100% gratis.

**Sitio web:** [Descargador de vídeos de Bilibili](https://j4rviscmd.github.io/bilibili-downloader-gui/es/) · [Guías](https://j4rviscmd.github.io/bilibili-downloader-gui/es/guides/how-to-download/)

</div>

## Instalación

### Opción A: Instalador (recomendado)

| Plataforma                | Descarga                                                                                                                                                                     |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **macOS (Apple Silicon)** | [bilibili-downloader-gui_macOS_arm64.dmg](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_macOS_arm64.dmg)             |
| **macOS (Intel)**         | [bilibili-downloader-gui_macOS_x64.dmg](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_macOS_x64.dmg)                 |
| **Windows**               | [bilibili-downloader-gui_Windows_x64-setup.exe](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Windows_x64-setup.exe) |
| **Linux (deb)**           | [bilibili-downloader-gui_Linux_x64.deb](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Linux_x64.deb)                 |
| **Linux (AppImage)**      | [bilibili-downloader-gui_Linux_x64.AppImage](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Linux_x64.AppImage)       |

> [!NOTE]
> Las compilaciones de macOS usan firma de código con un certificado autofirmado (sin notarización de Apple). En el primer inicio, ve a **Configuración del Sistema > Privacidad y Seguridad** y haz clic en **Abrir de todos modos**. Alternativamente, ejecuta:
>
> ```bash
> xattr -dr com.apple.quarantine "/Applications/bilibili-downloader-gui.app"
> ```

> [!NOTE]
> A partir de v1.62.0, las compilaciones de Linux se crean en Ubuntu 24.04 y requieren glibc 2.39 o superior (Debian 13+, Ubuntu 24.04+). En distribuciones más antiguas como Ubuntu 22.04 o Debian 12, v1.62.0 y posteriores no se inician y muestran el error `GLIBC_2.39 not found`; no actualices en esos sistemas.

> [!NOTE]
> Linux cuenta con soporte de la comunidad: el mantenedor no dispone de un
> entorno Linux, por lo que las versiones se compilan mediante CI sin pruebas
> manuales. Si encuentras un error específico de Linux, investígalo, verifica
> la solución en tu máquina y abre una pull request.

El instalador de Windows ofrece un selector de idioma. En el primer inicio, elige el idioma predeterminado de la aplicación antes de que comience la configuración de FFmpeg; la selección inicial sigue el idioma de tu sistema/navegador. Puedes cambiarlo en Configuración.

### Opción B: ZIP portátil (solo Windows)

La página de releases también ofrece dos ediciones ZIP portátiles de Windows x64:

- `Windows_x64-light.zip`: descarga más pequeña; instala FFmpeg en el primer inicio.
- `Windows_x64-with-ffmpeg.zip`: incluye FFmpeg, su licencia y los avisos de compilación y código fuente upstream; la configuración de FFmpeg funciona sin descarga de red.

Extrae el ZIP completo antes de ejecutar el programa. Ambas ediciones requieren Microsoft Edge WebView2 Runtime y guardan los ajustes en el directorio de datos de aplicación habitual. El FFmpeg incluido se copia al directorio de biblioteca configurado y sigue disponible tras una actualización de la aplicación.

> [!WARNING]
> Las ediciones ZIP no se actualizan automáticamente. Consulta periódicamente la
> [página de releases](https://github.com/j4rviscmd/bilibili-downloader-gui/releases)
> y actualiza manualmente.

## Características

### Descarga

- **Descarga de video de alta calidad** - Elige cualquier calidad: 8K/4K/1080p/720p/HDR10/Dolby Vision
- **Soporte de Bangumi (anime y series)** - Descarga episodios de anime y series además de videos regulares
- **Guardado por lotes de videos multiparte** - Descarga automáticamente todas las partes de cursos, series, etc.
- **Descargas rápidas y estables** - Cambio automático de CDN con reintento automático ante errores de red
- **Cola de descargas** - Sigue buscando y añadiendo descargas mientras se ejecutan; la cola se procesa en la página de descargas con hasta 4 partes en paralelo y una barra de progreso inferior
- **Límite de velocidad** - Limita la tasa de transferencia de descarga; los cambios se aplican de inmediato a las descargas en curso
- **Incrustación de subtítulos** - Selección de subtítulos blandos/duros con soporte multiidioma y subtítulos con IA, además de un modo predeterminado configurable con prioridad de idioma para los subtítulos duros
- **Grabación de danmaku** - Graba el danmaku (comentarios flotantes) del video en el archivo guardado, seleccionable por parte con ajustes por lotes y predeterminados
- **Incrustación de metadatos** - Título, autor y portada escritos en los MP4 descargados para que los reproductores puedan mostrarlos, con interruptores por elemento
- **Audio de alta resolución** - Compatible con Dolby Atmos y Hi-Res Lossless

### Herramientas locales de MP4

- **Recortar** - Corta archivos MP4 locales por tiempo de inicio/fin (copia sin pérdida o recodificación)
- **Concatenar** - Fusiona varios archivos MP4 en uno (recodificación automática si los códecs no coinciden)
- **Extracción de audio** - Extrae audio de MP4 local a MP3/M4A con presets de bitrate
- **Generador de GIF / WebM** - Convierte un clip MP4 local en un GIF animado (256 colores) o un WebM silencioso con presets de ancho/FPS
- **Eliminación de logotipos y marcas de agua** - Borra logotipos de posición fija de videos MP4 locales dibujando uno o varios recuadros sobre un fotograma capturado (deshacer/rehacer; el video se recodifica)
- **Rotar** - Rota videos MP4 locales 90/180/270 grados (solo metadatos y rápido, o recodificación precisa)
- **Conversor de resolución** - Reduce videos MP4 locales a una altura preestablecida o personalizada (el ancho sigue la proporción; el video se recodifica y el audio se copia tal cual)

### Integración con Bilibili

- **Favoritos** - Explora y descarga videos de tus carpetas de favoritos de Bilibili, y añade o quita favoritos desde la propia app; selecciona varios y añádelos a la cola de descargas de una vez
- **Colecciones y series** - Pega un enlace de colección o serie para ver sus vídeos; elige vídeos completos o partes sueltas y añádelos a la cola con un único ajuste de calidad, subtítulos y carpeta
- **Subidas del creador** - Pega el enlace del espacio de un creador (`https://space.bilibili.com/{mid}`) para listar sus subidas, carga más páginas al desplazarte y añade los vídeos seleccionados a la cola de descargas
- **Historial de visualización** - Descarga videos directamente de tu historial de visualización de Bilibili; selecciona varios y añádelos a la cola de descargas de una vez
- **Búsqueda de videos** - Busca videos de Bilibili por palabra clave dentro de la app (sin iniciar sesión), afina con filtros de orden/duración/categoría y pasa directo a la configuración de descarga
- **Feed popular** - Explora el feed de videos populares y tus recomendaciones personalizadas "Para ti"
- **Exportación de subtítulos** - Guarda los subtítulos de un video como archivos SRT por idioma sin descargar el video; los subtítulos de IA requieren iniciar sesión en Bilibili
- **Vista previa en la app** - Reproduce videos desde las miniaturas de búsqueda para comprobar el contenido antes de descargar
- **Expansión automática de URL corta** - Los enlaces cortos de b23.tv se expanden automáticamente a la URL completa del video

### Facilidad de uso

- **Interfaz en 6 idiomas** - Inglés / Japonés / Francés / Español / Chino / Coreano
- **Configuración con un clic** - Instalación automática de FFmpeg con validación de funcionamiento, sin configuración manual
- **Actualización automática** - Actualizador integrado con verificación de versiones firmadas y notas de versión
- **Búsqueda y exportación de historial** - Exporta el historial de descargas a JSON/CSV
- **Temas** - Temas claro/oscuro, 44 presets de tema (incl. tweakcn), tamaño de fuente ajustable y selector de Google Fonts para la fuente de la interfaz
- **Posición de las notificaciones emergentes** - Elige dónde aparecen las notificaciones emergentes de la app (arriba/abajo × izquierda/centro/derecha); pruébalo con el botón de prueba en Configuración → Notificaciones
- **Notificaciones del sistema** - Recibe una notificación del sistema cuando las descargas terminan o fallan con la ventana sin foco; haz clic en la notificación para volver a traer la ventana (activable en Configuración → Notificaciones)
- **Página de inicio** - Elige qué página se abre al iniciar la aplicación
- **Visibilidad de páginas** - Oculta del panel lateral las páginas que no uses; las páginas ocultas nunca se montan, ahorrando memoria (las páginas principales de descarga permanecen fijas)
- **Cerrar a la bandeja** - Cerrar la ventana la oculta en la bandeja y mantiene las descargas en marcha; restaura desde el menú de la bandeja (activable en Configuración → General)

### Métodos de autenticación

- **Detección automática de cookies de Firefox** - Detecta las cookies de Firefox para descargas de alta calidad sin inicio de sesión manual
- **Inicio de sesión con código QR** - Escanea el código QR en la aplicación para iniciar sesión
- **Pegado manual de cookies** - Pega un encabezado `Cookie` copiado de las DevTools de tu navegador; se verifica y guarda igual que una sesión QR
  - Alterna entre Cookie, código QR y inicio de sesión manual en cualquier momento

### Privacidad y seguridad

- **Gestión segura de credenciales** - Las credenciales de inicio de sesión con código QR se cifran con AES-256-GCM y se almacenan localmente. La derivación de claves con Argon2id garantiza protección específica por máquina.
- **Almacenamiento solo local** - Los videos descargados se almacenan solo en tu PC
- **Sin seguimiento** - Utiliza las APIs de Bilibili, GitHub para actualizaciones y los hosts de distribución de FFmpeg para la configuración; sin telemetría

## Contribuir

Issues y PRs son bienvenidos.

Las traducciones también son apreciadas — consulta [CONTRIBUTING.md](./CONTRIBUTING.md) para configuración de desarrollo y guías.

## Agradecimientos

- El equipo y la comunidad de Tauri
- OSS como shadcn/ui, Radix UI, sonner

## Licencia

> [!WARNING]
> Esta aplicación está destinada a uso personal y educativo. Respeta los términos de servicio y las leyes de derechos de autor.<br/>
> No descargues ni redistribuyas contenido sin permiso de los titulares de derechos.<br/>
> Los autores no son responsables de ningún problema que pueda surgir del uso de este software.

MIT License — consulta [LICENSE](./LICENSE) para más detalles.
