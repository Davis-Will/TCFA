'use client';

import { useState, useRef, ChangeEvent } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import {
  Badge,
  Button,
  ErrorBanner,
  Modal,
  Textarea,
} from '@/components/ui';

type AnswerKey = 'A' | 'B' | 'C' | 'D';
type DifficultyLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'EXCEPTIONAL';

export interface ParsedQuestion {
  questionNumber: number;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC?: string;
  optionD?: string;
  correctAnswer: AnswerKey;
  explanation?: string;
  rawText: string;
  errors: string[];
}

export interface ParseResult {
  questions: ParsedQuestion[];
  totalDetected: number;
  validCount: number;
  errorCount: number;
  warnings: string[];
}

const CANONICAL_TEMPLATE_TEXT = `1. Which of the following is not used for food storage in the home?
A. Fridge
B. Wardrope
C. Containers
ANSWER: B

2. Why is it important to store food properly?
A. To make it get rotten
B. To make it dirty
C. To stop it from going bad
ANSWER: C

3. Which of these is an example of food waste?
A. Paper
B. Bottles
C. Banana peels
ANSWER: C`;

/**
 * Robust Canonical Structured Text Parser for TCFA Bulk Question Upload
 */
export function parseCanonicalStructuredText(input: string): ParseResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { questions: [], totalDetected: 0, validCount: 0, errorCount: 0, warnings: [] };
  }

  // Split input into lines
  const lines = trimmed.split(/\r?\n/);
  
  // Group lines into question blocks based on regex matching question headers (e.g., "1.", "2)", "10.")
  const questionBlocks: { number: number; lines: string[] }[] = [];
  let currentBlock: { number: number; lines: string[] } | null = null;

  const headerRegex = /^\s*(\d+)[\.\)]\s*(.*)$/;

  for (const line of lines) {
    const headerMatch = line.match(headerRegex);
    if (headerMatch) {
      const qNum = parseInt(headerMatch[1], 10);
      currentBlock = { number: qNum, lines: [line] };
      questionBlocks.push(currentBlock);
    } else if (currentBlock) {
      currentBlock.lines.push(line);
    }
  }

  const questions: ParsedQuestion[] = [];
  const warnings: string[] = [];
  const questionTextMap = new Map<string, number[]>();

  questionBlocks.forEach((block, index) => {
    const qErrors: string[] = [];
    let qText = '';
    const optionsMap = new Map<AnswerKey, string>();
    let correctAnswer: AnswerKey | null = null;
    let explanation: string | undefined = undefined;

    // Process first line to extract question text after number
    const firstLine = block.lines[0];
    const firstMatch = firstLine.match(headerRegex);
    if (firstMatch && firstMatch[2]) {
      qText = firstMatch[2].trim();
    }

    let parsingState: 'TEXT' | 'OPTIONS' | 'ANSWER' | 'EXPLANATION' = 'TEXT';

    for (let i = 1; i < block.lines.length; i++) {
      const line = block.lines[i].trim();
      if (!line) continue;

      // Check for Option line (e.g. A. Fridge, B) Wardrope)
      const optionMatch = line.match(/^([A-D])[\.\)]\s*(.*)$/i);
      // Check for Answer line (e.g. ANSWER: B, answer:b)
      const answerMatch = line.match(/^ANSWER\s*:\s*([A-D])\b/i);
      // Check for Explanation line
      const explanationMatch = line.match(/^EXPLANATION\s*:\s*(.*)$/i);

      if (answerMatch) {
        parsingState = 'ANSWER';
        correctAnswer = answerMatch[1].toUpperCase() as AnswerKey;
      } else if (explanationMatch) {
        parsingState = 'EXPLANATION';
        explanation = explanationMatch[1].trim();
      } else if (optionMatch) {
        parsingState = 'OPTIONS';
        const letter = optionMatch[1].toUpperCase() as AnswerKey;
        const optText = optionMatch[2].trim();
        if (optionsMap.has(letter)) {
          qErrors.push(`Duplicate option letter "${letter}".`);
        } else {
          optionsMap.set(letter, optText);
        }
      } else {
        // Multi-line continuation
        if (parsingState === 'TEXT') {
          qText = qText ? `${qText} ${line}` : line;
        } else if (parsingState === 'EXPLANATION' && explanation !== undefined) {
          explanation = `${explanation} ${line}`;
        }
      }
    }

    // Validation checks
    if (!qText.trim()) {
      qErrors.push('Missing question text.');
    }
    if (!optionsMap.has('A') || !optionsMap.has('B')) {
      qErrors.push('A question must have at least Option A and Option B.');
    }
    if (optionsMap.size > 0) {
      for (const [key, val] of optionsMap.entries()) {
        if (!val.trim()) {
          qErrors.push(`Option ${key} is empty.`);
        }
      }
    }
    if (!correctAnswer) {
      qErrors.push('Missing "ANSWER: X" line (e.g., ANSWER: B).');
    } else if (!optionsMap.has(correctAnswer)) {
      qErrors.push(`ANSWER: ${correctAnswer} points to an option that does not exist.`);
    }

    const questionObj: ParsedQuestion = {
      questionNumber: block.number || index + 1,
      questionText: qText.trim(),
      optionA: optionsMap.get('A') ?? '',
      optionB: optionsMap.get('B') ?? '',
      optionC: optionsMap.get('C'),
      optionD: optionsMap.get('D'),
      correctAnswer: correctAnswer ?? 'A',
      explanation,
      rawText: block.lines.join('\n'),
      errors: qErrors,
    };

    questions.push(questionObj);

    // Duplicate text tracking
    const normalizedText = qText.trim().toLowerCase();
    if (normalizedText) {
      const existing = questionTextMap.get(normalizedText) ?? [];
      existing.push(questionObj.questionNumber);
      questionTextMap.set(normalizedText, existing);
    }
  });

  // Generate duplicate warnings
  questionTextMap.forEach((nums, text) => {
    if (nums.length > 1) {
      warnings.push(`Possible duplicate question text found in Questions ${nums.join(', ')}: "${text.slice(0, 40)}..."`);
    }
  });

  const validCount = questions.filter((q) => q.errors.length === 0).length;
  const errorCount = questions.length - validCount;

  return {
    questions,
    totalDetected: questions.length,
    validCount,
    errorCount,
    warnings,
  };
}

