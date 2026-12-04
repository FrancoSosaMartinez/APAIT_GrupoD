/*******************************************************************************
 * APAIT · Proyecto GEE · Grupo D
 * HURACÁN OTIS EN ACAPULCO (25 de octubre de 2023)
 *
 * Objetivo: ¿qué superficie de vegetación quedó dañada por el huracán Otis en
 * Acapulco y su entorno, y cómo se reparte por cobertura y distancia a la costa?
 ******************************************************************************/

// ===== 0. ZONA DE ESTUDIO Y PARÁMETROS ======================================

// Rectángulo [oeste, sur, este, norte] sobre la zona de estudio (Acapulco de Juárez y su entorno).
var aoi = ee.Geometry.Rectangle([-99.98, 16.75, -99.72, 16.96]);

// Fechas antes (PRE) y después (POST) del huracán
var PRE    = ['2023-09-24', '2023-10-24'];
var POST   = ['2023-10-25', '2023-11-25'];

// Umbral de la bibliografía: dNDVI mayor que este valor = dañado.
// 0.10: umbral óptimo de dNDVI con Sentinel-2 para detectar daño por viento (windthrow) en el Parque Nacional de Triglav (Remote Sensing, 2025, doi:10.3390/rs17213568).
var UMBRAL_BIBLIOGRAFIA = 0.10;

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

// Histograma de dNDVI: cuántos píxeles hay con cada valor. Pico en 0 = sin cambio; cola derecha = pérdida de vegetación (daño).
print(ui.Chart.image.histogram({
    image: dNDVI, region: aoi, scale: ESCALA, maxBuckets: 200, maxPixels: 1e9
}).setOptions({
    title: '3. Histograma de dNDVI',
    hAxis: {title: 'dNDVI'}, vAxis: {title: 'nº de píxeles'}, legend: {position: 'none'}
}));

// Umbral de Otsu: recibe un histograma y devuelve el valor de corte que mejor separa dos clases ("sin cambio" y "cambio"), eligiendo el que maximiza la varianza entre ellas
function otsu(histograma) {
    histograma = ee.Dictionary(histograma);

    // Nº de píxeles de cada caja y valor medio de cada caja.
    var cuentas = ee.Array(histograma.get('histogram'));
    var medias  = ee.Array(histograma.get('bucketMeans'));

    // Nº de cajas, total de píxeles, suma de todos los valores y media global.
    var n       = medias.length().get([0]);
    var total   = cuentas.reduce(ee.Reducer.sum(), [0]).get([0]);
    var suma    = medias.multiply(cuentas).reduce(ee.Reducer.sum(), [0]).get([0]);
    var media   = suma.divide(total);

    // Para cada posible corte i: clase A = cajas por debajo, clase B = cajas por encima.
    // Se calcula la varianza entre clases (cuánto se separan sus medias de la media global).
    var varEntre = ee.List.sequence(1, n.subtract(1)).map(function (i) {
        var cA = cuentas.slice(0, 0, i);
        var nA = cA.reduce(ee.Reducer.sum(), [0]).get([0]);
        var mA = medias.slice(0, 0, i).multiply(cA)
            .reduce(ee.Reducer.sum(), [0]).get([0]).divide(nA);
        var nB = total.subtract(nA);
        var mB = suma.subtract(nA.multiply(mA)).divide(nB);
        return nA.multiply(mA.subtract(media).pow(2))
            .add(nB.multiply(mB.subtract(media).pow(2)));
    });

    // El umbral es el valor del corte con mayor varianza entre clases.
    return medias.slice(0, 0, n.subtract(1)).sort(varEntre).get([-1]);
}

// Histograma numérico de dNDVI sobre el AOI: hasta 255 cajas, de ancho mínimo 0.01.
var hist = dNDVI.reduceRegion({
    reducer: ee.Reducer.histogram(255, 0.01),
    geometry: aoi, scale: ESCALA, maxPixels: 1e10, bestEffort: true
}).get('dNDVI');

// Umbral de Otsu y umbral de la bibliografía, en la consola.
var umbralOtsu = ee.Number(otsu(hist));
print('3. Umbral de Otsu para dNDVI:', umbralOtsu);
print('3. Umbral de la bibliografía:', UMBRAL_BIBLIOGRAFIA);

// Las dos máscaras de daño: 1 donde dNDVI supera cada umbral.
var danadoBibliografia = dNDVI.gt(UMBRAL_BIBLIOGRAFIA).rename('danado');
var danadoOtsu         = dNDVI.gt(umbralOtsu).rename('danado');

// Se añaden al mapa.
Map.addLayer(danadoBibliografia.selfMask(), {palette: ['ff8c00']}, '3a. Dañado (Umbral Bibliografía)', false);
Map.addLayer(danadoOtsu.selfMask(),         {palette: ['ff0000']}, '3b. Dañado (Otsu)', false);

