(function () {
    const MAX_LINES = 4;   // lines per slide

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

    // Splits each verse into slides of at most MAX_LINES lines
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
          #presentOverlay{position:fixed;inset:0;z-index:2000;display:none;
            -webkit-user-select:none;user-select:none;-webkit-touch-callout:none;
            -webkit-tap-highlight-color:transparent;touch-action:manipulation;
            background:linear-gradient(135deg,#001a2e 0%,#05495a 45%,#0a8a8a 100%);color:#fff;
            font-family:'Noto Sans Telugu','Google Sans',sans-serif}
          #presentOverlay.open{display:block}
          #presentText{position:absolute;left:10vw;top:50%;transform:translateY(-50%);
            width:max-content;max-width:80vw;text-align:left;font-weight:900;line-height:1.55;
            -webkit-text-stroke:0.6px currentColor;
            text-shadow:0 1px 4px rgba(0,0,0,.25);white-space:normal}
          #presentText div{margin:0}
          .presentBtn{position:absolute;width:40px;height:40px;display:flex;align-items:center;
            justify-content:center;background:transparent;color:#fff;
            border:1px solid rgba(255,255,255,.45);border-radius:8px;cursor:pointer;padding:0}
          .presentBtn:hover{background:rgba(255,255,255,.1)}
          .presentBtn{-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;
            -webkit-touch-callout:none;outline:none}
          .presentBtn:focus{outline:none}
          #presentText{-webkit-user-select:none;user-select:none}
          #presentClose{top:16px;right:16px}
          #presentNav{position:absolute;right:16px;bottom:16px;display:flex;gap:8px}
          #presentPrev,#presentNext{position:static}
        `;
        document.head.appendChild(style);

        overlay = document.createElement('div');
        overlay.id = 'presentOverlay';
        overlay.innerHTML = `
          <button id="presentClose" class="presentBtn" aria-label="Close">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
          </button>
          <div id="presentText"></div>
          <div id="presentNav">
            <button id="presentPrev" class="presentBtn" aria-label="Previous">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>
            </button>
            <button id="presentNext" class="presentBtn" aria-label="Next">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>
            </button>
          </div>`;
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

        window.addEventListener('resize', () => {
            if (overlay.classList.contains('open')) fit();
        });
        return overlay;
    }

    // Grows the font to fill the screen, then steps down until the text fits
    function fit() {
        const text = document.getElementById('presentText');
        const maxW = window.innerWidth * 0.8;
        const maxH = window.innerHeight * 0.8;
        let size = Math.round(window.innerHeight * 0.09);   // start large, about 9% of screen height
        text.style.fontSize = size + 'px';
        let guard = 0;
        while ((text.offsetWidth > maxW || text.offsetHeight > maxH) && size > 14 && guard++ < 120) {
            size -= 1;
            text.style.fontSize = size + 'px';
        }
    }

    function show() {
        const text = document.getElementById('presentText');
        text.innerHTML = slides[pos].map(l => `<div>${esc(l)}</div>`).join('');
        fit();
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
    window.startPresentation = function (song) {
        if (!song || !song.lyrics) return;
        build();
        slides = toSlides(song.lyrics);
        if (!slides.length) return;
        pos = 0;
        overlay.classList.add('open');
        document.body.style.overflow = 'hidden';
        show();
        if (overlay.requestFullscreen) overlay.requestFullscreen().catch(() => {});
    };
})();