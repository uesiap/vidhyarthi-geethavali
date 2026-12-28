const teluguLetters = ["అ","ఆ","ఇ","ఉ","ఊ","ఎ","ఏ","ఒ","ఓ","క","గ","ఘ","చ","జ","త","ద","న","ప","భ","మ","య","ర","ల","వ","శ","ష","స","హ"];
const englishLetters = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i)).filter(l => l !== 'Q' && l !== 'X');

const letterDiv = document.getElementById('letters');
const songList = document.getElementById('songs');
const titleEl = document.getElementById('title');
const ssl = document.getElementById('ssl');
const selLis = document.getElementById('sel-lis');
const trebo = '/vidhyarthi-geethavali/data';
const piece = 50; const buisc = 'vg-v5';
const noSongsMessage = document.getElementById('noSongsMessage');

const songIndex = { telugu: {}, english: {}, hindi: [], albums: {} };
const fetched = { telugu: new Set(), english: new Set(), hindi: new Set(), nsongs: new Set(), albums: {} };
const knownChunks = { telugu: null, english: null, hindi: null, nsongs: null };
const letterMap = { telugu: {}, english: {} };
const langInited = { telugu: false, english: false, hindi: false, albums: false };
const inFlight = { telugu: {}, english: {}, hindi: {}, nsongs: {} };
let albumList = [];
const inFlightAlbums = {};

// Letters whose songs are split across several files. The order here is the
// order the files are requested in. These override manifest.json for the
// listed letters, so the order is correct even if an old manifest is cached.
const LETTER_MAP_OVERRIDES = {
    telugu: { "ఓ": [100, 50] },
    english: {}
};

const LANG_FOLDER = { telugu: 'tsongs', english: 'esongs', hindi: 'hsongs', nsongs: 'nsongs' };
const fullyLoaded = { telugu: false, english: false, hindi: false, albums: false };
window.fullyLoaded = fullyLoaded;

let currentLanguage = 'telugu';
window.currentLanguage = currentLanguage;
let currentQuery = '';

(function injectSpinCSS() {
    if (document.getElementById('vg-spin-css')) return;
    const s = document.createElement('style');
    s.id = 'vg-spin-css';
    s.textContent = '@keyframes vg-spin{to{transform:rotate(360deg)}}';
    document.head.appendChild(s);
})();

function openSongRequestDialog() {
    const dialog = document.getElementById("songRequestDialog");
    const overlay = document.getElementById("menuOverlay");
    closeAllMenus();
    if (dialog) dialog.style.display = "block";
    if (overlay) overlay.style.display = "block";
}

function closeSongRequestDialog() {
    const dialog = document.getElementById("songRequestDialog");
    const overlay = document.getElementById("menuOverlay");
    if (dialog) dialog.style.display = "none";
    if (overlay) overlay.style.display = "none";
}

function closeAllMenus() {
    const feedbackMenu = document.getElementById("feedbackMenu");
    const songRequestDialog = document.getElementById("songRequestDialog");
    const overlay = document.getElementById("menuOverlay");
    if (feedbackMenu) feedbackMenu.style.display = "none";
    if (songRequestDialog) songRequestDialog.style.display = "none";
    if (overlay) overlay.style.display = "none";
}

const songRequestForm = document.getElementById("songRequestForm");
const songRequestSubmitBtn = document.getElementById("songRequestSubmitBtn");
const songRequestStatus = document.getElementById("songRequestStatus");

songRequestForm.addEventListener("submit", async function (e) {
    e.preventDefault();

    songRequestSubmitBtn.disabled = true;
    songRequestSubmitBtn.textContent = "Sending...";
    songRequestStatus.style.display = "none";
    songRequestStatus.textContent = "";

    const formData = new FormData(songRequestForm);
    const json = JSON.stringify(Object.fromEntries(formData));

    try {
        const response = await fetch("https://api.web3forms.com/submit", {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: json
        });
        const result = await response.json();

        if (result.success) {
            songRequestStatus.style.display = "block";
            songRequestStatus.style.background = "rgba(18, 140, 126, 0.1)";
            songRequestStatus.style.color = "var(--primary-dark)";
            songRequestStatus.style.border = "1px solid var(--primary-color)";
            songRequestStatus.textContent = "✅ Thanks! Your request has been sent.";
            songRequestForm.reset();
            setTimeout(closeSongRequestDialog, 1800);
        } else {
            songRequestStatus.style.display = "block";
            songRequestStatus.style.background = "rgba(235, 105, 107, 0.1)";
            songRequestStatus.style.color = "#c0392b";
            songRequestStatus.style.border = "1px solid #EB696B";
            songRequestStatus.textContent = result.message || "Something went wrong. Please try again.";
        }
    } catch (error) {
        songRequestStatus.style.display = "block";
        songRequestStatus.style.background = "rgba(235, 105, 107, 0.1)";
        songRequestStatus.style.color = "#c0392b";
        songRequestStatus.style.border = "1px solid #EB696B";
        songRequestStatus.textContent = "Network error. Please check your connection and try again.";
    } finally {
        songRequestSubmitBtn.disabled = false;
        songRequestSubmitBtn.textContent = "Send Request";
    }
});

function toggleFeedbackMenu() {
    const menu = document.getElementById("feedbackMenu");
    const overlay = document.getElementById("menuOverlay");
    const isVisible = menu && menu.style.display === "block";
    closeAllMenus();
    if (!isVisible) {
        if (menu) menu.style.display = "block";
        if (overlay) overlay.style.display = "block";
    }
}

