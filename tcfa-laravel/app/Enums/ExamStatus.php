<?php

namespace App\Enums;

enum ExamStatus: string { case DRAFT = 'DRAFT'; case SCHEDULED = 'SCHEDULED'; case PUBLISHED = 'PUBLISHED'; case ACTIVE = 'ACTIVE'; case CLOSED = 'CLOSED'; case ARCHIVED = 'ARCHIVED'; case LIVE = 'LIVE'; case COMPLETED = 'COMPLETED'; case CANCELLED = 'CANCELLED'; }
