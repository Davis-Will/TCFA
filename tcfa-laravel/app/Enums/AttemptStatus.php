<?php

namespace App\Enums;

enum AttemptStatus: string { case NOT_STARTED = 'NOT_STARTED'; case IN_PROGRESS = 'IN_PROGRESS'; case COMPLETED = 'COMPLETED'; case TIMED_OUT = 'TIMED_OUT'; case ABANDONED = 'ABANDONED'; }
