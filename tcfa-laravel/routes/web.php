<?php

use App\Http\Controllers\AiEssayGradingController;
use App\Http\Controllers\AnalyticsController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\ExamController;
use App\Http\Controllers\ExamTakingController;
use App\Http\Controllers\LearningMaterialController;
use App\Http\Controllers\QuestionController;
use App\Http\Controllers\ReportCardController;
use App\Http\Controllers\ResultCompositionController;
use App\Http\Controllers\SchoolClassController;
use App\Http\Controllers\StudentController;
use App\Http\Controllers\SubjectController;
use App\Http\Controllers\TeacherController;
use App\Models\Exam;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

use App\Http\Controllers\Admin\AiGradingAdminController;
use App\Http\Controllers\Admin\AuditLogController;
use App\Http\Controllers\Admin\LiveExamMonitorController;
use App\Http\Controllers\Admin\SchoolManagementController;
use App\Http\Controllers\Admin\SuperAdminDashboardController;
use App\Http\Controllers\Admin\SystemHealthController;

// Guest Authentication Routes
Route::middleware(['guest'])->group(function () {
    Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
    Route::post('/login', [AuthController::class, 'login']);
});

Route::post('/logout', [AuthController::class, 'logout'])->name('logout')->middleware('auth');

// Root Redirection
Route::get('/', function () {
    return redirect()->route('dashboard');
});