// Comparación de las dos máscaras: 1 = solo bibliografía, 2 = solo Otsu, 3 = ambos.
var comparacion = danadoBibliografia.add(danadoOtsu.multiply(2)).selfMask();
Map.addLayer(comparacion, {min: 1, max: 3, palette: ['ffd700', '00bfff', 'b22222']},
    '3c. Comparación del daño (amarillo: umbral bibliografía, azul: Otsu, rojo: ambos)');

// Hectáreas de una máscara: suma del área de los píxeles con valor 1 (ha = m² / 10.000).
function hectareas(mascara) {
    return mascara.selfMask().multiply(ee.Image.pixelArea()).divide(1e4).reduceRegion({
        reducer: ee.Reducer.sum(), geometry: aoi, scale: ESCALA, maxPixels: 1e10
    }).get('danado');
}

// Superficie dañada con cada umbral, en la consola.
print('3. Superficie dañada con el umbral de la bibliografía (ha):', hectareas(danadoBibliografia));
print('3. Superficie dañada con Otsu (ha):', hectareas(danadoOtsu));

// ===== 4. LIMPIEZA Y MÁSCARAS (S2_4a / sesion_2d.js) =========================

// Umbral con el que se hace la máscara bruta.
var umbralFinal = UMBRAL_BIBLIOGRAFIA;

// Máscara bruta: 1 donde dNDVI supera el umbral y un 0 donde no.
var bruta = dNDVI.gt(umbralFinal).unmask(0).clip(aoi).rename('m');
Map.addLayer(bruta.selfMask(), {palette: ['ffff00']}, '4a. Máscara bruta');

// Hectáreas de una máscara 0/1 (suma del área de los píxeles con valor 1, redondeada).
function ha(mascara) {
    return ee.Number(mascara.rename('m').selfMask().multiply(ee.Image.pixelArea()).divide(1e4)
        .reduceRegion({reducer: ee.Reducer.sum(), geometry: aoi, scale: ESCALA, maxPixels: 1e10})
        .get('m')).round();
}
print('4. Superficie dañada tras Máscara bruta (ha):', ha(bruta));

// Filtro de moda 3x3: cada píxel toma el valor mayoritario de su vecindad. Quita el ruido sal y pimienta.
var moda = bruta.focalMode({radius: 1, kernelType: 'square', units: 'pixels'});
Map.addLayer(moda.selfMask(), {palette: ['ff8c00']}, '4b. Tras el filtro de moda 3x3');
print('4. Superficie dañada tras moda 3x3 (ha):', ha(moda));

// Eliminar grupos pequeños: se descartan las manchas de píxeles dañados demasiado pequeñas para ser daño real del huracán.
var tam = moda.selfMask().connectedPixelCount({maxSize: 100, eightConnected: true});

// Capa con el tamaño de cada grupo: rojo = grupos pequeños, verde = grupos grandes.
Map.addLayer(tam, {min: 1, max: 100, palette: ['ff0000', 'ffff00', '00ff00']},
    '4c. Tamaño de cada grupo en píxeles (rojo = grupos pequeños) (verde = grupos grandes)', false);

// Tamaño mínimo de un grupo de píxeles dañados: 25 píxeles de 20 m = 1 ha.
var MIN_PIXELES = 25;

// Se queda solo con los grupos de MIN_PIXELES píxeles o más (25 píxeles de 20 m = 1 ha). Pone a 0 los píxeles descartados y recorta al AOI.
var limpia = moda.updateMask(tam.gte(MIN_PIXELES)).unmask(0).clip(aoi);
Map.addLayer(limpia.selfMask(), {palette: ['ff0000']}, '4d. Tras quitar los grupos < 1 ha');

// Hectáreas que quedan tras eliminar los grupos pequeños.
print('4. Superficie dañada sin grupos pequeños (ha):', ha(limpia));

// Agua permanente: píxeles que han sido agua (JRC) más del 80 % del tiempo pone a 0 los píxeles sin dato para poder usar la máscara después.
var aguaPerm = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('occurrence')
    .gt(80).unmask(0).clip(aoi);
Map.addLayer(aguaPerm.selfMask(), {palette: ['0000ff']}, '4e. Agua permanente (JRC)', false);

// Cobertura del suelo ESA WorldCover 2021 (10 m): dice qué hay en cada píxel. Es anterior al huracán (octubre de 2023).
var wc = ee.ImageCollection('ESA/WorldCover/v200').first().select('Map').clip(aoi);
Map.addLayer(wc, {}, '4f. Cobertura del suelo (WorldCover 2021)', false);

// Clases con vegetación que puede dañarse: árboles (10), matorral (20), pastizal (30), cultivos (40).
var vegetacion = wc.eq(10).or(wc.eq(20)).or(wc.eq(30)).or(wc.eq(40));
Map.addLayer(vegetacion.selfMask(), {palette: ['228b22']}, '4g. Coberturas con vegetación (WorldCover)', false);

