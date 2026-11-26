<?php

namespace App\Models;

use App\Enums\AnswerKey;
use App\Enums\EssayGradingStatus;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class StudentAnswer extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = [
        'attempt_id',
        'question_id',
        'selected_answer',
        'essay_text',
        'word_count',
        'grading_status',
        'teacher_score',
        'teacher_feedback',
        'teacher_override',
        'override_reason',
        'graded_by_id',
        'graded_at',
        'is_answered',
        'is_correct',
        'timed_out',
        'time_taken_seconds',
        'response_time_ms',
        'marks_awarded',
        'speed_bonus_awarded',
        'sequence_order',
        'question_started_at',
        'answered_at',
        'question_text',
        'option_a',
        'option_b',
        'option_c',
        'option_d',
        'correct_answer',
    ];

    protected $casts = [
        'selected_answer' => AnswerKey::class,
        'correct_answer' => AnswerKey::class,
        'grading_status' => EssayGradingStatus::class,
        'teacher_override' => 'boolean',
        'is_answered' => 'boolean',
        'is_correct' => 'boolean',
        'timed_out' => 'boolean',
        'teacher_score' => 'float',
        'marks_awarded' => 'float',
        'speed_bonus_awarded' => 'float',
        'time_taken_seconds' => 'integer',
        'response_time_ms' => 'integer',
        'sequence_order' => 'integer',
        'word_count' => 'integer',
        'graded_at' => 'datetime',
        'question_started_at' => 'datetime',
        'answered_at' => 'datetime',
    ];

    public function attempt(): BelongsTo
    {
        return $this->belongsTo(ExamAttempt::class, 'attempt_id');
    }

    public function question(): BelongsTo
    {
        return $this->belongsTo(Question::class);
    }

    public function gradedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'graded_by_id');
    }

    public function essayEvaluation(): HasOne
    {
        return $this->hasOne(EssayEvaluation::class);
    }
}
