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

// Área media de un pixel a la escala de trabajo (m2): a 20 m debe salir unos 400m2
print('5. Área media de un píxel a ' + ESCALA + ' m (m²):', ee.Image.pixelArea().reduceRegion({
    reducer: ee.Reducer.mean(), geometry: aoi, scale: ESCALA, maxPixels: 1e10
}).get('area'));

// Imagen de hectáreas por píxel (m2 / 10.000): se multiplica por cualquier máscara 0/1.
var HA = ee.Image.pixelArea().divide(1e4).rename('ha');

// Superficie dañada: suma del área real de cada píxel dañado (no se cuentan píxeles).
// tileScale: 4 reparte el cálculo en teselas más pequeñas (evita errores de memoria).
var haTotal = danado.multiply(HA).rename('ha').reduceRegion({
    reducer: ee.Reducer.sum(), geometry: aoi, scale: ESCALA, maxPixels: 1e10, tileScale: 4
}).get('ha');
print('5. Superficie de vegetación dañada (ha):', haTotal);

// La escala importa: la misma máscara medida a otras escalas da otra superficie.
[20, 60, 200].forEach(function (s) {
    print('5. Superficie a ' + s + ' m (ha):', danado.multiply(HA).rename('ha').reduceRegion({
        reducer: ee.Reducer.sum(), geometry: aoi, scale: s, maxPixels: 1e10, tileScale: 4
    }).get('ha'));
});

// Límites de dNDVI para las clases de daño. El dNDVI no tiene clases estándar así que se fijan a partir del histograma de la sección 3.
var LIMITE_MODERADO = 0.20;
var LIMITE_FUERTE   = 0.35;

// Clases de daño: 1 = leve (por debajo de 0.20), 2 = moderado (0.20-0.35), 3 = fuerte (0.35 o más).
// Se parte de 1 para que todo píxel del mapa final tenga clase y las clases sumen la superficie total.
var claseDano = ee.Image(1)
    .where(dNDVI.gte(LIMITE_MODERADO), 2)
    .where(dNDVI.gte(LIMITE_FUERTE), 3)
    .updateMask(danado).unmask(0).rename('clase').toByte().clip(aoi);

// Colores y nombres de las clases (también se usan en la leyenda de la sección 8).
var PALETA_DANO  = ['ffffff', 'fee08b', 'f46d43', 'a50026'];
var NOMBRES_DANO = ['Sin daño', 'Leve', 'Moderado', 'Fuerte'];
Map.addLayer(claseDano.selfMask(), {min: 0, max: 3, palette: PALETA_DANO}, '5a. Clases de daño');

// Superficie por clase con el reductor agrupado: suma las hectáreas de cada valor de la banda.
// Devuelve una FeatureCollection {clase, nombre, ha} lista para tabla y gráfico.
function areaPorClase(imgClases, banda, nombres) {
    var grupos = HA.addBands(imgClases.select(banda)).reduceRegion({
        reducer: ee.Reducer.sum().group({groupField: 1, groupName: 'clase'}),
        geometry: aoi, scale: ESCALA, maxPixels: 1e10, tileScale: 4
    }).get('groups');
    return ee.FeatureCollection(ee.List(grupos).map(function (g) {
        g = ee.Dictionary(g);
        var clase = ee.Number(g.get('clase'));
        return ee.Feature(null, {
            clase: clase,
            nombre: ee.Dictionary(nombres).get(clase.format('%d'), clase.format('%d')),
            ha: ee.Number(g.get('sum')).round()
        });
    }));
}

// Hectáreas por clase de daño (selfMask para no contar la clase 0 = sin daño)
var nombresDano = {'1': 'Leve', '2': 'Moderado', '3': 'Fuerte'};
var haClases = areaPorClase(claseDano.selfMask(), 'clase', nombresDano);
print('5. Hectáreas por clase de daño:', haClases);

// Gráfico de barras con las hectáreas de cada clase.
print(ui.Chart.feature.byFeature({features: haClases, xProperty: 'nombre', yProperties: ['ha']})
    .setChartType('ColumnChart')
    .setOptions({title: '5. Hectáreas por clase de daño', legend: {position: 'none'},
        colors: ['f46d43'], vAxis: {title: 'ha', minValue: 0}}));

