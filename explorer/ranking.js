(() => {
    const status = document.getElementById("ranking-status");
    const list = document.getElementById("ranking");
    let account = null;
    let loadVersion = 0;

    async function refresh() {
        if (!account) return;
        const version = ++loadVersion;
        try {
            const {data, error} = await account.client.rpc("explorer_ranking_2027");
            if (version !== loadVersion) return;
            if (error) throw error;
            list.replaceChildren(...data.map(row => {
                const item = document.createElement("li");
                item.textContent = `${row.place}. ${row.nickname}${row.is_self ? " (du)" : ""} · ${ExplorerChallenge.formatPoints.format(row.points)} Punkte · ${row.checkpoints} CP`;
                return item;
            }));
            status.textContent = data.length ? "" : "Noch keine Einträge.";
        } catch {
            if (version === loadVersion) status.textContent = "Die Rangliste ist gerade nicht verfügbar.";
        }
    }

    document.addEventListener("explorer-account-change", event => {
        account = event.detail;
        loadVersion++;
        list.replaceChildren();
        status.textContent = account ? "Rangliste wird geladen …" : "";
        if (account) setTimeout(refresh, 0);
    });
    document.addEventListener("explorer-visit-changed", refresh);
    document.addEventListener("explorer-checkpoint-changed", refresh);
    window.addEventListener("focus", refresh);
})();
