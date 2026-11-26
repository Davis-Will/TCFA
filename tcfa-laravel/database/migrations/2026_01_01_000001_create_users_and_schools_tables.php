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
        // 1. Schools
        Schema::create('schools', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name');
            $table->string('code')->unique();
            $table->text('address')->nullable();
            $table->string('phone')->nullable();
            $table->string('email')->nullable();
            $table->string('logo_url')->nullable();
            $table->string('motto')->nullable();
            $table->string('section')->nullable();
            $table->boolean('is_active')->default(true);
            $table->uuid('created_by_id')->nullable();
            $table->timestamps();

            $table->index('code');
            $table->index('is_active');
        });

        // 2. Roles
        Schema::create('roles', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('code')->unique(); // SUPER_ADMIN, SCHOOL_ADMIN, FORM_TEACHER, TEACHER, STUDENT
            $table->string('name');
            $table->text('description')->nullable();
            $table->jsonb('permissions')->default('[]');
            $table->boolean('is_system')->default(true);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index('code');
        });

        // 3. Users
        Schema::create('users', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('school_id')->nullable();
            $table->uuid('role_id');
            $table->string('first_name');
            $table->string('last_name');
            $table->string('email')->unique();
            $table->string('phone')->nullable();
            $table->string('username')->unique();
            $table->string('password');
            $table->string('avatar_url')->nullable();
            $table->string('admission_number')->nullable();
            $table->date('date_of_birth')->nullable();
            $table->string('gender')->nullable(); // MALE, FEMALE, OTHER
            $table->boolean('is_active')->default(true);
            $table->string('status')->default('PENDING'); // PENDING, ACTIVE, INACTIVE, LOCKED
            $table->timestamp('last_login_at')->nullable();
            $table->timestamp('password_changed_at')->nullable();
            $table->integer('failed_login_attempts')->default(0);
            $table->timestamp('locked_until')->nullable();
            $table->boolean('must_change_password')->default(false);
            $table->rememberToken();
            $table->timestamps();

            $table->foreign('school_id')->references('id')->on('schools')->nullOnDelete();
            $table->foreign('role_id')->references('id')->on('roles');

            $table->index('role_id');
            $table->index('school_id');
            $table->index('status');
        });

        // School Creator Foreign Key
        Schema::table('schools', function (Blueprint $table) {
            $table->foreign('created_by_id')->references('id')->on('users')->nullOnDelete();
        });

        // 4. School Users (Multi-school membership)
        Schema::create('school_users', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('school_id');
            $table->uuid('user_id');
            $table->timestamps();

            $table->foreign('school_id')->references('id')->on('schools')->cascadeOnDelete();
            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            $table->unique(['school_id', 'user_id']);
        });

        // 5. Password Reset Tokens
        Schema::create('password_reset_tokens', function (Blueprint $table) {
            $table->string('email')->primary();
            $table->string('token');
            $table->timestamp('created_at')->nullable();
        });

        // 6. Sessions
        Schema::create('sessions', function (Blueprint $table) {
            $table->string('id')->primary();
            $table->foreignUuid('user_id')->nullable()->index();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->longText('payload');
            $table->integer('last_activity')->index();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('sessions');
        Schema::dropIfExists('password_reset_tokens');
        Schema::dropIfExists('school_users');
        Schema::dropIfExists('users');
        Schema::dropIfExists('roles');
        Schema::dropIfExists('schools');
    }
};
