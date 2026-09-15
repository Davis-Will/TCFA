'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingRow,
  Modal,
  Select,
  useToast,
} from '@/components/ui';
import { formatSubjectName, formatClassName, toTitleCase } from '@/lib/formatters';

interface ClassOption {
  id: string;
  name: string;
}

interface TeacherOption {
  id: string;
  firstName: string;
  lastName: string;
}

interface SchoolOption {
  id: string;
  name: string;
  code: string;
}

interface TeacherAssignment {
  id: string;
  isActive: boolean;
  teacher: { id: string; firstName: string; lastName: string };
  class: { id: string; name: string };
  arm: { id: string; name: string } | null;
}

interface Subject {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  class: { id: string; name: string; levelOrder: number };
  _count: { exams: number };
}

export function SubjectsClient({ roleCode }: { roleCode: string }) {
  const isSuper = roleCode === 'SUPER_ADMIN';
  const canCreateSubject =
    roleCode === 'SCHOOL_ADMIN' || roleCode === 'SUPER_ADMIN';
  const { notify } = useToast();

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [schoolId, setSchoolId] = useState('');
  const [classId, setClassId] = useState('');
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [subjectModal, setSubjectModal] = useState(false);
  const [editSubject, setEditSubject] = useState<Subject | null>(null);
  const [classOptions, setClassOptions] = useState<ClassOption[]>([]);
  const [teacherOptions, setTeacherOptions] = useState<TeacherOption[]>([]);

  const load = useCallback(() => {
    if ((isSuper && !schoolId) || !classId) {
      return;
    }
    const params = new URLSearchParams();
    params.set('classId', classId);
    if (schoolId) params.set('schoolId', schoolId);
    apiFetch<Subject[]>(
      `subjects${params.toString() ? `?${params.toString()}` : ''}`,
    )
      .then((data) => setSubjects(data))
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : 'Failed to load subjects');
      })
      .finally(() => setLoading(false));
  }, [classId, schoolId, isSuper]);

  const loadClasses = useCallback(
    (scopedSchoolId: string) => {
      const qs = scopedSchoolId ? `?schoolId=${scopedSchoolId}` : '';
      apiFetch<ClassOption[]>(`classes${qs}`)
        .then((data) => setClassOptions(data))
        .catch(() => {
          // non-fatal
        });
    },
    [],
  );

  const loadTeachers = useCallback(() => {
    const qs = schoolId ? `&schoolId=${schoolId}` : '';
    apiFetch<{ items: TeacherOption[] }>(
      `users?roleCode=TEACHER&limit=100${qs}`,
    )
      .then((data) => setTeacherOptions(data.items))
      .catch(() => {
        // non-fatal
      });
  }, [schoolId]);

  useEffect(() => {
    void load();
    void loadClasses(schoolId);
    void loadTeachers();
    if (isSuper) {
      apiFetch<{ items: SchoolOption[] }>('schools?limit=100')
        .then((data) => setSchools(data.items))
        .catch(() => {
          // non-fatal
        });
    }
  }, [load, loadClasses, loadTeachers, schoolId, isSuper]);

  function toggleSubject(subject: Subject) {
    setExpandedId((prev) => (prev === subject.id ? null : subject.id));
  }

  function reload() {
    if ((isSuper && !schoolId) || !classId) {
      setSubjects([]);
      return;
    }
    setLoading(true);
    setError('');
    void load();
  }

  async function toggleActive(subject: Subject) {
    const activating = !subject.isActive;
    if (
      !activating &&
      !window.confirm(
        'Deactivate this subject? It will no longer be shown as active.',
      )
    ) {
      return;
    }
    try {
      await apiFetch(`subjects/${subject.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: activating }),
      });
      notify(activating ? 'Subject activated' : 'Subject deactivated');
      reload();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to update subject');
    }
  }

  return (
    <div className="space-y-6">
      {/* Executive Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-zinc-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl dark:from-zinc-950 dark:via-indigo-950 dark:to-zinc-900">
        <div className="absolute -right-10 -top-10 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-indigo-200 backdrop-blur-md border border-white/15">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              ACADEMIC SUBJECT MANAGEMENT ENGINE
            </div>
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
              Subject Catalogue &amp; Allocations
            </h1>
            <p className="text-sm font-medium text-slate-300 leading-relaxed">
              Class-scoped subjects, curriculum organization, question bank mapping, and teacher assignments.
            </p>
          </div>

          {canCreateSubject && (
            <button
              onClick={() => setSubjectModal(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-600 hover:from-indigo-600 hover:to-pink-700 text-white px-5 py-2.5 text-xs font-black shadow-lg shadow-indigo-500/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
              </svg>
              New Subject
            </button>
          )}
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      {/* Glassmorphic Filter Card */}
      <Card
        title="Subject Directory"
        description="Filter subjects by school and class to view curriculum items."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isSuper && (
              <Select
                aria-label="Filter by school"
                value={schoolId}
                onChange={(e) => {
                  setSchoolId(e.target.value);
                  setClassId('');
                }}
                className="w-52"
                disabled={schools.length === 0}
              >
                <option value="">-- Select School --</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </Select>
            )}
            <Select
              aria-label="Filter by class"
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="w-48"
            >
              <option value="">-- Select Class --</option>
              {classOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {formatClassName(c.name)}
                </option>
              ))}
            </Select>
          </div>
        }
      >
        {isSuper && !schoolId ? (
          <EmptyState
            title="School Selection Required"
            description="Please select a School and Class from the dropdowns above to view and manage subjects."
          />
        ) : !classId ? (
          <EmptyState
            title="Class Selection Required"
            description="Please select a Class from the filter above to view subjects for that class."
          />
        ) : loading ? (
          <LoadingRow label="Loading subjects for selected class…" />
        ) : subjects.length === 0 ? (
          <EmptyState
            title="No subjects found for this class"
            description="Add a subject to this class using the New Subject button."
          />
        ) : (
          <ul className="space-y-3">
            {subjects.map((subject) => (
              <li
                key={subject.id}
                className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 transition-all shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (canCreateSubject) toggleSubject(subject);
                    }}
                    className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left group cursor-pointer"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <p className="text-base font-black tracking-tight text-zinc-950 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                          {formatSubjectName(subject.name)}
                        </p>
                        <span className="rounded-lg bg-indigo-50 dark:bg-indigo-950/80 px-2 py-0.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                          {formatClassName(subject.class.name)}
                        </span>
                        {!subject.isActive && <Badge color="red">Inactive</Badge>}
                      </div>
                      <p className="text-xs font-semibold text-zinc-600 dark:text-slate-300">
                        {subject.description ? (
                          <span>{subject.description}</span>
                        ) : (
                          <span className="italic text-zinc-400">No subject description provided</span>
                        )}
                      </p>
                    </div>
                    <div className="shrink-0 flex items-center gap-2">
                      <span className="rounded-full bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1 text-xs font-bold text-zinc-700 dark:text-slate-300">
                        {subject._count.exams} exam{subject._count.exams === 1 ? '' : 's'}
                      </span>
                      {canCreateSubject && (
                        <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 group-hover:underline">
                          {expandedId === subject.id ? 'Hide Allocations ▴' : 'Teachers & Scope ▾'}
                        </span>
                      )}
                    </div>
                  </button>

                  {canCreateSubject && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setEditSubject(subject)}
                      >
                        Edit
                      </Button>
                      {subject.isActive ? (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => void toggleActive(subject)}
                        >
                          Deactivate
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void toggleActive(subject)}
                        >
                          Activate
                        </Button>
                      )}
                    </div>
                  )}
                </div>

                {canCreateSubject && expandedId === subject.id && (
                  <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                    <TeacherAssignmentSection
                      subject={subject}
                      classes={classOptions}
                      teachers={teacherOptions}
                      onChanged={reload}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {subjectModal && (
        <SubjectModal
          schoolId={schoolId}
          classes={classOptions}
          onClose={() => setSubjectModal(false)}
          onCreated={() => {
            setSubjectModal(false);
            reload();
          }}
        />
      )}
      {editSubject && (
        <EditSubjectModal
          subject={editSubject}
          onClose={() => setEditSubject(null)}
          onSaved={() => {
            setEditSubject(null);
            reload();
            notify('Subject updated');
          }}
        />
      )}
    </div>
  );
}

function SubjectModal({
  schoolId,
  classes,
  onClose,
  onCreated,
}: {
  schoolId: string;
  classes: ClassOption[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState({
    classId: '',
    name: '',
    description: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = Boolean(form.classId && form.name.trim());

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      await apiFetch<{ id: string }>('subjects', {
        method: 'POST',
        body: JSON.stringify({
          classId: form.classId,
          name: form.name.trim(),
          description: form.description.trim() || undefined,
          ...(schoolId ? { schoolId } : {}),
        }),
      });
      onCreated();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to create subject');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title="New subject"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => void submit()}
            disabled={!canSubmit}
            loading={submitting}
          >
            Create subject
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <ErrorBanner message={error} />}
        <Select
          label="Class"
          value={form.classId}
          onChange={(e) => setForm({ ...form, classId: e.target.value })}
        >
          <option value="">Select class</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Input
          label="Name"
          placeholder="e.g. Mathematics"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <Input
          label="Description"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
      </div>
    </Modal>
  );
}

function EditSubjectModal({
  subject,
  onClose,
  onSaved,
}: {
  subject: Subject;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    name: subject.name,
    description: subject.description ?? '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = form.name.trim();

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`subjects/${subject.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.name.trim(),
          description: form.description.trim() || undefined,
        }),
      });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to update subject');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title={`Edit ${subject.name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={() => void submit()}
            disabled={!canSubmit}
            loading={submitting}
          >
            Save changes
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <ErrorBanner message={error} />}
        <Input
          label="Name"
          placeholder="e.g. Mathematics"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <Input
          label="Description"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
      </div>
    </Modal>
  );
}

