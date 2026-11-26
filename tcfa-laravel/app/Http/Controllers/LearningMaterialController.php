<?php

namespace App\Http\Controllers;

use App\Enums\MaterialType;
use App\Models\LearningMaterial;
use App\Models\LearningMaterialVersion;
use App\Models\SchoolClass;
use App\Models\Subject;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class LearningMaterialController extends Controller
{
    /**
     * Display learning materials scoped to student's class or teacher's subjects.
     */
    public function index(Request $request): Response
    {
        $user = Auth::user();
        $query = LearningMaterial::with(['subject', 'class', 'arm', 'createdBy'])
            ->withCount('versions')
            ->where('is_published', true)
            ->latest();

        // If student, strictly scope to their enrolled class and arm
        if ($user->isStudent() && $user->student) {
            $student = $user->student;
            $query->where('class_id', $student->class_id)
                  ->where(function ($q) use ($student) {
                      $q->whereNull('arm_id')
                        ->orWhere('arm_id', $student->arm_id);
                  });
        }

        $materials = $query->paginate(15)->through(function ($mat) {
            return [
                'id' => $mat->id,
                'title' => $mat->title,
                'description' => $mat->description,
                'folder' => $mat->folder ?? 'General',
                'materialType' => $mat->material_type?->value ?? $mat->material_type,
                'subject' => $mat->subject?->name,
                'class' => $mat->class?->name,
                'arm' => $mat->arm?->name,
                'author' => $mat->createdBy?->full_name,
                'version' => $mat->current_version,
                'createdAt' => $mat->created_at->format('M d, Y'),
            ];
        });

        return Inertia::render('Learning/Materials/Index', [
            'materials' => $materials,
            'classes' => !$user->isStudent() ? SchoolClass::where('is_active', true)->get(['id', 'name']) : [],
            'subjects' => !$user->isStudent() ? Subject::where('is_active', true)->get(['id', 'name', 'class_id']) : [],
            'materialTypes' => array_column(MaterialType::cases(), 'value'),
        ]);
    }

    /**
     * Store a new educational material (PDF, Doc, Video, Lesson).
     */
    public function store(Request $request): RedirectResponse
    {
        $user = Auth::user();

        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'description' => 'nullable|string',
            'folder' => 'nullable|string|max:100',
            'material_type' => 'required|string',
            'class_id' => 'required|uuid|exists:classes,id',
            'subject_id' => 'required|uuid|exists:subjects,id',
            'arm_id' => 'nullable|uuid|exists:class_arms,id',
            'content' => 'nullable|string', // Rich-text lesson content
            'file' => 'nullable|file|max:51200', // Max 50MB
        ]);

        $targetClass = SchoolClass::find($validated['class_id']);
        $schoolId = $user->school_id ?? $targetClass?->school_id ?? \App\Models\School::first()?->id;
        $activeSession = \App\Models\AcademicSession::where('is_current', true)->first();
        $activeTerm = \App\Models\Term::where('is_current', true)->first();

        $material = LearningMaterial::create([
            'id' => (string) Str::uuid(),
            'school_id' => $schoolId,
            'session_id' => $activeSession?->id ?? (string) Str::uuid(),
            'term_id' => $activeTerm?->id ?? (string) Str::uuid(),
            'class_id' => $validated['class_id'],
            'subject_id' => $validated['subject_id'],
            'arm_id' => $validated['arm_id'] ?? null,
            'folder' => $validated['folder'] ?? 'General',
            'title' => $validated['title'],
            'description' => $validated['description'] ?? null,
            'content' => $validated['content'] ?? null,
            'material_type' => $validated['material_type'],
            'current_version' => 1,
            'is_published' => true,
            'created_by_id' => $user->id,
        ]);

        // Handle File Upload if attached
        if ($request->hasFile('file')) {
            $file = $request->file('file');
            $path = $file->store('materials/' . $material->id, 'public');

            LearningMaterialVersion::create([
                'id' => (string) Str::uuid(),
                'material_id' => $material->id,
                'version_number' => 1,
                'file_name' => $file->hashName(),
                'original_name' => $file->getClientOriginalName(),
                'mime_type' => $file->getClientMimeType(),
                'file_size' => $file->getSize(),
                'storage_path' => $path,
                'uploaded_by_id' => $user->id,
            ]);
        }

        return back()->with('success', 'Learning material published successfully.');
    }
}
