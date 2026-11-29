import cv2
import threading
import time
import os

from datetime import datetime

from collections import deque

class VideoStream:
    def __init__(self, source = "media/sample.mp4"):
        self.source = source

        self.cap = cv2.VideoCapture(self.source)
        fps = self.cap.get(cv2.CAP_PROP_FPS)
        self.target_fps = fps if fps and fps > 0 else 30.0

        self.running = True
        self.current_frame = None

        self.lock = threading.Lock() # mutex to block acces to self.current_frame

        self.buffer_seconds = 10
        self.frame_buffer = deque(maxlen=int(self.target_fps * self.buffer_seconds))

        os.makedirs("media", exist_ok=True)

        # constant updating fo self.current_frame
        self.camera_thread = threading.Thread(target=self._update_frame, daemon=True)
        self.camera_thread.start()


    def get_jpg_frame(self):
        with self.lock:
            if self.current_frame is None: 
                return None

            frame = self.current_frame.copy()

        encode_param = [int(cv2.IMWRITE_JPEG_QUALITY), 70]

        converted, jpg_frame = cv2.imencode(".jpg", frame, encode_param)

        return jpg_frame.tobytes() if converted else None


    def get_snapshot(self):
        with self.lock:
            if self.current_frame is None:
                return None

            frame = self.current_frame.copy()

        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        file_name = f"snap_{timestamp}.jpg"

        file_path = os.path.join("media", file_name)

        ret = cv2.imwrite(filename=file_path, img=frame)

        return file_name if ret else None

    
    def save_clip(self):
        fourcc = cv2.VideoWriter_fourcc(*"mp4v")

        with self.lock:
            frames = list(self.frame_buffer)

        if not frames: return None

        height, width, _ = frames[0].shape

        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        file_name = f"clip_{timestamp}.mp4"

        file_path = os.path.join("media", file_name)

        out = cv2.VideoWriter(file_path, fourcc, self.target_fps, (width, height))

        for frame in frames:
            out.write(frame)

        out.release()

        return file_name


    def stop(self):
        self.running = False
        self.camera_thread.join(timeout=2.0)
        self.cap.release()


    def _update_frame(self):
        while self.running:
            # measuring execution time of the code for more accurate fps
            start_time = time.perf_counter()

            ret, frame = self.cap.read()

            # restart video if it has ended (if using video as a source)
            if not ret:
                self.cap.set(cv2.CAP_PROP_POS_FRAMES, 0)

                ret, frame = self.cap.read()

                if not ret or frame is None: continue

            frame = self._process_frame(frame)

            with self.lock:
                self.current_frame = frame
                self.frame_buffer.append(frame.copy())

            end_time = time.perf_counter()

            sleep_time = max((1.0 / self.target_fps) - (end_time - start_time), 0)

            time.sleep(sleep_time)


    def _process_frame(self, frame):
        date_marker = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

        cv2.putText(frame, date_marker, (5, 30), fontFace=cv2.FONT_HERSHEY_SIMPLEX, fontScale=1, color=(255, 255, 255), thickness=1, lineType=cv2.LINE_AA)

        return frame
