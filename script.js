/* ============================================================
   MAPARTE · Generador de láminas cartográficas
   ------------------------------------------------------------
   Idea central: la lámina se describe con proporciones
   (no con píxeles fijos). La vista previa y el archivo final
   usan las MISMAS funciones de diseño, solo que a distinta
   escala. Así lo que ves es exactamente lo que se imprime.

   Archivos:
   - script.js  → esta app (panel, mapa, textos, exportación)
   - sky.js     → motor del mapa estelar
   - data/      → datos de estrellas y constelaciones
   - vendor/    → zona horaria a partir de coordenadas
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

// Paletas prearmadas para cada modo
const PALETTES = {
    geo: {
        maparte: { name: "Maparte",        background: "#FFF9FB", terrain: "#E8E8E8", water: "#A9DDD6", road: "#D982A6", text: "#333333", coords: "#888888" },
        logo:    { name: "Verde agua",     background: "#FFFFFF", terrain: "#F1F7F6", water: "#F6A9C2", road: "#27AAA8", text: "#27AAA8", coords: "#F48FB1" },
        arena:   { name: "Arena",          background: "#F4EDE4", terrain: "#EADFD2", water: "#8FB9C9", road: "#7A5C48", text: "#4A3B31", coords: "#9A8778" },
        byn:     { name: "Blanco y negro", background: "#FFFFFF", terrain: "#FFFFFF", water: "#D6D6D6", road: "#1A1A1A", text: "#1A1A1A", coords: "#777777" },
        noche:   { name: "Noche",          background: "#1F2430", terrain: "#2A3142", water: "#3E5C76", road: "#E8C07D", text: "#F2E9DC", coords: "#B8B0A6" }
    },
    star: {
        maparte: { name: "Maparte",        background: "#FFF9FB", sky: "#1E2240", stars: "#FFFFFF", lines: "#D982A6", text: "#333333", coords: "#888888" },
        noche:   { name: "Noche profunda", background: "#0F1626", sky: "#0F1626", stars: "#FFFFFF", lines: "#8C9BB5", text: "#F2E9DC", coords: "#B8B0A6" },
        clasico: { name: "Clásico",        background: "#FFFFFF", sky: "#111827", stars: "#FFFFFF", lines: "#9AA6B8", text: "#1A1A1A", coords: "#777777" },
        logo:    { name: "Verde agua",     background: "#F1F7F6", sky: "#1F5E63", stars: "#FFFFFF", lines: "#F6A9C2", text: "#27AAA8", coords: "#5E9C99" },
        dorado:  { name: "Dorado",         background: "#14213D", sky: "#14213D", stars: "#F5D58A", lines: "#B9975B", text: "#F5D58A", coords: "#B9975B" }
    }
};

// Colores que comparten los dos modos (cada modo guarda los suyos)
const SHARED_COLOR_KEYS = ["background", "text", "coords"];

// Diseño de la lámina. "B" es el lado menor de la lámina.
const LAYOUT = {
    margin: 0.08,          // margen lateral del mapa (× B)
    topReserve: 0.2,       // espacio arriba del mapa, para título y subtítulo (× B)
    bottomReserve: 0.17,   // espacio abajo del mapa, para coordenadas (× B)
    fullInset: 0.025,      // borde en modo "Completo" (× B)
    creditSize: 0.0125,    // tamaño del crédito de OpenStreetMap (× B)
    creditRight: 0.03,     // distancia del crédito al borde derecho (× B)
    creditBottom: 0.025,   // distancia del crédito al borde inferior (× B)
    markerSize: 0.05       // alto del marcador (× B)
};

// Estilo de cada texto de la lámina (tamaños × B)
const TEXT_STYLES = {
    title:    { size: 0.064, spacing: 0.01,  weight: 700 },
    subtitle: { size: 0.028, spacing: 0.003, weight: 400 },
    coords:   { size: 0.022, spacing: 0,     weight: 400 }
};

// Posición inicial de los textos: x como fracción del ancho,
// y como distancia desde arriba (o desde abajo) en unidades de B
const DEFAULT_TEXT_LAYOUT = {
    title:    { x: 0.5, top: 0.085 },
    subtitle: { x: 0.5, top: 0.145 },
    coords:   { x: 0.5, bottom: 0.095 }
};

const CREDIT_TEXT = "© OpenStreetMap contributors · © OpenMapTiles";

// Formas del marcador (dibujos en una caja de 24 × 24, con su punto de apoyo)
const MARKERS = {
    heart: {
        path: "M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z",
        anchor: [12, 12]
    },
    pin: {
        path: "M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z",
        anchor: [12, 22]
    },
    dot: {
        path: "M12 5a7 7 0 1 0 0 14 7 7 0 1 0 0-14z",
        anchor: [12, 12]
    }
};


/* =========================
   ELEMENTOS HTML
========================= */

