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
   DATOS DE LA TIENDA (completar)
========================= */

const SHOP = {
    // Número de WhatsApp de Maparte: código de país + área + número, sin "+" ni espacios.
    // Ejemplo: "5492804123456". Vacío = WhatsApp deja elegir a quién mandarlo.
    whatsapp: "5492804257629",

    // Links a los productos en la tienda online (Tiendanube), uno por tamaño.
    // Vacío = no se muestra el botón "Ir a pagar".
    storeLinks: { a5: "", a4: "", a3: "" },

    // Dirección pública de la app (se usa en los links de los pedidos)
    publicUrl: "https://manugonzalez03.github.io/maparte/"
};

// Acceso Maparte: huella (SHA-256) de la clave. La clave no se guarda en el código.
const ADMIN_HASH = "a085dadb5b83a71a3bdf9daa927d8d9569201fa154cec1db0a96ff6bf7ebfeb4";


/* =========================
   CONFIGURACIÓN
========================= */

// Teselas vectoriales de OpenFreeMap (datos de OpenStreetMap)
const TILES_URL = "https://tiles.openfreemap.org/planet";

// Tamaños de lámina en milímetros (vertical: ancho × alto)
const POSTER_SIZES = {
    "a5": { w: 148, h: 210, label: "A5" },
    "a4": { w: 210, h: 297, label: "A4" },
    "a3": { w: 297, h: 420, label: "A3" }
};

// Resolución de impresión. Si el navegador no puede con 300 dpi
// (láminas grandes o celulares), prueba con las siguientes.
const DPI_STEPS = [300, 200, 150];

// Lado máximo del lienzo del mapa al exportar (límite seguro de memoria)
const MAX_MAP_CANVAS = 8192;

// Paletas prearmadas para cada modo
const PALETTES = {
    geo: {
        blanco: { name: "Blanca", background: "#FFFFFF", terrain: "#FFFFFF", water: "#D6D6D6", road: "#1A1A1A", text: "#1A1A1A", coords: "#777777" },
        negro:  { name: "Negra",  background: "#111111", terrain: "#111111", water: "#2E2E2E", road: "#F2F2F2", text: "#FFFFFF", coords: "#A0A0A0" }
    },
    star: {
        blanco: { name: "Blanca", background: "#FFFFFF", sky: "#FFFFFF", stars: "#1A1A1A", lines: "#4A4A4A", names: "#4A4A4A", signs: "#1A1A1A", text: "#1A1A1A", coords: "#777777" },
        negro:  { name: "Negra",  background: "#111111", sky: "#111111", stars: "#FFFFFF", lines: "#BDBDBD", names: "#BDBDBD", signs: "#FFFFFF", text: "#FFFFFF", coords: "#A0A0A0" }
    }
};

// Punto de partida al elegir "Personalizada" por primera vez (los colores de Maparte)
const CUSTOM_START = {
    geo:  { background: "#FFF9FB", terrain: "#E8E8E8", water: "#A9DDD6", road: "#D982A6", text: "#333333", coords: "#888888" },
    star: { background: "#FFF9FB", sky: "#1E2240", stars: "#FFFFFF", lines: "#D982A6", names: "#D982A6", signs: "#333333", text: "#333333", coords: "#888888" }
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
    extra:    { size: 0.026, spacing: 0.002, weight: 400 },
    coords:   { size: 0.022, spacing: 0,     weight: 400 }
};

