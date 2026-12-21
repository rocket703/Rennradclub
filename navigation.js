(() => {
    const slot = document.getElementById("site-header");
    if (!slot) return;

    // Paths in the banner are relative to this script, not to the current page.
    const siteRoot = new URL(".", document.currentScript.src);
    const home = new URL("index.html", siteRoot);
    const isHome = location.pathname === home.pathname || location.pathname === siteRoot.pathname;

    slot.innerHTML = `
    <header class="main-header">
        <div class="header-container">
            <div class="logo">
                <a href="index.html#top" aria-label="Zur Startseite">
                    <img src="img/logo.svg" alt="Radsportclub Magdeburg e.V." class="header-logo">
                    <span class="logo-text">
                        Radsportclub<br>
                        <span class="logo-kicker">Magdeburg e.V.</span>
                    </span>
                </a>
            </div>

            <button class="menu-trigger" id="menu-trigger" type="button" aria-label="Menü öffnen" aria-controls="main-nav" aria-expanded="false">
                <span></span>
                <span></span>
            </button>

            <nav class="main-nav" id="main-nav" aria-label="Hauptnavigation">
                <ul>
                    <li><a href="index.html#aktuelles">Aktuelles</a></li>
                    <li class="has-submenu">
                        <a href="index.html#events" class="nav-parent" aria-haspopup="true">
                            <span>Termine &amp; Events</span>
                            <span class="nav-chevron" aria-hidden="true"></span>
                        </a>
                        <ul class="submenu">
                            <li><a href="index.html#events">Alle Termine</a></li>
                            <li><a href="explorer/index.html">Explorer Challenge</a></li>
                            <li><a href="training/index.html">Funktionelles Training</a></li>
                            <li><a href="alleycat/index.html">Alley Cat 2027</a></li>
                            <li><a href="umfrage/index.html">Bikepacking-Umfrage 2027</a></li>
                        </ul>
                    </li>
                    <li><a href="rideweather/index.html">RideWeather</a></li>
                    <li class="has-submenu">
                        <a href="index.html#about" class="nav-parent" aria-haspopup="true">
                            <span>Über uns</span>
                            <span class="nav-chevron" aria-hidden="true"></span>
                        </a>
                        <ul class="submenu">
                            <li><a href="index.html#about">Unsere Philosophie</a></li>
                            <li><a href="ueber-uns/geschichte.html">Vereinsgeschichte</a></li>
                            <li><a href="ueber-uns/dokumente.html">Dokumente</a></li>
                            <li><a href="Sponsoren/index.html">Partner</a></li>
                        </ul>
                    </li>
                    <li><a href="index.html#contact">Kontakt</a></li>
                </ul>
            </nav>
        </div>
    </header>
    `;

    const banner = slot.firstElementChild;
    for (const element of banner.querySelectorAll("[href], [src]")) {
        const attribute = element.hasAttribute("href") ? "href" : "src";
        const target = new URL(element.getAttribute(attribute), siteRoot);
        element.setAttribute(attribute, isHome && target.pathname === home.pathname ? target.hash : target.href);
    }
    slot.replaceWith(banner);

    const menuTrigger = banner.querySelector("#menu-trigger");
    const mainNav = banner.querySelector("#main-nav");
    const desktop = window.matchMedia("(min-width: 1120px)");

    function setMenuOpen(open) {
        menuTrigger.classList.toggle("active", open);
        mainNav.classList.toggle("active", open);
        menuTrigger.setAttribute("aria-expanded", String(open));
        menuTrigger.setAttribute("aria-label", open ? "Menü schließen" : "Menü öffnen");
    }

    menuTrigger.addEventListener("click", () => {
        setMenuOpen(!mainNav.classList.contains("active"));
    });

    mainNav.addEventListener("click", (event) => {
        if (!desktop.matches && event.target.closest("a")) setMenuOpen(false);
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && mainNav.classList.contains("active")) {
            setMenuOpen(false);
            menuTrigger.focus();
        }
    });

    desktop.addEventListener("change", () => setMenuOpen(false));
})();
