<?php

namespace App\Models;

use App\Enums\MaterialType;
use App\Traits\BelongsToSchool;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class LearningMaterial extends Model
{
    use HasFactory, HasUuids, BelongsToSchool;

    protected $fillable = [
        'school_id',
        'session_id',
        'term_id',
        'class_id',
        'arm_id',
        'subject_id',
        'folder',
        'title',
        'description',
        'content',
        'material_type',
        'current_version',
        'is_published',
        'created_by_id',
    ];

    protected $casts = [
        'material_type' => MaterialType::class,
        'current_version' => 'integer',
        'is_published' => 'boolean',
    ];

    public function session(): BelongsTo
    {
        return $this->belongsTo(AcademicSession::class, 'session_id');
    }

    public function term(): BelongsTo
    {
        return $this->belongsTo(Term::class);
    }

    public function class(): BelongsTo
    {
        return $this->belongsTo(SchoolClass::class, 'class_id');
    }

    public function arm(): BelongsTo
    {
        return $this->belongsTo(ClassArm::class, 'arm_id');
    }

    public function subject(): BelongsTo
    {
        return $this->belongsTo(Subject::class);
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_id');
    }

    public function versions(): HasMany
    {
        return $this->hasMany(LearningMaterialVersion::class, 'material_id');
    }
}
