'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch, ApiError } from '@/lib/api';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  Modal,
  Pagination,
  Select,
  useToast,
} from '@/components/ui';
import { DataTable, type Column } from '@/components/data-table';
import { BulkUploadStudentsModal } from '@/components/bulk-upload-students-modal';
import { formatStudentName, formatClassName, toTitleCase } from '@/lib/formatters';

interface StudentItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  username: string;
  phone: string | null;
  admissionNumber: string | null;
  isActive: boolean;
  status: string;
  lastLoginAt: string | null;
  gender: string | null;
  school: { id: string; name: string } | null;
  createdAt: string;
}

interface StudentsResponse {
  items: StudentItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

interface ClassOption {
  id: string;
  name: string;
  arms: Array<{ id: string; name: string }>;
}

interface SchoolOption {
  id: string;
  name: string;
  code: string;
}

export function StudentsClient({ roleCode }: { roleCode: string }) {
  const isSuper = roleCode === 'SUPER_ADMIN';
  const canCreate = roleCode === 'SCHOOL_ADMIN' || isSuper;
  const { notify } = useToast();
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [schoolId, setSchoolId] = useState('');
  const [classId, setClassId] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
  const [editStudent, setEditStudent] = useState<StudentItem | null>(null);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const load = useCallback(
    (page: number) => {
      if ((isSuper && !schoolId) || !classId) {
        return;
      }
      const params = new URLSearchParams({ page: String(page), limit: '20', roleCode: 'STUDENT' });
      if (schoolId) params.set('schoolId', schoolId);
      params.set('classId', classId);
      if (search.trim()) params.set('search', search.trim());
      apiFetch<StudentsResponse>(`users?${params.toString()}`)
        .then((data) => {
          setStudents(data.items);
          setPagination({
            page: data.pagination.page,
            total: data.pagination.total,
            totalPages: data.pagination.totalPages,
          });
        })
        .catch((e) => {
          setError(e instanceof ApiError ? e.message : 'Failed to load students');
        })
        .finally(() => setLoading(false));
    },
    [isSuper, schoolId, classId, search],
  );

  useEffect(() => {
    void load(1);
  }, [load]);

  const loadClasses = useCallback(
    (scopedSchoolId: string) => {
      const qs = scopedSchoolId ? `?schoolId=${scopedSchoolId}` : '';
      apiFetch<ClassOption[]>(`classes${qs}`)
        .then((data) => setClasses(data))
        .catch(() => {
          // non-fatal
        });
    },
    [],
  );

  useEffect(() => {
    loadClasses(schoolId);
    if (isSuper) {
      apiFetch<SchoolOption[] | { items: SchoolOption[] }>('schools')
        .then((data) =>
          setSchools(Array.isArray(data) ? data : (data?.items ?? [])),
        )
        .catch(() => {
          // non-fatal
        });
    }
  }, [isSuper, loadClasses, schoolId]);

  function changeSchool(value: string) {
    setSchoolId(value);
    setClassId('');
  }

  function reload(page: number) {
    if ((isSuper && !schoolId) || !classId) {
      setStudents([]);
      setPagination({ page: 1, total: 0, totalPages: 1 });
      return;
    }
    setLoading(true);
    setError('');
    load(page);
  }

  async function toggleActive(student: StudentItem) {
    try {
      await apiFetch(`users/${student.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !student.isActive }),
      });
      notify(student.isActive ? 'Student deactivated' : 'Student activated');
      reload(pagination.page);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Action failed');
    }
  }

  const columns: Column<StudentItem>[] = [
    {
      key: 'name',
      header: 'Student',
      render: (s) => (
        <div>
          <Link
            href={`/students/${s.id}`}
            className="font-bold text-zinc-900 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400"
          >
            {formatStudentName(`${s.firstName} ${s.lastName}`)}
          </Link>
          <p className="text-xs text-zinc-600 dark:text-zinc-300">
            @{s.username}
          </p>
        </div>
      ),
    },
    {
      key: 'admissionNumber',
      header: 'Admission #',
      render: (s) => (
        <span className="font-mono text-xs text-zinc-600 dark:text-zinc-300">
          {s.admissionNumber ?? '—'}
        </span>
      ),
    },
    {
      key: 'contact',
      header: 'Email / Phone',
      render: (s) => (
        <div className="text-xs text-zinc-600 dark:text-zinc-300">
          <p>{s.email}</p>
          {s.phone && <p className="text-zinc-400">{s.phone}</p>}
        </div>
      ),
    },
    {
      key: 'gender',
      header: 'Gender',
      render: (s) => (
        <span className="text-xs text-zinc-600 dark:text-zinc-300">
          {s.gender ?? '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (s) => (
        <Badge color={s.isActive ? 'green' : 'red'}>
          {s.isActive ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'lastLogin',
      header: 'Last login',
      render: (s) => (
        <span className="text-xs text-zinc-600 dark:text-zinc-400">
          {s.lastLoginAt ? new Date(s.lastLoginAt).toLocaleDateString() : 'Never'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      render: (s) => (
        <div className="flex items-center justify-end gap-2">
          <Link href={`/students/${s.id}`}>
            <Button variant="secondary" size="sm">
              360° Profile
            </Button>
          </Link>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setEditStudent(s)}
          >
            Edit
          </Button>
          <Button
            variant={s.isActive ? 'danger' : 'secondary'}
            size="sm"
            onClick={() => void toggleActive(s)}
          >
            {s.isActive ? 'Deactivate' : 'Activate'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-zinc-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl dark:from-zinc-950 dark:via-indigo-950 dark:to-zinc-900">
        <div className="absolute -right-10 -top-10 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="relative z-10 flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-indigo-200 backdrop-blur-md border border-white/15">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              STUDENT MANAGEMENT &amp; ENROLLMENT ENGINE
            </div>
            <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
              Student Directory &amp; Records
            </h1>
            <p className="text-sm font-medium text-slate-300 leading-relaxed">
              Student accounts, class &amp; arm enrollments, academic profiles, and performance tracking.
            </p>
          </div>

          {canCreate && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => setBulkUploadOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-white px-4 py-2.5 text-xs font-black backdrop-blur-md shadow-lg transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                <svg className="w-4 h-4 text-indigo-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
                📥 Bulk CSV Import
              </button>
              <button
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 via-purple-600 to-pink-600 hover:from-indigo-600 hover:to-pink-700 text-white px-5 py-2.5 text-xs font-black shadow-lg shadow-indigo-500/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
              >
                <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
                </svg>
                New Student
              </button>
            </div>
          )}
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      <Card
        title="Student Directory &amp; Class Scope"
        description="Filter students by school and class to view learner records."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isSuper && (
              <Select
                aria-label="School"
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
              aria-label="Class"
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="w-48"
            >
              <option value="">-- Select Class --</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {formatClassName(c.name)}
                </option>
              ))}
            </Select>
            <Input
              aria-label="Search students"
              placeholder="Search name or ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-44"
            />
          </div>
        }
      >
        {isSuper && !schoolId ? (
          <EmptyState
            title="School Selection Required"
            description="Please select a School and Class from the dropdowns above to view student records."
          />
        ) : !classId ? (
          <EmptyState
            title="Class Selection Required"
            description="Please select a Class from the filter above to view student profiles for that class."
          />
        ) : (
          <DataTable
            columns={columns}
            rows={students}
            keyField={(s) => s.id}
            loading={loading}
            empty={
              <div className="py-10">
                <EmptyState
                  title="No students found in this class"
                  description="Use the New Student or Bulk CSV Import buttons to enroll learners in this class."
                />
              </div>
            }
            footer={
              <Pagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                total={pagination.total}
                onPage={(p) => reload(p)}
              />
            }
          />
        )}
      </Card>

      {createOpen && (
        <CreateStudentModal
          classes={classes}
          schools={schools}
          isSuper={isSuper}
          schoolId={schoolId}
          initialClassId={classId}
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            setCreateOpen(false);
            reload(1);
            notify('Student created');
          }}
        />
      )}
      {bulkUploadOpen && (
        <BulkUploadStudentsModal
          classes={classes}
          schools={schools}
          isSuper={isSuper}
          initialClassId={classId}
          schoolId={schoolId}
          onClose={() => setBulkUploadOpen(false)}
          onSuccess={() => {
            reload(1);
          }}
        />
      )}
      {editStudent && (
        <EditStudentModal
          student={editStudent}
          roleCode={roleCode}
          classes={classes}
          onClose={() => setEditStudent(null)}
          onSaved={() => {
            setEditStudent(null);
            reload(pagination.page);
            notify('Student updated');
          }}
        />
      )}
    </div>
  );
}

/* ---------------------------------------------------------- create student */

function CreateStudentModal({
  classes,
  schools = [],
  isSuper = false,
  schoolId = '',
  initialClassId = '',
  onClose,
  onCreated,
}: {
  classes: ClassOption[];
  schools?: SchoolOption[];
  isSuper?: boolean;
  schoolId?: string;
  initialClassId?: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [selectedSchoolId, setSelectedSchoolId] = useState(schoolId);
  const [availableClasses, setAvailableClasses] = useState<ClassOption[]>(classes);
  const [loadingClasses, setLoadingClasses] = useState(false);

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    username: '',
    admissionNumber: '',
    gender: '',
    password: 'Student@2026',
    classId: initialClassId || '',
    classArmId: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const showSchoolSelector = isSuper || schools.length > 0;

  async function handleSchoolChange(newSchoolId: string) {
    setSelectedSchoolId(newSchoolId);
    setForm((prev) => ({ ...prev, classId: '', classArmId: '' }));
    if (!newSchoolId) {
      setAvailableClasses([]);
      return;
    }
    setLoadingClasses(true);
    try {
      const clsList = await apiFetch<ClassOption[]>(`classes?schoolId=${newSchoolId}`);
      setAvailableClasses(Array.isArray(clsList) ? clsList : []);
    } catch {
      setAvailableClasses([]);
    } finally {
      setLoadingClasses(false);
    }
  }

  useEffect(() => {
    if (selectedSchoolId) {
      apiFetch<ClassOption[]>(`classes?schoolId=${selectedSchoolId}`)
        .then((data) => setAvailableClasses(Array.isArray(data) ? data : []))
        .catch(() => setAvailableClasses([]));
    }
  }, [selectedSchoolId]);

  const selectedClass = availableClasses.find((c) => c.id === form.classId);
  const arms = selectedClass?.arms ?? [];
  const strongPassword = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(
    form.password,
  );
  const canSubmit =
    form.firstName.trim() &&
    form.lastName.trim() &&
    /^\S+@\S+\.\S+$/.test(form.email) &&
    form.username.trim() &&
    strongPassword &&
    form.classId !== '' &&
    (!showSchoolSelector || selectedSchoolId !== '');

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
          gender: form.gender || undefined,
          password: form.password,
          roleCode: 'STUDENT',
          schoolId: selectedSchoolId || schoolId || undefined,
          admissionNumber: form.admissionNumber.trim() || undefined,
          classId: form.classId,
          classArmId: form.classArmId || undefined,
        }),
      });
      onCreated();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to create student');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title="New student"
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
            Create student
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
            label="Admission number"
            placeholder="e.g. 2026/001"
            value={form.admissionNumber}
            onChange={(e) =>
              setForm({ ...form, admissionNumber: e.target.value })
            }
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
        <div className={`grid grid-cols-1 ${showSchoolSelector ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3`}>
          {showSchoolSelector && (
            <Select
              label="School *"
              value={selectedSchoolId}
              onChange={(e) => void handleSchoolChange(e.target.value)}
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
            label="Class *"
            value={form.classId}
            onChange={(e) =>
              setForm({ ...form, classId: e.target.value, classArmId: '' })
            }
            disabled={showSchoolSelector && !selectedSchoolId}
          >
            <option value="">
              {loadingClasses
                ? 'Loading classes...'
                : showSchoolSelector && !selectedSchoolId
                ? '-- Select School First --'
                : availableClasses.length === 0
                ? '-- No Classes Found --'
                : 'Select class'}
            </option>
            {availableClasses.map((c) => (
              <option key={c.id} value={c.id}>
                {formatClassName(c.name)}
              </option>
            ))}
          </Select>
          <Select
            label="Class arm"
            value={form.classArmId}
            onChange={(e) => setForm({ ...form, classArmId: e.target.value })}
            disabled={!form.classId || arms.length === 0}
          >
            <option value="">No arm</option>
            {arms.map((a) => (
              <option key={a.id} value={a.id}>
                {toTitleCase(a.name)}
              </option>
            ))}
          </Select>
        </div>
        <p className="text-xs text-zinc-500">
          The student is automatically enrolled in the selected class for the
          current session.
        </p>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------ edit student */

interface SchoolOption {
  id: string;
  name: string;
  code: string;
}

function EditStudentModal({
  student,
  roleCode,
  classes,
  onClose,
  onSaved,
}: {
  student: StudentItem;
  roleCode: string;
  classes: ClassOption[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const isSuper = roleCode === 'SUPER_ADMIN';
  const [form, setForm] = useState({
    firstName: student.firstName,
    lastName: student.lastName,
    phone: student.phone ?? '',
    admissionNumber: student.admissionNumber ?? '',
    gender: student.gender ?? '',
    schoolId: student.school?.id ?? '',
    classId: '',
    classArmId: '',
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

  const selectedClass = classes.find((c) => c.id === form.classId);
  const arms = selectedClass?.arms ?? [];
  const canSubmit = form.firstName.trim() && form.lastName.trim();

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      const body: Record<string, unknown> = {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        phone: form.phone.trim() || undefined,
        admissionNumber: form.admissionNumber.trim() || undefined,
        gender: form.gender || undefined,
      };
      if (isSuper) body.schoolId = form.schoolId || undefined;
      if (form.classId) body.classId = form.classId;
      if (form.classArmId) body.classArmId = form.classArmId;
      await apiFetch(`users/${student.id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to update student');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title={`Edit ${student.firstName} ${student.lastName}`}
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
          <Input
            label="Admission number"
            value={form.admissionNumber}
            onChange={(e) =>
              setForm({ ...form, admissionNumber: e.target.value })
            }
          />
          <Input
            label="Phone"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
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
          {isSuper ? (
            <Select
              label="School"
              value={form.schoolId}
              onChange={(e) =>
                setForm({ ...form, schoolId: e.target.value, classId: '', classArmId: '' })
              }
            >
              <option value="">No school</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </Select>
          ) : (
            <div className="rounded-lg border border-zinc-200 px-3 py-2 text-xs text-zinc-500">
              Gender
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Class"
            value={form.classId}
            onChange={(e) =>
              setForm({ ...form, classId: e.target.value, classArmId: '' })
            }
          >
            <option value="">Keep current</option>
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
            <option value="">No arm</option>
            {arms.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </div>
        <p className="text-xs text-zinc-500">
          Choosing a class re-enrolls the student for the current session.
        </p>
      </div>
    </Modal>
  );
}