// Superficie dañada por cobertura del suelo (WorldCover 2021, anterior al huracán).
var nombresWC = {
    '10': 'Árboles', '20': 'Matorral', '30': 'Pastizal', '40': 'Cultivos', '50': 'Urbano',
    '60': 'Suelo desnudo', '70': 'Nieve', '80': 'Agua', '90': 'Humedal', '95': 'Manglar', '100': 'Musgo'
};
var wcDanado = wc.updateMask(danado);
Map.addLayer(wcDanado, {}, '5b. Cobertura de la vegetación dañada (WorldCover)');
var haWC = areaPorClase(wcDanado, 'Map', nombresWC);
print('5. Hectáreas por cobertura:', haWC);
print(ui.Chart.feature.byFeature({features: haWC, xProperty: 'nombre', yProperties: ['ha']})
    .setChartType('PieChart')
    .setOptions({title: '5. Superficie dañada por cobertura del suelo'}));

// Malla de 2 km en UTM 14N (EPSG de la sección 0): cada celda guarda sus hectáreas dañadas.
// Sirve para ver cómo se reparte el daño en el espacio (cerca o lejos de la costa).
var malla = aoi.coveringGrid(ee.Projection(EPSG), 2000);
var porCelda = danado.multiply(HA).rename('ha').reduceRegions({
    collection: malla, reducer: ee.Reducer.sum(), scale: ESCALA, tileScale: 4
});
print('5. Nº de celdas de 2 km:', malla.size());

// Coropletas: cada celda pintada con su valor (máximo posible: 400 ha).
Map.addLayer(ee.Image().float().paint(porCelda, 'sum').clip(aoi),
    {min: 0, max: 400, palette: ['fff5f0', 'fcbba1', 'fb6a4a', 'cb181d', '67000d']},
    '5c. Hectáreas dañadas por celda de 2 km');
Map.addLayer(ee.Image().paint(malla, 0, 1), {palette: ['808080']}, '5d. Malla de 2 km', false);

// Histograma: ¿cuántas celdas están poco, medio o muy dañadas?
print(ui.Chart.feature.histogram({features: porCelda.filter(ee.Filter.gt('sum', 0)),
    property: 'sum', maxBuckets: 20})
    .setOptions({title: '5. Celdas según hectáreas dañadas', hAxis: {title: 'ha por celda'},
        legend: {position: 'none'}}));

// Exportar las tablas a CSV (pestaña Tasks → Run).
Export.table.toDrive({collection: haClases, description: 'ha_por_clase_dano',
    folder: 'APAIT', fileFormat: 'CSV', selectors: ['nombre', 'ha']});
Export.table.toDrive({collection: haWC, description: 'ha_por_cobertura',
    folder: 'APAIT', fileFormat: 'CSV', selectors: ['nombre', 'ha']});


// ===== 6. VALIDACIÓN (S3_3 / sesion_3_3.js) ==================================

// Para el huracán no hay un producto de referencia (tipo MODIS MCD64A1 en los
// incendios), así que se valida solo con puntos fotointerpretados, como pide
// el enunciado.

// ----- 6.1 MAPA QUE SE VALIDA ----------------------------------------------

// Composites en falso color NIR para fotointerpretar (vegetación sana en rojo)
Map.addLayer(pre,  {bands: ['B8', 'B4', 'B3'], min: 0, max: 0.4}, '6a. Composite PRE (falso color NIR)', false);
Map.addLayer(post, {bands: ['B8', 'B4', 'B3'], min: 0, max: 0.4}, '6b. Composite POST (falso color NIR)', false);

// Resultado de la sección 4, predicción 0/1 que se va a validar
var pred = danado.rename('pred');

var validacion;

// ----- 6.2 PUNTOS DE VALIDACIÓN --------------------------------------------

