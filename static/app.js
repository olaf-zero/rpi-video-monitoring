

const STATS_EVERY_MS = 2000;
const FEED_RETRY_MS = 3000;

const $ = (id) => document.getElementById(id);


async function api(path, options = {}) {
    try {
        const res = await fetch(path, options);
        let data = null;
        try { data = await res.json(); } catch (_) { /* brak JSON-a */ }
        return { ok: res.ok, status: res.status, data };
    } catch (_) {
        return { ok: false, status: 0, data: null };
    }
}

const endpointMissing = (r) => r.status === 0 || r.status === 404 || r.status === 405;

const errorText = (r, fallback) =>
    (r.data && typeof r.data.detail === "string") ? r.data.detail : fallback;

function formatDate(iso) {
    const d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleString("pl-PL", { dateStyle: "short", timeStyle: "short" });
}

let toastTimer;
function toast(text, kind = "info") {
    const el = $("toast");
    el.textContent = text;
    el.dataset.kind = kind;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.textContent = ""; }, 5000);
}



const feed = $("feed");
let feedTimer;

function setConn(state, text) {
    const el = $("conn");
    el.dataset.state = state;
    el.textContent = text;
}

feed.addEventListener("load", () => {
    clearTimeout(feedTimer);
    $("nosignal").hidden = true;
    setConn("live", "Na żywo");
});

feed.addEventListener("error", () => {
    $("nosignal").hidden = false;
    setConn("down", "Brak sygnału");
    clearTimeout(feedTimer);
    feedTimer = setTimeout(() => {
        feed.src = "/video_feed?t=" + Date.now(); 
    }, FEED_RETRY_MS);
});

$("btn-full").addEventListener("click", () => {
    const frame = $("frame");
    if (document.fullscreenElement) {
        document.exitFullscreen();
    } else if (frame.requestFullscreen) {
        frame.requestFullscreen();
    } else {
        toast("Ta przeglądarka nie obsługuje trybu pełnoekranowego.", "error");
    }
});


function mockStats() {
    return {
        cpu_percent: 12 + Math.random() * 25,
        ram_percent: 30 + Math.random() * 8,
        disk_percent: 41.3,
        temp_c: 46 + Math.random() * 10,
    };
}

function setBar(id, percent, warnAt, hotAt) {
    const bar = $(id);
    bar.style.width = Math.max(0, Math.min(100, percent)) + "%";
    bar.classList.toggle("warn", percent >= warnAt && percent < hotAt);
    bar.classList.toggle("hot", percent >= hotAt);
}

function showStats(s) {
    $("cpu-val").textContent = s.cpu_percent.toFixed(0) + " %";
    $("ram-val").textContent = s.ram_percent.toFixed(0) + " %";
    $("disk-val").textContent = s.disk_percent.toFixed(0) + " %";
    setBar("cpu-bar", s.cpu_percent, 70, 90);
    setBar("ram-bar", s.ram_percent, 70, 90);
    setBar("disk-bar", s.disk_percent, 80, 95);

    const hasTemp = typeof s.temp_c === "number";
    $("temp-row").hidden = !hasTemp;
    if (hasTemp) {
        $("temp-val").textContent = s.temp_c.toFixed(1) + " °C";
        setBar("temp-bar", s.temp_c, 65, 75); 
    }
}

async function pollStats() {
    const r = await api("/api/telemetry");
    if (r.ok && r.data && typeof r.data.cpu_percent === "number") {
        $("stats-note").hidden = true;
        showStats(r.data);
    } else {
        $("stats-note").hidden = false;
        showStats(mockStats());
    }
}



let sessionMedia = [];  
let galleryFilter = "all";
let lastItems = [];

function placeholderThumb(label, hue) {
    const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">` +
        `<rect width="320" height="180" fill="hsl(${hue},25%,28%)"/>` +
        `<text x="160" y="96" font-family="sans-serif" font-size="18" ` +
        `fill="hsl(${hue},25%,80%)" text-anchor="middle">${label}</text></svg>`;
    return "data:image/svg+xml," + encodeURIComponent(svg);
}

function renderGallery(items) {
    lastItems = items;
    const visible = items.filter((i) => galleryFilter === "all" || i.type === galleryFilter);
    const list = $("gallery-list");
    list.replaceChildren();
    $("gallery-empty").hidden = visible.length > 0;

    for (const item of visible) {
        const li = document.createElement("li");
        const isClip = item.type === "clip";

        let media;
        if (isClip && !item.mock) {
            media = document.createElement("video");
            media.src = item.url;
            media.controls = true;
            media.preload = "metadata";
        } else {
            media = document.createElement("a");
            media.href = item.url;
            media.target = "_blank";
            media.rel = "noopener";
            const img = document.createElement("img");
            img.src = item.thumb || item.url;
            img.alt = (isClip ? "Klip " : "Zdjęcie ") + item.name;
            img.loading = "lazy";
            
            img.addEventListener("error", () => {
                img.src = placeholderThumb(isClip ? "klip" : "zdjęcie", isClip ? 20 : 170);
            }, { once: true });
            media.appendChild(img);
        }

        const meta = document.createElement("div");
        meta.className = "meta";
        const name = document.createElement("span");
        name.className = "name";
        name.textContent = item.name;
        const when = document.createElement("span");
        when.textContent = formatDate(item.created);
        meta.append(name, when);

        li.append(media, meta);
        list.appendChild(li);
    }
}

async function loadGallery() {
    const r = await api("/api/media");
    renderGallery(r.ok && Array.isArray(r.data) ? r.data : sessionMedia);
}

function rememberSaved(type, fileName) {
    sessionMedia.unshift({
        name: fileName,
        type,
        url: "/media/" + encodeURIComponent(fileName),
        created: new Date().toISOString(),
    });
}

function addMockItem(type) {
    const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
    const isClip = type === "clip";
    sessionMedia.unshift({
        name: (isClip ? "clip_" : "snap_") + stamp + (isClip ? ".mp4" : ".jpg"),
        type,
        mock: true,
        url: "#",
        thumb: placeholderThumb(isClip ? "klip" : "zdjęcie", isClip ? 20 : 170),
        created: new Date().toISOString(),
    });
}

document.querySelectorAll(".filters button").forEach((btn) => {
    btn.addEventListener("click", () => {
        galleryFilter = btn.dataset.filter;
        document.querySelectorAll(".filters button").forEach((b) =>
            b.setAttribute("aria-pressed", String(b === btn)));
        renderGallery(lastItems);
    });
});



const btnSnap = $("btn-snap");
const btnClip = $("btn-clip");

async function save(button, path, type, okText, failText) {
    btnSnap.disabled = true;
    btnClip.disabled = true;

    const r = await api(path, { method: "POST" });

    if (r.ok && r.data && r.data.file_name) {
        rememberSaved(type, r.data.file_name);
        toast(`${okText} ${r.data.file_name}`);
    } else if (endpointMissing(r)) {
        addMockItem(type);
        toast(`Dodano w trybie przykładowym. Serwer nie ma jeszcze ${path}.`);
    } else {
        toast(errorText(r, failText), "error");
    }

    await loadGallery();
    btnSnap.disabled = false;
    btnClip.disabled = false;
}

btnSnap.addEventListener("click", () =>
    save(btnSnap, "/api/snapshot", "photo", "Zdjęcie zapisane:", "Nie udało się zapisać zdjęcia."));


btnClip.addEventListener("click", () =>
    save(btnClip, "/api/clip", "clip", "Klip zapisany:", "Nie udało się zapisać klipu."));



pollStats();
setInterval(pollStats, STATS_EVERY_MS);
loadGallery();
