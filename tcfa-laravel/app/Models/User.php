<?php

namespace App\Models;

use App\Enums\Gender;
use App\Enums\RoleCode;
use App\Enums\UserStatus;
use App\Traits\BelongsToSchool;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable, HasUuids, BelongsToSchool;

    protected $fillable = [
        'school_id',
        'role_id',
        'first_name',
        'last_name',
        'email',
        'phone',
        'username',
        'password',
        'avatar_url',
        'admission_number',
        'date_of_birth',
        'gender',
        'is_active',
        'status',
        'last_login_at',
        'password_changed_at',
        'failed_login_attempts',
        'locked_until',
        'must_change_password',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'gender' => Gender::class,
            'status' => UserStatus::class,
            'is_active' => 'boolean',
            'must_change_password' => 'boolean',
            'date_of_birth' => 'date',
            'last_login_at' => 'datetime',
            'password_changed_at' => 'datetime',
            'locked_until' => 'datetime',
        ];
    }

    public function getFullNameAttribute(): string
    {
        return "{$this->first_name} {$this->last_name}";
    }

    public function role(): BelongsTo
    {
        return $this->belongsTo(Role::class);
    }

    public function student(): HasOne
    {
        return $this->hasOne(Student::class);
    }

    public function teacher(): HasOne
    {
        return $this->hasOne(Teacher::class);
    }

    public function examAttempts(): HasMany
    {
        return $this->hasMany(ExamAttempt::class, 'student_id');
    }

    public function examsCreated(): HasMany
    {
        return $this->hasMany(Exam::class, 'created_by_id');
    }

    public function isSuperAdmin(): bool
    {
        return $this->role?->code === RoleCode::SUPER_ADMIN->value;
    }

    public function isSchoolAdmin(): bool
    {
        return $this->role?->code === RoleCode::SCHOOL_ADMIN->value;
    }

    public function isTeacher(): bool
    {
        return in_array($this->role?->code, [RoleCode::TEACHER->value, RoleCode::FORM_TEACHER->value]);
    }

    public function isStudent(): bool
    {
        return $this->role?->code === RoleCode::STUDENT->value;
    }

    public function hasPermission(string $permission): bool
    {
        if ($this->isSuperAdmin()) {
            return true;
        }

        $permissions = $this->role?->permissions ?? [];
        return in_array($permission, $permissions);
    }
}
