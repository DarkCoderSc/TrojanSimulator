#!/usr/bin/env python3
"""Offline, manifest-only static reader. Requires Python 3.9+ and no packages."""

import argparse
import collections
import hashlib
import http.server
import json
import mimetypes
import os
from pathlib import Path
import re
import signal
import socketserver
import stat
import subprocess
import sys
import threading
import time
import urllib.parse
import webbrowser

sys.dont_write_bytecode = True
from security_policy import response_headers

ROOT = Path(__file__).resolve().parent
MAX_REQUEST_LINE = 8192
MAX_HEADER_BYTES = 16384
MAX_CONNECTIONS = 16
SOCKET_TIMEOUT = 5
CACHE_BYTES = 32 * 1024 * 1024
MAX_MANIFEST_BYTES = 16 * 1024 * 1024
FORBIDDEN_ROOTS = {"docs", "tools", "tests", "config", "__pycache__"}
FORBIDDEN_FILES = {"serve.py", "start.sh", "security_policy.py", "public-manifest.json"}


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate JSON key")
        result[key] = value
    return result


def safe_relative(path):
    if not isinstance(path, str) or not path or path.startswith("/"):
        return False
    if any(ord(char) < 32 or ord(char) == 127 for char in path):
        return False
    if any(char in path for char in "\\%?:#"):
        return False
    parts = path.split("/")
    return (
        all(part and not part.startswith(".") for part in parts)
        and parts[0].lower() not in FORBIDDEN_ROOTS
        and path.lower() not in FORBIDDEN_FILES
    )


def request_path(target):
    """Only the browser reads the Spotify callback. Always serve its static page."""
    if not target.startswith("/") or target.startswith("//"):
        raise ValueError("Invalid path")
    if any(ord(char) < 33 or ord(char) > 126 for char in target):
        raise ValueError("Invalid path")
    if target.startswith('/winamp/?') and '#' not in target and '\\' not in target:
        target = '/winamp/'
    if any(char in target for char in "\\?#"):
        raise ValueError("Invalid path")
    if re.search(r"%(?![0-9a-fA-F]{2})|%(?:2f|5c)", target, re.I):
        raise ValueError("Invalid encoding")
    decoded = urllib.parse.unquote(target, encoding="utf-8", errors="strict")
    relative = decoded[1:]
    if not relative or relative.endswith("/"):
        relative += "index.html"
    if not safe_relative(relative):
        raise ValueError("Invalid path")
    return relative


