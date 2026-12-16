import React, { useState, useEffect, useMemo } from 'react';
import { apiClient } from '../../api';
import { Project, CostAccount, PersonnelJornalesSummary } from '../../backend/types';
import { sortCostAccounts, accountLabel } from '../../utils/costAccounts';
import { X, Loader2, ChevronDown, ChevronRight, CalendarDays } from 'lucide-react';

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: Project[];
  defaultProjectId: number | null;
  onSaved: () => Promise<void> | void;
}

const toISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const formatDisplayDate = (iso: string): string => {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

const fmtJ = (n: number) =>
  n.toLocaleString('es-AR', { maximumFractionDigits: 2 });

const pendingOf = (d: { worked: number; paid: number }) => Math.max(0, d.worked - d.paid);

export default function PaymentModal({
  isOpen,
  onClose,
  projects,
  defaultProjectId,
  onSaved,
}: PaymentModalProps) {
  const [projectId, setProjectId] = useState<number | null>(defaultProjectId);
  const [costAccountId, setCostAccountId] = useState<number | ''>('');
  const [paymentDate, setPaymentDate] = useState<string>(toISODate(new Date()));
  const [paidTo, setPaidTo] = useState('');
  const [amount, setAmount] = useState('');
  const [detail, setDetail] = useState('');

  const [costAccounts, setCostAccounts] = useState<CostAccount[]>([]);
  const [jornales, setJornales] = useState<PersonnelJornalesSummary[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // personKey -> workDate -> jornales seleccionados
  const [selection, setSelection] = useState<Record<string, Record<string, number>>>({});
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setProjectId(defaultProjectId);
      setCostAccountId('');
      setPaymentDate(toISODate(new Date()));
      setPaidTo('');
      setAmount('');
      setDetail('');
      setSelection({});
      setExpanded(new Set());
      setFormError('');
    }
  }, [isOpen, defaultProjectId]);

  useEffect(() => {
    if (!isOpen || !projectId) {
      setCostAccounts([]);
      setJornales([]);
      return;
    }
    let cancelled = false;
    setLoadingData(true);
    Promise.all([
      apiClient.costAccounts.list(projectId),
      apiClient.personnelPayments.jornales(projectId),
    ])
      .then(([accounts, summary]) => {
        if (cancelled) return;
        setCostAccounts(accounts);
        setJornales(summary);
      })
      .catch((err) => console.error('Error cargando datos del pago:', err))
      .finally(() => { if (!cancelled) setLoadingData(false); });
    return () => { cancelled = true; };
  }, [isOpen, projectId]);

  const pendingPeople = useMemo(
    () => jornales.filter((p) => p.totalPending > 0),
    [jornales]
  );

  const selectedCount = useMemo(() => {
    let people = 0;
    let total = 0;
    for (const days of Object.values(selection)) {
      const vals = Object.values(days).filter((v) => v > 0);
      if (vals.length) people += 1;
      total += vals.reduce((s, v) => s + v, 0);
    }
    return { people, total };
  }, [selection]);

  const toggleExpand = (key: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  const setDayValue = (personKey: string, workDate: string, value: number, max: number) => {
    const v = Math.min(max, Math.max(0, Math.round(value * 1000) / 1000));
    setSelection((prev) => {
      const next = { ...prev, [personKey]: { ...(prev[personKey] || {}) } };
      if (v <= 0) delete next[personKey][workDate];
      else next[personKey][workDate] = v;
      if (Object.keys(next[personKey]).length === 0) delete next[personKey];
      return next;
    });
  };

  const toggleDay = (personKey: string, workDate: string, pending: number) => {
    const isSelected = selection[personKey]?.[workDate] !== undefined;
    setDayValue(personKey, workDate, isSelected ? 0 : pending, pending);
  };

  const personSelectedDays = (key: string) => Object.keys(selection[key] || {}).length;

  const togglePerson = (person: PersonnelJornalesSummary) => {
    const pendingDays = person.days.filter((d) => pendingOf(d) > 0);
    setSelection((prev) => {
      const next = { ...prev };
      if (next[person.key] && Object.keys(next[person.key]).length > 0) {
        delete next[person.key];
      } else {
        next[person.key] = {};
        for (const d of pendingDays) next[person.key][d.workDate] = pendingOf(d);
      }
      return next;
    });
    setExpanded((prev) => new Set(prev).add(person.key));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) { setFormError('Debe seleccionar una obra.'); return; }
    if (!costAccountId) { setFormError('Debe seleccionar una cuenta de costo.'); return; }
    const amountNum = Number(amount);
    if (!amount || isNaN(amountNum) || amountNum <= 0) {
      setFormError('El monto debe ser un número mayor a 0.');
      return;
    }

    const items: { personnelId?: number; userId?: number; workDate: string; jornales: number }[] = [];
    for (const person of jornales) {
      const days = selection[person.key];
      if (!days) continue;
      for (const [workDate, j] of Object.entries(days)) {
        if (j > 0) {
          items.push({
            personnelId: person.personnelId,
            userId: person.userId,
            workDate,
            jornales: j,
          });
        }
      }
    }

    setSubmitting(true);
    try {
      await apiClient.personnelPayments.create({
        projectId,
        costAccountId: Number(costAccountId),
        amount: amountNum,
        paidTo: paidTo.trim() || undefined,
        detail: detail.trim() || undefined,
        paymentDate,
        items,
      });
      await onSaved();
      onClose();
    } catch (err: any) {
      setFormError(err?.message ?? 'Error al registrar el pago.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
        <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100">
          <h3 className="text-lg font-bold text-slate-800">Registrar Pago de Personal</h3>
          <button onClick={onClose} className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-400 transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-5 flex flex-col gap-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                Obra <span className="text-red-500">*</span>
              </label>
              <select
                value={projectId ?? ''}
                onChange={(e) => {
                  setProjectId(e.target.value ? Number(e.target.value) : null);
                  setCostAccountId('');
                  setSelection({});
                }}
                className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Seleccione una obra...</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                Cuenta de costo <span className="text-red-500">*</span>
              </label>
              <select
                value={costAccountId}
                onChange={(e) => setCostAccountId(e.target.value ? Number(e.target.value) : '')}
                disabled={!projectId || loadingData}
                className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
              >
                <option value="">
                  {!projectId ? 'Primero seleccione una obra' : 'Seleccione una cuenta...'}
                </option>
                {sortCostAccounts(costAccounts).map((c) => (
                  <option key={c.id} value={c.id}>{accountLabel(c)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                Fecha de pago
              </label>
              <input
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                Monto <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                step="0.01"
                min="0"
                placeholder="0.00"
                className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 placeholder-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                Pagado a
              </label>
              <input
                type="text"
                value={paidTo}
                onChange={(e) => setPaidTo(e.target.value)}
                placeholder="Encargado de cuadrilla / persona..."
                className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 placeholder-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                Detalle
              </label>
              <input
                type="text"
                value={detail}
                onChange={(e) => setDetail(e.target.value)}
                placeholder="Motivo del pago, semana, trabajo realizado..."
                className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 placeholder-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Selección de jornales */}
          <div className="border border-slate-200 rounded-xl">
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 rounded-t-xl flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-700 flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-blue-600" />
                Jornales a pagar
              </h4>
              <span className="text-xs font-semibold text-slate-500">
                {selectedCount.people} {selectedCount.people === 1 ? 'persona' : 'personas'} · {fmtJ(selectedCount.total)} jornales
              </span>
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
              {!projectId && (
                <p className="text-center py-8 text-sm text-slate-400">Seleccione una obra para ver el personal.</p>
              )}
              {projectId && loadingData && (
                <p className="text-center py-8 text-sm text-slate-400">
                  <Loader2 className="h-5 w-5 mx-auto mb-1 animate-spin opacity-40" />
                  Cargando jornales...
                </p>
              )}
              {projectId && !loadingData && pendingPeople.length === 0 && (
                <p className="text-center py-8 text-sm text-slate-400">
                  No hay personal con jornales pendientes de pago en esta obra.
                </p>
              )}
              {projectId && !loadingData && pendingPeople.map((person) => {
                const selDays = personSelectedDays(person.key);
                const isOpen = expanded.has(person.key);
                return (
                  <div key={person.key}>
                    <div className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                      <input
                        type="checkbox"
                        checked={selDays > 0}
                        onChange={() => togglePerson(person)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <button type="button" onClick={() => toggleExpand(person.key)} className="flex-1 flex items-center gap-2 text-left min-w-0">
                        {isOpen ? <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" /> : <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />}
                        <span className="font-semibold text-sm text-slate-800 truncate">{person.name}</span>
                        {person.roleTitle && (
                          <span className="text-xs bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full font-medium shrink-0">
                            {person.roleTitle}
                          </span>
                        )}
                      </button>
                      <span className="text-xs text-slate-500 whitespace-nowrap">
                        Pendiente: <b className="text-slate-700">{fmtJ(person.totalPending)}</b>
                      </span>
                    </div>
                    {isOpen && (
                      <div className="px-4 pb-3 pl-11 space-y-1.5">
                        {person.days.filter((d) => d.worked > 0).map((d) => {
                          const pending = pendingOf(d);
                          const checked = selection[person.key]?.[d.workDate] !== undefined;
                          return (
                            <div key={d.workDate} className="flex items-center gap-3 text-sm">
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={pending <= 0}
                                onChange={() => toggleDay(person.key, d.workDate, pending)}
                                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 disabled:opacity-40"
                              />
                              <span className="text-slate-700 w-24 tabular-nums">{formatDisplayDate(d.workDate)}</span>
                              <span className="text-xs text-slate-400">
                                trabajó {fmtJ(d.worked)}{d.paid > 0 ? ` · pagado ${fmtJ(d.paid)}` : ''}
                              </span>
                              {pending > 0 ? (
                                checked && (
                                  <input
                                    type="number"
                                    value={selection[person.key][d.workDate]}
                                    onChange={(e) => setDayValue(person.key, d.workDate, Number(e.target.value), pending)}
                                    step="0.25"
                                    min="0"
                                    max={pending}
                                    className="w-20 border border-slate-200 rounded-lg px-2 py-1 text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                  />
                                )
                              ) : (
                                <span className="text-[10px] font-bold uppercase text-emerald-600 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                  Pagado
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {formError && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">{formError}</p>
          )}

          <div className="flex justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow-lg shadow-blue-200 transition-all"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? 'Guardando...' : 'Registrar pago'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