// Lo que se descarta: urbano (50), suelo desnudo (60), agua (80)...
// Esta capa muestra el daño de la máscara limpia que cae en esas coberturas y se va a eliminar.
Map.addLayer(limpia.and(vegetacion.not()).selfMask(), {palette: ['000000']},
    '4h. Dañado en coberturas descartadas (urbano, suelo desnudo, agua...)', false);

// Resultado final: se combinan los pasos anteriores en un solo mapa de vegetación dañada vale 1 donde no es agua y es vegetación.
var danado = limpia.and(aguaPerm.not()).and(vegetacion);
Map.addLayer(danado.selfMask(), {palette: ['a50026']}, '4i. Vegetación dañada final');

// Hectáreas del mapa final: es la cifra de superficie dañada de esta sección.
print('4. Superficie dañada final (ha):', ha(danado));

// Resumen: cuánto quita cada paso. Una fila por paso, con las hectáreas que quedan tras aplicarlo
// (bruta, tras la moda, tras quitar los grupos pequeños y tras aplicar las máscaras).
var pasos = ee.FeatureCollection([
    ee.Feature(null, {paso: '1. Bruta',             ha: ha(bruta)}),
    ee.Feature(null, {paso: '2. Moda 3x3',          ha: ha(moda)}),
    ee.Feature(null, {paso: '3. Sin grupos < 1 ha', ha: ha(limpia)}),
    ee.Feature(null, {paso: '4. Con máscaras',      ha: ha(danado)})
]);

// Gráfico de barras con las hectáreas de cada paso, para ver qué paso quita más superficie.
print(ui.Chart.feature.byFeature({features: pasos, xProperty: 'paso', yProperties: ['ha']})
    .setChartType('ColumnChart')
    .setOptions({title: '4. Superficie dañada tras cada paso de limpieza (ha)', legend: {position: 'none'},
        colors: ['a50026']}));

// ===== 5. SUPERFICIES (S3_1 / sesion_3_1.js) =================================
// TODO: hectáreas totales con pixelArea y tileScale.
// TODO: hectáreas por clase de daño.
// TODO: hectáreas por cobertura WorldCover.
// TODO: hectáreas por franja de distancia a la costa (o celdas de una malla).
// TODO: exportar tablas a CSV.

// ===== 6. VALIDACIÓN (S3_3 / sesion_3_3.js) ==================================

// Validamos el mapa de daño de la sección 4 con puntos de referencia hechos por
// fotointerpretación. Como no hay un mapa oficial de daños del huracán en la
// vegetación, la referencia son solo estos puntos.
// Los puntos se sacan al azar dentro de la vegetación (WorldCover 10-40), así no
// dependen del umbral ni del mapa que queremos comprobar.
// Para etiquetarlos se usa el panel del apartado 6.3 (abajo a la izquierda):
//   - en cada punto se compara antes y después con el botón "Antes / Después"
//     y se marca como Dañado, No dañado o Dudoso (si hay sombra, nube, borde...)
//   - el cuadro de texto del panel va guardando las listas de IDs; hay que
//     copiarlas en el apartado 6.0 y darle a Save antes de hacer Run.
// Con los IDs ya escritos en el código, cualquiera puede sacar la misma matriz.

// ----- 6.0 PARÁMETROS DE LA VALIDACIÓN ----------------------------------------
var USAR_HERRAMIENTA = false;   // panel para etiquetar (false cuando ya esté hecho)
var MOSTRAR_VALORES  = false;  // false: el panel no enseña números, se decide mirando la imagen
var N_ALEATORIOS     = 300;    // puntos al azar en el AOI (luego se quedan los de vegetación)
var SEMILLA_PUNTOS   = 2026;   // con la misma semilla salen siempre los mismos puntos

// IDs etiquetados con el panel
var IDS_AFECTADO    = [3, 4, 5, 6, 7, 8, 10, 11, 12, 17, 20, 21, 26, 28, 29, 30, 33, 34, 35, 36, 37, 38, 39, 40, 45, 46, 47, 49, 50, 53, 54, 56, 57, 58, 62, 63, 66, 68, 69, 74, 77, 78, 79, 80, 81, 85, 86, 89, 91, 92, 94, 95, 96, 97, 100, 102, 103, 105, 107, 108, 110, 114, 116, 118, 120, 122, 123, 124, 125, 127, 128, 129, 131, 132, 134, 137, 138, 139, 140, 142, 143];
var IDS_NO_AFECTADO = [2, 9, 13, 19, 23, 25, 27, 31, 44, 51, 60, 76, 88, 98, 99, 104, 111];
var IDS_DUDOSO      = [1, 14, 15, 16, 18, 22, 24, 32, 41, 42, 43, 48, 52, 55, 59, 61, 64, 65, 67, 70, 71, 72, 73, 75, 82, 83, 84, 87, 90, 93, 101, 106, 109, 112, 113, 115, 117, 119, 121, 126, 130, 133, 135, 136, 141];   // los dudosos no entran en la validación

