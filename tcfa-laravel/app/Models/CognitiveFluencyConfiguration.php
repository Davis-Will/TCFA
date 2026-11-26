<?php

namespace App\Models;

use App\Enums\FluencyConfigStatus;
use App\Traits\BelongsToSchool;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CognitiveFluencyConfiguration extends Model
{
    use HasFactory, HasUuids, BelongsToSchool;

    protected $fillable = [
        'version',
        'name',
        'scope',
        'school_id',
        'session_id',
        'term_id',
        'accuracy_weight',
        'speed_weight',
        'completion_weight',
        'consistency_weight',
        'grading_scale',
        'status',
        'effective_from',
        'effective_to',
        'created_by',
        'activated_at',
        'archived_at',
    ];

    protected $casts = [
        'accuracy_weight' => 'float',
        'speed_weight' => 'float',
        'completion_weight' => 'float',
        'consistency_weight' => 'float',
        'grading_scale' => 'array',
        'status' => FluencyConfigStatus::class,
        'effective_from' => 'datetime',
        'effective_to' => 'datetime',
        'activated_at' => 'datetime',
        'archived_at' => 'datetime',
    ];

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
