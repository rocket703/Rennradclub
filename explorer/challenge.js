const ExplorerChallenge = (() => {
    const retiredNames = {
        dom: "Magdeburger Dom",
        rotehorn: "Stadtpark Rotehorn",
        hafen: "Treffpunkt Wissenschaftshafen",
        stern: "Spur am Stern"
    };
    function distance(lat, lon, cp) {
        const rad = n => n * Math.PI / 180;
        const a = Math.sin(rad(cp.lat-lat)/2)**2 + Math.cos(rad(lat))*Math.cos(rad(cp.lat))*Math.sin(rad(cp.lon-lon)/2)**2;
        return 12742000 * Math.asin(Math.sqrt(Math.min(1,a)));
    }
    function magic(bytes, offset, text) {
        return Array.from(text).every((char, index) => bytes[offset + index] === char.charCodeAt(0));
    }

    async function photoFormat(file) {
        const head = await file.slice(0, 256).arrayBuffer();
        const bytes = new Uint8Array(head);
        if (bytes[0] === 255 && bytes[1] === 216) return "JPEG";
        if (bytes[0] === 137 && magic(bytes, 1, "PNG\r\n\x1a\n")) return "PNG";
        if (magic(bytes, 0, "RIFF") && magic(bytes, 8, "WEBP")) return "WebP";
        if (head.byteLength >= 16 && magic(bytes, 4, "ftyp")) {
            const boxEnd = Math.min(new DataView(head).getUint32(0), bytes.length);
            const brands = [String.fromCharCode(...bytes.slice(8, 12))];
            for (let offset = 16; offset + 4 <= boxEnd; offset += 4) {
                brands.push(String.fromCharCode(...bytes.slice(offset, offset + 4)));
            }
            if (brands.some(brand => ["avif", "avis"].includes(brand))) return "AVIF";
            if (brands.some(brand => ["heic", "heix", "hevc", "hevx", "mif1", "msf1"].includes(brand))) return "HEIC/HEIF";
        }
        return null;
    }

    async function readPhotoMetadata(file, format) {
        if (format !== "WebP") return exifr.parse(file, {reviveValues: false});

        // WebP stores EXIF in a RIFF chunk; exifr can parse the TIFF payload directly.
        const buffer = await file.arrayBuffer();
        const view = new DataView(buffer);
        const bytes = new Uint8Array(buffer);
        const end = Math.min(view.byteLength, view.getUint32(4, true) + 8);
        for (let offset = 12; offset + 8 <= end;) {
            const start = offset + 8;
            const length = view.getUint32(offset + 4, true);
            if (start + length > end) break;
            if (magic(bytes, offset, "EXIF") && length >= 8) {
                const padding = magic(bytes, start, "Exif\0\0") ? 6 : 0;
                return exifr.parse(buffer.slice(start + padding, start + length), {reviveValues: false});
            }
            offset = start + length + (length % 2);
        }
        return null;
    }

    async function thumbnail(file, format) {
        const url = URL.createObjectURL(file);
        try {
            const img = new Image();
            img.src = url;
            try {
                await img.decode();
            } catch {
                throw Error(format === "HEIC/HEIF"
                    ? "Dieser Browser kann das HEIC-Foto nicht öffnen. Nutze einen Browser mit HEIC-Unterstützung oder exportiere es als JPEG mit Standort und Aufnahmedatum."
                    : "Dieses "+format+"-Foto kann der Browser nicht öffnen. Bitte wähle das Original oder exportiere es als JPEG mit Standort und Aufnahmedatum.");
            }
            const canvas = document.createElement("canvas");
            const ctx = canvas.getContext("2d");
            function encode(size, quality) {
                const scale = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight));
                canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
                canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
                ctx.fillStyle = "#fff";
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                return canvas.toDataURL("image/jpeg", quality);
            }
            // The database limit applies to the whole ASCII data URL, not the JPEG bytes.
            const maxPhotoLength = 524288;
            let photo = encode(640, 0.78);
            if (photo.length > maxPhotoLength) photo = encode(440, 0.65);
            if (!photo.startsWith("data:image/jpeg;base64,") || photo.length > maxPhotoLength) {
                throw Error("Für dieses Foto konnte keine speicherbare Vorschau erstellt werden.");
            }
            return photo;
        } finally { URL.revokeObjectURL(url); }
    }
    function capturedAt(value) {
        const parts = typeof value === "string" && /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(value.trim());
        if (!parts) return null;
        const [, year, month, day, hour, minute, second] = parts;
        const iso = `${year}-${month}-${day}`;
        const date = new Date(iso);
        if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== iso
            || Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) return null;
        return {date: iso, time: `${hour}:${minute}:${second}`};
    }
    const capturedOn = value => capturedAt(value)?.date ?? null;

    function score(cp, photoDistance = null) {
        if (cp.radius <= 0) return null;
        if (photoDistance !== null && !(photoDistance >= 0 && photoDistance <= cp.radius)) return null;
        const estimatedKm = Math.round(distance(52.11629, 11.63188, cp) * 1.25) / 1000;
        const accuracy = photoDistance === null ? 0 : 30 * (1 - photoDistance / cp.radius) ** 2;
        return Math.round((50 + 2 * estimatedKm + accuracy) * 100 + 1e-8) / 100;
    }

    const formatPoints = new Intl.NumberFormat("de-DE", {maximumFractionDigits: 2});
    return {retiredNames,distance,photoFormat,readPhotoMetadata,thumbnail,capturedAt,capturedOn,score,formatPoints};
})();