// Etiquetas sacadas con un criterio espectral (bajada de B8 y del NDVI).
// No se usan para validar, solo para ver cuánto coinciden con la fotointerpretación.
var IDS_AFECTADO_ESPECTRAL    = [1, 4, 5, 6, 7, 8, 10, 11, 16, 17, 20, 21, 26, 28, 30, 32, 33, 34, 35, 36, 37, 38, 39, 40, 45, 46, 47, 48, 49, 50, 53, 54, 55, 56, 57, 58, 62, 63, 64, 66, 70, 73, 75, 77, 78, 79, 81, 82, 85, 86, 89, 91, 92, 93, 94, 95, 96, 97, 101, 102, 106, 108, 110, 113, 114, 115, 116, 117, 119, 121, 123, 125, 127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 138, 139, 140];
var IDS_NO_AFECTADO_ESPECTRAL = [2, 9, 12, 13, 14, 18, 19, 23, 24, 25, 31, 42, 43, 44, 51, 52, 60, 65, 67, 69, 71, 74, 76, 80, 83, 84, 87, 88, 98, 99, 103, 104, 111, 112, 118, 120, 122, 124, 126, 143];

// Puntos dibujados a mano en GEE (imports 'puntosAfectado' y 'puntosNoAfectado').
// Lo dejamos en false para usar solo los aleatorios.
var USAR_PUNTOS_DIBUJADOS = false;

// ----- 6.1 MAPA QUE SE VALIDA ----------------------------------------------

// WorldCover 2021: 10 árboles, 20 matorral, 30 pastizal, 40 cultivos
var wcVal = ee.ImageCollection('ESA/WorldCover/v200').first().select('Map').clip(aoi);
var esVegetacion = wcVal.eq(10).or(wcVal.eq(20)).or(wcVal.eq(30)).or(wcVal.eq(40));

// Todas las muestras en la misma rejilla (UTM 14N a 20 m), para que un punto
// caiga siempre en el mismo píxel en las secciones 6 y 7.
var PROY_MUESTREO = ee.Projection(EPSG).atScale(ESCALA);

// Se valida 'danado' (sección 4). Si todavía no existe, usamos un mapa
// provisional para poder probar esta parte.
var UMBRAL_PROVISIONAL = 0.2;
var mapaVal;
if (typeof danado !== 'undefined') {
    mapaVal = ee.Image(danado).unmask(0).gt(0);
    print('6. Mapa que se valida: danado (sección 4)');
} else {
    mapaVal = dNDVI.gt(UMBRAL_PROVISIONAL).and(esVegetacion).unmask(0);
    print('6. Ojo: falta la sección 4, se valida un mapa provisional (dNDVI > ' +
        UMBRAL_PROVISIONAL + ' en vegetación). Estos resultados no son los finales.');
}
mapaVal = mapaVal.rename('pred').toInt().clip(aoi);

// ----- 6.2 CAPAS PARA FOTOINTERPRETAR (6a-6d) -------------------------------

// Falso color NIR: la vegetación sana sale en rojo
var visNIR = {bands: ['B8', 'B4', 'B3'], min: 0, max: 0.4};
var capa6a = Map.addLayer(pre,  visNIR, '6a. PRE falso color NIR', false);
var capa6b = Map.addLayer(post, visNIR, '6b. POST falso color NIR', false);

// Una imagen POST suelta (la de menos nubes), sin máscara. Sirve para ver si
// algo que parece daño es en realidad una nube o una sombra.
var escenaPost = ee.Image(coleccion(POST).sort('CLOUDY_PIXEL_PERCENTAGE').first());
print('6. Fecha de la imagen POST de apoyo:', escenaPost.date().format('YYYY-MM-dd'));
Map.addLayer(escenaPost.select(BANDAS).divide(10000).clip(aoi), visRGB,
    '6c. POST imagen suelta (color natural)', false);
Map.addLayer(esVegetacion.selfMask(), {palette: ['00aa00'], opacity: 0.35},
    '6d. Vegetación WorldCover', false);

// ----- 6.3 PUNTOS ALEATORIOS Y PANEL PARA ETIQUETAR (6e-6f) ----------------

// Puntos al azar en el AOI; nos quedamos con los de vegetación y los numeramos
// (1, 2, 3...). Los IDs solo cambian si cambia el AOI, la semilla o WorldCover,
// así que el AOI tiene que estar fijado antes de etiquetar.
var aleatorios = ee.FeatureCollection.randomPoints({
    region: aoi, points: N_ALEATORIOS, seed: SEMILLA_PUNTOS});
var refSinNumero = wcVal.rename('cobertura').sampleRegions({
    collection: aleatorios, scale: ESCALA, projection: PROY_MUESTREO,
    geometries: true, tileScale: 4
}).filter(ee.Filter.inList('cobertura', [10, 20, 30, 40]));
var listaRef = refSinNumero.toList(refSinNumero.size());
var puntosRef = ee.FeatureCollection(ee.List.sequence(0, listaRef.length().subtract(1))
    .map(function (i) {
        return ee.Feature(listaRef.get(i)).set('id', ee.Number(i).add(1).toInt());
    }));
