# APAIT | Proyecto GEE  - Grupo D
 
**Huracán Otis en Acapulco (Guerrero, México), 25 de octubre de 2023**
 
Integrantes: ASIER RIOJA PERALES, CARLOS SÁNCHEZ HERRERO y FRANCO ALDAIR SOSA MARTÍNEZ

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

## Parámetros

| Parámetro | Valor |
| --- | --- |
| `LIMITE_MODERADO` | 0.20 (dNDVI, límite entre daño leve y moderado; sección 5) |
| `LIMITE_FUERTE` | 0.35 (dNDVI, límite entre daño moderado y fuerte; sección 5) |
| Malla | Celdas de 2 km en EPSG:32614 (sección 5) |

## Resultados y exportaciones (secciones 5 y 8)

### Cifras y figuras

| Sección | Qué genera |
| --- | --- |
| 5 | Superficie de vegetación dañada: **21 526 ha** (consola, a 20 m) y efecto de la escala (20, 60 y 200 m) |
| 5 | Hectáreas por clase de daño: Leve 6 354, Moderado 8 626, Fuerte 6 559 (consola, gráfico de barras, capa `5a`) |
| 5 | Hectáreas por cobertura WorldCover: Árboles 15 400, Matorral 2 289, Pastizal 2 893, Cultivos 957 (consola, gráfico de sectores, capa `5b`) |
| 5 | Hectáreas dañadas por celda de 2 km (capa `5c` e histograma de celdas) |
| 8 | Mapa final: capas `8b` (clases de daño) y `8c` (perímetro), leyenda y panel lateral con título, sensor, fechas, cifra principal y gráfico |

La suma por clases y por coberturas (21 539 ha) difiere en 13 ha (0,06 %) del total por la ponderación de los píxeles del borde del AOI.

Para obtener la figura final, en **Layers** se desactivan todas las capas salvo `8b` y `8c`.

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

## Assets propios

Los assets son los de la referencia de Copernicus EMS (activación **EMSR703**, huracán Otis en Acapulco). 
Se ha subido a Earth Engine la capa `builtUpA` de cada producto: bloques de edificaciones con el campo `damage_gra` (`Destroyed`, `Damaged` o `Possibly damaged`). 

| Asset | Contenido | Ruta |
| --- | --- | --- |
| EMSR703_AOI01 | Producto `EMSR703_AOI01_GRA_PRODUCT` v1, capa `builtUpA` (zona de ciudad y costa) | `data/copernicus/EMSR703/AOI01/EMSR703_AOI01.zip` |
| EMSR703_AOI02 | Producto `EMSR703_AOI02_GRA_PRODUCT` v2, capa `builtUpA` (zona interior) | `data/copernicus/EMSR703/AOI02/EMSR703_AOI02.zip` |

Estos bloques son de edificaciones y el mapa de vegetación excluye el urbano, así que se usan como contexto y para ilustrar el daño estructural frente al daño a la vegetación.

## Fuentes
 
### Umbral de daño:
 
Zupan, M.; Oštir, K.; Potočnik Buhvald, A. (2025). *Windthrow Mapping with Sentinel-2 and PlanetScope in Triglav National Park: A Regional Case Study*. Remote Sensing, 17(21), 3568. https://doi.org/10.3390/rs17213568
 
### Producto de referencia:
 
Copernicus Emergency Management Service (Rapid Mapping), activación EMSR703, huracán Otis en Acapulco. https://mapping.emergency.copernicus.eu/activations/EMSR703/
 
### Código de referencia:
 
Scripts de clase de APAIT, adaptados a nuestro caso. https://github.com/upm-classes/APAIT_2026
