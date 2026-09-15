'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Modal,
  PageHeader,
  Pagination,
  Select,
} from '@/components/ui';
import { DataTable, type Column } from '@/components/data-table';

interface AuditActor {
  firstName: string;
  lastName: string;
  email: string;
  username: string;
}

interface AuditLogItem {
  id: string;
  userId: string | null;
  schoolId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  afterData: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  user: AuditActor | null;
}

interface AuditLogsResponse {
  items: AuditLogItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

const ENTITY_TYPES = [
  'User',
  'School',
  'Question',
  'Exam',
  'ExamAttempt',
  'TeacherAssignment',
  'Class',
  'Subject',
  'CognitiveFluencyConfiguration',
];

function formatActionTitle(action: string): string {
  const map: Record<string, string> = {
    USER_LOGIN: 'User Logged In',
    USER_LOGOUT: 'User Logged Out',
    USER_CREATE: 'Created User Account',
    USER_UPDATE: 'Updated User Account',
    USER_RESET_PASSWORD: 'Password Reset',
    SCHOOL_CREATE: 'Registered School',
    SCHOOL_UPDATE: 'Updated School Details',
    SCHOOL_DELETE: 'Deleted School',
    EXAM_CREATE: 'Created Exam',
    EXAM_UPDATE: 'Updated Exam Settings',
    EXAM_DELETE: 'Deleted Exam',
    EXAM_STATUS_UPDATE: 'Changed Exam Status',
    EXAM_ATTEMPT_DELETE: 'Deleted Student Attempt',
    QUESTION_CREATE: 'Added Question to Exam',
    QUESTION_UPDATE: 'Modified Question',
    QUESTION_DELETE: 'Deleted Question',
    TEACHER_ASSIGNMENT_CREATE: 'Assigned Teacher to Class',
    TEACHER_ASSIGNMENT_DELETE: 'Removed Teacher Assignment',
    CLASS_CREATE: 'Created Class',
    CLASS_UPDATE: 'Updated Class',
    CLASS_DELETE: 'Deleted Class',
    SUBJECT_CREATE: 'Created Subject',
    SUBJECT_UPDATE: 'Updated Subject',
    SUBJECT_DELETE: 'Deleted Subject',
  };
  return map[action] ?? action.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

interface FormattedParameter {
  label: string;
  value: string;
}

function formatCapturedParameters(data: Record<string, unknown> | null | undefined): FormattedParameter[] {
  if (!data || typeof data !== 'object') return [];

  const items: FormattedParameter[] = [];

  // 1. Specific Entity Names extraction
  if (data.teacher && typeof data.teacher === 'object') {
    const t = data.teacher as { firstName?: string; lastName?: string };
    if (t.firstName || t.lastName) {
      items.push({ label: 'Teacher Name', value: `${t.firstName ?? ''} ${t.lastName ?? ''}`.trim() });
    }
  }

  if (data.subject && typeof data.subject === 'object') {
    const s = data.subject as { name?: string; code?: string };
    if (s.name) {
      items.push({ label: 'Subject', value: `${s.name}${s.code ? ` (${s.code})` : ''}` });
    }
  }

  if (data.class && typeof data.class === 'object') {
    const c = data.class as { name?: string };
    if (c.name) {
      items.push({ label: 'Class', value: c.name });
    }
  }

  if (data.arm && typeof data.arm === 'object') {
    const a = data.arm as { name?: string };
    if (a.name) {
      items.push({ label: 'Class Arm', value: `Arm ${a.name}` });
    }
  }

  if (data.session && typeof data.session === 'object') {
    const s = data.session as { name?: string };
    if (s.name) {
      items.push({ label: 'Academic Session', value: s.name });
    }
  }

  if (data.term && typeof data.term === 'object') {
    const t = data.term as { name?: string };
    if (t.name) {
      items.push({ label: 'Academic Term', value: t.name });
    }
  }

  if (data.school && typeof data.school === 'object') {
    const sc = data.school as { name?: string; code?: string };
    if (sc.name) {
      items.push({ label: 'School Name', value: `${sc.name}${sc.code ? ` (${sc.code})` : ''}` });
    }
  }

  if (data.user && typeof data.user === 'object') {
    const u = data.user as { firstName?: string; lastName?: string; email?: string };
    if (u.firstName || u.lastName || u.email) {
      items.push({ label: 'Target User', value: `${u.firstName ?? ''} ${u.lastName ?? ''} ${u.email ? `(${u.email})` : ''}`.trim() });
    }
  }

  // 2. Direct simple properties to omit or include
  const keysToSkip = new Set([
    'id', 'teacherId', 'subjectId', 'classId', 'armId', 'sessionId', 'termId', 'schoolId', 'userId', 'approvedById', 'createdById',
    'teacher', 'subject', 'class', 'arm', 'session', 'term', 'school', 'user', 'passwordHash',
  ]);

  for (const [key, val] of Object.entries(data)) {
    if (keysToSkip.has(key)) continue;
    if (val === null || val === undefined || val === '') continue;

    const formattedKey = key.replace(/([A-Z])/g, ' $1').replace(/^./, (str) => str.toUpperCase());

    if (typeof val === 'boolean') {
      items.push({ label: formattedKey, value: val ? 'Active / Yes' : 'Inactive / No' });
    } else if (typeof val === 'number') {
      if (key.toLowerCase().includes('seconds')) {
        const mins = Math.round(val / 60);
        items.push({ label: formattedKey, value: `${val}s (${mins}m)` });
      } else {
        items.push({ label: formattedKey, value: String(val) });
      }
    } else if (typeof val === 'string') {
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(val)) {
        try {
          items.push({ label: formattedKey, value: new Date(val).toLocaleString() });
          continue;
        } catch {
          // fallback
        }
      }
      items.push({ label: formattedKey, value: val });
    } else if (Array.isArray(val)) {
      items.push({ label: formattedKey, value: `${val.length} item(s)` });
    }
  }

  return items;
}

function getHumanNarrative(log: AuditLogItem): string {
  const actor = log.user ? `${log.user.firstName} ${log.user.lastName}` : 'System / Administrator';
  const data = (log.afterData ?? {}) as Record<string, unknown>;

  const str = (key: string) => typeof data[key] === 'string' ? (data[key] as string) : '';
  const obj = (key: string) => (data[key] && typeof data[key] === 'object') ? (data[key] as Record<string, unknown>) : null;
  const num = (key: string) => typeof data[key] === 'number' ? (data[key] as number) : undefined;

  switch (log.action) {
    case 'USER_LOGIN':
      return `${actor} successfully authenticated into the platform (${str('role') || 'Staff'}).`;
    case 'USER_LOGOUT':
      return `${actor} signed out from the system.`;
    case 'USER_CREATE':
      return `${actor} created account for ${str('firstName')} ${str('lastName')} (${str('email') || 'new user'}).`.replace(/\s+/g, ' ');
    case 'USER_UPDATE':
      return `${actor} updated profile information for ${str('firstName')} ${str('lastName')}.`.replace(/\s+/g, ' ');
    case 'USER_RESET_PASSWORD':
      return `${actor} issued a password reset for account (${str('email') || log.entityId || 'user'}).`;
    case 'SCHOOL_CREATE':
      return `${actor} registered new school organization "${str('name') || 'New School'}" (${str('code')}).`.replace(/\s+/g, ' ');
    case 'SCHOOL_UPDATE':
      return `${actor} updated school information for "${str('name') || 'School'}".`;
    case 'SCHOOL_DELETE':
      return `${actor} permanently deleted school organization and associated records.`;
    case 'EXAM_CREATE':
      return `${actor} created exam "${str('title') || 'New Exam'}" (Passmark: ${num('passPercentage') ?? 50}%).`;
    case 'EXAM_UPDATE':
      return `${actor} updated exam configuration for "${str('title') || 'Exam'}".`;
    case 'EXAM_DELETE':
      return `${actor} deleted exam (${log.entityId}).`;
    case 'EXAM_STATUS_UPDATE':
      return `${actor} changed exam status to ${str('status') || 'Updated'}.`;
    case 'EXAM_ATTEMPT_DELETE':
      return `${actor} deleted student exam attempt record (${log.entityId}).`;
    case 'QUESTION_CREATE':
      return `${actor} added a new question to exam.`;
    case 'QUESTION_UPDATE':
      return `${actor} updated question content and options.`;
    case 'QUESTION_DELETE':
      return `${actor} deleted question from exam.`;
    case 'TEACHER_ASSIGNMENT_CREATE': {
      const teacherObj = obj('teacher');
      const teacherName = teacherObj ? `${teacherObj.firstName ?? ''} ${teacherObj.lastName ?? ''}`.trim() : 'a teacher';
      const subjectObj = obj('subject');
      const subjectName = subjectObj?.name ? `teach ${String(subjectObj.name)}` : 'teach subject';
      const classObj = obj('class');
      const className = classObj?.name ? `in ${String(classObj.name)}` : '';
      return `${actor} assigned ${teacherName} to ${subjectName} ${className}.`.replace(/\s+/g, ' ');
    }
    case 'TEACHER_ASSIGNMENT_DELETE': {
      const teacherObj = obj('teacher');
      const teacherName = teacherObj ? `${teacherObj.firstName ?? ''} ${teacherObj.lastName ?? ''}`.trim() : 'teacher';
      const subjectObj = obj('subject');
      const subjectName = subjectObj?.name ? `for ${String(subjectObj.name)}` : '';
      const classObj = obj('class');
      const className = classObj?.name ? `(${String(classObj.name)})` : '';
      return `${actor} removed assignment for ${teacherName} ${subjectName} ${className}.`.replace(/\s+/g, ' ');
    }
    case 'CLASS_CREATE':
      return `${actor} created class "${str('name') || 'Class'}".`;
    case 'CLASS_UPDATE':
      return `${actor} updated class details for "${str('name') || 'Class'}".`;
    case 'SUBJECT_CREATE': {
      const classObj = obj('class');
      return `${actor} created subject "${str('name') || 'Subject'}" (${classObj?.name ? String(classObj.name) : ''}).`.replace(/\s+/g, ' ');
    }
    case 'SUBJECT_UPDATE':
      return `${actor} updated subject "${str('name') || 'Subject'}".`;
    default:
      return `${actor} performed ${formatActionTitle(log.action)} on ${entityName(log.entityType)}.`;
  }
}

function actionColor(action: string): string {
  const upper = action.toUpperCase();
  if (upper.includes('DELETE') || upper.includes('REVOKE')) return 'red';
  if (upper.includes('CREATE') || upper.includes('LOGIN')) return 'green';
  if (upper.includes('UPDATE') || upper.includes('STATUS') || upper.includes('MODERATE')) return 'amber';
  if (upper.includes('RESET')) return 'purple';
  return 'indigo';
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function entityName(entityType: string): string {
  return entityType.replace(/([a-z])([A-Z])/g, '$1 $2');
}

export function AuditLogsClient() {
  const [items, setItems] = useState<AuditLogItem[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [entityType, setEntityType] = useState('');
  const [detail, setDetail] = useState<AuditLogItem | null>(null);

  const load = useCallback(
    (page: number) => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (entityType) params.set('entityType', entityType);
      apiFetch<AuditLogsResponse>(`audit-logs?${params.toString()}`)
        .then((data) => {
          setItems(data.items);
          setPagination({
            page: data.pagination.page,
            total: data.pagination.total,
            totalPages: data.pagination.totalPages,
          });
        })
        .catch((e) => {
          setError(
            e instanceof ApiError ? e.message : 'Failed to load audit logs',
          );
        })
        .finally(() => setLoading(false));
    },
    [entityType],
  );

  useEffect(() => {
    void load(1);
  }, [load]);

  function reload(page: number) {
    setLoading(true);
    setError('');
    void load(page);
  }

  const columns: Column<AuditLogItem>[] = [
    {
      key: 'when',
      header: 'Timestamp',
      render: (item) => (
        <span className="whitespace-nowrap text-xs font-medium text-zinc-600 dark:text-zinc-400">
          {formatTime(item.createdAt)}
        </span>
      ),
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (item) =>
        item.user ? (
          <div>
            <p className="font-bold text-zinc-900 dark:text-white">
              {item.user.firstName} {item.user.lastName}
            </p>
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {item.user.email}
            </p>
          </div>
        ) : (
          <span className="text-xs font-medium text-zinc-400">System</span>
        ),
    },
    {
      key: 'action',
      header: 'Activity & Narrative',
      render: (item) => (
        <div className="max-w-md py-1">
          <div className="flex items-center gap-2 mb-1">
            <Badge color={actionColor(item.action)}>
              {formatActionTitle(item.action)}
            </Badge>
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              · {entityName(item.entityType)}
            </span>
          </div>
          <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300 leading-relaxed">
            {getHumanNarrative(item)}
          </p>
        </div>
      ),
    },
    {
      key: 'ip',
      header: 'Client / IP',
      hideOnMobile: true,
      render: (item) => (
        <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
          {item.ipAddress ?? '—'}
        </span>
      ),
    },
    {
      key: 'details',
      header: '',
      align: 'right',
      render: (item) => (
        <Button variant="secondary" size="sm" onClick={() => setDetail(item)}>
          Inspect
        </Button>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Audit Logs"
        description="A complete, traceable record of all platform activities, logins, and administrative actions."
        actions={
          <Button variant="secondary" onClick={() => reload(pagination.page)}>
            Refresh
          </Button>
        }
      />

      {error && (
        <div className="mb-4">
          <ErrorBanner message={error} />
        </div>
      )}

      <Card
        title="Activity Stream"
        description="Every security, authentication, and data modification event is permanently logged."
        actions={
          <Select
            aria-label="Entity type"
            value={entityType}
            onChange={(e) => setEntityType(e.target.value)}
            className="w-48"
          >
            <option value="">All activity types</option>
            {ENTITY_TYPES.map((t) => (
              <option key={t} value={t}>
                {entityName(t)}
              </option>
            ))}
          </Select>
        }
      >
        <DataTable
          columns={columns}
          rows={items}
          keyField={(i) => i.id}
          loading={loading}
          empty={
            <div className="py-10">
              <EmptyState
                title="No activity recorded"
                description="Activities like user logins, creation, updates, and moderation will appear here."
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
      </Card>

      {detail && <AuditDetailModal log={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

function AuditDetailModal({
  log,
  onClose,
}: {
  log: AuditLogItem;
  onClose: () => void;
}) {
  const [showRaw, setShowRaw] = useState(false);
  const narrative = getHumanNarrative(log);
  const data = log.afterData || {};

  return (
    <Modal open title="Audit Activity Details" onClose={onClose}>
      <div className="space-y-5">
        {/* Human Narrative Highlight */}
        <div className="rounded-2xl border border-indigo-500/20 bg-indigo-500/10 p-4 text-indigo-950 dark:text-indigo-200">
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            Event Summary
          </p>
          <p className="mt-1 text-sm font-semibold leading-relaxed">
            {narrative}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              Action Taken
            </p>
            <Badge color={actionColor(log.action)} className="mt-1">
              {formatActionTitle(log.action)}
            </Badge>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              Target Entity
            </p>
            <p className="mt-1 font-bold text-zinc-900 dark:text-white">
              {entityName(log.entityType)}
              {log.entityId && (
                <span className="ml-1.5 font-mono text-xs font-normal text-zinc-400">
                  #{log.entityId.slice(0, 8)}
                </span>
              )}
            </p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              Timestamp
            </p>
            <p className="mt-1 font-medium text-zinc-800 dark:text-zinc-200">{formatTime(log.createdAt)}</p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              Actor
            </p>
            <p className="mt-1 font-medium text-zinc-800 dark:text-zinc-200">
              {log.user
                ? `${log.user.firstName} ${log.user.lastName} (${log.user.email})`
                : 'System Platform'}
            </p>
          </div>
        </div>

        {log.ipAddress && (
          <div className="rounded-xl border border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-3 text-xs text-zinc-600 dark:text-zinc-400 space-y-1">
            <p><span className="font-bold text-zinc-700 dark:text-zinc-300">IP Address:</span> {log.ipAddress}</p>
            {log.userAgent && (
              <p className="truncate"><span className="font-bold text-zinc-700 dark:text-zinc-300">Client Agent:</span> {log.userAgent}</p>
            )}
          </div>
        )}

        {/* Structured Changed Values if available */}
        {(() => {
          const params = formatCapturedParameters(data);
          if (params.length === 0) return null;
          return (
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-2">
                Captured Parameters & Details
              </p>
              <div className="grid grid-cols-2 gap-2.5 max-h-56 overflow-y-auto">
                {params.map((p, idx) => (
                  <div key={idx} className="rounded-lg bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200/60 dark:border-zinc-700/60 p-2.5 text-xs">
                    <span className="font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider text-[10px] block">
                      {p.label}
                    </span>
                    <span className="font-semibold text-zinc-900 dark:text-white truncate block mt-0.5" title={p.value}>
                      {p.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {/* Expandable Technical Raw JSON */}
        <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setShowRaw(!showRaw)}
            className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            {showRaw ? '▾ Hide Raw Payload' : '▸ View Raw Technical Payload'}
          </button>
          {showRaw && (
            <pre className="mt-2 max-h-48 overflow-auto rounded-xl bg-zinc-900 text-zinc-100 p-3 font-mono text-xs">
              {JSON.stringify({ action: log.action, entity: log.entityType, entityId: log.entityId, afterData: log.afterData }, null, 2)}
            </pre>
          )}
        </div>
      </div>
    </Modal>
  );
}
