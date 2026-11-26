<?php

namespace App\Models\Scopes;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Scope;
use Illuminate\Support\Facades\Auth;

class SchoolScope implements Scope
{
    /**
     * Apply the scope to a given Eloquent query builder.
     */
    public function apply(Builder $builder, Model $model): void
    {
        if (Auth::hasUser()) {
            $user = Auth::user();
            
            // Super admin has global visibility across all schools
            if ($user->role?->code === 'SUPER_ADMIN' || $user->is_super_admin) {
                return;
            }

            if ($user->school_id) {
                $builder->where($model->qualifyColumn('school_id'), $user->school_id);
            }
        }
    }
}