// Puntos de validación fotointerpretados (35 dañados y 35 no dañados).
var puntosNoAfectado = ee.FeatureCollection([
    ee.Feature(ee.Geometry.Point([-99.729732, 16.919285]), {id: 1}),
    ee.Feature(ee.Geometry.Point([-99.777450, 16.877530]), {id: 2}),
    ee.Feature(ee.Geometry.Point([-99.753260, 16.885213]), {id: 3}),
    ee.Feature(ee.Geometry.Point([-99.763082, 16.899639]), {id: 4}),
    ee.Feature(ee.Geometry.Point([-99.737170, 16.948364]), {id: 5}),
    ee.Feature(ee.Geometry.Point([-99.754075, 16.948483]), {id: 6}),
    ee.Feature(ee.Geometry.Point([-99.752636, 16.869849]), {id: 7}),
    ee.Feature(ee.Geometry.Point([-99.819847, 16.956003]), {id: 8}),
    ee.Feature(ee.Geometry.Point([-99.777669, 16.885122]), {id: 9}),
    ee.Feature(ee.Geometry.Point([-99.758939, 16.943765]), {id: 10}),
    ee.Feature(ee.Geometry.Point([-99.809889, 16.955319]), {id: 11}),
    ee.Feature(ee.Geometry.Point([-99.767376, 16.893477]), {id: 12}),
    ee.Feature(ee.Geometry.Point([-99.729687, 16.858724]), {id: 13}),
    ee.Feature(ee.Geometry.Point([-99.751169, 16.926258]), {id: 14}),
    ee.Feature(ee.Geometry.Point([-99.749488, 16.928433]), {id: 15}),
    ee.Feature(ee.Geometry.Point([-99.752102, 16.924627]), {id: 16}),
    ee.Feature(ee.Geometry.Point([-99.727616, 16.955087]), {id: 17}),
    ee.Feature(ee.Geometry.Point([-99.768500, 16.879500]), {id: 18}),
    ee.Feature(ee.Geometry.Point([-99.747500, 16.892500]), {id: 19}),
    ee.Feature(ee.Geometry.Point([-99.736700, 16.843100]), {id: 20}),
    ee.Feature(ee.Geometry.Point([-99.735600, 16.880200]), {id: 21}),
    ee.Feature(ee.Geometry.Point([-99.770500, 16.843400]), {id: 22}),
    ee.Feature(ee.Geometry.Point([-99.824600, 16.834800]), {id: 23}),
    ee.Feature(ee.Geometry.Point([-99.822200, 16.907000]), {id: 24}),
    ee.Feature(ee.Geometry.Point([-99.822600, 16.880800]), {id: 25}),
    ee.Feature(ee.Geometry.Point([-99.794000, 16.950000]), {id: 26}),
    ee.Feature(ee.Geometry.Point([-99.740500, 16.845600]), {id: 27}),
    ee.Feature(ee.Geometry.Point([-99.795500, 16.949200]), {id: 28}),
    ee.Feature(ee.Geometry.Point([-99.804400, 16.936100]), {id: 29}),
    ee.Feature(ee.Geometry.Point([-99.871500, 16.829400]), {id: 30}),
    ee.Feature(ee.Geometry.Point([-99.759200, 16.926400]), {id: 31}),
    ee.Feature(ee.Geometry.Point([-99.725600, 16.837300]), {id: 32}),
    ee.Feature(ee.Geometry.Point([-99.742600, 16.875000]), {id: 33}),
    ee.Feature(ee.Geometry.Point([-99.746100, 16.867500]), {id: 34}),
    ee.Feature(ee.Geometry.Point([-99.742300, 16.951600]), {id: 35})
]);

