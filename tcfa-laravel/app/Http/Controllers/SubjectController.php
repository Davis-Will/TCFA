<?php

namespace App\Http\Controllers;

use App\Enums\RoleCode;
use App\Models\AcademicSession;
use App\Models\ClassArm;
use App\Models\School;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\TeacherAssignment;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class SubjectController extends Controller
{
    /**
     * Display a listing of subjects with teacher allocations.
     */
    public function index(Request $request): Response
    {
        $user = Auth::user();
        $isSuperAdmin = $user && $user->role && $user->role->code === RoleCode::SUPER_ADMIN->value;

        $schools = [];
        if ($isSuperAdmin) {
            $schools = School::orderBy('name', 'asc')->get(['id', 'name', 'code']);
        }

        // Determine active school
        $schoolId = $request->query('school_id');
        if (!$schoolId) {
            $schoolId = $user->school_id ?? ($schools->first()?->id ?? School::first()?->id);
        }

        $classId = $request->query('class_id');
        $search = $request->query('search');

        // Query subjects for the school
        $query = Subject::with([
            'class',
            'exams',
            'teacherAssignments' => function ($q) {
                $q->with(['teacher', 'class', 'arm'])->orderBy('created_at', 'desc');
            },
        ])
        ->where('school_id', $schoolId);

        if ($classId && $classId !== 'all') {
            $query->where('class_id', $classId);
        }

        if ($search) {
            $query->where('name', 'like', '%' . trim($search) . '%');
        }

        $subjects = $query->orderBy('name', 'asc')->get()->map(function ($sub) {
            return [
                'id' => $sub->id,
                'name' => $sub->name,
                'description' => $sub->description,
                'isActive' => (bool) $sub->is_active,
                'class' => $sub->class ? [
                    'id' => $sub->class->id,
                    'name' => $sub->class->name,
                    'levelOrder' => $sub->class->level_order,
                ] : null,
                'examsCount' => $sub->exams->count(),
                'teacherAssignments' => $sub->teacherAssignments->map(function ($ta) {
                    return [
                        'id' => $ta->id,
                        'isActive' => (bool) $ta->is_active,
                        'teacher' => $ta->teacher ? [
                            'id' => $ta->teacher->id,
                            'firstName' => $ta->teacher->first_name,
                            'lastName' => $ta->teacher->last_name,
                            'name' => $ta->teacher->full_name,
                            'email' => $ta->teacher->email,
                        ] : null,
                        'class' => $ta->class ? [
                            'id' => $ta->class->id,
                            'name' => $ta->class->name,
                        ] : null,
                        'arm' => $ta->arm ? [
                            'id' => $ta->arm->id,
                            'name' => $ta->arm->name,
                        ] : null,
                    ];
                }),
            ];
        });

        // Classes for the active school
        $classes = SchoolClass::with('arms')
            ->where('school_id', $schoolId)
            ->where('is_active', true)
            ->orderBy('level_order', 'asc')
            ->get()
            ->map(fn ($c) => [
                'id' => $c->id,
                'name' => $c->name,
                'levelOrder' => $c->level_order,
                'arms' => $c->arms->map(fn ($a) => [
                    'id' => $a->id,
                    'name' => $a->name,
                ]),
            ]);

        // Teachers for the active school
        $teachers = User::where('school_id', $schoolId)
            ->whereHas('role', fn ($q) => $q->whereIn('code', [RoleCode::TEACHER->value, RoleCode::FORM_TEACHER->value, RoleCode::SCHOOL_ADMIN->value]))
            ->orderBy('first_name', 'asc')
            ->get(['id', 'first_name', 'last_name', 'email'])
            ->map(fn ($t) => [
                'id' => $t->id,
                'firstName' => $t->first_name,
                'lastName' => $t->last_name,
                'name' => $t->first_name . ' ' . $t->last_name,
                'email' => $t->email,
            ]);

        return Inertia::render('Academics/Subjects/Index', [
            'subjects' => $subjects,
            'schools' => $schools,
            'classes' => $classes,
            'teachers' => $teachers,
            'filters' => [
                'school_id' => $schoolId,
                'class_id' => $classId ?? '',
                'search' => $search ?? '',
            ],
        ]);
    }

    /**
     * Store a new subject for a class.
     */
    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:100',
            'class_id' => 'required|uuid|exists:classes,id',
            'school_id' => 'nullable|uuid|exists:schools,id',
            'description' => 'nullable|string',
            'teacher_id' => 'nullable|uuid|exists:users,id',
            'arm_id' => 'nullable|uuid|exists:class_arms,id',
        ]);

        $user = Auth::user();
        $targetClass = SchoolClass::findOrFail($validated['class_id']);
        $schoolId = $validated['school_id'] ?? $targetClass->school_id ?? $user->school_id;

        $subject = Subject::create([
            'id' => (string) Str::uuid(),
            'school_id' => $schoolId,
            'class_id' => $validated['class_id'],
            'name' => trim($validated['name']),
            'description' => $validated['description'] ?? null,
            'is_active' => true,
        ]);

        if (!empty($validated['teacher_id'])) {
            $activeSession = AcademicSession::where('school_id', $schoolId)->where('is_current', true)->first();

            TeacherAssignment::create([
                'id' => (string) Str::uuid(),
                'school_id' => $schoolId,
                'teacher_id' => $validated['teacher_id'],
                'subject_id' => $subject->id,
                'class_id' => $validated['class_id'],
                'arm_id' => $validated['arm_id'] ?? null,
                'session_id' => $activeSession?->id,
                'is_active' => true,
            ]);
        }

        return back()->with('success', "Subject '{$subject->name}' added to {$targetClass->name} successfully.");
    }

    /**
     * Update an existing subject.
     */
    public function update(Request $request, Subject $subject): RedirectResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:100',
            'class_id' => 'required|uuid|exists:classes,id',
            'description' => 'nullable|string',
            'is_active' => 'boolean',
        ]);

        $subject->update([
            'name' => trim($validated['name']),
            'class_id' => $validated['class_id'],
            'description' => $validated['description'] ?? null,
            'is_active' => $validated['is_active'] ?? $subject->is_active,
        ]);

        return back()->with('success', "Subject '{$subject->name}' updated successfully.");
    }

    /**
     * Delete a subject.
     */
    public function destroy(Subject $subject): RedirectResponse
    {
        $name = $subject->name;
        $subject->delete();

        return back()->with('success', "Subject '{$name}' deleted successfully.");
    }

    /**
     * Toggle subject active status.
     */
    public function toggleActive(Subject $subject): RedirectResponse
    {
        $subject->update([
            'is_active' => !$subject->is_active,
        ]);

        $status = $subject->is_active ? 'activated' : 'deactivated';
        return back()->with('success', "Subject '{$subject->name}' has been {$status}.");
    }

    /**
     * Assign a teacher to a subject for a class/arm.
     */
    public function assignTeacher(Request $request, Subject $subject): RedirectResponse
    {
        $validated = $request->validate([
            'teacher_id' => 'required|uuid|exists:users,id',
            'class_id' => 'required|uuid|exists:classes,id',
            'arm_id' => 'nullable|uuid|exists:class_arms,id',
        ]);

        $activeSession = AcademicSession::where('school_id', $subject->school_id)->where('is_current', true)->first();

        TeacherAssignment::updateOrCreate(
            [
                'school_id' => $subject->school_id,
                'teacher_id' => $validated['teacher_id'],
                'subject_id' => $subject->id,
                'class_id' => $validated['class_id'],
                'arm_id' => $validated['arm_id'] ?? null,
            ],
            [
                'id' => (string) Str::uuid(),
                'session_id' => $activeSession?->id,
                'is_active' => true,
            ]
        );

        $teacher = User::find($validated['teacher_id']);
        return back()->with('success', "Teacher {$teacher?->full_name} assigned to {$subject->name}.");
    }

    /**
     * Unassign a teacher from a subject.
     */
    public function unassignTeacher(TeacherAssignment $assignment): RedirectResponse
    {
        $assignment->delete();

        return back()->with('success', "Teacher allocation removed successfully.");
    }
}
