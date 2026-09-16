from fnmatch import fnmatchcase
from typing import Any

from docuflow.schemas.contracts import ClassificationRule


def classify(text: str, filename: str, mime: str, metadata: dict[str, Any],
             rules: list[ClassificationRule]) -> dict[str, Any]:
    content = text.casefold()
    candidates: list[dict[str, Any]] = []
    for index, rule in enumerate(rules):
        required = [word for word in rule.required_keywords if word.casefold() in content]
        optional = [word for word in rule.optional_keywords if word.casefold() in content]
        if len(required) != len(rule.required_keywords):
            continue
        if any(word.casefold() in content for word in rule.excluded_keywords):
            continue
        if rule.filename_pattern and not fnmatchcase(filename.casefold(), rule.filename_pattern.casefold()):
            continue
        if rule.mime_type and rule.mime_type != mime:
            continue
        if any(metadata.get(key) != value for key, value in rule.metadata.items()):
            continue
        keyword_total = len(rule.required_keywords) + len(rule.optional_keywords)
        score = (len(required) + len(optional)) / keyword_total if keyword_total else 1.0
        if score >= rule.minimum_score:
            candidates.append({"class": rule.label, "score": round(score, 4), "rule_index": index,
                               "matched_keywords": required + optional})
    candidates.sort(key=lambda candidate: (-candidate["score"], candidate["rule_index"]))
    return {"selected_class": candidates[0]["class"] if candidates else "Unclassified",
            "match_score": candidates[0]["score"] if candidates else 0,
            "matched_rules": [candidate["rule_index"] for candidate in candidates
                              if candidate["class"] == candidates[0]["class"]] if candidates else [],
            "alternative_candidates": candidates[1:]}
