<?php

namespace App\Services;

use App\Models\AcademicGradingPolicy;
use App\Models\Exam;
use App\Models\ExamAttempt;
use App\Models\SchoolClass;
use App\Models\Subject;
use App\Models\Term;
use App\Models\User;
use Illuminate\Support\Collection;

class ResultCompositionService
{
    /**
     * Compute subject result composition for all students in a class.
     */
    public function computeClassSubjectResults(string $classId, string $subjectId, string $termId): Collection
    {
        $class = SchoolClass::with('students.user')->findOrFail($classId);
        $subject = Subject::findOrFail($subjectId);
        $policy = AcademicGradingPolicy::where('school_id', $class->school_id)->first();

        $caWeight = $policy?->ca_weight ?? 30.0;
        $examWeight = $policy?->exam_weight ?? 70.0;
        $gradeBands = $policy?->grade_bands ?? [
            ['from' => 80, 'to' => 100, 'grade' => 'A1', 'remark' => 'Distinction'],
            ['from' => 70, 'to' => 79, 'grade' => 'B2', 'remark' => 'Very Good'],
            ['from' => 60, 'to' => 69, 'grade' => 'C4', 'remark' => 'Credit'],
            ['from' => 50, 'to' => 59, 'grade' => 'C6', 'remark' => 'Credit'],
            ['from' => 45, 'to' => 49, 'grade' => 'D7', 'remark' => 'Pass'],
            ['from' => 40, 'to' => 44, 'grade' => 'E8', 'remark' => 'Pass'],
            ['from' => 0, 'to' => 39, 'grade' => 'F9', 'remark' => 'Fail'],
        ];

        // Fetch all assessments in this subject & term
        $assessments = Exam::where('class_id', $classId)
            ->where('subject_id', $subjectId)
            ->where('term_id', $termId)
            ->where('status', 'ACTIVE')
            ->get();

        $students = $class->students;
        $results = collect();

        foreach ($students as $student) {
            $user = $student->user;
            if (!$user) continue;

            $caTotalMarks = 0;
            $caMaxMarks = 0;
            $examTotalMarks = 0;
            $examMaxMarks = 0;

            foreach ($assessments as $assessment) {
                $attempt = ExamAttempt::where('exam_id', $assessment->id)
                    ->where('student_id', $user->id)
                    ->where('status', 'COMPLETED')
                    ->first();

                $marksObtained = $attempt?->total_marks_obtained ?? 0;
                $maxMarks = $assessment->total_marks > 0 ? $assessment->total_marks : 100;

                if ($assessment->assessment_type === 'EXAMINATION') {
                    $examTotalMarks += $marksObtained;
                    $examMaxMarks += $maxMarks;
                } else {
                    // Classwork, Quizzes, Tests, Continuous Assessments
                    $caTotalMarks += $marksObtained;
                    $caMaxMarks += $maxMarks;
                }
            }

            // Calculate weighted percentages
            $caScore = $caMaxMarks > 0 ? ($caTotalMarks / $caMaxMarks) * $caWeight : 0;
            $examScore = $examMaxMarks > 0 ? ($examTotalMarks / $examMaxMarks) * $examWeight : 0;
            $totalScore = round($caScore + $examScore, 1);

            // Resolve Grade & Remark
            $grade = 'F9';
            $remark = 'Fail';
            foreach ($gradeBands as $band) {
                if ($totalScore >= $band['from'] && $totalScore <= $band['to']) {
                    $grade = $band['grade'];
                    $remark = $band['remark'];
                    break;
                }
            }

            $results->push([
                'studentId' => $user->id,
                'studentName' => $user->full_name,
                'admissionNumber' => $student->admission_number ?? 'N/A',
                'caScore' => round($caScore, 1),
                'caWeight' => $caWeight,
                'examScore' => round($examScore, 1),
                'examWeight' => $examWeight,
                'totalScore' => $totalScore,
                'grade' => $grade,
                'remark' => $remark,
            ]);
        }

        // Compute Class Positions (Rankings)
        $sorted = $results->sortByDesc('totalScore')->values();
        $ranked = $sorted->map(function ($item, $index) {
            $item['position'] = $index + 1;
            return $item;
        });

        return $ranked;
    }
}
