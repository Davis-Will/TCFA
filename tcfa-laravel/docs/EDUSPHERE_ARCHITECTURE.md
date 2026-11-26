# EduSphere Architecture Blueprint
### The Integrated Learning, Assessment, Examination & Academic Intelligence Platform

> **The Golden Rule of EduSphere:**  
> *AI suggests. Analytics explain. Rules calculate. Teachers review. Administrators govern. Humans decide.*  
> *No AI suggestion becomes an official academic result until it passes through the configured review/finalization workflow.*

---

## 1. Core Platform Vision & Academic Lifecycle

EduSphere manages the complete institutional academic lifecycle:

$$\text{Teach} \longrightarrow \text{Assess} \longrightarrow \text{Examine} \longrightarrow \text{Grade} \longrightarrow \text{Review} \longrightarrow \text{Compute Results} \longrightarrow \text{Analyze} \longrightarrow \text{Intervene}$$

```mermaid
flowchart TD
    subgraph S1 ["1. Academic Scope & Security"]
        School["School / Tenant"] --> Session["Academic Session"]
        Session --> Term["Term"]
        Term --> ClassEntity["Class & Class Arm"]
        ClassEntity --> SubjectEntity["Subject & Teacher Assignment"]
    end

    subgraph S2 ["2. Curriculum & Learning (LMS)"]
        SubjectEntity --> Course["Course"]
        Course --> Topic["Topic / Module"]
        Topic --> Material["Learning Materials (PDF, DOC, PPT, Videos, Lessons)"]
    end

    subgraph S3 ["3. Assessment & Examination Engine"]
        SubjectEntity --> Assessment["Polymorphic Assessment Engine"]
        Assessment --> Policy["Configurable Policy (Timing, Nav, Retakes, Feedback)"]
        Assessment --> QuestionBank["Question Engine (MCQ, Essays, Short Answer, Rubrics)"]
        Assessment --> LiveExam["Examination Session & Attempt Runner"]
    end

    subgraph S4 ["4. Intelligent Grading & Review"]
        LiveExam --> ObjectiveAuto["Objective Auto-Grader (Instant Key Match)"]
        LiveExam --> EssayAI["AI Essay Evaluator (Strictly Scoped to Teacher's Rubric)"]
        ObjectiveAuto --> TeacherReviewQueue["Teacher Review & Override Queue"]
        EssayAI --> TeacherReviewQueue
        TeacherReviewQueue --> FinalizedAssessment["Finalized Assessment Marks"]
    end

    subgraph S5 ["5. Result Composition Engine"]
        FinalizedAssessment --> ResultEngine["Formula-Driven Result Composition (CA + Exam)"]
        ResultEngine --> OfficialResult["Official Immutable Terminal Results"]
    end

    subgraph S6 ["6. Dual Intelligence & Analytics"]
        OfficialResult --> AcademicAnalytics["Academic Analytics (Scores, Mastery, Topics, Trends)"]
        LiveExam --> CognitiveAnalytics["Cognitive Analytics (Speed, Accuracy, Latency, CFI / TCFA)"]
        AcademicAnalytics --> Intervention["Diagnostic Intelligence & Remedial Interventions"]
        CognitiveAnalytics --> Intervention
        Intervention --> ReportCard["Report Cards & Stakeholder Dashboards"]
    end
```

---

## 2. The 14 Business Domain Modules

The EduSphere backend is organized into 14 distinct business domains:

```text
app/
├── Modules/
│   ├── Identity/          # Users, Roles (SuperAdmin, SchoolAdmin, FormTeacher, Teacher, Student, Parent), Permissions
│   ├── School/            # Schools, Academic Sessions, Terms, Classes, Arms, Student Enrollments
│   ├── Curriculum/        # Subjects, Courses, Topics, Curriculum Modules
│   ├── Learning/          # Learning Materials, Folders, File Versions, Access Logs
│   ├── Assessment/        # Assessment definitions (Classwork, Quizzes, Tests, Exams), Question Engine, Rubrics
│   ├── Examination/       # Live exam sessions, student attempts, timers, anti-cheat, answer submissions
│   ├── Grading/           # Objective autograding, AI rubric evaluation against teacher criteria, review queue
│   ├── Results/           # Dynamic Result Composition Engine, custom school formulas (CA% + Exam%), snapshots
│   ├── Analytics/         # Academic Analytics: subject/topic performance, student improvement, class trends
│   ├── Cognitive/         # Cognitive Analytics: response speed, latency, accuracy efficiency, TCFA/CFI integration
│   ├── Intelligence/      # Pedagogical diagnostics, at-risk student detection, curriculum weakness insights
│   ├── Reporting/         # Official Terminal Report Cards, Transcripts, PDF generation, performance summaries
│   └── Audit/             # Activity logs, grade modification trails, result computation history, AI audit logs
```