const $ = (id) => document.getElementById(id);

const cityInput = $("city");
const searchButton = $("searchButton");
const titleInput = $("mapTitle");
const subtitleInput = $("mapSubtitle");
const fontSelect = $("fontFamily");

const paletteSelect = $("palette");
const colorInputs = {
    background: $("backgroundColor"),
    terrain: $("terrainColor"),
    water: $("waterColor"),
    road: $("roadColor"),
    sky: $("skyColor"),
    stars: $("starColor"),
    lines: $("lineColor"),
    text: $("textColor"),
    coords: $("coordinatesColor")
};
const roadWidthSelect = $("roadWidth");
const markerColorInput = $("markerColor");

const showCoordinates = $("showCoordinates");
const resetTextPosition = $("resetTextPosition");

const posterSizeSelect = $("posterSize");
const posterOrientation = $("posterOrientation");
const exportFormat = $("exportFormat");
const generateButton = $("generateButton");
const exportStatus = $("exportStatus");
const copyLinkButton = $("copyLinkButton");

const preview = $("preview");
const poster = $("poster");
const mapFrame = $("mapFrame");
const sky = $("sky");
const markerPreview = $("markerPreview");
const markerPath = $("markerPath");
const credit = $("credit");

const textElements = {
    title: $("posterTitle"),
    subtitle: $("posterSubtitle"),
    coords: $("coordinates")
};

const geographicMode = $("geographicMode");
const starMode = $("starMode");

const starDate = $("starDate");
const starTime = $("starTime");
const timeZoneHelp = $("timeZoneHelp");
const showConstellations = $("showConstellations");
const showConstellationNames = $("showConstellationNames");
const showGrid = $("showGrid");


/* =========================
   ESTADO
========================= */

const state = {
    mode: "geo",                         // "geo" | "star"
    shape: "rect",
    place: { lat: -43.2533, lng: -65.3094, name: "Trelew", region: "Chubut, Argentina" },
    timeZone: null,
    marker: { type: "none", lat: -43.2533, lng: -65.3094 },
    textPos: null,                       // se calcula al iniciar
    palette: { geo: "maparte", star: "maparte" },
    sharedColors: { geo: null, star: null },
    subtitleCustom: false,               // true si la persona escribió su propio subtítulo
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
    colors.marker = markerColorInput.value;
    return colors;
}

function formatCoordinates(lat, lng) {
    const ns = lat < 0 ? "S" : "N";
    const eo = lng < 0 ? "O" : "E";
    return `${Math.abs(lat).toFixed(4)}° ${ns} · ${Math.abs(lng).toFixed(4)}° ${eo}`;
}

function formatStarMoment() {
    if (!starDate.value) return "";
    const [y, m, d] = starDate.value.split("-").map(Number);
    const fecha = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("es-AR", {
        day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
    });
    return `${fecha} · ${starTime.value || "22:00"} h`;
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

function getPosterMm() {
    const size = POSTER_SIZES[posterSizeSelect.value];
    if (posterOrientation.value === "horizontal") {
        return { w: size.h, h: size.w, label: size.label };
    }
    return { w: size.w, h: size.h, label: size.label };
}

function currentFont() {
    return fontSelect.value || "Poppins";
}

function todayString() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}


/* =========================
   DISEÑO DE LA LÁMINA
========================= */

function computeMapRect(W, H, shape) {
    const B = Math.min(W, H);

    if (shape === "full") {
        const inset = B * LAYOUT.fullInset;
        return { x: inset, y: inset, w: W - 2 * inset, h: H - 2 * inset };
    }

    const margin = B * LAYOUT.margin;
    const top = B * LAYOUT.topReserve;
    const availW = W - 2 * margin;
    const availH = H - top - B * LAYOUT.bottomReserve;

    if (shape === "square" || shape === "circle") {
        const side = Math.min(availW, availH);
        return { x: (W - side) / 2, y: top + (availH - side) / 2, w: side, h: side };
    }

    return { x: margin, y: top, w: availW, h: availH };
}

