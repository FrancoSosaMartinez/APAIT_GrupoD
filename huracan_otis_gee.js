/*******************************************************************************
 * APAIT · Proyecto GEE · Grupo D
 * HURACÁN OTIS EN ACAPULCO (25 de octubre de 2023)
 *
 * Objetivo: ¿qué superficie de vegetación quedó dañada por el huracán Otis en
 * Acapulco y su entorno, y cómo se reparte por cobertura y distancia a la costa?
 ******************************************************************************/

// ===== 0. ZONA DE ESTUDIO Y PARÁMETROS ======================================

// Rectángulo [oeste, sur, este, norte] sobre la zona de estudio (Acapulco de Juárez y su entorno).
var aoi = ee.Geometry.Rectangle([-99.94, 16.78, -99.78, 16.92]);

// Fechas antes (PRE) y después (POST) del huracán
var PRE    = ['2023-09-24', '2023-10-24'];
var POST   = ['2023-10-25', '2023-11-25'];

// Tamaño de píxel (m) para superficies, histogramas y estadísticos (B11/B12 son de 20 m).
var ESCALA = 20;

// Proyección UTM 14N (en metros) de Acapulco, para exportar los mapas.
var EPSG   = 'EPSG:32614';

// Centra el mapa en el AOI (zoom 11).
Map.centerObject(aoi, 11);

// Dibuja el contorno del AOI en amarillo (línea de 2 px) como capa "0. AOI".
Map.addLayer(ee.Image().paint(aoi, 0, 2), {palette: ['yellow']}, '0. AOI');

// ===== 1. DATOS: COLECCIÓN, NUBES Y Nº DE IMÁGENES ===========================

// Sentinel-2 nivel 2A (reflectancia de superficie, ya corregida de atmósfera).
var S2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED');

// Cloud Score+: puntuación por píxel (0-1) de lo "limpio" que está (sin nube ni sombra).
var CS = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');

// Bandas que se usan: azul (B2), verde (B3), rojo (B4), NIR (B8), SWIR1 (B11) y SWIR2 (B12).
var BANDAS = ['B2', 'B3', 'B4', 'B8', 'B11', 'B12'];

// Imágenes Sentinel-2 que cubren el AOI entre las dos fechas [inicio, fin).
function coleccion(fechas) {
    return S2.filterBounds(aoi).filterDate(fechas[0], fechas[1]);
}

// Tabla con la fecha y el % de nubes de cada imagen de la ventana.
function resumen(fechas) {
    return coleccion(fechas).map(function (img) {
        return ee.Feature(null, {
            fecha: img.date().format('YYYY-MM-dd'),
            nubes_pct: img.get('CLOUDY_PIXEL_PERCENTAGE')
        });
    });
}

// Muestra en la consola cuántas imágenes hay en PRE y en POST.
print('1. Nº de imágenes PRE:',  coleccion(PRE).size());
print('1. Nº de imágenes POST:', coleccion(POST).size());

// Muestra en la consola la fecha y el % de nubes de cada imagen.
print('1. Fechas y % de nubes PRE:',  resumen(PRE));
print('1. Fechas y % de nubes POST:', resumen(POST));

// Pasa a reflectancia (0-1) y enmascara nubes y sombras (cs_cdf < 0,60 se descarta).
function mascaraS2(img) {
    return img.select(BANDAS).divide(10000)
        .updateMask(img.select('cs_cdf').gte(0.60))      // fuera nubes y sombras
        .set('system:time_start', img.get('system:time_start'));
}

// Imagen única de una ventana de fechas: añade Cloud Score+, enmascara cada imagen, toma la mediana píxel a píxel y recorta al AOI.
function compositeS2(fechas) {
    return coleccion(fechas)
        .linkCollection(CS, ['cs_cdf'])
        .map(mascaraS2)
        .median()
        .clip(aoi);
}

// Composites antes (PRE) y después (POST) del huracán.
var pre  = compositeS2(PRE);
var post = compositeS2(POST);

// Parámetros de visualización: color natural RGB (rojo, verde, azul) y falso color con SWIR (donde se distinguen mejor vegetación, suelo desnudo y agua).
var visRGB  = {bands: ['B4', 'B3', 'B2'], min: 0, max: 0.3};
var visSWIR = {bands: ['B12', 'B8', 'B4'], min: 0, max: 0.4};

// Añade los composites al mapa (las de SWIR quedan desactivadas por defecto).
Map.addLayer(pre,  visRGB,  '1a. Composite PRE (color natural)');
Map.addLayer(post, visRGB,  '1b. Composite POST (color natural)');
Map.addLayer(pre,  visSWIR, '1c. Composite PRE (SWIR)', false);
Map.addLayer(post, visSWIR, '1d. Composite POST (SWIR)', false);

// ===== 2. ÍNDICES Y DIFERENCIA (S2_1 / sesion_2a.js) =========================

