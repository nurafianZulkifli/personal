(function () {
    // The inline head bootstrap paints immediately; this handles body insertion and later theme changes.
    var root = document.documentElement;
    var media = window.matchMedia('(prefers-color-scheme: dark)');
    var preference = localStorage.getItem('theme-preference') || 'system';
    window._themePreference = preference;
    window._prefersDark = media.matches;

    function isDark() {
        var preference = window._themePreference || localStorage.getItem('theme-preference') || 'system';
        return preference === 'dark' || (preference !== 'light' && media.matches);
    }

    function sync() {
        var dark = isDark();
        var color = dark ? '#121521' : '#ececea';
        root.classList.toggle('dark-mode', dark);
        root.classList.toggle('light-mode', !dark);
        root.style.colorScheme = dark ? 'dark' : 'light';
        root.style.backgroundColor = color;
        document.querySelectorAll('meta[name="theme-color"]').forEach(function (meta) {
            meta.removeAttribute('media');
            meta.setAttribute('content', color);
        });
        if (document.body) document.body.classList.toggle('dark-mode', dark);
    }

    function watchBody() {
        if (!document.body) return;
        observer.disconnect();
        sync();
        observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }

    var observer = new MutationObserver(function () {
        if (!document.body) return;
        if (!observingBody) {
            observingBody = true;
            watchBody();
        } else {
            sync();
        }
    });
    var observingBody = false;

    sync();
    if (document.body) {
        observingBody = true;
        watchBody();
    } else {
        observer.observe(root, { childList: true });
    }

    media.addEventListener('change', function (event) {
        window._prefersDark = event.matches;
        sync();
    });

    window.addEventListener('storage', function (event) {
        if (event.key === 'theme-preference' || event.key === null) {
            window._themePreference = localStorage.getItem('theme-preference') || 'system';
            sync();
        }
    });
})();
