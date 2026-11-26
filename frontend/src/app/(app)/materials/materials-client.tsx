'use client';

import { useCallback, useEffect, useState, useRef } from 'react';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/components/auth-provider';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingRow,
  Modal,
  Pagination,
  Select,
  Textarea,
  useToast,
} from '@/components/ui';

type MaterialType = 'DOCUMENT' | 'SPREADSHEET' | 'PRESENTATION' | 'VIDEO' | 'IMAGE' | 'OTHER';

interface LearningMaterialVersion {
  id: string;
  materialId: string;
  versionNumber: number;
  fileName: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  storagePath: string;
  previewPath: string | null;
  content: string | null;
  changeSummary: string | null;
  uploadedById: string;
  createdAt: string;
  uploadedBy?: { id: string; firstName: string; lastName: string };
}

interface LearningMaterial {
  id: string;
  schoolId: string;
  sessionId: string;
  termId: string;
  classId: string;
  armId: string | null;
  subjectId: string;
  folder: string | null;
  title: string;
  description: string | null;
  content: string | null;
  materialType: MaterialType;
  currentVersion: number;
  isPublished: boolean;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  school?: { id: string; name: string };
  class: { id: string; name: string };
  arm: { id: string; name: string } | null;
  subject: { id: string; name: string };
  session: { id: string; name: string };
  term: { id: string; name: string };
  createdBy: { id: string; firstName: string; lastName: string };
  versions?: LearningMaterialVersion[];
  _count?: {
    versions: number;
    accessLogs: number;
  };
}

interface TermOption {
  id: string;
  name: string;
  sequence?: number;
}

interface AcademicSessionOption {
  id: string;
  name: string;
  isCurrent?: boolean;
  terms: TermOption[];
}

interface ClassOption {
  id: string;
  name: string;
  schoolId?: string;
  arms: Array<{ id: string; name: string }>;
  subjects: Array<{ id: string; name: string }>;
}

interface SchoolOption {
  id: string;
  name: string;
}

