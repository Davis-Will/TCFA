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
        // 1. Academic Sessions
        Schema::create('academic_sessions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('school_id');
            $table->string('name'); // e.g. "2026/2027 Academic Session"
            $table->date('start_date');
            $table->date('end_date');
            $table->string('status')->default('UPCOMING'); // UPCOMING, ACTIVE, COMPLETED
            $table->boolean('is_current')->default(false);
            $table->timestamps();

            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->unique(['school_id', 'name']);
            $table->index(['school_id', 'is_current']);
        });

        // 2. Terms
        Schema::create('terms', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('session_id');
            $table->uuid('school_id');
            $table->string('name'); // "First Term", "Second Term", "Third Term"
            $table->integer('sequence');
            $table->date('start_date');
            $table->date('end_date');
            $table->string('status')->default('UPCOMING'); // UPCOMING, ACTIVE, COMPLETED
            $table->boolean('is_current')->default(false);
            $table->timestamps();

            $table->foreign('session_id')->references('id')->on('academic_sessions')->cascadeOnDelete();
            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->unique(['session_id', 'name']);
            $table->index(['school_id', 'is_current']);
            $table->index('session_id');
        });

        // 3. Classes
        Schema::create('classes', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('school_id');
            $table->string('name'); // e.g. "JSS1"
            $table->integer('level_order');
            $table->text('description')->nullable();
            $table->uuid('form_teacher_id')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->foreign('form_teacher_id')->references('id')->on('users')->nullOnDelete();
            $table->unique(['school_id', 'name']);
            $table->index(['school_id', 'level_order']);
            $table->index('form_teacher_id');
        });

        // 4. Class Arms
        Schema::create('class_arms', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('class_id');
            $table->string('name'); // "A", "B", "C"
            $table->string('room')->nullable();
            $table->integer('capacity')->nullable();
            $table->uuid('class_teacher_id')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->foreign('class_id')->references('id')->on('classes')->cascadeOnDelete();
            $table->foreign('class_teacher_id')->references('id')->on('users')->nullOnDelete();
            $table->unique(['class_id', 'name']);
            $table->index('class_id');
        });

        // 5. Subjects (belong to classes)
        Schema::create('subjects', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('school_id');
            $table->uuid('class_id');
            $table->string('name'); // e.g. "Mathematics"
            $table->text('description')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->foreign('class_id')->references('id')->on('classes')->cascadeOnDelete();
            $table->unique(['class_id', 'name']);
            $table->index('school_id');
            $table->index('class_id');
        });

        // 6. Students
        Schema::create('students', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('user_id')->unique();
            $table->uuid('school_id');
            $table->uuid('class_id');
            $table->uuid('arm_id')->nullable();
            $table->string('admission_number')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->foreign('class_id')->references('id')->on('classes')->cascadeOnDelete();
            $table->foreign('arm_id')->references('id')->on('class_arms')->nullOnDelete();
            $table->index(['school_id', 'class_id']);
            $table->index('arm_id');
            $table->index(['school_id', 'is_active']);
        });

        // 7. Teachers
        Schema::create('teachers', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('user_id')->unique();
            $table->uuid('school_id');
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->index(['school_id', 'is_active']);
        });

        // 8. Teacher Assignments
        Schema::create('teacher_assignments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('school_id');
            $table->uuid('teacher_id'); // user_id of teacher
            $table->uuid('subject_id');
            $table->uuid('class_id');
            $table->uuid('arm_id')->nullable();
            $table->uuid('session_id')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->foreign('teacher_id')->references('id')->on('users')->cascadeOnDelete();
            $table->foreign('subject_id')->references('id')->on('subjects')->cascadeOnDelete();
            $table->foreign('class_id')->references('id')->on('classes')->cascadeOnDelete();
            $table->foreign('arm_id')->references('id')->on('class_arms')->nullOnDelete();
            $table->foreign('session_id')->references('id')->on('academic_sessions')->nullOnDelete();

            $table->unique(['teacher_id', 'subject_id', 'class_id', 'arm_id']);
            $table->index('teacher_id');
            $table->index(['class_id', 'subject_id']);
            $table->index(['school_id', 'is_active']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('teacher_assignments');
        Schema::dropIfExists('teachers');
        Schema::dropIfExists('students');
        Schema::dropIfExists('subjects');
        Schema::dropIfExists('class_arms');
        Schema::dropIfExists('classes');
        Schema::dropIfExists('terms');
        Schema::dropIfExists('academic_sessions');
    }
};
