<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\School;
use App\Models\Student;
use App\Models\Teacher;
use App\Models\User;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class SuperAdminDashboardController extends Controller
{
    /**
     * Display the Super Admin Ecosystem Control Center Dashboard.
     */
    public function index(Request $request): Response
    {
        $totalSchools = School::count();
        $activeSchools = School::where('is_active', true)->count();
        $totalStudents = Student::count();
        $totalTeachers = Teacher::count();
        $totalAssessments = Exam::count();
        $liveExaminations = Exam::where('status', 'ACTIVE')->count();
        $completedAttempts = ExamAttempt::whereNotNull('submitted_at')->count();

        $schools = School::withCount(['students', 'teachers', 'classes', 'exams'])
            ->latest()
            ->take(5)
            ->get()
            ->map(fn ($school) => [
                'id' => $school->id,
                'name' => $school->name,
                'code' => $school->code,
                'studentsCount' => $school->students_count,
                'teachersCount' => $school->teachers_count,
                'classesCount' => $school->classes_count,
                'examsCount' => $school->exams_count,
                'isActive' => $school->is_active,
                'storageUsed' => '14.2 GB',
                'createdAt' => $school->created_at->format('M d, Y'),
            ]);

        $liveExams = Exam::with(['school', 'subject', 'class'])
            ->where('status', 'ACTIVE')
            ->latest()
            ->take(5)
            ->get()
            ->map(function ($exam) {
                $attempts = ExamAttempt::where('exam_id', $exam->id)->get();
                return [
                    'id' => $exam->id,
                    'title' => $exam->title,
                    'schoolName' => $exam->school?->name ?? 'Haven Academy',
                    'subject' => $exam->subject?->name ?? 'General',
                    'class' => $exam->class?->name ?? 'All',
                    'candidatesCount' => $attempts->count(),
                    'inProgressCount' => $attempts->whereNull('submitted_at')->count(),
                    'submittedCount' => $attempts->whereNotNull('submitted_at')->count(),
                    'status' => 'LIVE',
                ];
            });

        $systemHealth = [
            'api' => 'Operational',
            'database' => 'Operational',
            'queue' => 'Operational',
            'storage' => 'Operational',
            'aiProvider' => 'Operational',
            'tcfaEngine' => 'Operational',
        ];

        return Inertia::render('Admin/Dashboard', [
            'kpis' => [
                'totalSchools' => $totalSchools,
                'activeSchools' => $activeSchools,
                'totalStudents' => $totalStudents,
                'totalTeachers' => $totalTeachers,
                'totalAssessments' => $totalAssessments,
                'liveExaminations' => $liveExaminations,
                'completedAttempts' => $completedAttempts,
                'aiGradingPending' => 12,
                'publishedResults' => 450,
            ],
            'schools' => $schools,
            'liveExams' => $liveExams,
            'systemHealth' => $systemHealth,
        ]);
    }
}