---

## 3. Core Domain Rules & Policies

### A. Academic Scoping & Multi-Tenant Authorization
* **Rule:** Access is strictly derived from **School $\rightarrow$ Session $\rightarrow$ Term $\rightarrow$ Class $\rightarrow$ Arm $\rightarrow$ Subject $\rightarrow$ Teacher Assignment / Student Enrollment**.
* Server-side policies enforce isolation. A student in `JSS2A Mathematics` cannot query `JSS2B` materials, assessments of other classes, or other students' results.

### B. Single Assessment Engine with Configurable Policies
Instead of separate apps for Classwork, Quizzes, and Exams, one unified engine dynamically configures behavior:
* **Timing Policy:** `UNTIMED` | `TOTAL_DURATION` | `PER_QUESTION_STRICT` | `SECTION_TIMED`
* **Navigation Policy:** `FREE_NAVIGATION` | `SEQUENTIAL_NO_BACKTRACKING` (Strict CBT mode)
* **Ordering Policy:** `FIXED` | `RANDOMIZED_QUESTIONS` | `RANDOMIZED_OPTIONS`
* **Attempt Policy:** `SINGLE_ATTEMPT` | `MULTIPLE_ATTEMPTS` | `UNLIMITED_PRACTICE`
* **Feedback Policy:** `IMMEDIATE` | `POST_SUBMISSION` | `AFTER_TEACHER_REVIEW` | `HIDDEN_UNTIL_PUBLISHED`

### C. Intelligent Grading Principles
1. **Teacher as Absolute Authority:** The teacher creates the prompt, expected model answer, and scoring criteria.
2. **Context-Bound AI Evaluation:** AI compares student essays *strictly* against the teacher's rubric. It never hallucinates outside internet opinions.
3. **Provisional Suggestions:** AI generates suggested scores, strength highlights, and missing concept breakdowns. No AI score is official until accepted or overridden by the teacher.

### D. Result Composition Engine
* Schools configure their own mathematical result composition formulas via administration:
  $$\text{Official Result} = \sum (\text{Component}_i \times \text{Weight}_i)$$
* Example:
  $$\underbrace{\text{Classwork (10\%)} + \text{Test 1 (20\%)}}_{\text{Continuous Assessment: 30\%}} + \underbrace{\text{Examination (70\%)}}_{\text{Exam: 70\%}} = 100\%$$
* Supports custom grading scales (e.g. A1, B2, C4 or A, B, C, F), remark templates, position rankings, and immutable publication snapshots.

### E. Decoupled Cognitive (TCFA) Integration
* Cognitive fluency metrics (response latency, accuracy, consistency, speed efficiency, CFI) are computed asynchronously via a clean service contract (`CognitiveFluencyServiceInterface`), keeping the core LMS modular and fast.

---

## 4. System Roles & Matrix

| Role | Domain Scope & Capabilities |
| :--- | :--- |
| **Super Admin** | Global system configuration, multi-school tenancy governance, core models. |
| **School Admin** | School-level sessions, terms, classes, arms, subject assignments, and result composition policies. |
| **Form Teacher** | Class-wide cross-subject academic overview, student behavior, attendance, composite report card remarks. |
| **Teacher** | Subject curriculum, material uploads, assessment/question creation, essay grading review, subject analytics. |
| **Student** | Accessing authorized enrolled lessons, taking timed assessments, viewing published results and personal growth. |
| **Parent** | (Extensible) Viewing linked student report cards, attendance, and teacher feedback. |
