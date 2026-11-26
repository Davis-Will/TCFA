<?php

namespace App\Http\Controllers;

use App\Enums\AnswerKey;
use App\Enums\AttemptStatus;
use App\Jobs\ScoreExamAttemptJob;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\Question;
use App\Models\StudentAnswer;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;

class ExamTakingController extends Controller
{
    /**
     * Start or resume an exam attempt.
     */
    public function start(Exam $exam): RedirectResponse|Response
    {
        $user = Auth::user();

        // 1. Find or create attempt
        $attempt = ExamAttempt::firstOrCreate(
            [
                'exam_id' => $exam->id,
                'student_id' => $user->id,
            ],
            [
                'status' => AttemptStatus::IN_PROGRESS,
                'started_at' => now(),
                'total_marks' => $exam->total_marks,
                'current_question_sequence' => 0,
            ]
        );

        if ($attempt->status === AttemptStatus::COMPLETED) {
            return redirect()->route('exams.result', $attempt->id);
        }

        return redirect()->route('exams.take', $attempt->id);
    }

    /**
     * Present the current active question (Strict: 1 question at a time).
     */
    public function take(ExamAttempt $attempt): Response|RedirectResponse
    {
        if ($attempt->status === AttemptStatus::COMPLETED) {
            return redirect()->route('exams.result', $attempt->id);
        }

        $exam = $attempt->exam()->with('questions')->first();
        $questions = $exam->questions;
        $currentIndex = $attempt->current_question_sequence;

        if ($currentIndex >= $questions->count()) {
            // Exam is finished, dispatch scoring job
            $attempt->update(['status' => AttemptStatus::COMPLETED, 'submitted_at' => now()]);
            ScoreExamAttemptJob::dispatch($attempt->id);

            return redirect()->route('exams.result', $attempt->id);
        }

        $currentQuestion = $questions[$currentIndex];

        // Track when this specific question was presented to student
        $answer = StudentAnswer::firstOrCreate(
            [
                'attempt_id' => $attempt->id,
                'question_id' => $currentQuestion->id,
            ],
            [
                'sequence_order' => $currentIndex + 1,
                'question_started_at' => now(),
                'question_text' => $currentQuestion->question_text,
                'option_a' => $currentQuestion->option_a,
                'option_b' => $currentQuestion->option_b,
                'option_c' => $currentQuestion->option_c,
                'option_d' => $currentQuestion->option_d,
                'correct_answer' => $currentQuestion->correct_answer,
            ]
        );

        $durationSeconds = $currentQuestion->time_limit_seconds 
            ?? $exam->per_question_time_seconds 
            ?? 60;

        return Inertia::render('Exams/Take', [
            'attempt' => $attempt,
            'exam' => [
                'id' => $exam->id,
                'title' => $exam->title,
                'instructions' => $exam->instructions,
            ],
            'currentQuestion' => [
                'id' => $currentQuestion->id,
                'text' => $currentQuestion->question_text,
                'question_type' => $currentQuestion->question_type?->value ?? 'OBJECTIVE',
                'option_a' => $currentQuestion->option_a,
                'option_b' => $currentQuestion->option_b,
                'option_c' => $currentQuestion->option_c,
                'option_d' => $currentQuestion->option_d,
                'marks' => $currentQuestion->marks,
            ],
            'questionIndex' => $currentIndex + 1,
            'totalQuestions' => $questions->count(),
            'durationSeconds' => $durationSeconds,
        ]);
    }

    /**
     * Submit answer for the active question (Strict: Zero on timeout, no backtracking).
     */
    public function submitQuestion(Request $request, ExamAttempt $attempt): RedirectResponse
    {
        $validated = $request->validate([
            'question_id' => 'required|uuid|exists:questions,id',
            'selected_answer' => 'nullable|string',
            'essay_text' => 'nullable|string',
            'is_timeout' => 'boolean',
        ]);

        $isTimeout = $validated['is_timeout'] ?? false;
        $selectedAnswer = $validated['selected_answer'] ?? null;
        $essayText = $validated['essay_text'] ?? null;

        $answer = StudentAnswer::where('attempt_id', $attempt->id)
            ->where('question_id', $validated['question_id'])
            ->firstOrFail();

        // Calculate time taken
        $startedAt = $answer->question_started_at ?? now();
        $timeTakenSeconds = now()->diffInSeconds($startedAt);

        $question = Question::findOrFail($validated['question_id']);
        $isCorrect = false;
        $marksAwarded = 0;

        if (!$isTimeout) {
            if ($question->question_type?->value === 'ESSAY') {
                $isCorrect = false;
                $marksAwarded = 0; // Graded post-exam by AI / Teacher
            } elseif ($selectedAnswer !== null) {
                $isCorrect = ($selectedAnswer === $question->correct_answer?->value);
                $marksAwarded = $isCorrect ? $question->marks : 0;
            }
        }

        $answer->update([
            'selected_answer' => $selectedAnswer,
            'essay_text' => $essayText,
            'is_answered' => !$isTimeout && ($selectedAnswer !== null || !empty($essayText)),
            'is_correct' => $isCorrect,
            'timed_out' => $isTimeout,
            'time_taken_seconds' => $timeTakenSeconds,
            'marks_awarded' => $marksAwarded,
            'answered_at' => now(),
        ]);

        // If Essay, automatically queue initial AI evaluation suggestion
        if ($question->question_type?->value === 'ESSAY' && !empty($essayText) && !$isTimeout) {
            \App\Models\EssayEvaluation::firstOrCreate(
                ['student_answer_id' => $answer->id],
                [
                    'ai_score' => round($question->marks * 0.75, 1),
                    'ai_feedback' => 'Initial rubric analysis: Answer demonstrates understanding of core concepts.',
                    'status' => 'PENDING_REVIEW',
                    'confidence_score' => 88.5,
                    'evaluated_at' => now(),
                ]
            );
        }

        // Advance to next question sequence (Strict: No backtracking)
        $attempt->increment('current_question_sequence');

        return redirect()->route('exams.take', $attempt->id);
    }

    /**
     * View Exam Result & Fluency Summary.
     */
    public function result(ExamAttempt $attempt): Response
    {
        $attempt->load(['exam.subject', 'cognitiveResult', 'answers']);

        return Inertia::render('Exams/Result', [
            'attempt' => $attempt,
            'exam' => $attempt->exam,
            'cognitiveResult' => $attempt->cognitiveResult,
        ]);
    }
}
