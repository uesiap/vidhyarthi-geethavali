var _paq=window._paq=window._paq||[];_paq.push(['trackPageView']);_paq.push(['enableLinkTracking']);(function(){var u="//a.ruvs.in/_wy5s/";_paq.push(['setTrackerUrl',u+'_e7hw.php']);_paq.push(['setSiteId','3']);var d=document,g=d.createElement('script'),s=d.getElementsByTagName('script')[0];g.async=true;g.src=u+'_ue4c.js';s.parentNode.insertBefore(g,s)})();
// Records every user click as a Matomo event (Behaviour > Events)
(function () {
    var lastKey = '', lastTime = 0;

    // Short readable text for the clicked element
    function labelOf(el) {
        var t = el.getAttribute('aria-label') || el.getAttribute('title') ||
                el.innerText || el.textContent || '';
        return t.replace(/\s+/g, ' ').trim().slice(0, 80);
    }

    document.addEventListener('click', function (e) {
        // Ignore typing areas so typed text is never recorded
        if (e.target.closest('input, textarea, [contenteditable="true"], select')) return;

        // Ignore the audio/track player controls (play, pause, seek)
        if (e.target.closest('#audioPlayerBar, #trackPlayerBar, #player, .play-pause-btn, .seek-slider')) return;

        var el = e.target.closest(
            '[data-track], a, button, [onclick], [role="button"], li, .box, .tab-btn, .song-name, .song-link, .tool-btn'
        );
        if (!el) return;

        var category, action, name;

        if (el.hasAttribute('data-track')) {
            // Manual control: data-track="Category|Action|Name"
            var parts = el.getAttribute('data-track').split('|');
            category = parts[0] || 'Click';
            action = parts[1] || 'Click';
            name = parts[2] || labelOf(el);
        } else {
            category = 'Click';
            action = labelOf(el) || el.id || el.className || '-';
            name = el.id || '-';
        }

        // Skip a repeat of the same click within half a second (double taps, bubbling)
        var key = category + action + name, now = Date.now();
        if (key === lastKey && now - lastTime < 500) return;
        lastKey = key;
        lastTime = now;

        window._paq.push(['trackEvent', category.slice(0, 100), action.slice(0, 100), name.slice(0, 200)]);
    }, true);
})();