// Posiciones por defecto de los textos, como fracción de la lámina
function defaultTextPositions() {
    const mm = getPosterMm();
    const H = mm.h / Math.min(mm.w, mm.h);   // alto en unidades de B
    const positions = {};
    for (const key in DEFAULT_TEXT_LAYOUT) {
        const d = DEFAULT_TEXT_LAYOUT[key];
        const yB = d.top !== undefined ? d.top : H - d.bottom;
        positions[key] = { x: d.x, y: yB / H };
    }
    return positions;
}


/* =========================
   ESTILO DEL MAPA GEOGRÁFICO
   Solo terreno, agua y calles: sin etiquetas ni colores ajenos.
========================= */

// Grosor de calles según el zoom: pares [zoom, grosor]
const ROAD_GROUPS = [
    { id: "roads-paths",  classes: ["path", "track"],                minzoom: 14, stops: [[14, 0.3], [18, 1.5]] },
    { id: "roads-minor",  classes: ["minor", "service"],             minzoom: 11, stops: [[11, 0.3], [14, 1], [16, 2.5], [18, 7]] },
    { id: "roads-medium", classes: ["secondary", "tertiary"],        minzoom: 8,  stops: [[8, 0.3], [12, 1], [14, 2], [16, 4], [18, 10]] },
    { id: "roads-major",  classes: ["motorway", "trunk", "primary"], minzoom: 5,  stops: [[5, 0.4], [10, 1.2], [14, 3], [16, 6], [18, 14]] }
];

const NOT_TUNNEL = ["!=", ["get", "brunnel"], "tunnel"];

function roadWidthExpression(group, factor) {
    const expression = ["interpolate", ["exponential", 1.5], ["zoom"]];
    group.stops.forEach(function (stop) {
        expression.push(stop[0], stop[1] * factor);
    });
    return expression;
}

