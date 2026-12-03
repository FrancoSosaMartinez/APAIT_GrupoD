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
var wcVal = ee.ImageCollection('ESA/WorldCover/v200').first().select('Map').clip(aoi);
var esVegetacion = wcVal.eq(10).or(wcVal.eq(20)).or(wcVal.eq(30)).or(wcVal.eq(40));


var UMBRAL_PROVISIONAL = 0.2;
var mapaVal;
if (typeof danado !== 'undefined') {
    mapaVal = ee.Image(danado).unmask(0).gt(0);
    print('6. Se valida el mapa final de la sección 4 (danado).');
}else {
    mapaVal = dNDVI.gt(UMBRAL_PROVISIONAL).and(esVegetacion).unmask(0);
    print('6. AVISO: sección 4 sin terminar. Se valida un mapa PROVISIONAL (dNDVI > ' + UMBRAL_PROVISIONAL + ' en vegetación). Estas cifras NO van a la presentación.');
}
mapaVal = mapaVal.rename('pred').toInt().clip(aoi);


// ----- 6.2 CAPAS DE AYUDA PARA FOTOINTERPRETAR (6a–6d) ----------------------
var visNIR = {bands: ['B8', 'B4', 'B3'], min: 0, max: 0.4};   // vegetación sana en rojo
Map.addLayer(pre,  visNIR, '6a. PRE falso color NIR (vegetación sana en rojo)', false);
Map.addLayer(post, visNIR, '6b. POST falso color NIR', false);

// Una escena POST concreta, sin máscara: ayuda a distinguir daño real de nubes o sombras
// que se cuelen en la mediana.
var escenaPost = ee.Image(coleccion(POST).sort('CLOUDY_PIXEL_PERCENTAGE').first());
print('6. Escena POST de apoyo (fecha):', escenaPost.date().format('YYYY-MM-dd'));
Map.addLayer(escenaPost.select(BANDAS).divide(10000).clip(aoi), visRGB, '6c. POST: escena individual de apoyo (color natural)', false);
Map.addLayer(esVegetacion.selfMask(), {palette: ['00aa00'], opacity: 0.35}, '6d. Vegetación WorldCover (poner los puntos aquí)', false);

// ----- 6.3 CANDIDATOS PARA FOTOINTERPRETAR (6e–6f) -------------------------
// Candidatos: muestreo aleatorio estratificado según el mapa, solo en vegetación.
// Evita elegir los casos fáciles.
var candidatos = mapaVal.updateMask(esVegetacion).stratifiedSample({
    numPoints: 40, classBand: 'pred', region: aoi, scale: ESCALA,
    seed: 42, geometries: true, tileScale: 4 });
Map.addLayer(candidatos.filter(ee.Filter.eq('pred', 1)), {color: 'ffff00'}, '6e. Candidatos (el mapa dice dañado)', false);
Map.addLayer(candidatos.filter(ee.Filter.eq('pred', 0)), {color: '00ffff'}, '6f. Candidatos (el mapa dice no dañado)', false);

