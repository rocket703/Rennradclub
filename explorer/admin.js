(() => {
    const el = id => document.getElementById(id);
    const panel = el("checkpoint-admin");
    const link = el("admin-link");
    const form = el("admin-form");
    const fields = el("admin-fields");
    const status = el("admin-status");
    let account = null;

    document.addEventListener("explorer-account-change", event => {
        account = event.detail;
        panel.hidden = link.hidden = fields.disabled = true;
        status.textContent = "";
        form.reset();
        const owner = account;
        if (!owner) return;
        setTimeout(async () => {
            try {
                const {data, error} = await owner.client.rpc("explorer_is_admin");
                if (account !== owner || error || data !== true) return;
                panel.hidden = link.hidden = fields.disabled = false;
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
        const coordinates = /^(-?d+(?:.d+)?)s*[,;s]s*(-?d+(?:.d+)?)$/.exec(text("coordinates"));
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
            radius: Number(values.get("radius"))
        };
        if (!checkpoint.name || !checkpoint.category || !checkpoint.description) {
            status.textContent = "Bitte ergänze Name, Kategorie und Fotoaufgabe.";
            return;
        }

        fields.disabled = true;
        status.textContent = "Checkpoint wird veröffentlicht …";
        try {
            const {data, error} = await owner.client.from("explorer_checkpoints")
                .insert(checkpoint).select("id,name,points").single();
            if (account !== owner) return;
            if (error) throw error;
            form.reset();
            status.textContent = data.name + " veröffentlicht · " + data.points + " Punkte.";
            document.dispatchEvent(new CustomEvent("explorer-checkpoint-added", {detail: data.id}));
        } catch (error) {
            if (account !== owner) return;
            status.textContent = error?.code === "42501"
                ? "Dieses Konto darf keine Checkpoints veröffentlichen."
                : "Der Checkpoint konnte nicht gespeichert werden. Bitte versuche es erneut.";
        } finally {
            if (account === owner) fields.disabled = false;
        }
    };
})();