var puntosAfectado = ee.FeatureCollection([
    ee.Feature(ee.Geometry.Point([-99.944266, 16.933411]), {id: 36}),
    ee.Feature(ee.Geometry.Point([-99.765933, 16.954766]), {id: 37}),
    ee.Feature(ee.Geometry.Point([-99.961252, 16.949782]), {id: 38}),
    ee.Feature(ee.Geometry.Point([-99.943651, 16.922929]), {id: 39}),
    ee.Feature(ee.Geometry.Point([-99.922557, 16.949057]), {id: 40}),
    ee.Feature(ee.Geometry.Point([-99.884783, 16.944343]), {id: 41}),
    ee.Feature(ee.Geometry.Point([-99.922590, 16.955745]), {id: 42}),
    ee.Feature(ee.Geometry.Point([-99.887820, 16.951199]), {id: 43}),
    ee.Feature(ee.Geometry.Point([-99.907841, 16.935384]), {id: 44}),
    ee.Feature(ee.Geometry.Point([-99.940514, 16.934151]), {id: 45}),
    ee.Feature(ee.Geometry.Point([-99.801612, 16.908169]), {id: 46}),
    ee.Feature(ee.Geometry.Point([-99.837252, 16.941651]), {id: 47}),
    ee.Feature(ee.Geometry.Point([-99.935775, 16.925315]), {id: 48}),
    ee.Feature(ee.Geometry.Point([-99.868566, 16.930493]), {id: 49}),
    ee.Feature(ee.Geometry.Point([-99.933361, 16.930930]), {id: 50}),
    ee.Feature(ee.Geometry.Point([-99.786032, 16.954870]), {id: 51}),
    ee.Feature(ee.Geometry.Point([-99.816700, 16.923114]), {id: 52}),
    ee.Feature(ee.Geometry.Point([-99.773638, 16.955460]), {id: 53}),
    ee.Feature(ee.Geometry.Point([-99.858137, 16.908302]), {id: 54}),
    ee.Feature(ee.Geometry.Point([-99.870436, 16.928677]), {id: 55}),
    ee.Feature(ee.Geometry.Point([-99.769919, 16.918595]), {id: 56}),
    ee.Feature(ee.Geometry.Point([-99.883948, 16.926450]), {id: 57}),
    ee.Feature(ee.Geometry.Point([-99.857151, 16.939580]), {id: 58}),
    ee.Feature(ee.Geometry.Point([-99.890657, 16.955345]), {id: 59}),
    ee.Feature(ee.Geometry.Point([-99.905751, 16.930331]), {id: 60}),
    ee.Feature(ee.Geometry.Point([-99.788954, 16.934793]), {id: 61}),
    ee.Feature(ee.Geometry.Point([-99.823196, 16.948578]), {id: 62}),
    ee.Feature(ee.Geometry.Point([-99.782999, 16.948193]), {id: 63}),
    ee.Feature(ee.Geometry.Point([-99.885639, 16.926623]), {id: 64}),
    ee.Feature(ee.Geometry.Point([-99.821627, 16.933399]), {id: 65}),
    ee.Feature(ee.Geometry.Point([-99.947082, 16.933036]), {id: 66}),
    ee.Feature(ee.Geometry.Point([-99.724098, 16.919305]), {id: 67}),
    ee.Feature(ee.Geometry.Point([-99.934390, 16.949003]), {id: 68}),
    ee.Feature(ee.Geometry.Point([-99.927757, 16.937102]), {id: 69}),
    ee.Feature(ee.Geometry.Point([-99.754138, 16.917208]), {id: 70})
]);

// Modo recomendado: si existen `puntosAfectado` y `puntosNoAfectado`, se usan; la propiedad `clase` se asigna aquí automáticamente (1 y 0).
if (typeof puntosAfectado !== 'undefined' && typeof puntosNoAfectado !== 'undefined') {
    validacion = ee.FeatureCollection(puntosAfectado).map(function (f) { return f.set('clase', 1); })
        .merge(ee.FeatureCollection(puntosNoAfectado).map(function (f) { return f.set('clase', 0); }));
    print('6. Validación con puntos DIBUJADOS (fotointerpretados).');
} else {
    // Deja `validacion` vacía para que el error salte en el paso siguiente en vez de dar una matriz falsa.
    validacion = ee.FeatureCollection([]);
    print('6. ERROR: faltan puntosAfectado / puntosNoAfectado. La validación no se calcula.');
}

print('6. Nº de puntos por clase:', validacion.aggregate_histogram('clase'));
Map.addLayer(validacion.filter(ee.Filter.eq('clase', 1)), {color: 'ff0000'}, '6c. Puntos de referencia: dañado');
Map.addLayer(validacion.filter(ee.Filter.eq('clase', 0)), {color: '00ff00'}, '6d. Puntos de referencia: no dañado');

