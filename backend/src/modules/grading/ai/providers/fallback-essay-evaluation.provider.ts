import { Injectable, Logger } from '@nestjs/common';
import {
  EssayEvaluationRequest,
  EssayEvaluationResult,
  IEssayEvaluationProvider,
} from '../essay-evaluation.interface';
import { EssayEvaluationValidator } from '../essay-evaluation-validator';

@Injectable()
export class FallbackEssayEvaluationProvider implements IEssayEvaluationProvider {
  readonly providerName = 'internal-heuristic-fallback';
  private readonly logger = new Logger(FallbackEssayEvaluationProvider.name);

  isAvailable(): boolean {
    return true;
  }

  evaluate(request: EssayEvaluationRequest): Promise<EssayEvaluationResult> {
    const startTime = Date.now();
    const { essayText, maxMarks, expectedAnswer } = {
      essayText: request.studentAnswer?.trim() || '',
      maxMarks: request.maxMarks || 10,
      expectedAnswer: request.expectedAnswer || '',
    };

    if (!essayText) {
      const latencyMs = Date.now() - startTime;
      return Promise.resolve(
        EssayEvaluationValidator.validateAndNormalize(
          {
            suggestedMarks: 0,
            maxMarks,
            confidenceScore: 1.0,
            feedbackSummary:
              'No answer provided by the student. Blank or empty submission.',
            strengths: [],
            weaknesses: ['Submission is completely blank.'],
            missingConcepts: ['All required concepts and key points.'],
            dimensionScores: [
              {
                criterion: 'Content Coverage',
                awardedMarks: 0,
                maxMarks,
                feedback: 'No response submitted.',
              },
            ],
            detectedMisconceptions: [],
          },
          maxMarks,
          this.providerName,
          'tcfa-offline-v3',
          latencyMs,
        ),
      );
    }

    const words = essayText.split(/\s+/).filter(Boolean);
    const wordCount = words.length;
    const targetWords = Math.min(250, Math.max(30, maxMarks * 15));
    const lengthRatio = Math.min(1.0, wordCount / targetWords);

    let conceptRatio = 0.7;
    const missingConcepts: string[] = [];
    if (expectedAnswer && expectedAnswer.trim().length > 0) {
      const refWords = Array.from(
        new Set(
          expectedAnswer
            .toLowerCase()
            .replace(/[^\w\s]/g, '')
            .split(/\s+/)
            .filter((w) => w.length > 3),
        ),
      );
      if (refWords.length > 0) {
        const studentWords = new Set(
          essayText
            .toLowerCase()
            .replace(/[^\w\s]/g, '')
            .split(/\s+/)
            .filter((w) => w.length > 3),
        );
        let matchCount = 0;
        refWords.forEach((w) => {
          if (studentWords.has(w)) {
            matchCount++;
          } else if (missingConcepts.length < 3) {
            missingConcepts.push(w);
          }
        });
        conceptRatio = Math.min(1.0, (matchCount / refWords.length) * 1.3);
      }
    }

    const hasParagraphs = essayText.includes('\n') || essayText.length > 150;
    const structureScore = hasParagraphs ? 0.9 : 0.65;
    const compositePct =
      conceptRatio * 0.5 + lengthRatio * 0.3 + structureScore * 0.2;

    const rawCalculatedScore = maxMarks * compositePct;
    const suggestedMarks = Math.min(
      maxMarks,
      Math.max(0, parseFloat(rawCalculatedScore.toFixed(1))),
    );

    const strengths: string[] = [];
    const weaknesses: string[] = [];

    if (wordCount >= targetWords * 0.8) {
      strengths.push('Good elaboration and thorough exploration of the topic.');
    }
    if (conceptRatio >= 0.6) {
      strengths.push(
        'Demonstrates solid grasp of key domain concepts and terminology.',
      );
    }
    if (hasParagraphs) {
      strengths.push(
        'Well-structured response with clear paragraphs and conceptual flow.',
      );
    }

    if (wordCount < targetWords * 0.6) {
      weaknesses.push(
        'Response is brief; expand with more explanations and concrete examples.',
      );
    }
    if (conceptRatio < 0.5 && expectedAnswer) {
      weaknesses.push(
        'Key concepts from the marking guide were omitted or insufficiently explored.',
      );
    }
    if (!hasParagraphs && wordCount > 60) {
      weaknesses.push(
        'Organize the response into distinct paragraphs with clear introductions and conclusions.',
      );
    }

    const dimensionScores = [
      {
        criterion: 'Conceptual Understanding',
        awardedMarks: parseFloat((maxMarks * 0.5 * conceptRatio).toFixed(1)),
        maxMarks: parseFloat((maxMarks * 0.5).toFixed(1)),
        feedback:
          conceptRatio >= 0.7
            ? 'Strong conceptual accuracy.'
            : 'Review key terms and explanations.',
      },
      {
        criterion: 'Completeness & Depth',
        awardedMarks: parseFloat((maxMarks * 0.3 * lengthRatio).toFixed(1)),
        maxMarks: parseFloat((maxMarks * 0.3).toFixed(1)),
        feedback:
          lengthRatio >= 0.8 ? 'Comprehensive depth.' : 'Add more detail.',
      },
      {
        criterion: 'Clarity & Structure',
        awardedMarks: parseFloat((maxMarks * 0.2 * structureScore).toFixed(1)),
        maxMarks: parseFloat((maxMarks * 0.2).toFixed(1)),
        feedback: hasParagraphs
          ? 'Clear presentation.'
          : 'Improve paragraphing.',
      },
    ];

    const feedbackSummary = `The response covers approximately ${Math.round(
      compositePct * 100,
    )}% of the expected criteria (${wordCount} words). ${
      strengths.length > 0 ? strengths.join(' ') : 'Adequate attempt.'
    } ${weaknesses.length > 0 ? weaknesses.join(' ') : ''}`.trim();

    const latencyMs = Date.now() - startTime;
    return Promise.resolve(
      EssayEvaluationValidator.validateAndNormalize(
        {
          suggestedMarks,
          maxMarks,
          confidenceScore: 0.85,
          feedbackSummary,
          strengths,
          weaknesses,
          missingConcepts:
            missingConcepts.length > 0 ? missingConcepts : ['None identified'],
          dimensionScores,
          detectedMisconceptions: [],
        },
        maxMarks,
        this.providerName,
        'tcfa-offline-v3',
        latencyMs,
      ),
    );
  }
}