export function BulkUploadQuestionsModal({
  examId,
  examTitle,
  totalMarks = 100,
  defaultDifficulty = 'MEDIUM',
  onClose,
  onImported,
}: {
  examId: string;
  examTitle?: string;
  totalMarks?: number;
  defaultDifficulty?: DifficultyLevel;
  onClose: () => void;
  onImported: () => void;
}) {
  const [step, setStep] = useState<'INPUT' | 'PREVIEW' | 'SUCCESS'>('INPUT');
  const [raw, setRaw] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [importSummary, setImportSummary] = useState<{
    count: number;
    pointsPerQuestion: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const parseResult = parseCanonicalStructuredText(raw);

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result;
      if (typeof content === 'string') {
        setRaw(content);
        setError('');
      }
    };
    reader.onerror = () => {
      setError('Failed to read uploaded file.');
    };
    reader.readAsText(file);
  };

  const downloadTextTemplate = () => {
    const blob = new Blob([CANONICAL_TEMPLATE_TEXT], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'spip_question_upload_template.txt');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  async function handleConfirmImport() {
    if (parseResult.errorCount > 0) {
      setError('Please resolve all validation errors before importing.');
      return;
    }
    if (parseResult.validCount === 0) {
      setError('No valid questions found to import.');
      return;
    }

    setSubmitting(true);
    setError('');

    const payload = parseResult.questions.map((q) => ({
      questionText: q.questionText,
      optionA: q.optionA,
      optionB: q.optionB,
      optionC: q.optionC || undefined,
      optionD: q.optionD || undefined,
      correctAnswer: q.correctAnswer,
      difficultyLevel: defaultDifficulty,
      explanation: q.explanation || undefined,
    }));

    try {
      const res = await apiFetch<{ count: number }>(`questions/exams/${examId}/bulk`, {
        method: 'POST',
        body: JSON.stringify({ questions: payload }),
      });

      const qCount = res.count || parseResult.validCount;
      const pointsPerQ = qCount > 0 ? (totalMarks / qCount).toFixed(2) : '0.00';

      setImportSummary({
        count: qCount,
        pointsPerQuestion: pointsPerQ,
      });
      setStep('SUCCESS');
      onImported();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to import bulk questions.');
    } finally {
      setSubmitting(false);
    }
  }

  const calculatedPointsPerQ =
    parseResult.validCount > 0 ? (totalMarks / parseResult.validCount).toFixed(2) : '0.00';

  return (
    <Modal
      open
      title={`Bulk Question Upload ${examTitle ? `· ${examTitle}` : ''}`}
      onClose={onClose}
      footer={
        step === 'INPUT' ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (!raw.trim()) {
                  setError('Please paste questions or upload a .txt file.');
                  return;
                }
                setError('');
                setStep('PREVIEW');
              }}
              disabled={!raw.trim()}
            >
              Preview & Validate Questions →
            </Button>
          </>
        ) : step === 'PREVIEW' ? (
          <>
            <Button variant="secondary" onClick={() => setStep('INPUT')}>
              ← Back to Edit
            </Button>
            <Button
              onClick={() => void handleConfirmImport()}
              disabled={parseResult.errorCount > 0 || parseResult.validCount === 0}
              loading={submitting}
            >
              Confirm & Import {parseResult.validCount} Questions
            </Button>
          </>
        ) : (
          <Button onClick={onClose}>Done</Button>
        )
      }
    >
      <div className="max-h-[75vh] space-y-4 overflow-y-auto pr-1 text-sm">
        {error && <ErrorBanner message={error} />}

        {/* STEP 1: INPUT TEXT / FILE UPLOAD */}
        {step === 'INPUT' && (
          <div className="space-y-4">
            {/* Top Info Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50/80 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/60">
              <div>
                <p className="font-semibold text-zinc-900 dark:text-slate-100">
                  Canonical Structured Text Importer
                </p>
                <p className="text-xs text-zinc-500 dark:text-slate-400">
                  Prepare questions in Notepad, Word, or Google Docs in structured text format.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="secondary" size="sm" onClick={downloadTextTemplate}>
                  📥 Download Plain-Text Template (.txt)
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.doc,.docx"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  📁 Choose Text File (.txt)
                </Button>
              </div>
            </div>

            {/* Quick Format Example Callout */}
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5 text-xs text-indigo-950 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">
              <p className="font-bold text-indigo-900 dark:text-indigo-300">Format Example:</p>
              <pre className="mt-1.5 overflow-x-auto font-mono text-[11px] leading-relaxed text-indigo-800 dark:text-indigo-300">
{`1. Which of the following is not used for food storage in the home?
A. Fridge
B. Wardrope
C. Containers
ANSWER: B`}
              </pre>
            </div>

            {/* Raw Text Area */}
            <Textarea
              label="Paste Question Content"
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
              placeholder={`1. What is the capital of Nigeria?
A. Lagos
B. Abuja
C. Kano
ANSWER: B`}
              className="min-h-56 font-mono text-xs leading-relaxed"
            />
          </div>
        )}

        {/* STEP 2: PREVIEW & VALIDATION SCREEN */}
        {step === 'PREVIEW' && (
          <div className="space-y-4">
            {/* Import Summary Card */}
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-base font-bold text-zinc-900 dark:text-slate-100">
                    Bulk Question Import Preview
                  </h4>
                  <p className="text-xs text-zinc-500 dark:text-slate-400">
                    {parseResult.totalDetected} questions detected · {parseResult.validCount} ready to import · {parseResult.errorCount} error(s)
                  </p>
                </div>
                <div className="flex gap-2">
                  <Badge color={parseResult.errorCount === 0 ? 'green' : 'red'}>
                    {parseResult.errorCount === 0 ? '✓ Validation Passed' : `✕ ${parseResult.errorCount} Error(s)`}
                  </Badge>
                </div>
              </div>

              {/* Exam Context & Automatic Score Weighting Display */}
              <div className="mt-3 grid grid-cols-2 gap-3 rounded-lg border border-zinc-200 bg-white p-3 text-xs dark:border-zinc-700 dark:bg-zinc-900/80 sm:grid-cols-4">
                <div>
                  <span className="block text-zinc-600 dark:text-slate-400 font-bold">Total Exam Score</span>
                  <strong className="text-zinc-950 dark:text-slate-100">{totalMarks} points</strong>
                </div>
                <div>
                  <span className="block text-zinc-600 dark:text-slate-400 font-bold">Question Count</span>
                  <strong className="text-zinc-950 dark:text-slate-100">{parseResult.validCount} questions</strong>
                </div>
                <div>
                  <span className="block text-zinc-600 dark:text-slate-400 font-bold">Calculated Score / Question</span>
                  <strong className="text-indigo-600 dark:text-indigo-400">~{calculatedPointsPerQ} pts</strong>
                </div>
                <div>
                  <span className="block text-zinc-600 dark:text-slate-400 font-bold">Inherited Difficulty</span>
                  <strong className="text-zinc-950 dark:text-slate-100">{defaultDifficulty}</strong>
                </div>
              </div>
            </div>

            {/* Warnings Callout */}
            {parseResult.warnings.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                <p className="font-bold">⚠️ Duplicate Warnings ({parseResult.warnings.length}):</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {parseResult.warnings.map((warn, i) => (
                    <li key={i}>{warn}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Parsed Questions Cards List */}
            <div className="space-y-3">
              {parseResult.questions.map((q) => {
                const hasErr = q.errors.length > 0;
                return (
                  <div
                    key={q.questionNumber}
                    className={`rounded-xl border p-4 transition ${
                      hasErr
                        ? 'border-red-300 bg-red-50/60 dark:border-red-900 dark:bg-red-950/40'
                        : 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-indigo-100 px-2 py-0.5 text-xs font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                          Question {q.questionNumber}
                        </span>
                        {hasErr && (
                          <Badge color="red">Validation Error</Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-zinc-600 dark:text-slate-300 font-semibold">
                        <span>Difficulty: <strong className="text-zinc-950 dark:text-slate-100">{defaultDifficulty}</strong></span>
                        <span>·</span>
                        <span>Score: <strong className="text-indigo-600 dark:text-indigo-400">{calculatedPointsPerQ} pts</strong></span>
                      </div>
                    </div>

                    <p className="mt-2 text-sm font-bold text-zinc-950 dark:text-slate-100">
                      {q.questionText || <em className="text-red-500">[Missing Question Text]</em>}
                    </p>

                    {/* Options List */}
                    <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-xs">
                      <div className={`rounded p-2 border font-medium ${q.correctAnswer === 'A' ? 'border-emerald-500 bg-emerald-50 font-bold text-emerald-950 dark:bg-emerald-950/60 dark:text-emerald-200' : 'border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-slate-200'}`}>
                        A. {q.optionA || <span className="text-red-500">[Missing]</span>}
                      </div>
                      <div className={`rounded p-2 border font-medium ${q.correctAnswer === 'B' ? 'border-emerald-500 bg-emerald-50 font-bold text-emerald-950 dark:bg-emerald-950/60 dark:text-emerald-200' : 'border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-slate-200'}`}>
                        B. {q.optionB || <span className="text-red-500">[Missing]</span>}
                      </div>
                      {q.optionC !== undefined && (
                        <div className={`rounded p-2 border font-medium ${q.correctAnswer === 'C' ? 'border-emerald-500 bg-emerald-50 font-bold text-emerald-950 dark:bg-emerald-950/60 dark:text-emerald-200' : 'border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-slate-200'}`}>
                          C. {q.optionC}
                        </div>
                      )}
                      {q.optionD !== undefined && (
                        <div className={`rounded p-2 border font-medium ${q.correctAnswer === 'D' ? 'border-emerald-500 bg-emerald-50 font-bold text-emerald-950 dark:bg-emerald-950/60 dark:text-emerald-200' : 'border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-slate-200'}`}>
                          D. {q.optionD}
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-2 text-xs dark:border-zinc-800">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        Correct Answer: {q.correctAnswer}. {q[`option${q.correctAnswer}` as keyof ParsedQuestion] as string}
                      </span>
                      {q.explanation && (
                        <span className="text-zinc-500 italic">
                          Explanation: {q.explanation}
                        </span>
                      )}
                    </div>

                    {/* Show Errors per Question */}
                    {hasErr && (
                      <div className="mt-2 rounded bg-red-100/70 p-2 text-xs font-semibold text-red-900 dark:bg-red-950 dark:text-red-200">
                        {q.errors.map((err, i) => (
                          <p key={i}>✕ {err}</p>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 3: SUCCESS RESULT SCREEN */}
        {step === 'SUCCESS' && importSummary && (
          <div className="py-6 text-center space-y-4">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-3xl text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
              ✓
            </div>
            <div>
              <h3 className="text-xl font-bold text-zinc-900 dark:text-slate-100">
                Successfully Imported {importSummary.count} Questions
              </h3>
              <p className="mt-1 text-sm text-zinc-500 dark:text-slate-400">
                All questions have been added to <strong className="text-zinc-800 dark:text-slate-200">{examTitle || 'this exam'}</strong>.
              </p>
            </div>

            <div className="mx-auto max-w-sm rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-left text-xs dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex justify-between py-1 border-b border-zinc-200 dark:border-zinc-800">
                <span className="text-zinc-500">Default Difficulty:</span>
                <strong className="text-zinc-900 dark:text-slate-100">{defaultDifficulty}</strong>
              </div>
              <div className="flex justify-between py-1 border-b border-zinc-200 dark:border-zinc-800">
                <span className="text-zinc-500">Total Exam Score:</span>
                <strong className="text-zinc-900 dark:text-slate-100">{totalMarks} points</strong>
              </div>
              <div className="flex justify-between py-1 border-b border-zinc-200 dark:border-zinc-800">
                <span className="text-zinc-500">Question Count:</span>
                <strong className="text-zinc-900 dark:text-slate-100">{importSummary.count}</strong>
              </div>
              <div className="flex justify-between py-1 pt-2 font-bold text-indigo-600 dark:text-indigo-400">
                <span>Calculated Default Weight:</span>
                <span>~{importSummary.pointsPerQuestion} pts / question</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