class AssetStore:
    """Read verified public bytes and adopt completed static rebuilds."""

    def __init__(self, root):
        self.root = Path(root)
        self.dist = self.root / "dist"
        if self.dist.is_symlink() or not self.dist.is_dir():
            raise ValueError("dist must be a real directory; run the static build")
        self.manifest_path = self.root / "public-manifest.json"
        self.manifest_stamp = None
        self.files = {}
        self.cache = collections.OrderedDict()
        self.cache_size = 0
        self.lock = threading.Lock()
        self.manifest_lock = threading.Lock()
        self.refresh()

    @staticmethod
    def _stamp(info):
        return (info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns)

    @staticmethod
    def _manifest_files(payload):
        manifest = json.loads(payload, object_pairs_hook=unique_object)
        if not isinstance(manifest, dict) or manifest.get("schema_version") != 1:
            raise ValueError("Unsupported public manifest")
        files = manifest.get("files")
        if not isinstance(files, dict) or "index.html" not in files:
            raise ValueError("Public manifest has no index.html")
        result = {}
        for path, item in files.items():
            if not safe_relative(path) or not isinstance(item, dict):
                raise ValueError("Invalid public manifest entry")
            digest, length = item.get("sha256"), item.get("bytes")
            if (not isinstance(digest, str) or not re.fullmatch(r"[0-9a-f]{64}", digest)
                    or type(length) is not int or length < 0):
                raise ValueError("Invalid public manifest metadata")
            result[path] = {"sha256": digest, "bytes": length}
        return result

    def refresh(self):
        # The builder publishes the manifest last with an atomic rename. Keep a
        # request's metadata snapshot together, and never trust partial JSON,
        # special files, or a symlink substituted for the manifest.
        with self.manifest_lock:
            info = self.manifest_path.lstat()
            if not stat.S_ISREG(info.st_mode) or info.st_size > MAX_MANIFEST_BYTES:
                raise ValueError("Invalid public manifest")
            if self._stamp(info) == self.manifest_stamp:
                return self.files
            descriptor = os.open(str(self.manifest_path), os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0)
                                 | getattr(os, "O_NONBLOCK", 0))
            with os.fdopen(descriptor, "rb") as stream:
                before = os.fstat(stream.fileno())
                if not stat.S_ISREG(before.st_mode) or before.st_size > MAX_MANIFEST_BYTES:
                    raise ValueError("Invalid public manifest")
                payload = stream.read(MAX_MANIFEST_BYTES + 1)
                after = os.fstat(stream.fileno())
                if len(payload) != before.st_size or self._stamp(before) != self._stamp(after):
                    raise ValueError("Public manifest changed while being read")
            files = self._manifest_files(payload)
            with self.lock:
                self.cache.clear()
                self.cache_size = 0
            self.files, self.manifest_stamp = files, self._stamp(after)
            return files

    def _open(self, relative, *, root=None):
        # Descriptor-relative traversal prevents directory/symlink swaps on POSIX.
        root = self.dist if root is None else root
        if os.open in os.supports_dir_fd and hasattr(os, "O_NOFOLLOW"):
            directory = os.open(str(root), os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
            try:
                parts = relative.split("/")
                for part in parts[:-1]:
                    next_directory = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW,
                                             dir_fd=directory)
                    os.close(directory)
                    directory = next_directory
                descriptor = os.open(parts[-1], os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory)
            finally:
                os.close(directory)
            stream = os.fdopen(descriptor, "rb")
        else:
            # Portable fallback still rejects symlinks and verifies all served bytes.
            candidate = root
            for part in relative.split("/"):
                candidate = candidate / part
                if candidate.is_symlink():
                    raise ValueError("Symlink assets are forbidden")
            candidate.resolve(strict=True).relative_to(root.resolve(strict=True))
            descriptor = os.open(str(candidate), os.O_RDONLY | getattr(os, "O_NONBLOCK", 0))
            stream = os.fdopen(descriptor, "rb")
        if not stat.S_ISREG(os.fstat(stream.fileno()).st_mode):
            stream.close()
            raise ValueError("Asset is not a regular file")
        return stream

    def read(self, relative, metadata=None):
        metadata = self.refresh()[relative] if metadata is None else metadata
        # Open even cached assets: removing/replacing an asset with a symlink fails closed.
        with self._open(relative) as stream:
            info = os.fstat(stream.fileno())
            if info.st_size != metadata["bytes"]:
                raise ValueError("Public asset size does not match its manifest")
            fingerprint = self._stamp(info)
            with self.lock:
                cached = self.cache.get(relative)
                if cached and cached[0] == fingerprint and cached[2] == metadata["sha256"]:
                    self.cache.move_to_end(relative)
                    return cached[1]
            content = stream.read(metadata["bytes"] + 1)
        if len(content) != metadata["bytes"] or hashlib.sha256(content).hexdigest() != metadata["sha256"]:
            raise ValueError("Public asset checksum does not match its manifest")
        if len(content) <= CACHE_BYTES:
            with self.lock:
                previous = self.cache.pop(relative, None)
                if previous:
                    self.cache_size -= len(previous[1])
                while self.cache and self.cache_size + len(content) > CACHE_BYTES:
                    _, previous = self.cache.popitem(last=False)
                    self.cache_size -= len(previous[1])
                self.cache[relative] = (fingerprint, content, metadata["sha256"])
                self.cache_size += len(content)
        return content

    def verify(self):
        for relative, metadata in self.refresh().items():
            self.read(relative, metadata)