// ----- 6.4 PUNTOS, MATRIZ DE CONFUSIÓN Y MÉTRICAS (6g–6h) ------------------
// Solo se calcula si ya existen los puntos.
var PROY_MUESTREO = ee.Projection(EPSG).atScale(ESCALA);
var validacion = null;
if (typeof puntosAfectado !== 'undefined' && typeof puntosNoAfectado !== 'undefined') {
    validacion = ee.FeatureCollection(puntosAfectado).map(function (f) { return f.set('clase', 1); })
        .merge(ee.FeatureCollection(puntosNoAfectado).map(function (f) { return f.set('clase', 0); }));
    print('6. Nº de puntos por clase (1 = afectado, 0 = no afectado):',
        validacion.aggregate_histogram('clase'));

    var muestras = mapaVal
        .addBands(dNDVI)
        .addBands(preI.select('NDVI').rename('NDVI_pre'))
        .addBands(wcVal.rename('cobertura'))
        .sampleRegions({collection: validacion, properties: ['clase'],
            scale: ESCALA, projection: PROY_MUESTREO, geometries: true, tileScale: 4});

    var iguales = ee.Filter.equals({leftField: 'clase', rightField: 'pred'});
    Map.addLayer(muestras.filter(iguales),       {color: 'ffffff'}, '6g. Aciertos (blanco)');
    Map.addLayer(muestras.filter(iguales.not()), {color: '000000'}, '6h. Errores (negro)');

    var matriz = muestras.errorMatrix('clase', 'pred');
    print('6. Matriz de confusión (filas = referencia, columnas = mapa; 0 = no afectado, 1 = afectado):', matriz);
    print('6. Exactitud global:', matriz.accuracy());
    print('6. Kappa:', matriz.kappa());
    print('6. Exactitud del productor (1 − omisión), [no afectado, afectado]:', matriz.producersAccuracy());
    print('6. Exactitud del usuario (1 − comisión), [no afectado, afectado]:', matriz.consumersAccuracy());

// ----- 6.5 ANÁLISIS DE ERRORES Y EXPORTACIÓN --------------------------
// Dónde se equivoca el mapa (dNDVI, NDVI previo, cobertura)
    var omisiones  = muestras.filter(ee.Filter.and(ee.Filter.eq('clase', 1), ee.Filter.eq('pred', 0)));
    var comisiones = muestras.filter(ee.Filter.and(ee.Filter.eq('clase', 0), ee.Filter.eq('pred', 1)));
    print('6. Omisiones (dañado que el mapa no detecta):', omisiones);
    print('6. Comisiones (el mapa marca daño donde no lo hay):', comisiones);
    print('6. Errores por cobertura WorldCover:', muestras.filter(iguales.not()).aggregate_histogram('cobertura')); Export.table.toDrive({collection: muestras, description: 'GrupoD_validacion_puntos', fileFormat: 'CSV'});
} else {
    print('6. Aún no hay puntos `puntosAfectado` y `puntosNoAfectado`: dibujadlos (capas 6a–6f).');
}

// ===== 7. MEJORAS OPCIONALES ====================================
// ----- 7.1 RANDOM FOREST COMPARADO CON EL UMBRAL----------
var MIN_PUNTOS_RF = 10;
var nMinClase = (validacion === null) ? 0 : Math.min(
    validacion.filter(ee.Filter.eq('clase', 0)).size().getInfo(),
    validacion.filter(ee.Filter.eq('clase', 1)).size().getInfo());
