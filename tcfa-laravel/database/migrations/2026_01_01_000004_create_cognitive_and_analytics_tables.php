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
        // 1. Cognitive Fluency Configurations
        Schema::create('cognitive_fluency_configurations', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('version'); // e.g. "v2.0"
            $table->string('name');
            $table->string('scope')->default('GLOBAL'); // GLOBAL or SCHOOL
            $table->uuid('school_id')->nullable();
            $table->uuid('session_id')->nullable();
            $table->uuid('term_id')->nullable();
            $table->double('accuracy_weight')->default(50);
            $table->double('speed_weight')->default(40);
            $table->double('completion_weight')->default(0);
            $table->double('consistency_weight')->default(10);
            $table->jsonb('grading_scale')->nullable();
            $table->string('status')->default('DRAFT'); // DRAFT, ACTIVE, ARCHIVED
            $table->timestamp('effective_from')->useCurrent();
            $table->timestamp('effective_to')->nullable();
            $table->uuid('created_by');
            $table->timestamp('activated_at')->nullable();
            $table->timestamp('archived_at')->nullable();
            $table->timestamps();

            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->foreign('session_id')->references('id')->on('academic_sessions')->nullOnDelete();
            $table->foreign('term_id')->references('id')->on('terms')->nullOnDelete();
            $table->foreign('created_by')->references('id')->on('users')->cascadeOnDelete();

            $table->index(['school_id', 'status']);
            $table->index(['session_id', 'term_id', 'status']);
        });

        // 2. Cognitive Results (Per attempt analysis)
        Schema::create('cognitive_results', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('attempt_id')->unique();
            $table->uuid('student_id');
            $table->uuid('exam_id');
            $table->uuid('config_id')->nullable();
            $table->double('accuracy');
            $table->double('speed_seconds');
            $table->double('speed_score');
            $table->double('consistency');
            $table->double('efficiency');
            $table->double('fluency_score');
            $table->string('fluency_level'); // LOW, MODERATE, HIGH, EXCEPTIONAL
            $table->timestamp('computed_at')->useCurrent();

            $table->foreign('attempt_id')->references('id')->on('exam_attempts')->cascadeOnDelete();
            $table->foreign('student_id')->references('id')->on('users')->cascadeOnDelete();
            $table->foreign('exam_id')->references('id')->on('exams')->cascadeOnDelete();
            $table->foreign('config_id')->references('id')->on('cognitive_fluency_configurations')->nullOnDelete();

            $table->index(['student_id', 'computed_at']);
            $table->index('exam_id');
            $table->index('config_id');
        });

        // 3. Student Class History (Long-term)
        Schema::create('student_class_histories', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('student_id');
            $table->uuid('school_id');
            $table->uuid('session_id');
            $table->uuid('class_id');
            $table->uuid('arm_id')->nullable();
            $table->timestamp('start_date')->useCurrent();
            $table->timestamp('end_date')->nullable();

            $table->foreign('student_id')->references('id')->on('users')->cascadeOnDelete();
            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->foreign('session_id')->references('id')->on('academic_sessions')->cascadeOnDelete();
            $table->foreign('class_id')->references('id')->on('classes')->cascadeOnDelete();
            $table->foreign('arm_id')->references('id')->on('class_arms')->nullOnDelete();

            $table->index(['student_id', 'start_date']);
            $table->index(['school_id', 'session_id']);
        });

        // 4. Student Progress History
        Schema::create('student_progress_histories', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('student_id');
            $table->uuid('school_id');
            $table->uuid('session_id');
            $table->uuid('term_id');
            $table->uuid('class_id');
            $table->uuid('subject_id');
            $table->integer('exam_count')->default(0);
            $table->double('accuracy_average')->default(0);
            $table->double('speed_average_seconds')->default(0);
            $table->double('efficiency_average')->default(0);
            $table->double('fluency_score')->default(0);
            $table->timestamps();

            $table->foreign('student_id')->references('id')->on('users')->cascadeOnDelete();
            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->foreign('session_id')->references('id')->on('academic_sessions')->cascadeOnDelete();
            $table->foreign('term_id')->references('id')->on('terms')->cascadeOnDelete();
            $table->foreign('class_id')->references('id')->on('classes')->cascadeOnDelete();
            $table->foreign('subject_id')->references('id')->on('subjects')->cascadeOnDelete();

            $table->unique(['student_id', 'session_id', 'term_id', 'subject_id']);
            $table->index('student_id');
            $table->index(['subject_id', 'term_id']);
        });

        // 5. Student Term Summaries (Fed by scoring pipeline)
        Schema::create('student_term_summaries', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('student_id');
            $table->uuid('term_id');
            $table->uuid('school_id');
            $table->integer('total_exams')->default(0);
            $table->double('average_accuracy')->default(0);
            $table->double('average_response_seconds')->default(0);
            $table->double('average_efficiency')->default(0);
            $table->double('fluency_score')->default(0);
            $table->uuid('best_subject_id')->nullable();
            $table->uuid('weakest_subject_id')->nullable();
            $table->double('improvement_score')->default(0);
            $table->integer('total_questions_answered')->default(0);
            $table->integer('total_timeouts')->default(0);
            $table->timestamps();

            $table->foreign('student_id')->references('id')->on('users')->cascadeOnDelete();
            $table->foreign('term_id')->references('id')->on('terms')->cascadeOnDelete();
            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();

            $table->unique(['student_id', 'term_id']);
            $table->index('student_id');
            $table->index('term_id');
        });

        // 6. Student Timeline
        Schema::create('student_timelines', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('student_id');
            $table->uuid('school_id');
            $table->uuid('session_id');
            $table->uuid('term_id');
            $table->uuid('subject_id');
            $table->integer('exam_count')->default(0);
            $table->double('avg_accuracy')->default(0);
            $table->double('avg_speed_seconds')->default(0);
            $table->double('avg_efficiency')->default(0);
            $table->double('fluency_score')->default(0);
            $table->double('improvement')->default(0);
            $table->timestamp('created_at')->useCurrent();

            $table->foreign('student_id')->references('id')->on('users')->cascadeOnDelete();
            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->foreign('session_id')->references('id')->on('academic_sessions')->cascadeOnDelete();
            $table->foreign('term_id')->references('id')->on('terms')->cascadeOnDelete();
            $table->foreign('subject_id')->references('id')->on('subjects')->cascadeOnDelete();

            $table->unique(['student_id', 'term_id', 'subject_id']);
            $table->index('student_id');
            $table->index(['student_id', 'session_id']);
        });

        // 7. AI Insights (Post-Exam Only)
        Schema::create('ai_insights', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('school_id');
            $table->uuid('exam_id')->nullable();
            $table->uuid('student_id')->nullable();
            $table->uuid('class_id')->nullable();
            $table->string('type'); // STUDENT, CLASS, SCHOOL, EXAM, TERM
            $table->string('title');
            $table->text('content');
            $table->jsonb('recommendations')->nullable();
            $table->jsonb('metrics')->nullable();
            $table->string('model_version')->nullable();
            $table->string('status')->default('GENERATED');
            $table->timestamp('generated_at')->useCurrent();
            $table->timestamps();

            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->foreign('exam_id')->references('id')->on('exams')->nullOnDelete();
            $table->foreign('student_id')->references('id')->on('users')->nullOnDelete();
            $table->foreign('class_id')->references('id')->on('classes')->nullOnDelete();

            $table->index(['student_id', 'generated_at']);
            $table->index('exam_id');
            $table->index(['school_id', 'type']);
        });

        // 8. Reports
        Schema::create('reports', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('school_id');
            $table->uuid('exam_id')->nullable();
            $table->string('type'); // SCHOOL, CLASS, ARM, SUBJECT, EXAM, TEACHER, STUDENT
            $table->string('title');
            $table->jsonb('filters')->nullable();
            $table->jsonb('summary')->nullable();
            $table->uuid('generated_by_id');
            $table->timestamp('generated_at')->useCurrent();

            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->foreign('exam_id')->references('id')->on('exams')->nullOnDelete();
            $table->foreign('generated_by_id')->references('id')->on('users')->cascadeOnDelete();

            $table->index(['school_id', 'generated_at']);
            $table->index('exam_id');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('reports');
        Schema::dropIfExists('ai_insights');
        Schema::dropIfExists('student_timelines');
        Schema::dropIfExists('student_term_summaries');
        Schema::dropIfExists('student_progress_histories');
        Schema::dropIfExists('student_class_histories');
        Schema::dropIfExists('cognitive_results');
        Schema::dropIfExists('cognitive_fluency_configurations');
    }
};
