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
  Modal,
  PageHeader,
  Pagination,
  Select,
  useToast,
} from '@/components/ui';
import { DataTable, type Column } from '@/components/data-table';

interface UserItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  username: string;
  phone: string | null;
  isActive: boolean;
  status: string;
  lastLoginAt: string | null;
  admissionNumber: string | null;
  gender: string | null;
  role: { code: string; name: string };
  school: { id: string; name: string } | null;
  createdAt: string;
}

interface UsersResponse {
  items: UserItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

interface SchoolOption {
  id: string;
  name: string;
  code: string;
}

const ROLE_COLORS: Record<string, string> = {
  SUPER_ADMIN: 'purple',
  SCHOOL_ADMIN: 'indigo',
  FORM_TEACHER: 'teal',
  TEACHER: 'amber',
  STUDENT: 'green',
};

const STATUS_COLORS: Record<string, string> = {
  ACTIVE: 'green',
  PENDING: 'amber',
  INACTIVE: 'gray',
  LOCKED: 'red',
};

const CREATABLE_ROLES = [
  'SCHOOL_ADMIN',
  'FORM_TEACHER',
  'TEACHER',
  'STUDENT',
];

interface ClassOption {
  id: string;
  name: string;
}

export function UsersClient({ roleCode }: { roleCode: string }) {
  const isSuper = roleCode === 'SUPER_ADMIN';
  const [users, setUsers] = useState<UserItem[]>([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [editUser, setEditUser] = useState<UserItem | null>(null);
  const [resetUser, setResetUser] = useState<UserItem | null>(null);
  const { notify } = useToast();

  const loadClasses = useCallback((scopedSchoolId: string) => {
    const qs = scopedSchoolId ? `?schoolId=${scopedSchoolId}` : '';
    apiFetch<ClassOption[]>(`classes${qs}`)
      .then((data) => setClasses(data))
      .catch(() => setClasses([]));
  }, []);

  const load = useCallback((page: number) => {
    const params = new URLSearchParams({ page: String(page), limit: '20' });
    if (search.trim()) params.set('search', search.trim());
    if (roleFilter) params.set('roleCode', roleFilter);
    if (schoolFilter) params.set('schoolId', schoolFilter);
    if (classFilter) params.set('classId', classFilter);
    apiFetch<UsersResponse>(`users?${params.toString()}`)
      .then((data) => {
        setUsers(data.items);
        setPagination({
          page: data.pagination.page,
          total: data.pagination.total,
          totalPages: data.pagination.totalPages,
        });
      })
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : 'Failed to load users');
      })
      .finally(() => setLoading(false));
  }, [search, roleFilter, schoolFilter, classFilter]);

  useEffect(() => {
    void load(1);
    loadClasses(schoolFilter);
    if (isSuper) {
      apiFetch<{ items: SchoolOption[] }>('schools?limit=100')
        .then((data) => setSchools(data.items))
        .catch(() => setSchools([]));
    }
  }, [load, loadClasses, schoolFilter, isSuper]);

  function reload(page: number) {
    setLoading(true);
    setError('');
    void load(page);
  }

