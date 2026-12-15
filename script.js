/* ============================================================
   MAPARTE · Generador de láminas cartográficas
   ------------------------------------------------------------
   Idea central: la lámina se describe con proporciones
   (no con píxeles fijos). La vista previa y el archivo final
   usan las MISMAS funciones de diseño, solo que a distinta
   escala. Así lo que ves es exactamente lo que se imprime.
============================================================ */


/* =========================
   CONFIGURACIÓN
========================= */

// Teselas vectoriales de OpenFreeMap (datos de OpenStreetMap)
const TILES_URL = "https://tiles.openfreemap.org/planet";

// Tamaños de lámina en milímetros (vertical: ancho × alto)
const POSTER_SIZES = {
    "a4":    { w: 210, h: 297, label: "A4" },
    "a3":    { w: 297, h: 420, label: "A3" },
    "30x40": { w: 300, h: 400, label: "30x40" },
    "50x70": { w: 500, h: 700, label: "50x70" }
};

// Resolución de impresión. Si el navegador no puede con 300 dpi
// (láminas grandes o celulares), prueba con las siguientes.
const DPI_STEPS = [300, 200, 150];

// Lado máximo del lienzo del mapa al exportar (límite seguro de memoria)
const MAX_MAP_CANVAS = 8192;

// Paletas prearmadas
const PALETTES = {
    maparte: { background: "#FFF9FB", terrain: "#E8E8E8", water: "#A9DDD6", road: "#D982A6", text: "#333333", coords: "#888888" },
    logo:    { background: "#FFFFFF", terrain: "#F1F7F6", water: "#F6A9C2", road: "#27AAA8", text: "#27AAA8", coords: "#F48FB1" },
    arena:   { background: "#F4EDE4", terrain: "#EADFD2", water: "#8FB9C9", road: "#7A5C48", text: "#4A3B31", coords: "#9A8778" },
    byn:     { background: "#FFFFFF", terrain: "#FFFFFF", water: "#D6D6D6", road: "#1A1A1A", text: "#1A1A1A", coords: "#777777" },
    noche:   { background: "#1F2430", terrain: "#2A3142", water: "#3E5C76", road: "#E8C07D", text: "#F2E9DC", coords: "#B8B0A6" }
};

// Diseño de la lámina, en proporciones.
// "B" es el lado menor de la lámina; "H" es el alto.
const LAYOUT = {
    margin: 0.08,          // margen lateral del mapa (× B)
    topReserve: 0.14,      // espacio libre arriba del mapa (× H)
    bottomReserve: 0.15,   // espacio libre abajo del mapa (× H)
    fullInset: 0.025,      // borde en modo "Completo" (× B)
    titleSize: 0.064,      // tamaño del título (× B)
    titleSpacing: 0.01,    // espacio entre letras del título (× B)
    coordsSize: 0.024,     // tamaño de las coordenadas (× B)
    creditSize: 0.0125,    // tamaño del crédito de OpenStreetMap (× B)
    creditRight: 0.03,     // distancia del crédito al borde derecho (× B)
    creditBottom: 0.025,   // distancia del crédito al borde inferior (× B)
    font: "Poppins"
};

const CREDIT_TEXT = "© OpenStreetMap contributors · © OpenMapTiles";

// Posiciones iniciales de los textos (centro, como fracción de ancho y alto)
const DEFAULT_TEXT_POSITIONS = {
    title:  { x: 0.5, y: 0.07 },
    coords: { x: 0.5, y: 0.925 }
};


/* =========================
   ELEMENTOS HTML
========================= */

const $ = (id) => document.getElementById(id);

const cityInput = $("city");
const searchButton = $("searchButton");
const titleInput = $("mapTitle");

const paletteSelect = $("palette");
const colorInputs = {
    background: $("backgroundColor"),
    terrain: $("terrainColor"),
    water: $("waterColor"),
    road: $("roadColor"),
    text: $("textColor"),
    coords: $("coordinatesColor")
};

const showCoordinates = $("showCoordinates");
const resetTextPosition = $("resetTextPosition");

const posterSizeSelect = $("posterSize");
const posterOrientation = $("posterOrientation");
const exportFormat = $("exportFormat");
const generateButton = $("generateButton");
const exportStatus = $("exportStatus");

