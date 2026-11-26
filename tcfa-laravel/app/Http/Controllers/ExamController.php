<?php

namespace App\Http\Controllers;

use App\Enums\AssessmentScoringMode;
use App\Enums\AssessmentType;
use App\Enums\ExamStatus;
use App\Models\AcademicSession;
use App\Models\Exam;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\Term;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;

class ExamController extends Controller
{
    /**
     * Display a listing of exams.
     */
    public function index(Request $request): Response
    {
        $user = Auth::user();

        $query = Exam::with(['subject', 'class', 'teacher', 'term'])
            ->withCount('questions', 'attempts')
            ->latest();

        // Scope to teacher if role is teacher
        if ($user->isTeacher()) {
            $query->where('teacher_id', $user->id);
        }

        $exams = $query->paginate(15)->through(function ($exam) {
            return [
                'id' => $exam->id,
                'title' => $exam->title,
                'subject' => $exam->subject?->name,
                'class' => $exam->class?->name,
                'status' => $exam->status?->value ?? $exam->status,
                'totalMarks' => $exam->total_marks,
                'durationMinutes' => round($exam->duration_seconds / 60),
                'perQuestionTimeSeconds' => $exam->per_question_time_seconds,
                'questionsCount' => $exam->questions_count,
                'attemptsCount' => $exam->attempts_count,
                'createdAt' => $exam->created_at->format('M d, Y'),
            ];
        });

        return Inertia::render('Exams/Index', [
            'exams' => $exams,
        ]);
    }

    /**
     * Show the form for creating a new exam.
     */
    public function create(): Response
    {
        $schoolId = Auth::user()->school_id;

        return Inertia::render('Exams/Create', [
            'classes' => SchoolClass::where('is_active', true)->get(['id', 'name']),
            'subjects' => Subject::where('is_active', true)->get(['id', 'name', 'class_id']),
            'sessions' => AcademicSession::where('is_current', true)->get(['id', 'name']),
            'terms' => Term::where('is_current', true)->get(['id', 'name', 'session_id']),
            'assessmentTypes' => array_column(AssessmentType::cases(), 'value'),
            'scoringModes' => array_column(AssessmentScoringMode::cases(), 'value'),
        ]);
    }

    /**
     * Store a newly created exam in storage.
     */
    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'subject_id' => 'required|uuid|exists:subjects,id',
            'class_id' => 'required|uuid|exists:classes,id',
            'class_arm_id' => 'nullable|uuid|exists:class_arms,id',
            'session_id' => 'required|uuid|exists:academic_sessions,id',
            'term_id' => 'required|uuid|exists:terms,id',
            'assessment_type' => 'required|string',
            'scoring_mode' => 'nullable|string',
            'duration_seconds' => 'required|integer|min:30',
            'per_question_timers' => 'nullable|boolean',
            'per_question_time_seconds' => 'nullable|integer|min:5',
            'pass_mark' => 'nullable|numeric|min:0|max:100',
            'correct_score' => 'nullable|numeric|min:0',
            'wrong_deduction' => 'nullable|numeric|min:0',
            'timeout_score' => 'nullable|numeric|min:0',
            'speed_bonus_enabled' => 'nullable|boolean',
            'shuffle_questions' => 'nullable|boolean',
            'shuffle_options' => 'nullable|boolean',
            'has_password' => 'nullable|boolean',
            'access_password' => 'nullable|string|max:50',
            'instructions' => 'nullable|string',
            'description' => 'nullable|string',
        ]);

        $user = Auth::user();
        $targetClass = SchoolClass::find($validated['class_id']);
        $schoolId = $user->school_id ?? $targetClass?->school_id ?? \App\Models\School::first()?->id;

        $exam = Exam::create([
            ...$validated,
            'school_id' => $schoolId,
            'teacher_id' => $user->id,
            'created_by_id' => $user->id,
            'status' => ExamStatus::DRAFT,
            'total_marks' => 0,
        ]);

        return redirect()->route('exams.questions.index', $exam->id)
            ->with('success', 'Exam created successfully! Now add your questions.');
    }

    /**
     * Publish an exam.
     */
    public function publish(Exam $exam): RedirectResponse
    {
        if ($exam->questions()->count() === 0) {
            return back()->with('error', 'Cannot publish an exam without questions.');
        }

        $totalMarks = $exam->questions()->sum('marks');

        $exam->update([
            'status' => ExamStatus::ACTIVE,
            'total_marks' => $totalMarks,
        ]);

        return back()->with('success', 'Exam published and activated for students!');
    }
}