// ----- 6.3 VALOR PREDICHO EN CADA PUNTO ------------------------------------
// Para cada punto de referencia se lee el valor de `pred` (0/1) en ese píxel
var muestras = pred.sampleRegions({
    collection: validacion, properties: ['clase'], scale: ESCALA, geometries: true, tileScale: 4
});
print('6. Muestras (clase = referencia, pred = mapa):', muestras.limit(10));

// Aciertos (clase = pred) y errores (clase != pred) en el mapa
var iguales = ee.Filter.equals({leftField: 'clase', rightField: 'pred'});
Map.addLayer(muestras.filter(iguales),       {color: 'ffffff'}, '6f. Aciertos (blanco)');
Map.addLayer(muestras.filter(iguales.not()), {color: '000000'}, '6g. Errores (negro)');

// ----- 6.4 MATRIZ DE CONFUSIÓN Y MÉTRICAS ----------------------------------
// Filas = referencia (clase), columnas = mapa (pred). Diagonal = aciertos.
var matriz = muestras.errorMatrix('clase', 'pred');
print('6. Matriz de confusión (filas = referencia, columnas = mapa; 0 = no dañado, 1 = dañado):', matriz);
print('6. Exactitud global:', matriz.accuracy());
print('6. Kappa:', matriz.kappa());
print('6. Exactitud del productor por clase (1 − omisión):', matriz.producersAccuracy());
print('6. Exactitud del usuario por clase (1 − comisión):', matriz.consumersAccuracy());

// ----- 6.5 PRODUCTO DE REFERENCIA: COPERNICUS EMSR703 (daño estructural) --

// El producto de referencia (EMSR703) mide el daño estructural después del huracan
// el objetivo de la comparación es ver si las capas de daño estructural y daño a la vegetación quedan separadas

// Edificaciones dañadas identificadas por Copernicus EMSR703
// Cambiar TU_PROYECTO por el id del proyecto gee y cargar los assets en gee
var estructuralAOI01 = ee.FeatureCollection(
    'projects/TU_PROYECTO/assets/EMSR703_AOI01'
);

var estructuralAOI02 = ee.FeatureCollection(
    'projects/TU_PROYECTO/assets/EMSR703_AOI02'
);

// Unimos las dos áreas
var estructural = estructuralAOI01.merge(estructuralAOI02)
    .filterBounds(aoi);

// Seleccionamos edificaciones dañadas y destruidas
var estructuralDanado = estructural.filter(
    ee.Filter.inList('damage_gra', ['Damaged', 'Destroyed'])
);

// Convertimos los polígonos de edificaciones en un raster binario:
// 1 = edificación dañada o destruida
// 0 = resto de píxeles
var ref = ee.Image(0).byte()
    .paint(estructuralDanado, 1)
    .rename('ref')
    .clip(aoi)
    .unmask(0);

// Mostramos las edificaciones de referencia
Map.addLayer(
    ref.selfMask(),
    {palette: ['0000ff']},
    '6h. Referencia Copernicus EMSR703'
);

// Mapa de acuerdo: 1 = solo referencia, 2 = solo nuestro mapa, 3 = ambos
var acuerdo = pred.multiply(2).add(ref).selfMask();

Map.addLayer(acuerdo, {min: 1, max: 3, palette: ['0000ff', 'ff0000', '800080']},
    '6i. Acuerdo (azul: solo Copernicus · rojo: solo nuestro · morado: ambos)'
);

// Superficie en hectáreas
var HA = ee.Image.pixelArea().divide(1e4);

// Superficie según nuestro mapa
print('6. Superficie según nuestro mapa (ha):', pred.multiply(HA).reduceRegion({
    reducer: ee.Reducer.sum(), geometry: aoi, scale: ESCALA, maxPixels: 1e10, tileScale: 4
}).get('pred'));