function TeacherAssignmentSection({
  subject,
  classes,
  teachers,
  onChanged,
}: {
  subject: Subject;
  classes: ClassOption[];
  teachers: TeacherOption[];
  onChanged: () => void;
}) {
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [teacherId, setTeacherId] = useState('');
  const [classId, setClassId] = useState(subject.class?.id ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const { notify } = useToast();

  const load = useCallback(() => {
    apiFetch<TeacherAssignment[]>(
      `teacher-assignments?subjectId=${subject.id}`,
    )
      .then((data) => setAssignments(data))
      .catch((e) => {
        setError(
          e instanceof ApiError ? e.message : 'Failed to load assignments',
        );
      })
      .finally(() => setLoading(false));
  }, [subject.id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function assign() {
    if (!teacherId || !classId) return;
    setSubmitting(true);
    setError('');
    try {
      await apiFetch('teacher-assignments', {
        method: 'POST',
        body: JSON.stringify({
          teacherId,
          subjectId: subject.id,
          classId,
        }),
      });
      setTeacherId('');
      notify('Teacher assigned');
      void load();
      onChanged();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to assign teacher');
    } finally {
      setSubmitting(false);
    }
  }

  async function unassign(id: string) {
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`teacher-assignments/${id}`, { method: 'DELETE' });
      notify('Teacher unassigned');
      void load();
      onChanged();
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : 'Failed to unassign teacher',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 p-4 space-y-3.5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-base">👨‍🏫</span>
          <h4 className="text-xs font-black uppercase tracking-wider text-zinc-900 dark:text-slate-100">
            Teacher Allocations ({assignments.length})
          </h4>
        </div>
        <span className="rounded-full bg-indigo-100 dark:bg-indigo-950 px-2.5 py-0.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
          {formatSubjectName(subject.name)} · {formatClassName(subject.class.name)}
        </span>
      </div>

      {error && <ErrorBanner message={error} />}

      {loading ? (
        <LoadingRow label="Loading teacher assignments…" />
      ) : assignments.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 p-3 text-center">
          <p className="text-xs font-semibold text-zinc-600 dark:text-slate-400">
            No teachers assigned to teach {formatSubjectName(subject.name)} in this class yet.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {assignments.map((assignment) => (
            <li
              key={assignment.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white p-3 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 font-black text-xs text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  {assignment.teacher.firstName[0]}{assignment.teacher.lastName[0]}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-zinc-950 dark:text-slate-100 truncate">
                    {toTitleCase(assignment.teacher.firstName)} {toTitleCase(assignment.teacher.lastName)}
                  </p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-slate-300">
                      {formatClassName(assignment.class.name)}
                      {assignment.arm ? ` · Arm ${toTitleCase(assignment.arm.name)}` : ''}
                    </span>
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      ● Active
                    </span>
                  </div>
                </div>
              </div>
              <Button
                variant="danger"
                size="sm"
                loading={submitting}
                onClick={() => void unassign(assignment.id)}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}

      {/* Assignment Input Form */}
      <div className="rounded-xl border border-dashed border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/30 p-3.5 space-y-2.5">
        <p className="text-xs font-black uppercase tracking-wider text-indigo-900 dark:text-indigo-200">
          + Assign Teacher to {formatSubjectName(subject.name)}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
          <Select
            label="Teacher"
            value={teacherId}
            onChange={(e) => setTeacherId(e.target.value)}
            className="w-full"
          >
            <option value="">-- Select Teacher --</option>
            {teachers.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>
                {toTitleCase(teacher.firstName)} {toTitleCase(teacher.lastName)}
              </option>
            ))}
          </Select>
          <Select
            label="Class Scope"
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            className="w-full"
          >
            <option value="">-- Select Class --</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {formatClassName(c.name)}
              </option>
            ))}
          </Select>
          <Button
            size="sm"
            onClick={() => void assign()}
            disabled={!teacherId || !classId || submitting}
            loading={submitting}
            className="w-full h-10 font-extrabold shadow-sm"
          >
            Assign Teacher
          </Button>
        </div>
      </div>
    </div>
  );
}
