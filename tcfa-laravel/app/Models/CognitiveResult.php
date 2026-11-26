<?php

namespace App\Models;

use App\Enums\FluencyLevel;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CognitiveResult extends Model
{
    use HasFactory, HasUuids;

    public $timestamps = false;

    protected $fillable = [
        'attempt_id',
        'student_id',
        'exam_id',
        'config_id',
        'accuracy',
        'speed_seconds',
        'speed_score',
        'consistency',
        'efficiency',
        'fluency_score',
        'fluency_level',
        'computed_at',
    ];

    protected $casts = [
        'accuracy' => 'float',
        'speed_seconds' => 'float',
        'speed_score' => 'float',
        'consistency' => 'float',
        'efficiency' => 'float',
        'fluency_score' => 'float',
        'fluency_level' => FluencyLevel::class,
        'computed_at' => 'datetime',
    ];

    public function attempt(): BelongsTo
    {
        return $this->belongsTo(ExamAttempt::class, 'attempt_id');
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(User::class, 'student_id');
    }

    public function exam(): BelongsTo
    {
        return $this->belongsTo(Exam::class);
    }
}
