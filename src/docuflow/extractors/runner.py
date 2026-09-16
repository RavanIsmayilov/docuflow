import hashlib
import json
import sys
from pathlib import Path
from typing import Any

from docuflow.common.errors import AppError
from docuflow.config.settings import Settings
from docuflow.extractors.registry import extract
from docuflow.pipelines.steps import run_text_step
from docuflow.schemas.contracts import StepInput
from docuflow.storage.files import StagedFile
from docuflow.uploads.validation import validate_file


def main() -> None:
    payload: dict[str, Any] = json.load(sys.stdin)
    settings = Settings()
    try:
        if payload["mode"] == "step":
            data, text = run_text_step(StepInput.model_validate(payload["step"]), payload["text"],
                                      payload["context"], payload["filename"], payload["mime"], settings)
            result = {"data": data, "text": text}
        else:
            path = Path(payload["path"]).resolve()
            if not path.is_relative_to(settings.storage_root):
                raise AppError("invalid_storage_path", "Extraction path is outside storage.", 500)
            if payload["mode"] == "validate":
                with path.open("rb") as stream:
                    digest = hashlib.file_digest(stream, "sha256").hexdigest()
                if digest != payload["sha256"] or path.stat().st_size != payload["size"]:
                    raise AppError("storage_integrity", "Document checksum verification failed.", 422)
                extension, mime = validate_file(StagedFile(path, digest, payload["size"], payload["filename"], None), settings)
                result = {"valid": True, "extension": extension, "mime": mime}
            else:
                result = extract(path, payload["extension"], settings)
        response = {"result": result}
    except AppError as exc:
        response = {"error": {"code": exc.code, "message": exc.message}}
    except Exception:
        response = {"error": {"code": "extraction_failed", "message": "Document extraction failed safely."}}
    json.dump(response, sys.stdout, ensure_ascii=True)


if __name__ == "__main__":
    main()