  const usersColumns: Column<UserItem>[] = [
    {
      key: 'user',
      header: 'User',
      render: (user) => (
        <div>
          <p className="font-bold text-zinc-900 dark:text-white">
            {user.firstName} {user.lastName}
          </p>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {user.email}
            {user.admissionNumber && ` · ${user.admissionNumber}`}
          </p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (user) => (
        <Badge color={ROLE_COLORS[user.role.code] ?? 'gray'}>
          {user.role.name}
        </Badge>
      ),
    },
    {
      key: 'school',
      header: 'School',
      hideOnMobile: true,
      render: (user) => (
        <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
          {user.school?.name ?? '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (user) => (
        <Badge color={STATUS_COLORS[user.status] ?? 'gray'}>
          {user.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (user) => (
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setEditUser(user)}
          >
            Edit
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setResetUser(user);
            }}
          >
            Reset password
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Users"
        description="Accounts for school staff, teachers, and students."
        actions={
          <Button onClick={() => setCreateOpen(true)}>New user</Button>
        }
      />

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      )}

      <Card
        title="All users"
        description="Filter by school, class, or role."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isSuper && (
              <Select
                aria-label="Filter by School"
                value={schoolFilter}
                onChange={(e) => {
                  setSchoolFilter(e.target.value);
                  setClassFilter('');
                }}
                className="w-48"
              >
                <option value="">All schools</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </Select>
            )}
            <Select
              aria-label="Filter by Class"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="w-40"
            >
              <option value="">All classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="w-36"
            >
              <option value="">All roles</option>
              {CREATABLE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r.replace('_', ' ')}
                </option>
              ))}
              {roleCode === 'SUPER_ADMIN' && (
                <option value="SUPER_ADMIN">Super admin</option>
              )}
            </Select>
            <Input
              aria-label="Search"
              placeholder="Search users…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-40"
            />
          </div>
        }
      >
        <DataTable
          columns={usersColumns}
          rows={users}
          keyField={(u) => u.id}
          loading={loading}
          empty={
            <div className="py-10">
              <EmptyState title="No users found" />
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
      </Card>

      {createOpen && (
        <CreateUserModal
          roleCode={roleCode}
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            setCreateOpen(false);
            reload(1);
            notify('User created');
          }}
        />
      )}
      {resetUser && (
        <ResetPasswordModal
          user={resetUser}
          onClose={() => setResetUser(null)}
          onReset={async (u, newPassword) => {
            const data = await apiFetch<{ temporaryPassword?: string; message: string }>(
              `users/${u.id}/reset-password`,
              {
                method: 'POST',
                body: JSON.stringify({ newPassword: newPassword || undefined }),
              },
            );
            notify('Password reset successfully');
            return data.temporaryPassword || newPassword;
          }}
        />
      )}
      {editUser && (
        <EditUserModal
          user={editUser}
          roleCode={roleCode}
          onClose={() => setEditUser(null)}
          onSaved={() => {
            setEditUser(null);
            reload(pagination.page);
            notify('User updated');
          }}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------- create user */

function CreateUserModal({
  roleCode,
  onClose,
  onCreated,
}: {
  roleCode: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    username: '',
    phone: '',
    gender: '',
    password: 'Spip@2026',
    roleCode: 'TEACHER',
    schoolId: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (roleCode !== 'SUPER_ADMIN') return;
    apiFetch<SchoolOption[] | { items: SchoolOption[] }>('schools')
      .then((data) =>
        setSchools(Array.isArray(data) ? data : (data?.items ?? [])),
      )
      .catch(() => setSchools([]));
  }, [roleCode]);

  const isSuper = form.roleCode === 'SUPER_ADMIN';
  const needsSchool = roleCode === 'SUPER_ADMIN' && !isSuper;
  const strongPassword = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(
    form.password,
  );
  const canSubmit =
    form.firstName.trim() &&
    form.lastName.trim() &&
    /^\S+@\S+\.\S+$/.test(form.email) &&
    form.username.trim() &&
    strongPassword &&
    (!needsSchool || form.schoolId !== '');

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
          roleCode: form.roleCode,
          schoolId: needsSchool ? form.schoolId : undefined,
        }),
      });
      onCreated();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to create user');
    } finally {
      setSubmitting(false);
    }
  }

  const roleOptions =
    roleCode === 'SUPER_ADMIN'
      ? ['SUPER_ADMIN', ...CREATABLE_ROLES]
      : CREATABLE_ROLES;

  return (
    <Modal
      open
      title="New user"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={!canSubmit} loading={submitting}>
            Create user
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
          <Select
            label="Role"
            value={form.roleCode}
            onChange={(e) => setForm({ ...form, roleCode: e.target.value })}
          >
            {roleOptions.map((r) => (
              <option key={r} value={r}>
                {r.replace('_', ' ')}
              </option>
            ))}
          </Select>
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
        <div className="grid grid-cols-2 gap-3">
          {needsSchool ? (
            <Select
              label="School"
              value={form.schoolId}
              onChange={(e) => setForm({ ...form, schoolId: e.target.value })}
            >
              <option value="">Select school…</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </option>
              ))}
            </Select>
          ) : (
            <Input
              label="Phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          )}
          {needsSchool && (
            <Input
              label="Phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          )}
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

/* ---------------------------------------------------------- reset password */

function ResetPasswordModal({
  user,
  onClose,
  onReset,
}: {
  user: UserItem;
  onClose: () => void;
  onReset: (user: UserItem, newPassword?: string) => Promise<string | undefined>;
}) {
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resultPassword, setResultPassword] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  function generatePassword() {
    const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    let rand = '';
    for (let i = 0; i < 4; i++) {
      rand += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    const pass = `Spip@${rand}`;
    setNewPassword(pass);
    setShowPassword(true);
  }

  async function handleReset() {
    setBusy(true);
    setError('');
    try {
      const res = await onReset(user, newPassword.trim() || undefined);
      if (res) {
        setResultPassword(res);
      } else {
        setResultPassword(newPassword.trim());
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to reset password');
    } finally {
      setBusy(false);
    }
  }

  async function copyToClipboard(text: string) {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <Modal
      open
      title={`Reset Password · ${user.firstName} ${user.lastName}`}
      onClose={onClose}
      footer={
        resultPassword ? (
          <Button variant="secondary" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => void handleReset()} loading={busy}>
              Reset password
            </Button>
          </>
        )
      }
    >
      {resultPassword ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-emerald-800 dark:text-emerald-300">
            <p className="text-sm font-semibold">
              Password has been successfully reset!
            </p>
            <p className="mt-1 text-xs text-emerald-700/80 dark:text-emerald-400/80">
              Provide this new password securely to {user.firstName} {user.lastName} ({user.email}).
            </p>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-3">
            <span className="font-mono text-base font-bold text-zinc-900 dark:text-white">
              {resultPassword}
            </span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void copyToClipboard(resultPassword)}
            >
              {copied ? '✓ Copied' : 'Copy Password'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {error && <ErrorBanner message={error} />}
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Enter a new password for <strong>{user.firstName} {user.lastName}</strong> (<code>{user.email}</code>), or click &quot;Auto-generate&quot;.
          </p>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                New Password (Optional)
              </label>
              <button
                type="button"
                onClick={generatePassword}
                className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                ⚡ Auto-generate secure password
              </button>
            </div>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Leave blank to auto-generate a temporary password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-white font-mono placeholder:font-sans focus:border-indigo-500 focus:outline-none"
              />
              {newPassword && (
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              )}
            </div>
            <p className="text-xs text-zinc-400">
              Minimum 6 characters. If left empty, a secure temporary password will be created automatically.
            </p>
          </div>
        </div>
      )}
    </Modal>
  );
}

/* --------------------------------------------------------------- edit user */

interface EditClassOption {
  id: string;
  name: string;
  arms: Array<{ id: string; name: string }>;
}

function EditUserModal({
  user,
  roleCode,
  onClose,
  onSaved,
}: {
  user: UserItem;
  roleCode: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isSuper = roleCode === 'SUPER_ADMIN';
  const isStudent = user.role.code === 'STUDENT';
  const [form, setForm] = useState({
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone ?? '',
    admissionNumber: user.admissionNumber ?? '',
    gender: user.gender ?? '',
    dateOfBirth: '',
    newPassword: '',
    isActive: user.isActive,
    schoolId: user.school?.id ?? '',
    classId: '',
    classArmId: '',
  });
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [classes, setClasses] = useState<EditClassOption[]>([]);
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
    if (isStudent) {
      apiFetch<EditClassOption[]>('classes')
        .then((data) => setClasses(data))
        .catch(() => setClasses([]));
    }
  }, [isSuper, isStudent]);

  const selectedClass = classes.find((c) => c.id === form.classId);
  const arms = selectedClass?.arms ?? [];
  const passwordOk =
    form.newPassword === '' ||
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(form.newPassword);
  const canSubmit = form.firstName.trim() && form.lastName.trim() && passwordOk;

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
        isActive: form.isActive,
      };
      if (form.dateOfBirth) body.dateOfBirth = form.dateOfBirth;
      if (form.newPassword) body.password = form.newPassword;
      if (isSuper) body.schoolId = form.schoolId || undefined;
      if (isStudent && form.classId) body.classId = form.classId;
      if (isStudent && form.classArmId) body.classArmId = form.classArmId;
      await apiFetch(`users/${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to update user');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title={`Edit ${user.firstName} ${user.lastName}`}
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
            label="Phone"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
          <Input
            label="Admission number"
            value={form.admissionNumber}
            onChange={(e) =>
              setForm({ ...form, admissionNumber: e.target.value })
            }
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
            label="Date of birth"
            type="date"
            value={form.dateOfBirth}
            onChange={(e) =>
              setForm({ ...form, dateOfBirth: e.target.value })
            }
          />
        </div>
        <Input
          label="New password"
          type="password"
          hint="Leave blank to keep the current password. Min 8 chars with lowercase, uppercase, and a number."
          value={form.newPassword}
          onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
        />
        {isSuper && (
          <Select
            label="School"
            value={form.schoolId}
            onChange={(e) =>
              setForm({ ...form, schoolId: e.target.value, classId: '', classArmId: '' })
            }
          >
            <option value="">
              {user.role.code === 'SUPER_ADMIN' ? 'Global (no school)' : 'No school'}
            </option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.code})
              </option>
            ))}
          </Select>
        )}
        {isStudent && (
          <>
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
                onChange={(e) =>
                  setForm({ ...form, classArmId: e.target.value })
                }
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
          </>
        )}
        <label className="flex items-center gap-2 text-sm text-zinc-700">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
            className="h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
          />
          Account active
        </label>
      </div>
    </Modal>
  );
}
