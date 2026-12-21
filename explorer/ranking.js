(() => {
    const el = id => document.getElementById(id);
    const form = el("ranking-form");
    const input = el("ranking-name");
    const join = el("ranking-join");
    const leave = el("ranking-leave");
    const status = el("ranking-status");
    const list = el("ranking");
    let account = null;
    let profile = null;
    let pending = false;
    let loadVersion = 0;

    async function refresh(message = "") {
        if (!account) return;
        const {client, userId} = account;
        const version = ++loadVersion;
        try {
            const [settings, ranking] = await Promise.all([
                client.from("explorer_ranking_profiles").select("nickname").eq("user_id", userId).maybeSingle(),
                client.rpc("explorer_ranking_2027")
            ]);
            if (version !== loadVersion) return;
            if (settings.error || ranking.error) throw new Error("Ranking unavailable");
            profile = settings.data;
            input.value = profile?.nickname ?? "";
            leave.hidden = !profile;
            join.textContent = profile ? "Anzeigenamen speichern" : "An Rangliste teilnehmen";
            form.hidden = false;
            list.replaceChildren(...ranking.data.map(row => {
                const item = document.createElement("li");
                item.textContent = `${row.place}. ${row.nickname}${row.is_self ? " (du)" : ""} · ${row.points} Punkte · ${row.checkpoints} CP`;
                return item;
            }));
            status.textContent = message || (ranking.data.length ? "" : "Noch keine gewerteten Einträge.");
        } catch {
            if (version === loadVersion) status.textContent = "Die Rangliste ist gerade nicht verfügbar.";
        }
    }

    async function save(remove) {
        if (!account || pending) return;
        const nickname = input.value.trim();
        if (!remove && [...nickname].length < 2) {
            status.textContent = "Bitte gib mindestens zwei Zeichen ein.";
            return;
        }
        const owner = account;
        const profiles = owner.client.from("explorer_ranking_profiles");
        pending = true;
        join.disabled = leave.disabled = input.disabled = true;
        try {
            const {error} = remove
                ? await profiles.delete().eq("user_id", owner.userId)
                : profile
                    ? await profiles.update({nickname}).eq("user_id", owner.userId)
                    : await profiles.insert({user_id: owner.userId, nickname});
            if (error) throw error;
            if (account === owner) {
                await refresh(remove ? "Du wurdest aus der Rangliste ausgetragen." : "Anzeigename gespeichert. Du erscheinst ab deinem ersten Checkpoint.");
            }
        } catch {
            if (account === owner) status.textContent = "Die Einstellung konnte nicht gespeichert werden. Bitte versuche es erneut.";
        } finally {
            pending = false;
            join.disabled = leave.disabled = input.disabled = false;
        }
    }

    form.onsubmit = event => {
        event.preventDefault();
        save(false);
    };
    leave.onclick = () => save(true);
    document.addEventListener("explorer-account-change", event => {
        account = event.detail;
        profile = null;
        loadVersion++;
        form.hidden = true;
        input.value = "";
        list.replaceChildren();
        status.textContent = account ? "Rangliste wird geladen …" : "";
        if (account) setTimeout(refresh, 0);
    });
    document.addEventListener("explorer-visit-saved", () => refresh());
})();