print('6. Puntos de referencia en vegetación:', puntosRef.size());

// B4 y B8 antes y después en cada punto (los que tienen nube no salen en el panel)
var valoresRef = pre.select(['B4', 'B8']).rename(['B4_pre', 'B8_pre'])
    .addBands(post.select(['B4', 'B8']).rename(['B4_post', 'B8_post']));
var puntosRefValores = valoresRef.sampleRegions({
    collection: puntosRef, properties: ['id', 'cobertura'], scale: ESCALA,
    projection: PROY_MUESTREO, geometries: true, tileScale: 4
}).sort('id');
Map.addLayer(puntosRef, {color: 'ffff00'}, '6e. Puntos de referencia', false);

if (USAR_HERRAMIENTA) {
    var panelRef = ui.Panel({style: {width: '360px', position: 'bottom-left'}});
    var tituloRef = ui.Label('Cargando puntos...', {fontWeight: 'bold'});
    var datosRef  = ui.Label('', {whiteSpace: 'pre', fontFamily: 'monospace', fontSize: '12px'});
    var cuentaRef = ui.Label('');
    var vistaRef  = ui.Label('', {color: '1a5fb4', fontWeight: 'bold'});
    var ayudaRef  = ui.Label('Mira el círculo amarillo con Antes / Después. ' +
        'Si pasa de rojo fuerte a apagado o marrón: Dañado. Si se ve igual: No dañado. ' +
        'Si hay sombra, nube, agua, ciudad o es un borde: Dudoso.',
        {fontSize: '11px', color: '666666'});
    var avisoRef  = ui.Label('Antes de darle a Run copia el texto del cuadro de abajo ' +
        'en el apartado 6.0 (en lugar de las 3 líneas IDS_) y dale a Save, ' +
        'si no se pierde lo etiquetado. Mejor hacerlo cada 10-15 puntos.',
        {fontSize: '11px', color: 'b22222', fontWeight: 'bold'});
    var cajaRef   = ui.Textbox({value: '', style: {width: '330px', fontSize: '11px'}});
    panelRef.add(tituloRef).add(vistaRef).add(datosRef).add(cuentaRef);
    Map.add(panelRef);
    var capaActual = Map.addLayer(ee.FeatureCollection([]), {}, '6f. Punto actual');

    puntosRefValores.evaluate(function (fc) {
        var feats = fc.features;
        // etiquetas[id]: 1 dañado, 0 no dañado, -1 dudoso
        var etiquetas = {};
        IDS_AFECTADO.forEach(function (id) { etiquetas[id] = 1; });
        IDS_NO_AFECTADO.forEach(function (id) { etiquetas[id] = 0; });
        IDS_DUDOSO.forEach(function (id) { etiquetas[id] = -1; });
        // empieza en el primer punto sin etiquetar
        var k = 0;
        for (var j = 0; j < feats.length; j++) {
            if (etiquetas[feats[j].properties.id] === undefined) { k = j; break; }
        }
        capa6a.setShown(true);
        capa6b.setShown(true);
        function verVista() {
            vistaRef.setValue('Viendo: ' + (capa6b.getShown() ? 'DESPUÉS (6b)' : 'ANTES (6a)'));
        }
        verVista();

        function f3(x) { return (x === null || x === undefined) ? '  -  ' : x.toFixed(3); }
        function lineasIds(sep) {
            var a = [], n = [], d = [];
            for (var id in etiquetas) {
                if (etiquetas[id] === 1) a.push(Number(id));
                if (etiquetas[id] === 0) n.push(Number(id));
                if (etiquetas[id] === -1) d.push(Number(id));
            }
            var orden = function (x, y) { return x - y; };
            a.sort(orden); n.sort(orden); d.sort(orden);
            return 'var IDS_AFECTADO    = [' + a.join(', ') + '];' + sep +
                   'var IDS_NO_AFECTADO = [' + n.join(', ') + '];' + sep +
                   'var IDS_DUDOSO      = [' + d.join(', ') + '];';
        }
        function contar() {
            cajaRef.setValue(lineasIds(' '));
            var n1 = 0, n0 = 0, nd = 0;
            for (var id in etiquetas) {
                if (etiquetas[id] === 1) n1++;
                else if (etiquetas[id] === 0) n0++;
                else nd++;
            }
            cuentaRef.setValue('Llevas ' + n1 + ' dañados, ' + n0 + ' no dañados y ' +
                nd + ' dudosos (de ' + feats.length + ')');
        }
        function mostrar() {
            var p = feats[k].properties;
            var c = feats[k].geometry.coordinates;
            var ndviPre  = (p.B8_pre - p.B4_pre) / (p.B8_pre + p.B4_pre);
            var ndviPost = (p.B8_post - p.B4_post) / (p.B8_post + p.B4_post);
            var et = etiquetas[p.id];
            var txtEt = et === 1 ? 'Dañado' : et === 0 ? 'No dañado' : et === -1 ? 'Dudoso' : 'sin marcar';
            tituloRef.setValue('Punto ' + p.id + ' (' + (k + 1) + ' de ' + feats.length + '): ' + txtEt);
            var lugar = 'WorldCover ' + p.cobertura + ', ' + c[0].toFixed(4) + ', ' + c[1].toFixed(4);
            datosRef.setValue(MOSTRAR_VALORES ?
                'B8 (NIR):  antes ' + f3(p.B8_pre) + '  después ' + f3(p.B8_post) +
                '  (' + Math.round(100 * p.B8_post / p.B8_pre) + ' %)\n' +
                'B4 (rojo): antes ' + f3(p.B4_pre) + '  después ' + f3(p.B4_post) + '\n' +
                'NDVI:      antes ' + f3(ndviPre) + '  después ' + f3(ndviPost) + '\n' + lugar
                : lugar);
            capaActual.setEeObject(ee.FeatureCollection([ee.Feature(ee.Geometry.Point(c))])
                .style({color: 'ffff00', pointSize: 14, pointShape: 'circle',
                    fillColor: '00000000', width: 2}));
            Map.setCenter(c[0], c[1], 16);
            contar();
        }
        function marcar(v) {
            etiquetas[feats[k].properties.id] = v;
            if (k < feats.length - 1) { k++; }
            mostrar();
        }
        function resultado() {
            print('6. Copiar estas 3 líneas en el apartado 6.0:');
            lineasIds('\n').split('\n').forEach(function (l) { print(l); });
        }
        var btn = function (txt, fn, color) {
            return ui.Button({label: txt, onClick: fn, style: {color: color || '000000', margin: '2px'}});
        };
        panelRef.add(ui.Panel([
            btn('< Anterior', function () { if (k > 0) { k--; } mostrar(); }),
            btn('Antes / Después', function () { capa6b.setShown(!capa6b.getShown()); verVista(); }),
            btn('Siguiente >', function () { if (k < feats.length - 1) { k++; } mostrar(); })
        ], ui.Panel.Layout.flow('horizontal')));
        panelRef.add(ui.Panel([
            btn('Dañado', function () { marcar(1); }, 'b22222'),
            btn('No dañado', function () { marcar(0); }, '1a7f37'),
            btn('Dudoso', function () { marcar(-1); }, '666666')
        ], ui.Panel.Layout.flow('horizontal')));
        panelRef.add(avisoRef);
        panelRef.add(cajaRef);
        panelRef.add(btn('Ver resultado en la consola', resultado));
        panelRef.add(ayudaRef);
        mostrar();
    });
}

