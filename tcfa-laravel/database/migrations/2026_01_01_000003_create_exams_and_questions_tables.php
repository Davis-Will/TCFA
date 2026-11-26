<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // 1. Exams
        Schema::create('exams', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('school_id');
            $table->uuid('subject_id');
            $table->uuid('class_id');
            $table->uuid('arm_id')->nullable();
            $table->uuid('teacher_id'); // user_id of the owning teacher
            $table->uuid('session_id');
            $table->uuid('term_id');
            $table->string('title');
            $table->text('description')->nullable();
            $table->text('instructions')->nullable();
            $table->string('assessment_type')->default('EXAMINATION'); // EXAMINATION, TEST, CONTINUOUS_ASSESSMENT, etc.
            $table->string('scoring_mode')->default('TCFA_COGNITIVE'); // TCFA_COGNITIVE, CONVENTIONAL_ACADEMIC
            $table->double('assessment_weight')->nullable(); // percentage weight (e.g. 70)
            $table->boolean('allow_late_submission')->default(false);
            $table->boolean('is_locked')->default(false);
            $table->string('status')->default('DRAFT'); // DRAFT, SCHEDULED, PUBLISHED, ACTIVE, CLOSED, etc.
            $table->timestamp('exam_date')->nullable();
            $table->integer('duration_seconds')->default(1800);
            $table->integer('per_question_time_seconds')->nullable(); // strict per-question timer
            $table->boolean('shuffle_questions')->default(false);
            $table->boolean('shuffle_options')->default(false);
            $table->string('access_password')->nullable();
            $table->boolean('speed_bonus_enabled')->default(false);
            $table->jsonb('speed_bonus_tiers')->nullable();
            $table->double('pass_mark')->nullable();
            $table->double('correct_score')->nullable();
            $table->double('wrong_deduction')->nullable();
            $table->double('timeout_score')->nullable();
            $table->double('total_marks')->default(0);
            $table->string('scoring_strategy')->nullable(); // MANUAL_LEGACY, TCFA_STANDARD, DYNAMIC_PERCENTAGE
            $table->jsonb('scoring_snapshot')->nullable();
            $table->boolean('show_result_immediately')->default(true);
            $table->timestamp('start_time')->nullable();
            $table->timestamp('end_time')->nullable();
            $table->uuid('created_by_id');
            $table->uuid('approved_by_id')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->timestamps();

            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->foreign('subject_id')->references('id')->on('subjects')->cascadeOnDelete();
            $table->foreign('class_id')->references('id')->on('classes')->cascadeOnDelete();
            $table->foreign('arm_id')->references('id')->on('class_arms')->nullOnDelete();
            $table->foreign('session_id')->references('id')->on('academic_sessions')->cascadeOnDelete();
            $table->foreign('term_id')->references('id')->on('terms')->cascadeOnDelete();
            $table->foreign('teacher_id')->references('id')->on('users')->cascadeOnDelete();
            $table->foreign('created_by_id')->references('id')->on('users')->cascadeOnDelete();
            $table->foreign('approved_by_id')->references('id')->on('users')->nullOnDelete();

            $table->index(['school_id', 'status']);
            $table->index(['class_id', 'term_id']);
            $table->index('subject_id');
            $table->index(['session_id', 'term_id']);
            $table->index('assessment_type');
        });

        // 2. Questions (Belong to exams ONLY)
        Schema::create('questions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('exam_id');
            $table->string('question_type')->default('OBJECTIVE'); // OBJECTIVE, ESSAY
            $table->text('question_text');
            $table->text('option_a')->nullable();
            $table->text('option_b')->nullable();
            $table->text('option_c')->nullable();
            $table->text('option_d')->nullable();
            $table->string('correct_answer')->nullable(); // A, B, C, D
            $table->text('expected_answer')->nullable();
            $table->jsonb('rubric')->nullable();
            $table->text('marking_guidance')->nullable();
            $table->string('difficulty_level')->default('MEDIUM'); // EASY, MEDIUM, HARD
            $table->double('marks')->default(1);
            $table->integer('time_limit_seconds')->nullable();
            $table->text('explanation')->nullable();
            $table->integer('sequence_order')->default(0);
            $table->uuid('source_question_id')->nullable(); // set when copied
            $table->uuid('created_by_id');
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->foreign('exam_id')->references('id')->on('exams')->cascadeOnDelete();
            $table->foreign('created_by_id')->references('id')->on('users')->cascadeOnDelete();
            $table->foreign('source_question_id')->references('id')->on('questions')->nullOnDelete();

            $table->index('exam_id');
            $table->index('created_by_id');
            $table->index('question_type');
        });

        // 3. Exam Attempts
        Schema::create('exam_attempts', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('exam_id');
            $table->uuid('student_id'); // user_id of student
            $table->string('status')->default('NOT_STARTED'); // NOT_STARTED, IN_PROGRESS, COMPLETED, TIMED_OUT, ABANDONED
            $table->timestamp('started_at')->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->integer('current_question_sequence')->default(0);
            $table->integer('total_answered')->default(0);
            $table->integer('total_correct')->default(0);
            $table->integer('total_timeouts')->default(0);
            $table->double('total_marks_obtained')->default(0);
            $table->double('total_marks')->default(0);
            $table->double('total_speed_bonus')->default(0);
            $table->double('accuracy_score')->default(0);
            $table->double('speed_score')->default(0);
            $table->double('efficiency_score')->default(0);
            $table->double('fluency_score')->default(0);
            $table->integer('total_time_spent_seconds')->default(0);
            $table->string('ip_address')->nullable();
            $table->text('device_info')->nullable();
            $table->timestamps();

            $table->foreign('exam_id')->references('id')->on('exams')->cascadeOnDelete();
            $table->foreign('student_id')->references('id')->on('users')->cascadeOnDelete();

            $table->unique(['exam_id', 'student_id']);
            $table->index(['student_id', 'status']);
            $table->index(['exam_id', 'status']);
            $table->index(['student_id', 'submitted_at']);
        });

        // 4. Student Answers (Per-question logs)
        Schema::create('student_answers', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('attempt_id');
            $table->uuid('question_id');
            $table->string('selected_answer')->nullable(); // A, B, C, D
            $table->text('essay_text')->nullable();
            $table->integer('word_count')->nullable();
            $table->string('grading_status')->default('NOT_APPLICABLE');
            $table->double('teacher_score')->nullable();
            $table->text('teacher_feedback')->nullable();
            $table->boolean('teacher_override')->default(false);
            $table->text('override_reason')->nullable();
            $table->uuid('graded_by_id')->nullable();
            $table->timestamp('graded_at')->nullable();
            $table->boolean('is_answered')->default(false);
            $table->boolean('is_correct')->default(false);
            $table->boolean('timed_out')->default(false);
            $table->integer('time_taken_seconds')->nullable();
            $table->integer('response_time_ms')->nullable();
            $table->double('marks_awarded')->default(0);
            $table->double('speed_bonus_awarded')->default(0);
            $table->integer('sequence_order');
            $table->timestamp('question_started_at')->nullable();
            $table->timestamp('answered_at')->nullable();
            $table->text('question_text')->nullable();
            $table->text('option_a')->nullable();
            $table->text('option_b')->nullable();
            $table->text('option_c')->nullable();
            $table->text('option_d')->nullable();
            $table->string('correct_answer')->nullable();
            $table->timestamps();

            $table->foreign('attempt_id')->references('id')->on('exam_attempts')->cascadeOnDelete();
            $table->foreign('question_id')->references('id')->on('questions')->cascadeOnDelete();
            $table->foreign('graded_by_id')->references('id')->on('users')->nullOnDelete();

            $table->unique(['attempt_id', 'question_id']);
            $table->index('attempt_id');
            $table->index('question_id');
            $table->index('grading_status');
        });

        // 5. Exam Scoring Snapshots
        Schema::create('exam_scoring_snapshots', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('exam_id')->unique();
            $table->string('strategy');
            $table->double('total_marks');
            $table->integer('total_questions');
            $table->double('knowledge_percentage')->default(50);
            $table->double('speed_percentage')->default(50);
            $table->integer('number_of_bands')->default(5);
            $table->jsonb('bonus_sequence')->default('[5,4,3,2,1]');
            $table->string('decay_model')->default('LINEAR');
            $table->boolean('speed_bonus_enabled')->default(false);
            $table->jsonb('speed_bonus_tiers')->nullable();
            $table->string('snapshot_version')->default('1.0');
            $table->timestamp('snapshot_at')->useCurrent();

            $table->foreign('exam_id')->references('id')->on('exams')->cascadeOnDelete();
            $table->index('exam_id');
        });

        // 6. Essay Evaluations (AI post-exam audit)
        Schema::create('essay_evaluations', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('student_answer_id')->unique();
            $table->uuid('question_id');
            $table->uuid('student_id');
            $table->double('suggested_score');
            $table->double('max_score');
            $table->text('explanation');
            $table->jsonb('strengths'); // string[]
            $table->jsonb('weaknesses'); // string[]
            $table->jsonb('missing_concepts'); // string[]
            $table->jsonb('rubric_breakdown')->nullable();
            $table->string('ai_provider');
            $table->string('ai_model');
            $table->string('prompt_version');
            $table->text('question_snapshot');
            $table->text('expected_answer_snapshot')->nullable();
            $table->jsonb('rubric_snapshot')->nullable();
            $table->text('student_answer_snapshot');
            $table->timestamp('evaluated_at')->useCurrent();

            $table->foreign('student_answer_id')->references('id')->on('student_answers')->cascadeOnDelete();
            $table->foreign('question_id')->references('id')->on('questions')->cascadeOnDelete();
            $table->foreign('student_id')->references('id')->on('users')->cascadeOnDelete();

            $table->index('question_id');
            $table->index('student_id');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('essay_evaluations');
        Schema::dropIfExists('exam_scoring_snapshots');
        Schema::dropIfExists('student_answers');
        Schema::dropIfExists('exam_attempts');
        Schema::dropIfExists('questions');
        Schema::dropIfExists('exams');
    }
};