function buildMapStyle(colors, widthFactor) {
    const layers = [
        { id: "background", type: "background", paint: { "background-color": colors.terrain } },
        {
            id: "water", type: "fill", source: "omt", "source-layer": "water",
            filter: NOT_TUNNEL,
            paint: { "fill-color": colors.water }
        },
        {
            id: "waterway", type: "line", source: "omt", "source-layer": "waterway",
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
            id: group.id, type: "line", source: "omt", "source-layer": "transportation",
            minzoom: group.minzoom,
            filter: ["all", ["match", ["get", "class"], group.classes, true, false], NOT_TUNNEL],
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": colors.road, "line-width": roadWidthExpression(group, widthFactor) }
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
   LINK DEL DISEÑO
   Todo el diseño se guarda en la dirección (después de #),
   así se puede recargar, retomar o compartir.
========================= */

function encodeDesign(design) {
    const bytes = new TextEncoder().encode(JSON.stringify(design));
    let binary = "";
    bytes.forEach((b) => { binary += String.fromCharCode(b); });
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeDesign(text) {
    const base64 = text.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
}

function readDesignFromUrl() {
    const match = location.hash.match(/^#d=(.+)$/);
    if (!match) return null;
    try {
        return decodeDesign(match[1]);
    } catch (error) {
        console.warn("El link del diseño no se pudo leer:", error);
        return null;
    }
}

const savedDesign = readDesignFromUrl();


/* =========================
   MAPA GEOGRÁFICO
========================= */

const initialView = savedDesign && savedDesign.view
    ? savedDesign.view
    : { lng: state.place.lng, lat: state.place.lat, zoom: 13, bearing: 0 };

const map = new maplibregl.Map({
    container: "map",
    style: buildMapStyle(getColors(), Number(roadWidthSelect.value)),
    center: [initialView.lng, initialView.lat],
    zoom: initialView.zoom,
    bearing: initialView.bearing || 0,
    // El crédito de OpenStreetMap ya va impreso en la lámina (abajo a la derecha)
    attributionControl: false
});

map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

map.on("error", function (event) {
    console.warn("Aviso del mapa:", event && event.error ? event.error.message : event);
});

map.on("move", updateMarkerPreview);

map.on("moveend", function () {
    if (state.mode === "geo") {
        updateCoordinatesText();
    }
    scheduleSave();
});

map.on("click", function (event) {
    if (state.marker.type === "none") return;
    state.marker.lng = event.lngLat.lng;
    state.marker.lat = event.lngLat.lat;
    updateMarkerPreview();
    scheduleSave();
});


/* =========================
   COLORES Y PALETAS
========================= */

function fillPaletteOptions() {
    const palettes = PALETTES[state.mode];
    paletteSelect.innerHTML = "";
    Object.keys(palettes).forEach(function (key) {
        paletteSelect.add(new Option(palettes[key].name, key));
    });
    paletteSelect.add(new Option("Personalizada", "custom"));
    paletteSelect.value = state.palette[state.mode];
}

function applyPalette(name) {
    const palette = PALETTES[state.mode][name];
    if (!palette) return;
    for (const key in palette) {
        if (colorInputs[key]) colorInputs[key].value = palette[key];
    }
    applyColors();
}

function applyColors() {
    const colors = getColors();

    poster.style.backgroundColor = colors.background;
    textElements.title.style.color = colors.text;
    textElements.subtitle.style.color = colors.coords;
    textElements.coords.style.color = colors.coords;
    credit.style.color = colors.coords;
    markerPath.setAttribute("fill", colors.marker);

    // Si el mapa todavía está cargando, se reintenta en el evento "load"
    try {
        map.setPaintProperty("background", "background-color", colors.terrain);
        map.setPaintProperty("water", "fill-color", colors.water);
        map.setPaintProperty("waterway", "line-color", colors.water);
        ROAD_GROUPS.forEach(function (group) {
            map.setPaintProperty(group.id, "line-color", colors.road);
        });
    } catch (error) { /* se reintenta al cargar */ }

    requestSkyDraw();
}

function applyRoadWidth() {
    const factor = Number(roadWidthSelect.value);
    try {
        ROAD_GROUPS.forEach(function (group) {
            map.setPaintProperty(group.id, "line-width", roadWidthExpression(group, factor));
        });
    } catch (error) { /* se reintenta al cargar */ }
}

paletteSelect.addEventListener("change", function () {
    state.palette[state.mode] = paletteSelect.value;
    applyPalette(paletteSelect.value);
});

Object.values(colorInputs).forEach(function (input) {
    input.addEventListener("input", function () {
        paletteSelect.value = "custom";
        state.palette[state.mode] = "custom";
        applyColors();
    });
});

markerColorInput.addEventListener("input", applyColors);
roadWidthSelect.addEventListener("change", applyRoadWidth);

map.on("load", function () {
    applyColors();
    applyRoadWidth();
});


/* =========================
   BÚSQUEDA DE LUGARES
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
        "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&accept-language=es&q=" +
        encodeURIComponent(query);

    const response = await fetch(url);
    if (!response.ok) {
        throw new Error("Respuesta " + response.status);
    }
    const data = await response.json();
    return data.length ? data[0] : null;
}

function regionFrom(place) {
    const address = place.address || {};
    const parts = [address.state || address.region || address.county, address.country].filter(Boolean);
    return parts.join(", ");
}

searchButton.addEventListener("click", async function () {
    const query = cityInput.value.trim();
    if (!query || searchButton.disabled) return;

    searchButton.disabled = true;
    searchButton.textContent = "Buscando…";

    try {
        const place = await searchPlace(query);

        if (!place) {
            alert("No se encontró el lugar. Probá agregando la provincia o el país.");
            return;
        }

        state.place = {
            lat: parseFloat(place.lat),
            lng: parseFloat(place.lon),
            name: place.name || query,
            region: regionFrom(place)
        };
        state.marker.lat = state.place.lat;
        state.marker.lng = state.place.lng;
        updateTimeZone();

        map.jumpTo({ center: [state.place.lng, state.place.lat], zoom: 13 });

        titleInput.value = state.place.name.toUpperCase();
        updateTitle();
        refreshAutoSubtitle();
        updateCoordinatesText();
        resetTextPositions();
        requestSkyDraw();
        scheduleSave();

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

function updateTitle() {
    textElements.title.textContent = titleInput.value.toUpperCase();
}

function updateSubtitle() {
    textElements.subtitle.textContent = subtitleInput.value;
    textElements.subtitle.hidden = !subtitleInput.value.trim();
}

// Subtítulo automático: la región en el mapa geográfico, la fecha en el estelar
function refreshAutoSubtitle() {
    if (state.subtitleCustom) return;
    subtitleInput.value = state.mode === "star" ? formatStarMoment() : state.place.region;
    updateSubtitle();
}

function updateCoordinatesText() {
    let lat = state.place.lat;
    let lng = state.place.lng;
    if (state.mode === "geo") {
        const center = map.getCenter();
        lat = center.lat;
        lng = center.lng;
    }
    textElements.coords.textContent = formatCoordinates(lat, lng);
}

function updateCoordinatesVisibility() {
    textElements.coords.hidden = !showCoordinates.checked;
}

function applyFont() {
    poster.style.setProperty("--font", `"${currentFont()}"`);
    requestSkyDraw();
}

titleInput.addEventListener("input", updateTitle);

subtitleInput.addEventListener("input", function () {
    state.subtitleCustom = subtitleInput.value.trim() !== "";
    updateSubtitle();
});

showCoordinates.addEventListener("change", updateCoordinatesVisibility);
fontSelect.addEventListener("change", applyFont);


/* =========================
   POSICIÓN DE LOS TEXTOS
   Se guardan como fracción de la lámina (0 a 1), así
   no cambian al cambiar el tamaño de la vista previa.
========================= */

function placeTexts() {
    const W = poster.clientWidth;
    const H = poster.clientHeight;
    for (const key in textElements) {
        textElements[key].style.left = state.textPos[key].x * W + "px";
        textElements[key].style.top = state.textPos[key].y * H + "px";
    }
}

function resetTextPositions() {
    state.textPos = defaultTextPositions();
    placeTexts();
    scheduleSave();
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
        offsetX = event.clientX - posterRect.left - state.textPos[key].x * posterRect.width;
        offsetY = event.clientY - posterRect.top - state.textPos[key].y * posterRect.height;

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
        if (!dragging) return;
        dragging = false;
        element.classList.remove("dragging");
        try {
            element.releasePointerCapture(event.pointerId);
        } catch (error) { /* nada */ }
        scheduleSave();
    }

    element.addEventListener("pointerup", stop);
    element.addEventListener("pointercancel", stop);
}

for (const key in textElements) {
    makeDraggable(textElements[key], key);
}
resetTextPosition.addEventListener("click", resetTextPositions);


/* =========================
   MARCADOR
========================= */

function markerSizePreview() {
    return Math.min(poster.clientWidth, poster.clientHeight) * LAYOUT.markerSize;
}

function updateMarkerPreview() {
    const type = state.marker.type;
    const visible = type !== "none" && state.mode === "geo";
    markerPreview.toggleAttribute("hidden", !visible);
    if (!visible) return;

    const shape = MARKERS[type];
    const size = markerSizePreview();
    const point = map.project([state.marker.lng, state.marker.lat]);

    markerPath.setAttribute("d", shape.path);
    markerPath.setAttribute("fill-rule", "evenodd");
    markerPreview.style.width = size + "px";
    markerPreview.style.height = size + "px";
    markerPreview.style.left = point.x - (shape.anchor[0] / 24) * size + "px";
    markerPreview.style.top = point.y - (shape.anchor[1] / 24) * size + "px";
}

function drawMarker(ctx, x, y, size, type, color) {
    const shape = MARKERS[type];
    if (!shape) return;
    const scale = size / 24;
    ctx.save();
    ctx.translate(x - shape.anchor[0] * scale, y - shape.anchor[1] * scale);
    ctx.scale(scale, scale);
    ctx.fillStyle = color;
    ctx.fill(new Path2D(shape.path), "evenodd");
    ctx.restore();
}

document.querySelectorAll("[data-marker]").forEach(function (button) {
    button.addEventListener("click", function () {
        document.querySelectorAll("[data-marker]").forEach((b) => b.classList.remove("active"));
        button.classList.add("active");
        state.marker.type = button.dataset.marker;

        const on = state.marker.type !== "none";
        $("markerColorRow").hidden = !on;
        $("markerHelp").hidden = !on;
        updateMarkerPreview();
        scheduleSave();
    });
});


/* =========================
   MAPA ESTELAR
========================= */

function updateTimeZone() {
    state.timeZone = Sky.timeZoneFor(state.place.lat, state.place.lng);
    timeZoneHelp.textContent = state.timeZone
        ? `Hora local de ${state.place.name} (zona ${state.timeZone.replace(/_/g, " ")}).`
        : "Hora local del lugar elegido.";
}

function skyOptions() {
    const colors = getColors();
    return {
        lat: state.place.lat,
        lng: state.place.lng,
        date: Sky.localToDate(starDate.value || todayString(), starTime.value, state.timeZone),
        shape: state.shape,
        colors: { sky: colors.sky, stars: colors.stars, lines: colors.lines },
        showLines: showConstellations.checked,
        showNames: showConstellationNames.checked,
        showGrid: showGrid.checked,
        font: currentFont()
    };
}

let skyDrawPending = false;

function requestSkyDraw() {
    if (state.mode !== "star" || skyDrawPending) return;
    skyDrawPending = true;
    requestAnimationFrame(function () {
        skyDrawPending = false;
        drawSkyPreview();
    });
}

function drawSkyPreview() {
    const w = sky.clientWidth;
    const h = sky.clientHeight;
    if (!w || !h) return;

    const ratio = window.devicePixelRatio || 1;
    sky.width = Math.round(w * ratio);
    sky.height = Math.round(h * ratio);

    const ctx = sky.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const B = Math.min(poster.clientWidth, poster.clientHeight);
    Sky.draw(ctx, { x: 0, y: 0, w: w, h: h }, B, skyOptions());
}

[starDate, starTime].forEach(function (input) {
    input.addEventListener("change", function () {
        refreshAutoSubtitle();
        requestSkyDraw();
    });
});

[showConstellations, showConstellationNames, showGrid].forEach(function (input) {
    input.addEventListener("change", requestSkyDraw);
});


/* =========================
   VISTA PREVIA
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
    poster.classList.toggle("shape-circle", state.shape === "circle");

    const rect = computeMapRect(W, H, state.shape);
    [mapFrame, sky].forEach(function (el) {
        el.style.left = rect.x + "px";
        el.style.top = rect.y + "px";
        el.style.width = rect.w + "px";
        el.style.height = rect.h + "px";
    });

    placeTexts();
    map.resize();
    updateMarkerPreview();
    requestSkyDraw();
}

new ResizeObserver(layoutPoster).observe(preview);

[posterSizeSelect, posterOrientation, exportFormat].forEach(function (select) {
    select.addEventListener("change", function () {
        setStatus("");
        layoutPoster();
    });
});

document.querySelectorAll("[data-shape]").forEach(function (button) {
    button.addEventListener("click", function () {
        document.querySelectorAll("[data-shape]").forEach((b) => b.classList.remove("active"));
        button.classList.add("active");
        state.shape = button.dataset.shape;
        layoutPoster();
        scheduleSave();
    });
});


/* =========================
   MODOS
========================= */

function setMode(mode, initial = false) {
    if (!initial) {
        if (mode === state.mode) return;
        // Cada modo recuerda sus propios colores de fondo y texto
        state.sharedColors[state.mode] = {};
        SHARED_COLOR_KEYS.forEach((k) => { state.sharedColors[state.mode][k] = colorInputs[k].value; });
    }

    state.mode = mode;

    geographicMode.classList.toggle("active", mode === "geo");
    starMode.classList.toggle("active", mode === "star");

    document.querySelectorAll(".geo-only").forEach((el) => { el.hidden = mode !== "geo"; });
    document.querySelectorAll(".star-only").forEach((el) => { el.hidden = mode !== "star"; });
    mapFrame.hidden = mode !== "geo";
    sky.hidden = mode !== "star";
    credit.hidden = mode !== "geo";

    fillPaletteOptions();

    const saved = state.sharedColors[mode];
    if (saved) {
        SHARED_COLOR_KEYS.forEach((k) => { colorInputs[k].value = saved[k]; });
        applyColors();
    } else if (state.palette[mode] !== "custom") {
        applyPalette(state.palette[mode]);
    } else {
        applyColors();
    }

    if (mode === "star" && !starDate.value) {
        starDate.value = todayString();
    }

    refreshAutoSubtitle();
    updateCoordinatesText();
    layoutPoster();
    scheduleSave();
}

geographicMode.addEventListener("click", () => setMode("geo"));
starMode.addEventListener("click", () => setMode("star"));


/* =========================
   GUARDAR EL DISEÑO EN EL LINK
========================= */

function collectDesign() {
    const center = map.getCenter();
    const sharedNow = {};
    SHARED_COLOR_KEYS.forEach((k) => { sharedNow[k] = colorInputs[k].value; });
    const sharedColors = Object.assign({}, state.sharedColors, { [state.mode]: sharedNow });

    const colors = {};
    for (const key in colorInputs) {
        if (!SHARED_COLOR_KEYS.includes(key)) colors[key] = colorInputs[key].value;
    }

    return {
        v: 1,
        mode: state.mode,
        shape: state.shape,
        place: state.place,
        view: { lng: center.lng, lat: center.lat, zoom: map.getZoom(), bearing: map.getBearing() },
        marker: state.marker,
        markerColor: markerColorInput.value,
        palette: state.palette,
        sharedColors: sharedColors,
        colors: colors,
        roadWidth: roadWidthSelect.value,
        title: titleInput.value,
        subtitle: subtitleInput.value,
        subtitleCustom: state.subtitleCustom,
        font: currentFont(),
        showCoords: showCoordinates.checked,
        textPos: state.textPos,
        size: posterSizeSelect.value,
        orientation: posterOrientation.value,
        format: exportFormat.value,
        starDate: starDate.value,
        starTime: starTime.value,
        sky: { lines: showConstellations.checked, names: showConstellationNames.checked, grid: showGrid.checked }
    };
}

function applyDesign(d) {
    const setIf = (input, value) => { if (value !== undefined && value !== null) input.value = value; };
    const checkIf = (input, value) => { if (typeof value === "boolean") input.checked = value; };

    if (d.place) state.place = d.place;
    if (d.marker) state.marker = d.marker;
    if (d.palette) state.palette = d.palette;
    if (d.sharedColors) state.sharedColors = d.sharedColors;
    if (d.shape) state.shape = d.shape;
    state.subtitleCustom = !!d.subtitleCustom;

    if (d.colors) {
        for (const key in d.colors) {
            if (colorInputs[key]) colorInputs[key].value = d.colors[key];
        }
    }
    setIf(markerColorInput, d.markerColor);
    setIf(roadWidthSelect, d.roadWidth);
    setIf(titleInput, d.title);
    setIf(subtitleInput, d.subtitle);
    setIf(fontSelect, d.font);
    checkIf(showCoordinates, d.showCoords);
    setIf(posterSizeSelect, d.size);
    setIf(posterOrientation, d.orientation);
    setIf(exportFormat, d.format);
    setIf(starDate, d.starDate);
    setIf(starTime, d.starTime);
    if (d.sky) {
        checkIf(showConstellations, d.sky.lines);
        checkIf(showConstellationNames, d.sky.names);
        checkIf(showGrid, d.sky.grid);
    }

    // Botones de forma y marcador
    document.querySelectorAll("[data-shape]").forEach((b) => b.classList.toggle("active", b.dataset.shape === state.shape));
    document.querySelectorAll("[data-marker]").forEach((b) => b.classList.toggle("active", b.dataset.marker === state.marker.type));
    $("markerColorRow").hidden = state.marker.type === "none";
    $("markerHelp").hidden = state.marker.type === "none";

    // Los colores de fondo y texto del modo guardado los carga setMode
    state.textPos = d.textPos || null;
    return d.mode || "geo";
}

let saveTimer = null;

function scheduleSave() {
    if (!state.initialized) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
        try {
            history.replaceState(null, "", "#d=" + encodeDesign(collectDesign()));
        } catch (error) {
            console.warn("No se pudo guardar el diseño en el link:", error);
        }
    }, 400);
}

// Cualquier cambio en el panel actualiza el link
document.querySelector(".controls").addEventListener("input", scheduleSave);
document.querySelector(".controls").addEventListener("change", scheduleSave);

copyLinkButton.addEventListener("click", async function () {
    clearTimeout(saveTimer);
    history.replaceState(null, "", "#d=" + encodeDesign(collectDesign()));
    try {
        await navigator.clipboard.writeText(location.href);
        setStatus("Link copiado. Pegalo donde quieras para volver a este diseño.");
    } catch (error) {
        prompt("Copiá este link:", location.href);
    }
});


/* =========================
   EXPORTAR LÁMINA EN ALTA RESOLUCIÓN
   1. Calcula el tamaño final en píxeles (mm → px a 300 dpi).
   2. Mapa geográfico: crea un segundo mapa invisible, del mismo
      tamaño que la vista previa pero con más densidad de píxeles.
      Mapa estelar: lo vuelve a dibujar al tamaño final.
   3. Dibuja fondo, mapa, marcador, textos y crédito.
   4. Descarga PNG o PDF.
========================= */

function mmToPx(mm, dpi) {
    return Math.round((mm / 25.4) * dpi);
}

function nextFrame() {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

const MAP_TIMEOUT_MESSAGE = "El mapa tardó demasiado en cargar. Revisá tu conexión e intentá de nuevo.";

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
            reject(new Error(MAP_TIMEOUT_MESSAGE));
        }, 60000);

        try {
            offMap = new maplibregl.Map({
                container: container,
                style: buildMapStyle(colors, Number(roadWidthSelect.value)),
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
    if (!spacing) {
        ctx.textAlign = "center";
        ctx.fillText(text, centerX, centerY);
        return;
    }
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

async function loadFonts(B) {
    const family = currentFont();
    await Promise.all([
        document.fonts.load(`700 ${Math.round(B * 0.06)}px "${family}"`),
        document.fonts.load(`500 ${Math.round(B * 0.02)}px "${family}"`),
        document.fonts.load(`400 ${Math.round(B * 0.02)}px "${family}"`)
    ]);
}

async function buildPosterCanvas(dpi) {
    const mm = getPosterMm();
    const W = mmToPx(mm.w, dpi);
    const H = mmToPx(mm.h, dpi);
    const B = Math.min(W, H);
    const colors = getColors();
    const family = currentFont();

    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
        throw new Error("lienzo");
    }

    await loadFonts(B);

    // 1. Fondo
    ctx.fillStyle = colors.background;
    ctx.fillRect(0, 0, W, H);

    // 2. Mapa
    const rect = computeMapRect(W, H, state.shape);

    if (state.mode === "geo") {
        const scale = rect.w / mapFrame.clientWidth;
        const mapCanvas = await renderMapOffscreen(mapFrame.clientWidth, mapFrame.clientHeight, scale, colors);

        ctx.save();
        if (state.shape === "circle") {
            ctx.beginPath();
            ctx.ellipse(rect.x + rect.w / 2, rect.y + rect.h / 2, rect.w / 2, rect.h / 2, 0, 0, Math.PI * 2);
            ctx.clip();
        }
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(mapCanvas, rect.x, rect.y, rect.w, rect.h);
        ctx.restore();

        // Marcador
        if (state.marker.type !== "none") {
            const point = map.project([state.marker.lng, state.marker.lat]);
            drawMarker(ctx, rect.x + point.x * scale, rect.y + point.y * scale, B * LAYOUT.markerSize, state.marker.type, colors.marker);
        }
    } else {
        Sky.draw(ctx, rect, B, skyOptions());
    }

    // 3. Textos
    ctx.textBaseline = "middle";

    const texts = {
        title: textElements.title.hidden ? "" : textElements.title.textContent.trim(),
        subtitle: textElements.subtitle.hidden ? "" : textElements.subtitle.textContent.trim(),
        coords: textElements.coords.hidden ? "" : textElements.coords.textContent.trim()
    };
    const textColors = { title: colors.text, subtitle: colors.coords, coords: colors.coords };

    for (const key in texts) {
        if (!texts[key]) continue;
        const style = TEXT_STYLES[key];
        ctx.fillStyle = textColors[key];
        ctx.font = `${style.weight} ${B * style.size}px "${family}", sans-serif`;
        drawSpacedText(ctx, texts[key], state.textPos[key].x * W, state.textPos[key].y * H, B * style.spacing);
    }

    // 4. Crédito obligatorio de OpenStreetMap (solo mapa geográfico)
    if (state.mode === "geo") {
        ctx.globalAlpha = 0.8;
        ctx.fillStyle = colors.coords;
        ctx.font = `400 ${B * LAYOUT.creditSize}px "Poppins", sans-serif`;
        ctx.textAlign = "right";
        ctx.fillText(CREDIT_TEXT, W - B * LAYOUT.creditRight, H - B * LAYOUT.creditBottom);
        ctx.globalAlpha = 1;
    }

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
    const kind = state.mode === "star" ? "cielo" : "mapa";
    const baseName = `maparte-${kind}-${slugify(textElements.title.textContent)}-${getPosterMm().label}`;

    try {
        let result = null;
        let blob = null;

        for (const dpi of DPI_STEPS) {
            try {
                result = await buildPosterCanvas(dpi);
                const type = format === "pdf" ? "image/jpeg" : "image/png";
                blob = await canvasToBlob(result.canvas, type, 0.95);
                if (blob && blob.size > 1000) break;
            } catch (error) {
                if (error.message === MAP_TIMEOUT_MESSAGE) throw error;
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
   INICIO
========================= */

(function init() {
    let startMode = "geo";

    if (savedDesign) {
        startMode = applyDesign(savedDesign);
    } else {
        titleInput.value = state.place.name.toUpperCase();
        subtitleInput.value = state.place.region;
    }

    if (!starDate.value) {
        starDate.value = todayString();
    }
    if (!state.textPos) {
        state.textPos = defaultTextPositions();
    }

    updateTimeZone();
    applyFont();
    updateTitle();
    updateSubtitle();
    updateCoordinatesVisibility();

    state.mode = startMode;
    setMode(startMode, true);
    state.initialized = true;
})();
