import { Project, Supply, User, Role, CostAccount, Driver, ConstructionBookDocument, ProjectStock, StockConsumption, PlanningPersonnel, PlanningTask, PlanningLink, PlanningData, PlanningAttendanceEntry, PersonnelJornalesSummary, PersonnelPayment } from './backend/types.js';

const API_BASE_URL = '/api';

export const apiClient = {
  projects: {
    list: async (): Promise<Project[]> => {
      const res = await fetch(`${API_BASE_URL}/projects`);
      return res.json();
    },
    create: async (p: Project): Promise<Project> => {
      const res = await fetch(`${API_BASE_URL}/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      if (!res.ok) {
        throw await res.json();
      }
      return res.json();
    },
    update: async (p: Project): Promise<Project> => {
      const res = await fetch(`${API_BASE_URL}/projects/${p.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      return res.json();
    },

    createCaja: async (name: string): Promise<{ id: number; name: string }> => {
      const res = await fetch(`${API_BASE_URL}/caja`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      return res.json();
    },
    delete: async (id: string): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/projects/${id}`, {
        method: 'DELETE',
      });
      return res.json();
    },
  },
  clientPayments: {
    list: async (): Promise<any[]> => {
      const res = await fetch(`${API_BASE_URL}/client-payments`);
      return res.json();
    },
    create: async (formData: FormData): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/client-payments`, {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
  },
  projectAdvances: {
    list: async (): Promise<any[]> => {
      const res = await fetch(`${API_BASE_URL}/project-advances`);
      return res.json();
    },
    create: async (formData: FormData): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/project-advances`, {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
    delete: async (id: number): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/project-advances/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
  },
  projectInvoices: {
    list: async (): Promise<any[]> => {
      const res = await fetch(`${API_BASE_URL}/project-invoices`);
      return res.json();
    },
    create: async (formData: FormData): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/project-invoices`, {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
    delete: async (id: number): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/project-invoices/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
  },
  projectUsers: {
    getByUser: async (userId: number): Promise<number[]> => {
      const res = await fetch(`${API_BASE_URL}/users/${userId}/projects`);
      return res.json();
    },
    update: async (userId: number, projectIds: number[]): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/users/${userId}/projects`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectIds }),
      });
      return res.json();
    },
  },
  roles:{
     list: async (): Promise<Role[]> => {
      const res = await fetch(`${API_BASE_URL}/roles`);
      return res.json();
    },   
  },
  users: {
    list: async (): Promise<User[]> => {
      const res = await fetch(`${API_BASE_URL}/users`);
      return res.json();
    },
    create: async (p: User): Promise<User> => {
      const res = await fetch(`${API_BASE_URL}/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      if (!res.ok) {
        throw await res.json();
      }
      return res.json();
    },
    update: async (p: User): Promise<User> => {
      const res = await fetch(`${API_BASE_URL}/users/${p.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      return res.json();
    },

    delete: async (id: number): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/users/${id}`, {
        method: 'DELETE',
      });
      return res.json();
    },
  },
  costAccounts: {
    list: async (projectId:number): Promise<CostAccount[]> => {
      const res = await fetch(`${API_BASE_URL}/costaccounts?projectId=${projectId}`);
      return res.json();
    },
    create: async (p: CostAccount[]): Promise<CostAccount[]> => {
      const res = await fetch(`${API_BASE_URL}/costaccounts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      if (!res.ok) {
        throw await res.json();
      }
      return res.json();
    },
    update: async (p: CostAccount): Promise<CostAccount> => {
      const res = await fetch(`${API_BASE_URL}/costaccounts/${p.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      if (!res.ok) {
        throw await res.json();
      }
      return res.json();
    },

    delete: async (id: string): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/costaccounts/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        throw await res.json();
      }
      return res.json();
    },
    inflaList: async (projectId: number): Promise<any[]> => {
      const res = await fetch(`${API_BASE_URL}/infla/${projectId}`);
      return res.json();
    },
    infla: async (p:any): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/costaccounts/inflation-manual/${p.projectId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      return res.json();
    },
  },
  session:{
      list: async (): Promise<User> => {
      const res = await fetch(`${API_BASE_URL}/me`);
      return res.json();
    },
  },  
  nios:{
    dashboard: async (): Promise<any[]> => {
      const res = await fetch(`${API_BASE_URL}/dashboard`);
      return res.json();
    },
    list: async (): Promise<any[]> => {
      const res = await fetch(`${API_BASE_URL}/nios`);
      return res.json();
    },
    listSupplier: async (): Promise<any[]> => {
      const res = await fetch(`${API_BASE_URL}/nios_supplier`);
      return res.json();
    },
    listSells: async (): Promise<any[]> => {
      const res = await fetch(`${API_BASE_URL}/nios_sells`);
      return res.json();
    },
    listDrivers: async (): Promise<any[]> => {
      const res = await fetch(`${API_BASE_URL}/nios_driver`);
      return res.json();
    },
    nios_finish_seller: async (p:any): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/nios_finish_seller/${p.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      return res.json();
    },
    listNioCompleted: async (): Promise<any[]> => {
      const res = await fetch(`${API_BASE_URL}/nios_completed`);
      return res.json();
    },
    nios_finish_logic: async (p:any): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/nios_finish_logic/${p.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      return res.json();
    },
    deleteSupplier: async (id: number): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/nios_supplier/${id}`, {
        method: 'DELETE',
      });
      return res.json();
    },
    delete: async (id: string): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/nio/${id}`, {
        method: 'DELETE',
      });
      return res.json();
    },
    updateN: async (p:any): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/nios/${p.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      return res.json();
    },
    nios_finish_nio: async (p:any): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/nios_finish_nio/${p.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      return res.json();
    },
    nios_defect: async (p:any): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/nios_defect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      return res.json();
    },
    nios_defect_put: async (p:any): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/nios_defect/${p.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      return res.json();
    },
    list_nios_defect: async (p:any): Promise<any> => {
        const params = new URLSearchParams({
          limit: String(p.limit ?? 10),
          offset: String(p.offset ?? 0),
        });      
      const res = await fetch(`${API_BASE_URL}/nios_defect?${params.toString()}`, {
        method: 'GET',
      });
      return res.json();
    },
    nios_defect_imput: async (payload: any): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/nios_defect_imput`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw await res.json();
      }
      return res.json();
    },    
    putSentSell: async (p:any): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/nios_sent_seller/${p.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      return res.json();
    },
    putSentSellTrue: async (p:any): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/nios_sent_seller_true/${p.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      return res.json();
    },
    nios_finish_presupuest: async (p:any): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/nios_finish_presupuest/${p.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      return res.json();
    },
    create: async (payload: any): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/nios`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw await res.json();
      }
      return res.json();
    },
    createSell: async (payload: any): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/nios_sell`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw await res.json();
      }
      return res.json();
    },
    createDriver: async (payload: any): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/nios_driver`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw await res.json();
      }
      return res.json();
    },
    createReception: async (p:any): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/nios_reception/${p.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
    receive: async (niosDriverId: number, quantity: number, detail?: string): Promise<{ receptionId: number; quantityReceived: number; ordered: number; completed: boolean; receptionDate: string | null }> => {
      const res = await fetch(`${API_BASE_URL}/nios_reception/${niosDriverId}/receive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantity, detail }),
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
    receptions: async (niosDriverId: number): Promise<{ id: number; quantity: number; detail?: string; receivedAt: string; userId?: number; userName?: string }[]> => {
      const res = await fetch(`${API_BASE_URL}/nios_reception/${niosDriverId}/receptions`);
      if (!res.ok) throw await res.json();
      return res.json();
    },
    list_nios_defect_cost: async (p:any): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/nios_defect_cost/${p.id}`);
      return res.json();
    },
    listHistory: async (p: { projectId?: number; search?: string; status?: string; accountId?: number; limit?: number; offset?: number }): Promise<{ data: any[]; total: number }> => {
      const params = new URLSearchParams();
      if (p.projectId) params.set('projectId', String(p.projectId));
      if (p.search) params.set('search', p.search);
      if (p.status) params.set('status', p.status);
      if (p.accountId) params.set('accountId', String(p.accountId));
      params.set('limit', String(p.limit ?? 10));
      params.set('offset', String(p.offset ?? 0));
      const res = await fetch(`${API_BASE_URL}/nios_history?${params.toString()}`);
      if (!res.ok) throw await res.json();
      return res.json();
    },
  },
  supplies: {
    list: async (): Promise<Supply[]> => {
      const res = await fetch(`${API_BASE_URL}/supplies`);
      return res.json();
    },
    create: async (s: Supply[]): Promise<Supply[]> => {
      const res = await fetch(`${API_BASE_URL}/supplies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(s),
      });
      if (!res.ok) {
        throw await res.json();
      }
      return res.json();
    },
    delete: async (id: number): Promise<{ message?: string; error?: string }> => {
      const res = await fetch(`${API_BASE_URL}/supplies/${id}`, {
        method: 'DELETE',
      });
      return res.json();
    },
    update: async (p: Supply): Promise<Supply> => {
      const res = await fetch(`${API_BASE_URL}/supplies/${p.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      return res.json();
    },
  },
  stock: {
    list: async (projectId?: number): Promise<ProjectStock[]> => {
      const qs = projectId ? `?projectId=${projectId}` : '';
      const res = await fetch(`${API_BASE_URL}/stock${qs}`);
      if (!res.ok) throw await res.json();
      return res.json();
    },
    consume: async (id: number, quantity: number, detail?: string): Promise<{ id: number; quantity: number; lastUpdated: string; consumptionId: number }> => {
      const res = await fetch(`${API_BASE_URL}/stock/${id}/consume`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quantity, detail }),
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
    consumptions: async (id: number): Promise<StockConsumption[]> => {
      const res = await fetch(`${API_BASE_URL}/stock/${id}/consumptions`);
      if (!res.ok) throw await res.json();
      return res.json();
    },
  },
  intangiblePayments: {
    list: async (): Promise<any[]> => {
      const res = await fetch(`${API_BASE_URL}/intangible-payments`);
      return res.json();
    },
    create: async (formData: FormData): Promise<{ id: number }> => {
      const res = await fetch(`${API_BASE_URL}/intangible-payments`, {
        method: 'POST',
 body: formData,
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
    aprobar: async (id: number): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/intangible-payments/${id}/aprobar`, {
        method: 'PUT',
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
    noAprobar: async (id: number): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/intangible-payments/${id}/no-aprobar`, {
        method: 'PUT',
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
    delete: async (id: number): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/intangible-payments/${id}`, {
        method: 'DELETE',
      });
      return res.json();
    },
  },
  drivers: {
    list: async (): Promise<Driver[]> => {
      const res = await fetch(`${API_BASE_URL}/drivers`);
      return res.json();
    },
    create: async (s: Driver): Promise<Driver> => {
      const res = await fetch(`${API_BASE_URL}/drivers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(s),
      });
      if (!res.ok) {
        throw await res.json();
      }
      return res.json();
    },
    delete: async (id: number): Promise<{ message?: string; error?: string }> => {
      const res = await fetch(`${API_BASE_URL}/drivers/${id}`, {
        method: 'DELETE',
      });
      return res.json();
    },
    update: async (p: Driver): Promise<Driver> => {
      const res = await fetch(`${API_BASE_URL}/drivers/${p.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(p),
      });
      return res.json();
    },},
  constructionBook: {
    list: async (projectId: number): Promise<ConstructionBookDocument[]> => {
      const res = await fetch(`${API_BASE_URL}/construction-book?projectId=${projectId}`);
      if (!res.ok) throw await res.json();
      return res.json();
    },
    create: async (formData: FormData): Promise<ConstructionBookDocument> => {
      const res = await fetch(`${API_BASE_URL}/construction-book`, {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
    generateNote: async (payload: { orderId: number; documentIds: number[]; prompt?: string }): Promise<{ text: string }> => {
      const res = await fetch(`${API_BASE_URL}/construction-book/generate-note`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
    delete: async (id: number): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/construction-book/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
  },
  projectedConfig: {
    get: async (projectId: number): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/projected-config?projectId=${projectId}`);
      if (!res.ok) throw await res.json();
      return res.json();
    },
    upsert: async (projectId: number, data: { durationMonths: number; startMonth: number; startYear: number; percentages: number[] }): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/projected-config/${projectId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
  },
  certificates: {
    list: async (projectId: number): Promise<any[]> => {
      const res = await fetch(`${API_BASE_URL}/certificates?projectId=${projectId}`);
      if (!res.ok) throw await res.json();
      return res.json();
    },
    create: async (data: { projectId: number; month: number; year: number; percentage: number }): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/certificates`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
    update: async (id: number, data: { status?: string; percentage?: number }): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/certificates/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
  },
  personnel: {
    list: async (): Promise<PlanningPersonnel[]> => {
      const res = await fetch(`${API_BASE_URL}/personnel`);
      if (!res.ok) throw await res.json();
      return res.json();
    },
    create: async (data: { name: string; roleTitle?: string; phone?: string; notes?: string }): Promise<PlanningPersonnel> => {
      const res = await fetch(`${API_BASE_URL}/personnel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
    update: async (id: number, data: { name: string; roleTitle?: string; phone?: string; notes?: string }): Promise<PlanningPersonnel> => {
      const res = await fetch(`${API_BASE_URL}/personnel/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
    delete: async (id: number): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/personnel/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
  },
  personnelPayments: {
    jornales: async (projectId: number): Promise<PersonnelJornalesSummary[]> => {
      const res = await fetch(`${API_BASE_URL}/personnel-jornales?projectId=${projectId}`);
      if (!res.ok) throw await res.json();
      return res.json();
    },
    list: async (projectId?: number): Promise<PersonnelPayment[]> => {
      const qs = projectId ? `?projectId=${projectId}` : '';
      const res = await fetch(`${API_BASE_URL}/personnel-payments${qs}`);
      if (!res.ok) throw await res.json();
      return res.json();
    },
    create: async (payload: {
      projectId: number;
      costAccountId: number;
      amount: number;
      paidTo?: string;
      detail?: string;
      paymentDate?: string;
      items: { personnelId?: number; userId?: number; workDate: string; jornales: number }[];
    }): Promise<{ id: number }> => {
      const res = await fetch(`${API_BASE_URL}/personnel-payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
    delete: async (id: number): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/personnel-payments/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
  },
  planning: {
    get: async (projectId: number): Promise<PlanningData> => {
      const res = await fetch(`${API_BASE_URL}/planning/${projectId}`);
      if (!res.ok) throw await res.json();
      return res.json();
    },
    createTask: async (
      projectId: number,
      data: {
        text: string;
        details?: string;
        parentId?: number | null;
        startDate: string;
        endDate?: string | null;
        duration?: number;
        progress?: number;
        taskType?: 'task' | 'summary' | 'milestone';
        open?: boolean;
        sortOrder?: number;
        assignees?: { personnelIds: number[]; userIds: number[] };
        attendance?: PlanningAttendanceEntry[];
      }
    ): Promise<PlanningTask> => {
      const res = await fetch(`${API_BASE_URL}/planning/${projectId}/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
    updateTask: async (
      id: number,
      data: Partial<{
        text: string;
        details: string;
        parentId: number | null;
        startDate: string;
        endDate: string | null;
        duration: number;
        progress: number;
        taskType: 'task' | 'summary' | 'milestone';
        open: boolean;
        sortOrder: number;
        assignees: { personnelIds: number[]; userIds: number[] };
        attendance: PlanningAttendanceEntry[];
      }>
    ): Promise<PlanningTask> => {
      const res = await fetch(`${API_BASE_URL}/planning/tasks/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
    deleteTask: async (id: number): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/planning/tasks/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
    saveAttendance: async (
      taskId: number,
      entries: PlanningAttendanceEntry[]
    ): Promise<PlanningAttendanceEntry[]> => {
      const res = await fetch(`${API_BASE_URL}/planning/tasks/${taskId}/attendance`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entries }),
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
    createLink: async (
      projectId: number,
      data: { source: number; target: number; type?: 'e2s' | 's2s' | 'e2e' | 's2e' }
    ): Promise<PlanningLink> => {
      const res = await fetch(`${API_BASE_URL}/planning/${projectId}/links`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
    deleteLink: async (id: number): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/planning/links/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw await res.json();
      return res.json();
    },
  },
};
