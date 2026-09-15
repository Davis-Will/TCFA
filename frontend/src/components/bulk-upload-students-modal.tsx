'use client';

import { useState, useEffect, useRef, ChangeEvent } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import {
  Badge,
  Button,
  ErrorBanner,
  Modal,
  Select,
  Textarea,
  useToast,
} from '@/components/ui';
import { formatClassName, toTitleCase } from '@/lib/formatters';

interface ClassOption {
  id: string;
  name: string;
  arms: Array<{ id: string; name: string }>;
}

export interface ParsedStudentRow {
  rowNumber: number;
  firstName: string;
  lastName: string;
  admissionNumber?: string;
  gender?: string;
  email?: string;
  username?: string;
  password?: string;
  phone?: string;
  dateOfBirth?: string;
  isValid: boolean;
  errors: string[];
}

export interface BulkStudentParseResult {
  rows: ParsedStudentRow[];
  totalDetected: number;
  validCount: number;
  errorCount: number;
  warnings: string[];
}

const DEFAULT_STUDENT_PASSWORD = 'Student@2026';

const CSV_TEMPLATE_CONTENT = `firstName,lastName,admissionNumber,gender,email,username,password,phone,dateOfBirth
John,Doe,2026/001,Male,john.doe@school.edu.ng,johndoe,Student@2026,08012345678,2010-05-15
Mary,Smith,2026/002,Female,mary.smith@school.edu.ng,marysmith,Student@2026,08087654321,2010-08-22
Ahmed,Ali,2026/003,Male,,,,,,
Grace,Okonkwo,2026/004,Female,,,,,`;

/**
 * Robust CSV and Tab-Delimited Parser for Student Rosters
 */
export function parseStudentCsv(rawInput: string): BulkStudentParseResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { rows: [], totalDetected: 0, validCount: 0, errorCount: 0, warnings: [] };
  }

  // Split into lines
  const rawLines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (rawLines.length === 0) {
    return { rows: [], totalDetected: 0, validCount: 0, errorCount: 0, warnings: [] };
  }

  // Helper to split CSV line respecting quotes
  function splitCsvLine(line: string, delimiter: string): string[] {
    const values: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++; // skip escaped quote
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === delimiter && !inQuotes) {
        values.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    values.push(current.trim());
    return values;
  }

  // Auto-detect delimiter from first line (comma, semicolon, or tab)
  const firstLine = rawLines[0];
  let delimiter = ',';
  if (firstLine.includes('\t')) delimiter = '\t';
  else if (firstLine.includes(';') && !firstLine.includes(',')) delimiter = ';';

  // Parse headers
  const headerCols = splitCsvLine(firstLine, delimiter).map((h) =>
    h.toLowerCase().replace(/[^a-z0-9]/g, ''),
  );

  // Determine column indexes
  let fnIdx = headerCols.findIndex((h) => h === 'firstname' || h === 'first' || h === 'fname' || h === 'givenname');
  let lnIdx = headerCols.findIndex((h) => h === 'lastname' || h === 'last' || h === 'lname' || h === 'surname' || h === 'familyname');
  let admIdx = headerCols.findIndex((h) => h === 'admissionnumber' || h === 'admissionno' || h === 'admno' || h === 'studentno' || h === 'regno' || h === 'id');
  let genIdx = headerCols.findIndex((h) => h === 'gender' || h === 'sex');
  let emIdx = headerCols.findIndex((h) => h === 'email' || h === 'emailaddress');
  let unIdx = headerCols.findIndex((h) => h === 'username' || h === 'user');
  let pwIdx = headerCols.findIndex((h) => h === 'password' || h === 'temppassword');
  let phIdx = headerCols.findIndex((h) => h === 'phone' || h === 'phonenumber' || h === 'mobile');
  let dobIdx = headerCols.findIndex((h) => h === 'dateofbirth' || h === 'dob' || h === 'birthdate');

  let startIndex = 1;
  // If first line doesn't seem like a header (e.g. no firstname/lastname column match)
  if (fnIdx === -1 && lnIdx === -1) {
    startIndex = 0;
    fnIdx = 0;
    lnIdx = 1;
    admIdx = 2;
    genIdx = 3;
    emIdx = 4;
    unIdx = 5;
    pwIdx = 6;
    phIdx = 7;
    dobIdx = 8;
  }

  const rows: ParsedStudentRow[] = [];
  const warnings: string[] = [];

  for (let i = startIndex; i < rawLines.length; i++) {
    const line = rawLines[i].trim();
    if (!line) continue;

    const cols = splitCsvLine(line, delimiter);
    const rowNum = i + 1;
    const errors: string[] = [];

    const firstName = (fnIdx !== -1 && cols[fnIdx] ? cols[fnIdx] : '').trim();
    const lastName = (lnIdx !== -1 && cols[lnIdx] ? cols[lnIdx] : '').trim();
    const admissionNumber = (admIdx !== -1 && cols[admIdx] ? cols[admIdx] : '').trim();
    const gender = (genIdx !== -1 && cols[genIdx] ? cols[genIdx] : '').trim();
    const email = (emIdx !== -1 && cols[emIdx] ? cols[emIdx] : '').trim();
    const username = (unIdx !== -1 && cols[unIdx] ? cols[unIdx] : '').trim();
    const password = (pwIdx !== -1 && cols[pwIdx] ? cols[pwIdx] : '').trim() || DEFAULT_STUDENT_PASSWORD;
    const phone = (phIdx !== -1 && cols[phIdx] ? cols[phIdx] : '').trim();
    const dateOfBirth = (dobIdx !== -1 && cols[dobIdx] ? cols[dobIdx] : '').trim();

    if (!firstName) {
      errors.push('Missing First Name');
    }
    if (!lastName) {
      errors.push('Missing Last Name');
    }

    if (email && !/^\S+@\S+\.\S+$/.test(email)) {
      errors.push(`Invalid email format: ${email}`);
    }

    rows.push({
      rowNumber: rowNum,
      firstName,
      lastName,
      admissionNumber: admissionNumber || undefined,
      gender: gender || undefined,
      email: email || undefined,
      username: username || undefined,
      password,
      phone: phone || undefined,
      dateOfBirth: dateOfBirth || undefined,
      isValid: errors.length === 0,
      errors,
    });
  }

  const validCount = rows.filter((r) => r.isValid).length;
  const errorCount = rows.length - validCount;

  return {
    rows,
    totalDetected: rows.length,
    validCount,
    errorCount,
    warnings,
  };
}

