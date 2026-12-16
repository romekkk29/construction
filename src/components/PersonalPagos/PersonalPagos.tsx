import React, { useState, useEffect, useCallback } from 'react';
import { apiClient } from '../../api';
import { Project, PersonnelJornalesSummary, PersonnelPayment } from '../../backend/types';
import { useAuth } from '../Login/ProtectedRoute';
import PaymentModal from './PaymentModal';
import {
  HardHat,
  Wallet,
  Plus,
  Loader2,
  ChevronDown,
  ChevronRight,
  Trash2,
  Users,
  Banknote,
  Building2,
} from 'lucide-react';

const EDIT_ROLES = [1, 2, 3, 4];

const formatDisplayDate = (iso?: string | null): string => {
  if (!iso) return '—';
  const [y, m, d] = String(iso).split('T')[0].split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
};

const fmtJ = (n: number) =>
  n.toLocaleString('es-AR', { maximumFractionDigits: 2 });

const fmtMoney = (n: number) =>
  `$${n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function PersonalPagosComponent() {
  const { user } = useAuth();
  const canEdit = EDIT_ROLES.includes(user?.role_id);

  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [tab, setTab] = useState<'personal' | 'pagos'>('personal');

  const [jornales, setJornales] = useState<PersonnelJornalesSummary[]>([]);
  const [payments, setPayments] = useState<PersonnelPayment[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [expandedPeople, setExpandedPeople] = useState<Set<string>>(new Set());
  const [expandedPayments, setExpandedPayments] = useState<Set<number>>(new Set());
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    apiClient.projects.list()
      .then((allProjects) => {
        let filtered = allProjects;
        if (user?.role_id === 2 || user?.role_id === 3) {
          filtered = (allProjects as any[]).filter(
            (p: any) => p.projectManager === user?.id || p.generalManager === user?.id
          );
        }
        setProjects(filtered);
        if (filtered.length > 0) setProjectId(filtered[0].id);
      })
      .catch((err) => console.error('Error cargando obras:', err));
  }, [user]);

  const loadData = useCallback(async (pid: number) => {
    setLoadingData(true);
    try {
      const [j, pays] = await Promise.all([
        apiClient.personnelPayments.jornales(pid),
        apiClient.personnelPayments.list(pid),
      ]);
      setJornales(j);
      setPayments(pays);
    } catch (err) {
      console.error('Error cargando datos de personal y pagos:', err);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (projectId) {
      setExpandedPeople(new Set());
      setExpandedPayments(new Set());
      loadData(projectId);
    } else {
      setJornales([]);
      setPayments([]);
    }
  }, [projectId, loadData]);

  const togglePerson = (key: string) => {
    setExpandedPeople((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  const togglePayment = (id: number) => {
    setExpandedPayments((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const handleDeletePayment = async (p: PersonnelPayment) => {
    if (!window.confirm(`¿Eliminar el pago de ${fmtMoney(p.amount)} del ${formatDisplayDate(p.paymentDate)}? Los jornales volverán a estar pendientes.`)) return;
    try {
      await apiClient.personnelPayments.delete(p.id);
      if (projectId) await loadData(projectId);
    } catch (err: any) {
      alert(err?.message || 'Error al eliminar el pago');
    }
  };

  const filteredJornales = search.trim()
    ? jornales.filter((p) => `${p.name} ${p.roleTitle || ''}`.toLowerCase().includes(search.trim().toLowerCase()))
    : jornales;

  const totales = jornales.reduce(
    (acc, p) => ({
      worked: acc.worked + p.totalWorked,
      paid: acc.paid + p.totalPaid,
      pending: acc.pending + p.totalPending,
    }),
    { worked: 0, paid: 0, pending: 0 }
  );

  const totalPagado = payments.reduce((s, p) => s + p.amount, 0);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 shrink-0">
            <Wallet className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Personal y Pagos</h1>
            <p className="text-sm text-slate-500">
              Jornales trabajados por personal y registro de pagos imputados a cuentas de costo.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-slate-400" />
            <select
              value={projectId ?? ''}
              onChange={(e) => setProjectId(e.target.value ? Number(e.target.value) : null)}
              className="border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-[200px]"
            >
              <option value="">Seleccione una obra...</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          {canEdit && (
            <button
              onClick={() => setIsPayModalOpen(true)}
              disabled={!projectId}
              className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-4 py-2 rounded-xl flex items-center gap-2 shadow-lg shadow-blue-200 transition-all text-sm font-semibold"
            >
              <Plus className="h-4 w-4" />
              Registrar Pago
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
          onClick={() => setTab('personal')}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors ${
            tab === 'personal'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Users className="h-4 w-4" />
          Personal
        </button>
        <button
          onClick={() => setTab('pagos')}
          className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors ${
            tab === 'pagos'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Banknote className="h-4 w-4" />
          Pagos
        </button>
      </div>

      {!projectId && (
        <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-12 text-center text-sm text-slate-400">
          Seleccione una obra para ver el personal y sus pagos.
        </div>
      )}

      {/* TAB: PERSONAL */}
      {projectId && tab === 'personal' && (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4 text-xs font-bold uppercase tracking-wider text-slate-400">
              <span>Trabajados: <b className="text-slate-700">{fmtJ(totales.worked)}</b></span>
              <span>Pagados: <b className="text-emerald-600">{fmtJ(totales.paid)}</b></span>
              <span>Pendientes: <b className="text-amber-600">{fmtJ(totales.pending)}</b></span>
            </div>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar personal..."
              className="border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 w-56"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  <th className="text-left px-5 py-3.5 font-semibold text-slate-500 text-xs uppercase tracking-wider">Personal</th>
                  <th className="text-center px-5 py-3.5 font-semibold text-slate-500 text-xs uppercase tracking-wider">Días</th>
                  <th className="text-right px-5 py-3.5 font-semibold text-slate-500 text-xs uppercase tracking-wider">Jornales</th>
                  <th className="text-right px-5 py-3.5 font-semibold text-slate-500 text-xs uppercase tracking-wider">Pagados</th>
                  <th className="text-right px-5 py-3.5 font-semibold text-slate-500 text-xs uppercase tracking-wider">Pendientes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {loadingData && (
                  <tr>
                    <td colSpan={5} className="text-center py-12 text-slate-400">
                      <Loader2 className="h-8 w-8 mx-auto mb-2 animate-spin opacity-40" />
                      Cargando personal...
                    </td>
                  </tr>
                )}
                {!loadingData && filteredJornales.length === 0 && (
                  <tr>
                    <td colSpan={5} className="text-center py-12 text-slate-400">
                      <HardHat className="h-8 w-8 mx-auto mb-2 opacity-30" />
                      No hay personal para mostrar.
                    </td>
                  </tr>
                )}
                {!loadingData && filteredJornales.map((person) => {
                  const isOpen = expandedPeople.has(person.key);
                  const workedDays = person.days.filter((d) => d.worked > 0);
                  return (
                    <React.Fragment key={person.key}>
                      <tr
                        className={`hover:bg-slate-50/70 transition-colors ${workedDays.length ? 'cursor-pointer' : ''}`}
                        onClick={() => workedDays.length && togglePerson(person.key)}
                      >
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2">
                            {workedDays.length > 0 && (
                              isOpen
                                ? <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                                : <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" />
                            )}
                            <span className="font-semibold text-slate-800">{person.name}</span>
                            {person.roleTitle && (
                              <span className="text-xs bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full font-medium">
                                {person.roleTitle}
                              </span>
                            )}
                            {person.type === 'user' && (
                              <span className="text-xs bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full font-medium">
                                Usuario
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-4 text-center text-slate-600 tabular-nums">{workedDays.length}</td>
                        <td className="px-5 py-4 text-right font-semibold text-slate-800 tabular-nums">{fmtJ(person.totalWorked)}</td>
                        <td className="px-5 py-4 text-right text-emerald-700 font-semibold tabular-nums">{fmtJ(person.totalPaid)}</td>
                        <td className="px-5 py-4 text-right font-semibold tabular-nums">
                          <span className={person.totalPending > 0 ? 'text-amber-600' : 'text-slate-400'}>
                            {fmtJ(person.totalPending)}
                          </span>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={5} className="px-5 pb-4 pt-0 bg-slate-50/50">
                            <div className="flex flex-wrap gap-2 pl-6">
                              {workedDays.map((d) => {
                                const pending = Math.max(0, d.worked - d.paid);
                                return (
                                  <span
                                    key={d.workDate}
                                    title={`Trabajó ${fmtJ(d.worked)} jornales · pagado ${fmtJ(d.paid)}`}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border ${
                                      pending <= 0
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : d.paid > 0
                                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                                          : 'bg-white text-slate-600 border-slate-200'
                                    }`}
                                  >
                                    {formatDisplayDate(d.workDate)}
                                    <b>{fmtJ(d.worked)}j</b>
                                    {d.paid > 0 && <span className="opacity-75">· pag. {fmtJ(d.paid)}</span>}
                                  </span>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: PAGOS */}
      {projectId && tab === 'pagos' && (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-4 text-xs font-bold uppercase tracking-wider text-slate-400">
            <span>{payments.length} {payments.length === 1 ? 'pago' : 'pagos'}</span>
            <span>Total: <b className="text-slate-700">{fmtMoney(totalPagado)}</b></span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  <th className="text-left px-5 py-3.5 font-semibold text-slate-500 text-xs uppercase tracking-wider">Fecha</th>
                  <th className="text-left px-5 py-3.5 font-semibold text-slate-500 text-xs uppercase tracking-wider">Pagado a</th>
                  <th className="text-left px-5 py-3.5 font-semibold text-slate-500 text-xs uppercase tracking-wider">Cuenta de costo</th>
                  <th className="text-left px-5 py-3.5 font-semibold text-slate-500 text-xs uppercase tracking-wider">Detalle</th>
                  <th className="text-center px-5 py-3.5 font-semibold text-slate-500 text-xs uppercase tracking-wider">Personal</th>
                  <th className="text-right px-5 py-3.5 font-semibold text-slate-500 text-xs uppercase tracking-wider">Jornales</th>
                  <th className="text-right px-5 py-3.5 font-semibold text-slate-500 text-xs uppercase tracking-wider">Monto</th>
                  <th className="text-left px-5 py-3.5 font-semibold text-slate-500 text-xs uppercase tracking-wider">Registrado por</th>
                  {canEdit && <th className="text-center px-5 py-3.5 font-semibold text-slate-500 text-xs uppercase tracking-wider"></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {loadingData && (
                  <tr>
                    <td colSpan={9} className="text-center py-12 text-slate-400">
                      <Loader2 className="h-8 w-8 mx-auto mb-2 animate-spin opacity-40" />
                      Cargando pagos...
                    </td>
                  </tr>
                )}
                {!loadingData && payments.length === 0 && (
                  <tr>
                    <td colSpan={9} className="text-center py-12 text-slate-400">
                      <Banknote className="h-8 w-8 mx-auto mb-2 opacity-30" />
                      No hay pagos registrados en esta obra.
                    </td>
                  </tr>
                )}
                {!loadingData && payments.map((p) => {
                  const isOpen = expandedPayments.has(p.id);
                  const people = new Set((p.items || []).map((i) => i.name)).size;
                  return (
                    <React.Fragment key={p.id}>
                      <tr
                        className={`hover:bg-slate-50/70 transition-colors ${(p.items?.length ?? 0) > 0 ? 'cursor-pointer' : ''}`}
                        onClick={() => (p.items?.length ?? 0) > 0 && togglePayment(p.id)}
                      >
                        <td className="px-5 py-4 text-slate-600 tabular-nums whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            {(p.items?.length ?? 0) > 0 && (
                              isOpen
                                ? <ChevronDown className="h-4 w-4 text-slate-400" />
                                : <ChevronRight className="h-4 w-4 text-slate-400" />
                            )}
                            {formatDisplayDate(p.paymentDate)}
                          </div>
                        </td>
                        <td className="px-5 py-4 font-semibold text-slate-800">{p.paidTo || '—'}</td>
                        <td className="px-5 py-4 text-slate-600 max-w-[200px]">
                          <span className="line-clamp-2">{p.costAccountName || '—'}</span>
                        </td>
                        <td className="px-5 py-4 text-slate-600 max-w-[220px]">
                          <span className="line-clamp-2">{p.detail || '—'}</span>
                        </td>
                        <td className="px-5 py-4 text-center text-slate-600 tabular-nums">{people || '—'}</td>
                        <td className="px-5 py-4 text-right text-slate-700 font-semibold tabular-nums">
                          {(p.totalJornales ?? 0) > 0 ? fmtJ(p.totalJornales!) : '—'}
                        </td>
                        <td className="px-5 py-4 text-right font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                          {fmtMoney(p.amount)}
                        </td>
                        <td className="px-5 py-4 text-slate-500 whitespace-nowrap">{p.createdByName || '—'}</td>
                        {canEdit && (
                          <td className="px-5 py-4 text-center">
                            <button
                              onClick={(e) => { e.stopPropagation(); handleDeletePayment(p); }}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              title="Eliminar pago"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={9} className="px-5 pb-4 pt-0 bg-slate-50/50">
                            <div className="pl-6 space-y-1">
                              {Object.entries(
                                (p.items || []).reduce<Record<string, typeof p.items>>((acc, i) => {
                                  (acc[i.name || ''] = acc[i.name || ''] || []).push(i);
                                  return acc;
                                }, {})
                              ).map(([name, items]) => (
                                <div key={name} className="flex flex-wrap items-center gap-2 text-sm">
                                  <span className="font-semibold text-slate-700">{name}:</span>
                                  {(items || []).map((i) => (
                                    <span
                                      key={i.id}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs bg-white border border-slate-200 text-slate-600"
                                    >
                                      {formatDisplayDate(i.workDate)} · <b>{fmtJ(i.jornales)}j</b>
                                    </span>
                                  ))}
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <PaymentModal
        isOpen={isPayModalOpen}
        onClose={() => setIsPayModalOpen(false)}
        projects={projects}
        defaultProjectId={projectId}
        onSaved={async () => { if (projectId) await loadData(projectId); }}
      />
    </div>
  );
}
