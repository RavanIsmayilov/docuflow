import zlib
from pathlib import Path
from typing import Any

from pypdf import PdfReader, filters

from docuflow.common.errors import AppError, ExtractionLimit
from docuflow.config.settings import Settings


class PageBudget:
    def __init__(self, maximum: int) -> None:
        self.maximum = maximum
        self.used = 0

    def consume(self, size: int) -> None:
        self.used += size
        if self.used > self.maximum:
            raise ExtractionLimit("PDF page exceeds its cumulative decompressed-byte budget.")

    def flate(self, data: bytes) -> bytes:
        remaining = self.maximum - self.used
        decoder = zlib.decompressobj()
        output = decoder.decompress(data, remaining + 1)
        if len(output) > remaining or decoder.unconsumed_tail:
            raise ExtractionLimit("PDF page exceeds its cumulative decompressed-byte budget.")
        output += decoder.flush(max(1, remaining - len(output) + 1))
        self.consume(len(output))
        if not decoder.eof:
            raise AppError("malformed_pdf", "PDF contains a truncated compressed stream.", 422)
        return output

    def lzw(self, data: bytes, decode_parms: Any = None, **kwargs: Any) -> bytes:
        early = int((decode_parms or {}).get("/EarlyChange", 1))
        if early not in {0, 1}:
            raise AppError("unsupported_pdf_filter", "Unsupported LZW parameters.", 422)
        table = {i: bytes([i]) for i in range(256)}
        width, next_code, bit = 9, 258, 0
        previous = b""
        output = bytearray()
        while bit + width <= len(data) * 8:
            code = 0
            for position in range(bit, bit + width):
                code = (code << 1) | ((data[position // 8] >> (7 - position % 8)) & 1)
            bit += width
            if code == 257:
                return bytes(output)
            if code == 256:
                table = {i: bytes([i]) for i in range(256)}
                width, next_code, previous = 9, 258, b""
                continue
            entry = table.get(code)
            if entry is None:
                if code != next_code or not previous:
                    raise AppError("malformed_pdf", "Invalid PDF LZW stream.", 422)
                entry = previous + previous[:1]
            self.consume(len(entry))
            output.extend(entry)
            if previous and next_code < 4096:
                table[next_code] = previous + entry[:1]
                next_code += 1
                if width < 12 and next_code + early == 1 << width:
                    width += 1
            previous = entry
        raise AppError("malformed_pdf", "Truncated PDF LZW stream.", 422)


def extract_pdf(path: Path, settings: Settings) -> dict[str, Any]:
    budget = PageBudget(settings.pdf_page_bytes)
    original_flate = filters.decompress
    original_lzw = filters.LZWDecode.decode
    original_decode = filters.decode_stream_data

    def bounded_stream(stream: Any) -> bytes:
        filter_list = stream.get("/Filter", [])
        if not isinstance(filter_list, list):
            filter_list = [filter_list]
        allowed = {"/FlateDecode", "/Fl", "/LZWDecode", "/LZW", "/ASCIIHexDecode", "/AHx", "/ASCII85Decode", "/A85"}
        if any(str(item) not in allowed for item in filter_list):
            raise AppError("unsupported_pdf_filter", "PDF text uses an unsupported stream filter.", 422)
        result = original_decode(stream)
        if not any(str(item) in {"/FlateDecode", "/Fl", "/LZWDecode", "/LZW"} for item in filter_list):
            budget.consume(len(result))
        return result

    filters.decompress = budget.flate
    filters.LZWDecode.decode = staticmethod(budget.lzw)
    filters.decode_stream_data = bounded_stream
    try:
        reader = PdfReader(path, strict=True)
        encrypted = reader.is_encrypted
        if encrypted and not reader.decrypt(""):
            raise AppError("password_protected_pdf", "Password-protected PDFs are unsupported.", 422)
        if len(reader.pages) > settings.max_pdf_pages:
            raise ExtractionLimit("PDF exceeds the page limit.")
        chunks: list[str] = []
        size = 0
        page_errors: list[dict[str, Any]] = []
        for number, page in enumerate(reader.pages, 1):
            budget.used = 0
            try:
                text = page.extract_text() or ""
                size += len(text)
                if size > settings.max_text_chars:
                    raise ExtractionLimit("PDF exceeds the extracted-text limit.")
                chunks.append(text)
            except ExtractionLimit as exc:
                page_errors.append({"page": number, "code": exc.code, "message": exc.message})
                chunks.append("")
        return {"text": "\n".join(chunks)[:settings.max_text_chars],
                "metadata": {"properties": {str(k): str(v)[:2000] for k, v in (reader.metadata or {}).items()},
                             "encrypted": encrypted, "page_count": len(reader.pages),
                             "page_errors": page_errors}, "page_count": len(reader.pages)}
    finally:
        filters.decompress = original_flate
        filters.LZWDecode.decode = original_lzw
        filters.decode_stream_data = original_decode