export function MaterialsClient() {
  const { user } = useAuth();
  const { notify } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const versionFileInputRef = useRef<HTMLInputElement | null>(null);

  const isStaff = user?.roleCode !== 'STUDENT';
  const isSuperAdmin = user?.roleCode === 'SUPER_ADMIN';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [materials, setMaterials] = useState<LearningMaterial[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(24);

  // Folder Hierarchy Navigation State: Class -> Subject -> Subfolder
  const [selectedClassFolder, setSelectedClassFolder] = useState<string | null>(null); // classId
  const [selectedSubjectFolder, setSelectedSubjectFolder] = useState<string | null>(null); // subjectName
  const [selectedSubFolder, setSelectedSubFolder] = useState<string | null>(null); // subfolder name

  const [viewMode, setViewMode] = useState<'FOLDERS' | 'FILES'>('FOLDERS');
  // Default to TABLE view
  const [fileListViewLayout, setFileListViewLayout] = useState<'GRID' | 'TABLE'>('TABLE');

  // Filters
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>('');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedTermId, setSelectedTermId] = useState<string>('');
  const [selectedType, setSelectedType] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Context Data for Forms
  const [schoolsList, setSchoolsList] = useState<SchoolOption[]>([]);
  const [classesList, setClassesList] = useState<ClassOption[]>([]);
  const [activeSession, setActiveSession] = useState<AcademicSessionOption | null>(null);
  const [currentSessionTerms, setCurrentSessionTerms] = useState<TermOption[]>([]);

  // Modals state
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isVersionOpen, setIsVersionOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isCreateFolderOpen, setIsCreateFolderOpen] = useState(false);
  const [isEditFolderOpen, setIsEditFolderOpen] = useState(false);

  const [selectedMaterial, setSelectedMaterial] = useState<LearningMaterial | null>(null);
  const [expandedMaterialVersionsId, setExpandedMaterialVersionsId] = useState<string | null>(null);

  // Upload Form State
  const [uploadSchoolId, setUploadSchoolId] = useState('');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadFolder, setUploadFolder] = useState('General');
  const [uploadType, setUploadType] = useState<MaterialType>('DOCUMENT');
  const [uploadClassId, setUploadClassId] = useState('');
  const [uploadArmId, setUploadArmId] = useState('');
  const [uploadSubjectId, setUploadSubjectId] = useState('');
  const [uploadSessionId, setUploadSessionId] = useState('');
  const [uploadTermId, setUploadTermId] = useState('');
  const [uploadFileName, setUploadFileName] = useState('');
  const [uploadStoragePath, setUploadStoragePath] = useState('');
  const [uploadFileSize, setUploadFileSize] = useState(1048576);
  const [uploadMimeType, setUploadMimeType] = useState('application/pdf');
  const [uploadChangeSummary, setUploadChangeSummary] = useState('');
  const [uploadIsPublished, setUploadIsPublished] = useState(true);

  // Create Subfolder Form State
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderClassId, setNewFolderClassId] = useState('');
  const [newFolderSubjectId, setNewFolderSubjectId] = useState('');
  const [newFolderSessionId, setNewFolderSessionId] = useState('');
  const [newFolderTermId, setNewFolderTermId] = useState('');
  const [newFolderDescription, setNewFolderDescription] = useState('');

  // Edit Material Form State
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editFolder, setEditFolder] = useState('General');
  const [editType, setEditType] = useState<MaterialType>('DOCUMENT');
  const [editArmId, setEditArmId] = useState('');
  const [editIsPublished, setEditIsPublished] = useState(true);

  // Edit Folder State
  const [editFolderNameOld, setEditFolderNameOld] = useState('');
  const [editFolderNameNew, setEditFolderNameNew] = useState('');

  // New Version Form State
  const [versionFileName, setVersionFileName] = useState('');
  const [versionStoragePath, setVersionStoragePath] = useState('');
  const [versionFileSize, setVersionFileSize] = useState(1048576);
  const [versionMimeType, setVersionMimeType] = useState('application/pdf');
  const [versionSummary, setVersionSummary] = useState('');

  const [submitting, setSubmitting] = useState(false);

  // Reload trigger
  const [reloadTrigger, setReloadTrigger] = useState(0);

  const refreshData = useCallback(() => {
    setReloadTrigger((p) => p + 1);
  }, []);

  // Determine active school scope
  const effectiveSchoolId = isSuperAdmin ? selectedSchoolId : (user?.schoolId || '');

  // 1. Load schools list for Super Admin once
  useEffect(() => {
    async function loadSchools() {
      if (isSuperAdmin) {
        try {
          const res = await apiFetch<SchoolOption[] | { items: SchoolOption[] }>('/schools?limit=100');
          const schools = Array.isArray(res) ? res : res?.items ?? [];
          setSchoolsList(schools);
        } catch {
          // Non-fatal
        }
      }
    }
    loadSchools();
  }, [isSuperAdmin]);

  // 2. Load classes & active session strictly scoped to the active school
  useEffect(() => {
    async function loadSchoolMetadata() {
      try {
        const classUrl = `/classes?limit=100${effectiveSchoolId ? `&schoolId=${effectiveSchoolId}` : ''}`;
        const sessionUrl = `/academics/sessions/active${effectiveSchoolId ? `?schoolId=${effectiveSchoolId}` : ''}`;

        const [classesRes, activeSessionRes] = await Promise.all([
          apiFetch<ClassOption[] | { items: ClassOption[] }>(classUrl),
          apiFetch<AcademicSessionOption | null>(sessionUrl).catch(() => null),
        ]);

        const classes = Array.isArray(classesRes) ? classesRes : classesRes?.items ?? [];
        setClassesList(classes);

        if (activeSessionRes && activeSessionRes.terms) {
          setActiveSession(activeSessionRes);
          setCurrentSessionTerms(activeSessionRes.terms || []);
        } else {
          // Fallback to query first active session if active endpoint returns null
          try {
            const fallbackRes = await apiFetch<AcademicSessionOption[] | { items: AcademicSessionOption[] }>(
              `/academics/sessions?limit=1&activeOnly=true${effectiveSchoolId ? `&schoolId=${effectiveSchoolId}` : ''}`
            );
            const sess = Array.isArray(fallbackRes) ? fallbackRes[0] : fallbackRes?.items?.[0];
            if (sess) {
              setActiveSession(sess);
              setCurrentSessionTerms(sess.terms || []);
            } else {
              setActiveSession(null);
              setCurrentSessionTerms([]);
            }
          } catch {
            setActiveSession(null);
            setCurrentSessionTerms([]);
          }
        }
      } catch {
        // Non-fatal
      }
    }

    loadSchoolMetadata();
  }, [effectiveSchoolId]);

  // 3. Main materials fetch filtered by School, Class, Term, Type, and Search
  useEffect(() => {
    let ignore = false;
    async function fetchMaterials() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(limit),
        });

        if (effectiveSchoolId) {
          params.set('schoolId', effectiveSchoolId);
        }
        if (selectedClassId) {
          params.set('classId', selectedClassId);
        }
        if (selectedTermId) {
          params.set('termId', selectedTermId);
        }
        if (selectedType && selectedType !== 'ALL') {
          params.set('materialType', selectedType);
        }
        if (searchQuery.trim()) {
          params.set('search', searchQuery.trim());
        }

        const res = await apiFetch<{
          items: LearningMaterial[];
          pagination: { total: number };
        }>(`/materials?${params.toString()}`);

        if (!ignore && res) {
          setMaterials(res.items || []);
          setTotal(res.pagination?.total || 0);
        }
      } catch (err) {
        if (!ignore) {
          const msg = err instanceof ApiError ? err.message : 'Failed to load materials.';
          setError(msg);
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    fetchMaterials();

    return () => {
      ignore = true;
    };
  }, [page, limit, effectiveSchoolId, selectedClassId, selectedTermId, selectedType, searchQuery, reloadTrigger]);

  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadFileName(file.name);
    setUploadFileSize(file.size);
    setUploadMimeType(file.type || 'application/octet-stream');

    if (!uploadTitle) {
      const nameWithoutExt = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
      setUploadTitle(nameWithoutExt);
    }

    // Auto-detect material type from extension
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext === 'pdf' || ext === 'doc' || ext === 'docx' || ext === 'txt' || ext === 'epub') {
      setUploadType('DOCUMENT');
    } else if (ext === 'ppt' || ext === 'pptx') {
      setUploadType('PRESENTATION');
    } else if (ext === 'xls' || ext === 'xlsx' || ext === 'csv') {
      setUploadType('SPREADSHEET');
    } else if (ext === 'mp4' || ext === 'mov' || ext === 'avi' || ext === 'webm') {
      setUploadType('VIDEO');
    } else if (ext === 'jpg' || ext === 'jpeg' || ext === 'png' || ext === 'webp' || ext === 'svg') {
      setUploadType('IMAGE');
    } else {
      setUploadType('OTHER');
    }

    const blobUrl = URL.createObjectURL(file);
    setUploadStoragePath(blobUrl);
    notify(`Selected file: ${file.name} (${formatBytes(file.size)})`, 'success');
  }

  function handleVersionFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setVersionFileName(file.name);
    setVersionFileSize(file.size);
    setVersionMimeType(file.type || 'application/octet-stream');

    const blobUrl = URL.createObjectURL(file);
    setVersionStoragePath(blobUrl);
    notify(`Selected new version file: ${file.name} (${formatBytes(file.size)})`, 'success');
  }

  async function handleDownload(mat: LearningMaterial, targetVersion?: LearningMaterialVersion) {
    try {
      await apiFetch(`/materials/${mat.id}/access`, {
        method: 'POST',
        body: JSON.stringify({ action: 'DOWNLOAD' }),
      });
      notify('Starting download...', 'info');

      const version = targetVersion || mat.versions?.[0];
      const targetUrl = version?.storagePath || '#';
      const fileName = version?.fileName || `${mat.title.toLowerCase().replace(/\s+/g, '-')}.pdf`;

      if (targetUrl.startsWith('blob:') || targetUrl.startsWith('data:')) {
        const link = document.createElement('a');
        link.href = targetUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else if (targetUrl.startsWith('http') || targetUrl.startsWith('/')) {
        const link = document.createElement('a');
        link.href = targetUrl;
        link.download = fileName;
        link.target = '_blank';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        const bodyText = mat.content || version?.content || mat.description || 'SPIP Learning Resource File';
        const content = `====================================================\nSPIP ACADEMIC RESOURCE: ${mat.title}\n====================================================\nClass: ${mat.class?.name || 'All'}\nSubject: ${mat.subject?.name || 'General'}\nTerm: ${mat.term?.name || 'First Term'}\nFolder: ${mat.folder || 'General'}\nVersion: v${version?.versionNumber || mat.currentVersion}\nAuthor: ${version?.uploadedBy ? `${version.uploadedBy.firstName} ${version.uploadedBy.lastName}` : 'Teacher'}\nDate: ${new Date(mat.updatedAt).toLocaleDateString()}\n\n----------------------------------------------------\nDESCRIPTION & LEARNING OBJECTIVES:\n----------------------------------------------------\n${mat.description || 'No description provided.'}\n\n----------------------------------------------------\nDOCUMENT CONTENT & SYLLABUS NOTES:\n----------------------------------------------------\n${bodyText}\n\n====================================================\nDownloaded from SPIP Academic Management Portal.\n====================================================`;
        const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${mat.title.toLowerCase().replace(/\s+/g, '-')}-notes.txt`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }
      notify(`File "${fileName}" downloaded successfully!`, 'success');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to download file.';
      notify(msg, 'error');
    }
  }

  async function handleUploadMaterial(e: React.FormEvent) {
    e.preventDefault();
    if (!uploadClassId || !uploadSubjectId || !uploadSessionId || !uploadTermId || !uploadTitle) {
      notify('Please fill all required fields.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch('/materials', {
        method: 'POST',
        body: JSON.stringify({
          schoolId: uploadSchoolId || effectiveSchoolId || undefined,
          title: uploadTitle.trim(),
          description: uploadDescription.trim() || undefined,
          folder: uploadFolder.trim() || 'General',
          materialType: uploadType,
          classId: uploadClassId,
          armId: uploadArmId || undefined,
          subjectId: uploadSubjectId,
          sessionId: uploadSessionId,
          termId: uploadTermId,
          isPublished: uploadIsPublished,
          fileName: uploadFileName.trim() || `${uploadTitle.toLowerCase().replace(/\s+/g, '-')}.pdf`,
          originalName: uploadFileName.trim() || `${uploadTitle}.pdf`,
          mimeType: uploadMimeType,
          fileSize: uploadFileSize,
          storagePath: uploadStoragePath.trim() || `/uploads/materials/${uploadTitle.toLowerCase().replace(/\s+/g, '-')}.pdf`,
          changeSummary: uploadChangeSummary.trim() || 'Initial file upload',
        }),
      });

      notify('Learning material uploaded successfully!', 'success');
      setIsUploadOpen(false);
      resetUploadForm();
      refreshData();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to upload material.';
      notify(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateSubfolder(e: React.FormEvent) {
    e.preventDefault();
    if (!newFolderName.trim() || !newFolderClassId || !newFolderSubjectId || !newFolderSessionId || !newFolderTermId) {
      notify('Please specify folder name, class, subject, session, and term.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch('/materials', {
        method: 'POST',
        body: JSON.stringify({
          schoolId: effectiveSchoolId || undefined,
          title: `${newFolderName.trim()} - Folder Index`,
          description: newFolderDescription.trim() || `Subfolder directory for ${newFolderName.trim()}`,
          content: `Folder initialized for: ${newFolderName.trim()}.\n${newFolderDescription.trim() || 'Upload courseware and learning documents to this folder.'}`,
          folder: newFolderName.trim(),
          materialType: 'DOCUMENT',
          classId: newFolderClassId,
          subjectId: newFolderSubjectId,
          sessionId: newFolderSessionId,
          termId: newFolderTermId,
          isPublished: true,
          fileName: `${newFolderName.toLowerCase().replace(/\s+/g, '-')}-index.txt`,
          originalName: `${newFolderName}-index.txt`,
          mimeType: 'text/plain',
          fileSize: 1024,
          storagePath: `/folders/${newFolderName.toLowerCase().replace(/\s+/g, '-')}/index.txt`,
          changeSummary: 'Created new subfolder directory',
        }),
      });

      notify(`Subfolder "${newFolderName.trim()}" created successfully!`, 'success');
      setIsCreateFolderOpen(false);
      setNewFolderName('');
      setNewFolderDescription('');
      refreshData();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to create subfolder.';
      notify(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  function handleOpenEditMaterial(mat: LearningMaterial) {
    setSelectedMaterial(mat);
    setEditTitle(mat.title);
    setEditDescription(mat.description || '');
    setEditFolder(mat.folder || 'General');
    setEditType(mat.materialType);
    setEditArmId(mat.armId || '');
    setEditIsPublished(mat.isPublished);
    setIsEditOpen(true);
  }

  async function handleUpdateMaterial(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMaterial) return;

    setSubmitting(true);
    try {
      await apiFetch(`/materials/${selectedMaterial.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editTitle.trim(),
          description: editDescription.trim() || undefined,
          folder: editFolder.trim() || 'General',
          materialType: editType,
          armId: editArmId || undefined,
          isPublished: editIsPublished,
        }),
      });

      notify('Material updated successfully!', 'success');
      setIsEditOpen(false);
      refreshData();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to update material.';
      notify(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRenameFolder(e: React.FormEvent) {
    e.preventDefault();
    if (!editFolderNameNew.trim() || editFolderNameNew === editFolderNameOld) {
      setIsEditFolderOpen(false);
      return;
    }

    setSubmitting(true);
    try {
      const targetMaterials = materials.filter(
        (m) =>
          (!selectedClassFolder || m.classId === selectedClassFolder) &&
          (!selectedSubjectFolder || m.subject?.name === selectedSubjectFolder) &&
          (m.folder || 'General') === editFolderNameOld
      );

      await Promise.all(
        targetMaterials.map((m) =>
          apiFetch(`/materials/${m.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ folder: editFolderNameNew.trim() }),
          })
        )
      );

      notify(`Renamed folder to "${editFolderNameNew.trim()}" across ${targetMaterials.length} file(s).`, 'success');
      if (selectedSubFolder === editFolderNameOld) {
        setSelectedSubFolder(editFolderNameNew.trim());
      }
      setIsEditFolderOpen(false);
      refreshData();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to rename folder.';
      notify(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUploadVersion(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMaterial) return;

    setSubmitting(true);
    try {
      const nextVer = selectedMaterial.currentVersion + 1;
      const fName = versionFileName.trim() || `${selectedMaterial.title.toLowerCase().replace(/\s+/g, '-')}-v${nextVer}.pdf`;
      const sPath = versionStoragePath.trim() || selectedMaterial.versions?.[0]?.storagePath || `/uploads/materials/${fName}`;

      await apiFetch(`/materials/${selectedMaterial.id}/versions`, {
        method: 'POST',
        body: JSON.stringify({
          fileName: fName,
          originalName: fName,
          mimeType: versionMimeType,
          fileSize: versionFileSize,
          storagePath: sPath,
          changeSummary: versionSummary.trim() || `Updated to version ${nextVer}`,
        }),
      });

      notify(`Version ${nextVer} published successfully!`, 'success');
      setIsVersionOpen(false);
      setVersionFileName('');
      setVersionStoragePath('');
      setVersionSummary('');
      refreshData();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to upload new version.';
      notify(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteMaterial(mat: LearningMaterial) {
    if (!confirm(`Are you sure you want to delete "${mat.title}"? This cannot be undone.`)) {
      return;
    }

    try {
      await apiFetch(`/materials/${mat.id}`, { method: 'DELETE' });
      notify('Material deleted successfully.', 'success');
      refreshData();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to delete material.';
      notify(msg, 'error');
    }
  }

  function handleOpenAddFileToCurrentLocation() {
    resetUploadForm();

    if (effectiveSchoolId) {
      setUploadSchoolId(effectiveSchoolId);
    }

    if (selectedClassFolder) {
      setUploadClassId(selectedClassFolder);
    } else if (classesList.length > 0) {
      setUploadClassId(classesList[0].id);
    }

    if (selectedSubjectFolder) {
      const cls = classesList.find((c) => c.id === (selectedClassFolder || classesList[0]?.id));
      const sub = cls?.subjects.find((s) => s.name === selectedSubjectFolder);
      if (sub) setUploadSubjectId(sub.id);
    }

    if (selectedSubFolder) {
      setUploadFolder(selectedSubFolder);
    }

    if (activeSession) {
      setUploadSessionId(activeSession.id);
      if (selectedTermId) {
        setUploadTermId(selectedTermId);
      } else if (activeSession.terms?.length > 0) {
        setUploadTermId(activeSession.terms[0].id);
      }
    }

    setIsUploadOpen(true);
  }

  function handleOpenCreateSubfolderModal() {
    setNewFolderName('');
    setNewFolderDescription('');
    setNewFolderClassId(selectedClassFolder || classesList[0]?.id || '');

    if (selectedSubjectFolder) {
      const cls = classesList.find((c) => c.id === (selectedClassFolder || classesList[0]?.id));
      const sub = cls?.subjects.find((s) => s.name === selectedSubjectFolder);
      if (sub) setNewFolderSubjectId(sub.id);
    } else {
      const cls = classesList[0];
      if (cls?.subjects.length) setNewFolderSubjectId(cls.subjects[0].id);
    }

    if (activeSession) {
      setNewFolderSessionId(activeSession.id);
      if (selectedTermId) {
        setNewFolderTermId(selectedTermId);
      } else if (activeSession.terms?.length > 0) {
        setNewFolderTermId(activeSession.terms[0].id);
      }
    }

    setIsCreateFolderOpen(true);
  }

  function resetUploadForm() {
    setUploadTitle('');
    setUploadDescription('');
    setUploadFolder('General');
    setUploadType('DOCUMENT');
    setUploadFileName('');
    setUploadStoragePath('');
    setUploadFileSize(1048576);
    setUploadMimeType('application/pdf');
    setUploadChangeSummary('');
    setUploadIsPublished(true);
  }

  const selectedClassData = classesList.find((c) => c.id === uploadClassId);

  // -------------------------------------------------------------
  // FOLDER HIERARCHY AGGREGATION
  // -------------------------------------------------------------
  // 1. Group by Class
  const classFolders = classesList.map((cls) => {
    const classMats = materials.filter((m) => m.classId === cls.id);
    return {
      id: cls.id,
      name: cls.name,
      materialsCount: classMats.length,
      subjectsCount: cls.subjects.length,
    };
  });

  // 2. Filter materials for current class
  const classFilteredMaterials = selectedClassFolder
    ? materials.filter((m) => m.classId === selectedClassFolder)
    : materials;

  // 3. Group by Subject within active class
  const activeClassObj = classesList.find((c) => c.id === selectedClassFolder);
  const subjectFolders = (activeClassObj?.subjects || []).map((sub) => {
    const subMats = classFilteredMaterials.filter((m) => m.subjectId === sub.id || m.subject?.name === sub.name);
    const distinctSubfolders = Array.from(new Set(subMats.map((m) => m.folder || 'General')));
    return {
      id: sub.id,
      name: sub.name,
      count: subMats.length,
      subfolderCount: distinctSubfolders.length,
      materials: subMats,
    };
  });

  // 4. Group by Subfolder (e.g. Powerpoint, Logdraft, Lesson Plan, General) within active subject
  const subjectFilteredMaterials = selectedSubjectFolder
    ? classFilteredMaterials.filter((m) => (m.subject?.name || 'General') === selectedSubjectFolder)
    : classFilteredMaterials;

  const subfolderMap = subjectFilteredMaterials.reduce<
    Record<
      string,
      {
        folderName: string;
        count: number;
        totalBytes: number;
        latestDate: string;
        materials: LearningMaterial[];
      }
    >
  >((acc, mat) => {
    const fName = mat.folder || 'General';
    if (!acc[fName]) {
      acc[fName] = {
        folderName: fName,
        count: 0,
        totalBytes: 0,
        latestDate: mat.updatedAt,
        materials: [],
      };
    }
    acc[fName].count += 1;
    acc[fName].totalBytes += mat.versions?.[0]?.fileSize || 1048576;
    if (new Date(mat.updatedAt) > new Date(acc[fName].latestDate)) {
      acc[fName].latestDate = mat.updatedAt;
    }
    acc[fName].materials.push(mat);
    return acc;
  }, {});

  // 5. Currently displayed materials list (filtered by Class > Subject > Subfolder)
  const displayedMaterials = subjectFilteredMaterials.filter((m) => {
    if (!selectedSubFolder) return true;
    return (m.folder || 'General') === selectedSubFolder;
  });

  const totalPages = Math.ceil(total / limit) || 1;

  function getTypeBadgeColor(type: MaterialType): 'primary' | 'sky' | 'amber' | 'purple' | 'green' | 'gray' {
    switch (type) {
      case 'DOCUMENT':
        return 'primary';
      case 'SPREADSHEET':
        return 'green';
      case 'PRESENTATION':
        return 'amber';
      case 'VIDEO':
        return 'purple';
      case 'IMAGE':
        return 'sky';
      case 'OTHER':
      default:
        return 'gray';
    }
  }

  function getTypeIcon(type: MaterialType) {
    switch (type) {
      case 'DOCUMENT':
        return '📄';
      case 'PRESENTATION':
        return '📊';
      case 'SPREADSHEET':
        return '📈';
      case 'VIDEO':
        return '🎥';
      case 'IMAGE':
        return '🖼️';
      case 'OTHER':
      default:
        return '📁';
    }
  }

  function getFolderIcon(name: string) {
    const lower = name.toLowerCase();
    if (lower.includes('powerpoint') || lower.includes('slide') || lower.includes('presentation')) return '📊';
    if (lower.includes('logdraft') || lower.includes('draft') || lower.includes('log')) return '📝';
    if (lower.includes('lesson') || lower.includes('plan')) return '📋';
    if (lower.includes('assignment') || lower.includes('homework') || lower.includes('test')) return '📑';
    if (lower.includes('syllabus') || lower.includes('curriculum')) return '📚';
    if (lower.includes('lab') || lower.includes('practical')) return '🔬';
    return '📁';
  }

  function formatBytes(bytes: number) {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

  return (
    <div className="space-y-6">
      {/* Top Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-zinc-900 via-indigo-950 to-slate-900 p-6 sm:p-8 text-white shadow-xl">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-indigo-200 backdrop-blur-md border border-white/15 mb-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              SPIP COURSEWARE &amp; REPOSITORY
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Courseware &amp; Learning Materials
            </h1>
            <p className="text-xs sm:text-sm font-medium text-slate-300 mt-1 max-w-2xl leading-relaxed">
              {isStaff
                ? 'Create subfolders (e.g. PowerPoint Slides, Logdraft, Lesson Plans), organize materials by class and term, and download courseware files.'
                : 'Browse class and subject folders, access term lecture materials, and download notes directly.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isStaff && (
              <>
                <button
                  onClick={handleOpenCreateSubfolderModal}
                  className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 text-white backdrop-blur-md border border-white/20 px-4 py-2.5 text-xs font-extrabold transition-all hover:scale-[1.02] active:scale-[0.98] shadow-sm"
                >
                  <span>📁</span>
                  <span>+ New Subfolder</span>
                </button>
                <button
                  onClick={handleOpenAddFileToCurrentLocation}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-xs font-black shadow-lg shadow-indigo-600/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
                >
                  <span>➕</span>
                  <span>Upload Material</span>
                </button>
              </>
            )}
            <button
              onClick={refreshData}
              className="inline-flex items-center gap-2 rounded-xl bg-zinc-800/80 hover:bg-zinc-700 text-white border border-zinc-700 px-3.5 py-2.5 text-xs font-bold transition-all shadow-sm"
            >
              <svg className="w-4 h-4 text-indigo-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              Refresh
            </button>
          </div>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      {/* Hierarchical Interactive Breadcrumb Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3.5 bg-zinc-100 dark:bg-zinc-800/80 rounded-2xl border border-zinc-200 dark:border-zinc-700 text-xs">
        <div className="flex items-center gap-2 flex-wrap font-bold">
          {/* Level 0: All Classes */}
          <button
            onClick={() => {
              setSelectedClassFolder(null);
              setSelectedSubjectFolder(null);
              setSelectedSubFolder(null);
              setViewMode('FOLDERS');
            }}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-xl transition-all ${
              !selectedClassFolder && viewMode === 'FOLDERS'
                ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs border border-zinc-200 dark:border-zinc-700 font-extrabold'
                : 'text-zinc-600 dark:text-slate-400 hover:text-zinc-900'
            }`}
          >
            <span>🏫</span>
            <span>All Classes</span>
          </button>

          {/* Level 1: Selected Class */}
          {selectedClassFolder && (
            <>
              <span className="text-zinc-400 font-black">/</span>
              <button
                onClick={() => {
                  setSelectedSubjectFolder(null);
                  setSelectedSubFolder(null);
                  setViewMode('FOLDERS');
                }}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-xl transition-all ${
                  !selectedSubjectFolder
                    ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs border border-zinc-200 dark:border-zinc-700 font-extrabold'
                    : 'text-zinc-600 dark:text-slate-400 hover:text-zinc-900'
                }`}
              >
                <span>🎓</span>
                <span>{classesList.find((c) => c.id === selectedClassFolder)?.name || 'Selected Class'}</span>
              </button>
            </>
          )}

          {/* Level 2: Selected Subject */}
          {selectedSubjectFolder && (
            <>
              <span className="text-zinc-400 font-black">/</span>
              <button
                onClick={() => {
                  setSelectedSubFolder(null);
                  setViewMode('FOLDERS');
                }}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-xl transition-all ${
                  !selectedSubFolder
                    ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs border border-zinc-200 dark:border-zinc-700 font-extrabold'
                    : 'text-zinc-600 dark:text-slate-400 hover:text-zinc-900'
                }`}
              >
                <span>📂</span>
                <span>{selectedSubjectFolder}</span>
              </button>
            </>
          )}

          {/* Level 3: Selected Subfolder */}
          {selectedSubFolder && (
            <>
              <span className="text-zinc-400 font-black">/</span>
              <span className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-black border border-indigo-200 dark:border-indigo-900 flex items-center gap-1.5 shadow-xs">
                <span>{getFolderIcon(selectedSubFolder)}</span>
                <span>{selectedSubFolder}</span>
              </span>
            </>
          )}
        </div>

        {/* View Mode & Actions */}
        <div className="flex items-center gap-2">
          {isStaff && (
            <button
              onClick={handleOpenCreateSubfolderModal}
              className="px-3 py-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:border-indigo-500 rounded-xl text-xs font-bold text-zinc-800 dark:text-slate-200 shadow-xs flex items-center gap-1"
            >
              <span>📁</span> + Add Subfolder
            </button>
          )}

          <div className="flex items-center gap-1 bg-zinc-200 dark:bg-zinc-900 p-1 rounded-xl">
            <button
              onClick={() => setViewMode('FOLDERS')}
              className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${
                viewMode === 'FOLDERS'
                  ? 'bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-zinc-600 dark:text-slate-400'
              }`}
            >
              📁 Folder Tree
            </button>
            <button
              onClick={() => {
                setViewMode('FILES');
              }}
              className={`px-3 py-1 text-xs font-bold rounded-lg transition-all ${
                viewMode === 'FILES'
                  ? 'bg-white dark:bg-zinc-800 text-indigo-600 dark:text-indigo-400 shadow-xs'
                  : 'text-zinc-600 dark:text-slate-400'
              }`}
            >
              📄 Flat Files List
            </button>
          </div>
        </div>
      </div>

      {/* School, Class, Term, Format & Search Filter Bar */}
      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 text-xs">
          {/* School Filter (for Super Admins) */}
          {isSuperAdmin && (
            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1">
                School Scope
              </label>
              <Select
                value={selectedSchoolId}
                onChange={(e) => {
                  setSelectedSchoolId(e.target.value);
                  setSelectedClassId('');
                  setSelectedClassFolder(null);
                  setSelectedSubjectFolder(null);
                  setSelectedSubFolder(null);
                  setPage(1);
                }}
              >
                <option value="">All Registered Schools</option>
                {schoolsList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1">
              Class Scope
            </label>
            <Select
              value={selectedClassId}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                if (e.target.value) setSelectedClassFolder(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Classes in School</option>
              {classesList.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1">
              Academic Term {activeSession ? `(${activeSession.name})` : ''}
            </label>
            <Select
              value={selectedTermId}
              onChange={(e) => {
                setSelectedTermId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Terms in Current Session</option>
              {currentSessionTerms.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1">
              File Format
            </label>
            <Select
              value={selectedType}
              onChange={(e) => {
                setSelectedType(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All File Formats</option>
              <option value="DOCUMENT">📄 Documents &amp; Word</option>
              <option value="PRESENTATION">📊 Presentation Slides</option>
              <option value="SPREADSHEET">📈 Spreadsheets &amp; Data</option>
              <option value="VIDEO">🎥 Video Lessons</option>
              <option value="IMAGE">🖼️ Diagrams &amp; Images</option>
              <option value="OTHER">📁 Other Attachments</option>
            </Select>
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1">
              Search Resources
            </label>
            <Input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search by title, topic..."
            />
          </div>
        </div>
      </Card>

      {/* Main Content Area */}
      {loading ? (
        <Card className="p-8 space-y-3">
          <LoadingRow />
          <LoadingRow />
        </Card>
      ) : (
        <div className="space-y-6">
          {/* LEVEL 0: Classes Directory View */}
          {viewMode === 'FOLDERS' && !selectedClassFolder && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-zinc-500 dark:text-slate-400">
                  Class Folders ({classFolders.length} Classes)
                </h3>
                <span className="text-xs text-zinc-500">
                  Select a class to access subject courseware and nested subfolders.
                </span>
              </div>

              {classFolders.length === 0 ? (
                <EmptyState
                  title="No Classes Configured"
                  description="No classes found for this school scope."
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {classFolders.map((cls) => (
                    <div
                      key={cls.id}
                      onClick={() => {
                        setSelectedClassFolder(cls.id);
                        setSelectedSubjectFolder(null);
                        setSelectedSubFolder(null);
                      }}
                      className="cursor-pointer group rounded-2xl border-2 border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs hover:border-indigo-500 dark:hover:border-indigo-500 hover:shadow-md transition-all hover:scale-[1.02]"
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/70 text-2xl group-hover:scale-110 transition-transform">
                          🏫
                        </div>
                        <span className="text-[11px] font-black px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 text-indigo-700 dark:text-indigo-300">
                          {cls.materialsCount} file{cls.materialsCount === 1 ? '' : 's'}
                        </span>
                      </div>

                      <h4 className="text-sm font-black text-zinc-950 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                        {cls.name}
                      </h4>
                      <p className="text-[11px] text-zinc-500 dark:text-slate-400 mt-1">
                        {cls.subjectsCount} Subjects &bull; Click to open
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* LEVEL 1: Subjects Directory within Selected Class */}
          {viewMode === 'FOLDERS' && selectedClassFolder && !selectedSubjectFolder && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-zinc-50 dark:bg-zinc-800/80 rounded-2xl border border-zinc-200 dark:border-zinc-700">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center text-xl">
                    🎓
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-zinc-950 dark:text-slate-100">
                      {classesList.find((c) => c.id === selectedClassFolder)?.name} - Subject Folders
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-slate-400">
                      Select a subject to view custom subfolders (PowerPoint, Logdraft, Lesson Plans).
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelectedClassFolder(null)}
                  >
                    &larr; Back to Classes
                  </Button>
                  {isStaff && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleOpenAddFileToCurrentLocation}
                    >
                      + Upload to Class
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {subjectFolders.map((sub) => (
                  <div
                    key={sub.id}
                    onClick={() => {
                      setSelectedSubjectFolder(sub.name);
                      setSelectedSubFolder(null);
                    }}
                    className="cursor-pointer group rounded-2xl border-2 border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs hover:border-indigo-500 dark:hover:border-indigo-500 hover:shadow-md transition-all hover:scale-[1.02]"
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/70 text-2xl group-hover:scale-110 transition-transform">
                        📂
                      </div>
                      <span className="text-[11px] font-black px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                        {sub.count} file{sub.count === 1 ? '' : 's'}
                      </span>
                    </div>

                    <h4 className="text-sm font-black text-zinc-950 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                      {sub.name}
                    </h4>
                    <p className="text-[11px] text-zinc-500 dark:text-slate-400 mt-1">
                      {sub.subfolderCount} subfolder{sub.subfolderCount === 1 ? '' : 's'} available
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* LEVEL 2: Subfolders Grid (e.g. PowerPoint, Logdraft, Lesson Plan) within Selected Subject */}
          {viewMode === 'FOLDERS' && selectedSubjectFolder && !selectedSubFolder && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-indigo-50/70 dark:bg-indigo-950/40 rounded-2xl border border-indigo-200 dark:border-indigo-900/60">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center text-xl">
                    📚
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-indigo-950 dark:text-indigo-100">
                      {selectedSubjectFolder} &bull; Subfolder Directories
                    </h3>
                    <p className="text-xs text-indigo-700 dark:text-indigo-300">
                      Select or create subfolders for PowerPoint slides, logdrafts, lesson plans, and assignments.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelectedSubjectFolder(null)}
                  >
                    &larr; Back to Subjects
                  </Button>
                  {isStaff && (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleOpenCreateSubfolderModal}
                      >
                        + New Subfolder
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={handleOpenAddFileToCurrentLocation}
                      >
                        + Upload File
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {/* Subfolders Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {Object.values(subfolderMap).map((sf) => (
                  <div
                    key={sf.folderName}
                    className="group rounded-2xl border-2 border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs hover:border-indigo-500 dark:hover:border-indigo-500 hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div
                      onClick={() => setSelectedSubFolder(sf.folderName)}
                      className="cursor-pointer space-y-3"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/70 text-2xl group-hover:scale-110 transition-transform">
                          {getFolderIcon(sf.folderName)}
                        </div>
                        <span className="text-[11px] font-black px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 text-indigo-700 dark:text-indigo-300">
                          {sf.count} file{sf.count === 1 ? '' : 's'}
                        </span>
                      </div>

                      <div>
                        <h4 className="text-sm font-black text-zinc-950 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate">
                          {sf.folderName}
                        </h4>
                        <p className="text-[11px] text-zinc-500 dark:text-slate-400 mt-0.5">
                          Total Size: {formatBytes(sf.totalBytes)}
                        </p>
                      </div>
                    </div>

                    <div className="pt-3 mt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-1 text-xs">
                      <button
                        onClick={() => setSelectedSubFolder(sf.folderName)}
                        className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                      >
                        <span>Open Files ({sf.count})</span>
                        <span>&rarr;</span>
                      </button>

                      {isStaff && (
                        <div className="flex items-center gap-1">
                          <button
                            title="Add file to this subfolder"
                            onClick={() => {
                              setSelectedSubFolder(sf.folderName);
                              handleOpenAddFileToCurrentLocation();
                            }}
                            className="px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 font-extrabold text-[11px]"
                          >
                            + Add
                          </button>
                          <button
                            title="Rename folder"
                            onClick={() => {
                              setEditFolderNameOld(sf.folderName);
                              setEditFolderNameNew(sf.folderName);
                              setIsEditFolderOpen(true);
                            }}
                            className="px-2 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 text-zinc-700 dark:text-slate-300 font-bold text-[11px]"
                          >
                            ✏️
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* LEVEL 3 or Flat View: Files Table / Grid */}
          {(viewMode === 'FILES' || selectedSubFolder) && (
            <div className="space-y-4">
              {/* Folder Location Header */}
              {selectedSubFolder && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-700 shadow-xs">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center text-xl">
                      {getFolderIcon(selectedSubFolder)}
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-zinc-950 dark:text-slate-100">
                        {selectedSubFolder}
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-slate-400">
                        {displayedMaterials.length} resource{displayedMaterials.length === 1 ? '' : 's'} inside this folder.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setSelectedSubFolder(null)}
                    >
                      &larr; Back to Subfolders
                    </Button>
                    {isStaff && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={handleOpenAddFileToCurrentLocation}
                      >
                        + Add File to this Folder
                      </Button>
                    )}
                    <button
                      onClick={() => setFileListViewLayout((prev) => (prev === 'TABLE' ? 'GRID' : 'TABLE'))}
                      className="px-3 py-1.5 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg text-xs font-bold text-zinc-700 dark:text-slate-200"
                    >
                      {fileListViewLayout === 'TABLE' ? '🔲 Grid View' : '📋 Table View'}
                    </button>
                  </div>
                </div>
              )}

              {displayedMaterials.length === 0 ? (
                <EmptyState
                  title="No Files Found"
                  description="There are currently no learning resources matching your filter criteria."
                  action={
                    isStaff ? (
                      <Button variant="primary" onClick={handleOpenAddFileToCurrentLocation}>
                        Upload First File
                      </Button>
                    ) : undefined
                  }
                />
              ) : fileListViewLayout === 'TABLE' ? (
                /* Tabular List View (Default View) */
                <Card className="overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-zinc-50 dark:bg-zinc-800/80 border-b border-zinc-200 dark:border-zinc-700 text-[11px] font-black uppercase text-zinc-600 dark:text-slate-300">
                        <tr>
                          <th className="p-3.5">Type &amp; Title</th>
                          <th className="p-3.5">Folder</th>
                          <th className="p-3.5">Subject</th>
                          <th className="p-3.5">Class</th>
                          <th className="p-3.5">Term</th>
                          <th className="p-3.5">Size</th>
                          <th className="p-3.5">Date</th>
                          <th className="p-3.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                        {displayedMaterials.map((mat) => {
                          const latestVersion = mat.versions?.[0];
                          return (
                            <tr key={mat.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/50 transition-colors">
                              <td className="p-3.5">
                                <div className="flex items-center gap-2.5">
                                  <span className="text-xl">{getTypeIcon(mat.materialType)}</span>
                                  <div>
                                    <div className="font-extrabold text-zinc-900 dark:text-slate-100">
                                      {mat.title}
                                    </div>
                                    <div className="text-[11px] text-zinc-500 line-clamp-1">
                                      {latestVersion?.fileName || 'Document'}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="p-3.5">
                                <span className="font-bold px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-slate-300">
                                  {getFolderIcon(mat.folder || '')} {mat.folder || 'General'}
                                </span>
                              </td>
                              <td className="p-3.5 font-bold text-zinc-800 dark:text-slate-200">
                                {mat.subject?.name}
                              </td>
                              <td className="p-3.5 text-zinc-600 dark:text-slate-400 font-semibold">
                                {mat.class?.name} {mat.arm ? `(${mat.arm.name})` : ''}
                              </td>
                              <td className="p-3.5">
                                <span className="font-black px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 text-[11px]">
                                  {mat.term?.name || 'First Term'}
                                </span>
                              </td>
                              <td className="p-3.5 text-zinc-600 dark:text-slate-400">
                                {latestVersion ? formatBytes(latestVersion.fileSize) : '—'}
                              </td>
                              <td className="p-3.5 text-zinc-500 text-[11px]">
                                {new Date(mat.updatedAt).toLocaleDateString()}
                              </td>
                              <td className="p-3.5 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    onClick={() => handleDownload(mat)}
                                  >
                                    ⬇️ Download
                                  </Button>
                                  {isStaff && (
                                    <>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => handleOpenEditMaterial(mat)}
                                      >
                                        ✏️
                                      </Button>
                                      <Button
                                        variant="danger"
                                        size="sm"
                                        onClick={() => handleDeleteMaterial(mat)}
                                      >
                                        🗑️
                                      </Button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </Card>
              ) : (
                /* Card Grid View (Optional on User Choice) */
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {displayedMaterials.map((mat) => {
                    const latestVersion = mat.versions?.[0];
                    const isExpanded = expandedMaterialVersionsId === mat.id;

                    return (
                      <Card
                        key={mat.id}
                        className="flex flex-col justify-between p-4 hover:border-zinc-300 dark:hover:border-zinc-700 transition-all shadow-xs"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-xl">{getTypeIcon(mat.materialType)}</span>
                              <Badge color={getTypeBadgeColor(mat.materialType)}>
                                {mat.materialType}
                              </Badge>
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-slate-300">
                                {getFolderIcon(mat.folder || '')} {mat.folder || 'General'}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300">
                                {mat.term?.name || 'First Term'}
                              </span>
                              {isStaff && (
                                <Badge color={mat.isPublished ? 'green' : 'amber'}>
                                  {mat.isPublished ? 'Published' : 'Draft'}
                                </Badge>
                              )}
                            </div>
                          </div>

                          <div>
                            <h3 className="text-sm font-black text-zinc-950 dark:text-slate-100 line-clamp-2">
                              {mat.title}
                            </h3>
                            {mat.description && (
                              <p className="text-xs text-zinc-600 dark:text-slate-400 line-clamp-2 mt-1 font-medium">
                                {mat.description}
                              </p>
                            )}
                          </div>

                          <div className="space-y-1.5 text-xs text-zinc-500 dark:text-slate-400 border-t border-zinc-100 dark:border-zinc-800 pt-2.5">
                            <div className="flex justify-between">
                              <span>Subject:</span>
                              <strong className="text-zinc-800 dark:text-slate-200">{mat.subject?.name}</strong>
                            </div>
                            <div className="flex justify-between">
                              <span>Class:</span>
                              <strong className="text-zinc-800 dark:text-slate-200">
                                {mat.class?.name} {mat.arm ? `(${mat.arm.name})` : ''}
                              </strong>
                            </div>
                            <div className="flex justify-between">
                              <span>Term:</span>
                              <strong className="text-indigo-600 dark:text-indigo-400">{mat.term?.name}</strong>
                            </div>
                            {latestVersion && (
                              <div className="flex justify-between">
                                <span>File:</span>
                                <span className="truncate max-w-[170px]" title={latestVersion.fileName}>
                                  {latestVersion.fileName} ({formatBytes(latestVersion.fileSize)})
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Version History Toggle */}
                          {mat.versions && mat.versions.length > 1 && (
                            <div className="pt-2">
                              <button
                                onClick={() => setExpandedMaterialVersionsId(isExpanded ? null : mat.id)}
                                className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                              >
                                <span>{isExpanded ? '▲ Hide' : '▼ View'} All {mat.versions.length} Versions</span>
                              </button>

                              {isExpanded && (
                                <div className="mt-2 space-y-1.5 p-2 bg-zinc-50 dark:bg-zinc-800/80 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs">
                                  {mat.versions.map((ver) => (
                                    <div
                                      key={ver.id}
                                      className="flex items-center justify-between gap-1 p-1.5 bg-white dark:bg-zinc-900 rounded-lg border border-zinc-100 dark:border-zinc-800"
                                    >
                                      <div>
                                        <span className="font-extrabold text-zinc-800 dark:text-slate-200">
                                          v{ver.versionNumber}:
                                        </span>{' '}
                                        <span className="text-[11px] text-zinc-500">{ver.fileName}</span>
                                      </div>
                                      <div className="flex items-center gap-1">
                                        <button
                                          onClick={() => handleDownload(mat, ver)}
                                          className="text-[10px] font-bold px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 hover:bg-zinc-200"
                                        >
                                          Download
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Card Action Footer */}
                        <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleDownload(mat)}
                          >
                            ⬇️ Download File
                          </Button>

                          {isStaff && (
                            <div className="flex items-center gap-1">
                              <button
                                title="Edit Material details"
                                onClick={() => handleOpenEditMaterial(mat)}
                                className="p-1.5 text-zinc-600 dark:text-slate-400 hover:text-indigo-600 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-bold"
                              >
                                ✏️
                              </button>
                              <button
                                title="Upload new version"
                                onClick={() => {
                                  setSelectedMaterial(mat);
                                  setIsVersionOpen(true);
                                }}
                                className="p-1.5 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 rounded-lg text-xs font-bold"
                              >
                                +Ver
                              </button>
                              <button
                                title="Delete material"
                                onClick={() => handleDeleteMaterial(mat)}
                                className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/60 rounded-lg text-xs font-bold"
                              >
                                🗑️
                              </button>
                            </div>
                          )}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="p-4 flex justify-center">
          <Pagination
            page={page}
            totalPages={totalPages}
            total={total}
            onPage={(newPage: number) => setPage(newPage)}
          />
        </div>
      )}

      {/* Upload Material Modal */}
      <Modal
        open={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        title="Upload Learning Resource & Material"
        size="2xl"
      >
        <form onSubmit={handleUploadMaterial} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
              Material Title *
            </label>
            <Input
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              placeholder="e.g. Chapter 4: Quadratic Equations & Formulae"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                Folder Path / Category *
              </label>
              <Input
                value={uploadFolder}
                onChange={(e) => setUploadFolder(e.target.value)}
                placeholder="e.g. Powerpoint Slides, Logdraft, Lesson Plan"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                Resource Format *
              </label>
              <Select
                value={uploadType}
                onChange={(e) => setUploadType(e.target.value as MaterialType)}
              >
                <option value="DOCUMENT">📄 Document / PDF</option>
                <option value="PRESENTATION">📊 Presentation Slides</option>
                <option value="SPREADSHEET">📈 Spreadsheet / Data</option>
                <option value="VIDEO">🎥 Video Lesson</option>
                <option value="IMAGE">🖼️ Diagram / Image</option>
                <option value="OTHER">📁 Other Material</option>
              </Select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
              Description / Learning Objectives
            </label>
            <Textarea
              rows={2}
              value={uploadDescription}
              onChange={(e) => setUploadDescription(e.target.value)}
              placeholder="Brief summary of syllabus objectives and homework reading..."
            />
          </div>

          {/* Interactive File Dropzone */}
          <div className="rounded-2xl border-2 border-dashed border-indigo-300 dark:border-indigo-800/80 bg-indigo-50/50 dark:bg-indigo-950/20 p-5 text-center space-y-2">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileSelected}
              className="hidden"
              accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.epub,.jpg,.jpeg,.png,.mp4,.mp3,.zip"
            />

            <div className="flex h-12 w-12 mx-auto items-center justify-center rounded-2xl bg-indigo-600 text-white text-xl shadow-md">
              📄
            </div>

            <div>
              <p className="text-xs font-bold text-zinc-900 dark:text-slate-100">
                {uploadFileName ? (
                  <span className="text-indigo-600 dark:text-indigo-400 font-black">
                    Selected: {uploadFileName} ({formatBytes(uploadFileSize)})
                  </span>
                ) : (
                  'Choose a curriculum document, slides, or notes from your computer'
                )}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-slate-400">
                Supports PDF, DOCX, PPTX, XLSX, EPUB, Images, MP4, and ZIP files.
              </p>
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              {uploadFileName ? 'Change Selected File' : 'Browse Local Files'}
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                Class Target *
              </label>
              <Select
                value={uploadClassId}
                onChange={(e) => {
                  setUploadClassId(e.target.value);
                  setUploadArmId('');
                  setUploadSubjectId('');
                }}
                required
              >
                <option value="">Select Class</option>
                {classesList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                Class Arm (Optional)
              </label>
              <Select
                value={uploadArmId}
                onChange={(e) => setUploadArmId(e.target.value)}
                disabled={!uploadClassId}
              >
                <option value="">All Arms</option>
                {selectedClassData?.arms.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                Subject *
              </label>
              <Select
                value={uploadSubjectId}
                onChange={(e) => setUploadSubjectId(e.target.value)}
                disabled={!uploadClassId}
                required
              >
                <option value="">Select Subject</option>
                {selectedClassData?.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                Academic Session *
              </label>
              <Select
                value={uploadSessionId}
                onChange={(e) => setUploadSessionId(e.target.value)}
                required
              >
                {activeSession ? (
                  <option value={activeSession.id}>{activeSession.name}</option>
                ) : (
                  <option value="">No Active Session</option>
                )}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                Term *
              </label>
              <Select
                value={uploadTermId}
                onChange={(e) => setUploadTermId(e.target.value)}
                disabled={!uploadSessionId}
                required
              >
                <option value="">Select Term</option>
                {currentSessionTerms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-zinc-200 dark:border-zinc-700">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-zinc-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={uploadIsPublished}
                onChange={(e) => setUploadIsPublished(e.target.checked)}
                className="rounded text-indigo-600 focus:ring-indigo-500"
              />
              Publish immediately to enrolled students
            </label>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsUploadOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={submitting}
              >
                Upload &amp; Save File
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Create Subfolder Modal with School/Class/Term/Subject Organization */}
      <Modal
        open={isCreateFolderOpen}
        onClose={() => setIsCreateFolderOpen(false)}
        title="Create Custom Subfolder"
        size="lg"
      >
        <form onSubmit={handleCreateSubfolder} className="space-y-4">
          <p className="text-xs text-zinc-600 dark:text-slate-400">
            Create custom subfolders inside a subject (e.g. <strong>PowerPoint Slides</strong>, <strong>Logdraft</strong>, <strong>Lesson Plan</strong>, <strong>Assignments</strong>).
          </p>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
              Subfolder Name *
            </label>
            <Input
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="e.g. PowerPoint Slides, Logdraft, Lesson Plan"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                Target Class *
              </label>
              <Select
                value={newFolderClassId}
                onChange={(e) => {
                  setNewFolderClassId(e.target.value);
                  const cls = classesList.find((c) => c.id === e.target.value);
                  if (cls?.subjects.length) setNewFolderSubjectId(cls.subjects[0].id);
                }}
                required
              >
                <option value="">Select Class</option>
                {classesList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                Target Subject *
              </label>
              <Select
                value={newFolderSubjectId}
                onChange={(e) => setNewFolderSubjectId(e.target.value)}
                required
              >
                <option value="">Select Subject</option>
                {classesList
                  .find((c) => c.id === newFolderClassId)
                  ?.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                Academic Session *
              </label>
              <Select
                value={newFolderSessionId}
                onChange={(e) => setNewFolderSessionId(e.target.value)}
                required
              >
                {activeSession ? (
                  <option value={activeSession.id}>{activeSession.name}</option>
                ) : (
                  <option value="">No Active Session</option>
                )}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                Term *
              </label>
              <Select
                value={newFolderTermId}
                onChange={(e) => setNewFolderTermId(e.target.value)}
                disabled={!newFolderSessionId}
                required
              >
                <option value="">Select Term</option>
                {currentSessionTerms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
              Folder Description / Guidelines
            </label>
            <Textarea
              rows={2}
              value={newFolderDescription}
              onChange={(e) => setNewFolderDescription(e.target.value)}
              placeholder="e.g. Weekly presentation decks and slide notes for term 1..."
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-700">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsCreateFolderOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
            >
              Create Subfolder
            </Button>
          </div>
        </form>
      </Modal>

      {/* Rename Subfolder Modal */}
      <Modal
        open={isEditFolderOpen}
        onClose={() => setIsEditFolderOpen(false)}
        title={`Rename Subfolder: "${editFolderNameOld}"`}
        size="md"
      >
        <form onSubmit={handleRenameFolder} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
              New Folder Name *
            </label>
            <Input
              value={editFolderNameNew}
              onChange={(e) => setEditFolderNameNew(e.target.value)}
              placeholder="e.g. PowerPoint Slides"
              required
            />
          </div>

          <p className="text-xs text-zinc-500 dark:text-slate-400">
            Renaming this folder will update all materials associated with this folder path.
          </p>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-700">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setIsEditFolderOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={submitting}
            >
              Save Folder Name
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Material Modal */}
      {selectedMaterial && (
        <Modal
          open={isEditOpen}
          onClose={() => setIsEditOpen(false)}
          title={`Edit Material: "${selectedMaterial.title}"`}
          size="lg"
        >
          <form onSubmit={handleUpdateMaterial} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                Title *
              </label>
              <Input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                  Folder Path *
                </label>
                <Input
                  value={editFolder}
                  onChange={(e) => setEditFolder(e.target.value)}
                  placeholder="e.g. Powerpoint Slides, Logdraft, Lesson Plan"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                  Format Type
                </label>
                <Select
                  value={editType}
                  onChange={(e) => setEditType(e.target.value as MaterialType)}
                >
                  <option value="DOCUMENT">📄 Document / PDF</option>
                  <option value="PRESENTATION">📊 Presentation Slides</option>
                  <option value="SPREADSHEET">📈 Spreadsheet / Data</option>
                  <option value="VIDEO">🎥 Video Lesson</option>
                  <option value="IMAGE">🖼️ Diagram / Image</option>
                  <option value="OTHER">📁 Other</option>
                </Select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                Description / Learning Objectives
              </label>
              <Textarea
                rows={2}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                  Publishing Status
                </label>
                <Select
                  value={editIsPublished ? 'true' : 'false'}
                  onChange={(e) => setEditIsPublished(e.target.value === 'true')}
                >
                  <option value="true">🟢 Published (Visible to students)</option>
                  <option value="false">🟡 Draft (Hidden from students)</option>
                </Select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-700">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsEditOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={submitting}
              >
                Save Changes
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Upload New Version Modal */}
      {selectedMaterial && (
        <Modal
          open={isVersionOpen}
          onClose={() => setIsVersionOpen(false)}
          title={`Publish New Version for "${selectedMaterial.title}"`}
          size="lg"
        >
          <form onSubmit={handleUploadVersion} className="space-y-4">
            <p className="text-xs text-zinc-600 dark:text-slate-400">
              This will create <strong>version {selectedMaterial.currentVersion + 1}</strong> while preserving previous version history for student reference.
            </p>

            {/* Version File Picker */}
            <div className="rounded-2xl border-2 border-dashed border-indigo-300 dark:border-indigo-800/80 bg-indigo-50/50 dark:bg-indigo-950/20 p-4 text-center space-y-2">
              <input
                type="file"
                ref={versionFileInputRef}
                onChange={handleVersionFileSelected}
                className="hidden"
                accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.epub,.jpg,.jpeg,.png,.mp4,.mp3,.zip"
              />

              <div className="text-xs font-bold text-zinc-900 dark:text-slate-100">
                {versionFileName ? (
                  <span className="text-indigo-600 dark:text-indigo-400 font-black">
                    Selected: {versionFileName} ({formatBytes(versionFileSize)})
                  </span>
                ) : (
                  'Select updated replacement file from your computer'
                )}
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => versionFileInputRef.current?.click()}
              >
                {versionFileName ? 'Change Selected File' : 'Browse File'}
              </Button>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                Updated File Name
              </label>
              <Input
                value={versionFileName}
                onChange={(e) => setVersionFileName(e.target.value)}
                placeholder={`e.g. ${selectedMaterial.title}-v${selectedMaterial.currentVersion + 1}.pdf`}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-zinc-800 dark:text-slate-200 mb-1">
                Change Summary / Revision Notes *
              </label>
              <Input
                value={versionSummary}
                onChange={(e) => setVersionSummary(e.target.value)}
                placeholder="e.g. Corrected slide 4; added revision exercise questions"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsVersionOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={submitting}
              >
                Publish Version {selectedMaterial.currentVersion + 1}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
