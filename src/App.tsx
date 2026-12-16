
import React, { useState, useEffect, useRef } from 'react';
import { 
  LayoutDashboard, 
  Construction, 
  ClipboardList, 
  TrendingUp, 
  Menu, 
  X,
  Plus,
  BrainCircuit,
  Bell,
  Warehouse,
  Loader2,
  ArrowLeft,
  Database,
  User,
  Zap,
  HardDrive,
  Package,
  ArrowRight,
  CheckCircle2,
  Clock,
  Truck,
  AlertCircle,
  Pencil,
  Trash2,
  Users,
  CreditCard,
  Wallet,
  History,
  Building2,
  Receipt,
  PieChart,
  BookOpen,
  BarChart2,
  CalendarRange
} from 'lucide-react';

import UsersComponent from "./components/Users/Users"
import { ViewType, Project, Supply, ProjectStock, NIOStatus, CostAccount } from './backend/types';
import ObraComponent from './components/Obra/Obra';
import SupliesComponent from './components/InsumoServicio/Insumos';
import NioComponent from './components/NIO/Nio'
import NioDefectComponent from './components/NIO/NioDefect';
import NioHistoryComponent from './components/NIO/NioHistory';
import StockComponent from './components/Stock/Stock';
import PlanningComponent from './components/Planning/Planning';
import PersonalPagosComponent from './components/PersonalPagos/PersonalPagos';
import Header from './components/Styles/Header';
import SidebarItem from './components/Styles/SideBarItem';
import { useAuth } from './components/Login/ProtectedRoute';


import TrazaComponent from './components/Traza/Traza';
import DashBoardComponent from './components/Dashboard/Dashboard';
import PagosIntangiblesComponent from './components/PagosIntangibles/PagosIntangibles';
import ClientePagosComponent from './components/Cliente/ClientePagos';
import ClienteAvancesComponent from './components/Cliente/ClienteAvances';
import ClienteFacturasComponent from './components/Cliente/ClienteFacturas';
import ClientePresupuestoComponent from './components/Cliente/ClientePresupuesto';
import LibroObraComponent from './components/LibroObra/LibroObra';
import AvanceCertificadoComponent from './components/Cliente/AvanceCertificado';


// --- Main App ---

