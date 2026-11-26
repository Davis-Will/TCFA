<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class TestEndpointsCommand extends Command
{
    protected $signature = 'edusphere:test-endpoints';
    protected $description = 'Test internal resolution of all EduSphere endpoints';

    public function handle(): int
    {
        $admin = User::where('email', 'schooladmin@spip.local')->firstOrFail();
        Auth::login($admin);

        $this->info('Testing /grading/results...');
        $resController = app(\App\Http\Controllers\ResultCompositionController::class);
        $res = $resController->index(Request::create('/grading/results'));
        $this->info('✓ /grading/results OK');

        $this->info('Testing /learning/materials...');
        $matController = app(\App\Http\Controllers\LearningMaterialController::class);
        $mat = $matController->index(Request::create('/learning/materials'));
        $this->info('✓ /learning/materials OK');

        $this->info('Testing /grading/review...');
        $revController = app(\App\Http\Controllers\AiEssayGradingController::class);
        $rev = $revController->reviewQueue(Request::create('/grading/review'));
        $this->info('✓ /grading/review OK');

        $this->info('Testing /analytics...');
        $anaController = app(\App\Http\Controllers\AnalyticsController::class);
        $ana = $anaController->index();
        $this->info('✓ /analytics OK');

        $this->info('All EduSphere core endpoints verified successfully!');
        return 0;
    }
}