const preview = $("preview");
const poster = $("poster");
const mapFrame = $("mapFrame");
const posterTitle = $("posterTitle");
const coordinates = $("coordinates");

const geographicMode = $("geographicMode");
const starMode = $("starMode");
const geographicControls = $("geographicControls");
const starControls = $("starControls");
const sky = $("sky");

const starCityInput = $("starCity");
const starDate = $("starDate");
const starTime = $("starTime");
const starTitle = $("starTitle");
const starGenerateButton = $("starGenerateButton");


/* =========================
   ESTADO
========================= */

const state = {
    mode: "geo",                 // "geo" | "star"
    shape: "rect",               // forma del mapa geográfico
    starShape: "square",         // forma del mapa estelar
    lat: -43.2533,
    lng: -65.3094,
    textPos: structuredClone(DEFAULT_TEXT_POSITIONS),
    exporting: false
};


/* =========================
   UTILIDADES
========================= */

function getColors() {
    const colors = {};
    for (const key in colorInputs) {
        colors[key] = colorInputs[key].value;
    }
    return colors;
}

function formatCoordinates(lat, lng) {
    const ns = lat < 0 ? "S" : "N";
    const eo = lng < 0 ? "O" : "E";
    return `${Math.abs(lat).toFixed(4)}° ${ns} · ${Math.abs(lng).toFixed(4)}° ${eo}`;
}

function slugify(text) {
    return (text || "lamina")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || "lamina";
}

function setStatus(message, isError = false) {
    exportStatus.textContent = message;
    exportStatus.classList.toggle("error", isError);
}

// Medidas de la lámina en mm, según tamaño y orientación
function getPosterMm() {
    const size = POSTER_SIZES[posterSizeSelect.value];
    if (posterOrientation.value === "horizontal") {
        return { w: size.h, h: size.w, label: size.label };
    }
    return { w: size.w, h: size.h, label: size.label };
}

function currentShape() {
    return state.mode === "star" ? state.starShape : state.shape;
}


/* =========================
   DISEÑO DE LA LÁMINA
   Devuelve el rectángulo del mapa para una lámina de W × H
========================= */

function computeMapRect(W, H, shape) {
    const B = Math.min(W, H);

    if (shape === "full") {
        const inset = B * LAYOUT.fullInset;
        return { x: inset, y: inset, w: W - 2 * inset, h: H - 2 * inset };
    }

    const margin = B * LAYOUT.margin;
    const top = H * LAYOUT.topReserve;
    const availW = W - 2 * margin;
    const availH = H * (1 - LAYOUT.topReserve - LAYOUT.bottomReserve);

    if (shape === "square" || shape === "circle") {
        const side = Math.min(availW, availH);
        return {
            x: (W - side) / 2,
            y: top + (availH - side) / 2,
            w: side,
            h: side
        };
    }

    // Rectangular
    return { x: margin, y: top, w: availW, h: availH };
}


/* =========================
   ESTILO DEL MAPA
   Estilo propio y mínimo: solo terreno, agua y calles,
   sin etiquetas ni colores ajenos (parques, edificios…).
========================= */

// Grosor de calles según el zoom (en píxeles de pantalla)
const ROAD_GROUPS = [
    {
        id: "roads-paths",
        classes: ["path", "track"],
        minzoom: 14,
        width: ["interpolate", ["exponential", 1.5], ["zoom"], 14, 0.3, 18, 1.5]
    },
    {
        id: "roads-minor",
        classes: ["minor", "service"],
        minzoom: 11,
        width: ["interpolate", ["exponential", 1.5], ["zoom"], 11, 0.3, 14, 1, 16, 2.5, 18, 7]
    },
    {
        id: "roads-medium",
        classes: ["secondary", "tertiary"],
        minzoom: 8,
        width: ["interpolate", ["exponential", 1.5], ["zoom"], 8, 0.3, 12, 1, 14, 2, 16, 4, 18, 10]
    },
    {
        id: "roads-major",
        classes: ["motorway", "trunk", "primary"],
        minzoom: 5,
        width: ["interpolate", ["exponential", 1.5], ["zoom"], 5, 0.4, 10, 1.2, 14, 3, 16, 6, 18, 14]
    }
];