// ----- 6.4 MATRIZ DE CONFUSIÓN Y MÉTRICAS (6g-6h) ---------------------------

// Referencia: los puntos aleatorios etiquetados (y los dibujados, si se activan)
var validacion = null;
var hayIds = IDS_AFECTADO.length + IDS_NO_AFECTADO.length > 0;
var hayDibujados = USAR_PUNTOS_DIBUJADOS &&
    typeof puntosAfectado !== 'undefined' && typeof puntosNoAfectado !== 'undefined';
if (hayIds || hayDibujados) {
    validacion = ee.FeatureCollection([]);
    if (hayIds) {
        validacion = validacion
            .merge(puntosRef.filter(ee.Filter.inList('id', IDS_AFECTADO))
                .map(function (f) { return f.set('clase', 1, 'origen', 'aleatorio'); }))
            .merge(puntosRef.filter(ee.Filter.inList('id', IDS_NO_AFECTADO))
                .map(function (f) { return f.set('clase', 0, 'origen', 'aleatorio'); }));
    }
    if (hayDibujados) {
        validacion = validacion
            .merge(ee.FeatureCollection(puntosAfectado)
                .map(function (f) { return f.set('clase', 1, 'origen', 'dibujado'); }))
            .merge(ee.FeatureCollection(puntosNoAfectado)
                .map(function (f) { return f.set('clase', 0, 'origen', 'dibujado'); }));
    }
    validacion = validacion.select(['clase', 'origen']);
    print('6. Puntos por origen:', validacion.aggregate_histogram('origen'));
    print('6. Puntos por clase (1 dañado, 0 no dañado):', validacion.aggregate_histogram('clase'));

    // Cuánto coincide la fotointerpretación con el criterio espectral
    if (hayIds) {
        var iguales6 = 0, comparados6 = 0;
        var enLista = function (lista, id) { return lista.indexOf(id) >= 0; };
        IDS_AFECTADO.concat(IDS_NO_AFECTADO).forEach(function (id) {
            var foto = enLista(IDS_AFECTADO, id) ? 1 : 0;
            var esp  = enLista(IDS_AFECTADO_ESPECTRAL, id) ? 1 :
                       enLista(IDS_NO_AFECTADO_ESPECTRAL, id) ? 0 : null;
            if (esp !== null) { comparados6++; if (esp === foto) { iguales6++; } }
        });
        print('6. Coincidencia con el criterio espectral: ' + iguales6 + ' de ' +
            comparados6 + (comparados6 ? ' (' + Math.round(100 * iguales6 / comparados6) + ' %)' : ''));
    }

    // Valor del mapa en cada punto, más dNDVI, NDVI previo y cobertura para ver los errores
    var muestras = mapaVal
        .addBands(dNDVI)
        .addBands(preI.select('NDVI').rename('NDVI_pre'))
        .addBands(wcVal.rename('cobertura'))
        .sampleRegions({collection: validacion, properties: ['clase', 'origen'],
            scale: ESCALA, projection: PROY_MUESTREO, geometries: true, tileScale: 4});

    var iguales = ee.Filter.equals({leftField: 'clase', rightField: 'pred'});
    Map.addLayer(muestras.filter(iguales),       {color: 'ffffff'}, '6g. Aciertos (blanco)');
    Map.addLayer(muestras.filter(iguales.not()), {color: '000000'}, '6h. Errores (negro)');

    // Filas = referencia, columnas = mapa (0 no dañado, 1 dañado)
    var matriz = muestras.errorMatrix('clase', 'pred');
    print('6. Matriz de confusión:', matriz);
    print('6. Exactitud global:', matriz.accuracy());
    print('6. Kappa:', matriz.kappa());
    print('6. Exactitud del productor [no dañado, dañado]:', matriz.producersAccuracy());
    print('6. Exactitud del usuario [no dañado, dañado]:', matriz.consumersAccuracy());

    // ----- 6.5 ERRORES Y EXPORTACIÓN --------------------------------------

    // Omisión: era daño y el mapa no lo marca. Comisión: el mapa marca daño y no lo hay.
    var omisiones  = muestras.filter(ee.Filter.and(ee.Filter.eq('clase', 1), ee.Filter.eq('pred', 0)));
    var comisiones = muestras.filter(ee.Filter.and(ee.Filter.eq('clase', 0), ee.Filter.eq('pred', 1)));
    print('6. Omisiones:', omisiones);
    print('6. Comisiones:', comisiones);
    print('6. Errores por cobertura:', muestras.filter(iguales.not()).aggregate_histogram('cobertura'));

    // Tabla de puntos a Drive (pestaña Tasks)
    Export.table.toDrive({collection: muestras, description: 'GrupoD_validacion_puntos',
        fileFormat: 'CSV'});
} else {
    print('6. Todavía no hay puntos etiquetados (usar el panel del apartado 6.3).');
}

