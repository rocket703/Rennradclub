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
    async function thumbnail(file) {
        const url = URL.createObjectURL(file);
        try {
            const img = new Image();
            img.src = url;
            await img.decode();
            const scale = Math.min(1,640/Math.max(img.width,img.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1,Math.round(img.width*scale));
            canvas.height = Math.max(1,Math.round(img.height*scale));
            canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
            return canvas.toDataURL("image/jpeg",0.78);
        } finally { URL.revokeObjectURL(url); }
    }
    function capturedOn(value) {
        const parts = typeof value === "string" && /^(\d{4}):(\d{2}):(\d{2}) \d{2}:\d{2}:\d{2}$/.exec(value.trim());
        if (!parts) return null;
        const [, year, month, day] = parts;
        const iso = `${year}-${month}-${day}`;
        const date = new Date(iso);
        return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
    }

    function score(cp, photoDistance = null) {
        if (cp.radius <= 0) return null;
        if (photoDistance !== null && !(photoDistance >= 0 && photoDistance <= cp.radius)) return null;
        const estimatedKm = Math.round(distance(52.11629, 11.63188, cp) * 1.25) / 1000;
        const accuracy = photoDistance === null ? 0 : 30 * (1 - photoDistance / cp.radius) ** 2;
        return Math.round((50 + 2 * estimatedKm + accuracy) * 100 + 1e-8) / 100;
    }

    const formatPoints = new Intl.NumberFormat("de-DE", {maximumFractionDigits: 2});
    return {retiredNames,distance,thumbnail,capturedOn,score,formatPoints};
})();
