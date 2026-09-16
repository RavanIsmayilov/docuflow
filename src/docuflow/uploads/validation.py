import csv
import io
import json
from pathlib import Path

import magic
from pypdf import PdfReader

from docuflow.common.errors import AppError
from docuflow.config.settings import Settings
from docuflow.extractors.archive import validate_archive
from docuflow.storage.files import StagedFile


MIMES = {
    "pdf": "application/pdf",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "txt": "text/plain", "csv": "text/csv", "json": "application/json",
}


def decode_text(raw: bytes) -> str:
    try:
        if raw.startswith((b"\xff\xfe", b"\xfe\xff")):
            result = raw.decode("utf-16")
        else:
            result = raw.decode("utf-8-sig")
    except UnicodeError as exc:
        raise AppError("unsupported_encoding", "Use UTF-8 or BOM-marked UTF-16 text.", 422) from exc
    if "\x00" in result or any(ord(c) < 32 and c not in "\n\r\t\f" for c in result):
        raise AppError("binary_text", "Text document contains unsupported control bytes.", 422)
    return result


def validate_file(staged: StagedFile, settings: Settings) -> tuple[str, str]:
    extension = Path(staged.filename).suffix.lower().lstrip(".")
    if extension not in settings.allowed_formats:
        raise AppError("unsupported_format", "File extension is unsupported.", 415)
    detected = magic.from_file(str(staged.path), mime=True)
    try:
        if extension in {"docx", "xlsx"}:
            if detected not in {MIMES[extension], "application/zip", "application/octet-stream"}:
                raise AppError("mime_mismatch", "File content does not match its extension.", 415)
            validate_archive(staged.path, extension, settings)
        elif extension == "pdf":
            if detected != MIMES[extension]:
                raise AppError("mime_mismatch", "Expected PDF content.", 415)
            reader = PdfReader(staged.path, strict=True)
            if reader.is_encrypted and not reader.decrypt(""):
                raise AppError("password_protected_pdf", "Password-protected PDF documents are unsupported.", 422)
        else:
            if not (detected.startswith("text/") or detected in {"application/json", "application/csv", "application/octet-stream"}):
                raise AppError("mime_mismatch", "Expected textual document content.", 415)
            content = decode_text(staged.path.read_bytes())
            if extension == "json":
                json.loads(content, parse_constant=lambda value: (_ for _ in ()).throw(ValueError(value)))
            elif extension == "csv":
                rows = csv.reader(io.StringIO(content), strict=True)
                width: int | None = None
                for row in rows:
                    if width is None:
                        width = len(row)
                    elif row and len(row) != width:
                        raise AppError("malformed_csv", "CSV rows have inconsistent field counts.", 422)
    except AppError:
        raise
    except Exception as exc:
        raise AppError("malformed_document", "Document structure is invalid or unsupported.", 422) from exc
    return extension, MIMES[extension]