// Authenticated Application Routes
Route::middleware(['auth'])->group(function () {
    // 1. Executive & Academic Dashboard
    Route::get('/dashboard', function () {
        $user = auth()->user();
        if ($user && $user->isSuperAdmin()) {
            return redirect()->route('admin.dashboard');
        }

        $exams = Exam::with(['subject', 'class'])
            ->where('status', 'ACTIVE')
            ->latest()
            ->take(5)
            ->get()
            ->map(function ($exam) {
                return [
                    'id' => $exam->id,
                    'title' => $exam->title,
                    'subject' => $exam->subject?->name ?? 'General',
                    'class' => $exam->class?->name ?? 'All',
                    'durationMinutes' => round($exam->duration_seconds / 60),
                    'questionCount' => $exam->questions()->count(),
                ];
            });

        return Inertia::render('Dashboard', [
            'stats' => [
                'totalExams' => Exam::count(),
                'activeExams' => Exam::where('status', 'ACTIVE')->count(),
                'completedExams' => 148,
                'averageFluency' => 74.2,
            ],
            'upcomingExams' => $exams,
        ]);
    })->name('dashboard');

    // 1.5 Super Admin Control Center Routes
    Route::prefix('admin')->name('admin.')->group(function () {
        Route::get('/dashboard', [SuperAdminDashboardController::class, 'index'])->name('dashboard');
        // School CRUD
        Route::get('/schools', [SchoolManagementController::class, 'index'])->name('schools.index');
        Route::post('/schools', [SchoolManagementController::class, 'store'])->name('schools.store');
        Route::patch('/schools/{school}', [SchoolManagementController::class, 'update'])->name('schools.update');
        Route::delete('/schools/{school}', [SchoolManagementController::class, 'destroy'])->name('schools.destroy');
        Route::post('/schools/{school}/toggle-status', [SchoolManagementController::class, 'toggleStatus'])->name('schools.toggle-status');

        // Sessions CRUD
        Route::post('/schools/{school}/sessions', [SchoolManagementController::class, 'createSession'])->name('schools.sessions.create');
        Route::patch('/schools/{school}/sessions/{session}', [SchoolManagementController::class, 'updateSession'])->name('schools.sessions.update');
        Route::delete('/schools/{school}/sessions/{session}', [SchoolManagementController::class, 'deleteSession'])->name('schools.sessions.destroy');
        Route::post('/schools/{school}/sessions/{session}/activate', [SchoolManagementController::class, 'activateSession'])->name('schools.sessions.activate');

        // Terms CRUD
        Route::post('/schools/{school}/sessions/{session}/terms', [SchoolManagementController::class, 'createTerm'])->name('schools.terms.create');
        Route::patch('/schools/{school}/terms/{term}', [SchoolManagementController::class, 'updateTerm'])->name('schools.terms.update');
        Route::delete('/schools/{school}/terms/{term}', [SchoolManagementController::class, 'deleteTerm'])->name('schools.terms.destroy');
        Route::post('/schools/{school}/terms/{term}/activate', [SchoolManagementController::class, 'activateTerm'])->name('schools.terms.activate');

        // Classes CRUD
        Route::post('/schools/{school}/classes', [SchoolManagementController::class, 'createClass'])->name('schools.classes.create');
        Route::patch('/schools/{school}/classes/{class}', [SchoolManagementController::class, 'updateClass'])->name('schools.classes.update');
        Route::delete('/schools/{school}/classes/{class}', [SchoolManagementController::class, 'deleteClass'])->name('schools.classes.destroy');

        // Arms CRUD
        Route::post('/schools/{school}/classes/{class}/arms', [SchoolManagementController::class, 'createArm'])->name('schools.arms.create');
        Route::patch('/schools/{school}/arms/{arm}', [SchoolManagementController::class, 'updateArm'])->name('schools.arms.update');
        Route::delete('/schools/{school}/arms/{arm}', [SchoolManagementController::class, 'deleteArm'])->name('schools.arms.destroy');

        Route::get('/exams/live', [LiveExamMonitorController::class, 'index'])->name('exams.live');
        Route::get('/ai-grading', [AiGradingAdminController::class, 'index'])->name('ai-grading.index');
        Route::get('/system-health', [SystemHealthController::class, 'index'])->name('system-health.index');
        Route::get('/audit-logs', [AuditLogController::class, 'index'])->name('audit-logs.index');
    });

    // 2. Academic Structure & Class/Subject Management
    Route::get('/academics/classes', [SchoolClassController::class, 'index'])->name('academics.classes.index');
    Route::post('/academics/classes', [SchoolClassController::class, 'store'])->name('academics.classes.store');
    Route::post('/academics/classes/{class}/arms', [SchoolClassController::class, 'addArm'])->name('academics.classes.arms.add');
    Route::get('/academics/subjects', [SubjectController::class, 'index'])->name('academics.subjects.index');
    Route::post('/academics/subjects', [SubjectController::class, 'store'])->name('academics.subjects.store');
    Route::patch('/academics/subjects/{subject}', [SubjectController::class, 'update'])->name('academics.subjects.update');
    Route::delete('/academics/subjects/{subject}', [SubjectController::class, 'destroy'])->name('academics.subjects.destroy');
    Route::post('/academics/subjects/{subject}/toggle-active', [SubjectController::class, 'toggleActive'])->name('academics.subjects.toggle-active');
    Route::post('/academics/subjects/{subject}/assign-teacher', [SubjectController::class, 'assignTeacher'])->name('academics.subjects.assign-teacher');
    Route::delete('/academics/subjects/assignments/{assignment}', [SubjectController::class, 'unassignTeacher'])->name('academics.subjects.unassign-teacher');

    // 3. User Rosters & Identity
    Route::get('/teachers', [TeacherController::class, 'index'])->name('teachers.index');
    Route::post('/teachers', [TeacherController::class, 'store'])->name('teachers.store');
    Route::post('/teachers/assign-form-teacher', [TeacherController::class, 'assignFormTeacher'])->name('teachers.assign-form-teacher');
    Route::post('/teachers/assign-subject', [TeacherController::class, 'assignSubject'])->name('teachers.assign-subject');
    Route::get('/students', [StudentController::class, 'index'])->name('students.index');
    Route::post('/students', [StudentController::class, 'store'])->name('students.store');

    // 4. Learning Management (LMS)
    Route::get('/learning/materials', [LearningMaterialController::class, 'index'])->name('learning.materials.index');
    Route::post('/learning/materials', [LearningMaterialController::class, 'store'])->name('learning.materials.store');

    // 5. Assessment & Examination Management
    Route::resource('exams', ExamController::class)->only(['index', 'create', 'store', 'show']);
    Route::post('/exams/{exam}/publish', [ExamController::class, 'publish'])->name('exams.publish');

    // 6. Question Engine & Authoring
    Route::get('/exams/{exam}/questions', [QuestionController::class, 'index'])->name('exams.questions.index');
    Route::post('/exams/{exam}/questions', [QuestionController::class, 'store'])->name('exams.questions.store');
    Route::delete('/questions/{question}', [QuestionController::class, 'destroy'])->name('questions.destroy');

    // 7. Polymorphic Exam Taking Engine (Constitution Ch. 19 & Timers)
    Route::get('/exams/{exam}/start', [ExamTakingController::class, 'start'])->name('exams.start');
    Route::get('/exams/attempts/{attempt}', [ExamTakingController::class, 'take'])->name('exams.take');
    Route::post('/exams/attempts/{attempt}/submit-question', [ExamTakingController::class, 'submitQuestion'])->name('exams.questions.submit');
    Route::get('/exams/attempts/{attempt}/result', [ExamTakingController::class, 'result'])->name('exams.result');

    // 8. Intelligent Grading & Teacher Review Queue (AI Assisted)
    Route::get('/grading/review', [AiEssayGradingController::class, 'reviewQueue'])->name('grading.review');
    Route::post('/grading/essay/{answer}/ai-evaluate', [AiEssayGradingController::class, 'evaluateWithAi'])->name('grading.essay.ai-evaluate');
    Route::post('/grading/essay/{answer}/review', [AiEssayGradingController::class, 'submitTeacherReview'])->name('grading.essay.review');

    // 9. Dynamic Result Composition Engine (CA + Exam -> 100%)
    Route::get('/grading/results', [ResultCompositionController::class, 'index'])->name('grading.results.index');
    Route::post('/grading/policy', [ResultCompositionController::class, 'updatePolicy'])->name('grading.policy.update');

    // 10. Official Terminal Report Cards
    Route::get('/reports/students/{student}/terminal-report', [ReportCardController::class, 'show'])->name('reports.student.terminal');

    // 11. Academic & Cognitive Analytics
    Route::get('/analytics', [AnalyticsController::class, 'index'])->name('analytics.index');
});
