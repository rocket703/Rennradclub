(() => {
    "use strict";

    const el = id => document.getElementById(id);
    const form = el("account-form");
    const fields = el("account-fields");
    const email = el("account-email");
    const password = el("account-password");
    const recoveryForm = el("account-recovery");
    const recoveryFields = el("account-recovery-fields");
    const newPassword = el("account-new-password");
    const names = [el("account-first-name"), el("account-last-name")];
    const status = el("account-status");
    const logout = el("account-logout");
    const {url, publishableKey} = ExplorerAuthConfig;
    let registering = false;
    let auth;
    let activeUserId;
    let client;
    let recoveringUserId;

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
        el("account-ranking-note").hidden = !signup;
        el("account-intro").textContent = signup
            ? "Bestätige nach der Registrierung deine E-Mail-Adresse."
            : "Neu dabei? Erstelle ein Konto, um mitzumachen.";
        el("account-submit").textContent = signup ? "Registrieren" : "Anmelden";
        el("account-mode").textContent = signup ? "Zur Anmeldung" : "Konto erstellen";
        el("account-forgot").hidden = signup;
    }

    function showSession(session) {
        const recovering = Boolean(recoveringUserId && session?.user?.id === recoveringUserId);
        const signedIn = Boolean(session?.user) && !recovering;
        recoveryForm.hidden = !recovering;
        form.hidden = signedIn || recovering;
        el("account-session").hidden = !signedIn;
        const profile = session?.user?.user_metadata;
        const fullName = [profile?.first_name, profile?.last_name]
            .filter(name => typeof name === "string" && name.trim()).join(" ");
        el("account-user").textContent = signedIn ? fullName || session.user.email : "";
        el("challenge-content").hidden = !signedIn;
        el("how-to-play").hidden = signedIn || recovering;
        el("account-intro").hidden = signedIn || recovering;
        el("challenge-link").href = signedIn ? "#foto-upload" : "#konto";
        el("challenge-link").textContent = signedIn ? "Foto hochladen" : recovering ? "Neues Passwort setzen" : "Jetzt mitmachen";
        const userId = signedIn ? session.user.id : undefined;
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

    el("account-forgot").onclick = async () => {
        if (!auth || fields.disabled || !email.reportValidity()) return;
        fields.disabled = true;
        status.textContent = "Link wird angefordert …";
        try {
            const {error} = await auth.resetPasswordForEmail(email.value.trim(), {
                redirectTo: new URL("./", location.href).href
            });
            if (error && !["user_not_found", "email_not_confirmed"].includes(error.code)) throw error;
            status.textContent = "Falls es ein Konto zu dieser Adresse gibt, erhältst du einen Link. Öffne ihn im selben Browser.";
        } catch (error) {
            status.textContent = errorMessage(error);
        } finally {
            fields.disabled = false;
        }
    };

    recoveryForm.onsubmit = async event => {
        event.preventDefault();
        if (!auth || !recoveringUserId || recoveryFields.disabled) return;
        recoveryFields.disabled = true;
        try {
            const {data: {session}, error: sessionError} = await auth.getSession();
            if (sessionError || session?.user.id !== recoveringUserId) {
                status.textContent = "Der Link ist nicht mehr gültig. Fordere einen neuen Link an.";
                return;
            }
            const {data, error} = await auth.updateUser({password: newPassword.value});
            if (error) throw error;
            recoveringUserId = undefined;
            recoveryForm.reset();
            showSession({...session, user: data.user});
            status.textContent = "Dein neues Passwort wurde gespeichert.";
        } catch (error) {
            status.textContent = errorMessage(error);
        } finally {
            recoveryFields.disabled = false;
        }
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

    async function signOut() {
        logout.disabled = true;
        recoveryFields.disabled = true;
        try {
            const {error} = await auth.signOut({scope: "local"});
            if (error) throw error;
            recoveringUserId = undefined;
            recoveryForm.reset();
            showSession(null);
            status.textContent = "Du bist abgemeldet.";
        } catch {
            status.textContent = "Die Abmeldung ist fehlgeschlagen. Bitte versuche es erneut.";
        } finally {
            logout.disabled = false;
            recoveryFields.disabled = false;
        }
    }
    logout.onclick = signOut;
    el("account-recovery-cancel").onclick = signOut;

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
            auth.onAuthStateChange((event, session) => {
                if (event === "PASSWORD_RECOVERY" && session?.user) {
                    recoveringUserId = session.user.id;
                    showSession(session);
                    status.textContent = "Wähle jetzt ein neues Passwort mit mindestens 8 Zeichen.";
                    newPassword.focus();
                    return;
                }
                if (event === "SIGNED_OUT") recoveringUserId = undefined;
                showSession(session);
            });
            const {data, error} = await auth.getSession();
            if (error && !isConfirmation) throw error;
            showSession(data?.session);
            fields.disabled = false;
            if (!recoveringUserId) status.textContent = !isConfirmation ? "" : data?.session
                ? "Du bist angemeldet."
                : "Der Link konnte nicht eingelöst werden. Öffne ihn im selben Browser oder fordere einen neuen Link an.";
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
