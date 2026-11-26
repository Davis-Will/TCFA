<?php

namespace App\Models;

use App\Traits\BelongsToSchool;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AcademicGradingPolicy extends Model
{
    use HasFactory, HasUuids, BelongsToSchool;

    protected $fillable = [
        'school_id',
        'ca_weight',
        'exam_weight',
        'grade_bands',
        'assessment_columns',
        'pass_mark',
        'updated_by_id',
    ];

    protected $casts = [
        'ca_weight' => 'float',
        'exam_weight' => 'float',
        'pass_mark' => 'float',
        'grade_bands' => 'array',
        'assessment_columns' => 'array',
    ];

    public function updatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by_id');
    }
}
