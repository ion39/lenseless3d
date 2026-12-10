"""Read members of a large remote .zip over HTTP range requests, without downloading the archive.

    from remote_zip import open_remote_zip
    z = open_remote_zip(url); z.namelist(); z.read("Replica/room0/traj.txt")
"""

import io
import urllib.request
import zipfile


class HTTPRangeFile(io.RawIOBase):
    """Seekable read-only file over HTTP Range requests (with a small read-ahead cache)."""

    def __init__(self, url, block=1 << 20):
        self.url, self.pos, self.block = url, 0, block
        req = urllib.request.Request(url, method="HEAD")
        with urllib.request.urlopen(req, timeout=60) as r:
            self.size = int(r.headers["Content-Length"])
        self._cache_start, self._cache = -1, b""

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, off, whence=0):
        self.pos = {0: off, 1: self.pos + off, 2: self.size + off}[whence]
        return self.pos

    def _fetch(self, start, end):
        req = urllib.request.Request(self.url, headers={"Range": f"bytes={start}-{end - 1}"})
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.read()

    def readinto(self, b):
        n = min(len(b), self.size - self.pos)
        if n <= 0:
            return 0
        cs, ce = self._cache_start, self._cache_start + len(self._cache)
        if not (cs <= self.pos and self.pos + n <= ce):
            start = self.pos
            self._cache = self._fetch(start, min(self.size, start + max(n, self.block)))
            self._cache_start = start
        off = self.pos - self._cache_start
        b[:n] = self._cache[off:off + n]
        self.pos += n
        return n


def open_remote_zip(url):
    return zipfile.ZipFile(io.BufferedReader(HTTPRangeFile(url), buffer_size=1 << 16))
