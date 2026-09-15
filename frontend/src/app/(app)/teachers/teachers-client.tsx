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
  PageHeader,
  Select,
  useToast,
} from '@/components/ui';

interface TeacherItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  username: string;
  phone: string | null;
  isActive: boolean;
  status: string;
  gender: string | null;
  school: { id: string; name: string } | null;
  createdAt: string;
}

interface TeachersResponse {
  items: TeacherItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

interface Assignment {
  id: string;
  isActive: boolean;
  teacher: { id: string; firstName: string; lastName: string };
  subject: { id: string; name: string };
  class: { id: string; name: string };
  arm: { id: string; name: string } | null;
  session: { id: string; name: string } | null;
}

interface ClassOption {
  id: string;
  name: string;
  arms: Array<{ id: string; name: string }>;
}

interface SubjectOption {
  id: string;
  name: string;
}

interface SchoolOption {
  id: string;
  name: string;
  code: string;
}

export function TeachersClient({ roleCode }: { roleCode: string }) {
  const isSuper = roleCode === 'SUPER_ADMIN';
  const canManage = roleCode === 'SUPER_ADMIN' || roleCode === 'SCHOOL_ADMIN';
  const { notify } = useToast();

  const [teachers, setTeachers] = useState<TeacherItem[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [schoolId, setSchoolId] = useState('');
  const [classId, setClassId] = useState('');
  const [loading, setLoading] = useState(false);
  const [assignmentsLoading, setAssignmentsLoading] = useState(false);
  const [error, setError] = useState('');
  const [teacherModal, setTeacherModal] = useState(false);
  const [editTeacher, setEditTeacher] = useState<TeacherItem | null>(null);
  const [assignmentModal, setAssignmentModal] = useState(false);

  const loadClasses = useCallback((scopedSchoolId: string) => {
    const qs = scopedSchoolId ? `?schoolId=${scopedSchoolId}` : '';
    apiFetch<ClassOption[]>(`classes${qs}`)
      .then((data) => setClasses(data))
      .catch(() => setClasses([]));
  }, []);

  const loadTeachers = useCallback(() => {
    if ((isSuper && !schoolId) || !classId) {
      return;
    }
    const params = new URLSearchParams({ roleCode: 'TEACHER', limit: '100' });
    if (schoolId) params.set('schoolId', schoolId);
    params.set('classId', classId);
    apiFetch<TeachersResponse>(`users?${params.toString()}`)
      .then((data) => setTeachers(data.items))
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : 'Failed to load teachers');
      })
      .finally(() => setLoading(false));
  }, [schoolId, classId, isSuper]);

  const loadAssignments = useCallback(() => {
    if ((isSuper && !schoolId) || !classId) {
      return;
    }
    apiFetch<Assignment[]>('teacher-assignments')
      .then((data) => {
        const filtered = data.filter((a) => {
          if (classId && (a.class as { id?: string })?.id !== classId) return false;
          return true;
        });
        setAssignments(filtered);
      })
      .catch((e) => {
        setError(
          e instanceof ApiError
            ? e.message
            : 'Failed to load teacher assignments',
        );
      })
      .finally(() => setAssignmentsLoading(false));
  }, [classId, schoolId, isSuper]);

  useEffect(() => {
    loadClasses(schoolId);
    void loadTeachers();
    void loadAssignments();
    if (isSuper) {
      apiFetch<{ items: SchoolOption[] }>('schools?limit=100')
        .then((data) => setSchools(data.items))
        .catch(() => setSchools([]));
    }
  }, [isSuper, schoolId, loadClasses, loadTeachers, loadAssignments]);

  function changeSchool(val: string) {
    setSchoolId(val);
    setClassId('');
  }

  function reload() {
    if ((isSuper && !schoolId) || !classId) {
      setTeachers([]);
      setAssignments([]);
      return;
    }
    setLoading(true);
    setAssignmentsLoading(true);
    setError('');
    void loadTeachers();
    void loadAssignments();
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Teachers"
        description="Teacher accounts and their class-subject assignments."
        actions={
          canManage ? (
            <Button onClick={() => setTeacherModal(true)}>New teacher</Button>
          ) : undefined
        }
      />

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      )}

      {/* Glassmorphic Filter Card */}
      <Card
        title="Teacher Directory &amp; Class Scope"
        description="Filter teachers and assignments by school and class."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isSuper && (
              <Select
                aria-label="Filter by school"
                value={schoolId}
                onChange={(e) => changeSchool(e.target.value)}
                className="w-52"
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
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
        }
      >
        {isSuper && !schoolId ? (
          <EmptyState
            title="School Selection Required"
            description="Please select a School and Class from the dropdowns above to view teacher records."
          />
        ) : !classId ? (
          <EmptyState
            title="Class Selection Required"
            description="Please select a Class from the filter above to view teachers assigned to that class."
          />
        ) : loading ? (
          <LoadingRow label="Loading teachers for selected class…" />
        ) : teachers.length === 0 ? (
          <EmptyState
            title="No teachers found in this class"
            description="Create teacher accounts or assign teachers to this class."
          />
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {teachers.map((teacher) => (
              <li key={teacher.id} className="flex items-center justify-between gap-3 py-3.5 hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40 px-2 rounded-xl transition">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-zinc-900 dark:text-white">
                    {teacher.firstName} {teacher.lastName}
                  </p>
                  <p className="truncate text-xs font-medium text-zinc-600 dark:text-zinc-300">
                    {teacher.email}
                    {teacher.phone ? ` · ${teacher.phone}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge color={teacher.isActive ? 'green' : 'gray'}>
                    {teacher.status}
                  </Badge>
                  {canManage && (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setEditTeacher(teacher)}
                      >
                        Edit
                      </Button>
                      <Button
                        variant={teacher.isActive ? 'danger' : 'secondary'}
                        size="sm"
                        onClick={() => void toggleTeacherActive(teacher, notify, reload)}
                      >
                        {teacher.isActive ? 'Deactivate' : 'Activate'}
                      </Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="mt-4">
        <Card
          title="Class assignments"
          description="Teachers assigned to teach a subject in the selected class."
          actions={
            canManage ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setAssignmentModal(true)}
              >
                Assign teacher
              </Button>
            ) : undefined
          }
        >
          {isSuper && !schoolId ? (
            <EmptyState
              title="Select School and Class"
              description="Choose a school and class above to view teacher assignments."
            />
          ) : !classId ? (
            <EmptyState
              title="Select Class"
              description="Choose a class above to view teacher subject allocations."
            />
          ) : assignmentsLoading ? (
            <LoadingRow label="Loading class assignments…" />
          ) : assignments.length === 0 ? (
            <EmptyState
              title="No assignments in this class yet"
              description="Assign teachers to subjects in this class using the Assign teacher button."
            />
          ) : (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {assignments.map((assignment) => (
                <li
                  key={assignment.id}
                  className="flex items-center justify-between gap-3 py-3.5 hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40 px-2 rounded-xl transition"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-zinc-900 dark:text-white">
                      {assignment.teacher.firstName} {assignment.teacher.lastName}
                      <span className="font-black text-indigo-600 dark:text-indigo-400"> → </span>
                      {assignment.subject.name}
                    </p>
                    <p className="mt-0.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      {assignment.class.name}
                      {assignment.arm
                        ? ` · Arm ${assignment.arm.name}`
                        : ''}
                      {assignment.session
                        ? ` · ${assignment.session.name}`
                        : ' · Current session'}
                    </p>
                  </div>
                  {canManage && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        void deactivateAssignment(assignment.id, notify, reload)
                      }
                    >
                      Remove
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {teacherModal && (
        <CreateTeacherModal
          schoolId={schoolId}
          onClose={() => setTeacherModal(false)}
          onCreated={() => {
            setTeacherModal(false);
            reload();
            notify('Teacher created');
          }}
        />
      )}
      {editTeacher && (
        <EditTeacherModal
          teacher={editTeacher}
          roleCode={roleCode}
          onClose={() => setEditTeacher(null)}
          onSaved={() => {
            setEditTeacher(null);
            reload();
            notify('Teacher updated');
          }}
        />
      )}
      {assignmentModal && (
        <CreateAssignmentModal
          teachers={teachers}
          roleCode={roleCode}
          onClose={() => setAssignmentModal(false)}
          onCreated={() => {
            setAssignmentModal(false);
            reload();
            notify('Teacher assigned');
          }}
        />
      )}
    </div>
  );
}

async function deactivateAssignment(
  id: string,
  notify: (message: string, kind?: 'success' | 'error' | 'info' | 'warning') => void,
  reload: () => void,
) {
  try {
    await apiFetch(`teacher-assignments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: false }),
    });
    notify('Assignment removed');
  } catch (e) {
    notify(
      e instanceof ApiError ? e.message : 'Failed to remove assignment',
      'error',
    );
  }
  reload();
}

