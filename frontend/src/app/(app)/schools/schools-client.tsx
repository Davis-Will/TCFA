'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingRow,
  Modal,
  PageHeader,
  Pagination,
  Textarea,
  useToast,
} from '@/components/ui';

interface School {
  id: string;
  name: string;
  code: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  motto: string | null;
  section: string | null;
  logoUrl: string | null;
  isActive: boolean;
  branding: Record<string, unknown> | null;
  createdAt: string;
  _count: { users: number; classes: number };
}

interface ClassItem {
  id: string;
  name: string;
  levelOrder: number;
  description: string | null;
  isActive: boolean;
  _count: { arms: number };
  arms: Array<{ id: string; name: string }>;
}

interface SchoolsResponse {
  items: School[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

interface CreateSchoolForm {
  name: string;
  code: string;
  address: string;
  phone: string;
  email: string;
  motto: string;
  section: string;
  logoUrl: string;
}

const EMPTY_FORM: CreateSchoolForm = {
  name: '',
  code: '',
  address: '',
  phone: '',
  email: '',
  motto: '',
  section: '',
  logoUrl: '',
};

export function SchoolsClient() {
  const [schools, setSchools] = useState<School[]>([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editSchool, setEditSchool] = useState<School | null>(null);
  const [detail, setDetail] = useState<School | null>(null);
  const [deleteSchoolTarget, setDeleteSchoolTarget] = useState<School | null>(null);
  const [deletingSchool, setDeletingSchool] = useState(false);
  const { notify } = useToast();

  const load = useCallback((page: number) => {
    apiFetch<SchoolsResponse>(`schools?page=${page}&limit=20`)
      .then((data) => {
        setSchools(data.items);
        setPagination({
          page: data.pagination.page,
          total: data.pagination.total,
          totalPages: data.pagination.totalPages,
        });
      })
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : 'Failed to load schools');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void load(1);
  }, [load]);

  function reload(page: number) {
    setLoading(true);
    setError('');
    void load(page);
  }

  async function toggleActive(school: School) {
    try {
      await apiFetch(`schools/${school.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !school.isActive }),
      });
      notify(school.isActive ? 'School deactivated' : 'School activated');
      reload(pagination.page);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to update school');
    }
  }

  async function confirmDeleteSchool() {
    if (!deleteSchoolTarget) return;
    setDeletingSchool(true);
    try {
      await apiFetch(`schools/${deleteSchoolTarget.id}`, { method: 'DELETE' });
      notify(`School "${deleteSchoolTarget.name}" deleted successfully`);
      setDeleteSchoolTarget(null);
      if (detail?.id === deleteSchoolTarget.id) setDetail(null);
      reload(1);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to delete school');
    } finally {
      setDeletingSchool(false);
    }
  }

  const filtered = search.trim()
    ? schools.filter(
        (s) =>
          s.name.toLowerCase().includes(search.trim().toLowerCase()) ||
          s.code.toLowerCase().includes(search.trim().toLowerCase()),
      )
    : schools;

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Schools"
        description="Organizations running on TCFA. Managed by the global administrator."
        actions={
          <Button onClick={() => setCreateOpen(true)}>New school</Button>
        }
      />

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      )}

      <Card
        title="All schools"
        actions={
          <Input
            placeholder="Search by name or code…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-56"
          />
        }
      >
        {loading ? (
          <LoadingRow />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No schools found"
            description="Create a school to get started."
          />
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {filtered.map((school) => (
              <li
                key={school.id}
                className="flex items-center justify-between gap-4 py-3.5 hover:bg-zinc-50/60 dark:hover:bg-zinc-800/40 px-2 rounded-xl transition"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-bold text-zinc-900 dark:text-white">
                      {school.name}
                    </p>
                    <span className="rounded bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 text-xs font-mono font-semibold text-zinc-700 dark:text-zinc-300">
                      {school.code}
                    </span>
                    {!school.isActive && <Badge color="red">Inactive</Badge>}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-zinc-500 dark:text-zinc-400">
                    {school.email ?? school.address ?? 'No contact details'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                  <div className="hidden text-right sm:block">
                    <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                      {school._count.users} users
                    </p>
                    <p className="text-xs text-zinc-400 dark:text-zinc-500">
                      {school._count.classes} classes
                    </p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => setDetail(school)}>
                    View
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setEditSchool(school)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant={school.isActive ? 'danger' : 'secondary'}
                    size="sm"
                    onClick={() => void toggleActive(school)}
                  >
                    {school.isActive ? 'Deactivate' : 'Activate'}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setDeleteSchoolTarget(school)}
                  >
                    🗑️ Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          onPage={(p) => reload(p)}
        />
      </Card>

      {createOpen && (
        <CreateSchoolModal
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            setCreateOpen(false);
            reload(1);
            notify('School created');
          }}
        />
      )}
      {detail && (
        <SchoolDetailModal
          school={detail}
          onClose={() => setDetail(null)}
          onDeleteSchool={() => setDeleteSchoolTarget(detail)}
        />
      )}
      {editSchool && (
        <EditSchoolModal
          school={editSchool}
          onClose={() => setEditSchool(null)}
          onSaved={() => {
            setEditSchool(null);
            reload(pagination.page);
            notify('School updated');
          }}
        />
      )}

      {deleteSchoolTarget && (
        <ConfirmDialog
          open
          title={`Delete School · ${deleteSchoolTarget.name}`}
          message={`Are you sure you want to permanently delete "${deleteSchoolTarget.name}" (${deleteSchoolTarget.code})? This will delete all users, classes, subjects, exams, attempts, and reports associated with this school. This action cannot be undone.`}
          confirmLabel="Delete School"
          danger
          loading={deletingSchool}
          onConfirm={() => void confirmDeleteSchool()}
          onCancel={() => setDeleteSchoolTarget(null)}
        />
      )}
    </div>
  );
}

function CreateSchoolModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState<CreateSchoolForm>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = form.name.trim() && /^[A-Z0-9_-]+$/.test(form.code.trim());

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      await apiFetch('schools', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          code: form.code.trim().toUpperCase(),
          address: form.address.trim() || undefined,
          phone: form.phone.trim() || undefined,
          email: form.email.trim() || undefined,
          motto: form.motto.trim() || undefined,
          section: form.section.trim() || undefined,
          logoUrl: form.logoUrl.trim() || undefined,
        }),
      });
      onCreated();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to create school');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title="New school"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={!canSubmit} loading={submitting}>
            Create school
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <ErrorBanner message={error} />}
        <Input
          label="School name"
          placeholder="e.g. HAVEN OF HOPE ACADEMY"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Code"
            hint="Uppercase letters, numbers, _ or -"
            placeholder="e.g. HHA"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
          />
          <Input
            label="Section / Sub-Division"
            placeholder="e.g. UPPER MIDDLE SCHOOL (EBCM)"
            value={form.section}
            onChange={(e) => setForm({ ...form, section: e.target.value })}
          />
        </div>
        <Input
          label="School Motto"
          placeholder="e.g. Excellence with Godly Virtues"
          value={form.motto}
          onChange={(e) => setForm({ ...form, motto: e.target.value })}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Phone / Head of Section Contact"
            placeholder="e.g. Head of Section: 070786857645"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
          <Input
            label="Email Address"
            type="email"
            placeholder="e.g. info@havenofhope.edu"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </div>
        <Input
          label="School Address"
          placeholder="e.g. Kwang Rayfield, Jos, Plateau State"
          value={form.address}
          onChange={(e) => setForm({ ...form, address: e.target.value })}
        />
        <LogoImageUpload
          value={form.logoUrl}
          onChange={(val) => setForm({ ...form, logoUrl: val })}
        />
      </div>
    </Modal>
  );
}

function EditSchoolModal({
  school,
  onClose,
  onSaved,
}: {
  school: School;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    name: school.name,
    address: school.address ?? '',
    phone: school.phone ?? '',
    email: school.email ?? '',
    motto: school.motto ?? '',
    section: school.section ?? '',
    logoUrl: school.logoUrl ?? '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = form.name.trim();

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`schools/${school.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.name.trim(),
          address: form.address.trim() || undefined,
          phone: form.phone.trim() || undefined,
          email: form.email.trim() || undefined,
          motto: form.motto.trim() || undefined,
          section: form.section.trim() || undefined,
          logoUrl: form.logoUrl.trim() || undefined,
        }),
      });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to update school');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title={`Edit ${school.name}`}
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
          label="School name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Section / Sub-Division"
            placeholder="e.g. UPPER MIDDLE SCHOOL (EBCM)"
            value={form.section}
            onChange={(e) => setForm({ ...form, section: e.target.value })}
          />
          <Input
            label="School Motto"
            placeholder="e.g. Excellence with Godly Virtues"
            value={form.motto}
            onChange={(e) => setForm({ ...form, motto: e.target.value })}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Phone / Head of Section Contact"
            placeholder="e.g. Head of Section: 070786857645"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
          <Input
            label="Email Address"
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </div>
        <Input
          label="School Address"
          placeholder="e.g. Kwang Rayfield, Jos, Plateau State"
          value={form.address}
          onChange={(e) => setForm({ ...form, address: e.target.value })}
        />
        <LogoImageUpload
          value={form.logoUrl}
          onChange={(val) => setForm({ ...form, logoUrl: val })}
        />
      </div>
    </Modal>
  );
}

function compressImage(file: File, maxDim = 600, quality = 0.88): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.type === 'image/svg+xml') {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(mime, quality);
        resolve(dataUrl);
      };
      img.onerror = () => resolve(e.target?.result as string);
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function LogoImageUpload({
  value,
  onChange,
}: {
  value: string;
  onChange: (val: string) => void;
}) {
  const [mode, setMode] = useState<'upload' | 'url'>(
    value && value.startsWith('http') ? 'url' : 'upload',
  );
  const [fileError, setFileError] = useState('');
  const [processing, setProcessing] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileError('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setFileError('Please select a valid image file (PNG, JPG, SVG, WebP).');
      return;
    }

    setProcessing(true);
    try {
      const compressed = await compressImage(file, 600, 0.88);
      onChange(compressed);
    } catch {
      setFileError('Failed to process image file.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
          School Logo (Header & Watermark)
        </label>
        <button
          type="button"
          onClick={() => setMode(mode === 'upload' ? 'url' : 'upload')}
          className="text-xs text-primary-600 hover:text-primary-700 dark:text-primary-400 font-medium underline cursor-pointer"
        >
          {mode === 'upload' ? 'Paste image URL instead' : 'Upload from device'}
        </button>
      </div>

      {value ? (
        <div className="flex items-center gap-3 p-3 bg-zinc-50 dark:bg-zinc-800/60 rounded-xl border border-zinc-200 dark:border-zinc-700">
          <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-1 flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={value} alt="School Logo" className="max-h-full max-w-full object-contain" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
              {value.startsWith('data:') ? 'Image uploaded from device' : value}
            </p>
            <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
              Will appear on report headers and as background watermark
            </p>
          </div>
          <button
            type="button"
            onClick={() => onChange('')}
            className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline shrink-0 cursor-pointer"
          >
            Remove
          </button>
        </div>
      ) : mode === 'upload' ? (
        <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-zinc-300 dark:border-zinc-700 p-4 text-center hover:border-primary-500 dark:hover:border-primary-400 transition bg-zinc-50/50 dark:bg-zinc-800/30">
          <input
            type="file"
            id="school-logo-input"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            disabled={processing}
            className="hidden"
            onChange={(e) => void handleFileChange(e)}
          />
          <label
            htmlFor="school-logo-input"
            className="cursor-pointer flex flex-col items-center gap-1.5 w-full py-2"
          >
            {processing ? (
              <>
                <span className="text-xl animate-spin">⏳</span>
                <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                  Optimizing and preparing logo…
                </span>
              </>
            ) : (
              <>
                <span className="text-2xl">🏫</span>
                <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                  Click to select school logo
                </span>
                <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                  PNG, JPG, WEBP, or SVG
                </span>
              </>
            )}
          </label>
        </div>
      ) : (
        <Input
          placeholder="https://example.com/logo.png"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}

      {fileError && <p className="text-xs text-red-500 mt-1">{fileError}</p>}
    </div>
  );
}

function SchoolDetailModal({
  school,
  onClose,
  onDeleteSchool,
}: {
  school: School;
  onClose: () => void;
  onDeleteSchool?: () => void;
}) {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [classesLoading, setClassesLoading] = useState(true);
  const [createClassOpen, setCreateClassOpen] = useState(false);
  const [editClass, setEditClass] = useState<ClassItem | null>(null);
  const [classError, setClassError] = useState('');
  const { notify } = useToast();

  useEffect(() => {
    apiFetch<ClassItem[]>(`classes?schoolId=${school.id}`)
      .then((data) => {
        setClasses(data);
        setClassesLoading(false);
      })
      .catch(() => {
        setClassesLoading(false);
      });
  }, [school.id]);

  async function createClass(form: { name: string; levelOrder: number; description: string }) {
    try {
      await apiFetch('classes', {
        method: 'POST',
        body: JSON.stringify({ ...form, schoolId: school.id }),
      });
      setCreateClassOpen(false);
      notify('Class created');
      apiFetch<ClassItem[]>(`classes?schoolId=${school.id}`)
        .then((data) => setClasses(data))
        .catch(() => {});
    } catch (e) {
      setClassError(e instanceof ApiError ? e.message : 'Failed to create class');
    }
  }

  async function updateClass(id: string, form: { name: string; levelOrder: number; description: string; isActive: boolean }) {
    try {
      await apiFetch(`classes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(form),
      });
      setEditClass(null);
      notify('Class updated');
      apiFetch<ClassItem[]>(`classes?schoolId=${school.id}`)
        .then((data) => setClasses(data))
        .catch(() => {});
    } catch (e) {
      setClassError(e instanceof ApiError ? e.message : 'Failed to update class');
    }
  }

  async function deleteClass(id: string) {
    if (!confirm('Delete this class?')) return;
    try {
      await apiFetch(`classes/${id}`, { method: 'DELETE' });
      notify('Class deleted');
      apiFetch<ClassItem[]>(`classes?schoolId=${school.id}`)
        .then((data) => setClasses(data))
        .catch(() => {});
    } catch (e) {
      setClassError(e instanceof ApiError ? e.message : 'Failed to delete class');
    }
  }

  return (
    <Modal
      open
      title={school.name}
      onClose={onClose}
      footer={
        <div className="flex w-full items-center justify-between">
          {onDeleteSchool && (
            <Button variant="danger" size="sm" onClick={onDeleteSchool}>
              🗑️ Delete School
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <Detail label="Code" value={school.code} />
          <Detail label="Status" value={school.isActive ? 'Active' : 'Inactive'} />
          <Detail label="Section" value={school.section} />
          <Detail label="Phone" value={school.phone} />
          <Detail label="Email" value={school.email} />
          <Detail label="Address" value={school.address} className="col-span-2" />
          <Detail label="Motto" value={school.motto} className="col-span-2" />
          {school.logoUrl && (
            <Detail label="Logo URL" value={school.logoUrl} className="col-span-2" />
          )}
          <Detail label="Users" value={String(school._count.users)} />
          <Detail label="Classes" value={String(school._count.classes)} />
          {school.branding && (
            <Detail
              label="Branding"
              value={JSON.stringify(school.branding)}
              className="col-span-2"
            />
          )}
        </dl>

        <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-lg font-bold text-zinc-900 dark:text-white">Classes</h3>
            <Button size="sm" onClick={() => setCreateClassOpen(true)}>
              New class
            </Button>
          </div>
          {classError && <ErrorBanner message={classError} />}
          {classesLoading ? (
            <LoadingRow label="Loading classes…" />
          ) : classes.length === 0 ? (
            <EmptyState title="No classes yet" description="Create a class to get started." />
          ) : (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800 max-h-64 overflow-y-auto">
              {classes.map((cls) => (
                <li key={cls.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-zinc-900 dark:text-white">{cls.name}</p>
                    <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      Level {cls.levelOrder}
                      {cls.description ? ` · ${cls.description}` : ''}
                      {cls._count.arms > 0 ? ` · ${cls._count.arms} arm(s)` : ''}
                      {!cls.isActive && ' · Inactive'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setEditClass(cls)}>
                      Edit
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => deleteClass(cls.id)}>
                      Delete
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {createClassOpen && (
          <CreateClassModal onClose={() => setCreateClassOpen(false)} onCreated={createClass} />
        )}
        {editClass && (
          <EditClassModal classItem={editClass} onClose={() => setEditClass(null)} onSaved={updateClass} />
        )}
      </div>
    </Modal>
  );
}

function CreateClassModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (form: { name: string; levelOrder: number; description: string }) => void;
}) {
  const [form, setForm] = useState({ name: '', levelOrder: 1, description: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = form.name.trim();

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      await onCreated(form);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to create class');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open title="New class" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => void submit()} disabled={!canSubmit} loading={submitting}>Create class</Button></>}>
      <div className="space-y-3">
        {error && <ErrorBanner message={error} />}
        <Input label="Class name" placeholder="e.g. Primary 1, JSS 1, SS 1" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Input label="Level order" type="number" min="1" max="50" value={form.levelOrder} onChange={(e) => setForm({ ...form, levelOrder: parseInt(e.target.value) || 1 })} />
        <Textarea label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
      </div>
    </Modal>
  );
}

function EditClassModal({
  classItem,
  onClose,
  onSaved,
}: {
  classItem: ClassItem;
  onClose: () => void;
  onSaved: (id: string, form: { name: string; levelOrder: number; description: string; isActive: boolean }) => void;
}) {
  const [form, setForm] = useState({ name: classItem.name, levelOrder: classItem.levelOrder, description: classItem.description ?? '', isActive: classItem.isActive });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = form.name.trim();

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      await onSaved(classItem.id, form);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to update class');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open title={`Edit ${classItem.name}`} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => void submit()} disabled={!canSubmit} loading={submitting}>Save</Button></>}>
      <div className="space-y-3">
        {error && <ErrorBanner message={error} />}
        <Input label="Class name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Input label="Level order" type="number" min="1" max="50" value={form.levelOrder} onChange={(e) => setForm({ ...form, levelOrder: parseInt(e.target.value) || 1 })} />
        <Textarea label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} className="h-4 w-4" />
          Active
        </label>
      </div>
    </Modal>
  );
}

function Detail({
  label,
  value,
  className,
}: {
  label: string;
  value: string | null;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className="text-xs font-bold uppercase tracking-wide text-zinc-400">
        {label}
      </dt>
      <dd className="mt-0.5 font-medium text-zinc-900 dark:text-zinc-100">{value ?? '—'}</dd>
    </div>
  );
}
