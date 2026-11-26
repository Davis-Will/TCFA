<?php

namespace App\Http\Controllers;

use App\Enums\RoleCode;
use App\Enums\UserStatus;
use App\Models\ClassArm;
use App\Models\Role;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class StudentController extends Controller
{
    /**
     * Display a listing of enrolled students.
     */
    public function index(Request $request): Response
    {
        $query = Student::with(['user', 'class', 'arm'])->latest();

        if ($request->filled('class_id')) {
            $query->where('class_id', $request->query('class_id'));
        }

        if ($request->filled('search')) {
            $search = $request->query('search');
            $query->where(function ($q) use ($search) {
                $q->where('admission_number', 'like', "%{$search}%")
                  ->orWhereHas('user', function ($uq) use ($search) {
                      $uq->where('first_name', 'like', "%{$search}%")
                         ->orWhere('last_name', 'like', "%{$search}%")
                         ->orWhere('email', 'like', "%{$search}%");
                  });
            });
        }

        $students = $query->paginate(15)->through(fn ($s) => [
            'id' => $s->id,
            'userId' => $s->user_id,
            'name' => $s->user?->full_name,
            'email' => $s->user?->email,
            'admissionNumber' => $s->admission_number ?? 'N/A',
            'gender' => $s->user?->gender?->value ?? 'N/A',
            'phone' => $s->user?->phone ?? 'N/A',
            'class' => $s->class?->name,
            'classId' => $s->class_id,
            'arm' => $s->arm?->name ?? 'Main Class',
            'status' => $s->user?->status?->value ?? $s->user?->status,
            'enrolledAt' => $s->created_at->format('M d, Y'),
        ]);

        $classes = SchoolClass::with('arms')->where('is_active', true)->get(['id', 'name']);

        return Inertia::render('Students/Index', [
            'students' => $students,
            'classes' => $classes,
            'filters' => $request->only(['class_id', 'search']),
        ]);
    }

    /**
     * Enroll a new student.
     */
    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'first_name' => 'required|string|max:100',
            'last_name' => 'required|string|max:100',
            'email' => 'required|email|unique:users,email',
            'admission_number' => 'required|string|max:50|unique:students,admission_number',
            'gender' => 'nullable|string|in:MALE,FEMALE,OTHER',
            'phone' => 'nullable|string|max:20',
            'class_id' => 'required|uuid|exists:classes,id',
            'arm_id' => 'nullable|uuid|exists:class_arms,id',
            'password' => 'required|string|min:6',
        ]);

        $user = Auth::user();
        $targetClass = SchoolClass::find($validated['class_id']);
        $schoolId = $user->school_id ?? $targetClass?->school_id ?? \App\Models\School::first()?->id;
        $studentRole = Role::where('code', RoleCode::STUDENT->value)->firstOrFail();

        $studentUser = User::create([
            'id' => (string) Str::uuid(),
            'school_id' => $schoolId,
            'role_id' => $studentRole->id,
            'first_name' => $validated['first_name'],
            'last_name' => $validated['last_name'],
            'email' => $validated['email'],
            'phone' => $validated['phone'] ?? null,
            'gender' => $validated['gender'] ?? null,
            'username' => strtolower($validated['admission_number']),
            'password' => Hash::make($validated['password']),
            'admission_number' => $validated['admission_number'],
            'status' => UserStatus::ACTIVE,
            'is_active' => true,
        ]);

        Student::create([
            'id' => (string) Str::uuid(),
            'user_id' => $studentUser->id,
            'school_id' => $schoolId,
            'class_id' => $validated['class_id'],
            'arm_id' => $validated['arm_id'] ?? null,
            'admission_number' => $validated['admission_number'],
            'is_active' => true,
        ]);

        return back()->with('success', "Student {$studentUser->full_name} enrolled successfully.");
    }
}
