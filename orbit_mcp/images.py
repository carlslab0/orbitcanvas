"""Read-only, opt-in library of local still images for Orbit's MCP tools."""
from base64 import b64encode
from contextlib import contextmanager
from hashlib import sha256
from io import BytesIO
import os
from pathlib import Path
import re
import stat

from .storage import NAME, WINDOWS_DEVICES, WorkspaceError, _file_ok


_IMAGE_ID = re.compile(rf"({NAME})\.(?i:jpg|jpeg|png|webp)", re.ASCII)
_FORMATS = {"jpg": "JPEG", "jpeg": "JPEG", "png": "PNG", "webp": "WEBP"}
_MAX_SOURCE = 10 * 1024**2
_MAX_OUTPUT = 2 * 1024**2
_CHANGED = "Image revision conflict. Use list_images again."
_UNAVAILABLE = "Choose an ordinary image file of at most 10 MiB from list_images."
_FOLDER = "Image library unavailable or replaced. Restart the server."
# Pin the folder while accessing children on systems that support descriptor-relative I/O.
_DIR_FD = (os.open in os.supports_dir_fd and os.stat in os.supports_dir_fd
           and os.scandir in os.supports_fd)


def _allowed(name):
    match = isinstance(name, str) and _IMAGE_ID.fullmatch(name)
    return bool(match and not WINDOWS_DEVICES.fullmatch(match[1]))


def _eligible(info):
    return _file_ok(info) and 0 < info.st_size <= _MAX_SOURCE


def _identity(info):
    return info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns


def _check_file(info, expected):
    if not _eligible(info) or _identity(info) != expected:
        raise WorkspaceError(_CHANGED)


class ImageLibrary:
    def __init__(self, directory):
        try:
            path = Path(directory)
            initial = path.lstat()
            self.root = path.resolve(strict=True)
            self._identity = self.root.lstat()
        except (OSError, RuntimeError, TypeError, ValueError):
            raise WorkspaceError(_FOLDER) from None
        if (not directory or self.root == self.root.parent or not stat.S_ISDIR(initial.st_mode)
                or getattr(initial, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
                or not os.path.samestat(initial, self._identity)):
            raise WorkspaceError("Choose a dedicated image library directory without links.")
        try:
            from PIL import Image, ImageOps
        except (ImportError, OSError):
            raise WorkspaceError("Install the optional Pillow dependency for image placement.") from None
        self._image, self._ops = Image, ImageOps
        self._listed = {}

    def _check_root(self, info):
        if not stat.S_ISDIR(info.st_mode) or not os.path.samestat(info, self._identity):
            raise WorkspaceError(_FOLDER)

    @contextmanager
    def _folder(self):
        fd = None
        try:
            self._check_root(self.root.lstat())
            if _DIR_FD:
                fd = os.open(self.root, os.O_RDONLY | os.O_DIRECTORY | getattr(os, "O_NOFOLLOW", 0))
                self._check_root(os.fstat(fd))
            yield fd
            self._check_root(self.root.lstat())
        except OSError:
            raise WorkspaceError(_FOLDER) from None
        finally:
            if fd is not None:
                os.close(fd)

    @contextmanager
    def _source(self, fd, name, listed=None):
        target = name if fd is not None else self.root / name
        flags = (os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0)
                 | getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_BINARY", 0))
        try:
            before = os.stat(target, dir_fd=fd, follow_symlinks=False)
            if not _eligible(before):
                raise WorkspaceError(_UNAVAILABLE)
            expected = _identity(before)
            if listed is not None and listed != expected:
                raise WorkspaceError(_CHANGED)
            with os.fdopen(os.open(target, flags, dir_fd=fd), "rb") as stream:
                _check_file(os.fstat(stream.fileno()), expected)
                data = stream.read(_MAX_SOURCE + 1)
                if len(data) != before.st_size:
                    raise WorkspaceError(_CHANGED)
                _check_file(os.fstat(stream.fileno()), expected)
            yield data
            _check_file(os.stat(target, dir_fd=fd, follow_symlinks=False), expected)
        except OSError:
            raise WorkspaceError(_UNAVAILABLE) from None

    def catalog(self, offset, limit):
        """Hash only this page. Decode and verify the actual format at placement time."""
        if type(offset) is not int or offset < 0 or type(limit) is not int or limit < 1:
            raise WorkspaceError("Use a nonnegative offset and a positive limit.")
        entries, candidates, page = [], {}, {}
        with self._folder() as fd:
            with os.scandir(fd if fd is not None else self.root) as names:
                for entry in names:
                    if not _allowed(entry.name):
                        continue
                    try:
                        info = entry.stat(follow_symlinks=False)
                    except OSError:
                        continue
                    if _eligible(info):
                        candidates[entry.name] = _identity(info)
            for name in sorted(candidates)[offset:offset + limit]:
                with self._source(fd, name, candidates[name]) as data:
                    revision = sha256(data).hexdigest()
                    entries.append({"image_id": name, "revision": revision, "bytes": len(data)})
                    page[name] = revision, candidates[name]
        self._listed.update(page)
        return {"entries": entries, "offset": offset, "total": len(candidates),
                "next_offset": offset + limit if offset + limit < len(candidates) else None}

    def load(self, image_id, revision):
        if not _allowed(image_id):
            raise WorkspaceError(_UNAVAILABLE)
        if not isinstance(revision, str) or not re.fullmatch(r"[a-f0-9]{64}", revision):
            raise WorkspaceError(_CHANGED)
        listed_revision, identity = self._listed.get(image_id, (None, None))
        with self._folder() as fd:
            with self._source(fd, image_id, identity if listed_revision == revision else None) as data:
                if sha256(data).hexdigest() != revision:
                    raise WorkspaceError(_CHANGED)
                return self._normalize(data, _FORMATS[image_id.rsplit(".", 1)[1].lower()])

    def _normalize(self, data, expected):
        try:
            with self._image.open(BytesIO(data), formats=(expected,)) as original:
                if original.format != expected or original.width * original.height > 20_000_000:
                    raise WorkspaceError("Use an image of at most 20 megapixels in the declared format.")
                if getattr(original, "is_animated", False) or getattr(original, "n_frames", 1) != 1:
                    raise WorkspaceError("Use a still image without animation.")
                alpha = "A" in original.getbands() or "transparency" in original.info
                original.load()
                original.thumbnail((2048, 2048), self._image.Resampling.LANCZOS)
                image = self._ops.exif_transpose(original).convert("RGBA" if alpha else "RGB")
            # Encoders can inherit EXIF, color profiles and text directly from info.
            image.info.clear()
            while True:
                output = BytesIO()
                if alpha:
                    image.save(output, "PNG")
                else:
                    image.save(output, "JPEG", quality=90, optimize=True)
                payload = output.getvalue()
                if len(payload) <= _MAX_OUTPUT:
                    break
                edge = max(image.size) * 3 // 4
                image.thumbnail((edge, edge), self._image.Resampling.LANCZOS)
            mime = "image/png" if alpha else "image/jpeg"
            return {"src": f"data:{mime};base64," + b64encode(payload).decode("ascii"),
                    "width": image.width, "height": image.height}
        except WorkspaceError:
            raise
        except Exception:
            # Decoders have many different error types. Never forward their raw messages.
            raise WorkspaceError("Use a valid still JPEG, PNG or WebP that matches its extension.") from None
