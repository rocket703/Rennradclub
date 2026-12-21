(() => {
    "use strict";

    const el = id => document.getElementById(id);
    const form = el("account-form");
    const fields = el("account-fields");
    const email = el("account-email");
    const password = el("account-password");
    const names = [el("account-first-name"), el("account-last-name")];
    const status = el("account-status");
    const logout = el("account-logout");
    const {url, publishableKey} = ExplorerAuthConfig;
    let registering = false;
    let auth;
    let activeUserId;
    let client;

    function setMode(signup) {
        registering = signup;
        el("account-names").hidden = !signup;
        for (const input of names) {
            input.disabled = !signup;
            input.required = signup;
        }
        password.value = "";
        password.autocomplete = signup ? "new-password" : "current-password";
        password.minLength = signup ? 8 : 0;
        el("account-password-hint").hidden = !signup;
        el("account-submit").textContent = signup ? "Registrieren" : "Anmelden";
        el("account-mode").textContent = signup ? "Zur Anmeldung" : "Konto erstellen";
    }

    function showSession(session) {
        const signedIn = Boolean(session?.user);
        form.hidden = signedIn;
        el("account-session").hidden = !signedIn;
        const profile = session?.user?.user_metadata;
        const fullName = [profile?.first_name, profile?.last_name]
            .filter(name => typeof name === "string" && name.trim()).join(" ");
        el("account-user").textContent = signedIn ? fullName || session.user.email : "";
        el("challenge-content").hidden = !signedIn;
        el("challenge-link").href = signedIn ? "#entdecken" : "#konto";
        el("challenge-link").textContent = signedIn ? "Checkpoints entdecken ↓" : "Zum Explorer-Konto ↓";
        const userId = session?.user.id;
        if (userId !== activeUserId) {
            activeUserId = userId;
            document.dispatchEvent(new CustomEvent("explorer-account-change", {
                detail: userId ? {client, userId} : null
            }));
        }
        if (signedIn) form.reset();
    }

    function errorMessage(error) {
        switch (error.code) {
            case "invalid_credentials": return "E-Mail-Adresse oder Passwort stimmt nicht.";
            case "email_not_confirmed": return "Bestätige zuerst deine E-Mail-Adresse über den Link in deinem Postfach.";
            case "weak_password": return "Das Passwort erfüllt die Sicherheitsanforderungen nicht. Wähle ein längeres Passwort.";
            case "over_email_send_rate_limit":
            case "over_request_rate_limit": return "Zu viele Anfragen. Bitte versuche es später erneut.";
            default: return "Der Vorgang ist gerade nicht möglich. Bitte versuche es später erneut.";
        }
    }

    el("account-mode").onclick = () => {
        setMode(!registering);
        status.textContent = "";
        email.focus();
    };

    form.onsubmit = async event => {
        event.preventDefault();
        if (!auth || fields.disabled) return;
        const credentials = {email: email.value.trim(), password: password.value};
        const signup = registering;
        const [firstName, lastName] = names.map(input => input.value.trim());
        if (signup && (!firstName || !lastName)) {
            status.textContent = "Bitte gib deinen Vor- und Nachnamen ein.";
            return;
        }
        fields.disabled = true;
        status.textContent = signup ? "Registrierung läuft …" : "Anmeldung läuft …";
        try {
            const result = signup
                ? await auth.signUp({
                    ...credentials,
                    options: {
                        emailRedirectTo: new URL("./", location.href).href,
                        data: {first_name: firstName, last_name: lastName}
                    }
                })
                : await auth.signInWithPassword(credentials);
            if (result.error) throw result.error;
            showSession(result.data.session);
            status.textContent = result.data.session
                ? "Du bist angemeldet."
                : "Falls für diese Adresse eine Bestätigung nötig ist, findest du einen Link im Postfach. Öffne ihn im selben Browser.";
            if (signup && !result.data.session) setMode(false);
        } catch (error) {
            status.textContent = errorMessage(error);
        } finally {
            password.value = "";
            fields.disabled = false;
        }
    };

    logout.onclick = async () => {
        logout.disabled = true;
        try {
            const {error} = await auth.signOut({scope: "local"});
            if (error) throw error;
            showSession(null);
            status.textContent = "Du bist abgemeldet.";
        } catch {
            status.textContent = "Die Abmeldung ist fehlgeschlagen. Bitte versuche es erneut.";
        } finally {
            logout.disabled = false;
        }
    };

    async function init() {
        if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) ||
            !publishableKey.startsWith("sb_publishable_")) return;
        if (!["https:", "http:"].includes(location.protocol)) {
            status.textContent = "Das Explorer-Konto ist nur über die Website oder einen lokalen Webserver verfügbar.";
            return;
        }
        status.textContent = "Kontofunktion wird geladen …";
        const callback = new URL(location.href);
        const isConfirmation = callback.searchParams.has("code") ||
            callback.searchParams.has("error") || new URLSearchParams(callback.hash.slice(1)).has("error");
        try {
            await new Promise((resolve, reject) => {
                const script = document.createElement("script");
                script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1";
                script.onload = resolve;
                script.onerror = reject;
                document.head.append(script);
            });
            client = window.supabase.createClient(url, publishableKey, {
                auth: {flowType: "pkce", storageKey: "rcm-explorer-auth"}
            });
            auth = client.auth;
            const {data, error} = await auth.getSession();
            if (error && !isConfirmation) throw error;
            showSession(data?.session);
            auth.onAuthStateChange((_event, session) => showSession(session));
            fields.disabled = false;
            status.textContent = !isConfirmation ? "" : data?.session
                ? "Du bist angemeldet."
                : "Der Bestätigungslink konnte nicht eingelöst werden. Öffne ihn im Browser der Registrierung oder versuche, dich anzumelden.";
            if (isConfirmation) {
                callback.searchParams.delete("code");
                callback.searchParams.delete("error");
                callback.searchParams.delete("error_code");
                callback.searchParams.delete("error_description");
                callback.hash = "konto";
                history.replaceState(null, "", callback);
                el("konto").scrollIntoView();
            }
        } catch {
            status.textContent = "Die Kontofunktion konnte nicht geladen werden. Bitte lade die Seite erneut.";
        }
    }

    init();
})();