function shareLink() {
    const shareData = { title: document.title, url: window.location.href };
    if (navigator.share) {
        navigator.share(shareData).catch(err => console.log("Share cancelled or failed:", err));
    } else {
        navigator.clipboard.writeText(window.location.href).then(() => {}).catch(() => {});
    }
    closeAllMenus();
}

function showSongListLoader(label) {
    if (label) titleEl.textContent = `"${label}"`;
    songList.innerHTML = `
        <li style="list-style:none;display:flex;align-items:center;gap:10px;
                  padding:.9rem 0;color:var(--text-color,#555)">
          <div style="width:20px;height:20px;border:3px solid rgba(0,0,0,.12);
                      border-top-color:var(--primary-color,#128C7E);border-radius:50%;
                      flex-shrink:0;animation:vg-spin .7s linear infinite"></div>
          <span style="font-size:13px;font-weight:500">Loading songs…</span>
        </li>`;
}

if (window.loadAnnouncement) window.loadAnnouncement();

function ck(url) { return buisc + '|' + url; }
function ckChunks(lang) { return buisc + '|chunks|' + lang; }
function ckAlbumsManifest() { return buisc + '|albums-manifest'; }

function cacheGet(url) {
    try { const v = sessionStorage.getItem(ck(url)); return v ? JSON.parse(v) : null; }
    catch (e) { return null; }
}
function cacheSet(url, data) {
    try { sessionStorage.setItem(ck(url), JSON.stringify(data)); }
    catch (e) {
        purgeStaleCacheEntries();
        try { sessionStorage.setItem(ck(url), JSON.stringify(data)); } catch (e2) {}
    }
}
function purgeStaleCacheEntries() {
    const prefix = buisc + '|';
    const drop = [];
    for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k && !k.startsWith(prefix)) drop.push(k);
    }
    drop.forEach(k => sessionStorage.removeItem(k));
}

const MAX_PROBE = 20;
const BATCH = 5;

async function discoverChunks(lang) {
    if (knownChunks[lang]) return knownChunks[lang];

    try {
        const cached = sessionStorage.getItem(ckChunks(lang));
        if (cached) {
            const parsed = JSON.parse(cached);
            knownChunks[lang] = parsed.chunks;
            if (parsed.letterMap) letterMap[lang] = parsed.letterMap;
            return knownChunks[lang];
        }
    } catch (e) {}

    const folder = LANG_FOLDER[lang];

    try {
        const mres = await fetch(`${trebo}/${folder}/manifest.json?v=${Date.now()}`, { cache: 'no-store' });
        if (mres.ok) {
            const md = await mres.json();
            if (Array.isArray(md.chunks) && md.chunks.length) {
                knownChunks[lang] = md.chunks;
                if (md.letterMap) letterMap[lang] = md.letterMap;
                try {
                    sessionStorage.setItem(ckChunks(lang), JSON.stringify({
                        chunks: md.chunks,
                        letterMap: md.letterMap || {}
                    }));
                } catch (e) {}
                return knownChunks[lang];
            }
        }
    } catch (e) {}

    // Checks files one at a time (50, 100, 150, ...) and stops at the first missing file.
    // The MAX_CHUNKS cap is only a safety limit in case a file check never fails.
    const MAX_CHUNKS = 100;
    const found = [];
    for (let n = piece; n <= piece * MAX_CHUNKS; n += piece) {
        let ok = false;
        try {
            const r = await fetch(`${trebo}/${folder}/${n}/list.json?v=${Date.now()}`, { method: 'HEAD', cache: 'no-store' });
            ok = r.ok;
        } catch (e) { ok = false; }
        if (!ok) break;
        found.push(n);
    }
    knownChunks[lang] = found;
    try { sessionStorage.setItem(ckChunks(lang), JSON.stringify({ chunks: found, letterMap: {} })); } catch (e) {}
    return found;
}

// Returns the chunk ceilings that hold songs for a letter, in the order to load them.
// Overrides win over the manifest. Returns [] if the letter isn't mapped.
function getCeilings(lang, letter) {
    const override = LETTER_MAP_OVERRIDES[lang] && LETTER_MAP_OVERRIDES[lang][letter];
    if (override && override.length) return override;
    const mapped = letterMap[lang] && letterMap[lang][letter];
    return Array.isArray(mapped) ? mapped : [];
}

