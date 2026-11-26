<?php

namespace Database\Seeders;

use App\Enums\AcademicSessionStatus;
use App\Enums\AnswerKey;
use App\Enums\AssessmentScoringMode;
use App\Enums\AssessmentType;
use App\Enums\DifficultyLevel;
use App\Enums\ExamStatus;
use App\Enums\FluencyConfigStatus;
use App\Enums\QuestionType;
use App\Enums\RoleCode;
use App\Enums\TermStatus;
use App\Enums\UserStatus;
use App\Models\AcademicSession;
use App\Models\ClassArm;
use App\Models\CognitiveFluencyConfiguration;
use App\Models\Exam;
use App\Models\Question;
use App\Models\Role;
use App\Models\School;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\TeacherAssignment;
use App\Models\Term;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // 1. Roles & Permissions Matrix
        $rolePermissions = [
            RoleCode::SUPER_ADMIN->value => [
                'system:manage', 'school:manage', 'user:manage', 'role:manage',
                'settings:manage', 'audit:read', 'analytics:read', 'report:generate',
            ],
            RoleCode::SCHOOL_ADMIN->value => [
                'school:manage', 'user:manage', 'settings:manage', 'audit:read',
                'analytics:read', 'report:generate', 'session:manage', 'class:manage',
                'subject:manage', 'teacher:manage', 'student:manage', 'exam:manage',
            ],
            RoleCode::FORM_TEACHER->value => [
                'exam:manage', 'question:manage', 'analytics:read', 'report:generate',
                'student:read', 'result:read', 'attendance:manage', 'remark:manage', 'class:manage',
            ],
            RoleCode::TEACHER->value => [
                'exam:manage', 'question:manage', 'analytics:read', 'report:generate',
                'student:read', 'result:read',
            ],
            RoleCode::STUDENT->value => [
                'exam:take', 'result:read', 'analytics:self',
            ],
        ];

        $roleNames = [
            RoleCode::SUPER_ADMIN->value => 'Super Administrator',
            RoleCode::SCHOOL_ADMIN->value => 'School Administrator',
            RoleCode::FORM_TEACHER->value => 'Form Teacher',
            RoleCode::TEACHER->value => 'Teacher',
            RoleCode::STUDENT->value => 'Student',
        ];

        $roles = [];
        foreach (RoleCode::cases() as $roleCase) {
            $roles[$roleCase->value] = Role::firstOrCreate(
                ['code' => $roleCase->value],
                [
                    'id' => (string) Str::uuid(),
                    'name' => $roleNames[$roleCase->value],
                    'permissions' => $rolePermissions[$roleCase->value],
                    'is_system' => true,
                    'is_active' => true,
                ]
            );
        }

        // 2. Super Administrator
        $superAdmin = User::firstOrCreate(
            ['email' => 'superadmin@spip.local'],
            [
                'id' => (string) Str::uuid(),
                'first_name' => 'System',
                'last_name' => 'Administrator',
                'username' => 'superadmin',
                'password' => Hash::make('SuperAdmin@123'),
                'role_id' => $roles[RoleCode::SUPER_ADMIN->value]->id,
                'school_id' => null,
                'status' => UserStatus::ACTIVE,
                'is_active' => true,
                'must_change_password' => false,
            ]
        );

        // 3. Demo School
        $school = School::firstOrCreate(
            ['code' => 'HAVEN'],
            [
                'id' => (string) Str::uuid(),
                'name' => 'Haven Academy',
                'address' => '12 Excellence Road, Abuja',
                'phone' => '+2348000000000',
                'email' => 'haven@cfap.local',
                'motto' => 'Think quickly, think accurately',
                'is_active' => true,
                'created_by_id' => $superAdmin->id,
            ]
        );

        // School Admin
        $schoolAdmin = User::firstOrCreate(
            ['email' => 'schooladmin@spip.local'],
            [
                'id' => (string) Str::uuid(),
                'first_name' => 'Hannah',
                'last_name' => 'Eze',
                'username' => 'schooladmin',
                'password' => Hash::make('SchoolAdmin@123'),
                'role_id' => $roles[RoleCode::SCHOOL_ADMIN->value]->id,
                'school_id' => $school->id,
                'status' => UserStatus::ACTIVE,
                'is_active' => true,
            ]
        );

        // 4. Academic Sessions & Terms
        $session = AcademicSession::firstOrCreate(
            ['school_id' => $school->id, 'name' => '2026/2027'],
            [
                'id' => (string) Str::uuid(),
                'start_date' => '2026-09-14',
                'end_date' => '2027-07-16',
                'status' => AcademicSessionStatus::ACTIVE,
                'is_current' => true,
            ]
        );

        $term = Term::firstOrCreate(
            ['session_id' => $session->id, 'name' => 'First Term'],
            [
                'id' => (string) Str::uuid(),
                'school_id' => $school->id,
                'sequence' => 1,
                'start_date' => '2026-09-14',
                'end_date' => '2026-12-18',
                'status' => TermStatus::ACTIVE,
                'is_current' => true,
            ]
        );

        // 5. Classes & Class Arms
        $classes = ['JSS1', 'JSS2', 'JSS3'];
        $classMap = [];
        foreach ($classes as $idx => $className) {
            $cls = SchoolClass::firstOrCreate(
                ['school_id' => $school->id, 'name' => $className],
                [
                    'id' => (string) Str::uuid(),
                    'level_order' => $idx + 1,
                    'is_active' => true,
                ]
            );
            $classMap[$className] = $cls;

            foreach (['A', 'B'] as $armName) {
                ClassArm::firstOrCreate(
                    ['class_id' => $cls->id, 'name' => $armName],
                    [
                        'id' => (string) Str::uuid(),
                        'is_active' => true,
                    ]
                );
            }
        }

        // 6. Subjects
        $jss1 = $classMap['JSS1'];
        $mathSubject = Subject::firstOrCreate(
            ['class_id' => $jss1->id, 'name' => 'Mathematics'],
            [
                'id' => (string) Str::uuid(),
                'school_id' => $school->id,
                'is_active' => true,
            ]
        );

        $englishSubject = Subject::firstOrCreate(
            ['class_id' => $jss1->id, 'name' => 'English Language'],
            [
                'id' => (string) Str::uuid(),
                'school_id' => $school->id,
                'is_active' => true,
            ]
        );

        // 7. Demo Teacher
        $teacherUser = User::firstOrCreate(
            ['email' => 'teacher@spip.local'],
            [
                'id' => (string) Str::uuid(),
                'first_name' => 'John',
                'last_name' => 'Adeyemi',
                'username' => 'teacher1',
                'password' => Hash::make('Teacher@123'),
                'role_id' => $roles[RoleCode::TEACHER->value]->id,
                'school_id' => $school->id,
                'status' => UserStatus::ACTIVE,
                'is_active' => true,
            ]
        );

        Teacher::firstOrCreate(
            ['user_id' => $teacherUser->id],
            [
                'id' => (string) Str::uuid(),
                'school_id' => $school->id,
                'is_active' => true,
            ]
        );

        TeacherAssignment::firstOrCreate(
            [
                'teacher_id' => $teacherUser->id,
                'subject_id' => $mathSubject->id,
                'class_id' => $jss1->id,
                'arm_id' => null,
            ],
            [
                'id' => (string) Str::uuid(),
                'school_id' => $school->id,
                'session_id' => $session->id,
                'is_active' => true,
            ]
        );

        // 8. Demo Student
        $studentUser = User::firstOrCreate(
            ['email' => 'student@spip.local'],
            [
                'id' => (string) Str::uuid(),
                'first_name' => 'Chidi',
                'last_name' => 'Okonkwo',
                'username' => 'student1',
                'password' => Hash::make('Student@123'),
                'role_id' => $roles[RoleCode::STUDENT->value]->id,
                'school_id' => $school->id,
                'admission_number' => 'STU-2026-001',
                'status' => UserStatus::ACTIVE,
                'is_active' => true,
            ]
        );

        Student::firstOrCreate(
            ['user_id' => $studentUser->id],
            [
                'id' => (string) Str::uuid(),
                'school_id' => $school->id,
                'class_id' => $jss1->id,
                'admission_number' => 'STU-2026-001',
                'is_active' => true,
            ]
        );

        // 9. Standard Cognitive Fluency Configuration v2.0
        CognitiveFluencyConfiguration::firstOrCreate(
            ['version' => 'v2.0', 'scope' => 'GLOBAL'],
            [
                'id' => (string) Str::uuid(),
                'name' => 'CFAP Standard Fluency Model',
                'accuracy_weight' => 50,
                'speed_weight' => 40,
                'completion_weight' => 0,
                'consistency_weight' => 10,
                'status' => FluencyConfigStatus::ACTIVE,
                'created_by' => $superAdmin->id,
            ]
        );

        // 10. Sample Assessment / Exam with Strict Timer
        $exam = Exam::firstOrCreate(
            ['school_id' => $school->id, 'title' => 'JSS1 Mathematics Mid-Term Assessment'],
            [
                'id' => (string) Str::uuid(),
                'subject_id' => $mathSubject->id,
                'class_id' => $jss1->id,
                'teacher_id' => $teacherUser->id,
                'session_id' => $session->id,
                'term_id' => $term->id,
                'description' => 'Speed & Cognitive Fluency Mathematics Evaluation',
                'instructions' => 'Answer all questions. Strict 45-second timer per question. No backtracking allowed.',
                'assessment_type' => AssessmentType::TEST,
                'scoring_mode' => AssessmentScoringMode::TCFA_COGNITIVE,
                'duration_seconds' => 900,
                'per_question_time_seconds' => 45, // Strict per-question timer
                'status' => ExamStatus::ACTIVE,
                'total_marks' => 20,
                'created_by_id' => $teacherUser->id,
            ]
        );

        // Sample Questions
        $questionsData = [
            [
                'text' => 'What is the value of 15 x 12?',
                'a' => '170', 'b' => '180', 'c' => '190', 'd' => '160',
                'correct' => AnswerKey::B,
                'marks' => 2,
            ],
            [
                'text' => 'Simplify the algebraic expression: 3x + 7x - 4x',
                'a' => '6x', 'b' => '10x', 'c' => '4x', 'd' => '7x',
                'correct' => AnswerKey::A,
                'marks' => 2,
            ],
            [
                'text' => 'What is the prime factorization of 36?',
                'a' => '2 x 3', 'b' => '2^2 x 3^2', 'c' => '4 x 9', 'd' => '6 x 6',
                'correct' => AnswerKey::B,
                'marks' => 2,
            ],
            [
                'text' => 'Convert 0.75 into a simple fraction in lowest terms.',
                'a' => '1/2', 'b' => '2/3', 'c' => '3/4', 'd' => '4/5',
                'correct' => AnswerKey::C,
                'marks' => 2,
            ],
            [
                'text' => 'Find the perimeter of a rectangle with length 8cm and width 5cm.',
                'a' => '26cm', 'b' => '40cm', 'c' => '13cm', 'd' => '20cm',
                'correct' => AnswerKey::A,
                'marks' => 2,
            ],
        ];

        foreach ($questionsData as $qIdx => $q) {
            Question::firstOrCreate(
                ['exam_id' => $exam->id, 'sequence_order' => $qIdx + 1],
                [
                    'id' => (string) Str::uuid(),
                    'question_type' => QuestionType::OBJECTIVE,
                    'question_text' => $q['text'],
                    'option_a' => $q['a'],
                    'option_b' => $q['b'],
                    'option_c' => $q['c'],
                    'option_d' => $q['d'],
                    'correct_answer' => $q['correct'],
                    'difficulty_level' => DifficultyLevel::MEDIUM,
                    'marks' => $q['marks'],
                    'time_limit_seconds' => 45,
                    'sequence_order' => $qIdx + 1,
                    'created_by_id' => $teacherUser->id,
                ]
            );
        }
    }
}
