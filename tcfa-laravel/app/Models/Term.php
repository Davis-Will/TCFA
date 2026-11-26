<?php

namespace App\Models;

use App\Enums\TermStatus;
use App\Traits\BelongsToSchool;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Term extends Model
{
    use HasFactory, HasUuids, BelongsToSchool;

    protected $fillable = [
        'session_id',
        'school_id',
        'name',
        'sequence',
        'start_date',
        'end_date',
        'status',
        'is_current',
    ];

    protected $casts = [
        'start_date' => 'date',
        'end_date' => 'date',
        'sequence' => 'integer',
        'status' => TermStatus::class,
        'is_current' => 'boolean',
    ];

    public function session(): BelongsTo
    {
        return $this->belongsTo(AcademicSession::class, 'session_id');
    }

    public function exams(): HasMany
    {
        return $this->hasMany(Exam::class, 'term_id');
    }

    public function termSummaries(): HasMany
    {
        return $this->hasMany(StudentTermSummary::class, 'term_id');
    }
}