async function discoverAlbums() {
    if (albumList.length) return albumList;
    try {
        const cached = sessionStorage.getItem(ckAlbumsManifest());
        if (cached) { albumList = JSON.parse(cached); return albumList; }
    } catch (e) {}

    try {
        const res = await fetch(`${trebo}/albums/manifest.json?v=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) {
            const md = await res.json();
            if (Array.isArray(md.albums)) {
                albumList = md.albums;
                try { sessionStorage.setItem(ckAlbumsManifest(), JSON.stringify(albumList)); } catch (e) {}
            }
        }
    } catch (e) {}
    return albumList;
}

async function fetchAlbumChunk(folder, ceiling) {
    const url = `${trebo}/${folder}/${ceiling}/list.json`;
    if (inFlightAlbums[url]) return inFlightAlbums[url];

    const hit = cacheGet(url);
    if (hit) return hit;

    inFlightAlbums[url] = (async () => {
        try {
            const res = await fetch(`${url}?v=${Date.now()}`, { cache: 'no-store' });
            if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
            const data = await res.json();
            if (Object.keys(data).length) cacheSet(url, data);
            return data;
        } finally {
            delete inFlightAlbums[url];
        }
    })();
    return inFlightAlbums[url];
}

function ingestAlbum(albumId, raw, folder, tag) {
    if (!songIndex.albums[albumId]) songIndex.albums[albumId] = [];
    Object.entries(raw).forEach(([num, song]) => {
        if (!song.title) return;
        if (tag && song.remarks !== tag) return;
        const id = `song${num}`;
        if (!songIndex.albums[albumId].find(s => s.id === id))
            songIndex.albums[albumId].push({ id, name: `${song.title} (${num})`, tp: folder, lang: 'albums', lyrics: plainLyrics(song.lyrics) });
    });
    songIndex.albums[albumId].sort((a, b) => numOf(a.id) - numOf(b.id));
}

async function ensureAlbumHasSongs(albumId) {
    if ((songIndex.albums[albumId] || []).length > 0) return;
    const album = albumList.find(a => a.id === albumId);
    if (!album) return;

    if (!fetched.albums[albumId]) fetched.albums[albumId] = new Set();
    const missing = (album.chunks || []).filter(c => !fetched.albums[albumId].has(c));
    for (const c of missing) {
        const raw = await fetchAlbumChunk(album.folder, c);
        ingestAlbum(albumId, raw, album.folder, album.tag);
        fetched.albums[albumId].add(c);
    }
}

// Fetches one list.json.
// force = true skips the session cache and always goes to the network.
// Throws on HTTP errors, so a failed file is never marked as loaded.
// Empty results are never cached.
async function fetchChunk(lang, ceiling, force = false) {
    const folder = LANG_FOLDER[lang];
    const url = `${trebo}/${folder}/${ceiling}/list.json`;

    if (inFlight[lang][ceiling]) return inFlight[lang][ceiling];

    if (!force) {
        const hit = cacheGet(url);
        if (hit) return hit;
    }

    inFlight[lang][ceiling] = (async () => {
        try {
            const res = await fetch(`${url}?v=${Date.now()}`, { cache: 'no-store' });
            if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
            const data = await res.json();
            if (Object.keys(data).length) cacheSet(url, data);
            return data;
        } finally {
            delete inFlight[lang][ceiling];
        }
    })();

    return inFlight[lang][ceiling];
}

function numOf(id) { return parseInt((id || '').replace('song', ''), 10) || 0; }

// Removes zero-width characters so Telugu text matches reliably.
function normalizeForSearch(text) {
    return (text || '')
        .normalize('NFC')
        .toLowerCase()
        .replace(/[\u200B\u200C\u200D\uFEFF]/g, '')
        .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
        .trim();
}

function plainLyrics(html) {
    return normalizeForSearch(
        (html || '')
            .replace(/<br\s*\/?>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
    );
}

// Normalizes the first letter of a title so matching is consistent.
function letterOf(title) {
    const t = (title || '').normalize('NFC').replace(/^[\s\uFEFF\u200B"'“‘(\[]+/, '');
    let first = t.charAt(0);
    if (first === 'ధ') first = 'ద';
    return first;
}

function ingestTelugu(raw) {
    teluguLetters.forEach(l => { if (!songIndex.telugu[l]) songIndex.telugu[l] = []; });
    Object.entries(raw).forEach(([num, song]) => {
        if (!song.title) return;
        const letter = teluguLetters.find(l => l === letterOf(song.title));
        if (!letter) return;
        const id = `song${num}`;
        if (!songIndex.telugu[letter].find(s => s.id === id && s.tp === 'tsongs'))
            songIndex.telugu[letter].push({ id, name: `${song.title} (${num})`, tp: 'tsongs', lang: 'telugu', lyrics: plainLyrics(song.lyrics) });
    });
    teluguLetters.forEach(l => songIndex.telugu[l].sort((a, b) => numOf(a.id) - numOf(b.id)));
}

function ingestEnglish(raw) {
    englishLetters.forEach(l => { if (!songIndex.english[l]) songIndex.english[l] = []; });
    Object.entries(raw).forEach(([num, song]) => {
        if (!song.title) return;
        const letter = song.title.charAt(0).toUpperCase();
        if (!songIndex.english[letter]) return;
        const id = `song${num}`;
        if (!songIndex.english[letter].find(s => s.id === id && s.tp === 'esongs'))
            songIndex.english[letter].push({ id, name: `${song.title} (${num})`, tp: 'esongs', lang: 'english', lyrics: plainLyrics(song.lyrics) });
    });
    englishLetters.forEach(l => songIndex.english[l].sort((a, b) => numOf(a.id) - numOf(b.id)));
}

function ingestHindi(raw) {
    Object.entries(raw).forEach(([num, song]) => {
        if (!song.title) return;
        const id = `song${num}`;
        if (!songIndex.hindi.find(s => s.id === id && s.tp === 'hsongs'))
            songIndex.hindi.push({ id, name: `${song.title} (${num})`, tp: 'hsongs', lang: 'hindi', lyrics: plainLyrics(song.lyrics) });
    });
    songIndex.hindi.sort((a, b) => numOf(a.id) - numOf(b.id));
}

let nsongsLoadPromise = null;

function scriptOf(title) {
    const c = (title || '').replace(/^[\s\uFEFF\u200B"'“‘(\[]+/, '').charAt(0);
    if (/[\u0C00-\u0C7F]/.test(c)) return 'telugu';
    if (/[\u0900-\u097F]/.test(c)) return 'hindi';
    return 'english';
}

function pushUnique(list, entry) {
    if (!list.find(s => s.id === entry.id && s.tp === entry.tp)) list.push(entry);
}

// Sends each New Song to the Telugu, English or Hindi list based on its title script.
function ingestNew(raw) {
    teluguLetters.forEach(l => { if (!songIndex.telugu[l]) songIndex.telugu[l] = []; });
    englishLetters.forEach(l => { if (!songIndex.english[l]) songIndex.english[l] = []; });

    Object.entries(raw).forEach(([num, song]) => {
        if (!song || !song.title) return;
        const id = `song${num}`;
        const name = `${song.title} (${num})`;
        const lyrics = plainLyrics(song.lyrics);
        const kind = scriptOf(song.title);

        if (kind === 'telugu') {
            const letter = teluguLetters.find(l => l === letterOf(song.title));
            if (letter) pushUnique(songIndex.telugu[letter], { id, name, tp: 'nsongs', lang: 'telugu', lyrics });
        } else if (kind === 'hindi') {
            pushUnique(songIndex.hindi, { id, name, tp: 'nsongs', lang: 'hindi', lyrics });
        } else {
            const letter = song.title.trim().charAt(0).toUpperCase();
            if (englishLetters.includes(letter)) {
                pushUnique(songIndex.english[letter], { id, name, tp: 'nsongs', lang: 'english', lyrics });
            }
        }
    });

    teluguLetters.forEach(l => songIndex.telugu[l].sort((a, b) => numOf(a.id) - numOf(b.id)));
    englishLetters.forEach(l => songIndex.english[l].sort((a, b) => numOf(a.id) - numOf(b.id)));
    songIndex.hindi.sort((a, b) => numOf(a.id) - numOf(b.id));
}

// Loads every New Songs file once. Safe to call many times.
function ensureNsongsLoaded() {
    if (!nsongsLoadPromise) {
        nsongsLoadPromise = (async () => {
            const chunks = await discoverChunks('nsongs');
            for (const c of chunks) {
                if (fetched.nsongs.has(c)) continue;
                const raw = await fetchChunk('nsongs', c);
                ingestNew(raw);
                fetched.nsongs.add(c);
            }
        })().catch(err => {
            nsongsLoadPromise = null; // allow a retry
            throw err;
        });
    }
    return nsongsLoadPromise;
}

async function ensureLetterHasSongs(lang, letter) {
    const idx = lang === 'telugu' ? songIndex.telugu : songIndex.english;
    const ingest = lang === 'telugu' ? ingestTelugu : ingestEnglish;

    // 1. Load mapped files that haven't been loaded yet.
    const missing = getCeilings(lang, letter).filter(c => !fetched[lang].has(c));
    if (missing.length) {
        const results = await Promise.all(missing.map(c => fetchChunk(lang, c)));
        results.forEach((raw, i) => {
            ingest(raw);
            fetched[lang].add(missing[i]);
        });
    }

    const ownTp = lang === 'telugu' ? 'tsongs' : 'esongs';
    if ((idx[letter] || []).some(s => s.tp === ownTp)) return;

    for (const c of knownChunks[lang] || []) {
        if ((idx[letter] || []).some(s => s.tp === ownTp)) break;
        if (fetched[lang].has(c)) continue;

        const raw = await fetchChunk(lang, c);
        ingest(raw);
        fetched[lang].add(c);
    }
}
async function initTelugu() {
    if (langInited.telugu) return;
    langInited.telugu = true;

    renderLetterBoxes(teluguLetters, 'telugu');
    showSongListLoader(teluguLetters[0]);

    await ensureNsongsLoaded();
    const chunks = await discoverChunks('telugu');
    if (chunks.length) {
        const raw = await fetchChunk('telugu', chunks[0]);
        ingestTelugu(raw);
        fetched.telugu.add(chunks[0]);
    }

    titleEl.textContent = `"${teluguLetters[0]}"`;
    renderSongItems(songIndex.telugu[teluguLetters[0]] || [], 'telugu');
}

async function initEnglish() {
    if (langInited.english) return;
    langInited.english = true;

    renderLetterBoxes(englishLetters, 'english');
    showSongListLoader(englishLetters[0]);

    await ensureNsongsLoaded();
    const chunks = await discoverChunks('english');
    if (chunks.length) {
        const raw = await fetchChunk('english', chunks[0]);
        ingestEnglish(raw);
        fetched.english.add(chunks[0]);
    }

    titleEl.textContent = `"${englishLetters[0]}"`;
    renderSongItems(songIndex.english[englishLetters[0]] || [], 'english');
}

async function initHindi() {
    if (langInited.hindi) return;
    langInited.hindi = true;

    titleEl.textContent = '"Hindi"';
    showSongListLoader();

    await ensureNsongsLoaded();
    const chunks = await discoverChunks('hindi');
    for (const ceiling of chunks) {
        if (fetched.hindi.has(ceiling)) continue;
        const raw = await fetchChunk('hindi', ceiling);
        ingestHindi(raw);
        fetched.hindi.add(ceiling);
    }
    renderSongItems(songIndex.hindi, 'hindi');
}

function renderLetterBoxes(letters, lang) {
    letterDiv.classList.remove('album-grid');
    letterDiv.innerHTML = '';
    songList.innerHTML = '';
    titleEl.textContent = '';
    selLis.textContent = lang.charAt(0).toUpperCase() + lang.slice(1);

    letters.forEach((letter, index) => {
        const box = document.createElement('div');
        box.className = 'box' + (index === 0 ? ' active' : '');
        box.textContent = letter;

        box.onclick = async () => {
            document.querySelectorAll('.box').forEach(b => b.classList.remove('active'));
            box.classList.add('active');
        
            const idx = lang === 'telugu' ? songIndex.telugu : songIndex.english;
            const ceilings = getCeilings(lang, letter);
    
            const ownTp = lang === 'telugu' ? 'tsongs' : 'esongs';
            const hasOwn = (idx[letter] || []).some(s => s.tp === ownTp);
            const needsLoad = !hasOwn
                || ceilings.some(c => !fetched[lang].has(c));
        
            if (needsLoad) {
                showSongListLoader(letter);
                try {
                    await ensureLetterHasSongs(lang, letter);
                } catch (err) {
                    console.error(`Failed to load songs for ${letter}:`, err);
                    songList.innerHTML = '<li>Could not load songs. Please tap the letter again.</li>';
                    titleEl.textContent = `"${letter}"`;
                    return;
                }
            }
        
            titleEl.textContent = `"${letter}"`;
            renderSongItems(idx[letter] || [], lang);
            if (currentQuery) filterSongs(currentQuery);
            scrollToSongs();
        };

        letterDiv.appendChild(box);
    });
}

let _phoneticSearchLoading = false;
function loadPhoneticSearch() {
    if (_phoneticSearchLoading || window._phoneticSearchReady) return;
    _phoneticSearchLoading = true;

    const s = document.createElement('script');
    s.src = `/vidhyarthi-geethavali/assets/scripts/phonetic.js?v=${Date.now()}`;
    s.onerror = () => console.warn('[phonetic-search] failed to load script');
    document.head.appendChild(s);
}

function renderSongItems(songs, lang, tpOverride) {
    if (isSearchOpen && lang !== '__search__') return;
    songList.innerHTML = '';
    noSongsMessage.classList.add('hidden');
    if (!songs || !songs.length) {
        const li = document.createElement('li');
        li.textContent = 'Songs not added yet';
        songList.appendChild(li);
        return;
    }
    const defaultTp = tpOverride || (lang === 'telugu' ? 'tsongs' : lang === 'english' ? 'esongs' : 'hsongs');
    const labels = { telugu: 'తెలుగు', english: 'English', hindi: 'Hindi', albums: 'New' };

    const ordered = lang === '__search__'
        ? songs
        : [...songs].sort((a, b) =>
            ((a.tp === 'nsongs') - (b.tp === 'nsongs')) || (numOf(a.id) - numOf(b.id)));
    ordered.forEach(song => {
        const sn = song.id.replace('song', '');
        const tp = song.tp || defaultTp;
        const songLang = song.lang || lang;

        const li = document.createElement('li');
        li.dataset.lang = songLang;

        const a = document.createElement('a');
        a.href = `/vidhyarthi-geethavali/song/?tp=${tp}&sn=${sn}`;
        a.className = 'song-link';
        a.dataset.lyrics = song.lyrics || '';
        const match = song.name.match(/^(.*?)(\s*\(\d+\))$/);
        const titleText = match ? match[1] : song.name;
        const numText = match ? match[2].trim() : '';
        const titleSpan = document.createElement('span');
        titleSpan.className = 'song-title';
        titleSpan.textContent = titleText;
        a.appendChild(titleSpan);
        if (numText) {
            const numSpan = document.createElement('span');
            numSpan.className = 'song-num';
            numSpan.textContent = numText;
            a.appendChild(numSpan);
        }
        if (lang === '__search__' && songLang !== window.currentLanguage) {
            const tag = document.createElement('span');
            tag.className = 'song-lang-tag';
            tag.textContent = labels[songLang] || songLang;
            tag.style.cssText = 'margin-left:8px;padding:1px 8px;border-radius:10px;font-size:11px;' +
                'background:rgba(18,140,126,.12);color:var(--primary-color,#128C7E);flex-shrink:0';
            a.appendChild(tag);
        }
        li.appendChild(a);
        songList.appendChild(li);
    });
}

function renderAlbumBoxes(albums) {
    letterDiv.innerHTML = '';
    letterDiv.classList.add('album-grid');
    songList.innerHTML = '';
    titleEl.textContent = '';
    selLis.textContent = 'New Album';

    albums.forEach((album, index) => {
        const box = document.createElement('div');
        box.className = 'box album-box' + (index === 0 ? ' active' : '');
        box.textContent = album.name;

        box.onclick = async () => {
            document.querySelectorAll('.box').forEach(b => b.classList.remove('active'));
            box.classList.add('active');

            if (!(songIndex.albums[album.id] || []).length) {
                showSongListLoader(album.name);
                await ensureAlbumHasSongs(album.id);
            }

            titleEl.textContent = `"${album.name}"`;
            renderSongItems(songIndex.albums[album.id] || [], 'albums', album.folder);
            if (currentQuery) filterSongs(currentQuery);
            scrollToSongs();
        };

        letterDiv.appendChild(box);
    });
}

async function initAlbums() {
    if (langInited.albums) return;
    langInited.albums = true;

    const albums = await discoverAlbums();
    renderAlbumBoxes(albums);

    if (albums.length) {
        showSongListLoader(albums[0].name);
        await ensureAlbumHasSongs(albums[0].id);
        titleEl.textContent = `"${albums[0].name}"`;
        renderSongItems(songIndex.albums[albums[0].id] || [], 'albums', albums[0].folder);
    } else {
        titleEl.textContent = '"New"';
        songList.innerHTML = '<li>No albums found yet</li>';
    }
}

function renderSearchSongs() {
    const all = [].concat(
        Object.values(songIndex.telugu).flat(),
        Object.values(songIndex.english).flat(),
        songIndex.hindi,
        Object.values(songIndex.albums).flat()
    );
    // One entry per folder + song number, so a song indexed twice shows once
    const seen = new Set();
    const unique = all.filter(s => {
        const key = `${s.tp}|${s.id}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
    if (!unique.length) { showSongListLoader(); return; }
    renderSongItems(unique, '__search__');
}

function filterSongs(query) {
    const q = (query || '').trim();
    const qLower = q.toLowerCase();
    const links = document.querySelectorAll('#songs .song-link');
    let totalCount = 0;

    const items = [];
    links.forEach(link => {
        const li = link.closest('li') || link.parentElement;
        const isMatch = !q || link.innerText.toLowerCase().includes(qLower);
        li.style.display = isMatch ? '' : 'none';
        if (isMatch) totalCount++;
        items.push({ li, isCurrentTab: li.dataset.lang === window.currentLanguage });
    });

    songList && Array.from(songList.children)
        .sort((a, b) => (b.dataset.lang === window.currentLanguage) - (a.dataset.lang === window.currentLanguage))
        .forEach(li => songList.appendChild(li));

    noSongsMessage.classList.toggle('hidden', !(q.length > 0 && totalCount === 0));
}

let _loadingOtherTabs = false;
window.ensureAllOtherTabsLoaded = function () {
    if (_loadingOtherTabs) return;
    _loadingOtherTabs = true;
    const others = ['telugu', 'english', 'hindi', 'albums'].filter(l => l !== window.currentLanguage);
    Promise.all(others.map(lang => ensureAllChunksLoaded(lang))).finally(() => {
        _loadingOtherTabs = false;
    });
};

async function switchLanguage(lang, event) {
    currentLanguage = lang;
    window.currentLanguage = lang;
    selLis.textContent = lang.charAt(0).toUpperCase() + lang.slice(1);

    if (lang === 'telugu') {
        history.replaceState(null, '', location.pathname);
        letterDiv.classList.remove('hidden');
        ssl.style.display = 'block';
        if (!langInited.telugu) {
            await initTelugu();
        } else {
            renderLetterBoxes(teluguLetters, 'telugu');
            titleEl.textContent = `"${teluguLetters[0]}"`;
            renderSongItems(songIndex.telugu[teluguLetters[0]] || [], 'telugu');
        }
    } else if (lang === 'english') {
        history.replaceState(null, '', '#English');
        letterDiv.classList.remove('hidden');
        ssl.style.display = 'block';
        if (!langInited.english) {
            await initEnglish();
        } else {
            renderLetterBoxes(englishLetters, 'english');
            titleEl.textContent = `"${englishLetters[0]}"`;
            renderSongItems(songIndex.english[englishLetters[0]] || [], 'english');
        }
    } else if (lang === 'hindi') {
        history.replaceState(null, '', '#Hindi');
        letterDiv.innerHTML = '';
        letterDiv.classList.add('hidden');
        ssl.style.display = 'block';
        if (!langInited.hindi) {
            await initHindi();
        } else {
            titleEl.textContent = '"Hindi"';
            renderSongItems(songIndex.hindi, 'hindi');
        }
        if (currentQuery) filterSongs(currentQuery);
    } else if (lang === 'albums') {
        history.replaceState(null, '', '#New');
        letterDiv.classList.remove('hidden');
        ssl.style.display = 'block';
        if (!langInited.albums) {
            await initAlbums();
        } else {
            renderAlbumBoxes(albumList);
            if (albumList.length) {
                titleEl.textContent = `"${albumList[0].name}"`;
                renderSongItems(songIndex.albums[albumList[0].id] || [], 'albums', albumList[0].folder);
            }
        }
        if (currentQuery) filterSongs(currentQuery);
    }

    if (event && event.target) {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        event.target.classList.add('active');
    }
}

function hashForLanguage(lang) {
    if (lang === 'english') return '#English';
    if (lang === 'hindi') return '#Hindi';
    if (lang === 'albums') return '#New';
    return location.pathname;
}

const searchToggle = document.getElementById('searchToggle');
const searchBox = document.getElementById('searchBox');
const searchInput = document.getElementById('songSearchInput');
const clearSearch = document.getElementById('clearSearch');
const searchIcon = document.getElementById('searchIcon');
const closeIcon = document.getElementById('closeIcon');
const _hash = location.hash.replace('#', '').toLowerCase();
const songReturn = _hash === 'search' ? sessionStorage.getItem('songReturn') : null;
sessionStorage.removeItem('songReturn');

searchToggle.addEventListener('click', async () => {
    const isHidden = searchBox.classList.contains('hidden');
    if (isHidden) {
        searchBox.classList.remove('hidden');
        searchInput.focus();
        document.querySelector('#all-songs').style.display = 'none';
        document.querySelector('#songs-grid').style.display = 'none';
        searchIcon.classList.add('hide-icon');
        closeIcon.classList.remove('hide-icon');
        history.replaceState(null, '', hashForLanguage(currentLanguage));
        searchInput.innerText = '';
        currentQuery = '';
        isSearchOpen = true;         
        history.replaceState(null, '', '#search');
        loadPhoneticSearch();

        renderSearchSongs();
        filterSongs('');
        (async () => {
            await ensureNsongsLoaded();
            for (const lang of ['telugu', 'english', 'hindi', 'albums']) {
                await ensureAllChunksLoaded(lang);
            }
        })().catch(err => console.error('Search: failed to load songs:', err));
    } else {
        isSearchOpen = false;
        renderNavMatches('');
        searchBox.classList.add('hidden');
        searchInput.innerText = '';
        currentQuery = '';
        document.querySelector('#all-songs').style.display = 'block';
        document.querySelector('#songs-grid').style.display = 'block';
        searchIcon.classList.remove('hide-icon');
        closeIcon.classList.add('hide-icon');

        if (songReturn) { location.replace(songReturn); return; }

        history.replaceState(null, '', hashForLanguage(currentLanguage));
        if (currentLanguage === 'telugu') {
            renderLetterBoxes(teluguLetters, 'telugu');
            titleEl.textContent = `"${teluguLetters[0]}"`;
            renderSongItems(songIndex.telugu[teluguLetters[0]] || [], 'telugu');
        } else if (currentLanguage === 'english') {
            renderLetterBoxes(englishLetters, 'english');
            titleEl.textContent = `"${englishLetters[0]}"`;
            renderSongItems(songIndex.english[englishLetters[0]] || [], 'english');
        } else if (currentLanguage === 'albums') {
            renderAlbumBoxes(albumList);
            if (albumList.length) {
                titleEl.textContent = `"${albumList[0].name}"`;
                renderSongItems(songIndex.albums[albumList[0].id] || [], 'albums', albumList[0].folder);
            }
        } else {
            titleEl.textContent = '"Hindi"';
            renderSongItems(songIndex.hindi, 'hindi');
        }
    }
});

let isSearchOpen = false;

async function ensureAllChunksLoaded(lang) {
    if (lang === 'albums') {
        const albums = await discoverAlbums();
        for (const album of albums) {
            if (!fetched.albums[album.id]) fetched.albums[album.id] = new Set();
            for (const c of (album.chunks || [])) {
                if (!isSearchOpen) return;
                if (fetched.albums[album.id].has(c)) continue;
                const raw = await fetchAlbumChunk(album.folder, c);
                ingestAlbum(album.id, raw, album.folder, album.tag);
                fetched.albums[album.id].add(c);
                if (isSearchOpen) { renderSearchSongs(); filterSongs(currentQuery); }
            }
        }
        return;
    }
    const chunks = knownChunks[lang] || await discoverChunks(lang);
    const ingest = lang === 'telugu' ? ingestTelugu
        : lang === 'english' ? ingestEnglish
        : ingestHindi;
    for (const ceiling of chunks) {
        if (!isSearchOpen) return;
        if (fetched[lang].has(ceiling)) continue;
        const raw = await fetchChunk(lang, ceiling);
        ingest(raw);
        fetched[lang].add(ceiling);
        if (isSearchOpen) { renderSearchSongs(); filterSongs(currentQuery); }
    }
}

searchInput.addEventListener('input', () => {
    currentQuery = searchInput.innerText.toLowerCase().trim();
    clearSearch.style.display = currentQuery ? 'block' : 'none';
    filterSongs(currentQuery);
});

const navResults = document.getElementById('navResults');
let siteLinksCache = null;

function collectSiteLinks() {
    return Array.from(document.querySelectorAll('#drawer a.drawer-item, #drawer a.submenu-item'))
        .map(a => {
            const href = a.getAttribute('href');
            if (!href || href.includes('/admin/')) return null;
            const title = a.querySelector('.mnu-tit')?.textContent.trim() || '';
            const section = a.closest('.submenu')?.previousElementSibling
                ?.querySelector('.mnu-tit')?.textContent.trim() || '';
            return { title, section, href };
        })
        .filter(Boolean);
}

function renderNavMatches(query) {
    navResults.innerHTML = '';
    const q = (query || '').trim().toLowerCase();
    if (!q || !isSearchOpen) return 0;

    siteLinksCache ??= collectSiteLinks();
    const words = q.split(/\s+/);
    const matches = siteLinksCache.filter(l => {
        const hay = `${l.title} ${l.section}`.toLowerCase();
        return words.every(w => hay.includes(w));
    });
    if (!matches.length) return 0;

    const label = document.createElement('div');
    label.className = 'nav-results-label';
    label.textContent = 'Pages';
    navResults.appendChild(label);

    matches.forEach(m => {
        const a = document.createElement('a');
        a.href = m.href;
        a.className = 'nav-result';
        a.textContent = m.section ? `${m.section} › ${m.title}` : m.title;
        navResults.appendChild(a);
    });
    return matches.length;
}

searchInput.addEventListener('input', () => {
    const q = searchInput.innerText.trim();
    const navCount = renderNavMatches(q);
    const songCount = Array.from(songList.querySelectorAll('li'))
        .filter(li => li.style.display !== 'none' && li.querySelector('.song-link')).length;
    noSongsMessage.classList.toggle('hidden', !(q && songCount === 0 && navCount === 0));
});

clearSearch.addEventListener('click', () => {
    searchInput.innerText = '';
    currentQuery = '';
    clearSearch.style.display = 'none';
    filterSongs('');
    renderNavMatches('');
    searchInput.focus();
});

function scrollToSongs() {
    const offset = window.innerWidth <= 768 ? 85 : 100;
    window.scrollTo({ top: ssl.getBoundingClientRect().top + window.scrollY - offset, behavior: 'smooth' });
}

const scrollBtn = document.getElementById('scrollTopBtn');
window.addEventListener('scroll', () => {
    scrollBtn.style.display = window.scrollY > 300 ? 'flex' : 'none';
});
scrollBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

const menuBtn = document.getElementById('menuBtn');
const drawer = document.getElementById('drawer');
const overlay = document.getElementById('overlay');
const submenuItems = document.querySelectorAll('.drawer-item.has-submenu');

const toggleDrawer = () => {
    const isOpen = drawer.classList.toggle('open');
    overlay.classList.toggle('show');
    menuBtn.setAttribute('aria-expanded', isOpen);
    menuBtn.querySelector('.menu-toggle').classList.toggle('open', isOpen);
};
menuBtn.addEventListener('click', toggleDrawer);

overlay.addEventListener('click', () => {
    drawer.classList.remove('open');
    overlay.classList.remove('show');
    menuBtn.setAttribute('aria-expanded', 'false');
    menuBtn.querySelector('.menu-toggle').classList.remove('open');
    submenuItems.forEach(i => { i.classList.remove('open'); i.nextElementSibling?.classList.remove('open'); });
});

document.querySelectorAll('.submenu-item').forEach(link => {
    link.addEventListener('click', () => {
        drawer.classList.remove('open');
        overlay.classList.remove('show');
        menuBtn.setAttribute('aria-expanded', 'false');
        menuBtn.querySelector('.menu-toggle').classList.remove('open');
        submenuItems.forEach(i => i.classList.remove('open'));
        document.querySelectorAll('.submenu').forEach(s => s.classList.remove('open'));
    });
});

submenuItems.forEach(item => {
    item.addEventListener('click', e => {
        e.stopPropagation();
        submenuItems.forEach(o => {
            if (o !== item) { o.classList.remove('open'); o.nextElementSibling?.classList.remove('open'); }
        });
        item.classList.toggle('open');
        item.nextElementSibling?.classList.toggle('open');
    });
    item.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); item.click(); }
    });
});

