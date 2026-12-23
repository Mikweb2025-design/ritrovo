"""Local speech recognition for the tests: the app in ./app asks here. Needs mlx_whisper and ollama."""
import http.server, json, tempfile, threading, urllib.request
import mlx_whisper
LOCK = threading.Lock(); MODEL = "mlx-community/whisper-large-v3-turbo-q4"
class H(http.server.BaseHTTPRequestHandler):
    def do_POST(s):
        b = s.rfile.read(int(s.headers["Content-Length"]))
        if s.path == "/speech":
            with tempfile.NamedTemporaryFile(suffix=".webm") as f:
                f.write(b); f.flush()
                with LOCK: t = mlx_whisper.transcribe(f.name, path_or_hf_repo=MODEL)["text"].strip()
        else:
            q = {"model": "bonsai-2:4b", "think": False, "stream": False, "keep_alive": 0, "options": {"num_ctx": 4096}, "prompt": "Summarise this meeting in at most 4 short bullet points. Only the bullet points.\n\n" + b.decode()}
            t = json.load(urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:11434/api/generate", json.dumps(q).encode()), timeout=90))["response"]
        print(s.path, t[:90], flush=True)
        o = t.encode(); s.send_response(200); s.send_header("Content-Length", str(len(o))); s.end_headers(); s.wfile.write(o)
    def log_message(s, *a): pass
print("ready", flush=True)
http.server.ThreadingHTTPServer(("0.0.0.0", 8496), H).serve_forever()