class LocalProjectStore:
    """Append explicitly installed desktops to this loopback reader's catalog."""

    def __init__(self, public):
        self.public = public
        self.lock = threading.Lock()
        self.public_files = None
        self.refresh()

    def _installed_projects(self, public_files):
        from tools import build_static as builder
        projects = []
        local = {}
        registry = self.public.root / "projects.local.json"
        if not registry.exists() and not registry.is_symlink():
            return projects, local
        slugs = builder.project_slugs(self._json("projects.local.json"), allow_empty=True)
        for slug in slugs:
            base = "projects/" + slug + "/"
            spec = self._json(base + "runtime-local.json")
            if not isinstance(spec, dict) or spec.get("schema_version") != 1 or not isinstance(spec.get("files"), list):
                raise ValueError("Invalid local runtime inventory: " + slug)
            for name in spec["files"]:
                if (not safe_relative(name) or Path(name).suffix.lower() not in builder.EXTENSIONS
                        or Path(name).name in builder.EXCLUDED or name.endswith("provenance.json")):
                    raise ValueError("Invalid local runtime file: " + repr(name))
                target = base + ("desktop/index.html" if name == "index.html" else name)
                if target in local or name == "project.json":
                    raise ValueError("Duplicate local runtime file: " + target)
                payload = self._source(base + "web/" + name)
                builder.validate_runtime_content(name, payload)
                if name.endswith(".html"):
                    payload = builder.secure_html(payload, desktop=name == "index.html")
                local[target] = self._entry(payload)
            if base + "desktop/index.html" not in local:
                raise ValueError("Missing local desktop: " + slug)
            metadata = self._source(base + "project.json")
            project = json.loads(metadata, object_pairs_hook=unique_object)
            if (not isinstance(project, dict) or not isinstance(project.get("programs"), list)
                    or not all(isinstance(project.get(key), str) and project[key] for key in ("name", "version", "icon"))):
                raise ValueError("Invalid local project metadata: " + slug)
            local[base + "project.json"] = self._entry(metadata)
            project.update(id=slug, url="/" + base, desktop_url="/" + base + "desktop/", browser_permissions=[])
            for item in [project, *project["programs"]]:
                icon = item.get("icon") if isinstance(item, dict) else None
                if not isinstance(icon, str):
                    raise ValueError("Missing local project icon: " + slug)
                if icon.startswith("/shared/") and icon[1:] in public_files:
                    continue
                if not safe_relative(icon) or base + icon not in local:
                    raise ValueError("Unlisted local project icon: " + repr(icon))
                item["icon"] = "/" + base + icon
            projects.append(project)
        return projects, local

    def _source(self, name):
        with self.public._open(name, root=self.public.root) as stream:
            return stream.read()

    def _json(self, name):
        return json.loads(self._source(name), object_pairs_hook=unique_object)

    @staticmethod
    def _entry(payload):
        return {"sha256": hashlib.sha256(payload).hexdigest(), "bytes": len(payload), "local_data": payload}

    def refresh(self):
        from string import Template
        from tools.build_static import secure_html, shell_page
        with self.lock:
            public = self.public.refresh()
            if self.public_files is not public:
                # Adopt the reviewed local sources alongside each completed public build.
                projects, overlay = self._installed_projects(public)
                if not projects:
                    self.public_files = self.files = public
                    return self.files
                catalog = json.loads(self.public.read("catalog.json", public["catalog.json"]))
                installed = {project["id"].casefold() for project in catalog["projects"]}
                if any(project["id"].casefold() in installed for project in projects) or public.keys() & overlay.keys():
                    raise ValueError("A local project conflicts with an existing project")
                catalog["projects"].extend(projects)
                overlay["catalog.json"] = self._entry(json.dumps(catalog).encode())
                template = Template(secure_html(self._source("web/index.html")).decode())
                for selected in [None, *catalog["projects"]]:
                    route = selected["url"].strip("/") + "/index.html" if selected else "index.html"
                    overlay[route] = self._entry(shell_page(template, catalog["projects"], selected))
                self.files = collections.ChainMap(overlay, public)
                self.public_files = public
            return self.files

    def read(self, relative, metadata=None):
        metadata = self.refresh()[relative] if metadata is None else metadata
        if "local_data" in metadata:
            return metadata["local_data"]
        return self.public.read(relative, metadata)

    def verify(self):
        self.public.verify()
        self.refresh()


def reader_assets(root):
    public = AssetStore(root)
    registry = public.root / "projects.local.json"
    if not registry.exists() and not registry.is_symlink():
        return public
    return LocalProjectStore(public)


def byte_range(value, size):
    match = re.fullmatch(r"bytes=(\d{0,20})-(\d{0,20})", value)
    if not match or not size:
        raise ValueError("Unsatisfiable range")
    left, right = match.groups()
    if not left:
        if not right or int(right) == 0:
            raise ValueError("Unsatisfiable range")
        return max(0, size - int(right)), size - 1
    start, end = int(left), int(right) if right else size - 1
    if start >= size or end < start:
        raise ValueError("Unsatisfiable range")
    return start, min(end, size - 1)