const NOT_TUNNEL = ["!=", ["get", "brunnel"], "tunnel"];

function buildMapStyle(colors) {
    const layers = [
        {
            id: "background",
            type: "background",
            paint: { "background-color": colors.terrain }
        },
        {
            id: "water",
            type: "fill",
            source: "omt",
            "source-layer": "water",
            filter: NOT_TUNNEL,
            paint: { "fill-color": colors.water }
        },
        {
            id: "waterway",
            type: "line",
            source: "omt",
            "source-layer": "waterway",
            filter: NOT_TUNNEL,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
                "line-color": colors.water,
                "line-width": ["interpolate", ["exponential", 1.4], ["zoom"], 8, 0.5, 14, 2, 18, 8]
            }
        }
    ];

    ROAD_GROUPS.forEach(function (group) {
        layers.push({
            id: group.id,
            type: "line",
            source: "omt",
            "source-layer": "transportation",
            minzoom: group.minzoom,
            filter: ["all", ["match", ["get", "class"], group.classes, true, false], NOT_TUNNEL],
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": colors.road, "line-width": group.width }
        });
    });

    return {
        version: 8,
        sources: {
            omt: {
                type: "vector",
                url: TILES_URL,
                attribution:
                    '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> ' +
                    '<a href="https://www.openmaptiles.org/" target="_blank">© OpenMapTiles</a> ' +
                    'Datos de <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>'
            }
        },
        layers: layers
    };
}


/* =========================
   MAPA GEOGRÁFICO
========================= */

const map = new maplibregl.Map({
    container: "map",
    style: buildMapStyle(getColors()),
    center: [state.lng, state.lat],
    zoom: 13,
    // El crédito de OpenStreetMap ya va impreso en la lámina (abajo a la derecha)
    attributionControl: false
});

map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

map.on("error", function (event) {
    console.warn("Aviso del mapa:", event && event.error ? event.error.message : event);
});

// Las coordenadas siguen al centro del mapa cuando lo movés
map.on("moveend", function () {
    const center = map.getCenter();
    state.lat = center.lat;
    state.lng = center.lng;
    coordinates.textContent = formatCoordinates(state.lat, state.lng);
});


/* =========================
   COLORES
========================= */

function applyColors() {
    const colors = getColors();

    poster.style.backgroundColor = colors.background;
    posterTitle.style.color = colors.text;
    coordinates.style.color = colors.coords;
    $("credit").style.color = colors.coords;

    // Si el mapa todavía está cargando, los colores se aplican en el evento "load"
    try {
        map.setPaintProperty("background", "background-color", colors.terrain);
        map.setPaintProperty("water", "fill-color", colors.water);
        map.setPaintProperty("waterway", "line-color", colors.water);
        ROAD_GROUPS.forEach(function (group) {
            map.setPaintProperty(group.id, "line-color", colors.road);
        });
    } catch (error) { /* se reintenta al cargar */ }
}

function applyPalette(name) {
    const palette = PALETTES[name];
    if (!palette) return;
    for (const key in palette) {
        colorInputs[key].value = palette[key];
    }
    applyColors();
}

paletteSelect.addEventListener("change", function () {
    applyPalette(paletteSelect.value);
});

Object.values(colorInputs).forEach(function (input) {
    input.addEventListener("input", function () {
        paletteSelect.value = "custom";
        applyColors();
    });
});

map.on("load", applyColors);


/* =========================
   BÚSQUEDA
   Usa el servicio público Nominatim de OpenStreetMap.
   Su política pide como máximo 1 búsqueda por segundo:
   el botón se bloquea mientras busca. Antes de abrir la
   app al público conviene pasar a un servicio con clave.
========================= */

let lastSearchTime = 0;

async function searchPlace(query) {
    const wait = 1100 - (Date.now() - lastSearchTime);
    if (wait > 0) {
        await new Promise((resolve) => setTimeout(resolve, wait));
    }
    lastSearchTime = Date.now();

    const url =
        "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=es&q=" +
        encodeURIComponent(query);

    const response = await fetch(url);
    if (!response.ok) {
        throw new Error("Respuesta " + response.status);
    }
    const data = await response.json();
    return data.length ? data[0] : null;
}

