<?php

namespace App\Http\Controllers;

use App\Models\CognitiveResult;
use App\Models\School;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\Term;
use App\Services\ResultCompositionService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;

class ReportCardController extends Controller
{
    public function __construct(private ResultCompositionService $resultService)
    {
    }

    /**
     * Display student terminal report card.
     */
    public function show(Request $request, Student $student): Response
    {
        $student->load(['user', 'class.subjects', 'arm', 'school']);
        $term = Term::where('is_current', true)->firstOrFail();
        $school = $student->school;
        $class = $student->class;

        $subjectResults = [];
        $totalAggregateMarks = 0;

        foreach ($class->subjects as $subject) {
            $classResults = $this->resultService->computeClassSubjectResults(
                $class->id,
                $subject->id,
                $term->id
            );

            $studentResult = $classResults->firstWhere('studentId', $student->user_id);

            $subjectResults[] = [
                'subjectName' => $subject->name,
                'caScore' => $studentResult['caScore'] ?? 0,
                'examScore' => $studentResult['examScore'] ?? 0,
                'totalScore' => $studentResult['totalScore'] ?? 0,
                'grade' => $studentResult['grade'] ?? 'N/A',
                'remark' => $studentResult['remark'] ?? 'N/A',
                'position' => $studentResult['position'] ?? '-',
            ];

            $totalAggregateMarks += ($studentResult['totalScore'] ?? 0);
        }

        $subjectCount = count($subjectResults);
        $averagePercentage = $subjectCount > 0 ? round($totalAggregateMarks / $subjectCount, 1) : 0;

        // Cognitive Fluency summary for student
        $cognitiveResult = CognitiveResult::where('student_id', $student->user_id)
            ->latest('computed_at')
            ->first();

        return Inertia::render('Reports/TerminalReportCard', [
            'student' => [
                'id' => $student->id,
                'name' => $student->user?->full_name,
                'admissionNumber' => $student->admission_number,
                'class' => $class->name,
                'arm' => $student->arm?->name ?? 'All',
            ],
            'school' => [
                'name' => $school->name,
                'motto' => $school->motto,
                'address' => $school->address,
                'phone' => $school->phone,
            ],
            'term' => [
                'name' => $term->name,
                'session' => $term->session?->name ?? '2026/2027',
            ],
            'subjectResults' => $subjectResults,
            'summary' => [
                'totalAggregate' => $totalAggregateMarks,
                'averagePercentage' => $averagePercentage,
                'cognitiveFluency' => $cognitiveResult ? [
                    'fluencyLevel' => $cognitiveResult->fluency_level?->value ?? $cognitiveResult->fluency_level,
                    'accuracy' => round($cognitiveResult->accuracy),
                    'speedSeconds' => round($cognitiveResult->speed_seconds, 1),
                ] : null,
            ],
        ]);
    }
}
