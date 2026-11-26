<?php

namespace App\Models;

use App\Enums\AssessmentScoringMode;
use App\Enums\AssessmentType;
use App\Enums\ExamStatus;
use App\Enums\ScoringStrategyType;
use App\Traits\BelongsToSchool;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Exam extends Model
{
    use HasFactory, HasUuids, BelongsToSchool;

    protected $fillable = [
        'school_id',
        'subject_id',
        'class_id',
        'arm_id',
        'teacher_id',
        'session_id',
        'term_id',
        'title',
        'description',
        'instructions',
        'assessment_type',
        'scoring_mode',
        'assessment_weight',
        'allow_late_submission',
        'is_locked',
        'status',
        'exam_date',
        'duration_seconds',
        'per_question_time_seconds',
        'shuffle_questions',
        'shuffle_options',
        'access_password',
        'speed_bonus_enabled',
        'speed_bonus_tiers',
        'pass_mark',
        'correct_score',
        'wrong_deduction',
        'timeout_score',
        'total_marks',
        'scoring_strategy',
        'scoring_snapshot',
        'show_result_immediately',
        'start_time',
        'end_time',
        'created_by_id',
        'approved_by_id',
        'approved_at',
    ];

    protected $casts = [
        'assessment_type' => AssessmentType::class,
        'scoring_mode' => AssessmentScoringMode::class,
        'status' => ExamStatus::class,
        'scoring_strategy' => ScoringStrategyType::class,
        'speed_bonus_tiers' => 'array',
        'scoring_snapshot' => 'array',
        'allow_late_submission' => 'boolean',
        'is_locked' => 'boolean',
        'shuffle_questions' => 'boolean',
        'shuffle_options' => 'boolean',
        'speed_bonus_enabled' => 'boolean',
        'show_result_immediately' => 'boolean',
        'exam_date' => 'datetime',
        'start_time' => 'datetime',
        'end_time' => 'datetime',
        'approved_at' => 'datetime',
        'total_marks' => 'float',
    ];

    public function subject(): BelongsTo
    {
        return $this->belongsTo(Subject::class);
    }

    public function class(): BelongsTo
    {
        return $this->belongsTo(SchoolClass::class, 'class_id');
    }

    public function arm(): BelongsTo
    {
        return $this->belongsTo(ClassArm::class, 'arm_id');
    }

    public function session(): BelongsTo
    {
        return $this->belongsTo(AcademicSession::class, 'session_id');
    }

    public function term(): BelongsTo
    {
        return $this->belongsTo(Term::class);
    }

    public function teacher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'teacher_id');
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_id');
    }

    public function questions(): HasMany
    {
        return $this->hasMany(Question::class)->orderBy('sequence_order', 'asc');
    }

    public function attempts(): HasMany
    {
        return $this->hasMany(ExamAttempt::class);
    }

    public function scoringSnapshot(): HasOne
    {
        return $this->hasOne(ExamScoringSnapshot::class);
    }
}
