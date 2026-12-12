import React, { useState } from 'react';
import { PlanningPersonnel } from '@/src/backend/types';
import { apiClient } from '../../api';
import Modal from '../Styles/Modal';
import { Plus, Pencil, Trash2, Search, HardHat, Phone, Check, X } from 'lucide-react';

interface PersonnelModalProps {
  isOpen: boolean;
  onClose: () => void;
  personnel: PlanningPersonnel[];
  onChanged: () => Promise<void> | void;
}

export default function PersonnelModal({
  isOpen,
  onClose,
  personnel,
  onChanged,
}: PersonnelModalProps) {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setRoleTitle('');
    setPhone('');
    setNotes('');
  };

  const startEdit = (p: PlanningPersonnel) => {
    setEditingId(p.id);
    setName(p.name);
    setRoleTitle(p.roleTitle || '');
    setPhone(p.phone || '');
    setNotes(p.notes || '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      alert('El nombre es obligatorio');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        roleTitle: roleTitle.trim(),
        phone: phone.trim(),
        notes: notes.trim(),
      };
      if (editingId) {
        await apiClient.personnel.update(editingId, payload);
      } else {
        await apiClient.personnel.create(payload);
      }
      resetForm();
      await onChanged();
    } catch (err: any) {
      alert(err?.message || 'Error al guardar personal');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: PlanningPersonnel) => {
    if (!window.confirm(`¿Eliminar a "${p.name}" del catálogo de personal?`)) return;
    try {
      await apiClient.personnel.delete(p.id);
      if (editingId === p.id) resetForm();
      await onChanged();
    } catch (err: any) {
      alert(err?.message || 'Error al eliminar personal');
    }
  };

  const term = search.trim().toLowerCase();
  const filtered = term
    ? personnel.filter((p) =>
        `${p.name} ${p.roleTitle || ''} ${p.phone || ''}`.toLowerCase().includes(term)
      )
    : personnel;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Catálogo de Personal de Obra" zIndex={60}>
      <div className="space-y-5">
        <form onSubmit={handleSubmit} className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-700 flex items-center gap-2">
              <HardHat className="h-4 w-4 text-blue-600" />
              {editingId ? 'Editar personal' : 'Agregar personal de obra'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-slate-500 hover:text-slate-700 flex items-center gap-1"
              >
                <X className="h-3.5 w-3.5" /> Cancelar edición
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Nombre y Apellido *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Juan Pérez"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Oficio / Especialidad</label>
              <input
                type="text"
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="Ej: Albañil, Electricista, Capataz..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Teléfono</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Opcional"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Notas</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Cuadrilla, contratista, etc."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {editingId ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {saving ? 'Guardando...' : editingId ? 'Guardar cambios' : 'Agregar personal'}
            </button>
          </div>
        </form>

        <div className="space-y-3">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre u oficio..."
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          {filtered.length === 0 ? (
            <div className="text-center py-8 text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
              {personnel.length === 0
                ? 'Todavía no hay personal de obra cargado.'
                : 'No hay coincidencias para esa búsqueda.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-72 overflow-y-auto">
              {filtered.map((p) => (
                <div key={p.id} className="flex items-center justify-between px-4 py-2.5 hover:bg-slate-50">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-slate-800">{p.name}</span>
                      {p.roleTitle && (
                        <span className="text-xs bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full font-medium">
                          {p.roleTitle}
                        </span>
                      )}
                    </div>
                    {(p.phone || p.notes) && (
                      <div className="text-xs text-slate-500 flex items-center gap-3 mt-0.5">
                        {p.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3 w-3" /> {p.phone}
                          </span>
                        )}
                        {p.notes && <span className="truncate">{p.notes}</span>}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0 ml-2">
                    <button
                      type="button"
                      onClick={() => startEdit(p)}
                      className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                      title="Editar"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p)}
                      className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg"
                      title="Eliminar"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