// Superficie según Copernicus
print('6. Superficie según Copernicus (ha):', ref.multiply(HA).reduceRegion({
    reducer: ee.Reducer.sum(), geometry: aoi, scale: ESCALA, maxPixels: 1e10, tileScale: 4
}).get('ref'));

// Hectáreas por combinación
var haAcuerdo = ee.List(HA.addBands(acuerdo.rename('acuerdo')).reduceRegion({
    reducer: ee.Reducer.sum().group({groupField: 1, groupName: 'acuerdo'}),
    geometry: aoi, scale: ESCALA, maxPixels: 1e10, tileScale: 4
}).get('groups'));

print('6. Hectáreas por combinación (1 solo Copernicus · 2 solo nuestro · 3 ambos):', haAcuerdo);

// ===== 7. MEJORAS OPCIONALES (hasta +0,5) ====================================

// Random Forest
// Predictores: bandas post + índices; entrenamiento con el 70 % de los puntos
var predictores = post
    .addBands(post.normalizedDifference(['B8', 'B4']).rename('NDVI_post'))
    .addBands(post.normalizedDifference(['B8', 'B12']).rename('NBR_post'))
    .addBands(dNDVI);

var datos = predictores.sampleRegions({
    collection: validacion, properties: ['clase'], scale: ESCALA, tileScale: 4
}).randomColumn('azar', 7);
var entrenamiento = datos.filter(ee.Filter.lt('azar', 0.7));
var prueba        = datos.filter(ee.Filter.gte('azar', 0.7));
print('7. Puntos de entrenamiento / prueba:', entrenamiento.size(), prueba.size());

var rf = ee.Classifier.smileRandomForest(100).train({
    features: entrenamiento, classProperty: 'clase', inputProperties: predictores.bandNames()
});
var clasificado = predictores.classify(rf).clip(aoi);
Map.addLayer(clasificado.selfMask(), {palette: ['ff00ff']}, '7a. Clasificación Random Forest', false);

// Comparación con el método de umbral: 1 = solo umbral, 2 = solo RF, 3 = ambos
Map.addLayer(pred.add(clasificado.multiply(2)).selfMask(),
    {min: 1, max: 3, palette: ['ffa500', 'ff00ff', '800000']},
    '7b. Umbral frente a RF (naranja: solo umbral · rosa: solo RF · granate: ambos)', false);

var matrizRF = prueba.classify(rf).errorMatrix('clase', 'classification');
print('7. Matriz RF (puntos de prueba):', matrizRF);
print('7. Exactitud RF (prueba):', matrizRF.accuracy());
print('7. Importancia de las variables:', ee.Dictionary(rf.explain()).get('importance'));


// ===== 8. RESULTADO FINAL (S3_4 / sesion_3_4.js) =============================

// Mapa limpio para presentar: mapa base de satélite, composite POST de fondo y clases de daño.
// No se usa Map.layers().reset(): se mantienen las capas de las secciones anteriores.
// Para la figura final se desactivan en el panel Layers y se dejan solo las capas 8.
Map.setOptions('SATELLITE');
Map.centerObject(aoi, 11);
Map.addLayer(post, {bands: ['B12', 'B8', 'B4'], min: 0, max: 0.4}, '8a. Composite POST (SWIR)', false);
Map.addLayer(claseDano.selfMask(), {min: 0, max: 3, palette: PALETA_DANO}, '8b. Clases de daño');

// Perímetro vectorial: convierte el mapa final de daño en polígonos (se dibuja antes de exportarlo).
var perimetro = danado.selfMask().toInt().reduceToVectors({
    geometry: aoi, scale: ESCALA, geometryType: 'polygon',
    eightConnected: true, labelProperty: 'danado', maxPixels: 1e10, tileScale: 4
});
print('8. Nº de polígonos del perímetro:', perimetro.size());
Map.addLayer(perimetro.style({color: '000000', fillColor: '00000000', width: 1}), {}, '8c. Perímetro');
Map.addLayer(ee.Image().paint(aoi, 0, 2), {palette: ['ffff00']}, '8d. AOI', false);

