<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AuditLogController extends Controller
{
    /**
     * Display ecosystem-wide security and governance audit logs.
     */
    public function index(Request $request): Response
    {
        // Demonstration audit log stream
        $logs = [
            [
                'id' => 'log-1',
                'actor' => 'Sarah Johnson (Teacher)',
                'role' => 'TEACHER',
                'action' => 'FINALIZED_ESSAY_REVIEW',
                'resource' => 'EssayEvaluation #01a0c8',
                'details' => 'Approved AI essay score of 8.5/10 for student Emeka Okafor.',
                'ipAddress' => '192.168.1.45',
                'timestamp' => '3 mins ago',
            ],
            [
                'id' => 'log-2',
                'actor' => 'Haven Admin (School Admin)',
                'role' => 'SCHOOL_ADMIN',
                'action' => 'UPDATED_GRADING_POLICY',
                'resource' => 'AcademicGradingPolicy',
                'details' => 'Updated CA weight to 30% and Exam weight to 70%.',
                'ipAddress' => '102.89.34.12',
                'timestamp' => '18 mins ago',
            ],
            [
                'id' => 'log-3',
                'actor' => 'EduSphere AI Service',
                'role' => 'SYSTEM_AI',
                'action' => 'GENERATED_ESSAY_EVALUATION',
                'resource' => 'StudentAnswer #398a',
                'details' => 'Generated rubric evaluation with 92% confidence.',
                'ipAddress' => '127.0.0.1',
                'timestamp' => '42 mins ago',
            ],
            [
                'id' => 'log-4',
                'actor' => 'Super Administrator',
                'role' => 'SUPER_ADMIN',
                'action' => 'PROVISIONED_NEW_SCHOOL',
                'resource' => 'School [Haven Academy]',
                'details' => 'Configured school tenant and allocated initial storage pool.',
                'ipAddress' => '197.210.8.90',
                'timestamp' => '2 hours ago',
            ],
            [
                'id' => 'log-5',
                'actor' => 'Emeka Okafor (Student)',
                'role' => 'STUDENT',
                'action' => 'SUBMITTED_EXAM_ATTEMPT',
                'resource' => 'ExamAttempt #1188e8',
                'details' => 'Submitted Mathematics Mid-Term CBT exam (Score: 85%).',
                'ipAddress' => '105.112.4.78',
                'timestamp' => '3 hours ago',
            ],
        ];

        return Inertia::render('Admin/AuditLogs/Index', [
            'logs' => $logs,
        ]);
    }
}
