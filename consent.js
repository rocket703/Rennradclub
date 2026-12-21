(() => {
    "use strict";

    const root = new URL(".", document.currentScript.src);
    const privacyUrl = new URL("Datenschutz/", root).href;
    const key = "rcm-consent-v1";
    const lifetime = 180 * 24 * 60 * 60 * 1000;
    const services = {
        osm: ["OpenStreetMap", "Karten für Explorer und RideWeather. Beim Anzeigen werden Kartenkacheln von OpenStreetMap geladen."],
        komoot: ["Komoot", "Zeigt die eingebettete Routenkarte zum Silvester Ride."],
        campai: ["Campai", "Zeigt Termine, Buchung und Anmeldung für Vereinsveranstaltungen."],
        tally: ["Tally", "Zeigt die eingebettete Bikepacking-Umfrage."]
    };
    let leafletLoading;
    let previousFocus;
    let storageUnavailable = false;
    let decision = readDecision();

    function readDecision() {
        try {
            const saved = JSON.parse(localStorage.getItem(key));
            return saved?.expiresAt > Date.now() ? saved : null;
        } catch {
            return null;
        }
    }

    function allowed(service) {
        return decision?.expiresAt > Date.now() && decision.permissions?.[service] === true;
    }

    function loadLeaflet() {
        if (!allowed("osm")) return Promise.reject(new Error("Karte nicht freigegeben."));
        if (window.L) return Promise.resolve(window.L);
        leafletLoading ??= new Promise((resolve, reject) => {
            const dist = new URL("vendor/leaflet/", root);
            const css = document.createElement("link");
            css.rel = "stylesheet";
            css.href = new URL("leaflet.css", dist).href;
            const script = document.createElement("script");
            script.src = new URL("leaflet.js", dist).href;
            let loaded = 0;
            const ready = () => {
                if (++loaded === 2) {
                    if (window.L) resolve(window.L);
                    else fail();
                }
            };
            const fail = () => {
                css.remove();
                script.remove();
                reject(new Error("Leaflet konnte nicht geladen werden."));
            };
            css.onload = script.onload = ready;
            css.onerror = script.onerror = fail;
            document.head.append(css, script);
        }).catch(error => {
            leafletLoading = undefined;
            throw error;
        });
        return leafletLoading;
    }

    function change(next) {
        decision = next;
        banner.hidden = Boolean(next) || dialog.open;
        document.dispatchEvent(new CustomEvent("rcm-consent-change"));
    }

    function save(choice) {
        const permissions = Object.fromEntries(Object.keys(services).map(id => [
            id, choice === "all" || (choice === "selection" && dialog.querySelector("#rcm-service-" + id).checked)
        ]));
        const next = {permissions, expiresAt: Date.now() + lifetime};
        try {
            localStorage.setItem(key, JSON.stringify(next));
            storageUnavailable = false;
        } catch {
            // Decisions still apply to this page when browser storage is blocked.
            storageUnavailable = true;
        }
        change(next);
        if (dialog.open) dialog.close();
    }

    function showSettings() {
        if (dialog.open) return;
        previousFocus = document.activeElement;
        for (const id of Object.keys(services)) dialog.querySelector("#rcm-service-" + id).checked = allowed(id);
        banner.hidden = true;
        dialog.showModal();
    }

    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = new URL("consent.css?v=rcm-1", root).href;
    document.head.append(css);

    const banner = document.createElement("section");
    banner.className = "rcm-consent rcm-consent-banner";
    banner.setAttribute("aria-labelledby", "rcm-consent-title");
    banner.innerHTML = `
        <div>
            <h2 id="rcm-consent-title">Cookies & externe Inhalte</h2>
            <p>Wir laden optionale Karten, Buchungsformulare und Umfragen erst mit deiner Zustimmung. Deine Auswahl kannst du unten auf jeder Seite ändern.</p>
        </div>
        <div class="rcm-consent-actions">
            <button type="button" data-choice="none">Nur notwendige</button>
            <button type="button" data-choice="settings">Einstellungen</button>
            <button type="button" data-choice="all">Alle akzeptieren</button>
        </div>`;

    const dialog = document.createElement("dialog");
    dialog.className = "rcm-consent rcm-consent-dialog";
    dialog.setAttribute("aria-labelledby", "rcm-settings-title");
    dialog.innerHTML = `
        <div class="rcm-consent-header">
            <h2 id="rcm-settings-title">Cookie-Einstellungen</h2>
            <button type="button" data-choice="close" autofocus>Schließen</button>
        </div>
        <p>Wenn ein externer Dienst geladen wird, erhält der Anbieter unter anderem deine IP-Adresse. Details findest du in der <a class="rcm-consent-privacy">Datenschutzerklärung</a>.</p>
        <div class="rcm-consent-services">
            <div class="rcm-consent-service">
                <strong>Notwendige Funktionen</strong><span>Immer aktiv</span>
                <small>Speichert deine Auswahl und hält dich nach der Anmeldung im Explorer eingeloggt.</small>
            </div>
            ${Object.entries(services).map(([id, [name, description]]) => `
                <label class="rcm-consent-service" for="rcm-service-${id}">
                    <strong>${name}</strong>
                    <input type="checkbox" id="rcm-service-${id}">
                    <small>${description}</small>
                </label>`).join("")}
        </div>
        <div class="rcm-consent-actions">
            <button type="button" data-choice="none">Nur notwendige</button>
            <button type="button" data-choice="selection">Auswahl speichern</button>
            <button type="button" data-choice="all">Alle akzeptieren</button>
        </div>`;
    dialog.querySelector(".rcm-consent-privacy").href = privacyUrl;

    for (const surface of [banner, dialog]) {
        surface.addEventListener("click", event => {
            const choice = event.target.closest("[data-choice]")?.dataset.choice;
            if (choice === "settings") showSettings();
            else if (choice === "close") dialog.close();
            else if (choice) save(choice);
        });
    }
    dialog.addEventListener("close", () => {
        banner.hidden = Boolean(decision);
        if (previousFocus?.isConnected && !previousFocus.closest("[hidden]")) previousFocus.focus();
        else if (previousFocus && !banner.hidden) banner.querySelector("[data-choice='settings']").focus();
        else settingsLink.focus();
        previousFocus = null;
    });
    function syncStorage() {
        if (!storageUnavailable) {
            const next = readDecision();
            if (JSON.stringify(next) !== JSON.stringify(decision)) change(next);
        }
    }
    window.addEventListener("storage", event => {
        if (event.key === key || event.key === null) syncStorage();
    });
    window.addEventListener("pageshow", syncStorage);
    window.addEventListener("focus", syncStorage);

    const footer = document.querySelector(".footer-links") ?? document.querySelector("footer");
    const settingsLink = document.createElement("button");
    settingsLink.type = "button";
    settingsLink.className = "rcm-consent-link";
    settingsLink.dataset.consentSettings = "";
    settingsLink.textContent = "Cookie-Einstellungen";
    settingsLink.addEventListener("click", showSettings);
    footer?.append(settingsLink);
    if (!footer) {
        settingsLink.classList.add("rcm-consent-floating");
        document.body.append(settingsLink);
    }

    banner.hidden = Boolean(decision);
    document.body.append(banner, dialog);
    window.RCM_CONSENT = {
        showSettings,
        loadLeaflet,
        osmAllowed: () => allowed("osm"),
        komootAllowed: () => allowed("komoot"),
        campaiAllowed: () => allowed("campai"),
        tallyAllowed: () => allowed("tally")
    };

    // Old Klaro permissions do not carry over to the expanded set of services.
    document.cookie = "klaro=; Max-Age=0; Path=/; SameSite=Lax";
    if (new URLSearchParams(location.search).get("consent") === "1") showSettings();
})();
