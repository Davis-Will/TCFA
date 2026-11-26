<?php

namespace Tests\Feature;

use App\Models\School;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ResultCompositionTest extends TestCase
{
    public function test_grading_results_endpoint_renders_successfully(): void
    {
        $admin = User::where('email', 'schooladmin@spip.local')->first();
        $response = $this->actingAs($admin)->get('/grading/results');

        $response->assertStatus(200);
    }
}