searchButton.addEventListener("click", async function () {
    const city = cityInput.value.trim();
    if (!city || searchButton.disabled) return;

    searchButton.disabled = true;
    searchButton.textContent = "Buscando…";

    try {
        const place = await searchPlace(city);

        if (!place) {
            alert("No se encontró el lugar. Probá agregando la provincia o el país.");
            return;
        }

        state.lat = parseFloat(place.lat);
        state.lng = parseFloat(place.lon);

        map.jumpTo({ center: [state.lng, state.lat], zoom: 13 });

        const name = (place.name || city).toUpperCase();
        posterTitle.textContent = name;
        titleInput.value = name;
        coordinates.textContent = formatCoordinates(state.lat, state.lng);
        resetTextPositions();

    } catch (error) {
        console.error(error);
        alert("No se pudo buscar el lugar. Revisá tu conexión e intentá de nuevo.");
    } finally {
        searchButton.disabled = false;
        searchButton.textContent = "Buscar lugar";
    }
});

cityInput.addEventListener("keydown", function (event) {
    if (event.key === "Enter") {
        searchButton.click();
    }
});


/* =========================
   TEXTOS
========================= */

titleInput.addEventListener("input", function () {
    posterTitle.textContent = titleInput.value.toUpperCase();
});

starTitle.addEventListener("input", function () {
    if (state.mode === "star") {
        posterTitle.textContent = starTitle.value.toUpperCase();
    }
});

showCoordinates.addEventListener("change", function () {
    coordinates.hidden = state.mode !== "geo" || !showCoordinates.checked;
});


/* =========================
   POSICIÓN DE LOS TEXTOS
   Se guardan como fracción de la lámina (0 a 1), así
   no cambian al cambiar el tamaño de la vista previa.
========================= */

function placeTexts() {
    const W = poster.clientWidth;
    const H = poster.clientHeight;

    posterTitle.style.left = state.textPos.title.x * W + "px";
    posterTitle.style.top = state.textPos.title.y * H + "px";

    coordinates.style.left = state.textPos.coords.x * W + "px";
    coordinates.style.top = state.textPos.coords.y * H + "px";
}

function resetTextPositions() {
    state.textPos = structuredClone(DEFAULT_TEXT_POSITIONS);
    placeTexts();
}

function makeDraggable(element, key) {
    let dragging = false;
    let offsetX = 0;
    let offsetY = 0;

    element.addEventListener("pointerdown", function (event) {
        dragging = true;
        element.classList.add("dragging");
        element.setPointerCapture(event.pointerId);

        const posterRect = poster.getBoundingClientRect();
        const centerX = state.textPos[key].x * posterRect.width;
        const centerY = state.textPos[key].y * posterRect.height;

        offsetX = event.clientX - posterRect.left - centerX;
        offsetY = event.clientY - posterRect.top - centerY;

        event.preventDefault();
    });

    element.addEventListener("pointermove", function (event) {
        if (!dragging) return;

        const posterRect = poster.getBoundingClientRect();
        const halfW = element.offsetWidth / 2;
        const halfH = element.offsetHeight / 2;

        let x = event.clientX - posterRect.left - offsetX;
        let y = event.clientY - posterRect.top - offsetY;

        x = Math.max(halfW, Math.min(x, posterRect.width - halfW));
        y = Math.max(halfH, Math.min(y, posterRect.height - halfH));

        state.textPos[key] = { x: x / posterRect.width, y: y / posterRect.height };
        placeTexts();
    });

    function stop(event) {
        dragging = false;
        element.classList.remove("dragging");
        try {
            element.releasePointerCapture(event.pointerId);
        } catch (error) { /* nada */ }
    }

    element.addEventListener("pointerup", stop);
    element.addEventListener("pointercancel", stop);
}

makeDraggable(posterTitle, "title");
makeDraggable(coordinates, "coords");
resetTextPosition.addEventListener("click", resetTextPositions);


/* =========================
   VISTA PREVIA
   Calcula el tamaño de la lámina en pantalla según el
   formato elegido y ubica el mapa con computeMapRect.
========================= */