document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && drawer.classList.contains('open')) {
        drawer.classList.remove('open');
        overlay.classList.remove('show');
        menuBtn.setAttribute('aria-expanded', 'false');
        menuBtn.querySelector('.menu-toggle').classList.remove('open');
    }
    if (e.ctrlKey && e.key === 'm') { e.preventDefault(); toggleDrawer(); }
});

let startX = 0, currentX = 0;
drawer.addEventListener('touchstart', e => { startX = currentX = e.touches[0].clientX; }, { passive: true });
drawer.addEventListener('touchmove', e => { currentX = e.touches[0].clientX; }, { passive: true });
drawer.addEventListener('touchend', () => {
    if (startX - currentX > 50) {
        drawer.classList.remove('open');
        overlay.classList.remove('show');
        menuBtn.setAttribute('aria-expanded', 'false');
    }
}, { passive: true });

document.getElementById('current-yr').textContent = new Date().getFullYear();
purgeStaleCacheEntries();

const _tabs = {
    telugu: document.querySelector('.tab-btn:nth-child(1)'),
    english: document.querySelector('.tab-btn:nth-child(2)'),
    hindi: document.querySelector('.tab-btn:nth-child(3)'),
    albums: document.querySelector('.tab-btn:nth-child(4)')
};

if (_hash === 'english') switchLanguage('english', { target: _tabs.english });
else if (_hash === 'hindi') switchLanguage('hindi', { target: _tabs.hindi });
else if (_hash === 'new') switchLanguage('albums', { target: _tabs.albums });
else if (_hash === 'search') { _tabs.telugu.classList.add('active'); switchLanguage('telugu', { target: _tabs.telugu }); document.getElementById('searchToggle').click(); }
else { _tabs.telugu.classList.add('active'); switchLanguage('telugu', { target: _tabs.telugu }); }

