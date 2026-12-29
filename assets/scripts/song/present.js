(function () {
    const MAX_LINES = 4;   // lines per slide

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
          @import url('https://fonts.googleapis.com/css2?family=Anek+Latin:wght@500&family=Anek+Telugu:wght@500&display=swap');
          #presentOverlay{position:fixed;inset:0;z-index:2000;display:none;
            -webkit-user-select:none;user-select:none;-webkit-touch-callout:none;
            -webkit-tap-highlight-color:transparent;touch-action:manipulation;
            background:linear-gradient(135deg,#001a2e 0%,#05495a 45%,#0a8a8a 100%);color:#fff;
            font-family:'Anek Latin','Anek Telugu','Noto Sans Telugu',sans-serif}
          #presentOverlay.open{display:block}
          #presentText{position:absolute;left:10vw;top:46%;transform:translateY(-50%);
            width:80vw;text-align:left;font-family:'Anek Latin','Anek Telugu','Noto Sans Telugu',sans-serif;
            font-weight:500;line-height:1.45;
            text-shadow:0 1px 4px rgba(0,0,0,.25);white-space:normal;
            -webkit-user-select:none;user-select:none}
          #presentText div{margin:0;white-space:nowrap;width:max-content}
          .presentBtn{position:absolute;min-width:40px;height:40px;padding:0 10px;display:flex;
            align-items:center;justify-content:center;background:transparent;color:#fff;
            border:1px solid rgba(255,255,255,.45);border-radius:8px;cursor:pointer;
            -webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;
            -webkit-touch-callout:none;outline:none;font-size:14px;font-family:inherit;opacity:40%}
          .presentBtn:hover{background:rgba(255,255,255,.1)}
          .presentBtn:focus{outline:none}
          .presentBtn.current{background:rgba(255,255,255,.25);border-color:rgba(255,255,255,.8)}
          #presentClose{top:16px;right:16px}
          #presentCount{position:absolute;left:16px;bottom:16px;font-size:14px;opacity:40%;
            -webkit-user-select:none;user-select:none}
          #presentNav{position:absolute;right:16px;bottom:16px;display:flex;align-items:center;gap:12px;
            max-width:calc(100vw - 32px)}
          #presentNums{display:flex;gap:6px;overflow-x:auto;max-width:50vw;scrollbar-width:none}
          #presentNums::-webkit-scrollbar{display:none}
          #presentPrev,#presentNext{position:static;flex-shrink:0}
          #presentNums .presentBtn{position:static;flex-shrink:0;min-width:36px;height:36px}
        `;
        document.head.appendChild(style);

        overlay = document.createElement('div');
        overlay.id = 'presentOverlay';
        overlay.innerHTML = `
          <button id="presentClose" class="presentBtn" aria-label="Close">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
          </button>
          <div id="presentText"></div>
          <div id="presentCount"></div>
          <div id="presentNav">
            <div id="presentNums"></div>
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

        document.addEventListener('selectstart', e => {
            if (overlay && overlay.classList.contains('open')) e.preventDefault();
        });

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

    // Sizes the font so the widest line fits the width and the block fills about 70% of the height
    function fit() {
        const text = document.getElementById('presentText');
        const lines = text.children.length || 1;
        const maxW = window.innerWidth * 0.72;
        const maxH = window.innerHeight * 0.7;
        const widest = () => Math.max(0, ...Array.from(text.children, d => d.scrollWidth));

        // Start with the size that fills the height for this many lines
        let size = Math.round(maxH / (lines * 1.45));
        text.style.fontSize = size + 'px';
        text.style.lineHeight = '1.45';
        let guard = 0;
        while (widest() > maxW && size > 14 && guard++ < 200) {
            size -= 1;
            text.style.fontSize = size + 'px';
        }

        // Fewer lines get more spacing so the block still spans the height
        const lh = Math.min(3, Math.max(1.45, maxH / (lines * size)));
        text.style.lineHeight = lh.toFixed(2);
    }

    function buildNumbers() {
        const row = document.getElementById('presentNums');
        row.innerHTML = slides.map((_, i) =>
            `<button class="presentBtn" data-slide="${i}" aria-label="Slide ${i + 1}">${i + 1}</button>`
        ).join('');
        row.onclick = e => {
            const b = e.target.closest('[data-slide]');
            if (b) jump(Number(b.dataset.slide));
        };
    }

    function markCurrent() {
        document.querySelectorAll('#presentNums [data-slide]').forEach(b => {
            const on = Number(b.dataset.slide) === pos;
            b.classList.toggle('current', on);
            if (on) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
        });
        document.getElementById('presentCount').textContent = `${pos + 1} / ${slides.length}`;
    }

    function show() {
        const text = document.getElementById('presentText');
        text.innerHTML = slides[pos].map(l => `<div>${esc(l)}</div>`).join('');
        fit();
        markCurrent();
    }
    function go(d) {
        jump(pos + d);
    }
    function jump(n) {
        pos = Math.min(slides.length - 1, Math.max(0, n));
        show();
    }
    function close() {
        overlay.classList.remove('open');
        document.body.style.overflow = '';
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    }

    window.startPresentation = function (song) {
        if (!song || !song.lyrics) return;
        build();
        slides = toSlides(song.lyrics);
        if (!slides.length) return;
        pos = 0;
        buildNumbers();
        overlay.classList.add('open');
        document.body.style.overflow = 'hidden';
        show();
        if (overlay.requestFullscreen) overlay.requestFullscreen().catch(() => {});
    };
})();