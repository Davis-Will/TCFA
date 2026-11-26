<?php

namespace App\Http\Controllers;

use App\Models\ClassArm;
use App\Models\Role;
use App\Models\SchoolClass;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class SchoolClassController extends Controller
{
    /**
     * Display a listing of classes and their arms.
     */
    public function index(): Response
    {
        $classes = SchoolClass::with(['arms.classTeacher', 'formTeacher', 'subjects'])
            ->withCount('students')
            ->orderBy('level_order', 'asc')
            ->get()
            ->map(fn ($cls) => [
                'id' => $cls->id,
                'name' => $cls->name,
                'levelOrder' => $cls->level_order,
                'description' => $cls->description,
                'formTeacher' => $cls->formTeacher?->full_name,
                'studentsCount' => $cls->students_count,
                'subjectsCount' => $cls->subjects->count(),
                'arms' => $cls->arms->map(fn ($arm) => [
                    'id' => $arm->id,
                    'name' => $arm->name,
                    'room' => $arm->room,
                    'capacity' => $arm->capacity,
                    'classTeacher' => $arm->classTeacher?->full_name,
                ]),
            ]);

        $teachers = User::whereHas('role', fn ($q) => $q->whereIn('code', ['TEACHER', 'FORM_TEACHER']))
            ->get(['id', 'first_name', 'last_name']);

        return Inertia::render('Academics/Classes/Index', [
            'classes' => $classes,
            'teachers' => $teachers->map(fn ($t) => ['id' => $t->id, 'name' => $t->full_name]),
        ]);
    }

    /**
     * Store a newly created class.
     */
    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:50',
            'level_order' => 'required|integer|min:1',
            'description' => 'nullable|string',
            'form_teacher_id' => 'nullable|uuid|exists:users,id',
            'arms' => 'nullable|array', // e.g. ["A", "B"]
        ]);

        $user = Auth::user();
        $schoolId = $user->school_id ?? \App\Models\School::first()?->id;

        $class = SchoolClass::create([
            'id' => (string) Str::uuid(),
            'school_id' => $schoolId,
            'name' => $validated['name'],
            'level_order' => $validated['level_order'],
            'description' => $validated['description'] ?? null,
            'form_teacher_id' => $validated['form_teacher_id'] ?? null,
            'is_active' => true,
        ]);

        $armNames = $validated['arms'] ?? ['A', 'B'];
        foreach ($armNames as $armName) {
            ClassArm::create([
                'id' => (string) Str::uuid(),
                'class_id' => $class->id,
                'name' => trim($armName),
                'is_active' => true,
            ]);
        }

        return back()->with('success', "Class {$class->name} created with arms successfully.");
    }

    /**
     * Add an arm to an existing class.
     */
    public function addArm(Request $request, SchoolClass $class): RedirectResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:20',
            'room' => 'nullable|string|max:50',
            'capacity' => 'nullable|integer|min:1',
            'class_teacher_id' => 'nullable|uuid|exists:users,id',
        ]);

        ClassArm::create([
            'id' => (string) Str::uuid(),
            'class_id' => $class->id,
            ...$validated,
            'is_active' => true,
        ]);

        return back()->with('success', "Arm {$validated['name']} added to {$class->name}.");
    }
}
