<?php

namespace App\Http\Controllers;

use App\Enums\AnswerKey;
use App\Enums\DifficultyLevel;
use App\Enums\QuestionType;
use App\Models\Exam;
use App\Models\Question;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;

class QuestionController extends Controller
{
    /**
     * Display question bank for a specific exam.
     */
    public function index(Exam $exam): Response
    {
        $exam->load(['subject', 'class']);
        $questions = $exam->questions()->orderBy('sequence_order', 'asc')->get();

        return Inertia::render('Questions/Index', [
            'exam' => [
                'id' => $exam->id,
                'title' => $exam->title,
                'subject' => $exam->subject?->name,
                'class' => $exam->class?->name,
                'status' => $exam->status?->value ?? $exam->status,
                'perQuestionTimeSeconds' => $exam->per_question_time_seconds,
            ],
            'questions' => $questions->map(fn ($q) => [
                'id' => $q->id,
                'sequenceOrder' => $q->sequence_order,
                'text' => $q->question_text,
                'optionA' => $q->option_a,
                'optionB' => $q->option_b,
                'optionC' => $q->option_c,
                'optionD' => $q->option_d,
                'correctAnswer' => $q->correct_answer?->value ?? $q->correct_answer,
                'difficulty' => $q->difficulty_level?->value ?? $q->difficulty_level,
                'marks' => $q->marks,
                'timeLimitSeconds' => $q->time_limit_seconds,
            ]),
            'difficultyLevels' => array_column(DifficultyLevel::cases(), 'value'),
        ]);
    }

    /**
     * Store a new question inside an exam.
     */
    public function store(Request $request, Exam $exam): RedirectResponse
    {
        $validated = $request->validate([
            'question_text' => 'required|string',
            'option_a' => 'required|string',
            'option_b' => 'required|string',
            'option_c' => 'required|string',
            'option_d' => 'required|string',
            'correct_answer' => 'required|string|in:A,B,C,D',
            'difficulty_level' => 'required|string',
            'marks' => 'required|numeric|min:0.5',
            'time_limit_seconds' => 'nullable|integer|min:5',
        ]);

        $nextSequence = ($exam->questions()->max('sequence_order') ?? 0) + 1;

        Question::create([
            ...$validated,
            'exam_id' => $exam->id,
            'question_type' => QuestionType::OBJECTIVE,
            'sequence_order' => $nextSequence,
            'created_by_id' => Auth::id(),
            'is_active' => true,
        ]);

        // Update exam total marks
        $exam->update(['total_marks' => $exam->questions()->sum('marks')]);

        return back()->with('success', 'Question added successfully.');
    }

    /**
     * Delete a question.
     */
    public function destroy(Question $question): RedirectResponse
    {
        $exam = $question->exam;
        $question->delete();

        // Update exam total marks
        $exam->update(['total_marks' => $exam->questions()->sum('marks')]);

        return back()->with('success', 'Question removed.');
    }
}
