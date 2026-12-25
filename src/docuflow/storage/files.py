import asyncio
import hashlib
import os
import re
import shutil
import unicodedata
from dataclasses import dataclass
from pathlib import Path
from tempfile import NamedTemporaryFile

from starlette.datastructures import UploadFile

from docuflow.common.errors import AppError
from docuflow.config.settings import Settings


CHUNK_BYTES = 1024 * 1024
MAX_FILENAME_CHARS = 255
MAX_SUFFIX_CHARS = 16


@dataclass(frozen=True, slots=True)
class StagedFile:
    path: Path
    sha256: str
    size: int
    filename: str
    declared_mime: str | None


def safe_filename(value: str | None) -> str:
    basename = unicodedata.normalize("NFC", value or "").replace("\\", "/").rsplit("/", 1)[-1]
    printable = "".join(char for char in basename if char.isprintable()).strip()
    if printable in {"", ".", ".."}:
        return "document"
    if len(printable) <= MAX_FILENAME_CHARS:
        return printable
    suffix = Path(printable).suffix[:MAX_SUFFIX_CHARS]
    return printable[:MAX_FILENAME_CHARS - len(suffix)] + suffix


class FileStorage:
    def __init__(self, settings: Settings) -> None:
        self.root = settings.storage_root
        self.temporary = settings.temporary_directory
        self.max_file_bytes = settings.max_file_bytes

    def location(self, digest: str) -> str:
        if not re.fullmatch(r"[a-f0-9]{64}", digest):
            raise AppError("invalid_storage_key", "Storage key is invalid.", 500)
        return f"{digest[:2]}/{digest[2:4]}/{digest}"

    def path(self, digest: str) -> Path:
        return self.root / self.location(digest)

    async def stage(self, upload: UploadFile) -> StagedFile:
        filename = safe_filename(upload.filename)
        digest = hashlib.sha256()
        size = 0
        with NamedTemporaryFile(dir=self.temporary, prefix="upload-", delete=False) as target:
            path = Path(target.name)
            try:
                while chunk := await upload.read(CHUNK_BYTES):
                    size += len(chunk)
                    if size > self.max_file_bytes:
                        raise AppError("file_too_large", "File exceeds the upload size limit.", 413)
                    digest.update(chunk)
                    await asyncio.to_thread(target.write, chunk)
                if not size:
                    raise AppError("empty_file", "Uploaded file is empty.", 422)
            except BaseException:
                path.unlink(missing_ok=True)
                raise
        return StagedFile(path, digest.hexdigest(), size, filename, upload.content_type)

    def install(self, staged: StagedFile) -> None:
        destination = self.path(staged.sha256)
        if destination.is_file():
            return
        destination.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        with NamedTemporaryFile(dir=destination.parent, prefix=".install-", delete=False) as target:
            temporary = Path(target.name)
            try:
                with staged.path.open("rb") as source:
                    shutil.copyfileobj(source, target, CHUNK_BYTES)
                target.flush()
                os.fsync(target.fileno())
                temporary.replace(destination)
            except BaseException:
                temporary.unlink(missing_ok=True)
                raise