class ReaderHandler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "TrojanSimulator"
    sys_version = ""

    def version_string(self):
        return self.server_version

    def log_message(self, format, *args):
        # Do not persist URLs, query strings, headers, or uploaded content.
        pass

    def setup(self):
        self.request.settimeout(SOCKET_TIMEOUT)
        super().setup()

    def handle_one_request(self):
        try:
            self.raw_requestline = self.rfile.readline(MAX_REQUEST_LINE + 1)
            if len(self.raw_requestline) > MAX_REQUEST_LINE:
                self.requestline, self.request_version, self.command = "", "HTTP/1.1", ""
                self.send_error(414)
                return
            if not self.raw_requestline:
                self.close_connection = True
                return
            if not self.parse_request():
                return
            self.close_connection = True
            if self.command not in ("GET", "HEAD"):
                self._respond(405, b"Method not allowed\n", {"Allow": "GET, HEAD"})
                return
            self.serve_asset()
        except (TimeoutError, ConnectionError, OSError):
            self.close_connection = True

    def parse_request(self):
        if not super().parse_request():
            return False
        self.close_connection = True
        # The stdlib normalizes a leading //; validate the original target instead.
        words = self.raw_requestline.decode("iso-8859-1").rstrip("\r\n").split()
        if len(words) != 3 or self.request_version not in ("HTTP/1.0", "HTTP/1.1"):
            self.send_error(400)
            return False
        self.path = words[1]
        headers = list(self.headers.raw_items())
        if sum(len(name) + len(value) + 4 for name, value in headers) > MAX_HEADER_BYTES:
            self.send_error(431)
            return False
        if any("\r" in value or "\n" in value for _, value in headers):
            self.send_error(400)
            return False
        hosts = self.headers.get_all("Host", [])
        allowed = {"127.0.0.1:" + str(self.server.server_port), "localhost:" + str(self.server.server_port)}
        if len(hosts) != 1 or hosts[0] not in allowed:
            self.send_error(400)
            return False
        if any(self.headers.get_all(name) for name in ("Transfer-Encoding", "Content-Length", "Upgrade")):
            self.send_error(400)
            return False
        if self.headers.get_all("Expect"):
            self.send_error(417)
            return False
        if any(len(self.headers.get_all(name, [])) > 1 for name in ("Range", "If-Range", "If-None-Match")):
            self.send_error(400)
            return False
        return True

    def handle_expect_100(self):
        self.send_error(417)
        return False

    def _respond(self, code, body=b"", headers=None):
        self.close_connection = True
        self.send_response(code)
        supplied = dict(response_headers(getattr(self, "asset_path", "/")))
        supplied.update(headers or {})
        supplied["Connection"] = "close"
        if "Content-Type" not in supplied and code != 304:
            supplied["Content-Type"] = "text/plain; charset=utf-8"
        if code != 304:
            supplied["Content-Length"] = str(len(body))
        for name, value in supplied.items():
            self.send_header(name, value)
        self.end_headers()
        if getattr(self, "command", "") != "HEAD" and code != 304 and body:
            self.wfile.write(body)

    def send_error(self, code, message=None, explain=None):
        # BaseHTTPRequestHandler's diagnostic text may contain request data.
        phrase = self.responses.get(code, ("Request rejected", ""))[0]
        self._respond(code, (phrase + "\n").encode("ascii"))

    def serve_asset(self):
        try:
            relative = request_path(self.path)
        except (ValueError, UnicodeError):
            self.send_error(400)
            return
        self.asset_path = "/" + relative
        try:
            files = self.server.assets.refresh()
        except (OSError, ValueError):
            self.send_error(503)
            return
        metadata = files.get(relative)
        if metadata is None:
            if relative + "/index.html" in files:
                self._respond(308, headers={"Location": urllib.parse.quote("/" + relative + "/", safe="/")})
                return
            self.send_error(404)
            return
        try:
            content = self.server.assets.read(relative, metadata)
        except (OSError, ValueError):
            self.send_error(503)
            return
        etag = '"' + metadata["sha256"] + '"'
        headers = {"ETag": etag, "Cache-Control": "public, max-age=0, must-revalidate", "Accept-Ranges": "bytes"}
        if "local_data" in metadata:
            headers.update({"Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow",
                            "Cross-Origin-Resource-Policy": "same-origin"})
        condition = self.headers.get("If-None-Match", "")
        if any(item.strip().removeprefix("W/") in (etag, "*") for item in condition.split(",")):
            self._respond(304, headers=headers)
            return
        mime = mimetypes.guess_type(relative)[0] or "application/octet-stream"
        suffix = Path(relative).suffix.lower()
        mime = {".js": "application/javascript", ".mjs": "application/javascript", ".wasm": "application/wasm"}.get(suffix, mime)
        if mime.startswith("text/") or mime in ("application/javascript", "application/json"):
            mime += "; charset=utf-8"
        headers["Content-Type"] = mime
        requested_range = self.headers.get("Range")
        if requested_range and self.headers.get("If-Range", etag) == etag:
            try:
                start, end = byte_range(requested_range, len(content))
            except ValueError:
                self._respond(416, b"Range not satisfiable\n", {"Content-Range": "bytes */" + str(len(content))})
                return
            headers["Content-Range"] = "bytes {}-{}/{}".format(start, end, len(content))
            self._respond(206, content[start:end + 1], headers)
            return
        self._respond(200, content, headers)


class ReaderServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = MAX_CONNECTIONS

    def __init__(self, port, assets):
        self.assets = assets
        self.slots = threading.BoundedSemaphore(MAX_CONNECTIONS)
        super().__init__(("127.0.0.1", port), ReaderHandler)

    def process_request(self, request, address):
        if not self.slots.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, address)
        except BaseException:
            self.slots.release()
            raise

    def process_request_thread(self, request, address):
        try:
            super().process_request_thread(request, address)
        finally:
            self.slots.release()

    def handle_error(self, request, client_address):
        # No request data or tracebacks are emitted by the public request handler.
        pass


def process_identity(pid):
    """Use independent OS evidence; never trust a PID file alone."""
    environment = dict(os.environ, LC_ALL="C")
    command = subprocess.check_output(["ps", "-p", str(pid), "-o", "command="],
                                      env=environment, timeout=2, stderr=subprocess.DEVNULL).decode().strip()
    started = subprocess.check_output(["ps", "-p", str(pid), "-o", "lstart="],
                                      env=environment, timeout=2, stderr=subprocess.DEVNULL).decode().strip()
    owner = int(subprocess.check_output(["ps", "-p", str(pid), "-o", "uid="],
                                       env=environment, timeout=2, stderr=subprocess.DEVNULL).decode().strip())
    executable = subprocess.check_output(["ps", "-p", str(pid), "-o", "comm="],
                                         env=environment, timeout=2, stderr=subprocess.DEVNULL).decode().strip()
    proc = Path("/proc") / str(pid)
    if (proc / "cwd").exists():
        cwd = str((proc / "cwd").resolve(strict=True))
        # Kernel start ticks distinguish process reuse within the same second.
        started += ":" + (proc / "stat").read_text().rsplit(")", 1)[1].split()[19]
    else:
        output = subprocess.check_output(["lsof", "-a", "-p", str(pid), "-d", "cwd", "-Fn"],
                                         timeout=2, stderr=subprocess.DEVNULL).decode()
        directories = [line[1:] for line in output.splitlines() if line.startswith("n")]
        if len(directories) != 1:
            raise ValueError("Cannot verify process working directory")
        cwd = str(Path(directories[0]).resolve(strict=True))
    if not command or not started:
        raise ValueError("Cannot verify process identity")
    return {"pid": pid, "command": command, "cwd": cwd, "started": started,
            "owner": owner, "executable": executable}


