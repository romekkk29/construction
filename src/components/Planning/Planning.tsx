import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Gantt,
  Willow,
  IApi,
  ITask,
  ILink,
  IColumnConfig,
  ICellProps,
} from '@svar-ui/react-gantt';
import { Locale } from '@svar-ui/react-core';
import '@svar-ui/react-gantt/all.css';

import {
  Project,
  User,
  PlanningPersonnel,
  PlanningTask,
  PlanningLink,
  PlanningAssignee,
  PlanningAttendanceEntry,
} from '@/src/backend/types';
import { apiClient } from '../../api';
import { useAuth } from '../Login/ProtectedRoute';
import { ganttLocaleEs } from './ganttLocaleEs';
import PersonnelModal from './PersonnelModal';
import TaskFormModal from './TaskFormModal';
import {
  CalendarRange,
  CalendarCheck2,
  Plus,
  HardHat,
  Users,
  User as UserIcon,
  Loader2,
  Building2,
  Filter,
  Pencil,
  X,
} from 'lucide-react';

const PLANNING_EDIT_ROLES = [1, 2, 3, 4];

type ZoomLevel = 'day' | 'week' | 'month';

const DAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

const parseLocalDate = (iso?: string | null): Date => {
  if (!iso) return new Date();
  const parts = String(iso).split('T')[0].split('-').map(Number);
  if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  const d = new Date(iso);
  return isNaN(d.getTime()) ? new Date() : d;
};

