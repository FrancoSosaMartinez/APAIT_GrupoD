# APAIT · Proyecto GEE · Grupo D

**Huracán Otis en Acapulco (Guerrero, México), 25 de octubre de 2023**

Integrantes: ASIER RIOJA PERALES, CARLOS SÁNCHEZ HERRERO y FRANCO ALDAIR SOSA MARTÍNEZ

## Cómo reproducir los resultados

1. Abrid el [Code Editor de Earth Engine](https://code.earthengine.google.com/).
2. Pegad cada script de `scripts/` en un script nuevo y pulsad **Run**, en este orden:

| Orden | Script | Qué genera |
| --- | --- | --- |
| 1 |  | |
| 2 |  | |

## Parámetros

| Parámetro | Valor |
| --- | --- |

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