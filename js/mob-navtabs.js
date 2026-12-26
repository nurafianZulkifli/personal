// (part of Version 7 Redesign) Replace breadcrumb trails with a single back link.
(function () {
    function getBackTarget() {
        var path = window.location.pathname.toLowerCase();

        if (/\/blog\/[^/]+\.html$/.test(path)) {
            return { href: '../blog.html', label: 'Back to blog' };
        }
        if (/\/worksbynrfz\/project\.html$/.test(path)) {
            return { href: '../works-by-nrfz.html', label: 'Back to projects' };
        }
        if (/\/eicw\/(?!intro\.html$)[^/]+\.html$/.test(path)) {
            return { href: 'intro.html', label: 'Back to EICW' };
        }
        if (/\/eicw\/intro\.html$/.test(path)) {
            return { href: '../menu.html', label: 'Back to menu' };
        }
        if (/\/menu\.html$/.test(path)) {
            return { href: './', label: 'Back home' };
        }

        return { href: 'menu.html', label: 'Back to menu' };
    }

    function replaceBreadcrumbs() {
        var auto = getBackTarget();
        document.querySelectorAll('ol.breadcrumb').forEach(function (list) {
            if (list.dataset.backButtonApplied === 'true') return;

            var target = {
                href: list.dataset.backHref || auto.href,
                label: list.dataset.backLabel || auto.label
            };
            var nav = list.closest('nav');
            if (nav) nav.setAttribute('aria-label', target.label);
            list.innerHTML =
                '<li class="breadcrumb-item">' +
                '<a href="' + target.href + '" aria-label="' + target.label + '">' +
                '<i class="fa-solid fa-arrow-left" aria-hidden="true"></i>' +
                '</a></li>';
            list.dataset.backButtonApplied = 'true';
        });
    }

    replaceBreadcrumbs();

    if (document.body) {
        new MutationObserver(replaceBreadcrumbs).observe(document.body, {
            childList: true,
            subtree: true
        });
    }
})();

        // (part of Version 7 Redesign) Collapse desktop navigation labels on scroll down.
        (function () {
            var navbar = document.querySelector('.navbar-container');
            if (!navbar) return;
            var lastScrollY = window.scrollY;

            function updateNavbar() {
                var currentScrollY = window.scrollY;
                if (currentScrollY <= 50 || currentScrollY < lastScrollY - 4) {
                    navbar.classList.remove('scrolled');
                } else if (currentScrollY > lastScrollY + 4) {
                    navbar.classList.add('scrolled');
                }
                lastScrollY = currentScrollY;
            }

            updateNavbar();
            window.addEventListener('scroll', updateNavbar, { passive: true });
        })();

// Keep mobile navigation visible and compact it after 20px in a scroll direction.
(function () {
    var nav = document.querySelector('.mobile-bottom-nav');
    if (!nav) return;

    var scroller = document.getElementById('personal-scroll');
    var viewport = window.visualViewport;
    var threshold = 20;
    var anchor = 0;
    var ticking = false;
    var isMobile = window.innerWidth <= 994;
    var lastViewportScale = viewport ? viewport.scale : 1;
    var viewportOffset = 0;

    function updateViewport() {
        if (!isMobile || !viewport || viewport.scale !== 1) {
            if (viewportOffset) {
                viewportOffset = 0;
                nav.style.removeProperty('--mobile-nav-viewport-offset');
            }
            return;
        }

        // In-app WebViews can anchor fixed elements to a viewport larger than the visible one.
        var visibleBottom = viewport.offsetTop + viewport.height;
        var difference = nav.getBoundingClientRect().bottom - visibleBottom;
        if (Math.abs(difference) < 1) return;
        viewportOffset += difference;
        nav.style.setProperty('--mobile-nav-viewport-offset', viewportOffset + 'px');
    }

    function scrollPosition() {
        var root = document.scrollingElement || document.documentElement;
        var position = window.scrollY;
        var height = document.documentElement.clientHeight;
        if (isMobile && scroller) {
            position = scroller.scrollTop;
            height = scroller.clientHeight;
            root = scroller;
        }
        return Math.max(0, Math.min(position, Math.max(0, root.scrollHeight - height)));
    }

    anchor = scrollPosition();

    function onScroll() {
        if (!isMobile || (viewport && viewport.scale !== 1)) return;
        var current = scrollPosition();
        if (current <= threshold) {
            nav.classList.remove('labels-hidden');
            anchor = current;
        } else if (nav.classList.contains('labels-hidden')) {
            anchor = Math.max(anchor, current);
            if (anchor - current >= threshold) {
                nav.classList.remove('labels-hidden');
                anchor = current;
            }
        } else {
            anchor = Math.min(anchor, current);
            if (current - anchor >= threshold) {
                nav.classList.add('labels-hidden');
                anchor = current;
            }
        }
    }

    function scheduleUpdate() {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(function () {
            ticking = false;
            updateViewport();
            onScroll();
        });
    }

    updateViewport();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('pageshow', scheduleUpdate);
    if (scroller) scroller.addEventListener('scroll', scheduleUpdate, { passive: true });
    if (viewport) {
        viewport.addEventListener('scroll', scheduleUpdate, { passive: true });
        viewport.addEventListener('resize', function () {
            if (viewport.scale !== lastViewportScale) {
                lastViewportScale = viewport.scale;
                anchor = scrollPosition();
            }
            scheduleUpdate();
        }, { passive: true });
    }
    window.addEventListener('resize', function () {
        var mobile = window.innerWidth <= 994;
        if (mobile !== isMobile) {
            isMobile = mobile;
            if (!mobile) nav.classList.remove('labels-hidden');
            anchor = scrollPosition();
        }
        if (viewport && viewport.scale !== 1) return;
        scheduleUpdate();
    });
})();

        // Toggle .at-top class based on scroll position
        function updateBreadcrumbAtTop() {
            var bc = document.getElementById('floating-breadcrumb');
            if (!bc) return;
            if (window.scrollY <= 0) {
                bc.classList.add('at-top');
            } else {
                bc.classList.remove('at-top');
            }
        }
        window.addEventListener('scroll', updateBreadcrumbAtTop);
        window.addEventListener('DOMContentLoaded', updateBreadcrumbAtTop);

// Haptic feedback on tap for interactive elements (mobile only)
(function () {
    if (!navigator.vibrate) return;

    const HAPTIC_SHORT = 8;   // buttons, links
    const HAPTIC_MEDIUM = 18; // nav items, dropdowns

    const selector = [
        'a',
        'button',
        '[role="button"]',
        '.nav-link',
        '.mobile-bottom-nav a',
        '.eicw-nav-btn',
        '.eicw-nav-menu a',
        'summary',
        '.list-group-item',
        '.eicw-collapsible summary',
    ].join(',');

    document.addEventListener('pointerdown', function (e) {
        if (e.pointerType !== 'touch') return;
        const target = e.target.closest(selector);
        if (!target) return;

        const isMedium =
            target.closest('.mobile-bottom-nav') ||
            target.classList.contains('eicw-nav-btn') ||
            target.tagName === 'SUMMARY';

        navigator.vibrate(isMedium ? HAPTIC_MEDIUM : HAPTIC_SHORT);
    }, { passive: true });
})();