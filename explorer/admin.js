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
    const existingRoute = el("admin-existing-route");
    const existingAscent = el("admin-existing-ascent");
    let account = null;

    existing.onchange = () => {
        const selected = existing.selectedOptions[0];
        existingRoute.value = selected?.dataset.route ?? "";
        existingAscent.value = selected?.dataset.ascent ?? "";
    };

    async function refreshExisting(owner) {
        removeFields.disabled = true;
        try {
            const {data, error} = await owner.client.from("explorer_checkpoints")
                .select("id,name,category,route_km,ascent_m").eq("active", true).order("name");
            if (account !== owner) return;
            if (error) throw error;
            const placeholder = new Option(data.length ? "Checkpoint auswählen" : "Keine aktiven Checkpoints", "");
            existing.replaceChildren(placeholder, ...data.map(cp => {
                const option = new Option(cp.name+" · "+cp.category, cp.id);
                option.dataset.route = cp.route_km ?? "";
                option.dataset.ascent = cp.ascent_m ?? "";
                return option;
            }));
            existing.onchange();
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
        const coordinates = /^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/.exec(text("coordinates"));
        if (!coordinates || Math.abs(Number(coordinates[1])) > 90 || Math.abs(Number(coordinates[2])) > 180) {
            status.textContent = "Bitte gib Breiten- und Längengrad ein, z. B. 52.11629, 11.63188.";
            el("admin-coordinates").focus();
            return;
        }
        const checkpoint = {
            name: text("name"),
            category: text("category"),
            description: text("description"),
            lat: Number(coordinates[1]),
            lon: Number(coordinates[2]),
            radius: Number(values.get("radius")),
            route_km: Number(values.get("route_km")),
            ascent_m: Number(values.get("ascent_m"))
        };
        if (!checkpoint.name || !checkpoint.category || !checkpoint.description) {
            status.textContent = "Bitte ergänze Name, Kategorie und Fotoaufgabe.";
            return;
        }

        fields.disabled = true;
        status.textContent = "Checkpoint wird veröffentlicht …";
        try {
            const {data, error} = await owner.client.from("explorer_checkpoints")
                .insert(checkpoint).select("id,name,route_km,ascent_m,radius").single();
            if (account !== owner) return;
            if (error) throw error;
            form.reset();
            status.textContent = data.name + " veröffentlicht · bis zu "
                + ExplorerChallenge.formatPoints.format(ExplorerChallenge.score(data,0)) + " Punkte.";
            document.dispatchEvent(new CustomEvent("explorer-checkpoint-added", {detail: data.id}));
            await refreshExisting(owner);
        } catch (error) {
            if (account !== owner) return;
            status.textContent = error?.code === "42501"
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
        const removing = event.submitter?.value === "remove";
        const name = existing.selectedOptions[0].textContent;
        if (removing && !window.confirm(name + " aus dem Parcours entfernen? Der Checkpoint zählt dann nicht mehr zur Wertung. Fotos bleiben im Tagebuch.")) return;
        fields.disabled = removeFields.disabled = true;
        try {
            const {data, error} = removing
                ? await owner.client.rpc("explorer_remove_checkpoint", {p_checkpoint_id: id})
                : await owner.client.rpc("explorer_set_checkpoint_route", {
                    p_checkpoint_id: id,
                    p_route_km: Number(existingRoute.value),
                    p_ascent_m: Number(existingAscent.value)
                });
            if (account !== owner) return;
            if (error) throw error;
            status.textContent = !data ? "Der Checkpoint ist nicht mehr aktiv."
                : removing ? "Checkpoint aus dem Parcours entfernt." : "Referenzstrecke gespeichert.";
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
