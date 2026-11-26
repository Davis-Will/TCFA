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

interface RoleInfo {
  id: string;
  code: string;
  name: string;
}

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
  role?: RoleInfo | null;
  classesAsFormTeacher?: Array<{ id: string; name: string }>;
  classArmsTaught?: Array<{ id: string; name: string; class?: { name: string } }>;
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
  levelOrder?: number;
  formTeacher?: { id: string; firstName: string; lastName: string; email: string } | null;
  arms: Array<{
    id: string;
    name: string;
    classTeacher?: { id: string; firstName: string; lastName: string; email: string } | null;
  }>;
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
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'FORM_TEACHER' | 'TEACHER'>('ALL');
  const [loading, setLoading] = useState(false);
  const [assignmentsLoading, setAssignmentsLoading] = useState(false);
  const [error, setError] = useState('');
  const [teacherModal, setTeacherModal] = useState(false);
  const [editTeacher, setEditTeacher] = useState<TeacherItem | null>(null);
  const [assignmentModal, setAssignmentModal] = useState(false);
  const [formTeacherModalClass, setFormTeacherModalClass] = useState<ClassOption | null>(null);

  const [reloadTrigger, setReloadTrigger] = useState(0);

  const reload = useCallback(() => {
    setReloadTrigger((p) => p + 1);
  }, []);

  // 1. Load schools for Super Admin
  useEffect(() => {
    if (isSuper) {
      apiFetch<SchoolOption[] | { items: SchoolOption[] }>('schools?limit=100')
        .then((data) => setSchools(Array.isArray(data) ? data : data?.items ?? []))
        .catch(() => setSchools([]));
    }
  }, [isSuper]);

  // 2. Load classes, teachers, and assignments in parallel
  useEffect(() => {
    async function loadData() {
      if (isSuper && !schoolId) {
        setClasses([]);
        setTeachers([]);
        setAssignments([]);
        return;
      }
      setLoading(true);
      setAssignmentsLoading(true);
      setError('');
      try {
        const qs = schoolId ? `?schoolId=${schoolId}` : '';
        const classPromise = apiFetch<ClassOption[]>(`classes${qs}`).catch(() => []);

        const params = new URLSearchParams({ limit: '100' });
        if (schoolId) params.set('schoolId', schoolId);
        if (classId) params.set('classId', classId);
        if (roleFilter !== 'ALL') {
          params.set('roleCode', roleFilter);
        }
        const teachersPromise = apiFetch<TeachersResponse>(`users?${params.toString()}`).catch(() => ({ items: [], pagination: { page: 1, limit: 100, total: 0, totalPages: 0 } }));
        const assignmentsPromise = apiFetch<Assignment[]>('teacher-assignments').catch(() => []);

        const [clsData, teachersData, assignmentsData] = await Promise.all([
          classPromise,
          teachersPromise,
          assignmentsPromise,
        ]);

        setClasses(clsData);

        const staffList = (teachersData.items || []).filter(
          (u) => u.role?.code === 'TEACHER' || u.role?.code === 'FORM_TEACHER'
        );
        setTeachers(staffList);

        const filteredAssignments = assignmentsData.filter((a) => {
          if (classId && (a.class as { id?: string })?.id !== classId) return false;
          return true;
        });
        setAssignments(filteredAssignments);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Failed to load teachers data');
      } finally {
        setLoading(false);
        setAssignmentsLoading(false);
      }
    }

    void loadData();
  }, [isSuper, schoolId, classId, roleFilter, reloadTrigger]);

  function changeSchool(val: string) {
    setSchoolId(val);
    setClassId('');
  }

  const displayedClasses = classId
    ? classes.filter((c) => c.id === classId)
    : classes;

  const formTeachersCount = teachers.filter((t) => t.role?.code === 'FORM_TEACHER').length;
  const subjectTeachersCount = teachers.filter((t) => t.role?.code === 'TEACHER').length;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Teachers & Form Teachers"
        description="Manage Form Teachers (Class Coordinators), Subject Teachers, Class Assignments, and Attendance responsibilities."
        actions={
          canManage ? (
            <div className="flex items-center gap-2">
              <Button onClick={() => setTeacherModal(true)}>
                ➕ New Staff / Teacher
              </Button>
            </div>
          ) : undefined
        }
      />

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      )}

      {/* Overview Stats Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-zinc-200/80 bg-gradient-to-br from-indigo-50/50 to-white p-5 shadow-xs dark:border-zinc-800 dark:from-zinc-900/60 dark:to-zinc-950">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
              Form Teachers
            </span>
            <span className="rounded-lg bg-indigo-100 p-2 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              👨‍🏫
            </span>
          </div>
          <p className="mt-2 text-2xl font-black text-zinc-900 dark:text-white">
            {formTeachersCount}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Attendance, Behavior Ratings, Overall Remarks &amp; Broadsheets
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200/80 bg-gradient-to-br from-blue-50/50 to-white p-5 shadow-xs dark:border-zinc-800 dark:from-zinc-900/60 dark:to-zinc-950">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
              Subject Teachers
            </span>
            <span className="rounded-lg bg-blue-100 p-2 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
              📚
            </span>
          </div>
          <p className="mt-2 text-2xl font-black text-zinc-900 dark:text-white">
            {subjectTeachersCount}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Curriculum, Assessments, Examinations &amp; Subject Scores
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200/80 bg-gradient-to-br from-purple-50/50 to-white p-5 shadow-xs dark:border-zinc-800 dark:from-zinc-900/60 dark:to-zinc-950">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-400">
              Classes &amp; Arms
            </span>
            <span className="rounded-lg bg-purple-100 p-2 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300">
              🏫
            </span>
          </div>
          <p className="mt-2 text-2xl font-black text-zinc-900 dark:text-white">
            {classes.length}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Total active classes configured in the school structure
          </p>
        </div>
      </div>

      {/* Class Form Teacher Allocations */}
      <Card
        title="Class Form Teacher Allocations"
        description="Assigned Form Teachers appear directly on student report cards and coordinate class attendance, behavioral character ratings, and overall term remarks."
      >
        {isSuper && !schoolId ? (
          <EmptyState
            title="School Selection Required"
            description="Please select a School from the filter below to manage class form teachers."
          />
        ) : classes.length === 0 ? (
          <EmptyState
            title="No classes found"
            description="Create classes in Academic Structure (/academics) first."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-zinc-200/70 dark:border-zinc-800">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-zinc-50/80 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
                <tr>
                  <th className="px-4 py-3">Class Name</th>
                  <th className="px-4 py-3">Class Form Teacher</th>
                  <th className="px-4 py-3">Arms &amp; Arm Coordinators</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
                {displayedClasses.map((cls) => (
                  <tr
                    key={cls.id}
                    className="transition hover:bg-zinc-50/60 dark:hover:bg-zinc-800/30"
                  >
                    <td className="px-4 py-3.5 font-bold text-zinc-900 dark:text-white">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 font-black text-indigo-700 text-xs dark:bg-indigo-950/60 dark:text-indigo-300">
                          {cls.name.substring(0, 3)}
                        </span>
                        {cls.name}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      {cls.formTeacher ? (
                        <div>
                          <div className="flex items-center gap-1.5 font-bold text-zinc-900 dark:text-white">
                            <span className="h-2 w-2 rounded-full bg-green-500" />
                            {cls.formTeacher.firstName} {cls.formTeacher.lastName}
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            {cls.formTeacher.email}
                          </p>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 rounded-md">
                          ⚠️ Not Assigned
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      {cls.arms && cls.arms.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {cls.arms.map((arm) => (
                            <span
                              key={arm.id}
                              className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-xs text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                            >
                              Arm {arm.name}:{' '}
                              <strong className="text-zinc-900 dark:text-white">
                                {arm.classTeacher
                                  ? `${arm.classTeacher.firstName} ${arm.classTeacher.lastName}`
                                  : 'General'}
                              </strong>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-zinc-400">
                          Single class / Whole arm
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {canManage && (
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setFormTeacherModalClass(cls)}
                          >
                            {cls.formTeacher ? '✏️ Reassign' : '➕ Assign Form Teacher'}
                          </Button>
                          {cls.formTeacher && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => void removeClassFormTeacher(cls.id, notify, reload)}
                            >
                              Remove
                            </Button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Filter and Teacher Directory */}
      <Card
        title="Teacher &amp; Staff Directory"
        description="Filter and search teachers and class assignments by school, class, and role."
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
              <option value="">-- All Classes --</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
        }
      >
        {/* Role Tabs */}
        <div className="mb-4 flex flex-wrap gap-2 border-b border-zinc-100 pb-3 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setRoleFilter('ALL')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
              roleFilter === 'ALL'
                ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
            }`}
          >
            All Teachers ({teachers.length})
          </button>
          <button
            type="button"
            onClick={() => setRoleFilter('FORM_TEACHER')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
              roleFilter === 'FORM_TEACHER'
                ? 'bg-indigo-600 text-white dark:bg-indigo-500 dark:text-white'
                : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/50 dark:text-indigo-300 dark:hover:bg-indigo-900/60'
            }`}
          >
            👨‍🏫 Form Teachers Only ({formTeachersCount})
          </button>
          <button
            type="button"
            onClick={() => setRoleFilter('TEACHER')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
              roleFilter === 'TEACHER'
                ? 'bg-blue-600 text-white dark:bg-blue-500 dark:text-white'
                : 'bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-900/60'
            }`}
          >
            📚 Subject Teachers Only ({subjectTeachersCount})
          </button>
        </div>

        {isSuper && !schoolId ? (
          <EmptyState
            title="School Selection Required"
            description="Please select a School from the dropdown above to view teacher records."
          />
        ) : loading ? (
          <LoadingRow label="Loading teachers…" />
        ) : teachers.length === 0 ? (
          <EmptyState
            title="No teachers found"
            description="Create teacher accounts or select another role filter."
          />
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {teachers.map((teacher) => {
              const isFormTeacher = teacher.role?.code === 'FORM_TEACHER';
              const assignedClasses = teacher.classesAsFormTeacher || [];

              return (
                <li
                  key={teacher.id}
                  className="flex items-center justify-between gap-3 py-3.5 px-2 rounded-xl transition hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-zinc-900 dark:text-white">
                        {teacher.firstName} {teacher.lastName}
                      </p>
                      {isFormTeacher ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-black text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300">
                          👨‍🏫 Form Teacher
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-bold text-blue-800 dark:bg-blue-950/70 dark:text-blue-300">
                          📚 Subject Teacher
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs font-medium text-zinc-600 dark:text-zinc-300">
                      {teacher.email}
                      {teacher.phone ? ` · 📞 ${teacher.phone}` : ''}
                      {assignedClasses.length > 0 && (
                        <span className="ml-2 font-bold text-indigo-600 dark:text-indigo-400">
                          · Form Teacher for: {assignedClasses.map((c) => c.name).join(', ')}
                        </span>
                      )}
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
              );
            })}
          </ul>
        )}
      </Card>

      {/* Subject Teacher Class Assignments */}
      <div className="mt-4">
        <Card
          title="Subject Teacher Allocations"
          description="Teachers assigned to teach and grade specific subjects in classes/arms."
          actions={
            canManage ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setAssignmentModal(true)}
              >
                ➕ Assign Subject Teacher
              </Button>
            ) : undefined
          }
        >
          {isSuper && !schoolId ? (
            <EmptyState
              title="Select School"
              description="Choose a school above to view teacher assignments."
            />
          ) : assignmentsLoading ? (
            <LoadingRow label="Loading subject allocations…" />
          ) : assignments.length === 0 ? (
            <EmptyState
              title="No subject allocations in this scope"
              description="Assign teachers to subjects using the Assign Subject Teacher button."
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
                        : ' · Whole Class'}
                      {assignment.session
                        ? ` · ${assignment.session.name}`
                        : ' · Active session'}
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

      {/* Modal: Create Teacher */}
      {teacherModal && (
        <CreateTeacherModal
          schoolId={schoolId}
          classes={classes}
          onClose={() => setTeacherModal(false)}
          onCreated={() => {
            setTeacherModal(false);
            reload();
            notify('Teacher created successfully!', 'success');
          }}
        />
      )}

      {/* Modal: Edit Teacher */}
      {editTeacher && (
        <EditTeacherModal
          teacher={editTeacher}
          roleCode={roleCode}
          onClose={() => setEditTeacher(null)}
          onSaved={() => {
            setEditTeacher(null);
            reload();
            notify('Teacher updated successfully!', 'success');
          }}
        />
      )}

      {/* Modal: Assign Subject Teacher */}
      {assignmentModal && (
        <CreateAssignmentModal
          teachers={teachers}
          roleCode={roleCode}
          onClose={() => setAssignmentModal(false)}
          onCreated={() => {
            setAssignmentModal(false);
            reload();
            notify('Teacher assigned to subject successfully!', 'success');
          }}
        />
      )}

      {/* Modal: Assign Form Teacher to Class */}
      {formTeacherModalClass && (
        <AssignFormTeacherModal
          cls={formTeacherModalClass}
          teachers={teachers}
          onClose={() => setFormTeacherModalClass(null)}
          onSaved={() => {
            setFormTeacherModalClass(null);
            reload();
            notify('Class Form Teacher assigned successfully!', 'success');
          }}
        />
      )}
    </div>
  );
}

async function removeClassFormTeacher(
  classId: string,
  notify: (message: string, kind?: 'success' | 'error' | 'info' | 'warning') => void,
  reload: () => void,
) {
  try {
    await apiFetch(`classes/${classId}`, {
      method: 'PATCH',
      body: JSON.stringify({ formTeacherId: null }),
    });
    notify('Form teacher removed from class', 'success');
  } catch (e) {
    notify(e instanceof ApiError ? e.message : 'Failed to remove form teacher', 'error');
  }
  reload();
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
    notify('Assignment removed', 'success');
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
    notify(teacher.isActive ? 'Teacher deactivated' : 'Teacher activated', 'success');
  } catch (e) {
    notify(
      e instanceof ApiError ? e.message : 'Failed to update teacher',
      'error',
    );
  }
  reload();
}

/* ---------------------------------------------------------- modal: assign form teacher to class */

function AssignFormTeacherModal({
  cls,
  teachers,
  onClose,
  onSaved,
}: {
  cls: ClassOption;
  teachers: TeacherItem[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [selectedTeacherId, setSelectedTeacherId] = useState(cls.formTeacher?.id || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`classes/${cls.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ formTeacherId: selectedTeacherId || null }),
      });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to assign form teacher');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title={`Assign Form Teacher for ${cls.name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={submitting}>
            Save Form Teacher
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <ErrorBanner message={error} />}
        <p className="text-sm text-zinc-600 dark:text-zinc-300">
          The selected teacher will coordinate <strong>{cls.name}</strong>, take daily class attendance, rate student character traits, write form teacher remarks, and have their name printed on student report cards.
        </p>

        <Select
          label="Select Form Teacher"
          value={selectedTeacherId}
          onChange={(e) => setSelectedTeacherId(e.target.value)}
        >
          <option value="">-- No Form Teacher (Unassigned) --</option>
          {teachers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.firstName} {t.lastName} ({t.role?.name || (t.role?.code === 'FORM_TEACHER' ? 'Form Teacher' : 'Teacher')})
            </option>
          ))}
        </Select>
      </div>
    </Modal>
  );
}

