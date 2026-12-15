from app.video_stream import VideoStream
from app.telemetry import get_system_stats

from fastapi import FastAPI
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from fastapi import HTTPException

from contextlib import asynccontextmanager

from datetime import datetime

from pathlib import Path

import asyncio, os

# TODO
#  1. Zobaczyć PyAV do kompresji klatek do nagrywania klipów
#  3. ustawienia - rozdzielczość, fps, cos jeszcze

camera: VideoStream | None = None

@asynccontextmanager
async def lifespan(app: FastAPI):
    global camera
    camera = VideoStream(source=0)  # "media/sample.mp4" - testowy plik.mp4; 0 - domyślna kamera
    yield
    if camera is not None:
        camera.stop()


app = FastAPI(lifespan=lifespan)

app.mount("/static", StaticFiles(directory="static"), name="static")

os.makedirs("media", exist_ok=True)
app.mount("/media", StaticFiles(directory="media"), name="media")

@app.get("/")
def test():
    return FileResponse("static/index.html")


@app.get("/video_feed")
def video_feed():
    return StreamingResponse( 
        mjpeg_generator(),  
        media_type="multipart/x-mixed-replace; boundary=frame",
        headers={ # optymalizjcja tunelowania
            "Cache-Control": "no-cache, no-store, must-revalidate, private, no-transform",
            "Pragma": "no-cache",
            "Expires": "0",
            "X-Accel-Buffering": "no"
        }
    )


@app.get("/api/telemetry")
def telemetry():
    return get_system_stats()


@app.post("/api/snapshot")
def take_snapshot():
    file_name = camera.get_snapshot()

    if file_name == None:
        raise HTTPException(status_code=500, detail="Nie udało się zapisać klatki.")
    else:
        return {"status": "ok", "file_name": file_name}
        

@app.post("/api/clip")
def save_clip():
    if camera is None:
        raise HTTPException(status_code=503, detail="Kamera nie jest zainicjalizowana.")

    file_name = camera.save_clip()

    if file_name is None:
        raise HTTPException(status_code=500, detail="Nie udało się zapisać klipu.")

    return {"status": "ok", "file_name": file_name}


@app.get("/api/media")
def list_media():
    media_dir = Path("media")
    if not media_dir.exists():
        return []

    items = []
    files = sorted(media_dir.iterdir(), key=lambda p: p.stat().st_mtime, reverse=True)
    for f in files:
        if not f.is_file() or f.name == "sample.mp4":
            continue
        ext = f.suffix.lower()
        if ext in (".jpg", ".mp4"):
            items.append({
                "name": f.name,
                "type": "clip" if ext == ".mp4" else "photo",
                "url": f"/media/{f.name}",
                "created": datetime.fromtimestamp(f.stat().st_mtime).isoformat(),
            })
    return items


async def mjpeg_generator(): 
    while True: 
        frame_bytes = camera.get_jpg_frame() 
        if frame_bytes: 
            yield (b'--frame\r\n' 
                   b'Content-Type: image/jpeg\r\n\r\n' + frame_bytes + b'\r\n') 
        # 30 FPS
        await asyncio.sleep(0.033)