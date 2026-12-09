# APAIT | Proyecto GEE  - Grupo D

**Huracán Otis en Acapulco (Guerrero, México), 25 de octubre de 2023**

Integrantes: ASIER RIOJA PERALES, CARLOS SÁNCHEZ HERRERO y FRANCO ALDAIR SOSA MARTÍNEZ

Pregunta: ¿qué superficie de vegetación quedó dañada por el huracán Otis en Acapulco y su entorno, y cómo se reparte por cobertura del suelo y en el espacio?

## Contenido del repositorio

| Ruta | Qué es |
| --- | --- |
| `src/huracan-otis-gee.js` | Script completo de Earth Engine (secciones 0 a 8) |
| `data/copernicus/EMSR703/AOI01/EMSR703_AOI01.zip` | Shapefile de Copernicus EMS, zona de ciudad y costa (asset de la sección 6.5) |
| `data/copernicus/EMSR703/AOI02/EMSR703_AOI02.zip` | Shapefile de Copernicus EMS, zona interior (asset de la sección 6.5) |

## Cómo reproducir los resultados

1. Abrid el [Code Editor de Earth Engine](https://code.earthengine.google.com/).
2. Pegad `src/huracan-otis-gee.js` en un script nuevo y pulsad **Run**. Es un único script; las secciones se ejecutan en este orden:

| Orden | Sección | Qué genera |
| --- | --- | --- |
| 1 | 0. Zona de estudio y parámetros | AOI (capa `0`) y parámetros |
| 2 | 1. Datos | Nº de imágenes PRE y POST, fechas y % de nubes, composites (capas `1a`–`1d`) |
| 3 | 2. Índices y diferencia | NDVI, NBR, dNDVI y dNBR (capas `2a`–`2f`) y sus estadísticos |
| 4 | 3. Umbral | Histograma de dNDVI, umbral de Otsu frente al de la bibliografía (capas `3a`–`3c`) |
| 5 | 4. Limpieza y máscaras | Moda 3x3, grupos < 1 ha, máscaras de agua y cobertura, mapa final (capas `4a`–`4i`) y gráfico por paso |
| 6 | 5. Superficies | Hectáreas totales, por clase de daño, por cobertura y por celda de 2 km (capas `5a`–`5d`) y 2 CSV |
| 7 | 6. Validación | Puntos fotointerpretados, matriz de confusión y métricas (capas `6a`–`6g`); comparación con Copernicus (`6h`, `6i`) |
| 8 | 7. Mejoras | Random Forest y comparación con el umbral (capas `7a`, `7b`) |
| 9 | 8. Resultado final | Mapa para presentar (capas `8a`–`8d`), leyenda, panel lateral y 4 exportaciones |

3. Para la sección 6.5 hacen falta los assets de Copernicus (ver [Assets propios](#assets-propios)). Sin ellos el resto del script funciona igual, pero las tres salidas de la 6.5 dan error en la consola (`Asset 'projects/TU_PROYECTO/assets/EMSR703_AOI01' does not exist`).

Las secciones siguen los scripts de clase: `sesion_2a.js` (índices), `sesion_2c.js` (umbral), `sesion_2d.js` (limpieza), `sesion_3_1.js` (superficies), `sesion_3_3.js` (validación) y `sesion_3_4.js` (resultado final).

## Datos

| Dato | Colección de Earth Engine | Uso |
| --- | --- | --- |
| Sentinel-2 L2A | `COPERNICUS/S2_SR_HARMONIZED` | Composites PRE y POST (B2, B3, B4, B8, B11, B12) |
| Cloud Score+ | `GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED` | Máscara de nubes y sombras (`cs_cdf` ≥ 0,60) |
| JRC Global Surface Water | `JRC/GSW1_4/GlobalSurfaceWater` | Agua permanente (ocurrencia > 80%) |
| ESA WorldCover 2021 | `ESA/WorldCover/v200` | Coberturas con vegetación (10, 20, 30, 40) y reparto del daño |
| Copernicus EMS EMSR703 | Assets propios | Referencia de daño en edificaciones (sección 6.5) |

Hay **12 imágenes PRE** (24/09/2023 – 24/10/2023) y **12 imágenes POST** (25/10/2023 – 25/11/2023) sobre el AOI. Cada composite es la mediana de las imágenes ya enmascaradas. Son 6 fechas en 2 teselas (T14QLD y T14QMD). Según el % de nubes de cada escena (consola, sección 1), antes del huracán el 8 y el 18 de octubre están cubiertos casi al 100%, así que el composite PRE sale sobre todo del 28 de septiembre y del 13 de octubre. Después del huracán, todas las fechas salvo el 28 de octubre tienen menos de un 30% de nubes.

## Parámetros

| Parámetro | Valor |
| --- | --- |
| AOI | Rectángulo [-99,98, 16,75, -99,72, 16,96] (Acapulco de Juárez y su entorno) |
| `PRE` / `POST` | 2023-09-24 a 2023-10-24 / 2023-10-25 a 2023-11-25 |
| Nubes | Cloud Score+, se descarta `cs_cdf` < 0,60 |
| `UMBRAL_BIBLIOGRAFIA` | 0.10 de dNDVI (Zupan et al., 2025) |
| `ESCALA` | 20 m (escala de B11 y B12) |
| `MIN_PIXELES` | 25 píxeles de 20 m = 1 ha (tamaño mínimo de un grupo dañado) |
| `EPSG` | EPSG:32614 (UTM 14N) para la malla y las exportaciones |
| `LIMITE_MODERADO` | 0.20 (dNDVI, límite entre daño leve y moderado; sección 5) |
| `LIMITE_FUERTE` | 0.35 (dNDVI, límite entre daño moderado y fuerte; sección 5) |
| Malla | Celdas de 2 km en EPSG:32614 (sección 5) |
| Random Forest | 100 árboles, 70% entrenamiento / 30% prueba (`randomColumn('azar', 7)`) |

## Resultados

Todas las cifras salen de la consola al ejecutar `src/huracan-otis-gee.js`.

### Secciones 2 a 4: índices, umbral y limpieza

| Sección | Resultado |
| --- | --- |
| 2 | dNDVI en el AOI: media 0,079, mínimo −0,95, máximo 1,31. dNBR: media −0,046, mínimo −1,65, máximo 0,89 |
| 3 | Umbral de Otsu: **−0,035**. Con él saldrían 48 166 ha dañadas; con el umbral de la bibliografía (0,10), 31 449 ha |
| 4 | Superficie tras cada paso: bruta 31 449 ha → moda 3x3 31 436 ha → sin grupos < 1 ha 30 948 ha → con máscaras de agua y vegetación **21 555 ha** |

Otsu da un umbral negativo, así que el mapa final usa el de la bibliografía (ver [Limitaciones](#limitaciones-y-posibles-fallos)). Las máscaras de agua y vegetación son el paso que más quita (unas 9 400 ha; la capa `4h` muestra qué se descarta).

### Sección 5: superficies

| Sección | Qué genera |
| --- | --- |
| 5 | Superficie de vegetación dañada: **21 526 ha** (consola, a 20 m) y efecto de la escala: 21 526 ha a 20 m, 21 540 ha a 60 m y 21 438 ha a 200 m |
| 5 | Hectáreas por clase de daño: Leve 6 354, Moderado 8 626, Fuerte 6 559 (consola, gráfico de barras, capa `5a`) |
| 5 | Hectáreas por cobertura WorldCover: Árboles 15 400, Matorral 2 289, Pastizal 2 893, Cultivos 957 (consola, gráfico de sectores, capa `5b`) |
| 5 | Hectáreas dañadas por celda de 2 km (capa `5c` e histograma de celdas): 180 celdas, 132 con algo de daño y 10 casi enteras dañadas (≥ 384 de 400 ha) |
| 8 | Mapa final: capas `8b` (clases de daño) y `8c` (perímetro, 2 469 polígonos), leyenda y panel lateral con título, sensor, fechas, cifra principal y gráfico |

La suma por clases y por coberturas (21 539 ha) difiere en 13 ha (0,06%) del total por la ponderación de los píxeles del borde del AOI. Lo mismo pasa entre la sección 4 (21 555 ha) y la 5 (21 526 ha): es el mismo mapa calculado de dos formas, y la cifra que se da como resultado es la de la sección 5, que es la que sale en el panel.

El área media de un píxel a 20 m sale 380,7 m² y no 400 m²: `reduceRegion` sin `crs` trabaja en grados, y a la latitud de Acapulco (≈ 17° N) el píxel es algo más estrecho. Por eso las superficies se calculan con `ee.Image.pixelArea()` y no contando píxeles.

Para obtener la figura final, en **Layers** se desactivan todas las capas salvo `8b` y `8c`.

### Sección 6: validación

70 puntos fotointerpretados sobre los composites PRE y POST (capas `6a` y `6b`, falso color NIR): 35 de vegetación dañada (ids 36–70) y 35 de no dañada (ids 1–35).

| Referencia / Mapa | No dañado | Dañado | Total |
| --- | --- | --- | --- |
| **No dañado** | 35 | 0 | 35 |
| **Dañado** | 7 | 28 | 35 |
| **Total** | 42 | 28 | 70 |

| Métrica | No dañado | Dañado |
| --- | --- | --- |
| Exactitud del productor (1 − omisión) | 1,00 | 0,80 |
| Exactitud del usuario (1 − comisión) | 0,83 | 1,00 |

**Exactitud global 0,90 | Kappa 0,80**

Análisis de errores:

- **Los 7 errores son omisiones** (ids 52, 53, 61, 62, 63, 67 y 70), todos en árboles o matorral. En 6 de ellos el dNDVI está entre −0,06 y 0,09, es decir, por debajo del umbral de 0,10: es daño leve (ramas o copas defoliadas) que el umbral no recoge. El id 70 tiene dNDVI 0,105, por encima del umbral, pero cae en una mancha que se elimina en la limpieza (moda 3x3 o grupo < 1 ha).
- **No hay comisiones**, pero hay que leerlo con cuidado: 4 de los 35 puntos no dañados no son vegetación (ids 23, 24 y 25 caen en urbano y el 30 en agua según WorldCover). Ahí el mapa vale 0 por la máscara, así que aciertan siempre. Sin esos 4 puntos la exactitud global sería 0,89 y el kappa 0,79, casi igual, pero la validación de la clase "no dañado" queda algo inflada.
- El id 18 está marcado como no dañado, pero cae en matorral con dNDVI 0,33. El mapa también lo da como no dañado porque la limpieza quita esa mancha, así que cuenta como acierto aunque la etiqueta es dudosa.

**6.5 Comparación con Copernicus EMSR703.** Se pasan a ráster las edificaciones `Damaged` y `Destroyed` de los dos productos de Copernicus y se cruzan con nuestro mapa (capa `6i`: azul solo Copernicus, rojo solo nuestro, morado ambos). La idea es comprobar que el daño en edificios y el daño en la vegetación quedan en zonas distintas, porque nuestro mapa quita el urbano. Para que funcione hay que subir los assets y cambiar `TU_PROYECTO` (ver [Assets propios](#assets-propios)); sin ellos, la superficie de Copernicus y las hectáreas por combinación salen con error.

### Sección 7: Random Forest

| Resultado | Valor |
| --- | --- |
| Puntos de entrenamiento / prueba | 51 / 19 (6 no dañados y 13 dañados en prueba) |
| Matriz en prueba (filas = referencia) | No dañado: 3 bien, 3 mal; Dañado: 1 mal, 12 bien |
| Exactitud global en prueba | 0,79 |
| Importancia de las variables | dNDVI 32,2 · NDVI_post 15,2 · B12 13,3 · NBR_post 11,2 · B4 11,0 · B11 10,4 · B2 9,3 · B8 9,0 · B3 7,7 |

El dNDVI es con diferencia la variable más importante, lo que respalda usarlo en el método de umbral. La capa `7b` muestra dónde coinciden y dónde no el umbral y el RF.

### Exportaciones

Se crean en la pestaña **Tasks** (pulsar **Run** en cada una) y se guardan en la carpeta `APAIT` de Google Drive, en EPSG:32614:

| Archivo | Formato | Sección |
| --- | --- | --- |
| `ha_por_clase_dano` | CSV | 5 |
| `ha_por_cobertura` | CSV | 5 |
| `clases_dano_otis` | GeoTIFF | 8 |
| `dNDVI_otis` | GeoTIFF | 8 |
| `perimetro_otis` | Shapefile | 8 |
| `composite_post_rgb_otis` | GeoTIFF (RGB) | 8 |

## Limitaciones y posibles fallos

Lo que sabemos que se puede mejorar del trabajo tal y como está:

- **Otsu sobre todo el AOI.** El histograma se calcula sobre todo el rectángulo, con mar, ciudad y píxeles sin vegetación, y por eso Otsu da −0,035, que no tiene sentido como umbral de daño (marcaría 48 166 ha). Habría que calcularlo solo sobre la vegetación (después de las máscaras de la sección 4). Por eso se usa el umbral de la bibliografía.
- **El umbral de la bibliografía no es de un huracán tropical.** El 0,10 de Zupan et al. (2025) se obtuvo para derribos por viento en bosque alpino (Eslovenia). Lo usamos porque es el único valor publicado que encontramos para daño por viento con Sentinel-2 y dNDVI, pero no está calibrado para Acapulco.
- **Puntos de validación.** Cuatro puntos "no dañados" caen en urbano o agua y aciertan siempre por la máscara; el id 18 tiene una etiqueta dudosa. Además, todos los puntos dañados están en la mitad norte del AOI (latitud > 16,908): no hay ninguno en la península ni junto a la costa, que es donde Otis entró con más fuerza. Y los puntos se fotointerpretan sobre las mismas imágenes Sentinel-2 que usa el mapa, así que no son del todo independientes.
- **Daño leve no detectado.** Las 7 omisiones tienen dNDVI por debajo de 0,10 o están en manchas pequeñas que quita la limpieza; el mapa infravalora el daño leve.
- **Cauces.** El cauce de un río al noreste de la ciudad sale como daño fuerte: la máscara de agua del JRC (> 80% del tiempo) no recoge ríos estrechos o que solo llevan agua en crecida, y el cambio en el cauce tras la riada se confunde con pérdida de vegetación.
- **Random Forest.** El RF no se enmascara con agua ni vegetación, así que clasifica también urbano y agua: en la capa `7b` marca como dañada buena parte de la laguna de Tres Palos y de la bahía. El conjunto de prueba es pequeño (19 puntos, solo 6 no dañados), y no se compara con el umbral sobre esos mismos puntos de prueba, así que el 0,79 del RF y el 0,90 del umbral no se pueden comparar directamente.
- **Copernicus EMSR703 no es una referencia de vegetación.** Marca daño en edificios y nuestro mapa excluye el urbano, así que sirve como contexto, no para calcular exactitudes. Además necesita los assets subidos para ejecutarse.
- **Resolución.** A 10–20 m no se ve el daño en edificios ni árboles sueltos dentro de la ciudad.
- **Nubes y fecha.** Aunque se usa Cloud Score+ y la mediana, después del huracán quedan zonas con pocas imágenes limpias. En noviembre el sol está más bajo que en septiembre, y las laderas en sombra salen más oscuras en el POST, lo que puede bajar el NDVI sin que haya daño.
- **WorldCover es de 2021.** Algún cambio de cobertura entre 2021 y 2023 no está reflejado en la máscara.
- **Detalles del código.** El comentario del principio de la sección 6 dice que no hay producto de referencia, pero después está la 6.5 con Copernicus; y la consola dice "puntos DIBUJADOS" aunque los puntos están escritos como coordenadas en el script.

## Assets propios

Los assets son los de la referencia de Copernicus EMS (activación **EMSR703**, huracán Otis en Acapulco). 
Se ha subido a Earth Engine la capa `builtUpA` de cada producto: bloques de edificaciones con el campo `damage_gra` (`Destroyed`, `Damaged` o `Possibly damaged`). 

| Asset | Contenido | Ruta |
| --- | --- | --- |
| EMSR703_AOI01 | Producto `EMSR703_AOI01_GRA_PRODUCT` v1, capa `builtUpA` (zona de ciudad y costa) | `data/copernicus/EMSR703/AOI01/EMSR703_AOI01.zip` |
| EMSR703_AOI02 | Producto `EMSR703_AOI02_GRA_PRODUCT` v2, capa `builtUpA` (zona interior) | `data/copernicus/EMSR703/AOI02/EMSR703_AOI02.zip` |

Estos bloques son de edificaciones y el mapa de vegetación excluye el urbano, así que se usan como contexto y para ilustrar el daño estructural frente al daño a la vegetación.

Para ejecutar la sección 6.5:

1. En el Code Editor, pestaña **Assets** → **New** → **Shape files**, y subid los archivos `.shp`, `.shx`, `.dbf` y `.prj` de cada zip (están dentro de una carpeta en el zip; si el zip entero no se acepta, descomprimidlo primero).
2. Llamad a los assets `EMSR703_AOI01` y `EMSR703_AOI02`.
3. En la sección 6.5 del script, cambiad `TU_PROYECTO` por el id de vuestro proyecto de Earth Engine en las dos rutas `projects/TU_PROYECTO/assets/...`.
4. Si otra persona va a ejecutar el script con vuestros assets, compartidlos (**Share** → *Anyone can read*).

## Fuentes

### NASA – Hurricane Otis (2023):

NASA Global Precipitation Measurement Mission (2023). *Hurricane Otis Strikes Acapulco, Mexico, as a Powerful Category 5 Storm* (25/10/2023). https://gpm.nasa.gov/applications/weather/news/hurricane-otis-strikes-acapulco-mexico-powerful-category-5-storm

### Associated Press – Evolución del huracán Otis (2023):

Associated Press (2023). *Tropical Storm Otis strengthens to hurricane ahead of expected landfall near Mexico's Acapulco* (24/10/2023). https://www.independent.co.uk/news/ap-mexico-acapulco-national-hurricane-center-mexico-city-b2435329.html


### Umbral de daño:

Zupan, M.; Oštir, K.; Potočnik Buhvald, A. (2025). *Windthrow Mapping with Sentinel-2 and PlanetScope in Triglav National Park: A Regional Case Study*. Remote Sensing, 17(21), 3568. https://doi.org/10.3390/rs17213568

### Producto de referencia:

Copernicus Emergency Management Service (Rapid Mapping), activación EMSR703, huracán Otis en Acapulco. https://mapping.emergency.copernicus.eu/activations/EMSR703/

### Imágenes satelitales:

Sentinel-2 nivel 2A (ESA, programa Copernicus), accedido desde Google Earth Engine (`COPERNICUS/S2_SR_HARMONIZED`).

### Máscara de nubes:

Cloud Score+ para Sentinel-2 (Google), en Earth Engine (`GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED`).

### Cobertura del suelo:

ESA WorldCover 10 m 2021 v200: Zanaga, D. et al. (2022). https://doi.org/10.5281/zenodo.7254221

### Masas de agua:

JRC Global Surface Water: Pekel, J.-F.; Cottam, A.; Gorelick, N.; Belward, A. S. (2016). *High-resolution mapping of global surface water and its long-term changes*. Nature, 540, 418–422. https://doi.org/10.1038/nature20584

### Código de referencia:

Scripts de clase de APAIT, adaptados a nuestro caso. https://github.com/upm-classes/APAIT_2026
