from pathlib import Path, PurePosixPath
from zipfile import BadZipFile, ZipFile

from docuflow.common.errors import AppError, ExtractionLimit
from docuflow.config.settings import Settings


def validate_archive(path: Path, extension: str, settings: Settings) -> None:
    try:
        with ZipFile(path) as archive:
            members = archive.infolist()
            if len(members) > settings.max_archive_members:
                raise ExtractionLimit("Archive contains too many members.")
            total = 0
            names: set[str] = set()
            for member in members:
                name = member.filename.replace("\\", "/")
                parts = PurePosixPath(name).parts
                if name.startswith("/") or ".." in parts or ":" in name or "\x00" in name:
                    raise AppError("unsafe_archive", "Archive member path is unsafe.", 422)
                if name in names or member.flag_bits & 1:
                    raise AppError("unsafe_archive", "Duplicate or encrypted archive members are unsupported.", 422)
                names.add(name)
                if (member.external_attr >> 16) & 0o170000 == 0o120000:
                    raise AppError("unsafe_archive", "Archive symbolic links are unsupported.", 422)
                total += member.file_size
                if total > settings.max_archive_bytes or member.file_size / max(member.compress_size, 1) > settings.max_compression_ratio:
                    raise ExtractionLimit("Archive exceeds decompression limits.")
                actual = 0
                with archive.open(member) as stream:
                    while chunk := stream.read(65536):
                        actual += len(chunk)
                        if actual > member.file_size or actual > settings.max_archive_bytes:
                            raise ExtractionLimit("Archive member exceeds its declared size.")
            required = "word/document.xml" if extension == "docx" else "xl/workbook.xml"
            if required not in names or "[Content_Types].xml" not in names:
                raise AppError("invalid_archive", "Document archive structure is invalid.", 422)
            if any("vbaproject" in name.lower() or name.lower().endswith(".bin") for name in names):
                raise AppError("active_content", "Macro or binary embedded content is unsupported.", 422)
    except (BadZipFile, RuntimeError, OSError, ValueError) as exc:
        raise AppError("malformed_archive", "Document archive could not be read.", 422) from exc