setTimeout(async () => {
    const landed = _hash === 'english' ? 'english' : _hash === 'hindi' ? 'hindi' : _hash === 'new' ? 'albums' : 'telugu';
    const others = ['telugu', 'english', 'hindi', 'albums'].filter(l => l !== landed);

    for (const lang of others) {
        if (lang === 'albums') {
            if (Object.keys(fetched.albums).length) continue;
            const albums = await discoverAlbums();
            if (albums.length) {
                const first = albums[0];
                if (!fetched.albums[first.id]) fetched.albums[first.id] = new Set();
                const firstChunk = (first.chunks || [])[0];
                if (firstChunk !== undefined && !fetched.albums[first.id].has(firstChunk)) {
                    const raw = await fetchAlbumChunk(first.folder, firstChunk);
                    ingestAlbum(first.id, raw, first.folder, first.tag);
                    fetched.albums[first.id].add(firstChunk);
                }
            }
        } else {
            if (fetched[lang].size) continue;
            const chunks = await discoverChunks(lang);
            if (chunks.length) {
                const raw = await fetchChunk(lang, chunks[0]);
                const ingest = lang === 'telugu' ? ingestTelugu : lang === 'english' ? ingestEnglish : ingestHindi;
                ingest(raw);
                fetched[lang].add(chunks[0]);
            }
        }
    }
}, 2000);