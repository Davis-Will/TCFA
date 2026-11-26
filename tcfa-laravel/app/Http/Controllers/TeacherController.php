<?php

namespace App\Http\Controllers;

use App\Enums\RoleCode;
use App\Enums\UserStatus;
use App\Models\AcademicSession;
use App\Models\ClassArm;
use App\Models\Role;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\TeacherAssignment;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class TeacherController extends Controller
{
    /**
     * Display a listing of teachers, form teacher roles, and subject allocations.
     */
    public function index(Request $request): Response
    {
        $user = Auth::user();
        $schoolId = $user->school_id ?? \App\Models\School::first()?->id;

        $teachers = User::whereHas('role', fn ($q) => $q->whereIn('code', ['TEACHER', 'FORM_TEACHER']))
            ->with(['role'])
            ->latest()
            ->paginate(15)
            ->through(function ($t) {
                // Find classes where this teacher is form teacher
                $classesAsFormTeacher = SchoolClass::where('form_teacher_id', $t->id)->get(['id', 'name']);
                $armsAsClassTeacher = ClassArm::with('class')->where('class_teacher_id', $t->id)->get();
                $assignments = TeacherAssignment::with(['subject', 'class', 'arm'])->where('teacher_id', $t->id)->get();

                return [
                    'id' => $t->id,
                    'name' => $t->full_name,
                    'email' => $t->email,
                    'phone' => $t->phone ?? 'N/A',
                    'role' => $t->role?->name,
                    'roleCode' => $t->role?->code,
                    'status' => $t->status?->value ?? $t->status,
                    'formTeacherClasses' => $classesAsFormTeacher->map(fn ($c) => $c->name),
                    'classTeacherArms' => $armsAsClassTeacher->map(fn ($a) => "{$a->class?->name} ({$a->name})"),
                    'subjectAssignments' => $assignments->map(fn ($asg) => "{$asg->subject?->name} - {$asg->class?->name}"),
                    'createdAt' => $t->created_at->format('M d, Y'),
                ];
            });

        $classes = SchoolClass::with('arms')->where('is_active', true)->get();
        $subjects = Subject::where('is_active', true)->get(['id', 'name', 'class_id']);

        return Inertia::render('Teachers/Index', [
            'teachers' => $teachers,
            'classes' => $classes,
            'subjects' => $subjects,
        ]);
    }

    /**
     * Onboard a new teacher.
     */
    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'first_name' => 'required|string|max:100',
            'last_name' => 'required|string|max:100',
            'email' => 'required|email|unique:users,email',
            'phone' => 'nullable|string|max:20',
            'role_code' => 'required|in:TEACHER,FORM_TEACHER',
            'password' => 'required|string|min:8',
        ]);

        $user = Auth::user();
        $schoolId = $user->school_id ?? $request->input('school_id') ?? \App\Models\School::first()?->id;
        $role = Role::where('code', $validated['role_code'])->firstOrFail();

        $teacherUser = User::create([
            'id' => (string) Str::uuid(),
            'school_id' => $schoolId,
            'role_id' => $role->id,
            'first_name' => $validated['first_name'],
            'last_name' => $validated['last_name'],
            'email' => $validated['email'],
            'phone' => $validated['phone'] ?? null,
            'username' => strtolower($validated['first_name'] . '.' . $validated['last_name'] . rand(10, 99)),
            'password' => Hash::make($validated['password']),
            'status' => UserStatus::ACTIVE,
            'is_active' => true,
        ]);

        Teacher::create([
            'id' => (string) Str::uuid(),
            'user_id' => $teacherUser->id,
            'school_id' => $schoolId,
            'is_active' => true,
        ]);

        return back()->with('success', "Teacher {$teacherUser->full_name} registered successfully.");
    }

    /**
     * Assign a teacher as Form Teacher of a Class or Class Arm.
     */
    public function assignFormTeacher(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'teacher_id' => 'required|uuid|exists:users,id',
            'class_id' => 'required|uuid|exists:classes,id',
            'arm_id' => 'nullable|uuid|exists:class_arms,id',
        ]);

        if (!empty($validated['arm_id'])) {
            ClassArm::where('id', $validated['arm_id'])->update([
                'class_teacher_id' => $validated['teacher_id'],
            ]);
        } else {
            SchoolClass::where('id', $validated['class_id'])->update([
                'form_teacher_id' => $validated['teacher_id'],
            ]);
        }

        // Update teacher's role to FORM_TEACHER if not already
        $formTeacherRole = Role::where('code', RoleCode::FORM_TEACHER->value)->first();
        if ($formTeacherRole) {
            User::where('id', $validated['teacher_id'])->update([
                'role_id' => $formTeacherRole->id,
            ]);
        }

        return back()->with('success', 'Form Teacher assigned successfully.');
    }

    /**
     * Allocate a Subject Specialist to Class and Arm.
     */
    public function assignSubject(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'teacher_id' => 'required|uuid|exists:users,id',
            'subject_id' => 'required|uuid|exists:subjects,id',
            'class_id' => 'required|uuid|exists:classes,id',
            'arm_id' => 'nullable|uuid|exists:class_arms,id',
        ]);

        $user = Auth::user();
        $schoolId = $user->school_id ?? \App\Models\School::first()?->id;
        $activeSession = AcademicSession::where('is_current', true)->first();

        TeacherAssignment::updateOrCreate(
            [
                'subject_id' => $validated['subject_id'],
                'class_id' => $validated['class_id'],
                'arm_id' => $validated['arm_id'] ?? null,
            ],
            [
                'id' => (string) Str::uuid(),
                'school_id' => $schoolId,
                'teacher_id' => $validated['teacher_id'],
                'session_id' => $activeSession?->id,
                'is_active' => true,
            ]
        );

        return back()->with('success', 'Subject specialist allocated successfully.');
    }
}