function layoutPoster() {
    const mm = getPosterMm();
    const aspect = mm.w / mm.h;

    const style = getComputedStyle(preview);
    const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);

    const isMobile = window.matchMedia("(max-width: 700px)").matches;
    const availW = preview.clientWidth - padX;
    const availH = isMobile ? window.innerHeight * 0.7 : preview.clientHeight - padY;

    let W = Math.min(availW, availH * aspect);
    let H = W / aspect;
    W = Math.max(Math.floor(W), 100);
    H = Math.max(Math.floor(H), 100);

    poster.style.width = W + "px";
    poster.style.height = H + "px";
    poster.style.setProperty("--pb", Math.min(W, H) + "px");

    const shape = currentShape();
    poster.classList.toggle("shape-circle", shape === "circle");

    const rect = computeMapRect(W, H, shape);
    [mapFrame, sky].forEach(function (el) {
        el.style.left = rect.x + "px";
        el.style.top = rect.y + "px";
        el.style.width = rect.w + "px";
        el.style.height = rect.h + "px";
    });

    placeTexts();
    map.resize();
}

new ResizeObserver(layoutPoster).observe(preview);
[posterSizeSelect, posterOrientation, exportFormat].forEach(function (select) {
    select.addEventListener("change", function () {
        setStatus("");
        layoutPoster();
    });
});


/* =========================
   FORMAS DEL MAPA
========================= */

document.querySelectorAll(".shape-option").forEach(function (button) {
    button.addEventListener("click", function () {
        const group = button.closest(".shape-options");
        group.querySelectorAll(".shape-option").forEach((b) => b.classList.remove("active"));
        button.classList.add("active");

        if (button.closest("#starControls")) {
            state.starShape = button.dataset.shape;
        } else {
            state.shape = button.dataset.shape;
        }
        layoutPoster();
    });
});


/* =========================
   EXPORTAR LÁMINA EN ALTA RESOLUCIÓN
   1. Calcula el tamaño final en píxeles (mm → px a 300 dpi).
   2. Crea un segundo mapa invisible, del mismo tamaño que la
      vista previa pero con más densidad de píxeles, con el
      mismo encuadre. Así se ve igual, pero nítido.
   3. Dibuja fondo, mapa, textos y crédito en un lienzo.
   4. Descarga PNG o PDF.
========================= */

function mmToPx(mm, dpi) {
    return Math.round((mm / 25.4) * dpi);
}

