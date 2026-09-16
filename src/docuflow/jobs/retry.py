import random

from docuflow.config.settings import Settings


def retry_delay(attempt: int, settings: Settings) -> float:
    ceiling = min(settings.retry_max_seconds, settings.retry_base_seconds * 2 ** min(attempt - 1, 20))
    return ceiling / 2 + random.SystemRandom().uniform(0, ceiling / 2)
