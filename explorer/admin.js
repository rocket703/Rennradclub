(() => {
    const el = id => document.getElementById(id);
    const panel = el("checkpoint-admin");
    const link = el("admin-link");
    const form = el("admin-form");
    const fields = el("admin-fields");
    const status = el("admin-status");
    const removeForm = el("admin-remove-form");
    const removeFields = el("admin-remove-fields");
    const existing = el("admin-existing");
    let account = null;
    const type = el("admin-type");
    const stopsInput = el("admin-stops");
    function updateType() {
        const multi = type.value === "collection";
        el("admin-single").hidden = el("admin-coordinates").disabled = multi;
        el("admin-stops-panel").hidden = stopsInput.disabled = !multi;
        el("admin-time-window").hidden = el("admin-window-start").disabled = el("admin-window-end").disabled = type.value !== "time_window";
    }
    type.onchange = updateType;
    form.addEventListener("reset", () => queueMicrotask(updateType));
    updateType();

    async function refreshExisting(owner) {
        removeFields.disabled = true;
        try {
            const {data, error} = await owner.client.from("explorer_checkpoints")
                .select("*").eq("active", true).order("name");
            if (account !== owner) return;
            if (error) throw error;
            const groups = new Map(data.map(cp => [cp.collection_id || cp.id, cp]));
            const placeholder = new Option(data.length ? "Checkpoint auswählen" : "Keine aktiven Checkpoints", "");
            existing.replaceChildren(placeholder, ...[...groups.values()].map(cp => new Option((cp.collection_name ? cp.collection_name+" (Sammlung)" : cp.name)+" · "+cp.category, cp.id)));
            removeFields.disabled = !data.length;
        } catch {
            if (account === owner) status.textContent = "Die Liste der Checkpoints konnte nicht geladen werden.";
        }
    }

    document.addEventListener("explorer-account-change", event => {
        account = event.detail;
        panel.hidden = link.hidden = fields.disabled = removeFields.disabled = true;
        status.textContent = "";
        form.reset();
        const owner = account;
        if (!owner) return;
        setTimeout(async () => {
            try {
                const {data, error} = await owner.client.rpc("explorer_is_admin");
                if (account !== owner || error || data !== true) return;
                panel.hidden = link.hidden = fields.disabled = false;
                document.dispatchEvent(new CustomEvent("explorer-admin-ready", {detail: owner}));
                await refreshExisting(owner);
            } catch {
                // Keep the form hidden if the role cannot be verified.
            }
        }, 0);
    });

    form.onsubmit = async event => {
        event.preventDefault();
        const owner = account;
        if (!owner || panel.hidden || fields.disabled) return;
        const values = new FormData(form);
        const text = key => values.get(key).trim();
        const parse = value => /^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/.exec(value);
        const valid = pair => pair && Math.abs(Number(pair[1])) <= 90 && Math.abs(Number(pair[2])) <= 180;
        const multi = type.value === "collection";
        const timeWindow = type.value === "time_window";
        const stops = [];
        if (multi) {
            for (const line of stopsInput.value.trim().split("\n")) {
                const [name, position, extra] = line.split("|").map(part => part.trim());
                const pair = parse(position);
                if (!name || name.length > 100 || extra !== undefined || !valid(pair)) {
                    status.textContent = "Bitte prüfe Pflichtort "+(stops.length+1)+" (Name | Breitengrad, Längengrad).";
                    return;
                }
                stops.push({name, lat:Number(pair[1]), lon:Number(pair[2])});
            }
            if (stops.length < 2 || new Set(stops.map(s => [s.lat,s.lon].join(","))).size !== stops.length) {
                status.textContent = "Gib mindestens zwei Orte mit jeweils unterschiedlichen Koordinaten an.";
                return;
            }
        }
        const coordinates = multi ? null : parse(text("coordinates"));
        if (!multi && !valid(coordinates)) {
            status.textContent = "Bitte gib Breiten- und Längengrad ein, z. B. 52.11629, 11.63188.";
            el("admin-coordinates").focus();
            return;
        }
        const checkpoint = {
            name: text("name"),
            category: text("category"),
            description: text("description"),
            checkpoint_type: timeWindow ? "time_window" : "single",
            ...(!multi && {lat:Number(coordinates[1]), lon:Number(coordinates[2])}),
            radius: Number(values.get("radius")),
            ...(!timeWindow ? {} : {window_start: values.get("window_start"), window_end: values.get("window_end")})
        };
        if (!checkpoint.name || !checkpoint.category || !checkpoint.description) {
            status.textContent = "Bitte ergänze Name, Kategorie und Fotoaufgabe.";
            return;
        }
        if (timeWindow && (!checkpoint.window_start || !checkpoint.window_end || checkpoint.window_start === checkpoint.window_end)) {
            status.textContent = "Bitte gib ein gültiges Zeitfenster mit unterschiedlicher Anfangs- und Endzeit an.";
            return;
        }

        fields.disabled = true;
        status.textContent = "Checkpoint wird veröffentlicht …";
        try {
            if (multi) {
                const {data, error} = await owner.client.rpc("explorer_add_collection", {
                    p_name:checkpoint.name, p_category:checkpoint.category, p_description:checkpoint.description,
                    p_radius:checkpoint.radius, p_stops:stops
                });
                if (account !== owner) return;
                if (error) throw error;
                form.reset();
                status.textContent = checkpoint.name+" mit "+stops.length+" Pflichtorten veröffentlicht.";
                document.dispatchEvent(new CustomEvent("explorer-checkpoint-added", {detail:data}));
                await refreshExisting(owner);
                return;
            }
            const {data, error} = await owner.client.from("explorer_checkpoints")
                .insert(checkpoint).select("id,name,lat,lon,radius").single();
            if (account !== owner) return;
            if (error) throw error;
            form.reset();
            status.textContent = data.name + " veröffentlicht · bis zu "
                + ExplorerChallenge.formatPoints.format(ExplorerChallenge.score(data,0)) + " Punkte.";
            document.dispatchEvent(new CustomEvent("explorer-checkpoint-added", {detail: data.id}));
            await refreshExisting(owner);
        } catch (error) {
            if (account !== owner) return;
            status.textContent = error?.code === "PGRST202" ? "Bitte zuerst supabase-ranking-2027.sql in Supabase ausführen." : error?.code === "42501"
                ? "Dieses Konto darf keine Checkpoints veröffentlichen."
                : "Der Checkpoint konnte nicht gespeichert werden. Bitte versuche es erneut.";
        } finally {
            if (account === owner) fields.disabled = false;
        }
    };

    removeForm.onsubmit = async event => {
        event.preventDefault();
        const owner = account;
        const id = existing.value;
        if (!owner || panel.hidden || fields.disabled || removeFields.disabled || !id) return;
        const name = existing.selectedOptions[0].textContent;
        if (!window.confirm(name + " aus dem Parcours entfernen? Der Checkpoint zählt dann nicht mehr zur Wertung. Fotos bleiben im Tagebuch.")) return;
        fields.disabled = removeFields.disabled = true;
        try {
            const {data, error} = await owner.client.rpc("explorer_remove_checkpoint", {p_checkpoint_id: id});
            if (account !== owner) return;
            if (error) throw error;
            status.textContent = data ? "Checkpoint aus dem Parcours entfernt." : "Der Checkpoint ist nicht mehr aktiv.";
            document.dispatchEvent(new CustomEvent("explorer-checkpoint-changed"));
        } catch (error) {
            if (account === owner) status.textContent = error?.code === "42501"
                ? "Dieses Konto darf keine Checkpoints verwalten."
                : "Die Änderung konnte nicht gespeichert werden. Prüfe, ob die aktuelle SQL-Datei ausgeführt wurde.";
        } finally {
            if (account === owner) {
                fields.disabled = false;
                await refreshExisting(owner);
            }
        }
    };
})();
