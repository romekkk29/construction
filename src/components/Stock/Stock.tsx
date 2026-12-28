import React, { useState, useEffect } from "react";
import { apiClient } from "./../../api";
import { useAuth } from "../Login/ProtectedRoute";
import { Project, ProjectStock, StockConsumption } from "@/src/backend/types";
import { Warehouse, History, MinusCircle, FileDown } from "lucide-react";
import Modal from "../Styles/Modal";

const STOCK_EDIT_ROLES = [1, 2, 3];
const PAGE_SIZE = 10;

const formatQty = (value: any) => {
  const number = parseFloat(value);
  if (isNaN(number)) return "0";
  return number.toLocaleString('es-AR', { maximumFractionDigits: 2 });
};

const formatDateTime = (value: string | null | undefined) => {
  if (!value) return '—';
  const date = new Date(value);
  return isNaN(date.getTime()) ? '—' : date.toLocaleString('es-AR');
};

export default function StockComponent() {
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [stocks, setStocks] = useState<ProjectStock[]>([]);
  const [loading, setLoading] = useState(false);
  const [showConsumed, setShowConsumed] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const [consumeItem, setConsumeItem] = useState<ProjectStock | null>(null);
  const [consumeQty, setConsumeQty] = useState<string>("");
  const [consumeDetail, setConsumeDetail] = useState<string>("");
  const [saving, setSaving] = useState(false);

  const [historyItem, setHistoryItem] = useState<ProjectStock | null>(null);
  const [history, setHistory] = useState<StockConsumption[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const canConsume = STOCK_EDIT_ROLES.includes(user?.role_id);

  useEffect(() => {
    const loadProjects = async () => {
      try {
        const all = await apiClient.projects.list();
        let filtered = all;
        if (user?.role_id === 2 || user?.role_id === 3) {
          filtered = (all as any[]).filter((p: any) => p.projectManager === user?.id || p.generalManager === user?.id);
        }
        setProjects(filtered);
      } catch (err) {
        console.error(err);
      }
    };
    loadProjects();
  }, [user]);

  useEffect(() => {
    const loadStock = async () => {
      setLoading(true);
      try {
        const projectId = selectedProjectId ? parseInt(selectedProjectId, 10) : undefined;
        setStocks(await apiClient.stock.list(projectId));
      } catch (err: any) {
        alert(err.message || "Error al cargar stock");
      } finally {
        setLoading(false);
      }
    };
    loadStock();
  }, [selectedProjectId]);

  const openConsume = (item: ProjectStock) => {
    setConsumeItem(item);
    setConsumeQty("");
    setConsumeDetail("");
  };

  const handleConsume = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consumeItem) return;
    const qty = parseFloat(consumeQty);
    if (isNaN(qty) || qty <= 0) {
      alert("Indique una cantidad mayor a 0");
      return;
    }
    if (qty > consumeItem.quantity) {
      alert(`La cantidad supera el stock disponible (${formatQty(consumeItem.quantity)})`);
      return;
    }
    setSaving(true);
    try {
      const res = await apiClient.stock.consume(consumeItem.id, qty, consumeDetail);
      setStocks(prev => prev.map(s => s.id === res.id ? { ...s, quantity: res.quantity, lastUpdated: res.lastUpdated } : s));
      setConsumeItem(null);
    } catch (err: any) {
      alert(err.message || "Error al registrar consumo");
    } finally {
      setSaving(false);
    }
  };

  const openHistory = async (item: ProjectStock) => {
    setHistoryItem(item);
    setHistory([]);
    setHistoryLoading(true);
    try {
      setHistory(await apiClient.stock.consumptions(item.id));
    } catch (err: any) {
      alert(err.message || "Error al cargar historial");
    } finally {
      setHistoryLoading(false);
    }
  };

  const term = search.trim().toLowerCase();
  const filteredStocks = stocks.filter(s =>
    (showConsumed || s.quantity > 0) &&
    (!term || `${s.code ?? ''} ${s.detail ?? ''}`.toLowerCase().includes(term))
  );
  const totalPages = Math.max(1, Math.ceil(filteredStocks.length / PAGE_SIZE));
  const visibleStocks = filteredStocks.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const handleDownloadPdf = async () => {
    if (!selectedProjectId) {
      alert("Seleccione una obra para descargar el informe");
      return;
    }
    setDownloadingPdf(true);
    try {
      const [{ default: jsPDF }, autoTableModule] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable'),
      ]);
      const autoTable = (autoTableModule as any).default ?? (autoTableModule as any).autoTable;
      const project = projects.find(p => p.id === parseInt(selectedProjectId, 10));
      const doc = new jsPDF();

      doc.setFontSize(16);
      doc.text('Informe de stock por obra', 14, 18);
      doc.setFontSize(11);
      doc.setTextColor(30);
      doc.text(`Obra: ${project?.name ?? selectedProjectId}`, 14, 27);
      doc.setFontSize(9);
      doc.setTextColor(100);
      doc.text(`Generado: ${new Date().toLocaleString('es-AR')}`, 14, 33);
      let startY = 40;
      if (term) {
        doc.text(`Filtro aplicado: "${search.trim()}"`, 14, 39);
        startY = 45;
      }
      if (showConsumed) {
        doc.text('Incluye materiales consumidos (sin stock)', 14, term ? 45 : 39);
        startY += 6;
      }

      autoTable(doc, {
        startY,
        head: [['Código', 'Insumo', 'Cantidad', 'Unidad', 'Última actualización']],
        body: filteredStocks.map(s => [
          s.code ?? '—',
          s.detail ?? '—',
          formatQty(s.quantity),
          s.unit,
          formatDateTime(s.lastUpdated),
        ]),
        styles: { fontSize: 8 },
        headStyles: { fillColor: [30, 41, 59] },
      });

      const safeName = (project?.name ?? 'obra').replace(/[^\w-]+/g, '_');
      doc.save(`informe_stock_${safeName}.pdf`);
    } catch (err: any) {
      alert(err.message || 'Error al generar el informe');
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
          <Warehouse className="h-5 w-5 text-blue-600" /> Stock por obra
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            placeholder="Buscar insumo..."
            className="text-xs p-2 rounded-lg border border-slate-200 bg-white focus:ring-1 focus:ring-blue-400 outline-none w-48"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
          />
          <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showConsumed}
              onChange={(e) => { setShowConsumed(e.target.checked); setCurrentPage(1); }}
              className="rounded border-slate-300 accent-blue-600"
            />
            Ver consumidos
          </label>
          <select
            className="text-xs p-2 rounded-lg border border-slate-200 bg-white focus:ring-1 focus:ring-blue-400 outline-none"
            value={selectedProjectId}
            onChange={(e) => { setSelectedProjectId(e.target.value); setCurrentPage(1); }}
          >
            <option value="">Todas las obras</option>
            {projects.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <button
            onClick={handleDownloadPdf}
            disabled={!selectedProjectId || downloadingPdf}
            title={selectedProjectId ? 'Descargar informe PDF de la obra seleccionada' : 'Seleccione una obra para descargar el informe'}
            className="flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg bg-slate-900 text-white font-semibold hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <FileDown className="h-3.5 w-3.5" /> {downloadingPdf ? 'Generando...' : 'Informe PDF'}
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[800px]">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr className="text-[10px] font-extrabold text-slate-500 uppercase">
                <th className="px-4 py-3">Obra</th>
                <th className="px-4 py-3">Código</th>
                <th className="px-4 py-3">Insumo</th>
                <th className="px-4 py-3 text-right">Stock</th>
                <th className="px-4 py-3">Última actualización</th>
                <th className="px-4 py-3 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={6} className="p-8 text-center text-sm text-slate-500">Cargando...</td></tr>
              )}
              {!loading && visibleStocks.length === 0 && (
                <tr><td colSpan={6} className="p-8 text-center text-sm text-slate-500">
                  {stocks.length === 0 ? 'No hay stock registrado' : 'Sin resultados para los filtros aplicados'}
                </td></tr>
              )}
              {!loading && visibleStocks.map(item => (
                <tr key={item.id} className="border-b border-slate-100 hover:bg-slate-50 text-xs">
                  <td className="px-4 py-3 font-medium text-slate-700">{item.projectName}</td>
                  <td className="px-4 py-3 text-slate-500">{item.code}</td>
                  <td className="px-4 py-3 font-bold text-slate-800">{item.detail}</td>
                  <td className={`px-4 py-3 text-right font-bold ${item.quantity > 0 ? 'text-slate-900' : 'text-rose-600'}`}>
                    {formatQty(item.quantity)} <span className="text-[10px] font-normal text-slate-500">{item.unit}</span>
                  </td>
                  <td className="px-4 py-3 text-slate-500">{formatDateTime(item.lastUpdated)}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-center gap-2">
                      {canConsume && (
                        <button
                          onClick={() => openConsume(item)}
                          disabled={item.quantity <= 0}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 font-semibold hover:bg-amber-100 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <MinusCircle className="h-3.5 w-3.5" /> Consumir
                        </button>
                      )}
                      <button
                        onClick={() => openHistory(item)}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 font-semibold hover:bg-slate-200"
                      >
                        <History className="h-3.5 w-3.5" /> Historial
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filteredStocks.length > PAGE_SIZE && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-slate-100 bg-slate-50">
            <span className="text-xs text-slate-500">
              Mostrando {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filteredStocks.length)} de {filteredStocks.length}
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1 text-xs rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >← Anterior</button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                <button
                  key={page}
                  onClick={() => setCurrentPage(page)}
                  className={`px-3 py-1 text-xs rounded-lg border transition-colors ${
                    page === currentPage
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white border-slate-200 hover:bg-slate-100 text-slate-600'
                  }`}
                >{page}</button>
              ))}
              <button
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="px-3 py-1 text-xs rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >Siguiente →</button>
            </div>
          </div>
        )}
      </div>

      <Modal isOpen={!!consumeItem} onClose={() => setConsumeItem(null)} title="Registrar consumo" zIndex={50}>
        {consumeItem && (
          <form onSubmit={handleConsume} className="space-y-4">
            <div className="text-sm text-slate-600">
              <p><span className="font-semibold text-slate-800">{consumeItem.detail}</span> — {consumeItem.projectName}</p>
              <p>Stock disponible: <span className="font-bold text-slate-900">{formatQty(consumeItem.quantity)} {consumeItem.unit}</span></p>
            </div>
            <div className="space-y-1">
              <label className="text-sm font-semibold text-slate-700">Cantidad consumida</label>
              <input
                type="number"
                step="any"
                min="0"
                max={consumeItem.quantity}
                required
                autoFocus
                value={consumeQty}
                onChange={(e) => setConsumeQty(e.target.value)}
                className="w-full rounded-xl border border-slate-200 p-2.5 outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-semibold text-slate-700">Detalle (opcional)</label>
              <textarea
                value={consumeDetail}
                onChange={(e) => setConsumeDetail(e.target.value)}
                rows={2}
                className="w-full rounded-xl border border-slate-200 p-2.5 outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex justify-end gap-2 pt-4 border-t">
              <button type="button" onClick={() => setConsumeItem(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-semibold text-slate-600 hover:bg-slate-50">
                Cancelar
              </button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-slate-900 text-white font-semibold hover:bg-slate-800 disabled:opacity-50">
                {saving ? 'Guardando...' : 'Registrar consumo'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal isOpen={!!historyItem} onClose={() => setHistoryItem(null)} title="Historial de consumos" zIndex={50}>
        {historyItem && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              <span className="font-semibold text-slate-800">{historyItem.detail}</span> — {historyItem.projectName}
            </p>
            {historyLoading && <p className="text-sm text-slate-500 text-center py-6">Cargando...</p>}
            {!historyLoading && history.length === 0 && (
              <p className="text-sm text-slate-500 text-center py-6">Sin consumos registrados</p>
            )}
            {!historyLoading && history.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr className="text-[10px] font-extrabold text-slate-500 uppercase">
                      <th className="px-3 py-2">Fecha</th>
                      <th className="px-3 py-2">Usuario</th>
                      <th className="px-3 py-2 text-right">Cantidad</th>
                      <th className="px-3 py-2 text-right">Stock antes → después</th>
                      <th className="px-3 py-2">Detalle</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map(h => (
                      <tr key={h.id} className="border-b border-slate-100">
                        <td className="px-3 py-2 text-slate-600 whitespace-nowrap">{formatDateTime(h.createdAt)}</td>
                        <td className="px-3 py-2 text-slate-700">{h.userName || '—'}</td>
                        <td className="px-3 py-2 text-right font-bold text-slate-900">{formatQty(h.quantity)} {historyItem.unit}</td>
                        <td className="px-3 py-2 text-right text-slate-500 whitespace-nowrap">{formatQty(h.quantityBefore)} → {formatQty(h.quantityAfter)}</td>
                        <td className="px-3 py-2 text-slate-600">{h.detail || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
