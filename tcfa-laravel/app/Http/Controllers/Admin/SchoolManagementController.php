<?php

namespace App\Http\Controllers\Admin;

use App\Enums\AcademicSessionStatus;
use App\Enums\RoleCode;
use App\Enums\TermStatus;
use App\Enums\UserStatus;
use App\Http\Controllers\Controller;
use App\Models\AcademicSession;
use App\Models\ClassArm;
use App\Models\Role;
use App\Models\School;
use App\Models\SchoolClass;
use App\Models\Term;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class SchoolManagementController extends Controller
{
    /**
     * Display listing of all schools and school academics management.
     */
    public function index(Request $request): Response
    {
        $allSchools = School::orderBy('name', 'asc')->get(['id', 'name', 'code', 'email', 'phone', 'address', 'motto', 'section', 'logo_url', 'is_active', 'created_at']);

        $selectedSchoolId = $request->query('school_id', $allSchools->first()?->id);
        $selectedSchool = null;
        $schoolTeachers = [];

        if ($selectedSchoolId) {
            $selectedSchool = School::with([
                'academicSessions' => function ($q) {
                    $q->with('terms')->orderBy('start_date', 'desc');
                },
                'classes' => function ($q) {
                    $q->with(['arms.classTeacher', 'formTeacher'])->orderBy('level_order', 'asc');
                },
            ])
            ->withCount(['students', 'teachers', 'classes', 'exams'])
            ->find($selectedSchoolId);

            if ($selectedSchool) {
                $schoolTeachers = User::where('school_id', $selectedSchool->id)
                    ->whereHas('role', fn ($q) => $q->whereIn('code', [RoleCode::TEACHER->value, RoleCode::SCHOOL_ADMIN->value]))
                    ->orderBy('first_name', 'asc')
                    ->get(['id', 'first_name', 'last_name', 'email'])
                    ->map(fn ($u) => [
                        'id' => $u->id,
                        'name' => $u->first_name . ' ' . $u->last_name,
                        'email' => $u->email,
                    ]);
            }
        }

        return Inertia::render('Admin/Schools/Index', [
            'schools' => $allSchools->map(fn ($s) => [
                'id' => $s->id,
                'name' => $s->name,
                'code' => $s->code,
                'email' => $s->email,
                'phone' => $s->phone,
                'address' => $s->address,
                'motto' => $s->motto,
                'section' => $s->section,
                'logoUrl' => $s->logo_url,
                'isActive' => (bool) $s->is_active,
                'createdAt' => $s->created_at?->format('M d, Y'),
            ]),
            'teachers' => $schoolTeachers,
            'selectedSchool' => $selectedSchool ? [
                'id' => $selectedSchool->id,
                'name' => $selectedSchool->name,
                'code' => $selectedSchool->code,
                'email' => $selectedSchool->email,
                'phone' => $selectedSchool->phone,
                'address' => $selectedSchool->address,
                'motto' => $selectedSchool->motto,
                'section' => $selectedSchool->section,
                'logoUrl' => $selectedSchool->logo_url,
                'isActive' => (bool) $selectedSchool->is_active,
                'studentsCount' => $selectedSchool->students_count,
                'teachersCount' => $selectedSchool->teachers_count,
                'classesCount' => $selectedSchool->classes_count,
                'examsCount' => $selectedSchool->exams_count,
                'sessions' => $selectedSchool->academicSessions->map(fn ($s) => [
                    'id' => $s->id,
                    'name' => $s->name,
                    'startDate' => $s->start_date ? $s->start_date->format('Y-m-d') : null,
                    'endDate' => $s->end_date ? $s->end_date->format('Y-m-d') : null,
                    'isCurrent' => (bool) $s->is_current,
                    'status' => $s->status instanceof AcademicSessionStatus ? $s->status->value : ($s->status ?? ($s->is_current ? 'ACTIVE' : 'UPCOMING')),
                    'terms' => $s->terms->map(fn ($t) => [
                        'id' => $t->id,
                        'name' => $t->name,
                        'sequence' => $t->sequence,
                        'startDate' => $t->start_date ? $t->start_date->format('Y-m-d') : null,
                        'endDate' => $t->end_date ? $t->end_date->format('Y-m-d') : null,
                        'isCurrent' => (bool) $t->is_current,
                        'status' => $t->status instanceof TermStatus ? $t->status->value : ($t->status ?? ($t->is_current ? 'ACTIVE' : 'UPCOMING')),
                    ]),
                ]),
                'classes' => $selectedSchool->classes->map(fn ($c) => [
                    'id' => $c->id,
                    'name' => $c->name,
                    'levelOrder' => $c->level_order,
                    'description' => $c->description,
                    'formTeacherId' => $c->form_teacher_id,
                    'formTeacher' => $c->formTeacher ? ($c->formTeacher->first_name . ' ' . $c->formTeacher->last_name) : null,
                    'isActive' => (bool) $c->is_active,
                    'arms' => $c->arms->map(fn ($a) => [
                        'id' => $a->id,
                        'name' => $a->name,
                        'classTeacherId' => $a->class_teacher_id,
                        'classTeacher' => $a->classTeacher ? ($a->classTeacher->first_name . ' ' . $a->classTeacher->last_name) : null,
                        'isActive' => (bool) $a->is_active,
                    ]),
                ]),
            ] : null,
            'selectedSchoolId' => $selectedSchoolId,
        ]);
    }

    /**
     * Store a newly created school & initialize primary school admin.
     */
    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'code' => 'required|string|max:50|unique:schools,code',
            'email' => 'required|email|unique:schools,email',
            'phone' => 'nullable|string|max:20',
            'address' => 'nullable|string|max:255',
            'motto' => 'nullable|string|max:255',
            'section' => 'nullable|string|max:100',
            'logo_url' => 'nullable|string',
            'admin_first_name' => 'required|string|max:100',
            'admin_last_name' => 'required|string|max:100',
            'admin_email' => 'required|email|unique:users,email',
            'admin_password' => 'required|string|min:8',
        ]);

        $school = School::create([
            'id' => (string) Str::uuid(),
            'name' => $validated['name'],
            'code' => strtoupper($validated['code']),
            'email' => $validated['email'],
            'phone' => $validated['phone'] ?? null,
            'address' => $validated['address'] ?? null,
            'motto' => $validated['motto'] ?? null,
            'section' => $validated['section'] ?? null,
            'logo_url' => $validated['logo_url'] ?? null,
            'is_active' => true,
        ]);

        // Create initial School Admin User
        $schoolAdminRole = Role::where('code', RoleCode::SCHOOL_ADMIN->value)->first();

        if ($schoolAdminRole) {
            User::create([
                'id' => (string) Str::uuid(),
                'school_id' => $school->id,
                'role_id' => $schoolAdminRole->id,
                'first_name' => $validated['admin_first_name'],
                'last_name' => $validated['admin_last_name'],
                'email' => $validated['admin_email'],
                'username' => strtolower($validated['code'] . '_admin'),
                'password' => Hash::make($validated['admin_password']),
                'status' => UserStatus::ACTIVE,
                'is_active' => true,
            ]);
        }

        // Create default academic session and terms for this new school
        $session = AcademicSession::create([
            'id' => (string) Str::uuid(),
            'school_id' => $school->id,
            'name' => date('Y') . '/' . (date('Y') + 1),
            'start_date' => now(),
            'end_date' => now()->addMonths(10),
            'status' => AcademicSessionStatus::ACTIVE,
            'is_current' => true,
        ]);

        Term::create([
            'id' => (string) Str::uuid(),
            'school_id' => $school->id,
            'session_id' => $session->id,
            'name' => 'First Term',
            'sequence' => 1,
            'status' => TermStatus::ACTIVE,
            'start_date' => now(),
            'end_date' => now()->addMonths(3),
            'is_current' => true,
        ]);

        return redirect()->route('admin.schools.index', ['school_id' => $school->id])
            ->with('success', "School '{$school->name}' provisioned with default session successfully.");
    }

    /**
     * Update School Profile & Branding.
     */
    public function update(Request $request, School $school): RedirectResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'code' => 'required|string|max:50|unique:schools,code,' . $school->id,
            'section' => 'nullable|string|max:100',
            'motto' => 'nullable|string|max:255',
            'phone' => 'nullable|string|max:20',
            'email' => 'required|email|unique:schools,email,' . $school->id,
            'address' => 'nullable|string|max:255',
            'logo_url' => 'nullable|string',
        ]);

        $school->update($validated);

        return back()->with('success', "School '{$school->name}' updated successfully.");
    }

    /**
     * Delete a School and all cascading records.
     */
    public function destroy(School $school): RedirectResponse
    {
        $name = $school->name;
        $school->delete();

        return redirect()->route('admin.schools.index')
            ->with('success', "School '{$name}' and all associated records deleted permanently.");
    }

    /**
     * Toggle school activation status.
     */
    public function toggleStatus(School $school): RedirectResponse
    {
        $school->update([
            'is_active' => !$school->is_active,
        ]);

        $status = $school->is_active ? 'activated' : 'suspended';
        return back()->with('success', "School '{$school->name}' has been {$status}.");
    }

    // ==================== SESSIONS CRUD ====================

    /**
     * Create Academic Session for a specific school.
     */
    public function createSession(Request $request, School $school): RedirectResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:50',
            'start_date' => 'nullable|date',
            'end_date' => 'nullable|date',
            'is_current' => 'boolean',
        ]);

        $isCurrent = $validated['is_current'] ?? false;

        if ($isCurrent) {
            AcademicSession::where('school_id', $school->id)->update([
                'is_current' => false,
                'status' => AcademicSessionStatus::COMPLETED,
            ]);
        }

        $session = AcademicSession::create([
            'id' => (string) Str::uuid(),
            'school_id' => $school->id,
            'name' => $validated['name'],
            'start_date' => $validated['start_date'] ?? now(),
            'end_date' => $validated['end_date'] ?? now()->addMonths(10),
            'status' => $isCurrent ? AcademicSessionStatus::ACTIVE : AcademicSessionStatus::UPCOMING,
            'is_current' => $isCurrent,
        ]);

        return back()->with('success', "Academic Session '{$session->name}' created for {$school->name}.");
    }

    /**
     * Update Academic Session.
     */
    public function updateSession(Request $request, School $school, AcademicSession $session): RedirectResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:50',
            'start_date' => 'nullable|date',
            'end_date' => 'nullable|date',
            'is_current' => 'boolean',
        ]);

        $isCurrent = $validated['is_current'] ?? false;

        if ($isCurrent && !$session->is_current) {
            AcademicSession::where('school_id', $school->id)->update([
                'is_current' => false,
                'status' => AcademicSessionStatus::COMPLETED,
            ]);
        }

        $session->update([
            'name' => $validated['name'],
            'start_date' => $validated['start_date'] ?? $session->start_date,
            'end_date' => $validated['end_date'] ?? $session->end_date,
            'is_current' => $isCurrent,
            'status' => $isCurrent ? AcademicSessionStatus::ACTIVE : ($session->is_current ? AcademicSessionStatus::COMPLETED : $session->status),
        ]);

        return back()->with('success', "Academic Session '{$session->name}' updated.");
    }

    /**
     * Delete Academic Session.
     */
    public function deleteSession(School $school, AcademicSession $session): RedirectResponse
    {
        $name = $session->name;
        $session->delete();

        return back()->with('success', "Academic Session '{$name}' deleted.");
    }

    /**
     * Activate Academic Session for a school.
     */
    public function activateSession(School $school, AcademicSession $session): RedirectResponse
    {
        AcademicSession::where('school_id', $school->id)->update([
            'is_current' => false,
            'status' => AcademicSessionStatus::COMPLETED,
        ]);
        $session->update([
            'is_current' => true,
            'status' => AcademicSessionStatus::ACTIVE,
        ]);

        return back()->with('success', "Academic Session '{$session->name}' is now current for {$school->name}.");
    }

    // ==================== TERMS CRUD ====================

    /**
     * Create Term under a Session for a school.
     */
    public function createTerm(Request $request, School $school, AcademicSession $session): RedirectResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:50',
            'start_date' => 'nullable|date',
            'end_date' => 'nullable|date',
            'is_current' => 'boolean',
        ]);

        $isCurrent = $validated['is_current'] ?? false;

        if ($isCurrent) {
            Term::where('school_id', $school->id)->update([
                'is_current' => false,
                'status' => TermStatus::COMPLETED,
            ]);
        }

        $termCount = Term::where('session_id', $session->id)->count();

        $term = Term::create([
            'id' => (string) Str::uuid(),
            'school_id' => $school->id,
            'session_id' => $session->id,
            'name' => $validated['name'],
            'sequence' => $termCount + 1,
            'status' => $isCurrent ? TermStatus::ACTIVE : TermStatus::UPCOMING,
            'start_date' => $validated['start_date'] ?? now(),
            'end_date' => $validated['end_date'] ?? now()->addMonths(3),
            'is_current' => $isCurrent,
        ]);

        return back()->with('success', "Term '{$term->name}' created under {$session->name}.");
    }

    /**
     * Update Term.
     */
    public function updateTerm(Request $request, School $school, Term $term): RedirectResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:50',
            'start_date' => 'nullable|date',
            'end_date' => 'nullable|date',
            'is_current' => 'boolean',
        ]);

        $isCurrent = $validated['is_current'] ?? false;

        if ($isCurrent && !$term->is_current) {
            Term::where('school_id', $school->id)->update([
                'is_current' => false,
                'status' => TermStatus::COMPLETED,
            ]);
        }

        $term->update([
            'name' => $validated['name'],
            'start_date' => $validated['start_date'] ?? $term->start_date,
            'end_date' => $validated['end_date'] ?? $term->end_date,
            'is_current' => $isCurrent,
            'status' => $isCurrent ? TermStatus::ACTIVE : ($term->is_current ? TermStatus::COMPLETED : $term->status),
        ]);

        return back()->with('success', "Term '{$term->name}' updated.");
    }

    /**
     * Delete Term.
     */
    public function deleteTerm(School $school, Term $term): RedirectResponse
    {
        $name = $term->name;
        $term->delete();

        return back()->with('success', "Term '{$name}' deleted.");
    }

    /**
     * Activate Term for a school.
     */
    public function activateTerm(School $school, Term $term): RedirectResponse
    {
        Term::where('school_id', $school->id)->update([
            'is_current' => false,
            'status' => TermStatus::COMPLETED,
        ]);
        $term->update([
            'is_current' => true,
            'status' => TermStatus::ACTIVE,
        ]);

        return back()->with('success', "Term '{$term->name}' is now the active current term for {$school->name}.");
    }

    // ==================== CLASSES CRUD ====================

    /**
     * Create Class for a school.
     */
    public function createClass(Request $request, School $school): RedirectResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:50',
            'level_order' => 'required|integer|min:1',
            'description' => 'nullable|string',
            'form_teacher_id' => 'nullable|uuid|exists:users,id',
        ]);

        $class = SchoolClass::create([
            'id' => (string) Str::uuid(),
            'school_id' => $school->id,
            'name' => $validated['name'],
            'level_order' => $validated['level_order'],
            'description' => $validated['description'] ?? null,
            'form_teacher_id' => $validated['form_teacher_id'] ?? null,
            'is_active' => true,
        ]);

        return back()->with('success', "Class '{$class->name}' added to {$school->name}.");
    }

    /**
     * Update Class.
     */
    public function updateClass(Request $request, School $school, SchoolClass $class): RedirectResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:50',
            'level_order' => 'required|integer|min:1',
            'description' => 'nullable|string',
            'form_teacher_id' => 'nullable|uuid|exists:users,id',
            'is_active' => 'boolean',
        ]);

        $class->update($validated);

        return back()->with('success', "Class '{$class->name}' updated.");
    }

    /**
     * Delete Class.
     */
    public function deleteClass(School $school, SchoolClass $class): RedirectResponse
    {
        $name = $class->name;
        $class->delete();

        return back()->with('success', "Class '{$name}' deleted.");
    }

    // ==================== CLASS ARMS CRUD ====================

    /**
     * Create Class Arm.
     */
    public function createArm(Request $request, School $school, SchoolClass $class): RedirectResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:20',
            'class_teacher_id' => 'nullable|uuid|exists:users,id',
        ]);

        ClassArm::create([
            'id' => (string) Str::uuid(),
            'class_id' => $class->id,
            'name' => trim($validated['name']),
            'class_teacher_id' => $validated['class_teacher_id'] ?? null,
            'is_active' => true,
        ]);

        return back()->with('success', "Arm '{$validated['name']}' added to {$class->name}.");
    }

    /**
     * Update Class Arm.
     */
    public function updateArm(Request $request, School $school, ClassArm $arm): RedirectResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:20',
            'class_teacher_id' => 'nullable|uuid|exists:users,id',
            'is_active' => 'boolean',
        ]);

        $arm->update($validated);

        return back()->with('success', "Arm '{$arm->name}' updated.");
    }

    /**
     * Delete Class Arm.
     */
    public function deleteArm(School $school, ClassArm $arm): RedirectResponse
    {
        $name = $arm->name;
        $arm->delete();

        return back()->with('success', "Class arm '{$name}' deleted.");
    }
}