// NDVI (Vigor de la vegetación) (NIR (B8), Rojo (B4)) y NBR (Cantidad de vegetación sana y humedad) (NIR (B8), SWIR2 (B12)).
function indices(img) {
    var ndvi = img.normalizedDifference(['B8', 'B4']).rename('NDVI');
    var nbr  = img.normalizedDifference(['B8', 'B12']).rename('NBR');
    return img.addBands([ndvi, nbr]);
}

// Composites PRE y POST con los índices añadidos.
var preI  = indices(pre);
var postI = indices(post);

// Muestra en la consola las bandas de la imagen POST (debe incluir NDVI y NBR).
print('2. Bandas tras calcular índices:', postI.bandNames());

// Parámetros de visualización:
// NDVI: marrón (suelo o agua) -> beige -> verde (vegetación densa)
var visNDVI = {bands: ['NDVI'], min: -0.2, max: 0.9, palette: ['8c510a', 'f6e8c3', '1b7837']};
// NBR: negro (suelo desnudo o seco) -> naranja -> blanco -> verde (vegetación densa y húmeda).
var visNBR  = {bands: ['NBR'],  min: -0.5, max: 0.8, palette: ['000000', 'e66101', 'ffffff', '1b7837']};

// Añade los índices al mapa.
Map.addLayer(preI,  visNDVI, '2a. NDVI pre');
Map.addLayer(postI, visNDVI, '2b. NDVI post');
Map.addLayer(preI,  visNBR,  '2c. NBR pre',  false);
Map.addLayer(postI, visNBR,  '2d. NBR post', false);

// Diferencia PRE - POST (positivo = la vegetación ha perdido vigor (daño))
var dNDVI = preI.select('NDVI').subtract(postI.select('NDVI')).rename('dNDVI');
var dNBR  = preI.select('NBR').subtract(postI.select('NBR')).rename('dNBR');

// Parámetros de visualización de la diferencia: verde = sin cambio, rojo y morado = mayor pérdida.
var visDif = {min: -0.2, max: 0.8, palette: ['1a9850', 'ffffbf', 'fdae61', 'd73027', '7b3294']};

// Añade las diferencias al mapa.
Map.addLayer(dNDVI, visDif, '2e. dNDVI (pre - post)');
Map.addLayer(dNBR,  visDif, '2f. dNBR (pre - post)', false);

// Estadísticos (media, mínimo y máximo) de dNDVI y dNBR en el AOI.
print('2. Estadísticos de dNDVI en el AOI:', dNDVI.reduceRegion({
    reducer: ee.Reducer.mean().combine(ee.Reducer.minMax(), '', true),
    geometry: aoi, scale: ESCALA, maxPixels: 1e10
}));
print('2. Estadísticos de dNBR en el AOI:', dNBR.reduceRegion({
    reducer: ee.Reducer.mean().combine(ee.Reducer.minMax(), '', true),
    geometry: aoi, scale: ESCALA, maxPixels: 1e10
}));

// ===== 3. UMBRAL (S2_3 / sesion_2c.js) =======================================
// TODO: histograma de dNDVI; umbral de la bibliografía; umbral de Otsu;
//       mapa de comparación y hectáreas con cada umbral.
//       Rúbrica: comparar con dos métodos y justificar con el histograma.
// TODO: clases de daño (las de USGS son de fuego; definir las propias a partir
//       del histograma o de percentiles) y leyenda.

// ===== 4. LIMPIEZA Y MÁSCARAS (S2_4a / sesion_2d.js) =========================
// TODO: filtro de moda 3x3; eliminar grupos < 1 ha (25 px a 20 m).
// TODO: máscaras auxiliares con parámetros explicados:
//       - agua permanente (JRC GSW) y mar
//       - cobertura WorldCover: quedarse con vegetación (10, 20, 30, 40)
//       - pendiente y sombreado del relieve (SRTM)
//       - posibles nubes y sombras residuales (limitación a comentar)
// Capa: 4. Dañado final

// ===== 5. SUPERFICIES (S3_1 / sesion_3_1.js) =================================
// TODO: hectáreas totales con pixelArea y tileScale.
// TODO: hectáreas por clase de daño.
// TODO: hectáreas por cobertura WorldCover.
// TODO: hectáreas por franja de distancia a la costa (o celdas de una malla).
// TODO: exportar tablas a CSV.

// ===== 6. VALIDACIÓN (S3_3 / sesion_3_3.js) ==================================
// TODO: dibujar 30-50 puntos por clase fotointerpretados sobre PRE y POST,
//       importaciones llamadas exactamente `puntosAfectado` y `puntosNoAfectado`.
// TODO: matriz de confusión, exactitud global, kappa, exactitud del productor
//       y del usuario, y análisis de errores.
// (No hay producto de referencia estándar para huracanes: solo puntos.)

// ===== 7. MEJORAS OPCIONALES ====================================
// TODO: Random Forest comparado con el umbral.
// TODO: análisis multitemporal adicional / Earth Engine App

// ===== 8. RESULTADO FINAL (S3_4 / sesion_3_4.js) =============================
// TODO: mapa limpio con leyenda, título, sensor y fechas; cifra principal con
//       desglose; exportación a GeoTIFF en EPSG:32614.
