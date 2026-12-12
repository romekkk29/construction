import React, { useState, useEffect, useMemo } from 'react';
import { PlanningPersonnel, PlanningTask, User } from '@/src/backend/types';
import Modal from '../Styles/Modal';
import { HardHat, User as UserIcon, Search, Trash2, X, Plus } from 'lucide-react';

interface TaskFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  task: PlanningTask | null;
  defaultParentId?: number | null;
  defaultStartDate: string;
  allTasks: PlanningTask[];
  personnel: PlanningPersonnel[];
  users: User[];
  canEdit: boolean;
  onSave: (payload: {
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
  }) => Promise<void>;
  onDelete?: (id: number) => Promise<void>;
  onOpenPersonnelManager: () => void;
}

const addDaysToISO = (iso: string, days: number): string => {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + Math.max(0, days));
  const yy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
};

const diffDaysISO = (startIso: string, endIso: string): number => {
  const [y1, m1, d1] = startIso.split('-').map(Number);
  const [y2, m2, d2] = endIso.split('-').map(Number);
  if (!y1 || !y2) return 1;
  const dt1 = new Date(y1, m1 - 1, d1);
  const dt2 = new Date(y2, m2 - 1, d2);
  const diff = Math.round((dt2.getTime() - dt1.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff);
};

export default function TaskFormModal({
  isOpen,
  onClose,
  task,
  defaultParentId = null,
  defaultStartDate,
  allTasks,
  personnel,
  users,
  canEdit,
  onSave,
  onDelete,
  onOpenPersonnelManager,
}: TaskFormModalProps) {
  const [text, setText] = useState('');
  const [details, setDetails] = useState('');
  const [parentId, setParentId] = useState<string>('');
  const [taskType, setTaskType] = useState<'task' | 'summary' | 'milestone'>('task');
  const [startDate, setStartDate] = useState(defaultStartDate);
  const [duration, setDuration] = useState<number>(3);
  const [endDate, setEndDate] = useState<string>(addDaysToISO(defaultStartDate, 3));
  const [progress, setProgress] = useState<number>(0);
  const [selectedPersonnelIds, setSelectedPersonnelIds] = useState<number[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [assigneeSearch, setAssigneeSearch] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setAssigneeSearch('');
    if (task) {
      setText(task.text);
      setDetails(task.details || '');
      setParentId(task.parentId ? String(task.parentId) : '');
      setTaskType(task.taskType || 'task');
      setStartDate(task.startDate || defaultStartDate);
      const dur = task.taskType === 'milestone' ? 0 : Math.max(1, Number(task.duration ?? 1));
      setDuration(dur);
      setEndDate(task.endDate || addDaysToISO(task.startDate || defaultStartDate, dur));
      setProgress(Number(task.progress ?? 0));
      setSelectedPersonnelIds(
        task.assignees.filter((a) => a.type === 'personnel' && a.personnelId).map((a) => a.personnelId!)
      );
      setSelectedUserIds(
        task.assignees.filter((a) => a.type === 'user' && a.userId).map((a) => a.userId!)
      );
    } else {
      setText('');
      setDetails('');
      setParentId(defaultParentId ? String(defaultParentId) : '');
      setTaskType('task');
      setStartDate(defaultStartDate);
      setDuration(3);
      setEndDate(addDaysToISO(defaultStartDate, 3));
      setProgress(0);
      setSelectedPersonnelIds([]);
      setSelectedUserIds([]);
    }
  }, [isOpen, task, defaultParentId, defaultStartDate]);

  const parentOptions = useMemo(() => {
    if (!task) return allTasks;
    const forbidden = new Set<number>([task.id]);
    let added = true;
    while (added) {
      added = false;
      for (const t of allTasks) {
        if (t.parentId && forbidden.has(t.parentId) && !forbidden.has(t.id)) {
          forbidden.add(t.id);
          added = true;
        }
      }
    }
    return allTasks.filter((t) => !forbidden.has(t.id));
  }, [allTasks, task]);

  const handleStartChange = (newStart: string) => {
    setStartDate(newStart);
    if (taskType === 'milestone') {
      setEndDate(newStart);
    } else {
      setEndDate(addDaysToISO(newStart, duration));
    }
  };

  const handleDurationChange = (newDur: number) => {
    const safe = Math.max(1, newDur || 1);
    setDuration(safe);
    setEndDate(addDaysToISO(startDate, safe));
  };

  const handleEndChange = (newEnd: string) => {
    setEndDate(newEnd);
    if (newEnd && startDate) {
      setDuration(diffDaysISO(startDate, newEnd));
    }
  };

  const handleTypeChange = (nextType: 'task' | 'summary' | 'milestone') => {
    setTaskType(nextType);
    if (nextType === 'milestone') {
      setDuration(0);
      setEndDate(startDate);
    } else if (duration < 1) {
      setDuration(1);
      setEndDate(addDaysToISO(startDate, 1));
    }
  };

  const togglePersonnel = (id: number) => {
    setSelectedPersonnelIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleUser = (id: number) => {
    setSelectedUserIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    if (!text.trim()) {
      alert('Indicá un nombre para la actividad');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        id: task?.id,
        text: text.trim(),
        details: details.trim(),
        parentId: parentId ? parseInt(parentId, 10) : null,
        startDate,
        endDate: taskType === 'milestone' ? startDate : endDate,
        duration: taskType === 'milestone' ? 0 : Math.max(1, duration),
        progress: Math.min(100, Math.max(0, progress)),
        taskType,
        assignees: {
          personnelIds: selectedPersonnelIds,
          userIds: selectedUserIds,
        },
      });
      onClose();
    } catch (err: any) {
      alert(err?.message || 'Error al guardar la actividad');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!task || !onDelete) return;
    if (!window.confirm(`¿Eliminar la actividad "${task.text}"? También se eliminarán sus subactividades.`)) {
      return;
    }
    setSaving(true);
    try {
      await onDelete(task.id);
      onClose();
    } catch (err: any) {
      alert(err?.message || 'Error al eliminar la actividad');
    } finally {
      setSaving(false);
    }
  };

  const term = assigneeSearch.trim().toLowerCase();
  const filteredPersonnel = term
    ? personnel.filter((p) => `${p.name} ${p.roleTitle || ''}`.toLowerCase().includes(term))
    : personnel;
  const filteredUsers = term
    ? users.filter((u) =>
        `${u.name} ${u.lastName || ''} ${u.rol?.name || ''}`.toLowerCase().includes(term)
      )
    : users;

  const selectedChips = [
    ...selectedPersonnelIds
      .map((id) => personnel.find((p) => p.id === id))
      .filter(Boolean)
      .map((p) => ({
        key: `p-${p!.id}`,
        label: p!.roleTitle ? `${p!.name} (${p!.roleTitle})` : p!.name,
        type: 'personnel' as const,
        onRemove: () => togglePersonnel(p!.id),
      })),
    ...selectedUserIds
      .map((id) => users.find((u) => u.id === id))
      .filter(Boolean)
      .map((u) => ({
        key: `u-${u!.id}`,
        label: `${u!.name} ${u!.lastName || ''}`.trim(),
        type: 'user' as const,
        onRemove: () => toggleUser(u!.id),
      })),
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={task ? (canEdit ? 'Editar Actividad' : 'Detalle de Actividad') : 'Nueva Actividad'}
      zIndex={50}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Nombre de la actividad *</label>
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={!canEdit}
              placeholder="Ej: Hormigonado de losa PB"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none disabled:bg-slate-100"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Tipo</label>
            <select
              value={taskType}
              onChange={(e) => handleTypeChange(e.target.value as any)}
              disabled={!canEdit}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none disabled:bg-slate-100"
            >
              <option value="task">Actividad</option>
              <option value="summary">Etapa / Grupo</option>
              <option value="milestone">Hito</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Fecha de inicio *</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => handleStartChange(e.target.value)}
              disabled={!canEdit}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none disabled:bg-slate-100"
              required
            />
          </div>
          {taskType !== 'milestone' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Duración (días)</label>
                <input
                  type="number"
                  min={1}
                  value={duration}
                  onChange={(e) => handleDurationChange(parseInt(e.target.value, 10))}
                  disabled={!canEdit}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Fecha de fin</label>
                <input
                  type="date"
                  value={endDate}
                  min={startDate}
                  onChange={(e) => handleEndChange(e.target.value)}
                  disabled={!canEdit}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none disabled:bg-slate-100"
                />
              </div>
            </>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Pertenece a etapa / padre</label>
            <select
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              disabled={!canEdit}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none disabled:bg-slate-100"
            >
              <option value="">(Nivel principal)</option>
              {parentOptions.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.text}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Avance: <span className="text-blue-600 font-bold">{progress}%</span>
            </label>
            <div className="flex items-center gap-3 pt-1">
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={progress}
                onChange={(e) => setProgress(Number(e.target.value))}
                disabled={!canEdit}
                className="flex-1 accent-blue-600"
              />
              <input
                type="number"
                min={0}
                max={100}
                value={progress}
                onChange={(e) => setProgress(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
                disabled={!canEdit}
                className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-sm text-center disabled:bg-slate-100"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Notas / Observaciones</label>
          <textarea
            rows={2}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            disabled={!canEdit}
            placeholder="Detalles técnicos, materiales clave, observaciones..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none disabled:bg-slate-100"
          />
        </div>

        {/* Sección de Personal Asignado */}
        <div className="border border-slate-200 rounded-xl p-3.5 space-y-3 bg-slate-50/70">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wide">
              Personal asignado ({selectedChips.length})
            </label>
            {canEdit && (
              <button
                type="button"
                onClick={onOpenPersonnelManager}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800"
              >
                <Plus className="h-3.5 w-3.5" /> Administrar catálogo de personal
              </button>
            )}
          </div>

          {selectedChips.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {selectedChips.map((c) => (
                <span
                  key={c.key}
                  className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border ${
                    c.type === 'personnel'
                      ? 'bg-amber-50 text-amber-900 border-amber-200'
                      : 'bg-blue-50 text-blue-900 border-blue-200'
                  }`}
                >
                  {c.type === 'personnel' ? (
                    <HardHat className="h-3 w-3 text-amber-600" />
                  ) : (
                    <UserIcon className="h-3 w-3 text-blue-600" />
                  )}
                  {c.label}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={c.onRemove}
                      className="hover:text-red-600 ml-0.5"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}

          {canEdit && (
            <>
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={assigneeSearch}
                  onChange={(e) => setAssigneeSearch(e.target.value)}
                  placeholder="Filtrar personal de obra o usuarios..."
                  className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                  <div className="text-[11px] font-bold text-amber-700 uppercase mb-1.5 flex items-center gap-1">
                    <HardHat className="h-3.5 w-3.5" /> Personal de obra
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1">
                    {filteredPersonnel.length === 0 ? (
                      <p className="text-xs text-slate-400 py-2 text-center">Sin personal cargado</p>
                    ) : (
                      filteredPersonnel.map((p) => {
                        const checked = selectedPersonnelIds.includes(p.id);
                        return (
                          <label
                            key={p.id}
                            className={`flex items-center gap-2 px-2 py-1 rounded cursor-pointer text-xs ${
                              checked ? 'bg-amber-50 text-amber-900 font-medium' : 'hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => togglePersonnel(p.id)}
                              className="rounded accent-amber-600"
                            />
                            <span className="truncate">{p.name}</span>
                            {p.roleTitle && (
                              <span className="text-[10px] text-slate-400 truncate ml-auto">{p.roleTitle}</span>
                            )}
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                  <div className="text-[11px] font-bold text-blue-700 uppercase mb-1.5 flex items-center gap-1">
                    <UserIcon className="h-3.5 w-3.5" /> Usuarios de la app
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1">
                    {filteredUsers.length === 0 ? (
                      <p className="text-xs text-slate-400 py-2 text-center">Sin usuarios</p>
                    ) : (
                      filteredUsers.map((u) => {
                        const checked = selectedUserIds.includes(u.id);
                        const fullName = `${u.name} ${u.lastName || ''}`.trim();
                        return (
                          <label
                            key={u.id}
                            className={`flex items-center gap-2 px-2 py-1 rounded cursor-pointer text-xs ${
                              checked ? 'bg-blue-50 text-blue-900 font-medium' : 'hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleUser(u.id)}
                              className="rounded accent-blue-600"
                            />
                            <span className="truncate">{fullName}</span>
                            {u.rol?.name && (
                              <span className="text-[10px] text-slate-400 truncate ml-auto">{u.rol.name}</span>
                            )}
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <div>
            {task && canEdit && onDelete && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" /> Eliminar
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {canEdit ? 'Cancelar' : 'Cerrar'}
            </button>
            {canEdit && (
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? 'Guardando...' : task ? 'Guardar cambios' : 'Crear actividad'}
              </button>
            )}
          </div>
        </div>
      </form>
    </Modal>
  );
}
