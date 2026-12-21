(() => {
    const {checkpoints,distance,visits,thumbnail} = ExplorerChallenge;
    const el = id => document.getElementById(id);
    const node = (tag,text) => Object.assign(document.createElement(tag),{textContent:text});
    let selected = checkpoints[0], saved = [], busy = false, storageOK = false, map;
    const markers = new Map();
    function select(cp) {
        selected = cp;
        el("feedback").textContent = "";
        render();
        if (map) { map.panTo([cp.lat,cp.lon]); markers.get(cp.id).openTooltip(); }
    }
    function render() {
        const cp = selected;
        const entry = saved.find(v => v.id === cp.id);
        const points = checkpoints.filter(c => saved.some(v => v.id === c.id)).reduce((sum,c)=>sum+c.points,0);
        el("score").textContent = saved.length+" von "+checkpoints.length+" Checkpoints · "+points+" Punkte";
        el("bar").max = checkpoints.length;
        el("bar").value = saved.length;
        el("badges").textContent = saved.length === checkpoints.length ? "Abzeichen: Erste Spur · Parcours komplett" : saved.length ? "Abzeichen: Erste Spur" : "Dein erster Checkpoint bringt dir das Abzeichen „Erste Spur“.";
        el("places").replaceChildren(...checkpoints.map(c => {
            const collected = saved.some(v=>v.id===c.id);
            const button = node("button",(collected?"✓ ":"")+c.name);
            button.setAttribute("aria-pressed",String(cp.id===c.id));
            button.onclick = () => select(c);
            markers.get(c.id)?.setStyle({fillColor:collected?"#148354":"#164782",radius:c.id===cp.id?11:8});
            return button;
        }));
        el("category").textContent = cp.category;
        el("name").textContent = cp.name;
        el("description").textContent = cp.description;
        el("facts").textContent = cp.points+" Punkte · "+cp.radius+" m Radius · "+(entry?"Gesammelt":"Noch offen");
        el("photo").src = entry?.photo || "../img/gruppe.jpg";
        el("photo").alt = entry ? "Dein Foto: "+cp.name : "Gruppenfoto des Radsportclubs";
        el("caption").textContent = entry ? "Dein Checkpoint-Foto" : "Symbolbild aus dem Verein · Hier erscheint dein Foto.";
        el("proof").disabled = !!entry || busy || !storageOK;
        el("diary").replaceChildren(...saved.slice().sort((a,b)=>b.time-a.time).map(v=>{
            const figure = node("figure","");
            const image = new Image();
            image.src = v.photo;
            const name = checkpoints.find(c=>c.id===v.id)?.name || v.id;
            image.alt = "Dein Foto: "+name;
            figure.append(image,node("figcaption",name+" · "+new Date(v.time).toLocaleDateString("de-DE")));
            return figure;
        }));
        if (!saved.length) el("diary").textContent = "Noch keine Fotos gesammelt.";
        const rows = [["Elberadlerin",55],["Speichenfuchs",20],["Du (lokal)",points]];
        el("ranking").replaceChildren(...rows.sort((a,b)=>b[1]-a[1]).map(([name,n])=>node("li",name+" · "+n+" Punkte")));
    }
    async function refresh() {
        try { saved = await visits(); storageOK = true; }
        catch { storageOK = false; el("feedback").textContent = "Der lokale Fotospeicher ist nicht verfügbar."; }
        render();
    }
    el("proof").onchange = async event => {
        const cp = selected, file = event.target.files[0];
        if (!file || busy) return;
        busy = true;
        render();
        const report = msg => { if (selected===cp) el("feedback").textContent = msg; };
        report("Foto wird geprüft …");
        try {
            if (file.size > 25*1024*1024) throw Error("Bitte wähle ein JPEG unter 25 MB.");
            const signature = new Uint8Array(await file.slice(0,2).arrayBuffer());
            if (signature[0]!==255 || signature[1]!==216) throw Error("Bitte wähle ein JPEG-Original mit Standortdaten.");
            const gps = await exifr.gps(file);
            if (!Number.isFinite(gps?.latitude) || !Number.isFinite(gps?.longitude) || Math.abs(gps.latitude)>90 || Math.abs(gps.longitude)>180)
                throw Error("Keine gültigen GPS-Daten gefunden. Nutze das Originalfoto mit aktivierter Standortaufzeichnung.");
            const meters = distance(gps.latitude,gps.longitude,cp);
            if (meters > cp.radius) throw Error("Außerhalb des Radius: "+Math.ceil(meters)+" m entfernt, erlaubt sind "+cp.radius+" m.");
            const photo = await thumbnail(file);
            await visits({id:cp.id,time:Date.now(),photo});
            report("Checkpoint gesammelt! Dein Foto ist im Tagebuch.");
        } catch (error) {
            report(error.name==="ConstraintError" ? "Diesen Checkpoint hast du bereits gesammelt." : error.name==="Error" ? error.message : "Das Foto konnte nicht gelesen oder lokal gespeichert werden.");
        } finally {
            busy = false;
            el("proof").value = "";
            await refresh();
        }
    };
    async function syncMap() {
        const consent = window.RCM_CONSENT;
        if (!consent.osmAllowed()) {
            map?.remove(); map = null; markers.clear();
            el("map").hidden = true; el("gate").hidden = false; return;
        }
        try {
            const L = await consent.loadLeaflet();
            if (map || !consent.osmAllowed()) return;
            el("gate").hidden = true; el("map").hidden = false;
            map = L.map("map",{scrollWheelZoom:false});
            L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
            checkpoints.forEach(cp=>{
                const marker = L.circleMarker([cp.lat,cp.lon],{color:"#fff",weight:3,fillOpacity:1}).addTo(map).bindTooltip(cp.name);
                marker.on("click",()=>select(cp));
                markers.set(cp.id,marker);
            });
            map.fitBounds(checkpoints.map(cp=>[cp.lat,cp.lon]),{padding:[25,25]});
            render();
        } catch { el("mapText").textContent = "Karte nicht verfügbar. Du kannst alle Orte über die Liste auswählen."; }
    }
    el("settings").onclick = () => window.RCM_CONSENT.showSettings();
    document.addEventListener("rcm-consent-change",syncMap);
    window.addEventListener("focus",refresh);
    render(); refresh(); syncMap();
})();
