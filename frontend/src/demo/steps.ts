import type { ClassificationRule, PipelineStep, StepResult } from "@/api/types";
import type { DemoVersion } from "./db";

type StepData = StepResult["data"];

const PATTERNS = {
  email_detection: /\b[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}\b/g,
  phone_detection: /(?<!\w)\+?\d[\d ()-]{6,24}\d(?!\w)/g,
  date_detection: /\b(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})\b/g,
  monetary_detection: /(?:[$€£]\s?\d(?:[\d,.]{0,24}\d)?|\b\d[\d,.]{0,24}\s?(?:USD|EUR|GBP|AZN)\b)/g,
} as const;

const LEXICONS: Record<string, string[]> = {
  en: ["the", "and", "of", "for", "with", "this", "is"],
  es: ["el", "la", "los", "para", "una", "con", "del"],
  fr: ["le", "les", "une", "pour", "avec", "des", "est"],
  de: ["der", "die", "das", "und", "für", "mit", "ist"],
  az: ["və", "üçün", "ilə", "bu", "olan", "bir", "sənəd"],
};

const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? [];

const matches = (text: string, pattern: RegExp): StepData => ({ matches: [...new Set(text.match(pattern) ?? [])].sort() });

function detectLanguage(text: string) {
  const found = new Set(words(text));
  const ranked = Object.entries(LEXICONS)
    .map(([language, terms]) => ({ language, score: terms.filter((term) => found.has(term)).length }))
    .sort((left, right) => right.score - left.score);
  const [first, second] = ranked;
  return first && second && first.score >= 2 && first.score > second.score ? first.language : null;
}

function countKeywords(text: string, limit = 20) {
  const counts = new Map<string, number>();
  for (const word of words(text)) {
    if (/^\p{L}{3,}$/u.test(word)) counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return [...counts]
    .sort((left, right) => right[1] - left[1])
    .slice(0, limit)
    .map(([word, count]) => ({ word, count }));
}

function classify(text: string, rules: ClassificationRule[]) {
  const content = text.toLowerCase();
  const contained = (keywords: string[]) => keywords.filter((word) => content.includes(word.toLowerCase())).length;
  const candidates = rules
    .filter(({ required_keywords }) => contained(required_keywords) === required_keywords.length)
    .map(({ label, required_keywords, optional_keywords, minimum_score }) => {
      const total = required_keywords.length + optional_keywords.length;
      const score = total ? (required_keywords.length + contained(optional_keywords)) / total : 1;
      return { label, score, minimum_score };
    })
    .filter(({ score, minimum_score }) => score >= minimum_score)
    .sort((left, right) => right.score - left.score);
  return candidates[0]?.label ?? "Unclassified";
}

export function runStep({ kind, config }: PipelineStep, version: DemoVersion): StepData {
  const { text } = version;
  switch (kind) {
    case "email_detection":
    case "phone_detection":
    case "date_detection":
    case "monetary_detection":
      return matches(text, PATTERNS[kind]);
    case "regex_extraction":
      return matches(text, new RegExp(config.pattern ?? "", "gi"));
    case "language_detection":
      version.language = detectLanguage(text);
      return { language: version.language };
    case "keyword_extraction":
      return { keywords: countKeywords(text, config.keyword_count) };
    case "classification":
      return { selected_class: classify(text, config.rules ?? []) };
    case "text_extraction":
      version.character_count = text.length;
      return { characters: text.length };
    default:
      return {};
  }
}
