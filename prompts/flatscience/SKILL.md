---
name: animacion-kurzgesagt
description: Crea Shorts verticales 9:16 de animación plana vectorial estilo Kurzgesagt (formas geométricas limpias, sombreado bicolor, paletas cósmicas y biológicas vibrantes, etiquetas animadas y audio sintetizado). 100% con Claude, Python (Pillow + numpy) y ffmpeg, sin herramientas de vídeo IA de pago.
---

# Shorts de animación plana estilo Kurzgesagt (vectorial 2D)

Es el estilo visual de los canales de divulgación y animación más grandes de YouTube (como Kurzgesagt, con más de 4.081 millones de visitas y una media de 10 millones por vídeo): ciencia, espacio, biología o paradojas explicadas con ilustración plana geométrica, contraste de colores vibrantes sobre fondo cósmico oscuro, sombreado partido en dos tonos y subtítulos grandes y claros.

Funciona en cualquier idioma, entra por los ojos en menos de un segundo y se genera 100% con Claude y Python, sin pagar herramientas externas de vídeo con IA.

## Qué tienes que hacer tú, Claude

1. Pide al usuario el tema que quiere explicar (o propón uno: qué pasa si caes en un agujero negro, cómo destruye tu sistema inmune un virus, qué ocurriría si la Tierra dejara de girar, cómo funciona una estrella de neutrones, por qué envejecemos).
2. Crea o adapta un JSON en `plantillas/` siguiendo `plantillas/agujero-negro.json` o `plantillas/sistema-inmune.json`:
   - `titulo`: pregunta o afirmación gancho arriba en dos líneas cortas.
   - `etiqueta_superior`: pill discreta de temática (ej. `ESPACIO · FÍSICA`, `BIOLOGÍA · CUERPO HUMANO`).
   - `escena`: `agujero_negro` o `sistema_inmune` (o añade tu propia función de dibujo plano geométrico en `scripts/render.py`).
   - `duracion`: segundos totales (18 a 30 s es el rango óptimo para retención y repeticiones en Shorts).
   - `fases`: lista de pasos con `inicio` (0.0 a 1.0), `subtitulo`, `destacada` (palabra clave en color acento) y `badge` (etiqueta corta en pantalla).
3. Ejecuta `bash scripts/comprobar.sh` para verificar Python, Pillow, numpy y ffmpeg.
4. Renderiza el Short final:
   ```bash
   python3 scripts/render.py plantillas/agujero-negro.json salida.mp4
   ```
   (Puedes añadir `--duracion 4` para hacer una prueba rápida de 4 segundos antes del render completo, o `--frame preview.jpg` para sacar una captura instantánea).
5. Entrega un MP4 vertical **1080×1920**, 30 fps, H.264 + AAC, listo para YouTube Shorts, Reels y TikTok, con ambiente espacial/sintetizado y transiciones sonoras suaves.

## Claves del estilo plano que disparan la retención

- **Sombreado partido en dos tonos:** en lugar de degradados sucios, divide planetas, células y personajes en una mitad iluminada y otra más oscura. Es la firma visual más reconocible de este estilo.
- **Paleta de alto contraste sobre azul noche:** fondo `#0b1026` con turquesa (`#38d9ff`), coral (`#ff4f79`), ámbar solar (`#ffb703`) y verde esmeralda (`#2ec4b6`).
- **Geometría redondeada sin contornos negros pesados:** círculos perfectos, cápsulas, anillos concéntricos y partículas flotantes que dan sensación de vida continua en cada fotograma.
- **Subtítulos cortos de 5 a 8 palabras** con una palabra clave resaltada en turquesa o ámbar en el tercio inferior.
