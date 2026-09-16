import re
from re import _constants, _parser
from typing import Any

from docuflow.common.errors import AppError
from docuflow.domain.types import StepKind
from docuflow.schemas.contracts import PipelineInput


def validate_pattern(pattern: str) -> None:
    try:
        parsed = _parser.parse(pattern, 0)
    except re.error as exc:
        raise AppError("invalid_regex", "Regular expression cannot be compiled.", 422) from exc
    repeat_ops = {_constants.MAX_REPEAT, _constants.MIN_REPEAT, _constants.POSSESSIVE_REPEAT}

    def walk(nodes: Any, repeated: bool = False) -> None:
        for operation, argument in nodes:
            if operation in repeat_ops:
                if repeated:
                    raise AppError("unsafe_regex", "Nested regular-expression quantifiers are not allowed.", 422)
                walk(argument[2], True)
            elif operation == _constants.SUBPATTERN:
                walk(argument[3], repeated)
            elif operation == _constants.BRANCH:
                if repeated:
                    raise AppError("unsafe_regex", "Alternation inside repetitions is not allowed.", 422)
                for branch in argument[1]:
                    walk(branch, repeated)
            elif operation in {_constants.ASSERT, _constants.ASSERT_NOT, _constants.GROUPREF,
                               _constants.GROUPREF_EXISTS}:
                raise AppError("unsafe_regex", "Lookarounds and backreferences are not allowed.", 422)
    walk(parsed)


def validate_pipeline(pipeline: PipelineInput) -> None:
    text_available = False
    text_steps = {StepKind.NORMALIZE, StepKind.WHITESPACE, StepKind.LANGUAGE, StepKind.KEYWORDS,
                  StepKind.EMAILS, StepKind.PHONES, StepKind.DATES, StepKind.MONEY, StepKind.REGEX,
                  StepKind.CLASSIFY, StepKind.SENSITIVE, StepKind.INDEX}
    for step in pipeline.steps:
        if step.kind in text_steps and not text_available:
            raise AppError("invalid_step_order", "Text extraction must precede text-processing steps.", 422)
        if step.kind == StepKind.TEXT:
            if step.optional:
                raise AppError("invalid_pipeline", "Text extraction cannot be optional.", 422)
            text_available = True
        if step.kind == StepKind.REGEX:
            if not step.config.pattern:
                raise AppError("missing_pattern", "Regex extraction requires a pattern.", 422)
            validate_pattern(step.config.pattern)
        if step.kind == StepKind.CLASSIFY:
            if not step.config.rules:
                raise AppError("missing_rules", "Classification requires at least one rule.", 422)
            for rule in step.config.rules:
                if any(not word or len(word) > 100 for word in
                       rule.required_keywords + rule.optional_keywords + rule.excluded_keywords):
                    raise AppError("invalid_rule", "Rule keywords must contain 1 to 100 characters.", 422)
