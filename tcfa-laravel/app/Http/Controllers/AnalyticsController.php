<?php

namespace App\Http\Controllers;

use App\Models\CognitiveResult;
use App\Models\ExamAttempt;
use App\Models\StudentTermSummary;
use App\Models\StudentTimeline;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;

class AnalyticsController extends Controller
{
    /**
     * Display Cognitive Fluency Analytics & Insights Dashboard.
     */
    public function index(): Response
    {
        $user = Auth::user();

        $fluencyDistribution = CognitiveResult::selectRaw('fluency_level, count(*) as count')
            ->groupBy('fluency_level')
            ->get();

        $recentAttempts = ExamAttempt::with(['student', 'exam.subject'])
            ->whereNotNull('submitted_at')
            ->latest('submitted_at')
            ->take(10)
            ->get()
            ->map(fn ($att) => [
                'id' => $att->id,
                'studentName' => $att->student?->full_name,
                'examTitle' => $att->exam?->title,
                'subject' => $att->exam?->subject?->name,
                'accuracy' => round($att->accuracy_score),
                'speedScore' => round($att->speed_score),
                'fluencyScore' => round($att->fluency_score),
                'submittedAt' => $att->submitted_at?->diffForHumans(),
            ]);

        $cohortAverages = [
            'avgAccuracy' => round(ExamAttempt::whereNotNull('submitted_at')->avg('accuracy_score') ?? 0, 1),
            'avgSpeed' => round(ExamAttempt::whereNotNull('submitted_at')->avg('speed_score') ?? 0, 1),
            'avgFluency' => round(ExamAttempt::whereNotNull('submitted_at')->avg('fluency_score') ?? 0, 1),
            'totalEvaluated' => ExamAttempt::whereNotNull('submitted_at')->count(),
        ];

        return Inertia::render('Analytics/Index', [
            'cohortAverages' => $cohortAverages,
            'recentAttempts' => $recentAttempts,
            'fluencyDistribution' => $fluencyDistribution,
        ]);
    }
}
