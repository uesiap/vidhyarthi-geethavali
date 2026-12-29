(function () {
    const MAX_LINES = 4;       // lines per slide (short pieces count as half a line)
    const MAX_CHARS = 28;      // a line longer than this is broken at a dash, or a space if there is no dash
    const SHORT_CHARS = 14;    // a line this short or shorter counts as half a line when packing slides
    const CAPACITY = MAX_LINES + 0.5;
    const LINE_HEIGHT = 1.6;   // same spacing on every slide
    const STEP = 2;            // px per tap on + or -

    // A line longer than MAX_CHARS is split into two lines: at a dash if there is one,
    // otherwise at a space, choosing the break nearest the middle. Pieces that are still
    // too long are split again.
    function splitLine(line) {
        if (line.length <= MAX_CHARS) return [line];
        const mid = line.length / 2;
        let best = null, m;

        const dashRe = /[-–—]\s+/g;
        while ((m = dashRe.exec(line))) {
            const cut = m.index + 1;   // keep the dash on the first part
            if (best === null || Math.abs(cut - mid) < Math.abs(best - mid)) best = cut;
        }

        if (best === null) {
            const spaceRe = /\s+/g;
            while ((m = spaceRe.exec(line))) {
                const cut = m.index;   // the space is dropped
                if (best === null || Math.abs(cut - mid) < Math.abs(best - mid)) best = cut;
            }
        }

        if (best === null) return [line];   // one long word, nothing to break at
        const first = line.slice(0, best).trim();
        const second = line.slice(best).trim();
        return [...splitLine(first), ...splitLine(second)].filter(Boolean);
    }

    // Removes repeat tags such as (గతకాలమంత) wherever they appear in a line.
    // Brackets with only numbers, such as (2), are kept.
    const cleanLine = line => line
        .replace(/\(\s*[^\d\s()][^()]*\)/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim();

    function toVerses(html) {
        const text = String(html || '')
            .replace(/\r\n|\r/g, '\n')
            .replace(/<br\s*\/?>/gi, '\n');
        const verses = [];
        let current = [];
        text.split('\n').forEach(raw => {
            const rawLine = raw.replace(/<[^>]+>/g, '').trim();
            if (!rawLine) {              // a truly blank line ends the verse
                if (current.length) verses.push(current);
                current = [];
                return;
            }
            const line = cleanLine(rawLine);
            if (line) current.push(...splitLine(line));   // a line that was only a tag is skipped
        });
        if (current.length) verses.push(current);
        return verses;
    }

    // Packs a verse into slides. Short pieces count as half a line, so they stay on the same slide.
    function packVerse(lines) {
        const out = [];
        let cur = [], weight = 0;
        lines.forEach(l => {
            const w = l.length <= SHORT_CHARS ? 0.5 : 1;
            if (cur.length && weight + w > CAPACITY) {
                out.push(cur);
                cur = [];
                weight = 0;
            }
            cur.push(l);
            weight += w;
        });
        if (cur.length) out.push(cur);
        return out;
    }

    function toSlides(html) {
        const slides = [];
        toVerses(html).forEach(verse => {
            packVerse(verse).forEach(s => slides.push(s));
        });
        return slides;
    }

    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    let overlay = null, slides = [], pos = 0, baseSize = 40, sizeAdj = 0;

    function build() {
        if (overlay) return overlay;

        const style = document.createElement('style');
        style.id = 'present-css';
        style.textContent = `
          @import url('https://fonts.googleapis.com/css2?family=Anek+Latin:wght@700&family=Anek+Telugu:wght@700&display=swap');
          #presentOverlay{position:fixed;inset:0;z-index:2000;display:none;
            -webkit-user-select:none;user-select:none;-webkit-touch-callout:none;
            -webkit-tap-highlight-color:transparent;touch-action:manipulation;
            background:linear-gradient(135deg,#001a2e 0%,#05495a 45%,#0a8a8a 100%);color:#fff;
            font-family:'Anek Latin','Anek Telugu','Noto Sans Telugu',sans-serif}
          #presentOverlay.open{display:block}
          #presentText{position:absolute;left:10vw;top:46%;transform:translateY(-50%);
            width:85vw;text-align:left;font-family:'Anek Latin','Anek Telugu','Noto Sans Telugu',sans-serif;
            font-weight:700;line-height:${LINE_HEIGHT};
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
          #presentSize{position:absolute;right:16px;bottom:64px;display:flex;gap:8px}
          #presentSize .presentBtn{position:static;min-width:40px;height:36px;font-size:18px}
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
          <div id="presentSize">
            <button id="presentBigger" class="presentBtn" aria-label="Increase font size">+</button>
            <button id="presentSmaller" class="presentBtn" aria-label="Decrease font size">−</button>
          </div>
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
        document.getElementById('presentBigger').onclick = () => resize(STEP);
        document.getElementById('presentSmaller').onclick = () => resize(-STEP);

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
            if (overlay.classList.contains('open')) {
                computeSize();
                show();
            }
        });
        return overlay;
    }

    // Measures a slide's lines at 100px and returns the widest line and the block height
    function measure(lines) {
        const text = document.getElementById('presentText');
        text.innerHTML = lines.map(l => `<div>${esc(l)}</div>`).join('');
        text.style.fontSize = '100px';
        text.style.lineHeight = String(LINE_HEIGHT);
        const w = Math.max(0, ...Array.from(text.children, d => d.scrollWidth));
        const h = text.offsetHeight;
        return { w, h };
    }

    // Finds ONE font size that fits every slide, so all slides look the same
    function computeSize() {
        const maxW = window.innerWidth * 0.80;
        const maxH = window.innerHeight * 0.72;
        let best = Infinity;
        slides.forEach(lines => {
            const { w, h } = measure(lines);
            if (w > 0 && h > 0) {
                best = Math.min(best, (maxW / w) * 100, (maxH / h) * 100);
            }
        });
        baseSize = best === Infinity ? 40 : Math.max(14, Math.floor(best));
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
        text.style.fontSize = (baseSize + sizeAdj) + 'px';
        text.style.lineHeight = String(LINE_HEIGHT);
        markCurrent();
    }
    function go(d) {
        jump(pos + d);
    }
    function jump(n) {
        pos = Math.min(slides.length - 1, Math.max(0, n));
        show();
    }
    // Changes the font size for the whole presentation, in small steps
    function resize(delta) {
        const next = Math.max(-baseSize + 14, Math.min(40, sizeAdj + delta));
        sizeAdj = next;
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
        sizeAdj = 0;
        buildNumbers();
        overlay.classList.add('open');
        document.body.style.overflow = 'hidden';
        const ready = document.fonts ? document.fonts.ready : Promise.resolve();
        ready.then(() => {
            computeSize();
            show();
        });
        if (overlay.requestFullscreen) overlay.requestFullscreen().catch(() => {});
    };
})();