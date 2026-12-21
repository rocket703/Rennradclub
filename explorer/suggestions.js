(() => {
    const el = id => document.getElementById(id);
    const form = el("suggestion-form");
    const fields = el("suggestion-fields");
    const status = el("suggestion-status");
    const list = el("suggestion-list");
    const reviewStatus = el("suggestion-review-status");
    const reviewList = el("suggestion-review-list");
    const labels = {pending: "Eingereicht", accepted: "Angenommen", declined: "Abgelehnt"};
    let account = null;
    let admin = false;

    function element(tag, text) {
        return Object.assign(document.createElement(tag), {textContent: text});
    }

    async function refreshOwn(owner) {
        const {data, error} = await owner.client.from("explorer_suggestions")
            .select("place_name,status").eq("user_id", owner.userId).order("submitted_at", {ascending:false});
        if (account !== owner) return;
        if (error) {
            status.textContent = "Deine Vorschläge konnten nicht geladen werden.";
            return;
        }
        fields.disabled = false;
        const entries = element("ul", "");
        entries.append(...data.map(row => element("li", row.place_name+" · "+labels[row.status])));
        list.replaceChildren(...(data.length ? [element("h3", "Deine Vorschläge"), entries] : []));
    }

    async function refreshReview(owner) {
        const {data, error} = await owner.client.from("explorer_suggestions")
            .select("id,place_name,location_hint,reason,status").order("submitted_at", {ascending:false});
        if (account !== owner || !admin) return;
        if (error) {
            reviewStatus.textContent = "Die Vorschläge konnten nicht geladen werden.";
            return;
        }
        const entries = data.sort((a,b) => Number(b.status === "pending") - Number(a.status === "pending"));
        reviewList.replaceChildren(...entries.map(row => {
            const card = element("article", "");
            card.className = "checkpoint-suggestion";
            card.append(
                element("h3", row.place_name),
                element("p", "Ort: "+row.location_hint),
                element("p", row.reason),
                element("p", labels[row.status])
            );
            if (row.status === "pending") {
                const actions = element("div", "");
                actions.className = "account-actions";
                for (const accept of [true,false]) {
                    const button = element("button", accept ? "Annehmen" : "Ablehnen");
                    button.type = "button";
                    button.onclick = () => decide(owner, row.id, accept, actions);
                    actions.append(button);
                }
                card.append(actions);
            }
            return card;
        }));
        if (!entries.length) reviewStatus.textContent = "Es sind noch keine Vorschläge eingegangen.";
        else if (reviewStatus.textContent === "Es sind noch keine Vorschläge eingegangen.") reviewStatus.textContent = "";
    }

    async function decide(owner, id, accept, actions) {
        if (account !== owner || !admin) return;
        for (const button of actions.children) button.disabled = true;
        try {
            const {data, error} = await owner.client.rpc("explorer_decide_suggestion", {
                p_suggestion_id: id,
                p_accept: accept
            });
            if (account !== owner) return;
            if (error) throw error;
            reviewStatus.textContent = !data ? "Der Vorschlag wurde bereits geprüft."
                : accept ? "Vorschlag angenommen. Du kannst den Ort jetzt manuell als Checkpoint anlegen."
                : "Vorschlag abgelehnt.";
            await Promise.all([refreshReview(owner), refreshOwn(owner)]);
        } catch {
            if (account === owner) reviewStatus.textContent = "Die Entscheidung konnte nicht gespeichert werden.";
        } finally {
            for (const button of actions.children) button.disabled = false;
        }
    }

    form.onsubmit = async event => {
        event.preventDefault();
        const owner = account;
        if (!owner || fields.disabled) return;
        const values = Object.fromEntries([...new FormData(form)].map(([key,value]) => [key,value.trim()]));
        if (Object.values(values).some(value => !value)) {
            status.textContent = "Bitte fülle alle drei Felder aus.";
            return;
        }
        fields.disabled = true;
        status.textContent = "Vorschlag wird gesendet …";
        try {
            const {error} = await owner.client.from("explorer_suggestions").insert(values);
            if (account !== owner) return;
            if (error) throw error;
            form.reset();
            status.textContent = "Danke! Dein Vorschlag wurde eingereicht.";
            await refreshOwn(owner);
            if (admin) await refreshReview(owner);
        } catch {
            if (account === owner) status.textContent = "Der Vorschlag konnte nicht gesendet werden. Bitte versuche es erneut.";
        } finally {
            if (account === owner) fields.disabled = false;
        }
    };

    document.addEventListener("explorer-account-change", event => {
        account = event.detail;
        admin = false;
        fields.disabled = true;
        form.reset();
        status.textContent = "";
        reviewStatus.textContent = "";
        list.replaceChildren();
        reviewList.replaceChildren();
        const owner = account;
        if (owner) setTimeout(() => {
            if (account === owner) refreshOwn(owner);
        },0);
    });

    document.addEventListener("explorer-admin-ready", event => {
        if (event.detail !== account) return;
        admin = true;
        refreshReview(account);
    });
})();