/* ---------------------------------------------------------- create teacher */

function CreateTeacherModal({
  schoolId = '',
  classes = [],
  onClose,
  onCreated,
}: {
  schoolId?: string;
  classes?: ClassOption[];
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
    roleCode: 'FORM_TEACHER',
    assignedClassId: '',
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
      const createdUser = await apiFetch<{ id: string }>('users', {
        method: 'POST',
        body: JSON.stringify({
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          email: form.email.trim(),
          username: form.username.trim(),
          phone: form.phone.trim() || undefined,
          gender: form.gender || undefined,
          password: form.password,
          roleCode: form.roleCode,
          schoolId: schoolId || undefined,
        }),
      });

      // If Form Teacher was assigned to a class immediately
      if (form.roleCode === 'FORM_TEACHER' && form.assignedClassId && createdUser?.id) {
        await apiFetch(`classes/${form.assignedClassId}`, {
          method: 'PATCH',
          body: JSON.stringify({ formTeacherId: createdUser.id }),
        }).catch(() => null);
      }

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
      title="Create New Teacher / Form Teacher"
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
            Create Staff Account
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <ErrorBanner message={error} />}

        {/* Role Designation */}
        <Select
          label="Staff Role Designation"
          value={form.roleCode}
          onChange={(e) => setForm({ ...form, roleCode: e.target.value })}
        >
          <option value="FORM_TEACHER">
            👨‍🏫 Form Teacher (Class Coordinator: Attendance, Behavior Ratings, Remarks)
          </option>
          <option value="TEACHER">
            📚 Subject Teacher (Curriculum, Assessments, Exams &amp; Grading)
          </option>
        </Select>

        {form.roleCode === 'FORM_TEACHER' && (
          <Select
            label="Assign as Form Teacher for Class (Optional)"
            value={form.assignedClassId}
            onChange={(e) => setForm({ ...form, assignedClassId: e.target.value })}
          >
            <option value="">-- Assign Later --</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.formTeacher ? `(Currently: ${c.formTeacher.firstName} ${c.formTeacher.lastName})` : '(Unassigned)'}
              </option>
            ))}
          </Select>
        )}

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
    roleCode: teacher.role?.code || 'TEACHER',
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
        roleCode: form.roleCode,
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

        <Select
          label="Staff Role"
          value={form.roleCode}
          onChange={(e) => setForm({ ...form, roleCode: e.target.value })}
        >
          <option value="FORM_TEACHER">
            👨‍🏫 Form Teacher (Class Coordinator: Attendance, Behavior Ratings, Remarks)
          </option>
          <option value="TEACHER">
            📚 Subject Teacher (Assessments, Exams, Grading)
          </option>
        </Select>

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
      title="Assign Subject Teacher"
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
              {t.firstName} {t.lastName} ({t.role?.name || (t.role?.code === 'FORM_TEACHER' ? 'Form Teacher' : 'Teacher')})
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
