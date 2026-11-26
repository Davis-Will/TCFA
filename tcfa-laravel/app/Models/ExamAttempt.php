<?php

namespace App\Models;

use App\Enums\AttemptStatus;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class ExamAttempt extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = [
        'exam_id',
        'student_id',
        'status',
        'started_at',
        'submitted_at',
        'current_question_sequence',
        'total_answered',
        'total_correct',
        'total_timeouts',
        'total_marks_obtained',
        'total_marks',
        'total_speed_bonus',
        'accuracy_score',
        'speed_score',
        'efficiency_score',
        'fluency_score',
        'total_time_spent_seconds',
        'ip_address',
        'device_info',
    ];

    protected $casts = [
        'status' => AttemptStatus::class,
        'started_at' => 'datetime',
        'submitted_at' => 'datetime',
        'current_question_sequence' => 'integer',
        'total_answered' => 'integer',
        'total_correct' => 'integer',
        'total_timeouts' => 'integer',
        'total_time_spent_seconds' => 'integer',
        'total_marks_obtained' => 'float',
        'total_marks' => 'float',
        'total_speed_bonus' => 'float',
        'accuracy_score' => 'float',
        'speed_score' => 'float',
        'efficiency_score' => 'float',
        'fluency_score' => 'float',
    ];

    public function exam(): BelongsTo
    {
        return $this->belongsTo(Exam::class);
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(User::class, 'student_id');
    }

    public function answers(): HasMany
    {
        return $this->hasMany(StudentAnswer::class, 'attempt_id')->orderBy('sequence_order', 'asc');
    }

    public function cognitiveResult(): HasOne
    {
        return $this->hasOne(CognitiveResult::class, 'attempt_id');
    }
}