export function BulkUploadStudentsModal({
  classes,
  schools = [],
  isSuper = false,
  initialClassId = '',
  initialArmId = '',
  schoolId = '',
  onClose,
  onSuccess,
}: {
  classes: ClassOption[];
  schools?: Array<{ id: string; name: string; code: string }>;
  isSuper?: boolean;
  initialClassId?: string;
  initialArmId?: string;
  schoolId?: string;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { notify } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedSchoolId, setSelectedSchoolId] = useState(schoolId);
  const [availableClasses, setAvailableClasses] = useState<ClassOption[]>(classes);
  const [loadingClasses, setLoadingClasses] = useState(false);
  const [classId, setClassId] = useState(initialClassId);
  const [classArmId, setClassArmId] = useState(initialArmId);
  const [inputText, setInputText] = useState('');
  const [parsedData, setParsedData] = useState<BulkStudentParseResult | null>(null);
  const [viewTab, setViewTab] = useState<'paste' | 'file'>('file');
  const [uploading, setUploading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const showSchoolSelector = isSuper || schools.length > 0;

  async function handleSchoolChange(newSchoolId: string) {
    setSelectedSchoolId(newSchoolId);
    setClassId('');
    setClassArmId('');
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

  // Load school-specific classes on mount if schoolId is provided
  useEffect(() => {
    if (selectedSchoolId) {
      apiFetch<ClassOption[]>(`classes?schoolId=${selectedSchoolId}`)
        .then((data) => setAvailableClasses(Array.isArray(data) ? data : []))
        .catch(() => setAvailableClasses([]));
    }
  }, [selectedSchoolId]);
  
  // Results summary state
  const [importResult, setImportResult] = useState<{
    createdCount: number;
    failedCount: number;
    created: Array<{
      id: string;
      firstName: string;
      lastName: string;
      email: string;
      username: string;
      admissionNumber: string | null;
      temporaryPassword?: string;
    }>;
    errors: Array<{ row: number; name: string; error: string }>;
  } | null>(null);
  const [copiedCredentials, setCopiedCredentials] = useState(false);

  const selectedClass = availableClasses.find((c) => c.id === classId);
  const arms = selectedClass?.arms ?? [];

  // Parse text whenever input changes
  function handleTextChange(text: string) {
    setInputText(text);
    if (!text.trim()) {
      setParsedData(null);
      return;
    }
    const res = parseStudentCsv(text);
    setParsedData(res);
  }

  // Handle file drop / select
  function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        setInputText(content);
        const res = parseStudentCsv(content);
        setParsedData(res);
      }
    };
    reader.readAsText(file);
  }

  function downloadCsvTemplate() {
    const blob = new Blob([CSV_TEMPLATE_CONTENT], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spip_student_roster_template.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notify('CSV Template downloaded');
  }

  function copyCredentialsReport() {
    if (!importResult?.created) return;
    const header = 'Name\tUsername\tEmail\tAdmission No\tPassword\n';
    const body = importResult.created
      .map(
        (st) =>
          `${st.firstName} ${st.lastName}\t${st.username}\t${st.email}\t${st.admissionNumber || '—'}\t${st.temporaryPassword || DEFAULT_STUDENT_PASSWORD}`,
      )
      .join('\n');
    navigator.clipboard.writeText(header + body);
    setCopiedCredentials(true);
    setTimeout(() => setCopiedCredentials(false), 3000);
    notify('Credentials copied to clipboard');
  }

  function downloadCredentialsCsv() {
    if (!importResult?.created) return;
    const headers = 'First Name,Last Name,Username,Email,Admission Number,Password\n';
    const rows = importResult.created
      .map(
        (st) =>
          `"${st.firstName}","${st.lastName}","${st.username}","${st.email}","${st.admissionNumber || ''}","${st.temporaryPassword || DEFAULT_STUDENT_PASSWORD}"`,
      )
      .join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `created_students_roster_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notify('Credentials CSV downloaded');
  }

  async function executeBulkUpload() {
    if (!classId) {
      setErrorMessage('Please select a target class first.');
      return;
    }
    if (!parsedData || parsedData.validCount === 0) {
      setErrorMessage('No valid student records to upload.');
      return;
    }

    setUploading(true);
    setErrorMessage('');

    const validRows = parsedData.rows.filter((r) => r.isValid);

    try {
      const payload = {
        classId,
        armId: classArmId || undefined,
        schoolId: selectedSchoolId || schoolId || undefined,
        students: validRows.map((r) => ({
          firstName: r.firstName,
          lastName: r.lastName,
          email: r.email || undefined,
          username: r.username || undefined,
          admissionNumber: r.admissionNumber || undefined,
          password: r.password || DEFAULT_STUDENT_PASSWORD,
          gender: r.gender || undefined,
          phone: r.phone || undefined,
          dateOfBirth: r.dateOfBirth || undefined,
        })),
      };

      const result = await apiFetch<{
        message: string;
        createdCount: number;
        failedCount: number;
        created: Array<{
          id: string;
          firstName: string;
          lastName: string;
          email: string;
          username: string;
          admissionNumber: string | null;
          temporaryPassword?: string;
        }>;
        errors: Array<{ row: number; name: string; error: string }>;
      }>('students/bulk', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setImportResult(result);
      notify(`Successfully created ${result.createdCount} student accounts!`);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof ApiError ? err.message : 'Failed to execute bulk student account creation',
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <Modal
      open
      title="Bulk Student Account Creation (CSV)"
      onClose={onClose}
      footer={
        importResult ? (
          <div className="flex w-full items-center justify-between">
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" onClick={copyCredentialsReport}>
                {copiedCredentials ? '✓ Copied' : '📋 Copy All Credentials'}
              </Button>
              <Button size="sm" variant="secondary" onClick={downloadCredentialsCsv}>
                📥 Download Logins CSV
              </Button>
            </div>
            <Button
              onClick={() => {
                onSuccess();
                onClose();
              }}
            >
              Done &amp; View Directory
            </Button>
          </div>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              onClick={() => void executeBulkUpload()}
              disabled={
                !classId ||
                !parsedData ||
                parsedData.validCount === 0 ||
                uploading
              }
              loading={uploading}
            >
              Create {parsedData?.validCount ? `${parsedData.validCount} Students` : 'Students'}
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4">
        {errorMessage && <ErrorBanner message={errorMessage} />}

        {/* RESULTS VIEW ONCE COMPLETED */}
        {importResult ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-emerald-900 dark:text-emerald-300">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-base font-black">
                    🎉 Bulk Enrollment Complete!
                  </h4>
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                    {importResult.createdCount} students successfully created and enrolled into{' '}
                    <strong>{formatClassName(selectedClass?.name || 'Class')}</strong>.
                    {importResult.failedCount > 0 && ` (${importResult.failedCount} rows failed)`}
                  </p>
                </div>
                <Badge color="emerald">
                  {importResult.createdCount} Enrolled
                </Badge>
              </div>
            </div>

            {/* Error alerts if some rows failed */}
            {importResult.errors.length > 0 && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 dark:border-rose-900 dark:bg-rose-950/40">
                <h5 className="text-xs font-bold text-rose-800 dark:text-rose-300 mb-1">
                  Failed Rows ({importResult.errors.length}):
                </h5>
                <ul className="text-xs space-y-1 text-rose-700 dark:text-rose-400 max-h-28 overflow-y-auto">
                  {importResult.errors.map((e, idx) => (
                    <li key={idx}>
                      • Row {e.row} ({e.name}): {e.error}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Credential summary table */}
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-white dark:bg-zinc-900">
              <div className="p-3 bg-zinc-50 dark:bg-zinc-800/60 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                  Student Login Credentials
                </span>
                <span className="text-xs text-zinc-500">
                  Default temporary password: <code>{DEFAULT_STUDENT_PASSWORD}</code>
                </span>
              </div>
              <div className="max-h-64 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-100 dark:bg-zinc-800 font-bold text-zinc-600 dark:text-zinc-400 sticky top-0">
                    <tr>
                      <th className="py-2 px-3">Student Name</th>
                      <th className="py-2 px-3">Username</th>
                      <th className="py-2 px-3">Email</th>
                      <th className="py-2 px-3">Admission #</th>
                      <th className="py-2 px-3">Temporary Password</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 font-medium">
                    {importResult.created.map((st) => (
                      <tr key={st.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                        <td className="py-2 px-3 font-bold text-zinc-900 dark:text-slate-100">
                          {st.firstName} {st.lastName}
                        </td>
                        <td className="py-2 px-3 font-mono text-indigo-600 dark:text-indigo-400">
                          {st.username}
                        </td>
                        <td className="py-2 px-3 text-zinc-600 dark:text-zinc-400">
                          {st.email}
                        </td>
                        <td className="py-2 px-3 text-zinc-500">
                          {st.admissionNumber || '—'}
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {st.temporaryPassword || DEFAULT_STUDENT_PASSWORD}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          /* STEP 1: CLASS SELECTION & TEMPLATE DOWNLOAD */
          <div className="space-y-4">
            <div className={`grid grid-cols-1 ${showSchoolSelector ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3`}>
              {showSchoolSelector && (
                <Select
                  label="Target School *"
                  value={selectedSchoolId}
                  onChange={(e) => void handleSchoolChange(e.target.value)}
                >
                  <option value="">-- Select Target School --</option>
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </Select>
              )}

              <Select
                label="Target Class *"
                value={classId}
                onChange={(e) => {
                  setClassId(e.target.value);
                  setClassArmId('');
                }}
                disabled={showSchoolSelector && !selectedSchoolId}
              >
                <option value="">
                  {loadingClasses
                    ? 'Loading classes...'
                    : showSchoolSelector && !selectedSchoolId
                    ? '-- Select School First --'
                    : availableClasses.length === 0
                    ? '-- No Classes in School --'
                    : '-- Select Class --'}
                </option>
                {availableClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {formatClassName(c.name)}
                  </option>
                ))}
              </Select>

              <Select
                label="Target Class Arm (Optional)"
                value={classArmId}
                onChange={(e) => setClassArmId(e.target.value)}
                disabled={!classId || arms.length === 0}
              >
                <option value="">-- All Arms / Unassigned --</option>
                {arms.map((a) => (
                  <option key={a.id} value={a.id}>
                    Arm {toTitleCase(a.name)}
                  </option>
                ))}
              </Select>
            </div>

            {/* Template Card */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/40">
              <div className="space-y-1">
                <p className="text-xs font-black uppercase tracking-wider text-indigo-900 dark:text-indigo-200">
                  📄 Official Student CSV Template
                </p>
                <p className="text-xs text-indigo-700 dark:text-indigo-300">
                  Download the formatted spreadsheet template with sample headers: <code>firstName, lastName, admissionNumber, gender...</code>
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={downloadCsvTemplate}
                className="shrink-0 font-bold"
              >
                📥 Download CSV Template
              </Button>
            </div>

            {/* FILE DROPZONE & TEXTAREA TOGGLE */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setViewTab('file')}
                    className={`rounded-lg px-3 py-1 text-xs font-extrabold transition-colors ${
                      viewTab === 'file'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    📁 Upload CSV File
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewTab('paste')}
                    className={`rounded-lg px-3 py-1 text-xs font-extrabold transition-colors ${
                      viewTab === 'paste'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    ✏️ Paste CSV Data
                  </button>
                </div>

                {parsedData && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      ✓ {parsedData.validCount} Valid
                    </span>
                    {parsedData.errorCount > 0 && (
                      <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                        ✕ {parsedData.errorCount} Errors
                      </span>
                    )}
                  </div>
                )}
              </div>

              {viewTab === 'file' ? (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-zinc-300 bg-zinc-50/50 p-6 text-center hover:border-indigo-500 hover:bg-indigo-50/20 cursor-pointer transition-all dark:border-zinc-700 dark:bg-zinc-800/30"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.txt"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 text-2xl text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300 mb-2">
                    📊
                  </div>
                  <p className="text-sm font-bold text-zinc-800 dark:text-slate-100">
                    Click to select or drag and drop your completed CSV file
                  </p>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    Supports .csv, .txt files exported from Excel, Google Sheets, or School SIS
                  </p>
                </div>
              ) : (
                <Textarea
                  placeholder={`firstName,lastName,admissionNumber,gender,email,username,password\nJohn,Doe,2026/001,Male,john.doe@school.edu.ng,johndoe,Student@2026`}
                  value={inputText}
                  onChange={(e) => handleTextChange(e.target.value)}
                  className="font-mono text-xs h-36"
                />
              )}
            </div>

            {/* LIVE PARSED PREVIEW */}
            {parsedData && parsedData.rows.length > 0 && (
              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden shadow-xs">
                <div className="p-2.5 bg-zinc-50 dark:bg-zinc-800/70 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                    Detected Roster Preview ({parsedData.rows.length} rows)
                  </span>
                  <span className="text-[11px] font-semibold text-zinc-500">
                    Pass: <code>{DEFAULT_STUDENT_PASSWORD}</code> (if blank)
                  </span>
                </div>
                <div className="max-h-48 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 sticky top-0 font-bold">
                      <tr>
                        <th className="py-1.5 px-3">#</th>
                        <th className="py-1.5 px-3">Name</th>
                        <th className="py-1.5 px-3">Admission #</th>
                        <th className="py-1.5 px-3">Gender</th>
                        <th className="py-1.5 px-3">Username / Email</th>
                        <th className="py-1.5 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                      {parsedData.rows.map((row) => (
                        <tr
                          key={row.rowNumber}
                          className={row.isValid ? 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40' : 'bg-rose-50/50 dark:bg-rose-950/20'}
                        >
                          <td className="py-1.5 px-3 text-zinc-400 font-mono">
                            {row.rowNumber}
                          </td>
                          <td className="py-1.5 px-3 font-bold text-zinc-900 dark:text-slate-100">
                            {row.firstName} {row.lastName}
                          </td>
                          <td className="py-1.5 px-3 text-zinc-500 font-mono">
                            {row.admissionNumber || '—'}
                          </td>
                          <td className="py-1.5 px-3 text-zinc-500">
                            {row.gender || '—'}
                          </td>
                          <td className="py-1.5 px-3 text-zinc-500">
                            {row.username ? (
                              <span className="font-mono text-indigo-600 dark:text-indigo-400">{row.username}</span>
                            ) : (
                              <span className="italic text-zinc-400">Auto-generate</span>
                            )}
                          </td>
                          <td className="py-1.5 px-3">
                            {row.isValid ? (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                                Ready
                              </span>
                            ) : (
                              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-700 dark:bg-rose-950 dark:text-rose-300" title={row.errors.join(', ')}>
                                {row.errors[0]}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
