
export type ProjectId = string;
export type SupplyId = string;
export type NIOId = string;


export interface User {
  id: number;
  name: string;
  lastName: string;
  rol: Role;
  permissionsIds?: number[];
  projectIds?: number[];
  isEnable?:boolean;
  email: string;
  password?: string;
  google_id?: string;
}
export interface Role {
  id: number;
  name: string;
}
export interface Permission {
  id: number;
  name: string;
}

export interface Project {
  id: number;
  name: string;
  address: string;
  startDate: string;
  durationDays: number;
  projectManager: number;
  generalManager: number;
  client: string;
  inspector: string;
  accounts?: CostAccount[];
  stockBalance: number;
  isEnable?:boolean;
}

export interface CostAccount {
  id: number;
  projectId: number;
  name?: string;
  detail: string;
  budgeted: number;
  spent?: number;
  spentExpected?: number;
  accountNumber?: string;
  parentId?: number | null;
  hierarchyCode?: string;
  incidence?: number;
  isCreatedYet?:boolean;
  isEnable?:boolean;
}

export interface Supply {
  id?: number;
  code: string;
  detail: string;
  bestPrice?: number;
  bestSupplier?: string;
  unit: string;
  isStockable?: boolean;
  isEnable?:boolean;
  isCreatedYet?:boolean;
}
export interface Driver {
  id?: number;
  name: string;
  vehicle?: string;
  phone?: number;
  isEnable?:boolean;
}
export enum NIOStatus {
  SITE = 'SITE',
  PROCUREMENT = 'PROCUREMENT',
  LOGISTICS = 'LOGISTICS',
  TRANSIT = 'TRANSIT',
  COMPLETED = 'COMPLETED'
}
export interface NIOS {
  id?: number;
  projectId: ProjectId;
  creationDate?: string;
  needDate: string;
  status: number;
  isEnable?:boolean;
  userId?: number;
  toProcurementAt?: string;
  toLogisticsAt?: string;
  toTransitAt?: string;
  completedAt?: string;
}
export interface NIOSupplier {
  id?: number;
  niosId?:number;
  userId?: number;
  sentDate?: string;
  supplyId: number;
  status: number;
  quantity: number;
  detail?: string;
  accountId: number; 
  nios_sell_id?:number; 
  creation_date?: string;
  statusSell?:number;
  oc_number?: string;
  supplier?: string;
  price_individual?:number;
  nios_drivers_id?:number; 
  driver_date?: string;
  status_transit?:number;
  quantity_less?:number;
  quantity_received?: number;
  receive_qty?: string;
  isReturn?: boolean;
  driver_id?:number;
  reception_date?: string;
}


export interface ProjectStock {
  id: number;
  projectId: number;
  projectName?: string;
  supplyId: number;
  code?: string;
  detail?: string;
  quantity: number;
  unit: string;
  lastUpdated: string;
}

export interface StockConsumption {
  id: number;
  projectStockId: number;
  projectId: number;
  supplyId: number;
  userId?: number;
  userName?: string;
  quantity: number;
  quantityBefore?: number;
  quantityAfter?: number;
  detail?: string;
  createdAt: string;
}

export interface ProjectAdvance {
  id: number;
  projectId: number;
  projectName?: string;
  clientUserIds?: number[];
  detail?: string;
  advanceDate: string;
  documentName?: string;
  documentOriginalName?: string;
  createdBy?: number;
  createdByName?: string;
  createdAt?: string;
}

export interface ProjectInvoice {
  id: number;
  projectId: number;
  projectName?: string;
  clientUserIds?: number[];
  detail?: string;
  invoiceDate: string;
  documentName?: string;
  documentOriginalName?: string;
  createdBy?: number;
  createdByName?: string;
  createdAt?: string;
}

export interface ClientPayment {
  id: number;
  projectId: number;
  projectName?: string;
  clientUserIds?: number[];
  amount: number;
  paymentDate: string;
  currency: string;
  detail?: string;
  documentName?: string;
  documentOriginalName?: string;
  createdBy?: number;
  createdByName?: string;
  createdAt?: string;
}

export type ViewType = 'dashboard' | 'projects' | 'supplies' | 'stock' | 'planning' | 'nio' | 'traceability' | 'pagosIntangibles' | 'nioDefect' | 'nioHistory' | 'traza' | 'users' | 'clientePagos' | 'clienteAvances' | 'clienteFacturas' | 'clientePresupuesto' | 'libroObra' | 'avanceCertificado' | 'personalPagos';

export interface PlanningPersonnel {
  id: number;
  name: string;
  roleTitle?: string;
  phone?: string;
  notes?: string;
  isEnable?: boolean;
  createdAt?: string;
}

export interface PlanningAssignee {
  type: 'personnel' | 'user';
  personnelId?: number;
  userId?: number;
  name: string;
  roleTitle?: string;
}

export interface PlanningAttendanceEntry {
  id?: number;
  taskId?: number;
  type: 'personnel' | 'user';
  personnelId?: number;
  userId?: number;
  workDate: string;
  percentage: number;
  notes?: string;
}

export interface PlanningTask {
  id: number;
  projectId: number;
  parentId: number | null;
  text: string;
  details?: string;
  startDate: string;
  endDate?: string | null;
  duration: number;
  progress: number;
  taskType: 'task' | 'summary' | 'milestone';
  open: boolean;
  sortOrder: number;
  assignees: PlanningAssignee[];
  attendance?: PlanningAttendanceEntry[];
}

export interface PlanningLink {
  id: number;
  projectId: number;
  source: number;
  target: number;
  type: 'e2s' | 's2s' | 'e2e' | 's2e';
}

export interface PlanningData {
  tasks: PlanningTask[];
  links: PlanningLink[];
}

export interface PersonnelJornalDay {
  workDate: string;
  worked: number;
  paid: number;
}

export interface PersonnelJornalesSummary {
  key: string;
  type: 'personnel' | 'user';
  personnelId?: number;
  userId?: number;
  name: string;
  roleTitle?: string;
  days: PersonnelJornalDay[];
  totalWorked: number;
  totalPaid: number;
  totalPending: number;
}

export interface PersonnelPaymentItem {
  id?: number;
  type: 'personnel' | 'user';
  personnelId?: number;
  userId?: number;
  name?: string;
  workDate: string;
  jornales: number;
}

export interface PersonnelPayment {
  id: number;
  projectId: number;
  projectName?: string;
  costAccountId?: number | null;
  costAccountName?: string;
  amount: number;
  paidTo?: string;
  detail?: string;
  paymentDate: string;
  createdBy?: number;
  createdByName?: string;
  createdAt?: string;
  items?: PersonnelPaymentItem[];
  totalJornales?: number;
}

export type ConstructionBookFolder = 'ley' | 'pliegos' | 'orden' | 'nota';

export interface ConstructionBookDocument {
  id: number;
  projectId: number;
  projectName?: string;
  folder: ConstructionBookFolder;
  originalName: string;
  fileName: string;
  createdAt?: string;
  createdBy?: number;
  createdByName?: string;
}
