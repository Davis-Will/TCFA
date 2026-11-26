<?php

namespace App\Models;

use App\Enums\AnswerKey;
use App\Enums\DifficultyLevel;
use App\Enums\QuestionType;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Question extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = [
        'exam_id',
        'question_type',
        'question_text',
        'option_a',
        'option_b',
        'option_c',
        'option_d',
        'correct_answer',
        'expected_answer',
        'rubric',
        'marking_guidance',
        'difficulty_level',
        'marks',
        'time_limit_seconds',
        'explanation',
        'sequence_order',
        'source_question_id',
        'created_by_id',
        'is_active',
    ];

    protected $casts = [
        'question_type' => QuestionType::class,
        'correct_answer' => AnswerKey::class,
        'difficulty_level' => DifficultyLevel::class,
        'rubric' => 'array',
        'marks' => 'float',
        'time_limit_seconds' => 'integer',
        'sequence_order' => 'integer',
        'is_active' => 'boolean',
    ];

    public function exam(): BelongsTo
    {
        return $this->belongsTo(Exam::class);
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_id');
    }

    public function answers(): HasMany
    {
        return $this->hasMany(StudentAnswer::class);
    }
}
