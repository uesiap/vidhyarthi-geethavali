(function () {
    const MAX_LINES = 8;   // max lines per slide. Font shrinks automatically to fit.

    // Turns the stored lyrics (HTML with <br>) into verses, each an array of lines
    function toVerses(html) {
        const text = String(html || '')
            .replace(/\r\n|\r/g, '\n')
            .replace(/<br\s*\/?>/gi, '\n');
        const verses = [];
        let current = [];
        text.split('\n').forEach(raw => {
            const line = raw.replace(/<[^>]+>/g, '').trim();
            if (!line) {
                if (current.length) verses.push(current);
                current = [];
            } else {
                current.push(line);
            }
        });
        if (current.length) verses.push(current);
        return verses;
    }

    // Splits long verses so no slide has more than MAX_LINES lines
    function toSlides(html) {
        const slides = [];
        toVerses(html).forEach(verse => {
            for (let i = 0; i < verse.length; i += MAX_LINES) {
                slides.push(verse.slice(i, i + MAX_LINES));
            }
        });
        return slides;
    }

    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    let overlay = null, slides = [], pos = 0;

    function build() {
        if (overlay) return overlay;
        const style = document.createElement('style');
        style.id = 'present-css';
        style.textContent = `
          #presentOverlay{position:fixed;inset:0;z-index:2000;display:none;flex-direction:column;
            background:linear-gradient(135deg,#0b1f2a 0%,#0e3b43 50%,#128c7e 100%);color:#fff;
            font-family:'Noto Sans Telugu','Google Sans',sans-serif}
          #presentOverlay.open{display:flex}
          #presentTop{display:flex;justify-content:space-between;align-items:center;padding:12px 16px;
            font-size:14px;opacity:.85;min-height:52px}
          #presentTop button{background:rgba(255,255,255,.15);color:#fff;border:1px solid rgba(255,255,255,.3);
            border-radius:8px;padding:6px 12px;font-size:14px;cursor:pointer}
          #presentBody{flex:1;display:flex;align-items:center;justify-content:center;padding:8px 5vw 16px;
            overflow:hidden;min-height:0}
          #presentText{width:100%;max-width:1100px;text-align:center;font-weight:700;
            line-height:1.55;text-shadow:0 2px 8px rgba(0,0,0,.35);word-break:keep-all}
          #presentText div{margin:0}
          #presentText .gap{height:.9em}
          #presentFoot{display:flex;justify-content:space-between;align-items:center;padding:10px 16px;
            min-height:56px}
          #presentFoot button{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.3);
            color:#fff;width:48px;height:40px;border-radius:8px;font-size:24px;cursor:pointer;
            display:flex;align-items:center;justify-content:center}
          #presentCount{font-size:14px;opacity:.85}
          #presentBar{height:3px;background:rgba(255,255,255,.2)}
          #presentBarFill{height:100%;background:#7dd3c7;width:0;transition:width .2s}
        `;
        document.head.appendChild(style);

        overlay = document.createElement('div');
        overlay.id = 'presentOverlay';
        overlay.innerHTML = `
          <div id="presentTop"><span id="presentTitle"></span>
            <button id="presentClose" aria-label="Close">Exit ✕</button></div>
          <div id="presentBody"><div id="presentText"></div></div>
          <div id="presentBar"><div id="presentBarFill"></div></div>
          <div id="presentFoot"><button id="presentPrev" aria-label="Previous">‹</button>
            <span id="presentCount"></span>
            <button id="presentNext" aria-label="Next">›</button></div>`;
        document.body.appendChild(overlay);

        document.getElementById('presentClose').onclick = close;
        document.getElementById('presentPrev').onclick = () => go(-1);
        document.getElementById('presentNext').onclick = () => go(1);

        document.addEventListener('keydown', e => {
            if (!overlay.classList.contains('open')) return;
            if (e.key === 'Escape') close();
            if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); go(1); }
            if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(-1); }
        });

        let tx = 0;
        overlay.addEventListener('touchstart', e => { tx = e.touches[0].clientX; }, { passive: true });
        overlay.addEventListener('touchend', e => {
            const dx = e.changedTouches[0].clientX - tx;
            if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        }, { passive: true });

        // Re-fit the text when the screen size or orientation changes
        window.addEventListener('resize', () => {
            if (overlay.classList.contains('open')) fit();
        });
        return overlay;
    }

    // Shrinks the font until the slide fits inside the body area (no overflow, no clipping)
    function fit() {
        const body = document.getElementById('presentBody');
        const text = document.getElementById('presentText');
        let size = Math.min(window.innerHeight * 0.085, 64);   // start big
        text.style.fontSize = size + 'px';
        let guard = 0;
        while ((text.scrollHeight > body.clientHeight || text.scrollWidth > body.clientWidth) &&
               size > 12 && guard++ < 60) {
            size -= 1;
            text.style.fontSize = size + 'px';
        }
    }

    function show() {
        const text = document.getElementById('presentText');
        text.innerHTML = slides[pos].map(l => `<div>${esc(l)}</div>`).join('');
        fit();
        document.getElementById('presentCount').textContent = `${pos + 1} / ${slides.length}`;
        document.getElementById('presentBarFill').style.width = `${((pos + 1) / slides.length) * 100}%`;
    }
    function go(d) {
        pos = Math.min(slides.length - 1, Math.max(0, pos + d));
        show();
    }
    function close() {
        overlay.classList.remove('open');
        document.body.style.overflow = '';
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    }

    // Public entry point: opens the presentation for the song
    window.startPresentation = function (song, title) {
        if (!song || !song.lyrics) return;
        build();
        slides = toSlides(song.lyrics);
        if (!slides.length) return;
        pos = 0;
        document.getElementById('presentTitle').textContent = title || '';
        overlay.classList.add('open');
        document.body.style.overflow = 'hidden';
        show();
        if (overlay.requestFullscreen) overlay.requestFullscreen().catch(() => {});
    };
})();