// ===== 7. MEJORAS OPCIONALES (hasta +0,5) ====================================

// ----- 7.1 RANDOM FOREST FRENTE AL UMBRAL (S3_3, bloque 6) -----------------

// Usamos los mismos puntos de la sección 6: 70 % para entrenar y 30 % para probar.
// El umbral también se evalúa solo con los puntos de prueba para que sea justo.
// Si hay pocos puntos de una clase, el RF puede quedarse con una sola clase y
// falla, así que solo se ejecuta si hay al menos MIN_PUNTOS_RF de cada una.
var MIN_PUNTOS_RF = 10;
var nMinClase = (validacion === null) ? 0 : Math.min(
    validacion.filter(ee.Filter.eq('clase', 0)).size().getInfo(),
    validacion.filter(ee.Filter.eq('clase', 1)).size().getInfo());
if (validacion !== null && nMinClase < MIN_PUNTOS_RF) {
    print('7.1 Random Forest sin ejecutar: hacen falta ' + MIN_PUNTOS_RF +
        ' puntos de cada clase y hay ' + nMinClase + ' en la que menos tiene.');
}
if (validacion !== null && nMinClase >= MIN_PUNTOS_RF) {
    // Variables para el RF: bandas POST, NDVI antes y después, NBR después, dNDVI y dNBR
    var predictores = post.select(BANDAS)
        .addBands(preI.select('NDVI').rename('NDVI_pre'))
        .addBands(postI.select('NDVI').rename('NDVI_post'))
        .addBands(postI.select('NBR').rename('NBR_post'))
        .addBands(dNDVI).addBands(dNBR);

    // Partimos de 'muestras' para que cada punto tenga el mismo 'pred' que en la sección 6
    var datosRF = predictores.sampleRegions({
        collection: muestras, properties: ['clase', 'pred'],
        scale: ESCALA, projection: PROY_MUESTREO, tileScale: 4
    }).randomColumn('azar', 7);

    // División 70/30 con semilla fija
    var entrenamiento = datosRF.filter(ee.Filter.lt('azar', 0.7));
    var prueba        = datosRF.filter(ee.Filter.gte('azar', 0.7));
    print('7.1 Puntos de prueba por clase:', prueba.aggregate_histogram('clase'));
    print('7.1 Puntos de entrenamiento y de prueba:', entrenamiento.size(), prueba.size());

    var rf = ee.Classifier.smileRandomForest({numberOfTrees: 100, seed: 7}).train({
        features: entrenamiento, classProperty: 'clase', inputProperties: predictores.bandNames()
    });

    // Mapa del RF solo en vegetación, igual que el del umbral
    var mapaRF = predictores.classify(rf).updateMask(esVegetacion).unmask(0)
        .rename('rf').toInt().clip(aoi);
    Map.addLayer(mapaRF.selfMask(), {palette: ['ff00ff']}, '7a. Dañado según Random Forest', false);
    Map.addLayer(mapaVal.add(mapaRF.multiply(2)).selfMask(),
        {min: 1, max: 3, palette: ['ffa500', 'ff00ff', '800000']},
        '7b. Umbral vs RF (naranja: solo umbral, rosa: solo RF, granate: los dos)', false);

    var matrizRF     = prueba.classify(rf).errorMatrix('clase', 'classification');
    var matrizUmbral = prueba.errorMatrix('clase', 'pred');
    print('7.1 Matriz RF (prueba):', matrizRF);
    print('7.1 Exactitud RF (prueba):', matrizRF.accuracy());
    print('7.1 Matriz umbral (prueba):', matrizUmbral);
    print('7.1 Exactitud umbral (prueba):', matrizUmbral.accuracy());
    print('7.1 Importancia de las variables:', ee.Dictionary(rf.explain()).get('importance'));

    // Hectáreas dañadas con cada método
    var HA7 = ee.Image.pixelArea().divide(1e4);
    print('7.1 Hectáreas dañadas (umbral y RF):', HA7.multiply(mapaVal).rename('umbral_ha')
        .addBands(HA7.multiply(mapaRF).rename('rf_ha'))
        .reduceRegion({reducer: ee.Reducer.sum(), geometry: aoi, scale: ESCALA,
            maxPixels: 1e10, tileScale: 4}));
}