async function toggleTeacherActive(
  teacher: TeacherItem,
  notify: (message: string, kind?: 'success' | 'error' | 'info' | 'warning') => void,
  reload: () => void,
) {
  try {
    await apiFetch(`users/${teacher.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !teacher.isActive }),
    });
    notify(teacher.isActive ? 'Teacher deactivated' : 'Teacher activated');
  } catch (e) {
    notify(
      e instanceof ApiError ? e.message : 'Failed to update teacher',
      'error',
    );
  }
  reload();
}

/* ---------------------------------------------------------- create teacher */

function CreateTeacherModal({
  schoolId = '',
  onClose,
  onCreated,
}: {
  schoolId?: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    username: '',
    phone: '',
    gender: '',
    password: 'Teacher@2026',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const strongPassword = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(
    form.password,
  );
  const canSubmit =
    form.firstName.trim() &&
    form.lastName.trim() &&
    /^\S+@\S+\.\S+$/.test(form.email) &&
    form.username.trim() &&
    strongPassword;

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      await apiFetch('users', {
        method: 'POST',
        body: JSON.stringify({
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          email: form.email.trim(),
          username: form.username.trim(),
          phone: form.phone.trim() || undefined,
          gender: form.gender || undefined,
          password: form.password,
          roleCode: 'TEACHER',
          schoolId: schoolId || undefined,
        }),
      });
      onCreated();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to create teacher');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title="New teacher"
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
            Create teacher
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <ErrorBanner message={error} />}
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="First name"
            value={form.firstName}
            onChange={(e) => setForm({ ...form, firstName: e.target.value })}
          />
          <Input
            label="Last name"
            value={form.lastName}
            onChange={(e) => setForm({ ...form, lastName: e.target.value })}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Email"
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
          <Input
            label="Username"
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Phone (optional)"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
          <Select
            label="Gender"
            value={form.gender}
            onChange={(e) => setForm({ ...form, gender: e.target.value })}
          >
            <option value="">-- Select Gender (Optional) --</option>
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
            <option value="OTHER">Other</option>
          </Select>
        </div>
        <Input
          label="Temporary password"
          type="password"
          hint="Min 8 chars with lowercase, uppercase, and a number."
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
        />
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------ edit teacher */

interface SchoolOption {
  id: string;
  name: string;
  code: string;
}

function EditTeacherModal({
  teacher,
  roleCode,
  onClose,
  onSaved,
}: {
  teacher: TeacherItem;
  roleCode: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isSuper = roleCode === 'SUPER_ADMIN';
  const [form, setForm] = useState({
    firstName: teacher.firstName,
    lastName: teacher.lastName,
    phone: teacher.phone ?? '',
    gender: teacher.gender ?? '',
    schoolId: teacher.school?.id ?? '',
  });
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isSuper) {
      apiFetch<SchoolOption[] | { items: SchoolOption[] }>('schools')
        .then((data) =>
          setSchools(Array.isArray(data) ? data : (data?.items ?? [])),
        )
        .catch(() => setSchools([]));
    }
  }, [isSuper]);

  const canSubmit = form.firstName.trim() && form.lastName.trim();

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      const body: Record<string, unknown> = {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        phone: form.phone.trim() || undefined,
        gender: form.gender || undefined,
      };
      if (isSuper) body.schoolId = form.schoolId || undefined;
      await apiFetch(`users/${teacher.id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to update teacher');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title={`Edit ${teacher.firstName} ${teacher.lastName}`}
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
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="First name"
            value={form.firstName}
            onChange={(e) => setForm({ ...form, firstName: e.target.value })}
          />
          <Input
            label="Last name"
            value={form.lastName}
            onChange={(e) => setForm({ ...form, lastName: e.target.value })}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Gender"
            value={form.gender}
            onChange={(e) => setForm({ ...form, gender: e.target.value })}
          >
            <option value="">Not set</option>
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
            <option value="OTHER">Other</option>
          </Select>
          <Input
            label="Phone"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </div>
        {isSuper && (
          <Select
            label="School"
            value={form.schoolId}
            onChange={(e) => setForm({ ...form, schoolId: e.target.value })}
          >
            <option value="">No school</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.code})
              </option>
            ))}
          </Select>
        )}
        <p className="text-xs text-zinc-500">
          Subject and class assignments are managed in the assignment section.
        </p>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------- create assignment */

