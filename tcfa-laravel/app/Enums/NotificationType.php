<?php

namespace App\Enums;

enum NotificationType: string { case SYSTEM = 'SYSTEM'; case EXAM = 'EXAM'; case RESULT = 'RESULT'; case MESSAGE = 'MESSAGE'; case ALERT = 'ALERT'; }
