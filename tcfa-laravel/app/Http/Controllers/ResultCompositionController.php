<?php

namespace App\Http\Controllers;

use App\Models\AcademicGradingPolicy;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\Term;
use App\Services\ResultCompositionService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;

class ResultCompositionController extends Controller
{
    public function __construct(private ResultCompositionService $resultService)
    {
    }

    /**
     * Display Class Result Composition & Terminal Sheet.
     */
    public function index(Request $request): Response
    {
        $defaultSchool = \App\Models\School::first();
        $schoolId = Auth::user()->school_id ?? $defaultSchool?->id;
        $classes = SchoolClass::where('is_active', true)->get(['id', 'name', 'school_id']);
        $subjects = Subject::where('is_active', true)->get(['id', 'name', 'class_id']);
        $terms = Term::where('is_current', true)->get(['id', 'name']);

        $selectedClassId = $request->query('class_id', $classes->first()?->id);
        $selectedSubjectId = $request->query('subject_id', $subjects->where('class_id', $selectedClassId)->first()?->id);
        $selectedTermId = $request->query('term_id', $terms->first()?->id);

        if ($selectedClassId) {
            $currentClass = $classes->firstWhere('id', $selectedClassId);
            if ($currentClass && $currentClass->school_id) {
                $schoolId = $currentClass->school_id;
            }
        }

        $results = collect();
        if ($selectedClassId && $selectedSubjectId && $selectedTermId) {
            $results = $this->resultService->computeClassSubjectResults(
                $selectedClassId,
                $selectedSubjectId,
                $selectedTermId
            );
        }

        $policy = null;
        if ($schoolId) {
            $policy = AcademicGradingPolicy::firstOrCreate(
                ['school_id' => $schoolId],
                [
                    'ca_weight' => 30,
                    'exam_weight' => 70,
                    'pass_mark' => 50,
                    'grade_bands' => [
                        ['from' => 80, 'to' => 100, 'grade' => 'A1', 'remark' => 'Distinction'],
                        ['from' => 70, 'to' => 79, 'grade' => 'B2', 'remark' => 'Very Good'],
                        ['from' => 60, 'to' => 69, 'grade' => 'C4', 'remark' => 'Credit'],
                        ['from' => 50, 'to' => 59, 'grade' => 'C6', 'remark' => 'Credit'],
                        ['from' => 45, 'to' => 49, 'grade' => 'D7', 'remark' => 'Pass'],
                        ['from' => 40, 'to' => 44, 'grade' => 'E8', 'remark' => 'Pass'],
                        ['from' => 0, 'to' => 39, 'grade' => 'F9', 'remark' => 'Fail'],
                    ],
                ]
            );
        }

        return Inertia::render('Grading/Results', [
            'classes' => $classes,
            'subjects' => $subjects,
            'terms' => $terms,
            'selectedClassId' => $selectedClassId,
            'selectedSubjectId' => $selectedSubjectId,
            'selectedTermId' => $selectedTermId,
            'results' => $results,
            'policy' => $policy,
        ]);
    }

    /**
     * Update School-Wide Result Composition Policy (CA % vs Exam %).
     */
    public function updatePolicy(Request $request): RedirectResponse
    {
        $schoolId = Auth::user()->school_id ?? \App\Models\School::first()?->id;

        $validated = $request->validate([
            'ca_weight' => 'required|numeric|min:0|max:100',
            'exam_weight' => 'required|numeric|min:0|max:100',
            'pass_mark' => 'required|numeric|min:0|max:100',
            'grade_bands' => 'required|array',
        ]);

        if (round($validated['ca_weight'] + $validated['exam_weight']) !== 100.0) {
            return back()->with('error', 'CA weight and Examination weight must sum to exactly 100%.');
        }

        AcademicGradingPolicy::updateOrCreate(
            ['school_id' => $schoolId],
            $validated
        );

        return back()->with('success', 'School result composition formula updated successfully.');
    }
}
