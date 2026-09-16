import re
import unicodedata
from collections import Counter
from typing import Any

from docuflow.config.settings import Settings
from docuflow.domain.types import StepKind
from docuflow.pipelines.classification import classify
from docuflow.schemas.contracts import StepInput


PATTERNS = {
    StepKind.EMAILS: r"\b[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}\b",
    StepKind.PHONES: r"(?<!\w)\+?\d[\d ()-]{6,24}\d(?!\w)",
    StepKind.DATES: r"\b(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})\b",
    StepKind.MONEY: r"(?:[$€£]\s?\d[\d,.]{0,24}|\b\d[\d,.]{0,24}\s?(?:USD|EUR|GBP|AZN)\b)",
}


def detect_language(text: str) -> str | None:
    words = set(re.findall(r"\b\w+\b", text.casefold()[:20000]))
    lexicons = {"en": {"the", "and", "of", "for", "with", "this", "is"},
                "es": {"el", "la", "los", "para", "una", "con", "del"},
                "fr": {"le", "les", "une", "pour", "avec", "des", "est"},
                "de": {"der", "die", "das", "und", "für", "mit", "ist"},
                "az": {"və", "üçün", "ilə", "bu", "olan", "bir", "sənəd"}}
    ranked = sorted(((len(words & terms), language) for language, terms in lexicons.items()), reverse=True)
    return ranked[0][1] if ranked[0][0] >= 2 and ranked[0][0] > ranked[1][0] else None


def run_text_step(step: StepInput, text: str, context: dict[str, Any], filename: str,
                  mime: str, settings: Settings) -> tuple[dict[str, Any], str | None]:
    text = text[:settings.max_text_chars]
    config = step.config
    match step.kind:
        case StepKind.NORMALIZE:
            value = unicodedata.normalize("NFKC", text).replace("\r\n", "\n").replace("\r", "\n")
            if config.lowercase:
                value = value.lower()
            return {"characters": len(value)}, value[:settings.max_text_chars]
        case StepKind.WHITESPACE:
            value = "\n".join(re.sub(r"[\t ]+", " ", line).strip() for line in text.splitlines())
            value = re.sub(r"\n{3,}", "\n\n", value).strip()
            return {"characters": len(value)}, value
        case StepKind.LANGUAGE:
            return {"language": detect_language(text)}, None
        case StepKind.KEYWORDS:
            words = re.findall(r"\b[^\W\d_]{3,}\b", text.casefold())
            return {"keywords": [{"word": word, "count": count}
                                 for word, count in Counter(words).most_common(config.keyword_count)]}, None
        case StepKind.REGEX:
            pattern = re.compile(config.pattern or "", re.IGNORECASE if config.ignore_case else 0)
            values: list[str] = []
            for match in pattern.finditer(text[:settings.max_text_chars]):
                values.append(match.group(0)[:1000])
                if len(values) >= config.max_matches:
                    break
            return {"matches": values}, None
        case StepKind.CLASSIFY:
            return classify(text, filename, mime, context.get("metadata", {}), config.rules), None
        case StepKind.SENSITIVE:
            return {"counts": {kind.value: sum(1 for _ in re.finditer(pattern, text))
                               for kind, pattern in PATTERNS.items()}}, None
        case StepKind.JSON:
            return {"metadata": context.get("metadata", {}), "language": context.get("language"),
                    "classification": context.get("classification"),
                    "entities": context.get("entities", {}), "text_ref": context.get("text_ref")}, None
        case _:
            pattern = PATTERNS[step.kind]
            matches: list[str] = []
            for match in re.finditer(pattern, text):
                matches.append(match.group(0))
                if len(matches) >= config.max_matches:
                    break
            return {"matches": sorted(set(matches))}, None
