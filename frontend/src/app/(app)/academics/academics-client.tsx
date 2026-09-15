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
} from '@/components/ui';

interface AcademicSession {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: string;
  isCurrent: boolean;
  _count: { terms: number };
}

interface Term {
  id: string;
  name: string;
  sequence: number;
  startDate: string;
  endDate: string;
  status: string;
  isCurrent: boolean;
}

interface ClassItem {
  id: string;
  name: string;
  levelOrder: number;
  description: string | null;
  isActive: boolean;
  arms: ClassArm[];
  _count: { arms: number };
}

interface ClassArm {
  id: string;
  name: string;
  room: string | null;
}

const canCreate = (role: string) =>
  role === 'SCHOOL_ADMIN' || role === 'SUPER_ADMIN';

const statusColor = (status: string) =>
  status === 'ACTIVE'
    ? 'green'
    : status === 'COMPLETED'
      ? 'gray'
      : status === 'UPCOMING'
        ? 'amber'
        : 'gray';

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString();
}

type Tab = 'sessions' | 'classes';

interface SchoolOption {
  id: string;
  name: string;
  code: string;
}

export function AcademicsClient({ roleCode }: { roleCode: string }) {
  const isSuper = roleCode === 'SUPER_ADMIN';
  const [tab, setTab] = useState<Tab>('sessions');
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [schoolId, setSchoolId] = useState('');

  useEffect(() => {
    if (!isSuper) return;
    apiFetch<{ items: SchoolOption[] }>('schools?limit=100')
      .then((data) => {
        setSchools(data.items);
        if (data.items.length > 0) {
          setSchoolId((prev) => prev || data.items[0].id);
        }
      })
      .catch(() => {
        // non-fatal
      });
  }, [isSuper]);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Academics"
        description={
          isSuper
            ? 'Manage sessions, terms, classes, and class arms per school.'
            : 'Sessions, terms, classes, and class arms for your school.'
        }
      />

      {isSuper && (
        <div className="mb-4">
          <Select
            label="School"
            value={schoolId}
            onChange={(e) => setSchoolId(e.target.value)}
            className="w-72"
            disabled={schools.length === 0}
          >
            <option value="">All schools</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.code})
              </option>
            ))}
            {schools.length === 0 && (
              <option value="" disabled>
                No schools yet — create one in Settings → Schools
              </option>
            )}
          </Select>
        </div>
      )}

      <div className="mb-4 flex gap-1 rounded-xl bg-zinc-100 p-1">
        <TabButton active={tab === 'sessions'} onClick={() => setTab('sessions')}>
          Sessions &amp; Terms
        </TabButton>
        <TabButton active={tab === 'classes'} onClick={() => setTab('classes')}>
          Classes &amp; Arms
        </TabButton>
      </div>

      {tab === 'sessions' ? (
        <SessionsPanel
          canCreate={canCreate(roleCode)}
          schoolId={isSuper ? schoolId : ''}
        />
      ) : (
        <ClassesPanel
          canCreate={canCreate(roleCode)}
          schoolId={isSuper ? schoolId : ''}
        />
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
        active
          ? 'bg-white text-zinc-900 shadow-sm'
          : 'text-zinc-500 hover:text-zinc-700'
      }`}
    >
      {children}
    </button>
  );
}

/* --------------------------------------------------------- sessions & terms */

function SessionsPanel({
  canCreate,
  schoolId,
}: {
  canCreate: boolean;
  schoolId: string;
}) {
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [terms, setTerms] = useState<Record<string, Term[]>>({});
  const [sessionModal, setSessionModal] = useState(false);
  const [editSession, setEditSession] = useState<AcademicSession | null>(null);
  const [termModal, setTermModal] = useState<AcademicSession | null>(null);
  const [termEdit, setTermEdit] = useState<{
    session: AcademicSession;
    term: Term;
  } | null>(null);

  const load = useCallback(() => {
    const qs = schoolId ? `?schoolId=${schoolId}` : '';
    apiFetch<AcademicSession[]>(`academics/sessions${qs}`)
      .then((data) => {
        setError('');
        setSessions(data);
      })
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : 'Failed to load sessions');
      })
      .finally(() => setLoading(false));
  }, [schoolId]);

  useEffect(() => {
    void load();
  }, [load, schoolId]);

  const fetchSessionTerms = useCallback(async (sessionId: string) => {
    try {
      const data = await apiFetch<Term[]>(
        `academics/sessions/${sessionId}/terms`,
      );
      setTerms((prev) => ({ ...prev, [sessionId]: data }));
    } catch {
      setTerms((prev) => ({ ...prev, [sessionId]: [] }));
    }
  }, []);

  async function toggleSession(session: AcademicSession) {
    if (expandedId === session.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(session.id);
    void fetchSessionTerms(session.id);
  }

  function reload(targetSessionId?: string) {
    setLoading(true);
    setError('');
    void load();
    const sid = targetSessionId || expandedId;
    if (sid) {
      void fetchSessionTerms(sid);
    }
  }

  async function setCurrent(type: 'session' | 'term', id: string, sessionId?: string) {
    try {
      if (type === 'session') {
        await apiFetch(`academics/sessions/${id}/activate`, { method: 'POST' });
        reload(id);
      } else {
        await apiFetch(`academics/terms/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ isCurrent: true }),
        });
        reload(sessionId);
      }
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('tcfa:session-timestamp', Date.now().toString());
        } catch {
          /* ignore */
        }
        window.dispatchEvent(new Event('tcfa:session-change'));
      }
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : 'Failed to activate',
      );
    }
  }

  return (
    <>
      <Card
        title="Academic sessions"
        description="Each session is broken down into terms."
        actions={
          canCreate ? (
            <Button size="sm" onClick={() => setSessionModal(true)}>
              New session
            </Button>
          ) : undefined
        }
      >
        {error && (
          <div className="mb-3">
            <ErrorBanner message={error} />
          </div>
        )}
        {loading ? (
          <LoadingRow />
        ) : sessions.length === 0 ? (
          <EmptyState
            title="No sessions yet"
            description="Create your first academic session."
          />
        ) : (
          <ul className="divide-y divide-zinc-100">
            {sessions.map((session) => (
              <li key={session.id} className="py-3">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => void toggleSession(session)}
                    className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-zinc-900 dark:text-slate-100">
                          {session.name}
                        </p>
                        {session.isCurrent && <Badge color="green">Current</Badge>}
                        <Badge color={statusColor(session.status)}>
                          {session.status}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-zinc-700 dark:text-slate-300">
                        {formatDate(session.startDate)} → {formatDate(session.endDate)}
                        {' · '}
                        {session._count.terms} term
                        {session._count.terms === 1 ? '' : 's'}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs text-zinc-400">
                      {expandedId === session.id ? 'Hide' : 'Show'} terms
                    </span>
                  </button>
                  {canCreate && (
                    <div className="flex shrink-0 items-center gap-2">
                      {!session.isCurrent && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void setCurrent('session', session.id)}
                        >
                          Set as Active
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setEditSession(session)}
                      >
                        Edit
                      </Button>
                    </div>
                  )}
                </div>

                {expandedId === session.id && (
                  <div className="mt-3 rounded-xl border border-zinc-100 bg-zinc-50 p-3">
                    {!terms[session.id] ? (
                      <LoadingRow label="Loading terms…" />
                    ) : terms[session.id].length === 0 ? (
                      <EmptyState title="No terms in this session" />
                    ) : (
                      <ul className="divide-y divide-zinc-100">
                        {terms[session.id].map((term) => (
                          <li
                            key={term.id}
                            className="flex items-center justify-between py-2"
                          >
                            <div className="flex items-center gap-2">
                              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-200 text-xs font-medium text-zinc-700">
                                {term.sequence}
                              </span>
                              <p className="text-sm text-zinc-800">{term.name}</p>
                              {term.isCurrent && (
                                <Badge color="green">Current</Badge>
                              )}
                              <Badge color={statusColor(term.status)}>
                                {term.status}
                              </Badge>
                            </div>
                            <div className="flex items-center gap-2">
                              <p className="text-xs text-zinc-500">
                                {formatDate(term.startDate)} → {formatDate(term.endDate)}
                              </p>
                              {canCreate && (
                                <>
                                  {!term.isCurrent && (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() =>
                                        void setCurrent('term', term.id, session.id)
                                      }
                                    >
                                      Set current
                                    </Button>
                                  )}
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      setTermEdit({ session, term })
                                    }
                                  >
                                    Edit
                                  </Button>
                                </>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                    {canCreate && (
                      <div className="mt-2 flex justify-end">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setTermModal(session)}
                        >
                          Add term
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {sessionModal && (
        <SessionModal
          schoolId={schoolId}
          onClose={() => setSessionModal(false)}
          onCreated={() => {
            setSessionModal(false);
            reload();
          }}
        />
      )}
      {editSession && (
        <SessionEditModal
          session={editSession}
          onClose={() => setEditSession(null)}
          onSaved={() => {
            setEditSession(null);
            reload();
          }}
        />
      )}
      {termModal && (
        <TermModal
          session={termModal}
          onClose={() => setTermModal(null)}
          onCreated={() => {
            const id = termModal.id;
            setTermModal(null);
            reload(id);
          }}
        />
      )}
      {termEdit && (
        <TermEditModal
          term={termEdit.term}
          onClose={() => setTermEdit(null)}
          onSaved={() => {
            const sid = termEdit.session.id;
            setTermEdit(null);
            reload(sid);
          }}
        />
      )}
    </>
  );
}

function SessionModal({
  schoolId,
  onClose,
  onCreated,
}: {
  schoolId: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState({
    name: '',
    startDate: '',
    endDate: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = form.name.trim() && form.startDate && form.endDate;

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      await apiFetch('academics/sessions', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          startDate: new Date(form.startDate).toISOString(),
          endDate: new Date(form.endDate).toISOString(),
          ...(schoolId ? { schoolId } : {}),
        }),
      });
      onCreated();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to create session');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title="New session"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={!canSubmit} loading={submitting}>
            Create session
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <ErrorBanner message={error} />}
        <Input
          label="Name"
          placeholder="e.g. 2026/2027 Session"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Start date"
            type="date"
            value={form.startDate}
            onChange={(e) => setForm({ ...form, startDate: e.target.value })}
          />
          <Input
            label="End date"
            type="date"
            value={form.endDate}
            onChange={(e) => setForm({ ...form, endDate: e.target.value })}
          />
        </div>
      </div>
    </Modal>
  );
}

function SessionEditModal({
  session,
  onClose,
  onSaved,
}: {
  session: AcademicSession;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    name: session.name,
    startDate: session.startDate.slice(0, 10),
    endDate: session.endDate.slice(0, 10),
    status: session.status,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = form.name.trim() && form.startDate && form.endDate;

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`academics/sessions/${session.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.name.trim(),
          startDate: new Date(form.startDate).toISOString(),
          endDate: new Date(form.endDate).toISOString(),
          status: form.status,
        }),
      });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to update session');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title={`Edit ${session.name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={!canSubmit} loading={submitting}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <ErrorBanner message={error} />}
        <Input
          label="Name"
          placeholder="e.g. 2026/2027 Session"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Start date"
            type="date"
            value={form.startDate}
            onChange={(e) => setForm({ ...form, startDate: e.target.value })}
          />
          <Input
            label="End date"
            type="date"
            value={form.endDate}
            onChange={(e) => setForm({ ...form, endDate: e.target.value })}
          />
        </div>
        <Select
          label="Status"
          value={form.status}
          onChange={(e) => setForm({ ...form, status: e.target.value })}
        >
          <option value="UPCOMING">Upcoming</option>
          <option value="ACTIVE">Active</option>
          <option value="COMPLETED">Completed</option>
        </Select>
      </div>
    </Modal>
  );
}

function TermModal({
  session,
  onClose,
  onCreated,
}: {
  session: AcademicSession;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState({
    name: '',
    sequence: 1,
    startDate: '',
    endDate: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = form.name.trim() && form.startDate && form.endDate;

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`academics/sessions/${session.id}/terms`, {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          sequence: form.sequence,
          startDate: new Date(form.startDate).toISOString(),
          endDate: new Date(form.endDate).toISOString(),
        }),
      });
      onCreated();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to create term');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title={`Add term to ${session.name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={!canSubmit} loading={submitting}>
            Create term
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <ErrorBanner message={error} />}
        <div className="grid grid-cols-3 gap-3">
          <Input
            label="Sequence"
            type="number"
            min={1}
            max={6}
            value={form.sequence}
            onChange={(e) =>
              setForm({ ...form, sequence: Number(e.target.value) || 1 })
            }
          />
          <div className="col-span-2">
            <Input
              label="Name"
              placeholder="e.g. Term 1, First Term, Fall Semester"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Start date"
            type="date"
            value={form.startDate}
            onChange={(e) => setForm({ ...form, startDate: e.target.value })}
          />
          <Input
            label="End date"
            type="date"
            value={form.endDate}
            onChange={(e) => setForm({ ...form, endDate: e.target.value })}
          />
        </div>
      </div>
    </Modal>
  );
}

function TermEditModal({
  term,
  onClose,
  onSaved,
}: {
  term: Term;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    name: term.name,
    startDate: term.startDate.slice(0, 10),
    endDate: term.endDate.slice(0, 10),
    status: term.status,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = form.name.trim() && form.startDate && form.endDate;

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`academics/terms/${term.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.name.trim(),
          startDate: new Date(form.startDate).toISOString(),
          endDate: new Date(form.endDate).toISOString(),
          status: form.status,
        }),
      });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to update term');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title={`Edit ${term.name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={!canSubmit} loading={submitting}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <ErrorBanner message={error} />}
        <Input
          label="Name"
          placeholder="e.g. Term 1, First Term, Fall Semester"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Start date"
            type="date"
            value={form.startDate}
            onChange={(e) => setForm({ ...form, startDate: e.target.value })}
          />
          <Input
            label="End date"
            type="date"
            value={form.endDate}
            onChange={(e) => setForm({ ...form, endDate: e.target.value })}
          />
        </div>
        <Select
          label="Status"
          value={form.status}
          onChange={(e) => setForm({ ...form, status: e.target.value })}
        >
          <option value="UPCOMING">Upcoming</option>
          <option value="ACTIVE">Active</option>
          <option value="COMPLETED">Completed</option>
        </Select>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------ classes & arms */

function ClassesPanel({
  canCreate,
  schoolId,
}: {
  canCreate: boolean;
  schoolId: string;
}) {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [classModal, setClassModal] = useState(false);
  const [editClass, setEditClass] = useState<ClassItem | null>(null);
  const [armModal, setArmModal] = useState<ClassItem | null>(null);
  const [armEdit, setArmEdit] = useState<{
    cls: ClassItem;
    arm: ClassArm;
  } | null>(null);

  const load = useCallback(() => {
    const qs = schoolId ? `?schoolId=${schoolId}` : '';
    apiFetch<ClassItem[]>(`classes${qs}`)
      .then((data) => {
        setError('');
        setClasses(data);
      })
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : 'Failed to load classes');
      })
      .finally(() => setLoading(false));
  }, [schoolId]);

  useEffect(() => {
    void load();
  }, [load, schoolId]);

  function reload() {
    setLoading(true);
    setError('');
    void load();
  }

  async function toggleClassActive(id: string, isActive: boolean) {
    try {
      await apiFetch(`classes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      });
      reload();
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : 'Failed to update class status',
      );
    }
  }

  return (
    <>
      <Card
        title="Classes"
        description="Classes ordered by level, each with its arms."
        actions={
          canCreate ? (
            <Button size="sm" onClick={() => setClassModal(true)}>
              New class
            </Button>
          ) : undefined
        }
      >
        {error && (
          <div className="mb-3">
            <ErrorBanner message={error} />
          </div>
        )}
        {loading ? (
          <LoadingRow />
        ) : classes.length === 0 ? (
          <EmptyState title="No classes yet" description="Create a class to start." />
        ) : (
          <ul className="divide-y divide-zinc-100">
            {classes.map((cls) => (
              <li key={cls.id} className="py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
                        {cls.levelOrder}
                      </span>
                      <p className="text-sm font-bold text-zinc-900 dark:text-slate-100">
                        {cls.name}
                      </p>
                      {!cls.isActive && <Badge color="red">Inactive</Badge>}
                    </div>
                    {cls.description && (
                      <p className="mt-0.5 text-xs font-medium text-zinc-700 dark:text-slate-300">
                        {cls.description}
                      </p>
                    )}
                  </div>
                  {canCreate && (
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setArmModal(cls)}
                      >
                        Add arm
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setEditClass(cls)}
                      >
                        Edit
                      </Button>
                      {cls.isActive ? (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => void toggleClassActive(cls.id, false)}
                        >
                          Archive
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void toggleClassActive(cls.id, true)}
                        >
                          Restore
                        </Button>
                      )}
                    </div>
                  )}
                </div>

                {cls.arms.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {cls.arms.map((arm) => (
                      <span
                        key={arm.id}
                        className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 px-2 py-1 text-xs text-zinc-700"
                      >
                        {arm.name}
                        {arm.room && (
                          <span className="text-zinc-400">· {arm.room}</span>
                        )}
                        {canCreate && (
                          <button
                            type="button"
                            title="Edit arm"
                            onClick={() => setArmEdit({ cls, arm })}
                            className="ml-1 rounded bg-zinc-200 px-1 text-[10px] text-zinc-600 hover:bg-zinc-300"
                          >
                            ✎
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {classModal && (
        <ClassModal
          schoolId={schoolId}
          onClose={() => setClassModal(false)}
          onCreated={() => {
            setClassModal(false);
            reload();
          }}
        />
      )}
      {editClass && (
        <ClassEditModal
          cls={editClass}
          onClose={() => setEditClass(null)}
          onSaved={() => {
            setEditClass(null);
            reload();
          }}
        />
      )}
      {armModal && (
        <ArmModal
          cls={armModal}
          onClose={() => setArmModal(null)}
          onCreated={() => {
            setArmModal(null);
            reload();
          }}
        />
      )}
      {armEdit && (
        <ArmEditModal
          cls={armEdit.cls}
          arm={armEdit.arm}
          onClose={() => setArmEdit(null)}
          onSaved={() => {
            setArmEdit(null);
            reload();
          }}
        />
      )}
    </>
  );
}

function ClassModal({
  schoolId,
  onClose,
  onCreated,
}: {
  schoolId: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState({ name: '', levelOrder: 1, description: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = form.name.trim() && form.levelOrder >= 1;

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      await apiFetch('classes', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          levelOrder: form.levelOrder,
          description: form.description.trim() || undefined,
          ...(schoolId ? { schoolId } : {}),
        }),
      });
      onCreated();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to create class');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title="New class"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={!canSubmit} loading={submitting}>
            Create class
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <ErrorBanner message={error} />}
        <div className="grid grid-cols-3 gap-3">
          <Input
            label="Level order"
            type="number"
            min={1}
            max={50}
            value={form.levelOrder}
            onChange={(e) =>
              setForm({ ...form, levelOrder: Number(e.target.value) || 1 })
            }
          />
          <div className="col-span-2">
            <Input
              label="Name"
              placeholder="e.g. JSS 1"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
        </div>
        <Input
          label="Description"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
      </div>
    </Modal>
  );
}

function ClassEditModal({
  cls,
  onClose,
  onSaved,
}: {
  cls: ClassItem;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    name: cls.name,
    levelOrder: cls.levelOrder,
    description: cls.description ?? '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = form.name.trim() && form.levelOrder >= 1;

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`classes/${cls.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.name.trim(),
          levelOrder: form.levelOrder,
          description: form.description.trim() || undefined,
        }),
      });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to update class');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title={`Edit ${cls.name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={!canSubmit} loading={submitting}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <ErrorBanner message={error} />}
        <div className="grid grid-cols-3 gap-3">
          <Input
            label="Level order"
            type="number"
            min={1}
            max={50}
            value={form.levelOrder}
            onChange={(e) =>
              setForm({ ...form, levelOrder: Number(e.target.value) || 1 })
            }
          />
          <div className="col-span-2">
            <Input
              label="Name"
              placeholder="e.g. JSS 1"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
        </div>
        <Input
          label="Description"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
      </div>
    </Modal>
  );
}

function ArmModal({
  cls,
  onClose,
  onCreated,
}: {
  cls: ClassItem;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState({ name: '', room: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = form.name.trim();

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`classes/${cls.id}/arms`, {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim().toUpperCase(),
          room: form.room.trim() || undefined,
        }),
      });
      onCreated();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to add arm');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title={`Add arm to ${cls.name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={!canSubmit} loading={submitting}>
            Add arm
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <ErrorBanner message={error} />}
        <Input
          label="Arm name"
          hint="e.g. A, B, C"
          placeholder="A"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <Input
          label="Room"
          value={form.room}
          onChange={(e) => setForm({ ...form, room: e.target.value })}
        />
      </div>
    </Modal>
  );
}

function ArmEditModal({
  cls,
  arm,
  onClose,
  onSaved,
}: {
  cls: ClassItem;
  arm: ClassArm;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    name: arm.name,
    room: arm.room ?? '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = form.name.trim();

  async function submit() {
    setSubmitting(true);
    setError('');
    try {
      await apiFetch(`classes/arms/${arm.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.name.trim().toUpperCase(),
          room: form.room.trim() || undefined,
        }),
      });
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to update arm');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      title={`Edit ${arm.name} arm in ${cls.name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={!canSubmit} loading={submitting}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <ErrorBanner message={error} />}
        <Input
          label="Arm name"
          hint="e.g. A, B, C"
          placeholder="A"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <Input
          label="Room"
          value={form.room}
          onChange={(e) => setForm({ ...form, room: e.target.value })}
        />
      </div>
    </Modal>
  );
}
