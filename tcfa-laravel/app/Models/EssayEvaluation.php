<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EssayEvaluation extends Model
{
    use HasFactory, HasUuids;

    public $timestamps = false;

    protected $fillable = [
        'student_answer_id',
        'question_id',
        'student_id',
        'suggested_score',
        'max_score',
        'explanation',
        'strengths',
        'weaknesses',
        'missing_concepts',
        'rubric_breakdown',
        'ai_provider',
        'ai_model',
        'prompt_version',
        'question_snapshot',
        'expected_answer_snapshot',
        'rubric_snapshot',
        'student_answer_snapshot',
        'evaluated_at',
    ];

    protected $casts = [
        'suggested_score' => 'float',
        'max_score' => 'float',
        'strengths' => 'array',
        'weaknesses' => 'array',
        'missing_concepts' => 'array',
        'rubric_breakdown' => 'array',
        'rubric_snapshot' => 'array',
        'evaluated_at' => 'datetime',
    ];

    public function studentAnswer(): BelongsTo
    {
        return $this->belongsTo(StudentAnswer::class);
    }

    public function question(): BelongsTo
    {
        return $this->belongsTo(Question::class);
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(User::class, 'student_id');
    }
}