export default function App() {
  const { user } = useAuth();
  const [activeView, setActiveView] = useState<ViewType>(user?.role_id === 8 ? 'clientePagos' : 'nio');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('logicost_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('logicost_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  };
  const renderDashboard = () => (
        <DashBoardComponent></DashBoardComponent>
  )
  const renderTraza = () => (
        <TrazaComponent></TrazaComponent>
  ) 
  const renderProjects = () => (
      <ObraComponent></ObraComponent>
  );
  const renderUsers = () => (
    <UsersComponent></UsersComponent>
  )
  const renderSupplies = () => (
    <SupliesComponent></SupliesComponent>
  )
  const renderNio = () => (
    <NioComponent></NioComponent>
  )
  const renderDefect = () => (
    <NioDefectComponent></NioDefectComponent>
  )
  const renderNioHistory = () => (
    <NioHistoryComponent></NioHistoryComponent>
  )
  const renderPagosIntangibles = () => (
    <PagosIntangiblesComponent />
  )
  const renderClientePagos = () => <ClientePagosComponent />;
  const renderClienteAvances = () => <ClienteAvancesComponent />;
  const renderClienteFacturas = () => <ClienteFacturasComponent />;
  const renderClientePresupuesto = () => <ClientePresupuestoComponent />;
  const renderLibroObra = () => <LibroObraComponent />;
  const renderAvanceCertificado = () => <AvanceCertificadoComponent />;

  const isCliente = user?.role_id === 8;

  const renderCurrentView = () => {
    switch (activeView) {
      case 'dashboard': return renderDashboard();
      case 'nioDefect': return renderDefect();
      case 'nioHistory': return renderNioHistory();
      case 'projects': return renderProjects();
      case 'supplies': return renderSupplies();
      case 'stock': return isCliente ? renderClientePagos() : <StockComponent />;
      case 'planning': return isCliente ? renderClientePagos() : <PlanningComponent />;
      case 'personalPagos': return isCliente ? renderClientePagos() : <PersonalPagosComponent />;
      case 'users': return renderUsers();
      case 'nio': return renderNio();
      case 'traza': return renderTraza();
      case 'pagosIntangibles': return renderPagosIntangibles();
      case 'clientePagos': return renderClientePagos();
      case 'clienteAvances': return renderClienteAvances();
      case 'clienteFacturas': return renderClienteFacturas();
      case 'clientePresupuesto': return renderClientePresupuesto();
      case 'libroObra': return renderLibroObra();
      case 'avanceCertificado': return renderAvanceCertificado();
      default: return isCliente ? renderClientePagos() : renderNio();
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Header
        onOpenSidebar={() => setSidebarOpen(true)}
        sidebarCollapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebarCollapsed}
      />
      <div className="flex h-[calc(100vh-4rem)]">
        {!sidebarCollapsed && (
          <aside className="hidden md:flex w-72 shrink-0 flex-col border-r bg-white p-4 gap-2 overflow-y-auto">
          {isCliente ? (
            <>
{/*               <SidebarItem icon={Wallet} label="Pagos Clientes" active={activeView === 'clientePagos'} onClick={() => setActiveView('clientePagos')} />
 */}              <SidebarItem icon={Building2} label="Reportes de Obra" active={activeView === 'clienteAvances'} onClick={() => setActiveView('clienteAvances')} />
              <SidebarItem icon={Receipt} label="Documentos" active={activeView === 'clienteFacturas'} onClick={() => setActiveView('clienteFacturas')} />
              <SidebarItem icon={PieChart} label="Avance del Presupuesto" active={activeView === 'clientePresupuesto'} onClick={() => setActiveView('clientePresupuesto')} />
              <SidebarItem icon={BarChart2} label="Avance Certificado" active={activeView === 'avanceCertificado'} onClick={() => setActiveView('avanceCertificado')} />
            </>
          ) : (
            <>
              <SidebarItem icon={ClipboardList} label="Pizarra NIO" active={activeView === 'nio'} onClick={() => setActiveView('nio')} />
              <SidebarItem icon={AlertCircle} label="NIO Defectuosa" active={activeView === 'nioDefect'} onClick={() => { setActiveView('nioDefect') }} />
              <SidebarItem icon={History} label="Historial NIOs" active={activeView === 'nioHistory'} onClick={() => setActiveView('nioHistory')} />
              <SidebarItem icon={Construction} label="Obras y Presupuestos" active={activeView === 'projects'} onClick={() => setActiveView('projects')} />
              <SidebarItem icon={CalendarRange} label="Planning" active={activeView === 'planning'} onClick={() => setActiveView('planning')} />
              <SidebarItem icon={Wallet} label="Personal y Pagos" active={activeView === 'personalPagos'} onClick={() => setActiveView('personalPagos')} />
              {user.role_id !== 2 && user.role_id !== 3 &&
                <SidebarItem icon={CreditCard} label="Pagos de Intangibles" active={activeView === 'pagosIntangibles'} onClick={() => setActiveView('pagosIntangibles')} />
              }
              <SidebarItem icon={Package} label="Logística y compras" active={activeView === 'supplies'} onClick={() => setActiveView('supplies')} />
              <SidebarItem icon={Warehouse} label="Stock" active={activeView === 'stock'} onClick={() => setActiveView('stock')} />
              <SidebarItem icon={LayoutDashboard} label="Dashboard" active={activeView === 'dashboard'} onClick={() => setActiveView('dashboard')} />
              <SidebarItem icon={TrendingUp} label="Trazabilidad" active={activeView === 'traza'} onClick={() => setActiveView('traza')} />
              <SidebarItem icon={BookOpen} label="Libro de Obra" active={activeView === 'libroObra'} onClick={() => setActiveView('libroObra')} />
              {user.role_id==1?        
              <SidebarItem icon={Users} label="Usuarios" active={activeView === 'users'} onClick={() => setActiveView('users')} />
              :null}
              {!isCliente && (
                <>
                  <div className="mt-2 pt-2 border-t border-slate-100" />
                  <span className="px-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Portal Cliente</span>
{/*                   <SidebarItem icon={Wallet} label="Pagos Clientes" active={activeView === 'clientePagos'} onClick={() => setActiveView('clientePagos')} />
 */}                  <SidebarItem icon={Building2} label="Reportes de Obra" active={activeView === 'clienteAvances'} onClick={() => setActiveView('clienteAvances')} />
                  <SidebarItem icon={Receipt} label="Documentos" active={activeView === 'clienteFacturas'} onClick={() => setActiveView('clienteFacturas')} />
                  <SidebarItem icon={PieChart} label="Avance del Presupuesto" active={activeView === 'clientePresupuesto'} onClick={() => setActiveView('clientePresupuesto')} />
                  <SidebarItem icon={BarChart2} label="Avance Certificado" active={activeView === 'avanceCertificado'} onClick={() => setActiveView('avanceCertificado')} />
                </>
              )}
            </>
          )}
          </aside>
        )}

        {sidebarOpen && (
          <div className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm md:hidden" onClick={() => setSidebarOpen(false)}>
            <div className="w-72 h-full bg-white p-4 flex flex-col gap-2 overflow-y-auto" onClick={e => e.stopPropagation()}>
              <div className="flex justify-between items-center mb-6">
                <span className="font-bold text-xl">LogiCostApp</span>
                <button onClick={() => setSidebarOpen(false)}><X /></button>
              </div>
              {isCliente ? (
                <>
{/*                   <SidebarItem icon={Wallet} label="Pagos Clientes" active={activeView === 'clientePagos'} onClick={() => { setActiveView('clientePagos'); setSidebarOpen(false); }} />
 */}                  <SidebarItem icon={Building2} label="Reportes de Obra" active={activeView === 'clienteAvances'} onClick={() => { setActiveView('clienteAvances'); setSidebarOpen(false); }} />
                  <SidebarItem icon={Receipt} label="Documentos" active={activeView === 'clienteFacturas'} onClick={() => { setActiveView('clienteFacturas'); setSidebarOpen(false); }} />
                  <SidebarItem icon={PieChart} label="Avance del Presupuesto" active={activeView === 'clientePresupuesto'} onClick={() => { setActiveView('clientePresupuesto'); setSidebarOpen(false); }} />
                  <SidebarItem icon={BarChart2} label="Avance Certificado" active={activeView === 'avanceCertificado'} onClick={() => { setActiveView('avanceCertificado'); setSidebarOpen(false); }} />
                </>
              ) : (
                <>
                  <SidebarItem icon={ClipboardList} label="NIO Board" active={activeView === 'nio'} onClick={() => { setActiveView('nio'); setSidebarOpen(false); }} />
                  <SidebarItem icon={AlertCircle} label="NIO Defectuosa" active={activeView === 'nioDefect'} onClick={() => { setActiveView('nioDefect'); setSidebarOpen(false); }} />
                  <SidebarItem icon={History} label="Historial NIOs" active={activeView === 'nioHistory'} onClick={() => { setActiveView('nioHistory'); setSidebarOpen(false); }} />
                  <SidebarItem icon={Construction} label="Obras" active={activeView === 'projects'} onClick={() => { setActiveView('projects'); setSidebarOpen(false); }} />
                  <SidebarItem icon={CalendarRange} label="Planning" active={activeView === 'planning'} onClick={() => { setActiveView('planning'); setSidebarOpen(false); }} />
                  <SidebarItem icon={Wallet} label="Personal y Pagos" active={activeView === 'personalPagos'} onClick={() => { setActiveView('personalPagos'); setSidebarOpen(false); }} />
                  {user.role_id !== 2 && user.role_id !== 3 &&
                    <SidebarItem icon={CreditCard} label="Pagos de Intangibles" active={activeView === 'pagosIntangibles'} onClick={() => { setActiveView('pagosIntangibles'); setSidebarOpen(false); }} />
                  }
                  <SidebarItem icon={Package} label="Insumos" active={activeView === 'supplies'} onClick={() => { setActiveView('supplies'); setSidebarOpen(false); }} />
                  <SidebarItem icon={Warehouse} label="Stock" active={activeView === 'stock'} onClick={() => { setActiveView('stock'); setSidebarOpen(false); }} />
                  <SidebarItem icon={LayoutDashboard} label="Dashboard" active={activeView === 'dashboard'} onClick={() => { setActiveView('dashboard'); setSidebarOpen(false); }} />
                  <SidebarItem icon={TrendingUp} label="Trazabilidad" active={activeView === 'traza'} onClick={() => { setActiveView('traza'); setSidebarOpen(false); }} />
                  <SidebarItem icon={BookOpen} label="Libro de Obra" active={activeView === 'libroObra'} onClick={() => { setActiveView('libroObra'); setSidebarOpen(false); }} />
                  {user.role_id==1?    
                  <SidebarItem icon={Users} label="Usuarios" active={activeView === 'users'} onClick={() => { setActiveView('users'); setSidebarOpen(false); }} />  
                  :null}
                  {!isCliente && (
                    <>
                      <div className="mt-2 pt-2 border-t border-slate-100" />
                      <span className="px-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider">Portal Cliente</span>
{/*                       <SidebarItem icon={Wallet} label="Pagos Clientes" active={activeView === 'clientePagos'} onClick={() => { setActiveView('clientePagos'); setSidebarOpen(false); }} />
 */}                      <SidebarItem icon={Building2} label="Reportes de Obra" active={activeView === 'clienteAvances'} onClick={() => { setActiveView('clienteAvances'); setSidebarOpen(false); }} />
                      <SidebarItem icon={Receipt} label="Documentos" active={activeView === 'clienteFacturas'} onClick={() => { setActiveView('clienteFacturas'); setSidebarOpen(false); }} />
                      <SidebarItem icon={PieChart} label="Avance del Presupuesto" active={activeView === 'clientePresupuesto'} onClick={() => { setActiveView('clientePresupuesto'); setSidebarOpen(false); }} />
                      <SidebarItem icon={BarChart2} label="Avance Certificado" active={activeView === 'avanceCertificado'} onClick={() => { setActiveView('avanceCertificado'); setSidebarOpen(false); }} />
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        <main className={`flex-1 min-w-0 overflow-y-auto p-4 pb-20 ${sidebarCollapsed || activeView === 'planning' ? 'md:p-5' : 'md:p-8'}`}>
          <div className={`mx-auto ${sidebarCollapsed || activeView === 'planning' ? 'max-w-full' : 'max-w-7xl'}`}>
            {renderCurrentView()}
          </div>
        </main>
      </div>

      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t px-6 py-3 flex justify-between items-center z-30 shadow-[0_-4px_10px_rgba(0,0,0,0.05)]">
        {isCliente ? (
          <>
            <button onClick={() => setActiveView('clienteAvances')} className={`p-2 rounded-full ${activeView === 'clienteAvances' ? 'text-blue-600' : 'text-slate-400'}`}><Building2 className="h-6 w-6" /></button>
            <button onClick={() => setActiveView('clienteFacturas')} className={`p-2 rounded-full ${activeView === 'clienteFacturas' ? 'text-blue-600' : 'text-slate-400'}`}><Receipt className="h-6 w-6" /></button>
            <button onClick={() => setActiveView('clientePresupuesto')} className={`p-2 rounded-full ${activeView === 'clientePresupuesto' ? 'text-blue-600' : 'text-slate-400'}`}><PieChart className="h-6 w-6" /></button>
            <button onClick={() => setActiveView('avanceCertificado')} className={`p-2 rounded-full ${activeView === 'avanceCertificado' ? 'text-blue-600' : 'text-slate-400'}`}><BarChart2 className="h-6 w-6" /></button>
          </>
        ) : (
          <>
            <button onClick={() => setActiveView('nio')} className={`p-2 rounded-full ${activeView === 'nio' ? 'text-blue-600' : 'text-slate-400'}`}><ClipboardList className="h-6 w-6" /></button>        
            <button onClick={() => setActiveView('projects')} className={`p-2 rounded-full ${activeView === 'projects' ? 'text-blue-600' : 'text-slate-400'}`}><Construction className="h-6 w-6" /></button>
            <button onClick={() => setActiveView('dashboard')} className={`p-2 rounded-full ${activeView === 'dashboard' ? 'text-blue-600' : 'text-slate-400'}`}><LayoutDashboard className="h-6 w-6" /></button>
            <button onClick={() => setActiveView('traza')} className={`p-2 rounded-full ${activeView === 'traza' ? 'text-blue-600' : 'text-slate-400'}`}><TrendingUp className="h-6 w-6" /></button>
            <button onClick={() => setActiveView('libroObra')} className={`p-2 rounded-full ${activeView === 'libroObra' ? 'text-blue-600' : 'text-slate-400'}`}><BookOpen className="h-6 w-6" /></button>
            <button onClick={() => setActiveView('avanceCertificado')} className={`p-2 rounded-full ${activeView === 'avanceCertificado' ? 'text-blue-600' : 'text-slate-400'}`}><BarChart2 className="h-6 w-6" /></button>
          </>
        )}
      </nav>
    </div>
  );
}