function CreateAssignmentModal({
  teachers,
  roleCode,
  onClose,
  onCreated,
}: {
  teachers: TeacherItem[];
  roleCode: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const isSuper = roleCode === 'SUPER_ADMIN';
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [form, setForm] = useState({
    schoolId: '',
    teacherId: '',
    classId: '',
    classArmId: '',
  });
  const [subjectIds, setSubjectIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadOptions = useCallback(
    (schoolId: string) => {
      const params = new URLSearchParams();
      if (schoolId) params.set('schoolId', schoolId);
      const qs = params.toString() ? `?${params.toString()}` : '';
      apiFetch<ClassOption[]>(`classes${qs}`)
        .then((data) => setClasses(data))
        .catch(() => setClasses([]));
      apiFetch<SubjectOption[]>('subjects')
        .then((data) => setSubjects(data))
        .catch(() => setSubjects([]));
    },
    [],
  );

  useEffect(() => {
    loadOptions('');
    if (isSuper) {
      apiFetch<SchoolOption[] | { items: SchoolOption[] }>('schools?limit=100')
        .then((data) =>
          setSchools(Array.isArray(data) ? data : (data?.items ?? [])),
        )
        .catch(() => setSchools([]));
    }
  }, [isSuper, loadOptions]);

  function changeSchool(schoolId: string) {
    setForm({ schoolId, teacherId: '', classId: '', classArmId: '' });
    setSubjectIds([]);
    loadOptions(schoolId);
  }

  function toggleSubject(subjectId: string) {
    setSubjectIds((prev) =>
      prev.includes(subjectId)
        ? prev.filter((id) => id !== subjectId)
        : [...prev, subjectId],
    );
  }

  const selectedClass = classes.find((c) => c.id === form.classId);
  const arms = selectedClass?.arms ?? [];
  const scopedTeachers = isSuper
    ? teachers.filter((t) => t.school?.id === form.schoolId)
    : teachers;
  const canSubmit =
    form.teacherId &&
    form.classId &&
    subjectIds.length > 0 &&
    (!isSuper || form.schoolId);

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      await Promise.all(
        subjectIds.map((subjectId) =>
          apiFetch('teacher-assignments', {
            method: 'POST',
            body: JSON.stringify({
              teacherId: form.teacherId,
              subjectId,
              classId: form.classId,
              armId: form.classArmId || undefined,
            }),
          }),
        ),
      );
      onCreated();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to assign teacher');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title="Assign teacher"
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
            Assign ({subjectIds.length})
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <ErrorBanner message={error} />}
        {isSuper && (
          <Select
            label="School"
            value={form.schoolId}
            onChange={(e) => changeSchool(e.target.value)}
          >
            <option value="">Select school</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.code})
              </option>
            ))}
          </Select>
        )}
        <Select
          label="Teacher"
          value={form.teacherId}
          onChange={(e) => setForm({ ...form, teacherId: e.target.value })}
        >
          <option value="">Select teacher</option>
          {scopedTeachers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.firstName} {t.lastName}
            </option>
          ))}
        </Select>
        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Class"
            value={form.classId}
            onChange={(e) =>
              setForm({ ...form, classId: e.target.value, classArmId: '' })
            }
          >
            <option value="">Select class</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select
            label="Class arm"
            value={form.classArmId}
            onChange={(e) => setForm({ ...form, classArmId: e.target.value })}
            disabled={arms.length === 0}
          >
            <option value="">Whole class</option>
            {arms.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <p className="mb-1 text-sm font-medium text-zinc-700">Subjects</p>
          {subjects.length === 0 ? (
            <p className="text-xs text-zinc-500">
              No subjects in this school yet.
            </p>
          ) : (
            <div className="grid max-h-56 grid-cols-1 gap-1 overflow-y-auto rounded-md border border-zinc-200 p-2 sm:grid-cols-2">
              {subjects.map((s) => (
                <label
                  key={s.id}
                  className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm text-zinc-700 hover:bg-zinc-50"
                >
                  <input
                    type="checkbox"
                    checked={subjectIds.includes(s.id)}
                    onChange={() => toggleSubject(s.id)}
                    className="h-4 w-4 accent-zinc-900"
                  />
                  <span>{s.name}</span>
                </label>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
