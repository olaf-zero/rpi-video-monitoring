# Kontrakt API (frontend ⇄ backend)

Wszystkie ścieżki są względne (np. `/api/telemetry`), żeby działały też przez ngrok i Cloudflare Tunnel.
Stan na wersję z `rpi-video-monitoring-main_815413.zip`.

| Metoda | Ścieżka          | Odpowiedź                                              | Status      |
|--------|------------------|--------------------------------------------------------|-------------|
| GET    | `/video_feed`    | strumień MJPEG                                         | jest        |
| GET    | `/api/telemetry` | `{"cpu_percent": 12.5, "ram_percent": 31.0, "disk_percent": 41.3}` | jest |
| POST   | `/api/snapshot`  | `{"status": "ok", "file_name": "snap_20261117_123000.jpg"}` | jest   |
| POST   | `/api/clip`      | `{"status": "ok", "file_name": "clip_20261117_123000.mp4"}` (zapisuje ostatnie 10 s z bufora) | jest |
| GET    | `/api/media`     | lista plików, najnowsze pierwsze (format niżej)        | **brak**    |
| GET    | `/media/<plik>`  | pliki z folderu `media/`                               | **brak**    |

Opcjonalnie `/api/telemetry` może zwracać `"temp_c": 48.2` (°C). Gdy pole jest obecne,
panel pokaże wiersz temperatury.

Błędy: kod 4xx/5xx i `{"detail": "tekst"}` (domyślny format FastAPI). Frontend pokazuje ten tekst.

Element listy `/api/media`:

```json
{"name": "snap_20261117_123000.jpg", "type": "photo", "url": "/media/snap_20261117_123000.jpg", "created": "2026-11-17T12:30:00"}
```

`type` to `"photo"` albo `"clip"`.

## Co dodać w backendzie

```python
from datetime import datetime
from pathlib import Path

app.mount("/media", StaticFiles(directory="media"), name="media")

@app.get("/api/media")
def list_media():
    items = []
    for f in sorted(Path("media").iterdir(), key=lambda p: p.stat().st_mtime, reverse=True):
        if f.suffix.lower() in (".jpg", ".mp4"):
            items.append({
                "name": f.name,
                "type": "clip" if f.suffix.lower() == ".mp4" else "photo",
                "url": f"/media/{f.name}",
                "created": datetime.fromtimestamp(f.stat().st_mtime).isoformat(),
            })
    return items
```
