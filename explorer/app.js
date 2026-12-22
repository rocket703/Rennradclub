(() => {
    const {retiredNames,distance,photoFormat,readPhotoMetadata,thumbnail,capturedAt,score,formatPoints} = ExplorerChallenge;
    const firstCaptureDay = "2026-12-01";
    const el = id => document.getElementById(id);
    const node = (tag,text) => Object.assign(document.createElement(tag),{textContent:text});
    let checkpoints = [], selected, saved = [], busy = false, storageOK = false, catalogOnline = false, map, leaflet;
    let account = null;
    let deletingPhoto = false;
    let loadVersion = 0;
    const mapPermissionMessage = el("mapText").textContent;
    const markers = new Map();
    function select(cp) {
        selected = cp;
        render();
        if (map) { map.panTo([cp.lat,cp.lon]); markers.get(cp.id)?.openTooltip(); }
    }
    const targetId = cp => cp.collection_id || cp.id;
    const labelFor = cp => cp.collection_name ? cp.collection_name+" · "+cp.name : cp.name;
    const average = values => Math.round(values.reduce((sum,n) => sum + Math.round(n*100),0)/values.length)/100;
    function progress(visits) {
        const eligible = new Map(visits.filter(v => v.photo && v.capturedOn >= firstCaptureDay).map(v => [v.id,v]));
        const groups = new Map(), collected = new Map(), proven = new Map();
        for (const cp of checkpoints) {
            const id = targetId(cp);
            if (!groups.has(id)) groups.set(id, []);
            groups.get(id).push(cp);
            const visit = eligible.get(cp.id);
            if (!visit) continue;
            const points = score(cp, visit.photoDistance);
            if (points !== null) proven.set(cp.id, points);
        }
        for (const [id, stops] of groups) {
            if (stops.every(s => proven.has(s.id))) collected.set(id, average(stops.map(s => proven.get(s.id))));
        }
        return {groups, collected, proven};
    }
    function render() {
        const cp = selected;
        const entry = saved.find(v => v.id === cp?.id);
        const {groups, collected, proven} = progress(saved);
        const points = [...collected.values()].reduce((sum,value) => sum + value,0);
        el("score").textContent = collected.size+" von "+groups.size+" Checkpoints · "+formatPoints.format(points)+" Punkte";
        el("bar").max = Math.max(1, groups.size);
        el("bar").value = collected.size;
        el("badges").textContent = collected.size && collected.size === groups.size ? "Abzeichen: Erste Spur · Parcours komplett" : collected.size ? "Abzeichen: Erste Spur" : "Dein erster Checkpoint bringt dir das Abzeichen „Erste Spur“.";
        const places = el("places");
        places.disabled = !checkpoints.length;
        const options = checkpoints.map(c => {
            const earned = proven.has(c.id);
            markers.get(c.id)?.setStyle({fillColor:earned?"#148354":"#164782",radius:c.id===cp?.id?11:8});
            return new Option((earned?"✓ ":"")+labelFor(c), c.id, false, c.id === cp?.id);
        });
        places.replaceChildren(...(options.length ? options : [new Option("Keine Checkpoints verfügbar", "")]));
        el("detail").hidden = !cp;
        el("category").textContent = cp?.category ?? "";
        el("name").textContent = cp?.name ?? "";
        el("description").textContent = cp?.description ?? "";
        const stops = cp && groups.get(targetId(cp));
        const possible = cp && average(stops.map(s => score(s,0)));
        const actual = cp && collected.get(targetId(cp));
        const panel = el("collection-progress");
        panel.hidden = !cp?.collection_id;
        if (!panel.hidden) {
            const count = stops.filter(s => proven.has(s.id)).length;
            const list = node("ul","");
            for (const stop of stops) {
                const item = node("li","");
                const button = node("button",(proven.has(stop.id) ? "✓ " : "Offen · ")+stop.name);
                button.type = "button";
                button.disabled = stop.id === cp.id;
                button.onclick = () => select(stop);
                item.append(button);
                list.append(item);
            }
            panel.replaceChildren(node("strong",cp.collection_name+" · "+count+" von "+stops.length+" Orten"),
                node("p",actual === undefined ? "Je Ort ein GPS-Foto. Punkte gibt es erst für die vollständige Sammlung." : "Sammlung komplett!"), list);
        }
        el("facts").textContent = !cp ? "" : possible === null ? "Referenzstrecke fehlt · noch nicht wertbar"
            : (actual === undefined ? "Bis zu "+formatPoints.format(possible) : formatPoints.format(actual))
              +" Punkte · "+cp.radius+" m Radius"
              +(cp.checkpoint_type === "time_window" ? " · täglich "+cp.window_start.slice(0,5)+"–"+cp.window_end.slice(0,5) : "")
              +" · "+(proven.has(cp.id)?(cp.collection_id?"Ort nachgewiesen":"Gesammelt"):entry?"Neues Foto nötig":"Noch offen");
        el("checkpoint-photo").hidden = !entry?.photo;
        if (entry?.photo) {
            el("photo").src = entry.photo;
            el("photo").alt = "Dein Foto: "+cp.name;
        } else {
            el("photo").removeAttribute("src");
            el("photo").alt = "";
        }
        el("upload-button").disabled = busy || !storageOK || !catalogOnline || !checkpoints.length;
        const photos = saved.filter(v => v.photo).sort((a,b)=>b.time-a.time);
        el("diary").replaceChildren(...photos.map(v=>{
            const figure = node("figure","");
            const image = new Image();
            image.src = v.photo;
            const name = v.name || checkpoints.find(c=>c.id===v.id)?.name || retiredNames[v.id] || "Entfernter Checkpoint";
            image.alt = "Dein Foto: "+name;
            const label = retiredNames[v.id] ? name+" (Vorschau)" : v.isArchived ? name+" (nicht mehr im Parcours)" : name;
            const note = v.capturedOn ? new Date(v.capturedOn + "T12:00:00").toLocaleDateString("de-DE") : "Ohne bestätigtes Aufnahmedatum · nicht gewertet";
            const remove = node("button", "Foto löschen");
            remove.type = "button";
            remove.disabled = deletingPhoto;
            remove.setAttribute("aria-label", "Foto zu "+name+" löschen");
            remove.onclick = () => deletePhoto(v.id, name);
            figure.append(image,node("figcaption",label+" · "+note),remove);
            return figure;
        }));
        if (storageOK && !photos.length) el("diary").textContent = "Noch keine Fotos im Tagebuch.";
    }

    async function deletePhoto(id, name) {
        const owner = account;
        if (!owner || deletingPhoto || !window.confirm("Foto zu "+name+" löschen? Damit verlierst du auch den gesammelten Checkpoint und seine Punkte.")) return;
        const status = el("diary-action");
        deletingPhoto = true;
        status.textContent = "Foto wird gelöscht …";
        render();
        try {
            const {error} = await owner.client.rpc("explorer_delete_photo", {p_checkpoint_id: id});
            if (account !== owner) return;
            if (error) throw error;
            saved = saved.filter(visit => visit.id !== id);
            status.textContent = "Foto gelöscht. Der Checkpoint und seine Punkte wurden aus der Wertung entfernt.";
            document.dispatchEvent(new Event("explorer-visit-changed"));
            await refresh();
        } catch (error) {
            if (account !== owner) return;
            status.textContent = error?.code === "PGRST202"
                ? "Das Löschen ist in der Datenbank noch nicht freigeschaltet."
                : "Das Foto konnte nicht gelöscht werden. Bitte versuche es erneut.";
        } finally {
            if (account === owner) {
                deletingPhoto = false;
                render();
                status.focus();
            }
        }
    }
    async function refresh(preferredId) {
        if (!account) return;
        const owner = account;
        const version = ++loadVersion;
        await Promise.all([loadCatalog(owner, version, preferredId), loadDiary(owner, version)]);
    }

    async function loadCatalog(owner, version, preferredId) {
        let next;
        try {
            const {data, error} = await owner.client.from("explorer_checkpoints")
                .select("*").eq("active", true).order("sort_order");
            if (version !== loadVersion) return;
            if (error) throw error;
            next = data;
            catalogOnline = true;
            el("catalog-status").hidden = true;
            el("catalog-retry").hidden = true;
        } catch {
            if (version !== loadVersion) return;
            catalogOnline = false;
            next = checkpoints;
            if (!next.length) {
                try {
                    const response = await fetch("checkpoint-preview.json?v=1");
                    if (response.ok) next = await response.json();
                } catch { /* The retry remains available even if the snapshot cannot load. */ }
            }
            if (version !== loadVersion) return;
            el("catalog-status").textContent = next.length
                ? "Das ist der letzte verfügbare Stand. Foto-Uploads sind erst wieder möglich, wenn die Checkpoints neu geladen wurden."
                : "Die Checkpoints konnten nicht geladen werden.";
            el("catalog-status").hidden = false;
            el("catalog-retry").hidden = false;
        }
        checkpoints = next;
        selected = checkpoints.find(cp => (preferredId && cp.collection_id === preferredId) || cp.id === (preferredId ?? selected?.id)) ?? checkpoints[0];
        render();
        await syncMap();
        if (version === loadVersion && preferredId && (selected?.id === preferredId || selected?.collection_id === preferredId)) select(selected);
    }

    async function loadDiary(owner, version) {
        try {
            let result = await owner.client.from("explorer_visits")
                .select("*,explorer_checkpoints(name,active)").eq("user_id", owner.userId);
            if (version !== loadVersion) return;
            if (result.error?.code === "PGRST200") {
                result = await owner.client.from("explorer_visits").select("*").eq("user_id", owner.userId);
            }
            if (version !== loadVersion) return;
            if (result.error) throw result.error;
            saved = result.data.map(row => ({
                id: row.checkpoint_id,
                photo: row.photo,
                time: Date.parse(row.collected_at),
                capturedOn: row.captured_on,
                photoDistance: row.photo_distance_m ?? null,
                name: row.explorer_checkpoints?.name,
                isArchived: row.explorer_checkpoints?.active === false
            }));
            storageOK = true;
            el("diary-status").textContent = "";
            el("diary-retry").hidden = true;
        } catch {
            if (version !== loadVersion) return;
            storageOK = false;
            el("diary-status").textContent = "Dein Fototagebuch konnte nicht geladen werden.";
            el("diary-retry").hidden = false;
        }
        render();
    }
    el("upload-button").onclick = () => el("proof").click();
    el("proof").onchange = async event => {
        const file = event.target.files[0], owner = account;
        if (!file || busy || !owner || !storageOK || !catalogOnline) return;
        busy = true;
        render();
        const report = msg => { if (account===owner) el("feedback").textContent = msg; };
        report("Foto wird geprüft …");
        try {
            if (file.size > 25*1024*1024) throw Error("Bitte wähle ein Foto bis 25 MB.");
            const format = await photoFormat(file);
            if (!format) throw Error("Dieses Dateiformat wird nicht unterstützt. Wähle JPEG, PNG, WebP, AVIF oder HEIC/HEIF.");
            let metadata;
            try {
                metadata = await readPhotoMetadata(file, format);
            } catch {
                throw Error("Die Fotodaten konnten nicht gelesen werden. Bitte wähle die unveränderte Originaldatei.");
            }
            const {latitude, longitude} = metadata ?? {};
            if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude)>90 || Math.abs(longitude)>180)
                throw Error("Keine gültigen GPS-Daten gefunden. Nutze das Originalfoto mit aktivierter Standortaufzeichnung.");
            const captured = capturedAt(metadata?.DateTimeOriginal);
            if (!captured) throw Error("Keine gültige Original-Aufnahmezeit gefunden. Bitte nutze das Originalfoto.");
            if (captured.date < firstCaptureDay) throw Error("Das Foto ist zu alt. Gewertet werden Aufnahmen ab dem 01.12.2026.");
            const nearby = checkpoints.map(cp => ({cp, meters:distance(latitude,longitude,cp)}))
                .filter(hit => hit.meters <= hit.cp.radius).sort((a,b) => a.meters-b.meters);
            if (!nearby.length) throw Error("Das Foto liegt außerhalb aller Checkpoint-Radien.");
            const inWindow = hit => hit.cp.checkpoint_type !== "time_window" || (() => {
                const time = captured.time.slice(0,5);
                const start = hit.cp.window_start.slice(0,5), end = hit.cp.window_end.slice(0,5);
                return start <= end
                    ? time >= start && time <= end
                    : time >= start || time <= end;
            })();
            const match = nearby.find(inWindow);
            if (!match) throw Error("Das Foto liegt zwar am Checkpoint, aber außerhalb des vorgegebenen Zeitfensters.");
            const {cp} = match;
            const photoDistance = Math.round(match.meters * 100) / 100;
            const awarded = score(cp, photoDistance);
            if (awarded === null) throw Error("Das Foto liegt außerhalb des erlaubten Radius.");
            if (account !== owner) return;
            const existing = saved.find(v => v.id === cp.id);
            if (existing?.capturedOn && existing.photo) throw Error(cp.name+" hast du bereits gesammelt.");
            const photo = await thumbnail(file, format);
            if (account !== owner) return;
            report("Foto wird gespeichert …");
            const visits = owner.client.from("explorer_visits");
            const fields = {photo, captured_on: captured.date, captured_time: captured.time, photo_distance_m: photoDistance};
            const {data, error} = existing
                ? await visits.update(fields).eq("user_id", owner.userId).eq("checkpoint_id", cp.id)
                    .is(existing.photo ? "captured_on" : "photo", null).select("checkpoint_id")
                : await visits.insert({...fields, user_id: owner.userId, checkpoint_id: cp.id}).select("checkpoint_id");
            if (error?.code === "23505") throw Error("Diesen Checkpoint hast du bereits gesammelt.");
            if (error?.code === "PGRST204" || error?.code === "42703") {
                throw Error("Die Datenbank muss für die Fotowertung aktualisiert werden. Bitte informiere das Explorer-Team.");
            }
            if (error?.code === "42501") {
                throw Error("Das Foto wurde erkannt, aber die Datenbank hat das Speichern abgelehnt. Melde dich erneut an und prüfe, ob der Checkpoint noch aktiv ist.");
            }
            if (error?.code === "23514") throw Error("Das Foto wurde erkannt, erfüllt aber eine Speicherregel. Bitte informiere das Explorer-Team.");
            if (error) throw Error("Das Foto wurde erkannt, konnte aber nicht gespeichert werden. Prüfe deine Verbindung und versuche es erneut.");
            if (!data?.length) throw Error("Der Checkpoint wurde inzwischen gesammelt.");
            if (account === owner) {
                select(cp);
                document.dispatchEvent(new Event("explorer-visit-changed"));
                const result = progress([...saved, {id:cp.id, photo, capturedOn:captured.date, photoDistance}]);
                const total = result.collected.get(targetId(cp));
                report(total === undefined ? cp.name+" nachgewiesen. Die Sammlung ist noch offen."
                    : (cp.collection_name || cp.name)+" gesammelt! +"+formatPoints.format(total)+" Punkte.");
            }
        } catch (error) {
            report(error.name==="Error" ? error.message : "Das Foto konnte nicht gelesen oder gespeichert werden.");
        } finally {
            busy = false;
            el("proof").value = "";
            await refresh();
        }
    };
    async function syncMap() {
        const consent = window.RCM_CONSENT;
        const mapStatus = el("map-status");
        if (!account || !consent.osmAllowed()) {
            map?.remove(); map = null; markers.clear();
            el("map").hidden = true; el("gate").hidden = false;
            el("mapText").textContent = mapPermissionMessage;
            el("settings").hidden = false;
            mapStatus.hidden = true;
            return;
        }
        try {
            el("gate").hidden = true;
            if (!map) {
                mapStatus.textContent = "Karte wird geladen …";
                mapStatus.hidden = false;
            }
            leaflet ||= await consent.loadLeaflet();
            if (!account || !consent.osmAllowed()) return;
            const needsBounds = !map;
            let added = 0;
            if (!map) {
                el("map").hidden = false;
                map = leaflet.map("map",{scrollWheelZoom:false});
                const tiles = leaflet.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'});
                tiles.on("tileerror", () => {
                    mapStatus.textContent = "Ein Teil der Karte konnte nicht geladen werden. Die Checkpoint-Liste bleibt verfügbar.";
                    mapStatus.hidden = false;
                });
                tiles.on("load", () => {
                    if (mapStatus.textContent === "Karte wird geladen …") mapStatus.hidden = true;
                });
                tiles.addTo(map);
            }
            const activeIds = new Set(checkpoints.map(cp => cp.id));
            for (const [id, marker] of markers) {
                if (!activeIds.has(id)) {
                    marker.remove();
                    markers.delete(id);
                }
            }
            checkpoints.filter(cp => !markers.has(cp.id)).forEach(cp=>{
                const title = node("span",labelFor(cp));
                const marker = leaflet.circleMarker([cp.lat,cp.lon],{color:"#fff",weight:3,fillOpacity:1}).addTo(map).bindTooltip(title);
                marker.on("click",()=>select(checkpoints.find(current => current.id === cp.id) ?? cp));
                markers.set(cp.id,marker);
                added++;
            });
            if (checkpoints.length && (needsBounds || added === checkpoints.length)) {
                map.fitBounds(checkpoints.map(cp=>[cp.lat,cp.lon]),{padding:[25,25],maxZoom:15});
            } else if (needsBounds) {
                map.setView([52.13,11.63],10);
            }
            render();
        } catch {
            if (!account || !consent.osmAllowed()) return;
            map?.remove(); map = null; markers.clear();
            el("map").hidden = true;
            mapStatus.textContent = "Die Karte konnte nicht geladen werden. Du kannst die Checkpoints aus der Liste auswählen.";
            mapStatus.hidden = false;
        }
    }
    el("settings").onclick = () => window.RCM_CONSENT.showSettings();
    el("places").onchange = event => {
        const checkpoint = checkpoints.find(cp => cp.id === event.target.value);
        if (checkpoint) select(checkpoint);
    };
    el("diary-retry").onclick = () => refresh();
    el("catalog-retry").onclick = () => refresh();
    document.addEventListener("explorer-account-change", event => {
        account = event.detail;
        deletingPhoto = false;
        el("diary-action").textContent = "";
        loadVersion++;
        saved = [];
        storageOK = false;
        catalogOnline = false;
        checkpoints = [];
        selected = undefined;
        el("feedback").textContent = "";
        el("diary-status").textContent = account ? "Einträge werden geladen …" : "";
        el("diary-retry").hidden = true;
        el("catalog-status").hidden = !account;
        el("catalog-status").textContent = account ? "Checkpoints werden geladen …" : "";
        el("catalog-retry").hidden = true;
        render();
        syncMap();
        if (account) setTimeout(refresh, 0);
    });
    document.addEventListener("rcm-consent-change",syncMap);
    document.addEventListener("explorer-checkpoint-added", event => refresh(event.detail));
    document.addEventListener("explorer-checkpoint-changed", () => refresh());
    window.addEventListener("focus", () => refresh());
    render();
})();
