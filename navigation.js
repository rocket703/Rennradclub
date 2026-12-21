(() => {
    const menuTrigger = document.getElementById("menu-trigger");
    const mainNav = document.getElementById("main-nav");

    function closeMenu() {
        if (!menuTrigger || !mainNav) return;

        menuTrigger.classList.remove("active");
        mainNav.classList.remove("active");
        menuTrigger.setAttribute("aria-expanded", "false");
        menuTrigger.setAttribute("aria-label", "Menü öffnen");
    }

    function openMenu() {
        if (!menuTrigger || !mainNav) return;

        menuTrigger.classList.add("active");
        mainNav.classList.add("active");
        menuTrigger.setAttribute("aria-expanded", "true");
        menuTrigger.setAttribute("aria-label", "Menü schließen");
    }

    if (menuTrigger && mainNav) {
        menuTrigger.addEventListener("click", () => {
            const isOpen = mainNav.classList.contains("active");
            isOpen ? closeMenu() : openMenu();
        });

        mainNav.querySelectorAll("a").forEach((link) => {
            link.addEventListener("click", () => {
                if (window.innerWidth <= 1023) {
                    closeMenu();
                }
            });
        });

        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape") {
                closeMenu();
            }
        });

        window.addEventListener("resize", () => {
            if (window.innerWidth >= 1024) {
                closeMenu();
            }
        });
    }
})();
