/* ============================================================
   MAPARTE · Motor del mapa estelar
   ------------------------------------------------------------
   Dibuja el cielo visto desde un lugar y un momento, con
   proyección estereográfica centrada en el cenit (el punto
   justo arriba de tu cabeza). El horizonte es el borde del
   círculo, el norte queda arriba y el este a la izquierda,
   como se ve el cielo al mirar hacia arriba.

   La misma función dibuja la vista previa y el archivo final.
============================================================ */

const Sky = (function () {

    const DEG = Math.PI / 180;


    /* =========================
       HORA LOCAL DEL LUGAR → INSTANTE UTC
    ========================= */

    // Diferencia (en ms) entre la hora local de una zona y UTC en un instante dado
    function zoneOffset(timeZone, utcMs) {
        const parts = new Intl.DateTimeFormat("en-US", {
            timeZone,
            hourCycle: "h23",
            year: "numeric", month: "2-digit", day: "2-digit",
            hour: "2-digit", minute: "2-digit", second: "2-digit"
        }).formatToParts(new Date(utcMs));

        const get = (type) => Number(parts.find((p) => p.type === type).value);
        const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
        return asUtc - Math.floor(utcMs / 1000) * 1000;
    }

    // "2026-12-15" + "22:00" en la zona del lugar → Date (instante real)
    function localToDate(dateStr, timeStr, timeZone) {
        const [y, m, d] = dateStr.split("-").map(Number);
        const [hh, mm] = (timeStr || "22:00").split(":").map(Number);
        const wall = Date.UTC(y, m - 1, d, hh, mm);

        if (!timeZone) {
            return new Date(wall);
        }

        // Dos pasadas para acertar también en los cambios de horario de verano
        let utc = wall - zoneOffset(timeZone, wall);
        utc = wall - zoneOffset(timeZone, utc);
        return new Date(utc);
    }

    function timeZoneFor(lat, lng) {
        try {
            return typeof tzlookup === "function" ? tzlookup(lat, lng) : null;
        } catch (error) {
            return null;
        }
    }


    /* =========================
       ASTRONOMÍA
    ========================= */

    // Tiempo sidéreo local, en grados
    function localSiderealTime(date, lng) {
        const jd = date.getTime() / 86400000 + 2440587.5;
        const gmst = 280.46061837 + 360.98564736629 * (jd - 2451545.0);
        return (((gmst + lng) % 360) + 360) % 360;
    }

    // Prepara un proyector para un lugar y momento.
    // Devuelve una función (ar°, dec°) → { x, y, up } en coordenadas
    // normalizadas: el horizonte es el círculo de radio 1.
    function makeProjector(lat, lng, date) {
        const lst = localSiderealTime(date, lng);
        const sinLat = Math.sin(lat * DEG);
        const cosLat = Math.cos(lat * DEG);

        return function (ra, dec) {
            const H = (lst - ra) * DEG;
            const d = dec * DEG;
            const cosD = Math.cos(d);
            const sinD = Math.sin(d);
            const cosH = Math.cos(H);

            const east = -cosD * Math.sin(H);
            const north = sinD * cosLat - cosD * cosH * sinLat;
            const up = sinD * sinLat + cosD * cosH * cosLat;

            const k = 1 / (1 + up);
            return { x: -east * k, y: -north * k, up: up };
        };
    }


    /* =========================
       DIBUJO
       ctx: contexto 2D · rect: zona del cielo en la lámina
       B: lado menor de la lámina (para escalar tamaños)
       opts: { lat, lng, date, shape, colors, showLines, showNames, showGrid, font }
    ========================= */

    function draw(ctx, rect, B, opts) {
        const data = window.SKY_DATA;
        const cx = rect.x + rect.w / 2;
        const cy = rect.y + rect.h / 2;
        const R = Math.min(rect.w, rect.h) / 2;
        const round = opts.shape === "circle";
        const project = makeProjector(opts.lat, opts.lng, opts.date);

        // Límite de dibujo: en círculo, el horizonte; en las demás formas, el rectángulo
        const minUp = round ? -0.02 : -0.6;
        const toPx = (p) => ({ x: cx + p.x * R, y: cy + p.y * R });

        ctx.save();

        // Recorte y fondo del cielo
        ctx.beginPath();
        if (round) {
            ctx.arc(cx, cy, R, 0, Math.PI * 2);
        } else {
            ctx.rect(rect.x, rect.y, rect.w, rect.h);
        }
        ctx.clip();
        ctx.fillStyle = opts.colors.sky;
        ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

        if (!data) {
            ctx.restore();
            return;
        }

        const lineWidth = Math.max(B * 0.0012, 0.5);

        // Cuadrícula: círculos de altura cada 30° y meridianos cada 45°
        if (opts.showGrid) {
            ctx.strokeStyle = opts.colors.lines;
            ctx.globalAlpha = 0.25;
            ctx.lineWidth = lineWidth * 0.7;
            [30, 60].forEach(function (alt) {
                const r = Math.tan(((90 - alt) * DEG) / 2) * R;
                ctx.beginPath();
                ctx.arc(cx, cy, r, 0, Math.PI * 2);
                ctx.stroke();
            });
            for (let az = 0; az < 360; az += 45) {
                ctx.beginPath();
                ctx.moveTo(cx, cy);
                ctx.lineTo(cx - Math.sin(az * DEG) * R * 1.5, cy - Math.cos(az * DEG) * R * 1.5);
                ctx.stroke();
            }
            ctx.globalAlpha = 1;
        }

        // Líneas de constelaciones
        if (opts.showLines) {
            ctx.strokeStyle = opts.colors.lines;
            ctx.lineWidth = lineWidth;
            ctx.lineJoin = "round";
            ctx.lineCap = "round";
            ctx.globalAlpha = 0.85;
            ctx.beginPath();
            data.lines.forEach(function (constellation) {
                constellation.forEach(function (segment) {
                    let previous = null;
                    segment.forEach(function (point) {
                        const p = project(point[0], point[1]);
                        if (p.up < minUp - 0.1) {
                            previous = null;
                            return;
                        }
                        const px = toPx(p);
                        if (previous) {
                            ctx.lineTo(px.x, px.y);
                        } else {
                            ctx.moveTo(px.x, px.y);
                        }
                        previous = px;
                    });
                });
            });
            ctx.stroke();
            ctx.globalAlpha = 1;
        }

        // Estrellas: más brillantes = más grandes
        ctx.fillStyle = opts.colors.stars;
        const base = B * 0.0021;
        data.stars.forEach(function (star) {
            const p = project(star[0], star[1]);
            if (p.up < minUp) return;
            const px = toPx(p);
            if (px.x < rect.x - 5 || px.x > rect.x + rect.w + 5 || px.y < rect.y - 5 || px.y > rect.y + rect.h + 5) return;

            const mag = star[2];
            const radius = base * Math.max(0.35, Math.min(3.2, 1 + (3.5 - mag) * 0.5));
            ctx.globalAlpha = mag > 5 ? 0.7 : 1;
            ctx.beginPath();
            ctx.arc(px.x, px.y, radius, 0, Math.PI * 2);
            ctx.fill();
        });
        ctx.globalAlpha = 1;

        // Nombres de constelaciones
        if (opts.showNames) {
            const size = B * 0.0115;
            ctx.font = `500 ${size}px ${opts.font || "Poppins"}, sans-serif`;
            ctx.fillStyle = opts.colors.names || opts.colors.lines;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.globalAlpha = 0.9;
            data.names.forEach(function (item) {
                if (item[3] > 2) return; // solo las más conocidas
                const p = project(item[0], item[1]);
                if (p.up < (round ? 0.08 : minUp)) return;
                const px = toPx(p);
                ctx.fillText(item[2].toUpperCase(), px.x, px.y + size * 1.2);
            });
            ctx.globalAlpha = 1;
        }

        ctx.restore();

        // Borde del horizonte en la forma circular
        if (round) {
            ctx.save();
            ctx.strokeStyle = opts.colors.lines;
            ctx.lineWidth = lineWidth * 1.5;
            ctx.beginPath();
            ctx.arc(cx, cy, R, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }
    }

    return { draw, localToDate, timeZoneFor, makeProjector };

})();