function nextFrame() {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

// Renderiza el mapa fuera de pantalla y devuelve su lienzo
function renderMapOffscreen(cssWidth, cssHeight, pixelRatio, colors) {
    return new Promise(function (resolve, reject) {
        const container = document.createElement("div");
        container.style.cssText =
            `position:fixed; left:-100000px; top:0; width:${cssWidth}px; height:${cssHeight}px;`;
        document.body.appendChild(container);

        let finished = false;
        let offMap = null;

        const cleanup = function () {
            if (offMap) offMap.remove();
            container.remove();
        };

        const timeout = setTimeout(function () {
            if (finished) return;
            finished = true;
            cleanup();
            reject(new Error("El mapa tardó demasiado en cargar."));
        }, 60000);

        try {
            offMap = new maplibregl.Map({
                container: container,
                style: buildMapStyle(colors),
                center: map.getCenter(),
                zoom: map.getZoom(),
                bearing: map.getBearing(),
                pitch: map.getPitch(),
                pixelRatio: pixelRatio,
                maxCanvasSize: [MAX_MAP_CANVAS, MAX_MAP_CANVAS],
                interactive: false,
                attributionControl: false,
                fadeDuration: 0,
                canvasContextAttributes: { preserveDrawingBuffer: true, antialias: true }
            });
        } catch (error) {
            clearTimeout(timeout);
            cleanup();
            reject(error);
            return;
        }

        offMap.once("idle", function () {
            if (finished) return;
            finished = true;
            clearTimeout(timeout);

            // Copiamos el resultado antes de destruir el mapa
            const source = offMap.getCanvas();
            const copy = document.createElement("canvas");
            copy.width = source.width;
            copy.height = source.height;
            copy.getContext("2d").drawImage(source, 0, 0);

            cleanup();
            resolve(copy);
        });
    });
}

// Dibuja texto centrado con espacio entre letras
function drawSpacedText(ctx, text, centerX, centerY, spacing) {
    const chars = Array.from(text);
    const widths = chars.map((c) => ctx.measureText(c).width);
    const total = widths.reduce((a, b) => a + b, 0) + spacing * Math.max(chars.length - 1, 0);

    let x = centerX - total / 2;
    ctx.textAlign = "left";
    chars.forEach(function (c, i) {
        ctx.fillText(c, x, centerY);
        x += widths[i] + spacing;
    });
}

async function buildPosterCanvas(dpi) {
    const mm = getPosterMm();
    const W = mmToPx(mm.w, dpi);
    const H = mmToPx(mm.h, dpi);
    const B = Math.min(W, H);
    const shape = currentShape();
    const colors = getColors();

    // Escala entre la vista previa y el archivo final
    const scale = W / poster.clientWidth;

    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
        throw new Error("lienzo");
    }

    // 1. Fondo
    ctx.fillStyle = colors.background;
    ctx.fillRect(0, 0, W, H);

    // 2. Mapa
    const rect = computeMapRect(W, H, shape);
    const previewW = mapFrame.clientWidth;
    const previewH = mapFrame.clientHeight;

    const mapCanvas = await renderMapOffscreen(previewW, previewH, scale, colors);

    ctx.save();
    if (shape === "circle") {
        ctx.beginPath();
        ctx.ellipse(rect.x + rect.w / 2, rect.y + rect.h / 2, rect.w / 2, rect.h / 2, 0, 0, Math.PI * 2);
        ctx.clip();
    }
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(mapCanvas, rect.x, rect.y, rect.w, rect.h);
    ctx.restore();

    // 3. Textos
    await document.fonts.load(`700 ${Math.round(B * LAYOUT.titleSize)}px ${LAYOUT.font}`);
    await document.fonts.load(`400 ${Math.round(B * LAYOUT.coordsSize)}px ${LAYOUT.font}`);

    ctx.textBaseline = "middle";

    const title = posterTitle.textContent.trim();
    if (title) {
        ctx.fillStyle = colors.text;
        ctx.font = `700 ${B * LAYOUT.titleSize}px ${LAYOUT.font}, sans-serif`;
        drawSpacedText(
            ctx,
            title,
            state.textPos.title.x * W,
            state.textPos.title.y * H,
            B * LAYOUT.titleSpacing
        );
    }

    if (!coordinates.hidden && state.mode === "geo") {
        ctx.fillStyle = colors.coords;
        ctx.font = `400 ${B * LAYOUT.coordsSize}px ${LAYOUT.font}, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(coordinates.textContent, state.textPos.coords.x * W, state.textPos.coords.y * H);
    }

    // 4. Crédito obligatorio de OpenStreetMap
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = colors.coords;
    ctx.font = `400 ${B * LAYOUT.creditSize}px ${LAYOUT.font}, sans-serif`;
    ctx.textAlign = "right";
    ctx.fillText(CREDIT_TEXT, W - B * LAYOUT.creditRight, H - B * LAYOUT.creditBottom);
    ctx.globalAlpha = 1;

    return { canvas, mm, dpi };
}

function canvasToBlob(canvas, type, quality) {
    return new Promise(function (resolve) {
        canvas.toBlob(resolve, type, quality);
    });
}

function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function exportPoster() {
    if (state.exporting) return;
    state.exporting = true;
    generateButton.disabled = true;
    generateButton.textContent = "GENERANDO…";
    setStatus("Preparando la lámina en alta resolución. Puede tardar unos segundos.");

    await nextFrame();

    const format = exportFormat.value;
    const baseName = `maparte-${slugify(posterTitle.textContent)}-${getPosterMm().label}`;

    try {
        let result = null;
        let blob = null;

        // Prueba 300 dpi; si el navegador no puede, baja la resolución
        for (const dpi of DPI_STEPS) {
            try {
                result = await buildPosterCanvas(dpi);
                const type = format === "pdf" ? "image/jpeg" : "image/png";
                blob = await canvasToBlob(result.canvas, type, 0.95);
                if (blob && blob.size > 1000) break;
            } catch (error) {
                if (error.message === "El mapa tardó demasiado en cargar.") throw error;
                console.warn(`No se pudo a ${dpi} dpi:`, error);
            }
            blob = null;
            result = null;
        }

        if (!blob) {
            throw new Error("Este navegador no pudo generar la lámina. Probá con un tamaño más chico o desde una computadora.");
        }

        if (format === "pdf") {
            const { jsPDF } = window.jspdf;
            const orientation = result.mm.w > result.mm.h ? "landscape" : "portrait";
            const pdf = new jsPDF({ orientation, unit: "mm", format: [result.mm.w, result.mm.h] });
            const imageData = new Uint8Array(await blob.arrayBuffer());
            pdf.addImage(imageData, "JPEG", 0, 0, result.mm.w, result.mm.h);
            pdf.save(baseName + ".pdf");
        } else {
            downloadBlob(blob, baseName + ".png");
        }

        const { width, height } = result.canvas;
        setStatus(`Listo: ${width} × ${height} px a ${result.dpi} dpi (${result.mm.w / 10} × ${result.mm.h / 10} cm).`);

    } catch (error) {
        console.error(error);
        setStatus(error.message || "No se pudo generar la lámina.", true);
    } finally {
        state.exporting = false;
        generateButton.disabled = false;
        generateButton.textContent = "GENERAR LÁMINA";
    }
}

generateButton.addEventListener("click", exportPoster);


/* =========================
   MODOS
========================= */

function setMode(mode) {
    state.mode = mode;

    geographicMode.classList.toggle("active", mode === "geo");
    starMode.classList.toggle("active", mode === "star");

    geographicControls.hidden = mode !== "geo";
    starControls.hidden = mode !== "star";

    mapFrame.hidden = mode !== "geo";
    sky.hidden = mode !== "star";
    coordinates.hidden = mode !== "geo" || !showCoordinates.checked;
    $("credit").hidden = mode !== "geo";

    if (mode === "geo") {
        posterTitle.textContent = titleInput.value.toUpperCase() || "TRELEW";
    } else {
        prepareStarMode();
        startStarMap();
        posterTitle.textContent = starTitle.value.toUpperCase();
    }

    layoutPoster();
}

geographicMode.addEventListener("click", () => setMode("geo"));
starMode.addEventListener("click", () => setMode("star"));


/* =========================
   MAPA ESTELAR
   (en construcción: se completa en la Fase 2)
========================= */

let starEngine = null;

// Coordenadas provisorias (Trelew) hasta conectar la búsqueda
const STAR_LAT = -43.30;
const STAR_LON = -65.10;

function startStarMap() {
    if (starEngine) return;

    if (typeof SkyEngine === "undefined" || typeof SKY === "undefined") {
        console.warn("No se pudo cargar el motor del mapa estelar.");
        return;
    }

    try {
        starEngine = new SkyEngine(sky, SKY, {
            planets: true,
            conNameKey: "e",
            dsos: false,
            labels: false,
            milkyway: false
        });
        starEngine.start();
    } catch (error) {
        console.error("Error al iniciar el mapa estelar:", error);
        starEngine = null;
    }
}

function prepareStarMode() {
    if (!starCityInput.value) {
        starCityInput.value = "Trelew";
    }
    if (!starTitle.value) {
        starTitle.value = starCityInput.value.toUpperCase();
    }
}

function updateSky() {
    if (!starEngine || !starDate.value) return;

    const date = new Date(`${starDate.value}T${starTime.value || "22:00"}:00`);

    try {
        starEngine.setHorizon(STAR_LAT, STAR_LON, date);
        starEngine.lookAtAltAz(180, 45, 90);
    } catch (error) {
        console.error("Error al actualizar el cielo:", error);
    }
}

starDate.addEventListener("change", updateSky);
starTime.addEventListener("change", updateSky);

starGenerateButton.addEventListener("click", function () {
    alert("El mapa estelar todavía no se puede descargar. Lo terminamos en la próxima etapa.");
});


/* =========================
   INICIO
========================= */

applyPalette("maparte");
coordinates.textContent = formatCoordinates(state.lat, state.lng);
layoutPoster();
