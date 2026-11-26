<?php

namespace App\Jobs;

use App\Enums\AttemptStatus;
use App\Enums\FluencyLevel;
use App\Models\CognitiveResult;
use App\Models\ExamAttempt;
use App\Models\StudentProgressHistory;
use App\Models\StudentTermSummary;
use App\Models\StudentTimeline;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;

class ScoreExamAttemptJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public function __construct(public string $attemptId)
    {
    }

    /**
     * Execute the authoritative post-exam scoring pipeline.
     */
    public function handle(): void
    {
        DB::transaction(function () {
            $attempt = ExamAttempt::with(['exam.questions', 'answers', 'student'])->findOrFail($this->attemptId);

            $answers = $attempt->answers;
            $totalQuestions = $attempt->exam->questions->count();
            $totalAnswered = 0;
            $totalCorrect = 0;
            $totalTimeouts = 0;
            $totalMarksObtained = 0;
            $totalPossibleMarks = $attempt->exam->total_marks > 0 ? $attempt->exam->total_marks : ($totalQuestions * 1.0);
            
            $questionSpeedScores = [];
            $timeUtilizations = [];
            $answeredTimes = [];

            $defaultTimeLimit = $attempt->exam->per_question_time_seconds ?? 30;

            foreach ($answers as $answer) {
                $qTimeLimit = $answer->question?->time_limit_seconds ?? $defaultTimeLimit;
                $timeUsed = $answer->time_taken_seconds ?? $qTimeLimit;

                if ($answer->timed_out) {
                    $totalTimeouts++;
                } elseif ($answer->is_answered) {
                    $totalAnswered++;
                    $answeredTimes[] = $timeUsed;

                    // Question Speed Score: ((Time Limit - Time Used + 1) / Time Limit) * 100
                    $normalizedTimeUsed = max(1, $timeUsed);
                    $qSpeed = max(0, min(100, (($qTimeLimit - $normalizedTimeUsed + 1) / $qTimeLimit) * 100));
                    $questionSpeedScores[] = $qSpeed;

                    // Time Utilization: timeUsed / timeLimit
                    $timeUtilizations[] = $normalizedTimeUsed / $qTimeLimit;

                    if ($answer->is_correct) {
                        $totalCorrect++;
                        $totalMarksObtained += $answer->marks_awarded;
                    }
                }
            }

            // Accuracy %: (Correct / Answered) * 100
            $accuracyScore = $totalAnswered > 0 ? ($totalCorrect / $totalAnswered) * 100 : 0;
            $avgSpeedSeconds = count($answeredTimes) > 0 ? (array_sum($answeredTimes) / count($answeredTimes)) : 0;

            // Exam Speed Score: Average of Question Speed Scores
            $speedScore = count($questionSpeedScores) > 0 ? (array_sum($questionSpeedScores) / count($questionSpeedScores)) : 0;

            // Consistency Score: Standard deviation of time utilizations
            $consistencyScore = 100.0;
            if (count($timeUtilizations) >= 2) {
                $n = count($timeUtilizations);
                $mean = array_sum($timeUtilizations) / $n;
                $variance = array_sum(array_map(fn ($u) => pow($u - $mean, 2), $timeUtilizations)) / $n;
                $sd = sqrt($variance);
                $consistencyScore = max(0, min(100, (1 - $sd) * 100));
            }

            // Efficiency: (Accuracy * 0.6) + (Speed * 0.4)
            $efficiencyScore = ($accuracyScore * 0.6) + ($speedScore * 0.4);

            // Authoritative CFI (Cognitive Fluency Index): (0.50 * Accuracy) + (0.40 * Speed) + (0.10 * Consistency)
            $fluencyScore = ($accuracyScore * 0.50) + ($speedScore * 0.40) + ($consistencyScore * 0.10);
            $fluencyScore = max(0, min(100, $fluencyScore));

            $fluencyLevel = match (true) {
                $fluencyScore >= 85 => FluencyLevel::EXCEPTIONAL,
                $fluencyScore >= 70 => FluencyLevel::HIGH,
                $fluencyScore >= 50 => FluencyLevel::MODERATE,
                default => FluencyLevel::LOW,
            };

            // Update Exam Attempt
            $attempt->update([
                'status' => AttemptStatus::COMPLETED,
                'total_answered' => $totalAnswered,
                'total_correct' => $totalCorrect,
                'total_timeouts' => $totalTimeouts,
                'total_marks_obtained' => $totalMarksObtained,
                'accuracy_score' => round($accuracyScore, 1),
                'speed_score' => round($speedScore, 1),
                'efficiency_score' => round($efficiencyScore, 1),
                'fluency_score' => round($fluencyScore, 1),
                'total_time_spent_seconds' => array_sum($answeredTimes),
                'submitted_at' => now(),
            ]);

            // Create or Update Cognitive Result
            CognitiveResult::updateOrCreate(
                ['attempt_id' => $attempt->id],
                [
                    'student_id' => $attempt->student_id,
                    'exam_id' => $attempt->exam_id,
                    'accuracy' => round($accuracyScore, 1),
                    'speed_seconds' => round($avgSpeedSeconds, 1),
                    'speed_score' => round($speedScore, 1),
                    'consistency' => round($consistencyScore, 1),
                    'efficiency' => round($efficiencyScore, 1),
                    'fluency_score' => round($fluencyScore, 1),
                    'fluency_level' => $fluencyLevel,
                    'computed_at' => now(),
                ]
            );

            // Update Analytics Aggregations (StudentTermSummary & StudentTimeline)
            $this->updateStudentTermSummary($attempt, $accuracyScore, $avgSpeedSeconds, $efficiencyScore, $fluencyScore, $totalAnswered, $totalTimeouts);
            $this->updateStudentTimeline($attempt, $accuracyScore, $avgSpeedSeconds, $efficiencyScore, $fluencyScore);
        });
    }

    private function updateStudentTermSummary(ExamAttempt $attempt, float $accuracy, float $speed, float $efficiency, float $fluency, int $answered, int $timeouts): void
    {
        $exam = $attempt->exam;
        $summary = StudentTermSummary::firstOrNew([
            'student_id' => $attempt->student_id,
            'term_id' => $exam->term_id,
        ]);

        $summary->school_id = $exam->school_id;
        $summary->total_exams = ($summary->total_exams ?? 0) + 1;
        $summary->average_accuracy = round($accuracy, 1);
        $summary->average_response_seconds = round($speed, 1);
        $summary->average_efficiency = round($efficiency, 1);
        $summary->fluency_score = round($fluency, 1);
        $summary->total_questions_answered = ($summary->total_questions_answered ?? 0) + $answered;
        $summary->total_timeouts = ($summary->total_timeouts ?? 0) + $timeouts;
        $summary->save();
    }

    private function updateStudentTimeline(ExamAttempt $attempt, float $accuracy, float $speed, float $efficiency, float $fluency): void
    {
        $exam = $attempt->exam;
        StudentTimeline::updateOrCreate(
            [
                'student_id' => $attempt->student_id,
                'term_id' => $exam->term_id,
                'subject_id' => $exam->subject_id,
            ],
            [
                'school_id' => $exam->school_id,
                'session_id' => $exam->session_id,
                'exam_count' => DB::raw('coalesce(exam_count, 0) + 1'),
                'avg_accuracy' => round($accuracy, 1),
                'avg_speed_seconds' => round($speed, 1),
                'avg_efficiency' => round($efficiency, 1),
                'fluency_score' => round($fluency, 1),
            ]
        );
    }
}
