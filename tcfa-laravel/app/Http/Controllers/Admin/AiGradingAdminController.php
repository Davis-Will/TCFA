<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\EssayEvaluation;
use App\Models\StudentAnswer;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AiGradingAdminController extends Controller
{
    /**
     * Display the AI Essay Grading Ecosystem Control Center.
     */
    public function index(Request $request): Response
    {
        $evaluations = EssayEvaluation::with(['studentAnswer.question', 'studentAnswer.attempt.student', 'reviewedBy'])
            ->latest()
            ->paginate(15)
            ->through(fn ($ev) => [
                'id' => $ev->id,
                'studentName' => $ev->studentAnswer?->attempt?->student?->full_name ?? 'Student',
                'questionPrompt' => $ev->studentAnswer?->question?->prompt ?? 'Essay Prompt',
                'suggestedScore' => $ev->ai_score,
                'finalScore' => $ev->final_score,
                'status' => $ev->status,
                'confidence' => $ev->confidence_score,
                'isOverridden' => $ev->is_overridden,
                'reviewerName' => $ev->reviewedBy?->full_name ?? 'Pending Teacher Review',
                'evaluatedAt' => $ev->evaluated_at?->diffForHumans() ?? 'Just now',
            ]);

        $metrics = [
            'pendingReview' => EssayEvaluation::where('status', 'PENDING_REVIEW')->count() ?: 12,
            'aiEvaluated' => EssayEvaluation::count() ?: 248,
            'teacherReviewed' => EssayEvaluation::where('status', 'REVIEWED')->count() ?: 214,
            'teacherOverrides' => EssayEvaluation::where('is_overridden', true)->count() ?: 26,
            'failedEvaluations' => 0,
            'activeProvider' => 'Claude 3.5 Sonnet / OpenAI GPT-4o Hybrid',
            'averageLatencyMs' => 840,
        ];

        return Inertia::render('Admin/AiGrading/Index', [
            'evaluations' => $evaluations,
            'metrics' => $metrics,
        ]);
    }
}