// ----- 7.2 SERIE TEMPORAL: ¿SE RECUPERA LA VEGETACIÓN? ---------------------

// NDVI medio de la zona dañada y de la no dañada desde julio de 2023 hasta
// diciembre de 2024. Si las dos curvas se vuelven a juntar, la vegetación se ha
// recuperado.
// Tarda bastante y si va junto con lo demás GEE da "memory capacity exceeded",
// así que está desactivado. Ponerlo en true solo para sacar el gráfico.
var CALCULAR_SERIE_7_2 = false;

if (CALCULAR_SERIE_7_2) {
    var zonaDanada   = mapaVal.eq(1);
    var zonaNoDanada = mapaVal.eq(0).and(esVegetacion);
    var s2Serie = S2.filterBounds(aoi).filterDate('2023-07-01', '2024-12-31')
        .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 60));
    var csSerie = CS.filterBounds(aoi).filterDate('2023-07-01', '2024-12-31');
    // El AOI cae entre dos teselas: juntamos las de cada día en un mosaico
    var diasSerie = s2Serie.aggregate_array('system:time_start')
        .map(function (t) { return ee.Date(t).format('YYYY-MM-dd'); }).distinct();
    var serieNDVI = ee.ImageCollection.fromImages(diasSerie.map(function (d) {
        var f = ee.Date.parse('YYYY-MM-dd', d);
        var img = s2Serie.filterDate(f, f.advance(1, 'day')).mosaic();
        var cs  = csSerie.filterDate(f, f.advance(1, 'day')).mosaic();
        var ndvi = img.normalizedDifference(['B8', 'B4'])
            .updateMask(cs.select('cs_cdf').gte(0.60));
        return ndvi.updateMask(zonaDanada).rename('NDVI_danado')
            .addBands(ndvi.updateMask(zonaNoDanada).rename('NDVI_no_danado'))
            .set('system:time_start', f.millis());
    }));
    print('7.2 Fechas en la serie:', serieNDVI.size());
    // A 100 m para que el gráfico no tarde tanto (es una media de muchos píxeles)
    print(ui.Chart.image.series({
        imageCollection: serieNDVI, region: aoi, reducer: ee.Reducer.mean(), scale: 100
    }).setOptions({
        title: '7.2 NDVI medio: zona dañada y no dañada (Otis, 25 oct 2023)',
        vAxis: {title: 'NDVI'}, hAxis: {title: 'Fecha'}, lineWidth: 1, pointSize: 3,
        series: {0: {color: 'red'}, 1: {color: 'green'}}
    }));
} else {
    print('7.2 Serie temporal desactivada (CALCULAR_SERIE_7_2 = false).');
}

// ===== 8. RESULTADO FINAL (S3_4 / sesion_3_4.js) =============================
// TODO: mapa limpio con leyenda, título, sensor y fechas; cifra principal con
//       desglose; exportación a GeoTIFF en EPSG:32614.
