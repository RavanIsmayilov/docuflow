import csv
import io
import json
from pathlib import Path
from typing import Any, BinaryIO

from docx import Document as DocxDocument
from openpyxl import load_workbook

from docuflow.common.errors import ExtractionLimit
from docuflow.config.settings import Settings
from docuflow.extractors.archive import validate_archive
from docuflow.extractors.pdf import extract_pdf
from docuflow.uploads.validation import decode_text


class TextBuilder:
    def __init__(self, maximum: int) -> None:
        self.maximum = maximum
        self.size = 0
        self.chunks: list[str] = []

    def append(self, value: str) -> None:
        self.size += len(value) + 1
        if self.size > self.maximum:
            raise ExtractionLimit("Document exceeds the extracted-text limit.")
        self.chunks.append(value)

    def text(self) -> str:
        return "\n".join(self.chunks)


def extract_docx(path: Path, settings: Settings) -> dict[str, Any]:
    validate_archive(path, "docx", settings)
    document = DocxDocument(str(path))
    text = TextBuilder(settings.max_text_chars)
    for paragraph in document.paragraphs:
        text.append(paragraph.text)
    cells = 0
    for table in document.tables:
        for row in table.rows:
            cells += len(row.cells)
            if cells > settings.max_cells:
                raise ExtractionLimit("Document exceeds the table cell limit.")
            text.append("\t".join(cell.text for cell in row.cells))
    properties = document.core_properties
    return {"text": text.text(), "metadata": {
        name: str(getattr(properties, name) or "")[:2000]
        for name in ("title", "subject", "author", "keywords", "category", "created", "modified")}}


def read_workbook(stream: BinaryIO, settings: Settings) -> dict[str, Any]:
    workbook = load_workbook(stream, read_only=True, data_only=False, keep_links=False)
    text = TextBuilder(settings.max_text_chars)
    count = 0
    sheets: list[dict[str, Any]] = []
    try:
        for sheet in workbook:
            if (sheet.max_row or 0) * (sheet.max_column or 0) + count > settings.max_cells:
                raise ExtractionLimit("Workbook exceeds the spreadsheet cell limit.")
            sheets.append({"name": sheet.title, "rows": sheet.max_row, "columns": sheet.max_column})
            text.append(sheet.title)
            for row in sheet.iter_rows():
                count += len(row)
                if count > settings.max_cells:
                    raise ExtractionLimit("Workbook exceeds the spreadsheet cell limit.")
                text.append("\t".join(str(cell.value) if cell.value is not None else "" for cell in row))
        return {"text": text.text(), "sheet_count": len(sheets),
                "metadata": {"sheets": sheets, "cell_count": count,
                             "title": workbook.properties.title, "creator": workbook.properties.creator}}
    finally:
        workbook.close()


def extract_xlsx(path: Path, settings: Settings) -> dict[str, Any]:
    validate_archive(path, "xlsx", settings)
    with path.open("rb") as stream:
        return read_workbook(stream, settings)


def extract_structured(path: Path, extension: str, settings: Settings) -> dict[str, Any]:
    content = decode_text(path.read_bytes())
    text = TextBuilder(settings.max_text_chars)
    if extension == "txt":
        text.append(content.replace("\r\n", "\n").replace("\r", "\n"))
        return {"text": text.text(), "metadata": {"encoding": "unicode"}}
    if extension == "csv":
        reader = csv.reader(io.StringIO(content), strict=True)
        fields = next(reader, [])
        text.append("\t".join(fields))
        count = 0
        for row in reader:
            count += 1
            if count > settings.max_records:
                raise ExtractionLimit("CSV exceeds the record limit.")
            text.append("\t".join(row))
        return {"text": text.text(), "metadata": {"record_count": count, "fields": fields,
                                                   "schema": {name: "string" for name in fields}}}
    value = json.loads(content)
    records = value if isinstance(value, list) else [value]
    if len(records) > settings.max_records:
        raise ExtractionLimit("JSON exceeds the record limit.")
    fields_set: set[str] = set()
    schema: dict[str, set[str]] = {}
    visited = 0
    stack = [value]
    while stack:
        item = stack.pop()
        visited += 1
        if visited > settings.max_cells:
            raise ExtractionLimit("JSON exceeds the nested-value limit.")
        if isinstance(item, dict):
            stack.extend(item.values())
        elif isinstance(item, list):
            stack.extend(item)
    for record in records:
        if isinstance(record, dict):
            fields_set.update(record)
            for key, item in record.items():
                schema.setdefault(key, set()).add(type(item).__name__)
        text.append(json.dumps(record, ensure_ascii=False))
    return {"text": text.text(), "metadata": {"record_count": len(records), "fields": sorted(fields_set),
                                               "schema": {key: sorted(types) for key, types in schema.items()}}}


def extract(path: Path, extension: str, settings: Settings) -> dict[str, Any]:
    match extension:
        case "pdf":
            return extract_pdf(path, settings)
        case "docx":
            return extract_docx(path, settings)
        case "xlsx":
            return extract_xlsx(path, settings)
        case _:
            return extract_structured(path, extension, settings)