if (validacion !== null && nMinClase < MIN_PUNTOS_RF) {
    print('7.1 Random Forest en espera: hacen falta al menos ' + MIN_PUNTOS_RF + ' puntos de cada clase (la clase con menos tiene ' + nMinClase + ').');
}
if (validacion !== null && nMinClase >= MIN_PUNTOS_RF) {
    var predictores = post.select(BANDAS)
        .addBands(preI.select('NDVI').rename('NDVI_pre'))
        .addBands(postI.select('NDVI').rename('NDVI_post'))
        .addBands(postI.select('NBR').rename('NBR_post'))
        .addBands(dNDVI).addBands(dNBR);

    var datosRF = predictores.sampleRegions({
        collection: muestras, properties: ['clase', 'pred'],
        scale: ESCALA, projection: PROY_MUESTREO, tileScale: 4
    }).randomColumn('azar', 7);
    
    var entrenamiento = datosRF.filter(ee.Filter.lt('azar', 0.7));
    var prueba = datosRF.filter(ee.Filter.gte('azar', 0.7));
    print('7.1 Puntos de prueba por clase:', prueba.aggregate_histogram('clase'));
    print('7.1 Puntos de entrenamiento / prueba:', entrenamiento.size(), prueba.size());

    var rf = ee.Classifier.smileRandomForest({numberOfTrees: 100, seed: 7}).train({
        features: entrenamiento, classProperty: 'clase', inputProperties: predictores.bandNames()
    });
    
    var mapaRF = predictores.classify(rf).updateMask(esVegetacion).unmask(0)
        .rename('rf').toInt().clip(aoi);
    Map.addLayer(mapaRF.selfMask(), {palette: ['ff00ff']}, '7a. Dañado según Random Forest', false);
    Map.addLayer(mapaVal.add(mapaRF.multiply(2)).selfMask(),
        {min: 1, max: 3, palette: ['ffa500', 'ff00ff', '800000']},
        '7b. Umbral frente a RF (naranja: solo umbral · rosa: solo RF · granate: ambos)', false);

    var matrizRF     = prueba.classify(rf).errorMatrix('clase', 'classification');
    var matrizUmbral = prueba.errorMatrix('clase', 'pred');
    print('7.1 Matriz RF (puntos de prueba):', matrizRF);
    print('7.1 Exactitud RF (prueba):', matrizRF.accuracy());
    print('7.1 Matriz umbral (mismos puntos de prueba):', matrizUmbral);
    print('7.1 Exactitud umbral (prueba):', matrizUmbral.accuracy());
    print('7.1 Importancia de las variables (RF):', ee.Dictionary(rf.explain()).get('importance'));

    var HA7 = ee.Image.pixelArea().divide(1e4);
    print('7.1 Hectáreas dañadas: umbral frente a RF:', HA7.multiply(mapaVal).rename('umbral_ha')
        .addBands(HA7.multiply(mapaRF).rename('rf_ha'))
        .reduceRegion({reducer: ee.Reducer.sum(), geometry: aoi, scale: ESCALA,
            maxPixels: 1e10, tileScale: 4}));
}

// ----- 7.2 ANÁLISIS MULTITEMPORAL, SE RECUPERA LA VEGETACIÓN? -------------
var CALCULAR_SERIE_7_2 = false;

if (CALCULAR_SERIE_7_2) {
    var zonaDanada   = mapaVal.eq(1);
    var zonaNoDanada = mapaVal.eq(0).and(esVegetacion);
    var s2Serie = S2.filterBounds(aoi).filterDate('2023-07-01', '2024-12-31')
        .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 60));
    var csSerie = CS.filterBounds(aoi).filterDate('2023-07-01', '2024-12-31');
    
    var diasSerie = s2Serie.aggregate_array('system:time_start')
        .map(function (t) { return ee.Date(t).format('YYYY-MM-dd'); }).distinct();
    var serieNDVI = ee.ImageCollection.fromImages(diasSerie.map(function (d) {
        var f = ee.Date.parse('YYYY-MM-dd', d);
        var img = s2Serie.filterDate(f, f.advance(1, 'day')).mosaic();
        var cs  = csSerie.filterDate(f, f.advance(1, 'day')).mosaic();
        var ndvi = img.normalizedDifference(['B8', 'B4']) .updateMask(cs.select('cs_cdf').gte(0.60));
        return ndvi.updateMask(zonaDanada).rename('NDVI_danado').addBands(ndvi.updateMask(zonaNoDanada).rename('NDVI_no_danado')).set('system:time_start', f.millis());
    }));
    print('7.2 Nº de fechas en la serie:', serieNDVI.size());
    
    print(ui.Chart.image.series({
        imageCollection: serieNDVI, region: aoi, reducer: ee.Reducer.mean(), scale: 100
    }).setOptions({
        title: '7.2 NDVI medio: vegetación dañada frente a no dañada (Otis: 25 oct 2023)',
        vAxis: {title: 'NDVI'}, hAxis: {title: 'Fecha'}, lineWidth: 1, pointSize: 3,
        series: {0: {color: 'red'}, 1: {color: 'green'}}
    }));
} else {
    print('7.2 Serie multitemporal desactivada (CALCULAR_SERIE_7_2 = false).');
}

// ===== 8. RESULTADO FINAL (S3_4 / sesion_3_4.js) =============================
// TODO: mapa limpio con leyenda, título, sensor y fechas; cifra principal con
//       desglose; exportación a GeoTIFF en EPSG:32614.
