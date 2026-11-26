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
        // 1. Notifications
        Schema::create('notifications', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('user_id')->nullable();
            $table->uuid('school_id')->nullable();
            $table->string('type')->default('SYSTEM'); // SYSTEM, EXAM, RESULT, MESSAGE, ALERT
            $table->string('title');
            $table->text('body');
            $table->boolean('is_read')->default(false);
            $table->timestamp('read_at')->nullable();
            $table->jsonb('metadata')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();

            $table->index(['user_id', 'is_read']);
            $table->index(['school_id', 'created_at']);
        });

        // 2. Audit Logs
        Schema::create('audit_logs', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('user_id')->nullable();
            $table->uuid('school_id')->nullable();
            $table->string('action');
            $table->string('entity_type');
            $table->string('entity_id')->nullable();
            $table->jsonb('before_data')->nullable();
            $table->jsonb('after_data')->nullable();
            $table->string('ip_address')->nullable();
            $table->text('user_agent')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->foreign('user_id')->references('id')->on('users')->nullOnDelete();
            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();

            $table->index(['school_id', 'created_at']);
            $table->index(['user_id', 'created_at']);
            $table->index(['entity_type', 'entity_id']);
        });

        // 3. System Settings
        Schema::create('system_settings', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('school_id')->nullable();
            $table->string('key');
            $table->jsonb('value');
            $table->text('description')->nullable();
            $table->uuid('updated_by_id')->nullable();
            $table->timestamps();

            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->foreign('updated_by_id')->references('id')->on('users')->nullOnDelete();

            $table->unique(['school_id', 'key']);
            $table->index('school_id');
        });

        // 4. Scoring Policies
        Schema::create('scoring_policies', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('school_id')->nullable()->unique(); // null = global policy
            $table->string('global_mode')->default('ALLOW_TEACHER_CHOICE');
            $table->string('enforced_strategy')->nullable();
            $table->string('manual_visibility')->default('TEACHER_CONFIGURABLE');
            $table->string('tcfa_visibility')->default('TEACHER_CONFIGURABLE');
            $table->string('dynamic_visibility')->default('TEACHER_CONFIGURABLE');
            $table->integer('tcfa_number_of_bands')->default(5);
            $table->jsonb('tcfa_bonus_sequence')->default('[5,4,3,2,1]');
            $table->double('tcfa_knowledge_pct')->default(50);
            $table->double('tcfa_speed_pct')->default(50);
            $table->double('dynamic_knowledge_pct')->default(50);
            $table->double('dynamic_speed_pct')->default(50);
            $table->uuid('updated_by_id')->nullable();
            $table->timestamps();

            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->foreign('updated_by_id')->references('id')->on('users')->nullOnDelete();

            $table->index('school_id');
        });

        // 5. Academic Grading Policies
        Schema::create('academic_grading_policies', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('school_id')->unique();
            $table->double('ca_weight')->default(30); // 30%
            $table->double('exam_weight')->default(70); // 70%
            $table->jsonb('grade_bands'); // [{ from: 80, to: 100, grade: "A", remark: "Excellent" }]
            $table->jsonb('assessment_columns')->nullable();
            $table->double('pass_mark')->default(50);
            $table->uuid('updated_by_id')->nullable();
            $table->timestamps();

            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->foreign('updated_by_id')->references('id')->on('users')->nullOnDelete();
        });

        // 6. Report Configurations
        Schema::create('report_configurations', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('school_id')->unique();
            $table->string('intelligence_mode')->default('STANDARD'); // STANDARD, TCFA_ENHANCED
            $table->string('tcfa_detail_level')->default('NONE'); // NONE, SUMMARY, DETAILED
            $table->boolean('show_class_position')->default(true);
            $table->boolean('show_subject_position')->default(true);
            $table->boolean('show_passport_photo')->default(true);
            $table->jsonb('auto_comments')->default('[]');
            $table->jsonb('behavioral_traits')->nullable();
            $table->jsonb('rating_scale')->nullable();
            $table->uuid('updated_by_id')->nullable();
            $table->timestamps();

            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->foreign('updated_by_id')->references('id')->on('users')->nullOnDelete();
        });

        // 7. Learning Materials
        Schema::create('learning_materials', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('school_id');
            $table->uuid('session_id');
            $table->uuid('term_id');
            $table->uuid('class_id');
            $table->uuid('arm_id')->nullable();
            $table->uuid('subject_id');
            $table->string('folder')->nullable()->default('General');
            $table->string('title');
            $table->text('description')->nullable();
            $table->longText('content')->nullable();
            $table->string('material_type'); // DOCUMENT, SPREADSHEET, VIDEO, etc.
            $table->integer('current_version')->default(1);
            $table->boolean('is_published')->default(true);
            $table->uuid('created_by_id');
            $table->timestamps();

            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->foreign('session_id')->references('id')->on('academic_sessions')->cascadeOnDelete();
            $table->foreign('term_id')->references('id')->on('terms')->cascadeOnDelete();
            $table->foreign('class_id')->references('id')->on('classes')->cascadeOnDelete();
            $table->foreign('arm_id')->references('id')->on('class_arms')->nullOnDelete();
            $table->foreign('subject_id')->references('id')->on('subjects')->cascadeOnDelete();
            $table->foreign('created_by_id')->references('id')->on('users')->cascadeOnDelete();

            $table->index(['school_id', 'class_id', 'subject_id']);
            $table->index(['session_id', 'term_id']);
        });

        // 8. Learning Material Versions
        Schema::create('learning_material_versions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('material_id');
            $table->integer('version_number');
            $table->string('file_name');
            $table->string('original_name');
            $table->string('mime_type');
            $table->integer('file_size');
            $table->string('storage_path');
            $table->string('preview_path')->nullable();
            $table->longText('content')->nullable();
            $table->text('change_summary')->nullable();
            $table->uuid('uploaded_by_id');
            $table->timestamp('created_at')->useCurrent();

            $table->foreign('material_id')->references('id')->on('learning_materials')->cascadeOnDelete();
            $table->foreign('uploaded_by_id')->references('id')->on('users')->cascadeOnDelete();

            $table->unique(['material_id', 'version_number']);
            $table->index('material_id');
        });

        // 9. Learning Material Access Logs
        Schema::create('learning_material_accesses', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('material_id');
            $table->uuid('user_id');
            $table->string('action'); // "PREVIEW", "DOWNLOAD"
            $table->string('ip_address')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->foreign('material_id')->references('id')->on('learning_materials')->cascadeOnDelete();
            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();

            $table->index(['material_id', 'user_id']);
            $table->index('created_at');
        });

        // 10. Developer API Keys
        Schema::create('api_keys', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name');
            $table->string('key_prefix');
            $table->string('key_hash')->unique();
            $table->uuid('school_id');
            $table->uuid('user_id');
            $table->jsonb('scopes')->default('[]');
            $table->integer('rate_limit')->default(100);
            $table->timestamp('last_used_at')->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();

            $table->index(['school_id', 'is_active']);
            $table->index('key_hash');
        });

        // 11. Webhook Endpoints
        Schema::create('webhook_endpoints', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('school_id');
            $table->string('url');
            $table->string('secret');
            $table->jsonb('events')->default('[]');
            $table->text('description')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();

            $table->index(['school_id', 'is_active']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('webhook_endpoints');
        Schema::dropIfExists('api_keys');
        Schema::dropIfExists('learning_material_accesses');
        Schema::dropIfExists('learning_material_versions');
        Schema::dropIfExists('learning_materials');
        Schema::dropIfExists('report_configurations');
        Schema::dropIfExists('academic_grading_policies');
        Schema::dropIfExists('scoring_policies');
        Schema::dropIfExists('system_settings');
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('notifications');
    }
};