const toISODate = (date?: Date | string | null): string => {
  if (!date) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return toISODate(new Date());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const formatDisplayDate = (iso?: string | null): string => {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
};

const formatDisplayDateWithDay = (iso: string): string => {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(y, m - 1, d);
  return `${DAY_SHORT[dt.getDay()]} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
};

const formatJornadas = (totalPct: number): string => {
  return (totalPct / 100).toLocaleString('es-AR', { maximumFractionDigits: 2 });
};

const getAssigneeKey = (a: { type: 'personnel' | 'user'; personnelId?: number; userId?: number }) =>
  a.type === 'personnel' ? `p:${a.personnelId}` : `u:${a.userId}`;

export default function PlanningComponent() {
  const { user } = useAuth();
  const canEdit = PLANNING_EDIT_ROLES.includes(user?.role_id);

  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [personnel, setPersonnel] = useState<PlanningPersonnel[]>([]);

  const [tasks, setTasks] = useState<PlanningTask[]>([]);
  const [links, setLinks] = useState<PlanningLink[]>([]);
  const [loading, setLoading] = useState(false);
  const [ganttVersion, setGanttVersion] = useState(0);

  const [zoom, setZoom] = useState<ZoomLevel>('day');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [filterDateFrom, setFilterDateFrom] = useState<string>('');
  const [filterDateTo, setFilterDateTo] = useState<string>('');

  // Modals
  const [isPersonnelModalOpen, setIsPersonnelModalOpen] = useState(false);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<PlanningTask | null>(null);
  const [defaultParentId, setDefaultParentId] = useState<number | null>(null);

  const tasksRef = useRef<PlanningTask[]>([]);
  tasksRef.current = tasks;

  const selectedProjectIdRef = useRef<number | null>(null);
  selectedProjectIdRef.current = selectedProjectId;

  const loadMasterData = useCallback(async () => {
    try {
      const [allProjects, allPersonnel, allUsers] = await Promise.all([
        apiClient.projects.list(),
        apiClient.personnel.list(),
        apiClient.users.list().catch(() => [] as User[]),
      ]);

      let filteredProjects = allProjects;
      if (user?.role_id === 2 || user?.role_id === 3) {
        filteredProjects = (allProjects as any[]).filter(
          (p: any) => p.projectManager === user?.id || p.generalManager === user?.id
        );
      }
      setProjects(filteredProjects);
      setPersonnel(allPersonnel);
      setUsers(allUsers);

      setSelectedProjectId((prev) => {
        if (prev && filteredProjects.some((p) => p.id === prev)) return prev;
        return filteredProjects.length > 0 ? filteredProjects[0].id : null;
      });
    } catch (err) {
      console.error('Error cargando datos base de planning:', err);
    }
  }, [user]);

  useEffect(() => {
    loadMasterData();
  }, [loadMasterData]);

  const loadPlanning = useCallback(async (projectId: number, bumpVersion = true) => {
    setLoading(true);
    try {
      const data = await apiClient.planning.get(projectId);
      setTasks(data.tasks || []);
      setLinks(data.links || []);
      if (bumpVersion) setGanttVersion((v) => v + 1);
    } catch (err: any) {
      alert(err?.message || 'Error al cargar el planning de la obra');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      setAssigneeFilter('all');
      setFilterDateFrom('');
      setFilterDateTo('');
      loadPlanning(selectedProjectId, true);
    } else {
      setTasks([]);
      setLinks([]);
    }
  }, [selectedProjectId, loadPlanning]);

  const reloadPersonnelAndPlanning = useCallback(async () => {
    try {
      const updated = await apiClient.personnel.list();
      setPersonnel(updated);
      if (selectedProjectIdRef.current) {
        await loadPlanning(selectedProjectIdRef.current, true);
      }
    } catch (err) {
      console.error(err);
    }
  }, [loadPlanning]);

  const openNewTaskModal = useCallback((parentId: number | null = null) => {
    setEditingTask(null);
    setDefaultParentId(parentId);
    setIsTaskModalOpen(true);
  }, []);

  const openEditTaskModal = useCallback((taskId: number) => {
    const found = tasksRef.current.find((t) => t.id === taskId);
    if (!found) return;
    setEditingTask(found);
    setDefaultParentId(null);
    setIsTaskModalOpen(true);
  }, []);

  const applyPersonFilter = useCallback((personKey: string) => {
    setAssigneeFilter(personKey);
    setFilterDateFrom('');
    setFilterDateTo('');
    setGanttVersion((v) => v + 1);
  }, []);

  const handleSaveTask = async (payload: {
    id?: number;
    text: string;
    details: string;
    parentId: number | null;
    startDate: string;
    endDate: string | null;
    duration: number;
    progress: number;
    taskType: 'task' | 'summary' | 'milestone';
    assignees: { personnelIds: number[]; userIds: number[] };
    attendance: PlanningAttendanceEntry[];
  }) => {
    if (!selectedProjectId) return;
    if (payload.id) {
      await apiClient.planning.updateTask(payload.id, {
        text: payload.text,
        details: payload.details,
        parentId: payload.parentId,
        startDate: payload.startDate,
        endDate: payload.endDate,
        duration: payload.duration,
        progress: payload.progress,
        taskType: payload.taskType,
        assignees: payload.assignees,
        attendance: payload.attendance,
      });
    } else {
      await apiClient.planning.createTask(selectedProjectId, {
        text: payload.text,
        details: payload.details,
        parentId: payload.parentId,
        startDate: payload.startDate,
        endDate: payload.endDate,
        duration: payload.duration,
        progress: payload.progress,
        taskType: payload.taskType,
        assignees: payload.assignees,
        attendance: payload.attendance,
      });
    }
    await loadPlanning(selectedProjectId, true);
  };

  const handleDeleteTask = async (id: number) => {
    if (!selectedProjectId) return;
    await apiClient.planning.deleteTask(id);
    await loadPlanning(selectedProjectId, true);
  };

  // Filtered tasks if user filters by a specific person
  const visibleTasks = useMemo(() => {
    if (assigneeFilter === 'all') return tasks;
    const [kind, rawId] = assigneeFilter.split(':');
    const targetId = parseInt(rawId, 10);
    const matchingIds = new Set<number>();

    for (const t of tasks) {
      const hasMatch = t.assignees.some((a) =>
        kind === 'p' ? a.type === 'personnel' && a.personnelId === targetId : a.type === 'user' && a.userId === targetId
      );
      if (hasMatch) {
        matchingIds.add(t.id);
        let parent = t.parentId;
        while (parent) {
          matchingIds.add(parent);
          const pTask = tasks.find((x) => x.id === parent);
          parent = pTask?.parentId ?? null;
        }
      }
    }
    return tasks.filter((t) => matchingIds.has(t.id));
  }, [tasks, assigneeFilter]);

  const ganttTasks: ITask[] = useMemo(() => {
    const visibleIds = new Set(visibleTasks.map((t) => t.id));
    return visibleTasks.map((t) => {
      const start = parseLocalDate(t.startDate);
      const end = t.endDate ? parseLocalDate(t.endDate) : undefined;
      return {
        id: t.id,
        text: t.text,
        details: t.details || '',
        start,
        ...(end ? { end } : {}),
        duration: t.taskType === 'milestone' ? 0 : Math.max(1, t.duration || 1),
        progress: Math.round(t.progress || 0),
        parent: t.parentId && visibleIds.has(t.parentId) ? t.parentId : 0,
        type: t.taskType || 'task',
        open: t.open !== false,
        assignees: t.assignees,
        attendance: t.attendance || [],
      } as ITask;
    });
  }, [visibleTasks]);

  const ganttLinks: ILink[] = useMemo(() => {
    const visibleIds = new Set(visibleTasks.map((t) => t.id));
    return links
      .filter((l) => visibleIds.has(l.source) && visibleIds.has(l.target))
      .map((l) => ({
        id: l.id,
        source: l.source,
        target: l.target,
        type: l.type || 'e2s',
      }));
  }, [links, visibleTasks]);

  const scales = useMemo(() => {
    if (zoom === 'week') {
      return [
        { unit: 'month', step: 1, format: '%F %Y' },
        { unit: 'week', step: 1, format: 'Sem %W' },
      ];
    }
    if (zoom === 'month') {
      return [
        { unit: 'year', step: 1, format: '%Y' },
        { unit: 'month', step: 1, format: '%M' },
      ];
    }
    return [
      { unit: 'month', step: 1, format: '%F %Y' },
      { unit: 'day', step: 1, format: '%j' },
    ];
  }, [zoom]);

  const cellWidth = zoom === 'day' ? 42 : zoom === 'week' ? 88 : 110;

  // Custom cell to show assigned personnel (and their logged days when filtered) right inside SVAR Gantt grid
  const AssigneesCell = useCallback(
    ({ row }: ICellProps) => {
      const list: PlanningAssignee[] = Array.isArray((row as any).assignees)
        ? (row as any).assignees
        : [];
      const rowAttendance: PlanningAttendanceEntry[] = Array.isArray((row as any).attendance)
        ? (row as any).attendance
        : [];
      const rowId = Number(row.id);

      if (assigneeFilter !== 'all') {
        const matchedPerson = list.find((a) => getAssigneeKey(a) === assigneeFilter);
        if (matchedPerson) {
          const personEntries = rowAttendance.filter((e) => getAssigneeKey(e) === assigneeFilter);
          const totalPct = personEntries.reduce((s, e) => s + Number(e.percentage || 0), 0);
          return (
            <div
              onClick={(e) => {
                e.stopPropagation();
                if (rowId > 0) openEditTaskModal(rowId);
              }}
              className="flex items-center gap-1.5 overflow-hidden h-full cursor-pointer px-1"
              title="Click para editar participación diaria"
            >
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border truncate ${
                  matchedPerson.type === 'personnel'
                    ? 'bg-amber-50 text-amber-900 border-amber-200'
                    : 'bg-blue-50 text-blue-900 border-blue-200'
                }`}
              >
                {matchedPerson.name}
              </span>
              {personEntries.length > 0 ? (
                <span className="text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded-full shrink-0">
                  {formatJornadas(totalPct)} d
                </span>
              ) : (
                <span className="text-[10px] text-slate-400 shrink-0">sin días</span>
              )}
            </div>
          );
        }
      }

      return (
        <div
          onClick={(e) => {
            e.stopPropagation();
            if (rowId > 0) openEditTaskModal(rowId);
          }}
          className="flex items-center gap-1 overflow-hidden h-full cursor-pointer px-1"
          title={
            list.length > 0
              ? list.map((a) => (a.roleTitle ? `${a.name} (${a.roleTitle})` : a.name)).join(', ')
              : 'Click para asignar personal'
          }
        >
          {list.length === 0 ? (
            <span className="text-[11px] text-slate-400 italic">Sin asignar</span>
          ) : (
            <>
              {list.slice(0, 2).map((a, idx) => (
                <span
                  key={`${a.type}-${a.personnelId ?? a.userId ?? idx}`}
                  className={`inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded-full truncate max-w-[95px] border ${
                    a.type === 'personnel'
                      ? 'bg-amber-50 text-amber-900 border-amber-200'
                      : 'bg-blue-50 text-blue-900 border-blue-200'
                  }`}
                >
                  {a.name}
                </span>
              ))}
              {list.length > 2 && (
                <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded-full shrink-0">
                  +{list.length - 2}
                </span>
              )}
            </>
          )}
        </div>
      );
    },
    [openEditTaskModal, assigneeFilter]
  );

  const columns: IColumnConfig[] = useMemo(() => {
    const base: IColumnConfig[] = [
      { id: 'text', header: 'Actividad', flexgrow: 2, width: 220 },
      { id: 'assignees', header: 'Personal asignado', width: 225, cell: AssigneesCell },
      { id: 'start', header: 'Inicio', width: 92, align: 'center' },
      { id: 'duration', header: 'Días', width: 52, align: 'center' },
      {
        id: 'progress',
        header: '%',
        width: 52,
        align: 'center',
        template: (val: any) => `${Math.round(Number(val) || 0)}%`,
      },
    ];
    if (canEdit) {
      base.push({ id: 'add-task', header: '', width: 42, align: 'center' });
    }
    return base;
  }, [AssigneesCell, canEdit]);

  const handleGanttInit = useCallback(
    (api: IApi) => {
      api.intercept('show-editor', (ev: any) => {
        const id = Number(ev?.id);
        if (id > 0) {
          openEditTaskModal(id);
        }
        return false;
      });

      api.intercept('add-task', (ev: any) => {
        if (!canEdit) return false;
        const parent = ev?.mode === 'child' && Number(ev?.target) > 0 ? Number(ev.target) : null;
        openNewTaskModal(parent);
        return false;
      });

      api.on('update-task', async (ev: any) => {
        if (!canEdit || ev?.inProgress) return;
        const id = Number(ev?.id);
        if (!id || id <= 0) return;

        const fullTask = api.getTask(id) || ev.task;
        if (!fullTask) return;

        const startDate = toISODate(fullTask.start);
        const endDate = fullTask.end ? toISODate(fullTask.end) : null;
        const duration =
          fullTask.type === 'milestone' ? 0 : Math.max(1, Math.round(Number(fullTask.duration ?? 1)));
        const progress = Math.min(100, Math.max(0, Math.round(Number(fullTask.progress ?? 0))));

        try {
          const updated = await apiClient.planning.updateTask(id, {
            text: fullTask.text,
            startDate,
            endDate,
            duration,
            progress,
          });
          setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
        } catch (err) {
          console.error('Error al actualizar actividad desde el Gantt:', err);
        }
      });

      api.on('open-task', async (ev: any) => {
        if (!canEdit) return;
        const id = Number(ev?.id);
        if (!id || id <= 0) return;
        try {
          await apiClient.planning.updateTask(id, { open: Boolean(ev?.mode) });
          setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, open: Boolean(ev?.mode) } : t)));
        } catch (err) {
          console.error('Error al guardar estado open:', err);
        }
      });

      api.on('add-link', async (ev: any) => {
        if (!canEdit || !selectedProjectIdRef.current) return;
        const link = ev?.link;
        const source = Number(link?.source);
        const target = Number(link?.target);
        if (!source || !target) return;
        try {
          await apiClient.planning.createLink(selectedProjectIdRef.current, {
            source,
            target,
            type: link?.type || 'e2s',
          });
          await loadPlanning(selectedProjectIdRef.current, true);
        } catch (err) {
          console.error('Error al crear dependencia:', err);
        }
      });

      api.on('delete-task', async (ev: any) => {
        if (!canEdit || !selectedProjectIdRef.current) return;
        const id = Number(ev?.id);
        if (!id || id <= 0) return;
        try {
          await apiClient.planning.deleteTask(id);
          setTasks((prev) => prev.filter((t) => t.id !== id && t.parentId !== id));
        } catch (err) {
          console.error('Error al eliminar actividad:', err);
        }
      });

      api.on('delete-link', async (ev: any) => {
        if (!canEdit) return;
        const id = Number(ev?.id);
        if (!id || id <= 0) return;
        try {
          await apiClient.planning.deleteLink(id);
          setLinks((prev) => prev.filter((l) => l.id !== id));
        } catch (err) {
          console.error('Error al eliminar dependencia:', err);
        }
      });
    },
    [canEdit, openEditTaskModal, openNewTaskModal, loadPlanning]
  );

  // Build summary of personnel working on this project (including attendance totals)
  const personnelSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        type: 'personnel' | 'user';
        name: string;
        roleTitle?: string;
        activities: PlanningTask[];
        entries: Array<{
          taskId: number;
          taskText: string;
          workDate: string;
          percentage: number;
        }>;
        totalPct: number;
        uniqueDays: Set<string>;
      }
    >();

    for (const t of tasks) {
      for (const a of t.assignees) {
        const key = getAssigneeKey(a);
        const taskEntries = (t.attendance || [])
          .filter((e) => getAssigneeKey(e) === key && e.percentage > 0)
          .map((e) => ({
            taskId: t.id,
            taskText: t.text,
            workDate: e.workDate,
            percentage: Number(e.percentage),
          }));

        let record = map.get(key);
        if (!record) {
          record = {
            key,
            type: a.type,
            name: a.name,
            roleTitle: a.roleTitle,
            activities: [],
            entries: [],
            totalPct: 0,
            uniqueDays: new Set<string>(),
          };
          map.set(key, record);
        }
        record.activities.push(t);
        for (const en of taskEntries) {
          record.entries.push(en);
          record.totalPct += en.percentage;
          record.uniqueDays.add(en.workDate);
        }
      }
    }

    return Array.from(map.values())
      .map((r) => ({
        ...r,
        entries: r.entries.sort((a, b) => a.workDate.localeCompare(b.workDate)),
        daysCount: r.uniqueDays.size,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [tasks]);

  // Selected person detail when filtered
  const filteredPersonDetail = useMemo(() => {
    if (assigneeFilter === 'all') return null;
    const person = personnelSummary.find((p) => p.key === assigneeFilter);
    if (!person) return null;

    const filteredEntries = person.entries.filter((e) => {
      if (filterDateFrom && e.workDate < filterDateFrom) return false;
      if (filterDateTo && e.workDate > filterDateTo) return false;
      return true;
    });

    const totalPct = filteredEntries.reduce((s, e) => s + e.percentage, 0);
    const fullDays = filteredEntries.filter((e) => e.percentage >= 100).length;
    const partialDays = filteredEntries.filter((e) => e.percentage > 0 && e.percentage < 100).length;
    const uniqueDates = new Set(filteredEntries.map((e) => e.workDate)).size;

    return {
      person,
      entries: filteredEntries,
      totalPct,
      fullDays,
      partialDays,
      uniqueDates,
    };
  }, [assigneeFilter, personnelSummary, filterDateFrom, filterDateTo]);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  const avgProgress = useMemo(() => {
    const leafTasks = tasks.filter((t) => t.taskType !== 'summary');
    const source = leafTasks.length > 0 ? leafTasks : tasks;
    if (source.length === 0) return 0;
    const sum = source.reduce((acc, t) => acc + Number(t.progress || 0), 0);
    return Math.round(sum / source.length);
  }, [tasks]);

  const defaultStartDate = selectedProject?.startDate || toISODate(new Date());

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 shrink-0">
            <CalendarRange className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Planning de Obra</h1>
            <p className="text-sm text-slate-500">
              Cronograma Gantt por obra, asignación de personal y control de participación diaria (%).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5">
            <Building2 className="h-4 w-4 text-slate-500 shrink-0" />
            <select
              value={selectedProjectId ?? ''}
              onChange={(e) => setSelectedProjectId(e.target.value ? parseInt(e.target.value, 10) : null)}
              className="bg-transparent text-sm font-semibold text-slate-800 focus:outline-none min-w-[190px]"
            >
              {projects.length === 0 && <option value="">Sin obras disponibles</option>}
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => setIsPersonnelModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <HardHat className="h-4 w-4 text-amber-600" />
                Personal ({personnel.length})
              </button>
              <button
                type="button"
                disabled={!selectedProjectId}
                onClick={() => openNewTaskModal(null)}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                Nueva Actividad
              </button>
            </>
          )}
        </div>
      </div>

      {/* Controls & KPIs */}
      {selectedProjectId && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white px-5 py-3.5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <div className="flex items-center gap-2">
              <span className="text-slate-500">Actividades:</span>
              <span className="font-bold text-slate-800">{tasks.length}</span>
            </div>
            <div className="h-4 w-px bg-slate-200" />
            <div className="flex items-center gap-2">
              <span className="text-slate-500">Avance promedio:</span>
              <span className="font-bold text-blue-600">{avgProgress}%</span>
            </div>
            <div className="h-4 w-px bg-slate-200" />
            <div className="flex items-center gap-2">
              <span className="text-slate-500">Personal asignado:</span>
              <span className="font-bold text-amber-700">{personnelSummary.length}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Filtro por personal */}
            <div
              className={`flex items-center gap-1.5 border rounded-lg px-2.5 py-1.5 ${
                assigneeFilter !== 'all'
                  ? 'bg-blue-50 border-blue-300'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <Filter
                className={`h-3.5 w-3.5 ${
                  assigneeFilter !== 'all' ? 'text-blue-600' : 'text-slate-400'
                }`}
              />
              <select
                value={assigneeFilter}
                onChange={(e) => applyPersonFilter(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
              >
                <option value="all">Todo el personal</option>
                {personnelSummary.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.name} — {formatJornadas(p.totalPct)} jorn. ({p.activities.length} act.)
                  </option>
                ))}
              </select>
              {assigneeFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => applyPersonFilter('all')}
                  className="text-slate-400 hover:text-slate-700"
                  title="Quitar filtro"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Escala / Zoom */}
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
              {(['day', 'week', 'month'] as ZoomLevel[]).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setZoom(level)}
                  className={`px-3 py-1 rounded-md transition ${
                    zoom === level
                      ? 'bg-white text-blue-600 shadow-sm'
                      : 'text-slate-600 hover:text-slate-800'
                  }`}
                >
                  {level === 'day' ? 'Días' : level === 'week' ? 'Semanas' : 'Meses'}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Panel de detalle de participación cuando se filtra por una persona */}
      {filteredPersonDetail && (
        <div className="bg-white rounded-2xl border border-blue-200 shadow-sm p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                className={`p-2.5 rounded-xl ${
                  filteredPersonDetail.person.type === 'personnel'
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-blue-100 text-blue-700'
                }`}
              >
                {filteredPersonDetail.person.type === 'personnel' ? (
                  <HardHat className="h-5 w-5" />
                ) : (
                  <UserIcon className="h-5 w-5" />
                )}
              </span>
              <div>
                <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  Participación de {filteredPersonDetail.person.name}
                  {filteredPersonDetail.person.roleTitle && (
                    <span className="text-xs font-medium bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                      {filteredPersonDetail.person.roleTitle}
                    </span>
                  )}
                </h2>
                <p className="text-xs text-slate-500">
                  Resumen de jornadas y días trabajados en {selectedProject?.name}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-500">Desde:</span>
                <input
                  type="date"
                  value={filterDateFrom}
                  onChange={(e) => setFilterDateFrom(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2 py-1 text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-500">Hasta:</span>
                <input
                  type="date"
                  value={filterDateTo}
                  onChange={(e) => setFilterDateTo(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2 py-1 text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>
              {(filterDateFrom || filterDateTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterDateFrom('');
                    setFilterDateTo('');
                  }}
                  className="text-xs text-blue-600 hover:underline font-medium"
                >
                  Limpiar fechas
                </button>
              )}
              <button
                type="button"
                onClick={() => applyPersonFilter('all')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" /> Ver todo el personal
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-emerald-700 uppercase">Jornadas equivalentes</div>
              <div className="text-2xl font-bold text-emerald-900 mt-0.5">
                {formatJornadas(filteredPersonDetail.totalPct)}
              </div>
              <div className="text-[11px] text-emerald-700">{filteredPersonDetail.totalPct}% acumulado</div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">Días con presencia</div>
              <div className="text-2xl font-bold text-slate-800 mt-0.5">
                {filteredPersonDetail.uniqueDates}
              </div>
              <div className="text-[11px] text-slate-500">
                {filteredPersonDetail.fullDays} completo{filteredPersonDetail.fullDays === 1 ? '' : 's'} ·{' '}
                {filteredPersonDetail.partialDays} parcial{filteredPersonDetail.partialDays === 1 ? '' : 'es'}
              </div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">Actividades asignadas</div>
              <div className="text-2xl font-bold text-slate-800 mt-0.5">
                {filteredPersonDetail.person.activities.length}
              </div>
              <div className="text-[11px] text-slate-500">en esta obra</div>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">Promedio por registro</div>
              <div className="text-2xl font-bold text-blue-700 mt-0.5">
                {filteredPersonDetail.entries.length > 0
                  ? `${Math.round(filteredPersonDetail.totalPct / filteredPersonDetail.entries.length)}%`
                  : '—'}
              </div>
              <div className="text-[11px] text-slate-500">
                {filteredPersonDetail.entries.length} registro{filteredPersonDetail.entries.length === 1 ? '' : 's'}
              </div>
            </div>
          </div>

          {filteredPersonDetail.entries.length === 0 ? (
            <div className="text-sm text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-xl p-4 text-center">
              No hay días de participación cargados para {filteredPersonDetail.person.name}
              {filterDateFrom || filterDateTo ? ' en el rango seleccionado' : ''}. Abrí cualquiera de sus actividades en el Gantt para marcar los porcentajes diarios.
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-60 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold text-slate-600">Fecha</th>
                    <th className="text-left px-3 py-2 font-semibold text-slate-600">Actividad</th>
                    <th className="text-left px-3 py-2 font-semibold text-slate-600 w-44">Participación</th>
                    <th className="text-right px-3 py-2 font-semibold text-slate-600">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPersonDetail.entries.map((entry, idx) => (
                    <tr key={`${entry.taskId}-${entry.workDate}-${idx}`} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-semibold text-slate-700 whitespace-nowrap">
                        {formatDisplayDateWithDay(entry.workDate)}
                      </td>
                      <td className="px-3 py-2 text-slate-700 font-medium">{entry.taskText}</td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center justify-center min-w-[46px] px-2 py-0.5 rounded-full font-bold border ${
                              entry.percentage >= 100
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}
                          >
                            {entry.percentage}%
                          </span>
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                entry.percentage >= 100 ? 'bg-emerald-500' : 'bg-amber-500'
                              }`}
                              style={{ width: `${entry.percentage}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => openEditTaskModal(entry.taskId)}
                          className="text-blue-600 hover:underline font-semibold"
                        >
                          Editar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Gantt Chart Container */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {!selectedProjectId ? (
          <div className="p-12 text-center text-slate-500">
            Seleccioná una obra para ver o armar su planning.
          </div>
        ) : loading ? (
          <div className="p-12 flex items-center justify-center gap-2 text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
            Cargando planning de la obra...
          </div>
        ) : tasks.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <CalendarRange className="h-12 w-12 text-slate-300 mx-auto" />
            <h3 className="text-base font-bold text-slate-700">
              Esta obra todavía no tiene actividades planificadas
            </h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Creá la primera actividad o etapa para empezar a armar el diagrama de Gantt y asignar personal.
            </p>
            {canEdit && (
              <button
                type="button"
                onClick={() => openNewTaskModal(null)}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" /> Crear primera actividad
              </button>
            )}
          </div>
        ) : (
          <div>
            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-500 flex items-center justify-between flex-wrap gap-2">
              <span>
                Doble click en una actividad o click en <strong>Personal asignado</strong> para editar detalles, equipo y <strong>participación diaria (%)</strong>.
                {canEdit && ' Podés arrastrar barras para mover fechas, estirar duración o conectar dependencias.'}
              </span>
            </div>
            <div className="w-full" style={{ height: '560px' }}>
              <Willow>
                <Locale words={ganttLocaleEs}>
                  <Gantt
                    key={`${selectedProjectId}-${ganttVersion}`}
                    tasks={ganttTasks}
                    links={ganttLinks}
                    scales={scales}
                    columns={columns}
                    cellWidth={cellWidth}
                    readonly={!canEdit}
                    init={handleGanttInit}
                  />
                </Locale>
              </Willow>
            </div>
          </div>
        )}
      </div>

      {/* Resumen de Personal asignado por actividad */}
      {selectedProjectId && tasks.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <Users className="h-5 w-5 text-blue-600" />
              Personal trabajando en {selectedProject?.name}
            </h2>
            <span className="text-xs text-slate-500">
              {personnelSummary.length} {personnelSummary.length === 1 ? 'persona asignada' : 'personas asignadas'}
            </span>
          </div>

          {personnelSummary.length === 0 ? (
            <p className="text-sm text-slate-500 py-3">
              Todavía no hay personal asignado a las actividades de esta obra. Hacé click en una actividad para asignar personal.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {personnelSummary.map((person) => {
                const isSelected = assigneeFilter === person.key;
                return (
                  <div
                    key={person.key}
                    className={`border rounded-xl p-3.5 space-y-2.5 transition ${
                      isSelected
                        ? 'border-blue-400 bg-blue-50/40 ring-1 ring-blue-200'
                        : 'border-slate-200 bg-slate-50/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`p-1.5 rounded-lg shrink-0 ${
                            person.type === 'personnel'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-blue-100 text-blue-700'
                          }`}
                        >
                          {person.type === 'personnel' ? (
                            <HardHat className="h-4 w-4" />
                          ) : (
                            <UserIcon className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-800 truncate">{person.name}</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {person.roleTitle || (person.type === 'personnel' ? 'Personal de obra' : 'Usuario')}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => applyPersonFilter(isSelected ? 'all' : person.key)}
                        className={`text-[11px] font-semibold px-2 py-1 rounded-lg border shrink-0 transition ${
                          isSelected
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-blue-700 border-blue-200 hover:bg-blue-50'
                        }`}
                      >
                        {isSelected ? 'Filtrado' : 'Ver detalle'}
                      </button>
                    </div>

                    {/* Resumen de jornadas registradas */}
                    <div className="flex items-center justify-between text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <CalendarCheck2 className="h-3.5 w-3.5 text-emerald-600" />
                        Participación:
                      </span>
                      <span className="font-bold text-emerald-700">
                        {formatJornadas(person.totalPct)} jorn.{' '}
                        <span className="font-normal text-slate-400">
                          ({person.daysCount} {person.daysCount === 1 ? 'día' : 'días'})
                        </span>
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {person.activities.map((act) => {
                        const actEntries = (act.attendance || []).filter(
                          (e) => getAssigneeKey(e) === person.key && e.percentage > 0
                        );
                        const actPct = actEntries.reduce((s, e) => s + Number(e.percentage || 0), 0);
                        return (
                          <button
                            key={act.id}
                            type="button"
                            onClick={() => openEditTaskModal(act.id)}
                            className="w-full text-left bg-white border border-slate-200 hover:border-blue-300 rounded-lg px-2.5 py-1.5 transition group"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-700 group-hover:text-blue-700 truncate">
                                {act.text}
                              </span>
                              <Pencil className="h-3 w-3 text-slate-300 group-hover:text-blue-500 shrink-0" />
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-400 mt-0.5">
                              <span>
                                {formatDisplayDate(act.startDate)}
                                {act.endDate && act.endDate !== act.startDate
                                  ? ` → ${formatDisplayDate(act.endDate)}`
                                  : ''}
                              </span>
                              <span className="font-semibold text-emerald-700">
                                {actEntries.length > 0 ? `${formatJornadas(actPct)} d` : 'Sin días'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modales */}
      <PersonnelModal
        isOpen={isPersonnelModalOpen}
        onClose={() => setIsPersonnelModalOpen(false)}
        personnel={personnel}
        onChanged={reloadPersonnelAndPlanning}
      />

      <TaskFormModal
        isOpen={isTaskModalOpen}
        onClose={() => setIsTaskModalOpen(false)}
        task={editingTask}
        defaultParentId={defaultParentId}
        defaultStartDate={defaultStartDate}
        allTasks={tasks}
        personnel={personnel}
        users={users}
        canEdit={canEdit}
        onSave={handleSaveTask}
        onDelete={handleDeleteTask}
        onOpenPersonnelManager={() => setIsPersonnelModalOpen(true)}
      />
    </div>
  );
}