class InstanceLock:
    """Replace only a verified reader from this exact portable checkout."""

    def __init__(self, root, port):
        import fcntl
        self.fcntl = fcntl
        self.root, self.port = Path(root).resolve(), port
        runtime = self.root / ".runtime"
        if runtime.is_symlink():
            raise ValueError("Runtime directory cannot be a symlink")
        runtime.mkdir(mode=0o700, exist_ok=True)
        self.identity_path = runtime / ("reader-" + str(port) + ".json")
        descriptor = os.open(str(runtime / ("reader-" + str(port) + ".lock")),
                             os.O_RDWR | os.O_CREAT | getattr(os, "O_NOFOLLOW", 0), 0o600)
        self.lock_file = os.fdopen(descriptor, "r+")
        self.identity = None
        try:
            self.fcntl.flock(self.lock_file.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            self._replace()

    def _replace(self):
        try:
            if self.identity_path.is_symlink() or self.identity_path.stat().st_size > 65536:
                raise ValueError("Invalid reader identity")
            saved = json.loads(self.identity_path.read_text("utf-8"), object_pairs_hook=unique_object)
            pid = saved["pid"]
            if type(pid) is not int or pid <= 1 or pid == os.getpid():
                raise ValueError("Invalid reader PID")
            if saved.get("root") != str(self.root) or saved.get("port") != self.port:
                raise ValueError("Reader belongs to another checkout")
            observed = process_identity(pid)
            if any(saved.get(key) != value for key, value in observed.items()):
                raise ValueError("Reader process identity changed")
            script = str(self.root / "serve.py")
            python_name = Path(observed["executable"]).name.lower()
            if (observed["cwd"] != str(self.root) or script not in observed["command"]
                    or observed["owner"] != os.getuid() or not python_name.startswith("python")):
                raise ValueError("Process is not this checkout's reader")
            if process_identity(pid) != observed:
                raise ValueError("Reader process identity changed")
            os.kill(pid, signal.SIGTERM)
        except (OSError, ValueError, KeyError, subprocess.SubprocessError) as error:
            self.lock_file.close()
            raise ValueError("Existing reader could not be safely verified; no process was stopped") from error
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            try:
                self.fcntl.flock(self.lock_file.fileno(), self.fcntl.LOCK_EX | self.fcntl.LOCK_NB)
                return
            except BlockingIOError:
                time.sleep(0.1)
        self.lock_file.close()
        raise ValueError("Verified reader did not stop; no force-kill was attempted")

    def record(self):
        try:
            self.identity = dict(process_identity(os.getpid()), root=str(self.root), port=self.port)
        except (OSError, ValueError, subprocess.SubprocessError):
            # Serving remains possible, but automatic replacement must fail closed.
            self.identity = {"pid": os.getpid(), "root": str(self.root), "port": self.port, "unverified": True}
        temporary = self.identity_path.with_suffix("." + str(os.getpid()) + ".tmp")
        with temporary.open("x", encoding="utf-8") as stream:
            json.dump(self.identity, stream, sort_keys=True)
        os.replace(str(temporary), str(self.identity_path))

    def close(self):
        try:
            if self.identity and json.loads(self.identity_path.read_text("utf-8")).get("pid") == os.getpid():
                self.identity_path.unlink()
        except (OSError, ValueError):
            pass
        self.lock_file.close()


def main(argv=None):
    parser = argparse.ArgumentParser(description="Serve the verified offline TrojanSimulator build on loopback only.")
    parser.add_argument("--port", type=int, default=8788, help="loopback port (default: 8788)")
    parser.add_argument("--no-browser", action="store_true", help="do not open a browser")
    parser.add_argument("--check", action="store_true", help="verify public assets without starting or stopping a reader")
    args = parser.parse_args(argv)
    if not 1 <= args.port <= 65535:
        parser.error("--port must be between 1 and 65535")
    if sys.version_info < (3, 9):
        parser.error("Python 3.9 or newer is required")
    instance, server = None, None

    def stop(signum, frame):
        raise KeyboardInterrupt

    for signum in (signal.SIGTERM, signal.SIGHUP, signal.SIGINT):
        signal.signal(signum, stop)
    try:
        assets = reader_assets(ROOT)
        assets.verify()
        if args.check:
            print("Verified {} reader assets; no reader was started or stopped.".format(len(assets.refresh())))
            return 0
        os.chdir(str(ROOT))
        instance = InstanceLock(ROOT, args.port)
        server = ReaderServer(args.port, assets)
        instance.record()
        url = "http://127.0.0.1:{}/".format(args.port)
        print("TrojanSimulator: {} (Ctrl+C to stop)".format(url), flush=True)
        if not args.no_browser:
            threading.Thread(target=webbrowser.open, args=(url,), daemon=True).start()
        server.serve_forever(poll_interval=0.2)
    except KeyboardInterrupt:
        return 0
    except (OSError, ValueError, ImportError) as error:
        print("Cannot start TrojanSimulator: {}".format(error), file=sys.stderr)
        return 1
    finally:
        if server:
            server.server_close()
        if instance:
            instance.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
