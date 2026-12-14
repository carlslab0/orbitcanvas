"""One private directory of Orbit files. No directory paths cross the MCP boundary."""
from contextlib import contextmanager
from dataclasses import dataclass
from hashlib import sha256
import json
import math
import os
from pathlib import Path
import re
import stat
import tempfile

from collab import APIError, audience_deck


SUFFIX = ".orbit.json"
NAME = r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}"
MAX_BYTES = 25 * 1024**2
MAX_EXPORT = 100 * 1024**2
WINDOWS_DEVICES = re.compile(r"CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9]", re.I)


class WorkspaceError(ValueError):
    """Message safe to show to a client. Never include a path or a raw exception."""


def check_name(value: str) -> str:
    if not isinstance(value, str) or not re.fullmatch(NAME, value) or WINDOWS_DEVICES.fullmatch(value):
        raise WorkspaceError("Use a deck ID of 1–64 letters, digits, hyphens or underscores, "
                             "starting with a letter or digit. Omit the .orbit.json extension.")
    return value


def _unique_pairs(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise WorkspaceError("Duplicate JSON fields. Open and re-export the file in Orbit.")
    return result


def _check_json(obj, depth=0):
    if depth > 40:
        raise WorkspaceError("JSON too deeply nested.")
    if isinstance(obj, dict):
        for key, value in obj.items():
            key.encode()
            _check_json(value, depth + 1)
    elif isinstance(obj, list):
        for value in obj:
            _check_json(value, depth + 1)
    elif isinstance(obj, str):
        obj.encode()
    elif type(obj) in (float, int) and not math.isfinite(obj):
        raise WorkspaceError("Invalid numeric value.")


def validate(deck):
    """Use the same structural checks as the browser's sharing service."""
    try:
        _check_json(deck)
        if not isinstance(deck, dict) or type(deck.get("version")) is not int or deck['version'] not in (7, 8):
            raise WorkspaceError("Expected deck version 7 or 8. Open older files in Orbit and export again.")
        if not isinstance(deck.get("title"), str):
            raise WorkspaceError("A deck must have a title.")
        audience_deck(deck)
        for frame in deck["frames"]:
            for rect in [frame, *frame.get("items", [])]:
                if type(rect.get("rotation", 0)) not in (int, float):
                    raise WorkspaceError("Invalid rotation. Re-export from Orbit.")
                if not all(type(rect.get(k)) in (int, float) for k in "xywh") or min(rect['w'], rect['h']) <= 0:
                    raise WorkspaceError("Invalid frame or object geometry. Re-export from Orbit.")
    except (APIError, AttributeError, KeyError, TypeError, UnicodeError, RecursionError, OverflowError):
        raise WorkspaceError("Malformed Orbit deck. Check the file in the editor.") from None


def encode(deck) -> bytes:
    validate(deck)
    data = json.dumps(deck, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode() + b"\n"
    if len(data) > MAX_BYTES:
        raise WorkspaceError("This edit exceeds Orbit's 25 MiB import limit.")
    return data


@dataclass(frozen=True)
class Snapshot:
    name: str
    revision: str
    deck: dict


def _file_ok(info):
    return stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and not (
        getattr(info, 'st_file_attributes', 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
    )


def _read(path):
    try:
        info = path.lstat()
        # A concurrent atomic replace can detach the old inode while lstat
        # is collecting it. Never treat a detached file as an ordinary deck.
        if stat.S_ISREG(info.st_mode) and info.st_nlink == 0:
            raise WorkspaceError("Revision conflict. The deck was replaced. Read it again.")
        if not _file_ok(info):
            raise WorkspaceError("Only ordinary files without links are supported.")
        flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
        with os.fdopen(os.open(path, flags), 'rb') as stream:
            opened = os.fstat(stream.fileno())
            if not _file_ok(opened) or not os.path.samestat(info, opened):
                raise WorkspaceError("Revision conflict. The file changed while opening. Read the deck again.")
            data = stream.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise WorkspaceError("This deck exceeds 25 MiB.")
        return data
    except FileNotFoundError:
        raise WorkspaceError("Deck not found. Use list_decks to choose a deck ID.") from None
    except OSError:
        raise WorkspaceError("Cannot read that file in the workspace.") from None


class Workspace:
    def __init__(self, path, *, writable=False, render=False):
        self.root = Path(path).resolve(strict=True)
        if not self.root.is_dir() or self.root == self.root.parent:
            raise WorkspaceError("Choose a dedicated workspace directory.")
        self.identity = self.root.stat()
        self.writable = writable
        self.render = render

    def _check(self):
        try:
            if not os.path.samestat(self.root.lstat(), self.identity):
                raise WorkspaceError("Workspace was replaced. Restart the server.")
        except OSError:
            raise WorkspaceError("Workspace unavailable. Restart the server.") from None

    def names(self):
        self._check()
        try:
            result = []
            with os.scandir(self.root) as entries:
                for entry in entries:
                    if not entry.name.endswith(SUFFIX):
                        continue
                    try:
                        name = check_name(entry.name[:-len(SUFFIX)])
                        if _file_ok(entry.stat(follow_symlinks=False)):
                            result.append(name)
                    except (WorkspaceError, FileNotFoundError):
                        continue
            return sorted(result)
        except OSError:
            raise WorkspaceError("Cannot list this workspace.") from None

    def load(self, name):
        self._check()
        data = _read(self.root / (check_name(name) + SUFFIX))
        try:
            deck = json.loads(data.decode('utf-8-sig'), object_pairs_hook=_unique_pairs)
        except (ValueError, RecursionError, OverflowError):
            raise WorkspaceError("Malformed UTF-8 JSON. Check the file in Orbit.") from None
        validate(deck)
        return Snapshot(name, sha256(data).hexdigest(), deck)

    @contextmanager
    def _lock(self):
        # Serialize cooperating writers across separate stdio and HTTP processes.
        # An advisory file lock is released by the OS even if a process crashes.
        self._check()
        path = self.root / '.orbit-mcp.lock'
        try:
            if path.is_symlink() or (path.exists() and not _file_ok(path.lstat())):
                raise WorkspaceError("Invalid workspace lock.")
            fd = os.open(path, os.O_CREAT | os.O_RDWR | getattr(os, 'O_NOFOLLOW', 0), 0o600)
            with os.fdopen(fd, 'r+b') as lock:
                if not _file_ok(os.fstat(fd)):
                    raise WorkspaceError("Invalid workspace lock.")
                if os.name == 'nt':
                    import msvcrt
                    msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
                else:
                    import fcntl
                    fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
                yield
        except BlockingIOError:
            raise WorkspaceError("Another Orbit writer is busy. Retry.") from None
        except FileExistsError:
            raise WorkspaceError("File already exists. Choose a new ID.") from None
        except OSError:
            raise WorkspaceError("Cannot save in the workspace. Check permissions and available space.") from None

    def _publish(self, filename, data, expected=None):
        with self._lock():
            path = self.root / filename
            out = tempfile.NamedTemporaryFile(dir=self.root, prefix='.orbit-', delete=False)
            temp = Path(out.name)
            try:
                with out as stream:
                    stream.write(data)
                    stream.flush()
                    os.fsync(stream.fileno())
                if expected is None:
                    # No replacing an existing file, even if an external editor just created one.
                    os.link(temp, path)
                else:
                    if sha256(_read(path)).hexdigest() != expected:
                        raise WorkspaceError("Revision conflict. Read the deck again before editing.")
                    os.replace(temp, path)
            finally:
                temp.unlink(missing_ok=True)

    def save(self, name, deck, *, expected=None):
        if not self.writable:
            raise WorkspaceError("This workspace is read-only.")
        check_name(name)
        data = encode(deck)
        self._publish(name + SUFFIX, data, expected)
        return Snapshot(name, sha256(data).hexdigest(), deck)

    def export(self, name, extension, data):
        if not self.writable or not self.render:
            raise WorkspaceError("Export requires rendering and write access.")
        if extension not in ("html", "pdf", "pptx", "png", "webm") or not 0 < len(data) <= MAX_EXPORT:
            raise WorkspaceError("Unsupported export or output over 100 MiB.")
        filename = check_name(name) + "." + extension
        self._publish(filename, data)
        return filename
