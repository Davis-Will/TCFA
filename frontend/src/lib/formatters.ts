/**
 * Authoritative Text & Domain Formatting Helpers for SPIP
 * Ensures clean Title Case for subjects, students, classes, and exams,
 * while preserving acronyms (CFI, TCFA, ICT, JSS, SSS, etc.) and
 * providing consistent uppercase heading styles across all views.
 */

const KNOWN_ACRONYMS = new Set([
  'CFI',
  'TCFA',
  'ICT',
  'STEM',
  'AI',
  'PE',
  'P.E.',
  'CRS',
  'IRS',
  'DIT',
  'JSS',
  'JSS1',
  'JSS2',
  'JSS3',
  'SSS',
  'SSS1',
  'SSS2',
  'SSS3',
  'SS',
  'SS1',
  'SS2',
  'SS3',
  'JS',
  'JS1',
  'JS2',
  'JS3',
  'KG',
  'KG1',
  'KG2',
  'NUR',
  'NUR1',
  'NUR2',
  'PRY',
  'PRY1',
  'PRY2',
  'PRY3',
  'PRY4',
  'PRY5',
  'PRY6',
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'ID',
  'PDF',
  'CSV',
  'API',
  'UI',
  'UX',
  'URL',
  'CBT',
  'LGA',
  'FCT',
]);

const MINOR_WORDS = new Set([
  'a',
  'an',
  'and',
  'as',
  'at',
  'but',
  'by',
  'for',
  'from',
  'in',
  'into',
  'nor',
  'of',
  'off',
  'on',
  'onto',
  'or',
  'over',
  'per',
  'the',
  'to',
  'up',
  'via',
  'with',
  '&',
]);

/**
 * Converts any arbitrary string (all-caps, all-lowercase, or messy casing)
 * into elegant, standard Title Case while respecting known acronyms and minor words.
 *
 * Example:
 *  "COMPUTER SCIENCE" -> "Computer Science"
 *  "basic science" -> "Basic Science"
 *  "introduction to computing and ict" -> "Introduction to Computing and ICT"
 *  "JSS 1 MATHEMATICS" -> "JSS 1 Mathematics"
 */
export function toTitleCase(str: string | null | undefined): string {
  if (!str || typeof str !== 'string') return '';
  const trimmed = str.trim();
  if (!trimmed) return '';

  // Split tokens by space, hyphens, brackets or slashes while keeping structure
  const tokens = trimmed.split(/(\s+|[-/()&])/);

  let wordCount = 0;
  return tokens
    .map((token) => {
      // If whitespace or delimiter, return untouched
      if (/^(\s+|[-/()&])$/.test(token)) {
        return token;
      }

      const upper = token.toUpperCase();
      if (KNOWN_ACRONYMS.has(upper)) {
        wordCount++;
        return upper;
      }

      // Check concatenated acronym + digits (e.g., JSS1 -> JSS 1, SS2 -> SS 2)
      const alphaDigitMatch = token.match(/^([a-zA-Z]+)(\d+)$/);
      if (alphaDigitMatch) {
        const prefixUpper = alphaDigitMatch[1].toUpperCase();
        if (KNOWN_ACRONYMS.has(prefixUpper)) {
          wordCount++;
          return `${prefixUpper} ${alphaDigitMatch[2]}`;
        }
      }

      const lower = token.toLowerCase();
      const isFirst = wordCount === 0;
      wordCount++;

      if (token.length === 1) {
        return token.toUpperCase();
      }

      if (!isFirst && MINOR_WORDS.has(lower)) {
        return lower;
      }

      // Standard Capitalization
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join('');
}

/**
 * Specifically format subject names with curriculum title casing
 */
export function formatSubjectName(name: string | null | undefined): string {
  return toTitleCase(name) || 'All Subjects';
}

/**
 * Specifically format student names with clean proper casing
 */
export function formatStudentName(name: string | null | undefined): string {
  if (!name || typeof name !== 'string') return 'Unknown Student';
  const trimmed = name.trim();
  if (!trimmed) return 'Unknown Student';

  // Capitalize every word for names
  return trimmed
    .split(/(\s+|[-'])/)
    .map((token) => {
      if (/^(\s+|[-'])$/.test(token)) return token;
      if (token.length === 1) return token.toUpperCase();
      const lower = token.toLowerCase();
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join('');
}

/**
 * Format class names (e.g., "JSS 1", "Basic 7 (Gold)")
 */
export function formatClassName(name: string | null | undefined): string {
  return toTitleCase(name) || 'All Classes';
}

/**
 * Format exam titles
 */
export function formatExamTitle(title: string | null | undefined): string {
  return toTitleCase(title) || 'Assessment';
}

/**
 * Format academic term names — preserves exact administrator/database defined name
 */
export function formatTermName(name: string | null | undefined): string {
  if (!name || typeof name !== 'string') return '';
  return name.trim();
}

/**
 * Format academic session names (e.g., "2026/2027 Academic Session")
 */
export function formatSessionName(name: string | null | undefined): string {
  if (!name) return 'Academic Session';
  const parts = name.split('/');
  if (parts.length === 2 && /^\d{4}$/.test(parts[0].trim())) {
    const after = toTitleCase(parts[1].replace(/academic session/i, 'Academic Session'));
    return `${parts[0].trim()}/${after}`;
  }
  return toTitleCase(name);
}