// Posición inicial de los textos: x como fracción del ancho,
// y como distancia desde arriba (o desde abajo) en unidades de B
const DEFAULT_TEXT_LAYOUT = {
    title:    { x: 0.5, top: 0.085 },
    subtitle: { x: 0.5, top: 0.145 },
    extra:    { x: 0.5, bottom: 0.135 },
    coords:   { x: 0.5, bottom: 0.08 },
    signs:    { x: 0.5, bottom: 0.14 }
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


// Corazón en coordenadas de 0 a 1 (los mismos números que los recortes de index.html).
// Cada tramo es una curva: [control 1, control 2, punto final]
const HEART = {
    left:  [[0.5, 1, 0.4275, 0.9281, 0.4275, 0.9281], [0.17, 0.6736, 0, 0.5057, 0, 0.2997], [0, 0.1319, 0.121, 0, 0.275, 0], [0.362, 0, 0.4455, 0.0441, 0.5, 0.1139]],
    right: [[0.5545, 0.0441, 0.638, 0, 0.725, 0], [0.879, 0, 1, 0.1319, 1, 0.2997], [1, 0.5057, 0.83, 0.6736, 0.5725, 0.9281], [0.5725, 0.9281, 0.5, 1, 0.5, 1]]
};
// Proporción del corazón (ancho / alto), para que no se estire
const HEART_RATIO = 1.09;

// Plantillas por ocasión: arman el diseño de un toque
const PRESETS = {
    nacimiento:  { mode: "star", shape: "circle", photo: false, font: "Cormorant Garamond", palette: "blanco", title: "SOFÍA",      extra: "El cielo del día que llegaste" },
    sanvalentin: { mode: "star", shape: "heart",  photo: false, font: "Playfair Display",   palette: "blanco", title: "ANA & JUAN", extra: "Bajo este cielo empezó todo" },
    madre:       { mode: "geo",  shape: "heart",  photo: false, font: "Cormorant Garamond", palette: "blanco", title: "MAMÁ",       extra: "Donde empezó nuestra historia" },
    padre:       { mode: "geo",  shape: "circle", photo: false, font: "Montserrat",         palette: "negro",   title: "PAPÁ",       extra: "El lugar donde crecimos juntos" },
    aniversario: { mode: "geo",  shape: "heart",  photo: false, font: "Playfair Display",   palette: "blanco", title: "10 AÑOS",    extra: "El lugar donde nos conocimos" },
    amistad:     { mode: "geo",  shape: "square", photo: false, font: "Josefin Sans",       palette: "blanco",  title: "AMIGAS",     extra: "Donde nos encontramos" },
    navidad:     { mode: "star", shape: "circle", photo: false, font: "Playfair Display",   palette: "negro",   title: "NAVIDAD",    extra: "El cielo de la Nochebuena", christmas: true }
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
    names: $("nameColor"),
    signs: $("signColor"),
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
const orderButton = $("orderButton");
const adminLink = $("adminLink");
const watermark = $("watermark");
const orderDialog = $("orderDialog");

const preview = $("preview");
const poster = $("poster");
const mapFrame = $("mapFrame");
const sky = $("sky");
const markerPreview = $("markerPreview");
const markerPath = $("markerPath");
const credit = $("credit");

const textElements = {
    signs: $("posterSigns"),
    title: $("posterTitle"),
    subtitle: $("posterSubtitle"),
    coords: $("coordinates")
};
let extraElements = [];   // textos libres que se suman en la lámina

const photoLayer = $("photoLayer");
const photoEnabled = $("photoEnabled");
const photoControls = $("photoControls");
const photoInput = $("photoInput");
const photoButton = $("photoButton");
const photoZoom = $("photoZoom");
const photoSwap = $("photoSwap");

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
    extraTexts: [{ text: "", angle: 0, stack: false, font: "" }],   // textos libres
    // Cómo se ve cada texto: tipografía propia ("" = la de la lámina), giro en grados y letras apiladas
    textLook: {
        title: { font: "", angle: 0, stack: false },
        subtitle: { font: "", angle: 0, stack: false },
        coords: { font: "", angle: 0, stack: false }
    },
    // Efectos del texto: contorno y fondo, con transparencia (alpha 0 a 1)
    textFx: {
        outline: { on: false, color: "#FFFFFF", width: "normal", alpha: 1 },
        bg: { on: false, color: "#FFFFFF", alpha: 0.7 },
        apply: "todos"
    },
    signs: { sun: "", asc: "", moon: "", weight: "normal" },          // signos del mapa estelar
    textPos: null,                       // se calcula al iniciar
    palette: { geo: "blanco", star: "blanco" },
    customColors: { geo: null, star: null },
    sharedColors: { geo: null, star: null },
    subtitleCustom: false,               // true si la persona escribió su propio subtítulo
    // Foto compartida: side = lado de la foto; ox/oy = encuadre (-1 a 1)
    photo: { enabled: false, side: "right", zoom: 1, ox: 0, oy: 0, img: null },
    focus: null,                         // lugar en el centro de la parte del mapa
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
    const size = POSTER_SIZES[posterSizeSelect.value] || POSTER_SIZES.a4;
    if (posterOrientation.value === "horizontal") {
        return { w: size.h, h: size.w, label: size.label };
    }
    return { w: size.w, h: size.h, label: size.label };
}

function currentFont() {
    return fontSelect.value || "Poppins";
}

// Tipografías cursivas: sin mayúsculas forzadas ni separación entre letras (cortan el trazo)
const SCRIPT_FONTS = new Set(["Great Vibes", "Dancing Script"]);

function isScriptFont() {
    return SCRIPT_FONTS.has(currentFont());
}

// "puerto madryn" → "Puerto Madryn"
function capitalizeWords(text) {
    return String(text).toLowerCase().replace(/(^|[\s\-'’(])(\p{L})/gu, (m, sep, letter) => sep + letter.toUpperCase());
}

// Título automático (el nombre del lugar): en mayúsculas con las tipografías comunes,
// solo con la primera letra en mayúscula con las cursivas
function autoTitle(name) {
    const font = fontForLook("title", state.textLook.title);
    return SCRIPT_FONTS.has(font) ? capitalizeWords(name) : String(name).toUpperCase();
}

function textStyle(key) {
    const base = TEXT_STYLES[key];
    if (!isScriptFont() || key === "coords") return base;
    return { size: base.size * (key === "title" ? 1.35 : 1.2), spacing: 0, weight: 400 };
}

function textFamily(key) {
    return key === "coords" && isScriptFont() ? "Poppins" : currentFont();
}

/* ---------- Cada texto con su tipografía, su giro y letras apiladas ---------- */

function newLook() {
    return { font: "", angle: 0, stack: false };
}

// look: el de un texto fijo (título, subtítulo, coordenadas) o el de un texto libre
function lookFor(key, index) {
    if (key === "extra") return state.extraTexts[index] || newLook();
    return state.textLook[key] || newLook();
}

// Tipografía de un texto: la suya, o la de la lámina
function fontForLook(key, look) {
    return (look && look.font) || textFamily(key);
}

// Tamaño, peso y separación según la tipografía de ese texto
function styleForFont(key, font) {
    const base = TEXT_STYLES[key];
    if (!SCRIPT_FONTS.has(font)) return base;
    return { size: base.size * (key === "title" ? 1.35 : 1.2), spacing: 0, weight: 400 };
}

// Aplica la tipografía, el giro y las letras apiladas a un texto de la vista previa
function applyLook(el, key, look) {
    const font = fontForLook(key, look);
    const st = styleForFont(key, font);
    const pb = (f) => `calc(var(--pb) * ${f})`;
    el.style.fontFamily = `"${font}", sans-serif`;
    el.style.fontSize = pb(st.size);
    el.style.fontWeight = st.weight;
    el.style.letterSpacing = pb(st.spacing);
    // letter-spacing deja espacio después de la última letra: se compensa del otro lado
    el.style.paddingLeft = look.stack ? "0" : pb(st.spacing);
    el.style.paddingTop = look.stack ? pb(st.spacing) : "0";
    el.style.writingMode = look.stack ? "vertical-rl" : "";
    el.style.textOrientation = look.stack ? "upright" : "";
    el.style.transform = `translate(-50%, -50%) rotate(${look.angle || 0}deg)`;
}

function applyAllLooks() {
    applyLook(textElements.title, "title", state.textLook.title);
    applyLook(textElements.subtitle, "subtitle", state.textLook.subtitle);
    applyLook(textElements.coords, "coords", state.textLook.coords);
    extraElements.forEach((el, i) => applyLook(el, "extra", state.extraTexts[i]));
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

    if (shape === "heart") {
        const w = Math.min(availW, availH * HEART_RATIO);
        const h = w / HEART_RATIO;
        return { x: (W - w) / 2, y: top + (availH - h) / 2, w: w, h: h };
    }

    return { x: margin, y: top, w: availW, h: availH };
}

/* =========================
   FORMAS COMPARTIDAS (mapa + foto)
========================= */

// Qué parte de la forma ocupa el mapa y cuál la foto
function mapPart() {
    if (!state.photo.enabled) return "full";
    return state.photo.side === "right" ? "left" : "right";
}

function photoPart() {
    return state.photo.side;
}

// Centro de la parte visible del mapa (en px dentro del marco del mapa)
function mapFocusPoint() {
    const w = mapFrame.clientWidth;
    const h = mapFrame.clientHeight;
    const part = mapPart();
    const x = part === "left" ? w / 4 : part === "right" ? (w * 3) / 4 : w / 2;
    return { x: x, y: h / 2 };
}

function mapFocusLngLat() {
    const p = mapFocusPoint();
    return map.unproject([p.x, p.y]);
}

// Lleva un lugar al centro de la parte del mapa
function centerMapOn(lngLat, zoom) {
    const focus = mapFocusPoint();
    map.easeTo({
        center: lngLat,
        zoom: zoom === undefined ? map.getZoom() : zoom,
        offset: [focus.x - mapFrame.clientWidth / 2, 0],
        duration: 0
    });
}

// Cambia la forma o la foto sin perder el lugar que se estaba mirando
// (state.focus guarda ese lugar: lo actualiza el mapa cuando lo movés)
function keepMapFocus(change) {
    change();
    refocusMap();
}

function refocusMap() {
    if (state.mode === "geo" && state.focus && mapFrame.clientWidth > 0) {
        centerMapOn([state.focus.lng, state.focus.lat]);
    }
}

// Recorte para la vista previa (usa los clipPath de index.html)
function clipCss(shape, part) {
    if (part === "full") {
        return shape === "heart" ? "url(#clip-heart)" : "";
    }
    const kind = shape === "heart" ? "heart" : shape === "circle" ? "circle" : "rect";
    return `url(#clip-${kind}-${part})`;
}

function setClip(element, value) {
    element.style.clipPath = value;
    element.style.webkitClipPath = value;
}

// Traza la forma (o una mitad) en un lienzo, para recortar al exportar
function traceShape(ctx, rect, shape, part) {
    const X = (u) => rect.x + u * rect.w;
    const Y = (v) => rect.y + v * rect.h;
    const curve = (c) => ctx.bezierCurveTo(X(c[0]), Y(c[1]), X(c[2]), Y(c[3]), X(c[4]), Y(c[5]));

    ctx.beginPath();

    if (shape === "heart") {
        if (part === "right") {
            ctx.moveTo(X(0.5), Y(0.1139));
            HEART.right.forEach(curve);
        } else {
            ctx.moveTo(X(0.5), Y(1));
            HEART.left.forEach(curve);
            if (part === "full") HEART.right.forEach(curve);
        }
        ctx.closePath();
        return;
    }

    if (shape === "circle") {
        const cx = X(0.5);
        const cy = Y(0.5);
        if (part === "full") {
            ctx.ellipse(cx, cy, rect.w / 2, rect.h / 2, 0, 0, Math.PI * 2);
        } else {
            ctx.moveTo(cx, rect.y);
            ctx.ellipse(cx, cy, rect.w / 2, rect.h / 2, 0, -Math.PI / 2, Math.PI / 2, part === "left");
            ctx.closePath();
        }
        return;
    }

    const x = part === "right" ? X(0.5) : rect.x;
    const w = part === "full" ? rect.w : rect.w / 2;
    ctx.rect(x, rect.y, w, rect.h);
}


/* =========================
   FOTO
========================= */

function photoRegion(rect) {
    const half = rect.w / 2;
    return { x: photoPart() === "right" ? rect.x + half : rect.x, y: rect.y, w: half, h: rect.h };
}

// Ubicación de la foto: cubre su mitad, con zoom y encuadre
function photoGeometry(region) {
    const img = state.photo.img;
    const scale = Math.max(region.w / img.width, region.h / img.height) * state.photo.zoom;
    const dw = img.width * scale;
    const dh = img.height * scale;
    const spareX = (dw - region.w) / 2;
    const spareY = (dh - region.h) / 2;
    return {
        x: region.x + region.w / 2 - dw / 2 - state.photo.ox * spareX,
        y: region.y + region.h / 2 - dh / 2 - state.photo.oy * spareY,
        dw, dh, spareX, spareY
    };
}

function drawPhoto(ctx, rect, B) {
    const region = photoRegion(rect);

    ctx.save();
    traceShape(ctx, rect, state.shape, photoPart());
    ctx.clip();

    if (state.photo.img) {
        const g = photoGeometry(region);
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(state.photo.img, g.x, g.y, g.dw, g.dh);
    } else {
        // Lugar reservado hasta que se elija una foto
        ctx.fillStyle = "#ECE7E9";
        ctx.fillRect(region.x, region.y, region.w, region.h);
        ctx.fillStyle = "#A39BA0";
        ctx.font = `500 ${B * 0.024}px "Poppins", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("Tu foto acá", region.x + region.w / 2, region.y + region.h * 0.52);
    }

    ctx.restore();
}

function drawPhotoPreview() {
    if (!state.photo.enabled) return;
    const w = photoLayer.clientWidth;
    const h = photoLayer.clientHeight;
    if (!w || !h) return;

    const ratio = window.devicePixelRatio || 1;
    photoLayer.width = Math.round(w * ratio);
    photoLayer.height = Math.round(h * ratio);

    const ctx = photoLayer.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    drawPhoto(ctx, { x: 0, y: 0, w: w, h: h }, Math.min(poster.clientWidth, poster.clientHeight));
}


// Posiciones por defecto de los textos, como fracción de la lámina
function defaultTextPositions() {
    const mm = getPosterMm();
    const H = mm.h / Math.min(mm.w, mm.h);   // alto en unidades de B
    const positions = {};
    const W = mm.w / Math.min(mm.w, mm.h);   // ancho en unidades de B
    for (const key in DEFAULT_TEXT_LAYOUT) {
        const d = DEFAULT_TEXT_LAYOUT[key];
        const yB = d.top !== undefined ? d.top : H - d.bottom;
        const x = d.right !== undefined ? (W - d.right) / W : d.x;
        positions[key] = { x: x, y: yB / H };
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

// Versión comprimida del link (más corta, para los pedidos por WhatsApp)
const roundNumbers = (key, value) => (typeof value === "number" ? Math.round(value * 1e6) / 1e6 : value);

function bytesToBase64Url(bytes) {
    let binary = "";
    bytes.forEach((b) => { binary += String.fromCharCode(b); });
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function encodeDesignShort(design) {
    const json = JSON.stringify(design, roundNumbers);
    if (typeof CompressionStream === "undefined") {
        return "d=" + bytesToBase64Url(new TextEncoder().encode(json));
    }
    const stream = new Blob([json]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    return "z=" + bytesToBase64Url(bytes);
}

// Si el link viene comprimido (#z=), se descomprime y se recarga la página con el diseño
(function expandShortLink() {
    const match = location.hash.match(/^#z=(.+)$/);
    if (!match || typeof DecompressionStream === "undefined") return;
    const base64 = match[1].replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    new Response(stream).text()
        .then(function (json) {
            history.replaceState(null, "", "#d=" + encodeDesign(JSON.parse(json)));
            location.reload();
        })
        .catch((error) => console.warn("El link del diseño no se pudo leer:", error));
})();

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

map.on("moveend", function (event) {
    // Solo cuando la persona mueve el mapa (no al redimensionar ni al recentrar desde el código)
    if (event.originalEvent && state.mode === "geo" && mapFrame.clientWidth > 0) {
        const focus = mapFocusLngLat();
        state.focus = { lng: focus.lng, lat: focus.lat };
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
    // Diseños viejos con paletas que ya no existen: se mantienen sus colores como "Personalizada"
    if (state.palette[state.mode] !== "custom" && !palettes[state.palette[state.mode]]) {
        state.palette[state.mode] = "custom";
    }
    paletteSelect.value = state.palette[state.mode];
    syncStyleUi();
}

// Marca el botón de estilo elegido y muestra los colores solo en "Personalizada"
function syncStyleUi() {
    const current = state.palette[state.mode];
    document.querySelectorAll("[data-style]").forEach(function (btn) {
        btn.classList.toggle("active", btn.dataset.style === current);
    });
    $("customColors").hidden = current !== "custom";
}

function currentColorValues() {
    const out = {};
    Object.keys(colorInputs).forEach((k) => { out[k] = colorInputs[k].value; });
    return out;
}

document.querySelectorAll("[data-style]").forEach(function (btn) {
    btn.addEventListener("click", function () {
        const style = btn.dataset.style;
        const mode = state.mode;
        if (style === state.palette[mode]) return;
        if (state.palette[mode] === "custom") state.customColors[mode] = currentColorValues();
        state.palette[mode] = style;
        paletteSelect.value = style;
        if (style === "custom") {
            const start = state.customColors[mode] || CUSTOM_START[mode];
            Object.keys(start).forEach((k) => { if (colorInputs[k]) colorInputs[k].value = start[k]; });
            applyColors();
        } else {
            applyPalette(style);
        }
        syncStyleUi();
        scheduleSave();
    });
});

/* ---------- Efectos del texto ---------- */

// Grosor del contorno y relleno del fondo, en proporción al tamaño de la letra
const FX_OUTLINE_EM = { fino: 0.035, normal: 0.07, grueso: 0.12 };
const FX_BG_PAD = { x: 0.3, y: 0.3, radius: 0.3 };

function fxRgba(hex, alpha) {
    const v = parseInt(hex.slice(1), 16);
    return `rgba(${(v >> 16) & 255}, ${(v >> 8) & 255}, ${v & 255}, ${alpha})`;
}

function fxTargets() {
    return state.textFx.apply === "titulo" ? ["title"] : ["title", "subtitle", "coords", "extra"];
}

function applyTextFx() {
    const fx = state.textFx;
    const targets = fxTargets();
    const elements = [["title", textElements.title], ["subtitle", textElements.subtitle], ["coords", textElements.coords]]
        .concat(extraElements.map((el) => ["extra", el]));
    elements.forEach(function ([key, el]) {
        const on = targets.includes(key);
        if (on && fx.outline.on) {
            el.classList.add("has-fx-outline");
            el.style.webkitTextStroke = `${FX_OUTLINE_EM[fx.outline.width] * 2}em ${fxRgba(fx.outline.color, fx.outline.alpha)}`;
        } else {
            el.classList.remove("has-fx-outline");
            el.style.webkitTextStroke = "";
        }
        if (on && fx.bg.on) {
            const color = fxRgba(fx.bg.color, fx.bg.alpha);
            el.style.backgroundColor = color;
            // La sombra sin desenfoque agranda el fondo sin mover el texto de lugar
            el.style.boxShadow = `0 0 0 ${FX_BG_PAD.y}em ${color}`;
            el.style.borderRadius = `${FX_BG_PAD.radius * 0.5}em`;
        } else {
            el.style.backgroundColor = "";
            el.style.boxShadow = "";
            el.style.borderRadius = "";
        }
    });
}

// Dibuja un texto con sus efectos en la lámina final (mismo cálculo que la vista previa)
function drawTextWithFx(ctx, text, cx, cy, spacing, fontPx, color, withFx) {
    const fx = state.textFx;
    if (withFx && fx.bg.on) {
        let width;
        if (spacing) {
            const chars = Array.from(text);
            width = chars.reduce((a, c) => a + ctx.measureText(c).width, 0) + spacing * Math.max(chars.length - 1, 0);
        } else {
            width = ctx.measureText(text).width;
        }
        const h = fontPx * 1.15 + fontPx * FX_BG_PAD.y * 2;
        const w = width + fontPx * FX_BG_PAD.x * 2;
        ctx.save();
        ctx.fillStyle = fxRgba(fx.bg.color, fx.bg.alpha);
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(cx - w / 2, cy - h / 2, w, h, fontPx * FX_BG_PAD.radius);
        else ctx.rect(cx - w / 2, cy - h / 2, w, h);
        ctx.fill();
        ctx.restore();
    }
    if (withFx && fx.outline.on) {
        ctx.save();
        ctx.strokeStyle = fxRgba(fx.outline.color, fx.outline.alpha);
        ctx.lineWidth = fontPx * FX_OUTLINE_EM[fx.outline.width] * 2;
        ctx.lineJoin = "round";
        ctx.miterLimit = 2;
        drawSpacedText(ctx, text, cx, cy, spacing, true);
        ctx.restore();
    }
    ctx.fillStyle = color;
    drawSpacedText(ctx, text, cx, cy, spacing);
}

function setupTextFx() {
    const els = {
        outlineOn: $("fxOutlineOn"), outlineColor: $("fxOutlineColor"), outlineWidth: $("fxOutlineWidth"), outlineAlpha: $("fxOutlineAlpha"),
        bgOn: $("fxBgOn"), bgColor: $("fxBgColor"), bgAlpha: $("fxBgAlpha"), apply: $("fxApply")
    };
    function syncUi() {
        const fx = state.textFx;
        els.outlineOn.checked = fx.outline.on;
        els.outlineColor.value = fx.outline.color;
        els.outlineWidth.value = fx.outline.width;
        els.outlineAlpha.value = Math.round((1 - fx.outline.alpha) * 100);
        els.bgOn.checked = fx.bg.on;
        els.bgColor.value = fx.bg.color;
        els.bgAlpha.value = Math.round((1 - fx.bg.alpha) * 100);
        els.apply.value = fx.apply;
        $("fxOutlineAlphaValue").textContent = els.outlineAlpha.value + "%";
        $("fxBgAlphaValue").textContent = els.bgAlpha.value + "%";
        $("fxOutlineOptions").hidden = !fx.outline.on;
        $("fxBgOptions").hidden = !fx.bg.on;
        $("fxApplyRow").hidden = !(fx.outline.on || fx.bg.on);
    }
    function read() {
        const fx = state.textFx;
        fx.outline.on = els.outlineOn.checked;
        fx.outline.color = els.outlineColor.value;
        fx.outline.width = els.outlineWidth.value;
        fx.outline.alpha = 1 - els.outlineAlpha.value / 100;
        fx.bg.on = els.bgOn.checked;
        fx.bg.color = els.bgColor.value;
        fx.bg.alpha = 1 - els.bgAlpha.value / 100;
        fx.apply = els.apply.value;
        syncUi();
        applyTextFx();
        scheduleSave();
    }
    Object.values(els).forEach((el) => el.addEventListener("input", read));
    Object.values(els).forEach((el) => el.addEventListener("change", read));
    // Elegir un color prende el efecto
    els.outlineColor.addEventListener("input", () => { if (!els.outlineOn.checked) { els.outlineOn.checked = true; read(); } });
    els.bgColor.addEventListener("input", () => { if (!els.bgOn.checked) { els.bgOn.checked = true; read(); } });
    return syncUi;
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
    textElements.signs.style.color = colors.signs;

    poster.style.backgroundColor = colors.background;
    textElements.title.style.color = colors.text;
    textElements.subtitle.style.color = colors.coords;
    extraElements.forEach((el) => { el.style.color = colors.text; });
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
        syncStyleUi();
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
        "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&addressdetails=1&accept-language=es&q=" +
        encodeURIComponent(query);

    const response = await fetch(url);
    if (!response.ok) {
        throw new Error("Respuesta " + response.status);
    }
    return await response.json();
}

// Nombre limpio del lugar: "Municipio de Puerto Madryn" → "Puerto Madryn"
function placeNameFrom(place, fallback) {
    const address = place.address || {};
    const name = address.city || address.town || address.village || address.hamlet || place.name || fallback;
    return String(name).replace(/^(municipio|municipalidad|partido|departamento|ciudad|comuna)\s+de\s+/i, "").trim();
}

function regionFrom(place) {
    const address = place.address || {};
    const parts = [address.state || address.region || address.county, address.country].filter(Boolean);
    return parts.join(", ");
}

// Cambia el lugar de la lámina (búsqueda o lugar destacado)
function setPlace(place, zoom) {
    const previousName = state.place.name;
    state.place = place;
    state.marker.lat = place.lat;
    state.marker.lng = place.lng;
    updateTimeZone();

    state.focus = { lng: place.lng, lat: place.lat };
    centerMapOn([place.lng, place.lat], zoom);

    // El título cambia solo si era el nombre del lugar anterior (no pisa "ANA & JUAN")
    const currentTitle = titleInput.value.trim().toUpperCase();
    if (!currentTitle || currentTitle === (previousName || "").toUpperCase()) {
        titleInput.value = autoTitle(place.name);
        updateTitle();
    }
    refreshAutoSubtitle();
    updateCoordinatesText();
    resetTextPositions();
    requestSkyDraw();
    scheduleSave();
}

/* ---------- Lista de sugerencias ----------
   Mientras se escribe: Photon (servicio de OpenStreetMap pensado para
   sugerencias). Al tocar "Buscar lugar" o Enter: Nominatim, que entiende
   mejor nombres en castellano ("Nueva York") y direcciones. */

const suggestionList = $("placeSuggestions");
let suggestions = [];
let activeSuggestion = -1;
let suggestTimer = null;
let suggestController = null;
let closeTimer = null;

function zoomForType(type) {
    if (type === "house" || type === "street" || type === "building") return 16;
    if (type === "district" || type === "locality" || type === "suburb" || type === "neighbourhood") return 14;
    if (type === "county" || type === "state") return 9;
    if (type === "country") return 5;
    return 13;
}

function fromPhoton(feature) {
    const p = feature.properties || {};
    const [lng, lat] = feature.geometry.coordinates;
    const isAddress = p.type === "house" || p.type === "street";
    const street = p.street ? (p.street + (p.housenumber ? " " + p.housenumber : "")) : "";
    const label = isAddress ? (street || p.name) : p.name;
    const city = p.city || p.town || p.village || p.county;
    const name = isAddress ? (city || p.name) : p.name;
    const kind = p.type === "state" ? "Provincia o estado" : p.type === "country" ? "País" : "";
    const detail = [kind, isAddress ? city : (p.city && p.city !== p.name ? p.city : ""), p.state, p.country]
        .filter((x, i, a) => x && a.indexOf(x) === i && x !== label).join(", ");
    return { lat, lng, name, region: [p.state, p.country].filter(Boolean).filter((x) => x !== name).join(", "), label, detail, zoom: zoomForType(p.type) };
}

function fromNominatim(place, query) {
    const a = place.address || {};
    const isAddress = !!a.road && (place.addresstype === "house" || place.addresstype === "building" || place.addresstype === "road" || a.house_number);
    const name = placeNameFrom(place, query);
    const label = isAddress ? (a.road + (a.house_number ? " " + a.house_number : "")) : name;
    const kind = place.addresstype === "state" ? "Provincia o estado" : place.addresstype === "country" ? "País" : "";
    const detail = [kind, isAddress ? name : "", a.state || a.region || a.county, a.country]
        .filter((x, i, arr) => x && arr.indexOf(x) === i && x !== label).join(", ");
    return {
        lat: parseFloat(place.lat), lng: parseFloat(place.lon),
        name, region: regionFrom(place), label, detail,
        zoom: isAddress ? 16 : zoomForType(place.addresstype)
    };
}

function closeSuggestions() {
    suggestionList.hidden = true;
    suggestionList.innerHTML = "";
    cityInput.setAttribute("aria-expanded", "false");
    suggestions = [];
    activeSuggestion = -1;
}

function showSuggestions(list, emptyText) {
    clearTimeout(closeTimer);
    suggestionList.innerHTML = "";
    suggestions = list;
    activeSuggestion = -1;
    if (!list.length) {
        if (!emptyText) { closeSuggestions(); return; }
        const li = document.createElement("li");
        li.className = "suggestion-empty";
        li.textContent = emptyText;
        suggestionList.appendChild(li);
    }
    list.forEach(function (item, index) {
        const li = document.createElement("li");
        li.setAttribute("role", "option");
        li.className = "suggestion";
        const strong = document.createElement("strong");
        strong.textContent = item.label;
        li.appendChild(strong);
        if (item.detail) {
            const small = document.createElement("span");
            small.textContent = item.detail;
            li.appendChild(small);
        }
        // pointerdown para que el toque no cierre la lista antes de elegir
        li.addEventListener("pointerdown", function (event) {
            event.preventDefault();
            chooseSuggestion(index);
        });
        suggestionList.appendChild(li);
    });
    suggestionList.hidden = false;
    cityInput.setAttribute("aria-expanded", "true");
}

function highlightSuggestion(index) {
    const items = suggestionList.querySelectorAll(".suggestion");
    if (!items.length) return;
    activeSuggestion = (index + items.length) % items.length;
    items.forEach((li, i) => li.classList.toggle("active", i === activeSuggestion));
    items[activeSuggestion].scrollIntoView({ block: "nearest" });
}

function chooseSuggestion(index) {
    const item = suggestions[index];
    if (!item) return;
    cityInput.value = item.detail ? item.label + ", " + item.detail : item.label;
    closeSuggestions();
    setPlace({ lat: item.lat, lng: item.lng, name: item.name, region: item.region }, item.zoom);
}

async function suggestPlaces(query) {
    if (suggestController) suggestController.abort();
    suggestController = new AbortController();
    const center = state.place && state.place.lat ? state.place : { lat: -43.25, lng: -65.3 };
    let url = "https://photon.komoot.io/api/?limit=6&q=" + encodeURIComponent(query) +
        "&lat=" + center.lat.toFixed(3) + "&lon=" + center.lng.toFixed(3) + "&zoom=5&location_bias_scale=0.3";
    // Sin números: solo ciudades, barrios, provincias y países. Con números: también direcciones
    if (!/\d/.test(query)) {
        ["city", "locality", "district", "county", "state", "country"].forEach((l) => { url += "&layer=" + l; });
    }
    try {
        const response = await fetch(url, { signal: suggestController.signal });
        if (!response.ok) return;
        const data = await response.json();
        if (cityInput.value.trim() !== query) return;
        const seen = new Set();
        const hasNumber = /\d/.test(query);
        const list = (data.features || [])
            .filter((f) => hasNumber || ["place", "boundary"].includes((f.properties || {}).osm_key))
            .map(fromPhoton).filter(function (item) {
            const key = item.label + "|" + item.detail;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
        showSuggestions(list);
    } catch (error) { /* búsqueda cancelada o sin conexión: no se muestra nada */ }
}

cityInput.addEventListener("input", function () {
    clearTimeout(suggestTimer);
    const query = cityInput.value.trim();
    if (query.length < 3) { closeSuggestions(); return; }
    suggestTimer = setTimeout(() => suggestPlaces(query), 300);
});

cityInput.addEventListener("blur", () => { closeTimer = setTimeout(closeSuggestions, 150); });
cityInput.addEventListener("focus", () => clearTimeout(closeTimer));

searchButton.addEventListener("click", async function () {
    const query = cityInput.value.trim();
    if (!query || searchButton.disabled) return;

    clearTimeout(suggestTimer);
    if (suggestController) suggestController.abort();
    searchButton.disabled = true;
    searchButton.textContent = "Buscando…";

    try {
        const results = await searchPlace(query);
        const list = results.map((place) => fromNominatim(place, query));
        if (list.length === 1) {
            suggestions = list;
            chooseSuggestion(0);
        } else {
            showSuggestions(list, "No encontramos ese lugar. Probá agregando la provincia o el país.");
            cityInput.focus();
        }
    } catch (error) {
        console.error(error);
        showSuggestions([], "No se pudo buscar. Revisá tu conexión e intentá de nuevo.");
    } finally {
        searchButton.disabled = false;
        searchButton.textContent = "Buscar lugar";
    }
});

cityInput.addEventListener("keydown", function (event) {
    const open = !suggestionList.hidden && suggestions.length;
    if (event.key === "ArrowDown" && open) { event.preventDefault(); highlightSuggestion(activeSuggestion + 1); }
    else if (event.key === "ArrowUp" && open) { event.preventDefault(); highlightSuggestion(activeSuggestion - 1); }
    else if (event.key === "Escape") { closeSuggestions(); }
    else if (event.key === "Enter") {
        event.preventDefault();
        if (open && activeSuggestion >= 0) chooseSuggestion(activeSuggestion);
        else searchButton.click();
    }
});


/* =========================
   TEXTOS
========================= */

function updateTitle() {
    // El título se muestra tal cual lo escribe la persona
    textElements.title.textContent = titleInput.value;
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
    if (state.mode === "geo" && state.focus) {
        lat = state.focus.lat;
        lng = state.focus.lng;
    }
    textElements.coords.textContent = formatCoordinates(lat, lng);
}

function updateCoordinatesVisibility() {
    textElements.coords.hidden = !showCoordinates.checked;
}

function applyFont() {
    poster.style.setProperty("--font", `"${currentFont()}"`);
    poster.classList.toggle("script-font", isScriptFont());
    applyAllLooks();
    updateTitle();
    requestSkyDraw();
}

titleInput.addEventListener("input", updateTitle);

subtitleInput.addEventListener("input", function () {
    state.subtitleCustom = subtitleInput.value.trim() !== "";
    updateSubtitle();
});

showCoordinates.addEventListener("change", updateCoordinatesVisibility);
fontSelect.addEventListener("change", function () {
    // Si el título sigue siendo el nombre del lugar, se acomoda a la tipografía nueva
    const current = titleInput.value.trim();
    if (current && state.place && current.toUpperCase() === String(state.place.name).toUpperCase()) {
        titleInput.value = autoTitle(state.place.name);
    }
    applyFont();
    scheduleSave();
});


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
    ensureExtraPositions();
    state.extraTexts.forEach(function (item, i) {
        const el = extraElements[i];
        if (!el) return;
        el.style.left = item.x * W + "px";
        el.style.top = item.y * H + "px";
    });
}

function resetTextPositions() {
    state.textPos = defaultTextPositions();
    state.extraTexts.forEach(function (item, i) {
        const p = extraDefaultPosition(i);
        item.x = p.x;
        item.y = p.y;
    });
    placeTexts();
    scheduleSave();
}

function makeDraggable(element, getPos, setPos) {
    let dragging = false;
    let offsetX = 0;
    let offsetY = 0;

    element.addEventListener("pointerdown", function (event) {
        if (element.dataset.lookKey) selectLookTarget(element.dataset.lookKey);
        dragging = true;
        element.classList.add("dragging");
        element.setPointerCapture(event.pointerId);

        const posterRect = poster.getBoundingClientRect();
        const pos = getPos();
        offsetX = event.clientX - posterRect.left - pos.x * posterRect.width;
        offsetY = event.clientY - posterRect.top - pos.y * posterRect.height;

        event.preventDefault();
    });

    element.addEventListener("pointermove", function (event) {
        if (!dragging) return;

        const posterRect = poster.getBoundingClientRect();
        // Un texto girado ocupa su caja girada
        const m = /rotate\(([-\d.]+)deg\)/.exec(element.style.transform || "");
        const a = ((m ? parseFloat(m[1]) : 0) * Math.PI) / 180;
        const ow = element.offsetWidth, oh = element.offsetHeight;
        const halfW = (Math.abs(ow * Math.cos(a)) + Math.abs(oh * Math.sin(a))) / 2;
        const halfH = (Math.abs(ow * Math.sin(a)) + Math.abs(oh * Math.cos(a))) / 2;

        let x = event.clientX - posterRect.left - offsetX;
        let y = event.clientY - posterRect.top - offsetY;

        x = Math.max(halfW, Math.min(x, posterRect.width - halfW));
        y = Math.max(halfH, Math.min(y, posterRect.height - halfH));

        setPos({ x: x / posterRect.width, y: y / posterRect.height });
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
    if (key !== "signs") textElements[key].dataset.lookKey = key;
    makeDraggable(textElements[key], () => state.textPos[key], (p) => { state.textPos[key] = p; });
}
resetTextPosition.addEventListener("click", resetTextPositions);


/* =========================
   SIGNOS (mapa estelar)
   Sol, ascendente y luna, cada uno con su ícono arriba
   y el símbolo del signo abajo. Se arrastran como un grupo.
========================= */

// Símbolos Unicode del zodíaco (U+2648 a U+2653). "\uFE0E" pide la versión de texto, no el emoji.
const ZODIAC = {
    aries:       { name: "Aries",       glyph: "\u2648" },
    tauro:       { name: "Tauro",       glyph: "\u2649" },
    geminis:     { name: "Géminis",     glyph: "\u264A" },
    cancer:      { name: "Cáncer",      glyph: "\u264B" },
    leo:         { name: "Leo",         glyph: "\u264C" },
    virgo:       { name: "Virgo",       glyph: "\u264D" },
    libra:       { name: "Libra",       glyph: "\u264E" },
    escorpio:    { name: "Escorpio",    glyph: "\u264F" },
    sagitario:   { name: "Sagitario",   glyph: "\u2650" },
    capricornio: { name: "Capricornio", glyph: "\u2651" },
    acuario:     { name: "Acuario",     glyph: "\u2652" },
    piscis:      { name: "Piscis",      glyph: "\u2653" }
};
const VS_TEXT = "\uFE0E";
const SIGN_FONT = "Noto Sans Symbols";

// Íconos dibujados en una caja de 24 × 24 (iguales en la vista previa y en el archivo)
const SIGN_ICONS = {
    sun:  { label: "Sol",        stroke: "M12 7.5a4.5 4.5 0 1 0 0.001 0Z M12 1.5v3 M12 19.5v3 M1.5 12h3 M19.5 12h3 M4.58 4.58l2.12 2.12 M17.3 17.3l2.12 2.12 M4.58 19.42l2.12-2.12 M17.3 6.7l2.12-2.12" },
    asc:  { label: "Ascendente", stroke: "M12 21V4M6 10l6-6 6 6" },
    moon: { label: "Luna",       stroke: "M15 3a9 9 0 1 0 6.3 15.4A7.3 7.3 0 0 1 15 3Z" }
};
const SIGN_ORDER = ["sun", "asc", "moon"];

const SIGN_STYLE = { icon: 0.024, glyph: 0.034, gap: 0.008, column: 0.075 };   // × B

// Grosor de íconos y símbolos: trazo de los íconos y peso de la tipografía de símbolos
const SIGN_WEIGHTS = {
    fino:   { stroke: 1.1, font: 300 },
    normal: { stroke: 1.7, font: 400 },
    grueso: { stroke: 2.5, font: 700 }
};

function signWeight() {
    return SIGN_WEIGHTS[state.signs.weight] || SIGN_WEIGHTS.normal;
}

function activeSigns() {
    return SIGN_ORDER.filter((k) => ZODIAC[state.signs[k]]);
}

function signIconSvg(key) {
    const icon = SIGN_ICONS[key];
    let inner = "";
    if (icon.stroke) inner += `<path d="${icon.stroke}" fill="none" stroke="currentColor" stroke-width="${signWeight().stroke}" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (icon.fill) inner += `<path d="${icon.fill}" fill="currentColor"/>`;
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
}

function updateSigns() {
    const el = textElements.signs;
    const list = activeSigns();
    el.hidden = state.mode !== "star" || !list.length;
    el.innerHTML = "";
    el.style.setProperty("--sign-weight", signWeight().font);
    list.forEach(function (key) {
        const col = document.createElement("span");
        col.className = "sign-col";
        col.title = SIGN_ICONS[key].label + ": " + ZODIAC[state.signs[key]].name;
        col.innerHTML = signIconSvg(key);
        const glyph = document.createElement("span");
        glyph.className = "sign-glyph";
        glyph.textContent = ZODIAC[state.signs[key]].glyph + VS_TEXT;
        col.appendChild(glyph);
        el.appendChild(col);
    });
    if (state.textPos) placeTexts();
}

function signsSummary() {
    if (state.mode !== "star") return "";
    return activeSigns().map((k) => `${SIGN_ICONS[k].label} ${ZODIAC[state.signs[k]].name}`).join(" · ");
}

async function loadSignFont(B) {
    const glyphs = activeSigns().map((k) => ZODIAC[state.signs[k]].glyph).join("");
    if (!glyphs) return;
    try {
        await document.fonts.load(`${signWeight().font} ${Math.round(B * SIGN_STYLE.glyph)}px "${SIGN_FONT}"`, glyphs);
    } catch (error) { /* se usa la fuente del sistema */ }
}

function drawSigns(ctx, cx, cy, B, color) {
    const list = activeSigns();
    if (!list.length) return;
    const icon = B * SIGN_STYLE.icon;
    const glyphSize = B * SIGN_STYLE.glyph;
    const gap = B * SIGN_STYLE.gap;
    const col = B * SIGN_STYLE.column;
    const totalH = icon + gap + glyphSize;
    const top = cy - totalH / 2;
    const startX = cx - (col * (list.length - 1)) / 2;

    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    list.forEach(function (key, i) {
        const x = startX + i * col;
        // Ícono
        const spec = SIGN_ICONS[key];
        ctx.save();
        ctx.translate(x - icon / 2, top);
        ctx.scale(icon / 24, icon / 24);
        ctx.lineWidth = signWeight().stroke;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        if (spec.stroke) ctx.stroke(new Path2D(spec.stroke));
        if (spec.fill) ctx.fill(new Path2D(spec.fill));
        ctx.restore();
        // Signo
        ctx.font = `${signWeight().font} ${glyphSize}px "${SIGN_FONT}", "Segoe UI Symbol", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(ZODIAC[state.signs[key]].glyph + VS_TEXT, x, top + icon + gap + glyphSize / 2);
    });
    ctx.restore();
}

// Selectores del panel
(function setupSignSelects() {
    SIGN_ORDER.forEach(function (key) {
        const select = $("sign-" + key);
        select.add(new Option("—", ""));
        Object.keys(ZODIAC).forEach(function (z) {
            select.add(new Option(`${ZODIAC[z].glyph}${VS_TEXT}  ${ZODIAC[z].name}`, z));
        });
        select.addEventListener("change", function () {
            state.signs[key] = select.value;
            updateSigns();
            scheduleSave();
        });
    });
})();

function syncSignSelects() {
    SIGN_ORDER.forEach((key) => { $("sign-" + key).value = state.signs[key] || ""; });
    $("signWeight").value = state.signs.weight || "normal";
}

$("signWeight").addEventListener("change", function () {
    state.signs.weight = this.value;
    updateSigns();
    scheduleSave();
});


/* =========================
   TEXTOS LIBRES
   La gente puede sumar todos los textos que quiera; cada uno se
   arrastra sobre la lámina y se puede girar o apilar (editor de cada texto).
========================= */

const extraList = $("extraTextsList");
const posterInfo = $("posterInfo");

function extraDefaultPosition(i) {
    const base = (state.textPos && state.textPos.extra) || defaultTextPositions().extra;
    return { x: 0.5, y: Math.max(0.06, base.y - 0.05 * i) };
}

function ensureExtraPositions() {
    state.extraTexts.forEach(function (item, i) {
        if (typeof item.x !== "number" || typeof item.y !== "number") {
            const p = extraDefaultPosition(i);
            item.x = p.x;
            item.y = p.y;
        }
    });
}

function buildExtraTexts(focusIndex) {
    ensureExtraPositions();
    extraElements.forEach((el) => el.remove());
    extraElements = [];
    extraList.innerHTML = "";
    const color = colorInputs.text.value;

    state.extraTexts.forEach(function (item, i) {
        // En la lámina
        const el = document.createElement("p");
        el.className = "poster-text poster-extra";
        el.dataset.lookKey = "extra:" + i;
        el.textContent = item.text;
        el.hidden = !item.text.trim();
        el.style.color = color;
        posterInfo.insertBefore(el, textElements.coords);
        applyLook(el, "extra", item);
        makeDraggable(el, () => state.extraTexts[i], (p) => { state.extraTexts[i].x = p.x; state.extraTexts[i].y = p.y; });
        extraElements.push(el);

        // En el panel
        const row = document.createElement("div");
        row.className = "extra-row";

        const input = document.createElement("input");
        input.type = "text";
        input.value = item.text;
        input.placeholder = i === 0 ? "Ej. El cielo del día que llegaste" : "Otro texto";
        input.setAttribute("aria-label", "Texto " + (i + 1));
        input.addEventListener("input", function () {
            item.text = input.value;
            el.textContent = input.value;
            el.hidden = !input.value.trim();
            buildLookTargets();
            scheduleSave();
        });

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "extra-remove";
        remove.textContent = "×";
        remove.title = "Quitar este texto";
        remove.setAttribute("aria-label", "Quitar este texto");
        remove.addEventListener("click", function () {
            state.extraTexts.splice(i, 1);
            buildExtraTexts();
            scheduleSave();
        });

        row.append(input, remove);
        extraList.appendChild(row);
        if (focusIndex === i) setTimeout(() => input.focus(), 0);
    });

    placeTexts();
    applyTextFx();
    buildLookTargets();
}

$("addExtraText").addEventListener("click", function () {
    const i = state.extraTexts.length;
    const p = extraDefaultPosition(i);
    state.extraTexts.push({ text: "", x: p.x, y: p.y, angle: 0, stack: false, font: "" });
    buildExtraTexts(i);
    scheduleSave();
});


/* ---------- Editor de cada texto: tipografía, giro y letras apiladas ---------- */

const lookTargetSelect = $("lookTarget");
const lookFont = $("lookFont");
const lookAngle = $("lookAngle");
const lookAngleValue = $("lookAngleValue");
const lookStack = $("lookStack");
let lookTarget = "title";

function parseLookKey(k) {
    if (k.startsWith("extra:")) return { key: "extra", index: Number(k.slice(6)) };
    return { key: k, index: 0 };
}

function currentLook() {
    const t = parseLookKey(lookTarget);
    return lookFor(t.key, t.index);
}

function buildLookTargets() {
    if (!lookTargetSelect) return;
    const short = (txt) => { txt = String(txt || "").trim(); return txt.length > 22 ? txt.slice(0, 21) + "…" : txt; };
    const options = [["title", "Título" + (titleInput.value.trim() ? " · " + short(titleInput.value) : "")]];
    options.push(["subtitle", "Subtítulo" + (subtitleInput.value.trim() ? " · " + short(subtitleInput.value) : "")]);
    options.push(["coords", state.mode === "star" ? "Coordenadas" : "Coordenadas"]);
    state.extraTexts.forEach(function (item, i) {
        options.push(["extra:" + i, "Texto " + (i + 1) + (item.text.trim() ? " · " + short(item.text) : "")]);
    });
    if (!options.some((o) => o[0] === lookTarget)) lookTarget = "title";
    lookTargetSelect.innerHTML = "";
    options.forEach(function ([value, label]) {
        const o = document.createElement("option");
        o.value = value;
        o.textContent = label;
        lookTargetSelect.appendChild(o);
    });
    lookTargetSelect.value = lookTarget;
    syncLookUi();
}

function syncLookUi() {
    const look = currentLook();
    lookFont.value = look.font || "";
    lookAngle.value = look.angle || 0;
    lookAngleValue.textContent = Math.round(look.angle || 0) + "°";
    lookStack.checked = !!look.stack;
    document.querySelectorAll("[data-angle]").forEach((b) => b.classList.toggle("active", Number(b.dataset.angle) === Math.round(look.angle || 0)));
}

function selectLookTarget(k) {
    lookTarget = k;
    if (lookTargetSelect) lookTargetSelect.value = k;
    syncLookUi();
}

// Si al girar o apilar un texto se sale de la lámina, se lo corre hacia adentro
function keepLookTargetInside() {
    const t = parseLookKey(lookTarget);
    const el = t.key === "extra" ? extraElements[t.index] : textElements[t.key];
    const pos = t.key === "extra" ? state.extraTexts[t.index] : state.textPos && state.textPos[t.key];
    if (!el || !pos || el.hidden) return;
    const W = poster.clientWidth, H = poster.clientHeight;
    const a = ((currentLook().angle || 0) * Math.PI) / 180;
    const ow = el.offsetWidth, oh = el.offsetHeight;
    const halfW = Math.min(W / 2, (Math.abs(ow * Math.cos(a)) + Math.abs(oh * Math.sin(a))) / 2);
    const halfH = Math.min(H / 2, (Math.abs(ow * Math.sin(a)) + Math.abs(oh * Math.cos(a))) / 2);
    pos.x = Math.max(halfW, Math.min(pos.x * W, W - halfW)) / W;
    pos.y = Math.max(halfH, Math.min(pos.y * H, H - halfH)) / H;
}

function lookChanged() {
    applyAllLooks();
    keepLookTargetInside();
    if (lookTarget === "title") {
        // Si el título es el nombre del lugar, se acomoda a la tipografía (cursiva sin mayúsculas)
        const current = titleInput.value.trim();
        if (current && state.place && current.toUpperCase() === String(state.place.name).toUpperCase()) {
            titleInput.value = autoTitle(state.place.name);
            updateTitle();
        }
    }
    placeTexts();
    syncLookUi();
    scheduleSave();
}

if (lookTargetSelect) {
    lookTargetSelect.addEventListener("change", function () { selectLookTarget(this.value); });
    lookFont.addEventListener("change", function () { currentLook().font = this.value; lookChanged(); });
    lookAngle.addEventListener("input", function () { currentLook().angle = parseFloat(this.value); lookChanged(); });
    lookStack.addEventListener("change", function () { currentLook().stack = this.checked; lookChanged(); });
    document.querySelectorAll("[data-angle]").forEach(function (b) {
        b.addEventListener("click", function () { currentLook().angle = Number(b.dataset.angle); lookChanged(); });
    });
    titleInput.addEventListener("input", buildLookTargets);
    subtitleInput.addEventListener("input", buildLookTargets);
}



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

// ¿El marcador está dentro de lo que se ve del mapa?
function markerIsVisible() {
    const point = map.project([state.marker.lng, state.marker.lat]);
    const w = mapFrame.clientWidth;
    const part = mapPart();
    const minX = part === "right" ? w / 2 : 0;
    const maxX = part === "left" ? w / 2 : w;
    return point.x >= minX && point.y >= 0 && point.x <= maxX && point.y <= mapFrame.clientHeight;
}

// Arrastrar el marcador con el mouse o el dedo
(function makeMarkerDraggable() {
    let dragging = false;
    let grabOffsetX = 0;
    let grabOffsetY = 0;

    markerPreview.addEventListener("pointerdown", function (event) {
        dragging = true;
        markerPreview.classList.add("dragging");
        markerPreview.setPointerCapture(event.pointerId);

        // Distancia entre donde agarraste y el punto de apoyo del marcador
        const frame = mapFrame.getBoundingClientRect();
        const anchor = map.project([state.marker.lng, state.marker.lat]);
        grabOffsetX = event.clientX - frame.left - anchor.x;
        grabOffsetY = event.clientY - frame.top - anchor.y;

        event.preventDefault();
        event.stopPropagation();
    });

    markerPreview.addEventListener("pointermove", function (event) {
        if (!dragging) return;
        const frame = mapFrame.getBoundingClientRect();
        const x = Math.max(0, Math.min(event.clientX - frame.left - grabOffsetX, frame.width));
        const y = Math.max(0, Math.min(event.clientY - frame.top - grabOffsetY, frame.height));
        const lngLat = map.unproject([x, y]);
        state.marker.lng = lngLat.lng;
        state.marker.lat = lngLat.lat;
        updateMarkerPreview();
    });

    function stop(event) {
        if (!dragging) return;
        dragging = false;
        markerPreview.classList.remove("dragging");
        try {
            markerPreview.releasePointerCapture(event.pointerId);
        } catch (error) { /* nada */ }
        scheduleSave();
    }

    markerPreview.addEventListener("pointerup", stop);
    markerPreview.addEventListener("pointercancel", stop);
})();

document.querySelectorAll("[data-marker]").forEach(function (button) {
    button.addEventListener("click", function () {
        document.querySelectorAll("[data-marker]").forEach((b) => b.classList.remove("active"));
        button.classList.add("active");
        state.marker.type = button.dataset.marker;

        // Si el marcador quedó fuera de la vista, aparece en el centro del mapa
        if (state.marker.type !== "none" && !markerIsVisible()) {
            state.marker.lng = state.focus.lng;
            state.marker.lat = state.focus.lat;
        }

        const on = state.marker.type !== "none";
        $("markerColorRow").hidden = !on;
        $("markerHelp").hidden = !on;
        updateMarkerPreview();
        scheduleSave();
    });
});


/* =========================
   CONTROLES DE LA FOTO
========================= */

// Muestra u oculta la sección de la foto y marca el botón "Con foto"
function syncPhotoUi() {
    const on = !!state.photo.enabled;
    $("photoSection").hidden = !on;
    $("photoToggle").classList.toggle("active", on);
    $("photoToggle").setAttribute("aria-pressed", on ? "true" : "false");
}

function setPhotoEnabled(on) {
    keepMapFocus(function () {
        state.photo.enabled = on;
        photoEnabled.checked = on;
        photoControls.hidden = !on;
        syncPhotoUi();
        layoutPoster();
    });
    updateCoordinatesText();
}

photoEnabled.addEventListener("change", function () {
    setPhotoEnabled(photoEnabled.checked);
    scheduleSave();
});

$("photoToggle").addEventListener("click", function () {
    setPhotoEnabled(!state.photo.enabled);
    scheduleSave();
});

photoButton.addEventListener("click", () => photoInput.click());

photoInput.addEventListener("change", function () {
    const file = photoInput.files && photoInput.files[0];
    if (!file) return;

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = function () {
        state.photo.img = img;
        // Si el diseño vino de un link (un pedido), se respeta el encuadre que eligió la clienta
        if (state.photo.keepFraming) {
            state.photo.keepFraming = false;
        } else {
            state.photo.zoom = 1;
            state.photo.ox = 0;
            state.photo.oy = 0;
        }
        photoZoom.value = state.photo.zoom || 1;
        photoButton.textContent = "Cambiar foto";
        setStatus("");
        drawPhotoPreview();
        scheduleSave();
    };
    img.onerror = function () {
        alert("No se pudo abrir esa imagen. Probá con una foto JPG o PNG.");
    };
    img.src = url;
    photoInput.value = "";
});

photoZoom.addEventListener("input", function () {
    state.photo.zoom = Number(photoZoom.value);
    drawPhotoPreview();
});

photoSwap.addEventListener("click", function () {
    keepMapFocus(function () {
        state.photo.side = state.photo.side === "right" ? "left" : "right";
        layoutPoster();
    });
    updateCoordinatesText();
    scheduleSave();
});

// Arrastrar la foto para encuadrarla
(function makePhotoDraggable() {
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    photoLayer.addEventListener("pointerdown", function (event) {
        if (!state.photo.img) {
            photoInput.click();
            return;
        }
        dragging = true;
        lastX = event.clientX;
        lastY = event.clientY;
        photoLayer.classList.add("dragging");
        photoLayer.setPointerCapture(event.pointerId);
        event.preventDefault();
    });

    photoLayer.addEventListener("pointermove", function (event) {
        if (!dragging) return;
        const region = photoRegion({ x: 0, y: 0, w: photoLayer.clientWidth, h: photoLayer.clientHeight });
        const g = photoGeometry(region);
        const clamp = (v) => Math.max(-1, Math.min(1, v));

        if (g.spareX > 0) state.photo.ox = clamp(state.photo.ox - (event.clientX - lastX) / g.spareX);
        if (g.spareY > 0) state.photo.oy = clamp(state.photo.oy - (event.clientY - lastY) / g.spareY);

        lastX = event.clientX;
        lastY = event.clientY;
        drawPhotoPreview();
    });

    function stop(event) {
        if (!dragging) return;
        dragging = false;
        photoLayer.classList.remove("dragging");
        try {
            photoLayer.releasePointerCapture(event.pointerId);
        } catch (error) { /* nada */ }
        scheduleSave();
    }

    photoLayer.addEventListener("pointerup", stop);
    photoLayer.addEventListener("pointercancel", stop);
})();


/* =========================
   MAPA ESTELAR
========================= */

function updateTimeZone() {
    state.timeZone = Sky.timeZoneFor(state.place.lat, state.place.lng);
    timeZoneHelp.textContent = state.timeZone
        ? `Hora local de ${state.place.name}.`
        : "Hora local del lugar elegido.";
}

function skyOptions() {
    const colors = getColors();
    return {
        lat: state.place.lat,
        lng: state.place.lng,
        date: Sky.localToDate(starDate.value || todayString(), starTime.value, state.timeZone),
        // El corazón y las mitades se recortan afuera: el cielo se dibuja completo
        shape: state.shape === "circle" ? "circle" : "square",
        colors: { sky: colors.sky, stars: colors.stars, lines: colors.lines, names: colors.names },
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
    const part = mapPart();
    poster.classList.toggle("shape-circle", state.shape === "circle" && part === "full");
    setClip(mapFrame, clipCss(state.shape, part));
    setClip(sky, clipCss(state.shape, part));
    setClip(photoLayer, clipCss(state.shape, photoPart()));
    photoLayer.hidden = !state.photo.enabled;

    const rect = computeMapRect(W, H, state.shape);
    [mapFrame, sky, photoLayer].forEach(function (el) {
        el.style.left = rect.x + "px";
        el.style.top = rect.y + "px";
        el.style.width = rect.w + "px";
        el.style.height = rect.h + "px";
    });

    watermark.style.backgroundSize = Math.round(Math.min(W, H) * 0.55) + "px auto";

    placeTexts();
    map.resize();
    updateMarkerPreview();
    requestSkyDraw();
    drawPhotoPreview();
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
        keepMapFocus(function () {
            state.shape = button.dataset.shape;
            layoutPoster();
        });
        updateCoordinatesText();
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
    updateSigns();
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
    layoutPoster();
    refocusMap();
    updateCoordinatesText();
    scheduleSave();
}

geographicMode.addEventListener("click", () => setMode("geo"));
starMode.addEventListener("click", () => setMode("star"));


/* =========================
   PESTAÑAS DEL PANEL "PERSONALIZÁ"
========================= */

function showTab(name) {
    document.querySelectorAll("[data-tab]").forEach((t) => t.classList.toggle("active", t.dataset.tab === name));
    document.querySelectorAll("[data-panel]").forEach((p) => { p.hidden = p.dataset.panel !== name; });
    document.querySelector(".tab-panels").scrollTop = 0;
}

document.querySelectorAll("[data-tab]").forEach(function (tab) {
    tab.addEventListener("click", () => showTab(tab.dataset.tab));
});


/* =========================
   PLANTILLAS POR OCASIÓN
========================= */

function setShape(shape) {
    state.shape = shape;
    document.querySelectorAll("[data-shape]").forEach((b) => b.classList.toggle("active", b.dataset.shape === shape));
}

function applyPreset(name) {
    const preset = PRESETS[name];
    if (!preset) return;

    setMode(preset.mode);

    state.palette[preset.mode] = preset.palette;
    fillPaletteOptions();
    applyPalette(preset.palette);

    setShape(preset.shape);
    state.photo.enabled = preset.photo;
    photoEnabled.checked = preset.photo;
    photoControls.hidden = !preset.photo;
    syncPhotoUi();

    fontSelect.value = preset.font;
    applyFont();

    if (preset.christmas) {
        starDate.value = `${new Date().getFullYear()}-12-24`;
        starTime.value = "23:59";
    }

    titleInput.value = preset.christmas ? `NAVIDAD ${starDate.value.slice(0, 4)}` : preset.title;
    state.extraTexts = [{ text: preset.extra, angle: 0, stack: false, font: "" }];
    state.textLook = { title: newLook(), subtitle: newLook(), coords: newLook() };
    updateTitle();
    buildExtraTexts();

    state.subtitleCustom = false;
    refreshAutoSubtitle();

    showTab(preset.photo ? "forma" : "texto");

    state.textPos = defaultTextPositions();
    layoutPoster();
    // El lugar que se estaba mirando queda en el centro de la parte del mapa
    refocusMap();
    if (state.mode === "geo" && state.marker.type !== "none" && !markerIsVisible()) {
        state.marker.lng = state.focus.lng;
        state.marker.lat = state.focus.lat;
        updateMarkerPreview();
    }
    updateCoordinatesText();
    scheduleSave();
    setStatus(preset.photo
        ? "Plantilla lista: elegí una foto y cambiá el título en la pestaña Texto."
        : "Plantilla lista: cambiá el título a tu gusto.");
}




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
        focus: state.focus,
        marker: state.marker,
        markerColor: markerColorInput.value,
        palette: state.palette,
        sharedColors: sharedColors,
        colors: colors,
        roadWidth: roadWidthSelect.value,
        title: titleInput.value,
        titleFree: true,
        subtitle: subtitleInput.value,
        subtitleCustom: state.subtitleCustom,
        extraTexts: state.extraTexts.map((t) => ({ text: t.text, x: t.x, y: t.y, angle: t.angle || 0, stack: !!t.stack, font: t.font || "" })),
        textLook: state.textLook,
        photo: { enabled: state.photo.enabled, side: state.photo.side, zoom: state.photo.zoom, ox: state.photo.ox, oy: state.photo.oy },
        font: currentFont(),
        showCoords: showCoordinates.checked,
        textPos: state.textPos,
        size: posterSizeSelect.value,
        orientation: posterOrientation.value,
        format: exportFormat.value,
        starDate: starDate.value,
        starTime: starTime.value,
        sky: { lines: showConstellations.checked, names: showConstellationNames.checked, grid: showGrid.checked },
        signs: state.signs,
        textFx: state.textFx
    };
}

function applyDesign(d) {
    const setIf = (input, value) => { if (value !== undefined && value !== null) input.value = value; };
    const checkIf = (input, value) => { if (typeof value === "boolean") input.checked = value; };

    if (d.place) state.place = d.place;
    if (d.textFx && d.textFx.outline && d.textFx.bg) {
        state.textFx = {
            outline: Object.assign({}, state.textFx.outline, d.textFx.outline),
            bg: Object.assign({}, state.textFx.bg, d.textFx.bg),
            apply: d.textFx.apply === "titulo" ? "titulo" : "todos"
        };
        if (window.syncTextFxUi) window.syncTextFxUi();
    }
    const looks = d.textLook || {};
    ["title", "subtitle", "coords"].forEach(function (k) {
        const l = looks[k] || {};
        state.textLook[k] = { font: String(l.font || ""), angle: Number(l.angle) || 0, stack: !!l.stack };
    });
    if (d.focus) state.focus = d.focus;
    if (d.marker) state.marker = d.marker;
    if (d.palette) state.palette = d.palette;
    if (d.sharedColors) state.sharedColors = d.sharedColors;
    if (d.shape) state.shape = d.shape;
    state.subtitleCustom = !!d.subtitleCustom;

    if (d.colors) {
        for (const key in d.colors) {
            if (colorInputs[key]) colorInputs[key].value = d.colors[key];
        }
        // Diseños de antes: los nombres usaban el color de las líneas
        if (!d.colors.names && d.colors.lines) colorInputs.names.value = d.colors.lines;
        if (!d.colors.signs && d.colors.text) colorInputs.signs.value = d.colors.text;
    }
    setIf(markerColorInput, d.markerColor);
    setIf(roadWidthSelect, d.roadWidth);
    setIf(titleInput, d.title);
    // Diseños de antes: el título se mostraba siempre en mayúsculas
    if (!d.titleFree && d.title && !SCRIPT_FONTS.has(d.font)) titleInput.value = d.title.toUpperCase();
    setIf(subtitleInput, d.subtitle);
    if (Array.isArray(d.extraTexts)) {
        // Diseños de antes: "vertical" era girar -90°
        state.extraTexts = d.extraTexts.map((t) => ({ text: String(t.text || ""), x: t.x, y: t.y,
            angle: typeof t.angle === "number" ? t.angle : (t.vertical ? -90 : 0), stack: !!t.stack, font: String(t.font || "") }));
    } else if (d.extra !== undefined) {
        // Diseños de antes: un solo "texto extra"
        const pos = d.textPos && d.textPos.extra ? d.textPos.extra : {};
        state.extraTexts = [{ text: String(d.extra || ""), x: pos.x, y: pos.y, angle: 0, stack: false, font: "" }];
    }
    if (d.photo) {
        Object.assign(state.photo, d.photo, { img: null, keepFraming: !!d.photo.enabled });
        photoEnabled.checked = !!d.photo.enabled;
        photoControls.hidden = !d.photo.enabled;
        syncPhotoUi();
        photoZoom.value = state.photo.zoom || 1;
    }
    setIf(fontSelect, d.font);
    checkIf(showCoordinates, d.showCoords);
    if (POSTER_SIZES[d.size]) posterSizeSelect.value = d.size;
    setIf(posterOrientation, d.orientation);
    setIf(exportFormat, d.format);
    setIf(starDate, d.starDate);
    setIf(starTime, d.starTime);
    if (d.signs) {
        state.signs = Object.assign({ sun: "", asc: "", moon: "", weight: "normal" }, d.signs);
    }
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
    // Los diseños anteriores no tenían "texto extra": se completa con la posición por defecto
    state.textPos = d.textPos ? Object.assign(defaultTextPositions(), d.textPos) : null;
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

// Cualquier cambio en los paneles actualiza el link
document.querySelectorAll(".controls").forEach(function (panel) {
    panel.addEventListener("input", scheduleSave);
    panel.addEventListener("change", scheduleSave);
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
function drawSpacedText(ctx, text, centerX, centerY, spacing, stroke) {
    const paint = stroke ? (t, x, y) => ctx.strokeText(t, x, y) : (t, x, y) => ctx.fillText(t, x, y);
    if (!spacing) {
        ctx.textAlign = "center";
        paint(text, centerX, centerY);
        return;
    }
    const chars = Array.from(text);
    const widths = chars.map((c) => ctx.measureText(c).width);
    const total = widths.reduce((a, b) => a + b, 0) + spacing * Math.max(chars.length - 1, 0);

    let x = centerX - total / 2;
    ctx.textAlign = "left";
    chars.forEach(function (c, i) {
        paint(c, x, centerY);
        x += widths[i] + spacing;
    });
}

async function loadFonts(B) {
    const families = new Set([currentFont(), "Poppins"]);
    ["title", "subtitle", "coords"].forEach((k) => families.add(fontForLook(k, state.textLook[k])));
    state.extraTexts.forEach((t) => families.add(fontForLook("extra", t)));
    const loads = [];
    families.forEach(function (family) {
        loads.push(document.fonts.load(`700 ${Math.round(B * 0.06)}px "${family}"`));
        loads.push(document.fonts.load(`500 ${Math.round(B * 0.02)}px "${family}"`));
        loads.push(document.fonts.load(`400 ${Math.round(B * 0.02)}px "${family}"`));
    });
    await Promise.all(loads);
}

// Letras una debajo de otra, centradas en (0, 0), con los mismos efectos que el texto normal
function drawStackedWithFx(ctx, text, spacing, fontPx, color, withFx) {
    const fx = state.textFx;
    const chars = Array.from(text);
    const step = fontPx + spacing;
    const total = step * chars.length;
    const y0 = -total / 2 + step / 2;
    ctx.textAlign = "center";
    if (withFx && fx.bg.on) {
        const width = Math.max(...chars.map((c) => ctx.measureText(c).width), fontPx * 0.6);
        const w = width + fontPx * FX_BG_PAD.x * 2;
        const h = total + fontPx * FX_BG_PAD.y * 2;
        ctx.save();
        ctx.fillStyle = fxRgba(fx.bg.color, fx.bg.alpha);
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-w / 2, -h / 2, w, h, fontPx * FX_BG_PAD.radius);
        else ctx.rect(-w / 2, -h / 2, w, h);
        ctx.fill();
        ctx.restore();
    }
    if (withFx && fx.outline.on) {
        ctx.save();
        ctx.strokeStyle = fxRgba(fx.outline.color, fx.outline.alpha);
        ctx.lineWidth = fontPx * FX_OUTLINE_EM[fx.outline.width] * 2;
        ctx.lineJoin = "round";
        ctx.miterLimit = 2;
        chars.forEach((c, i) => ctx.strokeText(c, 0, y0 + i * step));
        ctx.restore();
    }
    ctx.fillStyle = color;
    chars.forEach((c, i) => ctx.fillText(c, 0, y0 + i * step));
}

// Un texto de la lámina final: su tipografía, su giro y, si va, letras apiladas
function drawLookText(ctx, text, key, look, x, y, B, color, withFx) {
    const font = fontForLook(key, look);
    const st = styleForFont(key, font);
    ctx.save();
    ctx.font = `${st.weight} ${B * st.size}px "${font}", sans-serif`;
    ctx.translate(x, y);
    ctx.rotate(((look.angle || 0) * Math.PI) / 180);
    if (look.stack) drawStackedWithFx(ctx, text, B * st.spacing, B * st.size, color, withFx);
    else drawTextWithFx(ctx, text, 0, 0, B * st.spacing, B * st.size, color, withFx);
    ctx.restore();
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
    await loadSignFont(B);

    // 1. Fondo
    ctx.fillStyle = colors.background;
    ctx.fillRect(0, 0, W, H);

    // 2. Mapa
    const rect = computeMapRect(W, H, state.shape);

    if (state.mode === "geo") {
        const scale = rect.w / mapFrame.clientWidth;
        const mapCanvas = await renderMapOffscreen(mapFrame.clientWidth, mapFrame.clientHeight, scale, colors);

        ctx.save();
        traceShape(ctx, rect, state.shape, mapPart());
        ctx.clip();
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(mapCanvas, rect.x, rect.y, rect.w, rect.h);

        // Marcador (queda dentro de la parte del mapa)
        if (state.marker.type !== "none") {
            const point = map.project([state.marker.lng, state.marker.lat]);
            drawMarker(ctx, rect.x + point.x * scale, rect.y + point.y * scale, B * LAYOUT.markerSize, state.marker.type, colors.marker);
        }
        ctx.restore();
    } else {
        ctx.save();
        traceShape(ctx, rect, state.shape, mapPart());
        ctx.clip();
        Sky.draw(ctx, rect, B, skyOptions());
        ctx.restore();
    }

    // Foto compartida
    if (state.photo.enabled) {
        drawPhoto(ctx, rect, B);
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
        drawLookText(ctx, texts[key], key, state.textLook[key], state.textPos[key].x * W, state.textPos[key].y * H,
            B, textColors[key], fxTargets().includes(key));
    }

    // Signos (sol, ascendente, luna)
    if (state.mode === "star") {
        drawSigns(ctx, state.textPos.signs.x * W, state.textPos.signs.y * H, B, colors.signs);
    }

    // Textos libres (cada uno con su giro y su tipografía)
    state.extraTexts.forEach(function (item) {
        const text = (item.text || "").trim();
        if (!text) return;
        drawLookText(ctx, text, "extra", item, item.x * W, item.y * H, B, colors.text, fxTargets().includes("extra"));
    });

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

    if (state.photo.enabled && !state.photo.img) {
        setStatus('Elegí una foto, o desactivá "Mitad mapa, mitad foto".', true);
        return;
    }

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
        setStatus(`Listo: ${width} × ${height} px a ${result.dpi} dpi (${(result.mm.w / 10).toLocaleString("es-AR")} × ${(result.mm.h / 10).toLocaleString("es-AR")} cm).`);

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
   MARCA DE AGUA
   Se ve en la vista previa de las clientas. No sale en el archivo
   que genera Maparte con su acceso.
========================= */

(function makeWatermarkTile() {
    const tile = document.createElement("canvas");
    tile.width = 440;
    tile.height = 260;
    const ctx = tile.getContext("2d");
    ctx.translate(tile.width / 2, tile.height / 2);
    ctx.rotate(-25 * Math.PI / 180);
    ctx.font = '700 30px "Poppins", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(0, 0, 0, 0.10)";
    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    ctx.strokeText("MAPARTE", 0, -14);
    ctx.fillText("MAPARTE", 0, -14);
    ctx.font = '500 15px "Poppins", sans-serif';
    ctx.lineWidth = 2;
    ctx.strokeText("VISTA PREVIA", 0, 18);
    ctx.fillText("VISTA PREVIA", 0, 18);
    watermark.style.backgroundImage = `url(${tile.toDataURL()})`;
})();


/* =========================
   ACCESO MAPARTE
   Con la clave se ve la lámina sin marca de agua y aparece
   "GENERAR LÁMINA" para descargar el archivo final.
   (Ojo: protege contra el uso común, no contra alguien que
   sepa programar. Lo importante es que el archivo final lo
   hacés vos después del pago.)
========================= */

const ADMIN_KEY = "maparte-acceso";

async function sha256(text) {
    const data = new TextEncoder().encode(text);
    const hash = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function setAdmin(on) {
    document.body.classList.toggle("admin", on);
    generateButton.hidden = !on;
    orderButton.hidden = on;
    // El botón solo aparece con el acceso activo, para poder salir
    adminLink.hidden = !on;
    adminLink.textContent = "Salir del acceso Maparte";
    try {
        if (on) localStorage.setItem(ADMIN_KEY, ADMIN_HASH);
        else localStorage.removeItem(ADMIN_KEY);
    } catch (error) { /* el navegador no deja guardar: se pide la clave cada vez */ }
}

adminLink.addEventListener("click", function () {
    if (document.body.classList.contains("admin")) {
        setAdmin(false);
        setStatus("");
        return;
    }
    askAdminPassword();
});

// El acceso no se ve para el público. Se abre solo con el link secreto …/maparte/?acceso
async function askAdminPassword() {
    const password = prompt("Clave de Maparte:");
    if (!password) return;
    try {
        if (await sha256(password.trim()) === ADMIN_HASH) {
            setAdmin(true);
            setStatus("Acceso Maparte activo: podés generar la lámina sin marca de agua.");
        } else {
            alert("Clave incorrecta.");
        }
    } catch (error) {
        alert("Este navegador no permite verificar la clave. Abrí la app desde su dirección segura (https).");
    }
}

(function secretAccess() {
    if (new URLSearchParams(location.search).has("acceso")) {
        // Se quita "?acceso" de la dirección para que no quede en links compartidos
        const clean = location.pathname + location.hash;
        history.replaceState(null, "", clean);
        if (!document.body.classList.contains("admin")) setTimeout(askAdminPassword, 400);
    }
})();


/* =========================
   PROTECCIÓN DE LA VISTA PREVIA
   Para el público: sin menú del botón derecho, sin arrastrar imágenes,
   sin guardar ni imprimir la página. No es infalible (nada en una página
   web lo es), pero frena la copia casual. Con el acceso Maparte no aplica.
========================= */

function isAdmin() {
    return document.body.classList.contains("admin");
}

function isEditable(target) {
    return target && target.closest && target.closest("input, textarea, select, [contenteditable]");
}

document.addEventListener("contextmenu", function (event) {
    if (!isAdmin() && !isEditable(event.target)) event.preventDefault();
});

document.addEventListener("dragstart", function (event) {
    if (!isAdmin() && event.target && event.target.closest && event.target.closest("img, canvas, svg, #poster")) {
        event.preventDefault();
    }
});

document.addEventListener("keydown", function (event) {
    if (isAdmin()) return;
    const key = (event.key || "").toLowerCase();
    if ((event.ctrlKey || event.metaKey) && (key === "s" || key === "p")) {
        event.preventDefault();
    }
});

// Tecla "Impr Pant": se tapa la lámina un momento (la captura sale en blanco en muchos equipos)
document.addEventListener("keyup", function (event) {
    if (isAdmin() || event.key !== "PrintScreen") return;
    document.body.classList.add("hide-poster");
    try { navigator.clipboard.writeText("© Maparte"); } catch (error) { /* sin permiso */ }
    setTimeout(() => document.body.classList.remove("hide-poster"), 1500);
});

(function restoreAdmin() {
    let saved = null;
    try {
        saved = localStorage.getItem(ADMIN_KEY);
    } catch (error) { /* nada */ }
    setAdmin(saved === ADMIN_HASH);
})();


/* =========================
   PEDIDOS
   "PEDIR ESTA LÁMINA" abre un resumen y manda el pedido por
   WhatsApp con el link del diseño. Con ese link, Maparte abre
   el diseño exacto y genera el archivo final.
========================= */

function designBaseUrl() {
    return location.protocol === "https:" ? location.origin + location.pathname : SHOP.publicUrl;
}

function designUrl() {
    return designBaseUrl() + "#d=" + encodeDesign(collectDesign());
}

// El link corto se prepara al abrir la ventana de pedido
let orderLink = null;

async function prepareOrderLink() {
    orderLink = null;
    let longLink;
    try {
        longLink = designBaseUrl() + "#" + await encodeDesignShort(collectDesign());
    } catch (error) {
        longLink = designUrl();
    }
    orderLink = longLink;
    // Link corto con is.gd (gratis, sin cuenta). Si no responde a tiempo, queda el link largo.
    const short = await shortenLink(longLink);
    if (short && orderLink === longLink) orderLink = short;
}

async function shortenLink(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
        const response = await fetch("https://is.gd/create.php?format=json&url=" + encodeURIComponent(url), { signal: controller.signal });
        const data = await response.json();
        return data && data.shorturl ? data.shorturl : null;
    } catch (error) {
        return null;
    } finally {
        clearTimeout(timer);
    }
}

function orderSummaryItems() {
    const mm = getPosterMm();
    const cm = (v) => (v / 10).toLocaleString("es-AR");
    const items = [
        ["Tipo", state.mode === "star" ? "Mapa estelar" : "Mapa de ciudad"]
    ];
    items.push(["Lugar", state.place.name + (state.place.region ? ` (${state.place.region})` : "")]);
    if (state.mode === "star") items.push(["Momento", formatStarMoment()]);
    if (titleInput.value.trim()) items.push(["Título", titleInput.value.trim()]);
    const freeTexts = state.extraTexts.map((t) => t.text.trim()).filter(Boolean);
    if (freeTexts.length) items.push([freeTexts.length > 1 ? "Textos" : "Texto", freeTexts.join(" / ")]);
    const signsText = signsSummary();
    if (signsText) items.push(["Signos", signsText]);
    items.push(["Tamaño", `${mm.label} · ${cm(mm.w)} × ${cm(mm.h)} cm`]);
    items.push(["Foto", state.photo.enabled ? "Sí" : "No"]);
    return items;
}

function escapeHtml(text) {
    return String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

orderButton.addEventListener("click", function () {
    if (state.photo.enabled && !state.photo.img) {
        setStatus('Elegí una foto para ver cómo queda (pestaña Forma). Después la mandás por WhatsApp.', true);
        return;
    }
    setStatus("");

    $("orderSummary").innerHTML = orderSummaryItems()
        .map(([k, v]) => `<li><b>${escapeHtml(k)}:</b> ${escapeHtml(v)}</li>`)
        .join("");

    $("orderHelp").textContent = "Se abre WhatsApp con tu diseño listo para enviar.";
    $("orderPhotoReminder").hidden = !state.photo.enabled;

    const storeLink = SHOP.storeLinks[posterSizeSelect.value];
    const storeButton = $("orderStoreLink");
    storeButton.hidden = !storeLink;
    if (storeLink) storeButton.href = storeLink;

    prepareOrderLink();
    orderDialog.showModal();
});

$("orderWhatsApp").addEventListener("click", function () {
    const type = orderDialog.querySelector('input[name="orderType"]:checked').value;
    const name = $("orderName").value.trim();
    const code = "MP-" + Date.now().toString(36).slice(-5).toUpperCase();

    const lines = ["¡Hola Maparte! Quiero pedir esta lámina:", ""];
    orderSummaryItems().forEach(([k, v]) => lines.push(`• ${k}: ${v}`));
    lines.push(`• Formato: ${type}`);
    if (name) lines.push(`• Nombre: ${name}`);
    lines.push(`• Pedido: ${code}`);
    lines.push("", "Mi diseño:", orderLink || designUrl());
    if (state.photo.enabled) lines.push("", "📷 Lleva foto: la envío a continuación como documento.");

    const text = encodeURIComponent(lines.join("\n"));
    const url = SHOP.whatsapp
        ? `https://wa.me/${SHOP.whatsapp}?text=${text}`
        : `https://wa.me/?text=${text}`;
    window.open(url, "_blank", "noopener");
});

$("orderCopy").addEventListener("click", async function () {
    const url = orderLink || designUrl();
    try {
        await navigator.clipboard.writeText(url);
        this.textContent = "¡Link copiado!";
        setTimeout(() => { this.textContent = "Copiar link del diseño"; }, 2000);
    } catch (error) {
        prompt("Copiá este link:", url);
    }
});


/* =========================
   BIENVENIDA
   Se muestra la primera vez que alguien entra (no al abrir el
   link de un diseño ni con el acceso Maparte).
========================= */

const WELCOME_KEY = "maparte-bienvenida";
const welcomeDialog = $("welcomeDialog");

$("helpLink").addEventListener("click", () => welcomeDialog.showModal());

const guideDialog = $("guideDialog");
$("openGuide").addEventListener("click", function () {
    welcomeDialog.close();
    guideDialog.showModal();
    guideDialog.scrollTop = 0;
});

(function showWelcome() {
    // Se muestra cada vez que se abre la app, salvo al abrir el link de un diseño o pedido
    const openingDesign = /^#[dz]=/.test(location.hash);
    if (openingDesign) return;
    let skip = false;
    try { skip = localStorage.getItem(WELCOME_KEY) === "nunca"; } catch (error) { /* se muestra igual */ }
    if (!skip) welcomeDialog.showModal();
})();


/* =========================
   INICIO
========================= */

window.syncTextFxUi = setupTextFx();

(function init() {
    let startMode = "geo";

    // Link directo a un modo: ?modo=estelar abre el mapa estelar, ?modo=ciudad el geográfico
    const modeParam = new URLSearchParams(location.search).get("modo");

    if (savedDesign) {
        startMode = applyDesign(savedDesign);
    } else {
        if (modeParam === "estelar") startMode = "star";
        titleInput.value = autoTitle(state.place.name);
        subtitleInput.value = state.place.region;
    }

    if (!starDate.value) {
        starDate.value = todayString();
    }
    if (!state.textPos) {
        state.textPos = defaultTextPositions();
    }
    if (!state.focus) {
        state.focus = { lng: initialView.lng, lat: initialView.lat };
    }

    updateTimeZone();
    applyFont();
    updateTitle();
    updateSubtitle();
    buildExtraTexts();
    window.syncTextFxUi();
    applyTextFx();
    syncSignSelects();
    updateSigns();
    updateCoordinatesVisibility();

    state.mode = startMode;
    setMode(startMode, true);
    state.initialized = true;

    // Un pedido con foto: la foto no viaja en el link, llega aparte por WhatsApp
    if (savedDesign && state.photo.enabled && !state.photo.img) {
        showTab("forma");
        setStatus("Este diseño lleva foto: cargá la que te mandaron por WhatsApp con \"Elegir foto\". Se acomoda sola con el mismo encuadre.");
    }
})();