// Leyenda (abajo a la izquierda): un cuadrado de color por clase de daño y el perímetro.
var leyenda = ui.Panel({style: {position: 'bottom-left', padding: '8px 12px'}});
leyenda.add(ui.Label('Daño en la vegetación (dNDVI)', {fontWeight: 'bold', margin: '0 0 6px 0'}));
NOMBRES_DANO.slice(1).forEach(function (nombre, i) {
    leyenda.add(ui.Panel([
        ui.Label('', {backgroundColor: '#' + PALETA_DANO[i + 1], padding: '8px', margin: '0 6px 4px 0'}),
        ui.Label(nombre, {margin: '0 0 4px 0'})
    ], ui.Panel.Layout.flow('horizontal')));
});
leyenda.add(ui.Panel([
    ui.Label('', {border: '2px solid black', padding: '6px', margin: '0 6px 4px 0'}),
    ui.Label('Perímetro', {margin: '0 0 4px 0'})
], ui.Panel.Layout.flow('horizontal')));
Map.add(leyenda);

// Panel lateral con título, sensor y fechas, método, cifra principal y gráfico.
var panel = ui.Panel({style: {width: '330px', padding: '10px'}});
panel.add(ui.Label('Huracán Otis en Acapulco (octubre de 2023)',
    {fontSize: '18px', fontWeight: 'bold'}));
panel.add(ui.Label('Sentinel-2 L2A · pre ' + PRE.join(' a ') + ' · post ' + POST.join(' a ')));
panel.add(ui.Label('Método: dNDVI, umbral de la bibliografía comparado con Otsu, limpieza morfológica y máscaras de agua y cobertura.',
    {fontSize: '12px', color: '555555'}));

var etiquetaArea = ui.Label('Calculando superficie...', {fontSize: '16px', color: 'a50026'});
panel.add(etiquetaArea);

// evaluate(): pide el valor al servidor SIN bloquear el navegador.
// Se usa la superficie total de la sección 5, para que la cifra del panel sea la misma.
haTotal.evaluate(function (v, error) {
    etiquetaArea.setValue(error ? 'Error: ' + error
        : 'Superficie de vegetación dañada: ' + Math.round(v).toLocaleString('es-ES') + ' ha');
});

// Gráfico de hectáreas por clase de daño (tabla de la sección 5).
panel.add(ui.Chart.feature.byFeature({features: haClases, xProperty: 'nombre', yProperties: ['ha']})
    .setChartType('ColumnChart')
    .setOptions({title: 'Hectáreas por clase de daño', legend: {position: 'none'}, colors: ['f46d43'], vAxis: {minValue: 0}}));
panel.add(ui.Label('APAIT · Grado en Ingeniería Informática · Grupo D', {fontSize: '11px', color: '888888'}));
ui.root.insert(0, panel);

// Exportaciones a Google Drive (pestaña Tasks y luego Run en cada una).
// Sistema de referencia: UTM 14N (EPSG de la sección 0), el que pide el enunciado.

// Ráster de clases de daño (GeoTIFF, 1 byte por píxel)
Export.image.toDrive({
    image: claseDano, description: 'clases_dano_otis', folder: 'APAIT',
    region: aoi, scale: ESCALA, crs: EPSG, maxPixels: 1e10
});

// dNDVI continuo (GeoTIFF en coma flotante)
Export.image.toDrive({
    image: dNDVI.toFloat(), description: 'dNDVI_otis', folder: 'APAIT',
    region: aoi, scale: ESCALA, crs: EPSG, maxPixels: 1e10
});

// Perímetro de la vegetación dañada (Shapefile)
Export.table.toDrive({
    collection: perimetro, description: 'perimetro_otis', folder: 'APAIT', fileFormat: 'SHP'
});

// Composite POST en color SWIR, como imagen RGB de 8 bits para figuras
Export.image.toDrive({
    image: post.visualize({bands: ['B12', 'B8', 'B4'], min: 0, max: 0.4}),
    description: 'composite_post_rgb_otis', folder: 'APAIT',
    region: aoi, scale: ESCALA, crs: EPSG, maxPixels: 1e10
});

print('8. Exportaciones preparadas: abrid la pestaña Tasks y pulsad Run en cada una.');