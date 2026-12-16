-- Tabla de Roles (Roles)
CREATE TABLE IF NOT EXISTS roles (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    is_enable BOOLEAN DEFAULT TRUE
);
-- Tabla de Permisos (Permisions)
CREATE TABLE IF NOT EXISTS permisions (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT NOT NULL,
    is_enable BOOLEAN DEFAULT TRUE
);

INSERT INTO roles (name)
VALUES
 ('Administrador'),
 ('Gerente de obra'),
 ('Jefe de obra'),
 ('Gerente de Cómputo y presupuesto'),
 ('Gerente de Compras'),
 ('Área Compras'),
 ('Visualizadores'),
   ('Cliente');

-- Tabla de Usuarios (Usuarios)
CREATE TABLE IF NOT EXISTS users (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    role_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    last_name TEXT,
    google_id TEXT,
    email TEXT UNIQUE NOT NULL,
    password TEXT,
    is_enable BOOLEAN DEFAULT TRUE,
    FOREIGN KEY (role_id) REFERENCES roles(id)
);

INSERT INTO users (name,last_name,role_id,email)
VALUES
 ('Romeo','',1,'romegomez29@gmail.com'),
 ('Ricardo','Ozcoidi',4,'ricardo@constructuraapolosur.com'),
 ('Germán','Gatica',1,'ggatica@constructoraapolosur.com'),
 ('Mauro','Ponchietti',2,'mauroponchietti@constructoraapolosur.com'),
 ('Martina','Andia',3,'mandia@constructoraapolosur.com'),
 ('Brenda','Escudero',3,'bescudero@constructoraapolosur.com'),
 ('Javier','Dominguez',3,'jdominguez@constructoraspolosur.com'),
 ('Cecilia','Lombardi',5,'clombardi@constructoraapolosur.com'),
 ('Equipo','Compras',6,'compras@constructoraapolosur.com'),
 ('Edgardo','Fariello',2,'efariello@constructoraapolosur.com');

-- Tabla de Proyectos (Actualizada)
CREATE TABLE IF NOT EXISTS projects (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    address TEXT,
    start_date DATE,
    duration_days INTEGER,
    -- Cambiamos TEXT por INTEGER para las llaves foráneas
    project_manager_id INTEGER,
    general_manager_id INTEGER,
    client TEXT,
    inspector TEXT,
    stock_balance NUMERIC(15, 2) DEFAULT 0,
    is_enable BOOLEAN DEFAULT TRUE,

    -- Llaves Foráneas
    CONSTRAINT fk_project_manager FOREIGN KEY (project_manager_id) REFERENCES users(id),
    CONSTRAINT fk_general_manager FOREIGN KEY (general_manager_id) REFERENCES users(id)
);
-- Tabla de Relación Proyecto-Usuario (un usuario puede tener N proyectos)
CREATE TABLE IF NOT EXISTS project_users (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    is_enable BOOLEAN DEFAULT TRUE,
    CONSTRAINT uq_project_user UNIQUE (project_id, user_id)
);
-- Tabla de Cuentas de Costo (Desglose del presupuesto)
CREATE TABLE IF NOT EXISTS cost_accounts (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id INTEGER REFERENCES projects(id),
    account_number TEXT,
    name TEXT,
    detail TEXT,
    budgeted NUMERIC(15, 2) DEFAULT 0,
    spent NUMERIC(15, 2) DEFAULT 0,
    -- Jerarquía: NULL = cuenta padre (raíz); hijas referencian a su padre
    parent_id INTEGER REFERENCES cost_accounts(id),
    -- Código jerárquico autogenerado por el sistema (ej: 1, 1.1, 1.1.2)
    hierarchy_code TEXT,
    is_enable BOOLEAN DEFAULT TRUE 
);

CREATE TABLE IF NOT EXISTS infla (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    creation_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    user_id INTEGER REFERENCES users(id),
    percentage TEXT,
    project_id INTEGER REFERENCES projects(id)
);
-- Tabla de Insumos / Suministros (Maestro de materiales)
CREATE TABLE IF NOT EXISTS supplies (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    detail TEXT,
    best_price NUMERIC(15, 2),
    best_supplier TEXT,
    unit TEXT,
    is_stockable BOOLEAN DEFAULT TRUE,
    is_enable BOOLEAN DEFAULT TRUE 
);
-- Tabla de Choferes
CREATE TABLE IF NOT EXISTS drivers (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    vehicle TEXT,
    phone BIGINT,
    is_enable BOOLEAN DEFAULT TRUE 
);
-- Tabla de NIOs (Necesidad Interna de Obra)
CREATE TABLE IF NOT EXISTS nios (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id INTEGER REFERENCES projects(id),
    creation_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    to_procurement_at TIMESTAMP WITH TIME ZONE,
    to_logistics_at TIMESTAMP WITH TIME ZONE,
    to_transit_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    need_date TIMESTAMP WITH TIME ZONE,
    status INTEGER NOT NULL DEFAULT 1,
    is_enable BOOLEAN DEFAULT TRUE,
    user_id INTEGER REFERENCES users(id)
);
-- Tabla de NIOs (Necesidad Interna de Obra)
CREATE TABLE IF NOT EXISTS nios_supplies (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nios_id INTEGER REFERENCES nios(id),
    user_id INTEGER REFERENCES users(id),
    sent_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    price_individual NUMERIC(12, 2),
    supplies_id INTEGER REFERENCES supplies(id),
    quantity NUMERIC(12, 2),
    detail  TEXT,
    status INTEGER NOT NULL DEFAULT 1,
    is_enable BOOLEAN DEFAULT TRUE,
    account_id INTEGER REFERENCES cost_accounts(id),
    -- Devolución de mercadería: resta stock y se imputa con precio negativo
    is_return BOOLEAN DEFAULT FALSE
);
-- Tabla de NIOs (Necesidad Interna de Obra)
CREATE TABLE IF NOT EXISTS nios_defect (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nios_id INTEGER REFERENCES nios(id),
    user_id INTEGER REFERENCES users(id),
    created_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    nios_supplies_id INTEGER REFERENCES nios_supplies(id),
    quantity_bad NUMERIC(12, 2),
    quantity_distinct NUMERIC(12, 2),
    quantity_recived NUMERIC(12, 2),
    quantity_less NUMERIC(12, 2),
    detail  TEXT,
    status INTEGER NOT NULL DEFAULT 1,
    is_enable BOOLEAN DEFAULT TRUE,
    -- Ajuste aplicado a project_stocks por lo recibido en buen estado
    stock_received NUMERIC(12, 2) DEFAULT 0
);
-- Tabla de NIOs (Necesidad Interna de Obra)
CREATE TABLE IF NOT EXISTS nios_sells (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nios_supplies_id INTEGER REFERENCES nios_supplies(id),
    user_id INTEGER REFERENCES users(id),
    creation_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    status INTEGER NOT NULL DEFAULT 1,
    oc_number TEXT NOT NULL,
    supplier  TEXT NOT NULL,
    price_individual NUMERIC(15, 2),
    is_enable BOOLEAN DEFAULT TRUE,
    price_total NUMERIC(15, 2) 
);
CREATE TABLE IF NOT EXISTS nios_driver (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nios_sells_id INTEGER REFERENCES nios_sells(id),
    user_id INTEGER REFERENCES users(id),
    creation_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    status INTEGER NOT NULL DEFAULT 1,
    driver_id INTEGER REFERENCES drivers(id),
    reception_user_id INTEGER REFERENCES users(id),
    reception_date TIMESTAMP WITH TIME ZONE,
    is_enable BOOLEAN DEFAULT TRUE,
    quantity_less NUMERIC(12, 2),
    -- Cantidad de esta recepción ya sumada a project_stocks
    stock_received NUMERIC(12, 2) DEFAULT 0,
    -- Total recibido sumando todas las cargas (nios_receptions)
    quantity_received NUMERIC(12, 2) DEFAULT 0
);
-- Cargas recibidas en obra (una recepción puede llegar en varias entregas)
CREATE TABLE IF NOT EXISTS nios_receptions (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nios_driver_id INTEGER NOT NULL REFERENCES nios_driver(id),
    nios_supplies_id INTEGER REFERENCES nios_supplies(id),
    user_id INTEGER REFERENCES users(id),
    quantity NUMERIC(12, 2) NOT NULL,
    detail TEXT,
    received_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    is_enable BOOLEAN DEFAULT TRUE
);
CREATE INDEX IF NOT EXISTS idx_nios_receptions_driver ON nios_receptions(nios_driver_id);
-- Tabla de Stock por Obra (1 fila por obra + insumo; quantity se suma en recepción NIO y se resta al consumir)
CREATE TABLE IF NOT EXISTS project_stocks (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id INTEGER REFERENCES projects(id),
    supply_id INTEGER REFERENCES supplies(id),
    quantity NUMERIC(12, 2),
    unit TEXT,
    last_updated TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    is_enable BOOLEAN DEFAULT TRUE 
);
-- Log de consumos de stock
CREATE TABLE IF NOT EXISTS stock_consumptions (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_stock_id INTEGER NOT NULL REFERENCES project_stocks(id),
    project_id INTEGER NOT NULL REFERENCES projects(id),
    supply_id INTEGER NOT NULL REFERENCES supplies(id),
    user_id INTEGER REFERENCES users(id),
    quantity NUMERIC(12, 2) NOT NULL,
    quantity_before NUMERIC(12, 2),
    quantity_after NUMERIC(12, 2),
    detail TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    is_enable BOOLEAN DEFAULT TRUE
);


CREATE TABLE IF NOT EXISTS cost_accounts_defect (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    account_id INTEGER REFERENCES cost_accounts(id),
    nios_defect_id INTEGER REFERENCES nios_defect(id),
    price NUMERIC(15, 2) DEFAULT 0,
    quantity NUMERIC(15, 2) DEFAULT 0,
    key TEXT,
    credit_order TEXT,
    is_enable BOOLEAN DEFAULT TRUE 
);

-- Tabla de Pagos de Intangibles
CREATE TABLE IF NOT EXISTS intangible_payments (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    description TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pendiente',
    price NUMERIC(15, 2) NOT NULL,
    project_id INTEGER REFERENCES projects(id),
    cost_account_id INTEGER REFERENCES cost_accounts(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    is_enable BOOLEAN DEFAULT TRUE
);

-- Índices para optimización de búsquedas comunes
CREATE INDEX IF NOT EXISTS idx_nios_project ON nios(project_id);
CREATE INDEX IF NOT EXISTS idx_accounts_project ON cost_accounts(project_id);
CREATE INDEX IF NOT EXISTS idx_nios_status ON nios(status);
CREATE INDEX IF NOT EXISTS idx_intangible_payments_project ON intangible_payments(project_id);
CREATE INDEX IF NOT EXISTS idx_intangible_payments_status ON intangible_payments(status);
CREATE INDEX IF NOT EXISTS idx_project_users_project ON project_users(project_id);
CREATE INDEX IF NOT EXISTS idx_project_users_user ON project_users(user_id);

-- Tabla de Pagos a Clientes
CREATE TABLE IF NOT EXISTS client_payments (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    client_user_id INTEGER REFERENCES users(id),
    amount NUMERIC(15, 2) NOT NULL,
    payment_date DATE NOT NULL,
    currency TEXT NOT NULL DEFAULT 'ARS',
    detail TEXT,
    document_name TEXT,
    document_original_name TEXT,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    is_enable BOOLEAN DEFAULT TRUE
);
CREATE INDEX IF NOT EXISTS idx_client_payments_project ON client_payments(project_id);
CREATE INDEX IF NOT EXISTS idx_client_payments_client ON client_payments(client_user_id);

-- Tabla de Avances de Obra
CREATE TABLE IF NOT EXISTS project_advances (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    client_user_id INTEGER REFERENCES users(id),
    detail TEXT,
    advance_date DATE NOT NULL,
    document_name TEXT,
    document_original_name TEXT,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    is_enable BOOLEAN DEFAULT TRUE
);
CREATE INDEX IF NOT EXISTS idx_project_advances_project ON project_advances(project_id);
CREATE INDEX IF NOT EXISTS idx_project_advances_client ON project_advances(client_user_id);

-- Tabla de Facturas
CREATE TABLE IF NOT EXISTS project_invoices (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    client_user_id INTEGER REFERENCES users(id),
    detail TEXT,
    invoice_date DATE NOT NULL,
    document_name TEXT,
    document_original_name TEXT,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    is_enable BOOLEAN DEFAULT TRUE
);
CREATE INDEX IF NOT EXISTS idx_project_invoices_project ON project_invoices(project_id);
CREATE INDEX IF NOT EXISTS idx_project_invoices_client ON project_invoices(client_user_id);

-- Migrations: make client_user_id nullable if tables already exist
ALTER TABLE IF EXISTS client_payments ALTER COLUMN client_user_id DROP NOT NULL;
ALTER TABLE IF EXISTS project_advances ALTER COLUMN client_user_id DROP NOT NULL;
ALTER TABLE IF EXISTS project_invoices ALTER COLUMN client_user_id DROP NOT NULL;

-- Tabla de Libro de Obra (documentos por carpeta)
CREATE TABLE IF NOT EXISTS construction_book (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    folder TEXT NOT NULL,
    detail TEXT,
    original_name TEXT,
    file_name TEXT,
    mime_type TEXT,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    is_enable BOOLEAN DEFAULT TRUE
);
CREATE INDEX IF NOT EXISTS idx_construction_book_project ON construction_book(project_id);

-- =============================================
-- Avance de Obra con Certificados
-- =============================================

-- Configuración proyectada por proyecto (una por proyecto)
CREATE TABLE IF NOT EXISTS projected_config (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    duration_months INTEGER NOT NULL DEFAULT 1,
    start_month INTEGER NOT NULL DEFAULT 1 CHECK (start_month BETWEEN 1 AND 12),
    start_year INTEGER NOT NULL,
    created_by INTEGER REFERENCES users(id),
    updated_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_projected_config_project UNIQUE (project_id)
);

-- Registros mensuales del proyectado (1 fila por mes, month_index 1..N)
CREATE TABLE IF NOT EXISTS projected_months (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    projected_config_id INTEGER NOT NULL REFERENCES projected_config(id),
    month_index INTEGER NOT NULL CHECK (month_index >= 1),
    percentage NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (percentage BETWEEN 0 AND 100),
    created_by INTEGER REFERENCES users(id),
    updated_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_projected_month UNIQUE (projected_config_id, month_index)
);

-- Certificados de avance real (N por proyecto)
CREATE TABLE IF NOT EXISTS certificates (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
    year INTEGER NOT NULL,
    percentage NUMERIC(5, 2) NOT NULL CHECK (percentage BETWEEN 0 AND 100),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'annulled')),
    created_by INTEGER REFERENCES users(id),
    approved_by INTEGER REFERENCES users(id),
    approved_at TIMESTAMP WITH TIME ZONE,
    annulled_by INTEGER REFERENCES users(id),
    annulled_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    is_enable BOOLEAN DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_projected_config_project ON projected_config(project_id);
CREATE INDEX IF NOT EXISTS idx_projected_months_config ON projected_months(projected_config_id);
CREATE INDEX IF NOT EXISTS idx_certificates_project ON certificates(project_id);
CREATE INDEX IF NOT EXISTS idx_certificates_status ON certificates(status);
CREATE INDEX IF NOT EXISTS idx_construction_book_folder ON construction_book(folder);

-- =============================================
-- Stock por obra
-- =============================================
ALTER TABLE IF EXISTS supplies ADD COLUMN IF NOT EXISTS is_stockable BOOLEAN DEFAULT TRUE;
ALTER TABLE IF EXISTS nios_driver ADD COLUMN IF NOT EXISTS stock_received NUMERIC(12, 2) DEFAULT 0;
ALTER TABLE IF EXISTS nios_driver ADD COLUMN IF NOT EXISTS quantity_received NUMERIC(12, 2) DEFAULT 0;
ALTER TABLE IF EXISTS nios_supplies ADD COLUMN IF NOT EXISTS is_return BOOLEAN DEFAULT FALSE;
ALTER TABLE IF EXISTS nios_defect ADD COLUMN IF NOT EXISTS stock_received NUMERIC(12, 2) DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS uq_project_stocks_project_supply ON project_stocks(project_id, supply_id);
CREATE INDEX IF NOT EXISTS idx_stock_consumptions_stock ON stock_consumptions(project_stock_id);
CREATE INDEX IF NOT EXISTS idx_stock_consumptions_project ON stock_consumptions(project_id);

-- =============================================
-- Planning (SVAR React Gantt) y Personal de obra
-- =============================================
CREATE TABLE IF NOT EXISTS planning_personnel (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT NOT NULL,
    role_title TEXT,
    phone TEXT,
    notes TEXT,
    is_enable BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS planning_tasks (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    parent_id INTEGER REFERENCES planning_tasks(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    details TEXT,
    start_date DATE NOT NULL,
    end_date DATE,
    duration INTEGER NOT NULL DEFAULT 1,
    progress NUMERIC(5, 2) NOT NULL DEFAULT 0,
    task_type TEXT NOT NULL DEFAULT 'task',
    open BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER REFERENCES users(id),
    updated_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    is_enable BOOLEAN DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS planning_links (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    source_task_id INTEGER NOT NULL REFERENCES planning_tasks(id) ON DELETE CASCADE,
    target_task_id INTEGER NOT NULL REFERENCES planning_tasks(id) ON DELETE CASCADE,
    link_type TEXT NOT NULL DEFAULT 'e2s',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    is_enable BOOLEAN DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS planning_task_assignees (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES planning_tasks(id) ON DELETE CASCADE,
    personnel_id INTEGER REFERENCES planning_personnel(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_planning_assignee_one CHECK (
        (personnel_id IS NOT NULL AND user_id IS NULL) OR
        (personnel_id IS NULL AND user_id IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_planning_tasks_project ON planning_tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_planning_tasks_parent ON planning_tasks(parent_id);
CREATE INDEX IF NOT EXISTS idx_planning_links_project ON planning_links(project_id);
CREATE INDEX IF NOT EXISTS idx_planning_task_assignees_task ON planning_task_assignees(task_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_planning_task_personnel ON planning_task_assignees(task_id, personnel_id) WHERE personnel_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_planning_task_user ON planning_task_assignees(task_id, user_id) WHERE user_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS planning_task_attendance (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES planning_tasks(id) ON DELETE CASCADE,
    personnel_id INTEGER REFERENCES planning_personnel(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    work_date DATE NOT NULL,
    percentage NUMERIC(5, 2) NOT NULL DEFAULT 100 CHECK (percentage >= 0 AND percentage <= 100),
    notes TEXT,
    updated_by INTEGER REFERENCES users(id),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_planning_attendance_one CHECK (
        (personnel_id IS NOT NULL AND user_id IS NULL) OR
        (personnel_id IS NULL AND user_id IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_planning_attendance_task ON planning_task_attendance(task_id);
CREATE INDEX IF NOT EXISTS idx_planning_attendance_date ON planning_task_attendance(work_date);
CREATE UNIQUE INDEX IF NOT EXISTS uq_planning_attendance_personnel_date
    ON planning_task_attendance(task_id, personnel_id, work_date) WHERE personnel_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_planning_attendance_user_date
    ON planning_task_attendance(task_id, user_id, work_date) WHERE user_id IS NOT NULL;

-- =============================================
-- Jerarquía de cuentas de costo
-- =============================================
ALTER TABLE IF EXISTS cost_accounts ADD COLUMN IF NOT EXISTS parent_id INTEGER REFERENCES cost_accounts(id);
ALTER TABLE IF EXISTS cost_accounts ADD COLUMN IF NOT EXISTS hierarchy_code TEXT;
CREATE INDEX IF NOT EXISTS idx_cost_accounts_parent ON cost_accounts(parent_id);

-- Las cuentas existentes quedan como padres; se les asigna numeración 1..N por proyecto
WITH numbered AS (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY project_id ORDER BY id) AS rn
    FROM cost_accounts
    WHERE parent_id IS NULL AND hierarchy_code IS NULL AND is_enable = TRUE
)
UPDATE cost_accounts c
SET hierarchy_code = n.rn::text
FROM numbered n
WHERE c.id = n.id;
-- =============================================
-- Personal y Pagos (jornales de obra)
-- =============================================
CREATE TABLE IF NOT EXISTS personnel_payments (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    cost_account_id INTEGER REFERENCES cost_accounts(id),
    amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
    paid_to TEXT,
    detail TEXT,
    payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    is_enable BOOLEAN DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS personnel_payment_items (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    payment_id INTEGER NOT NULL REFERENCES personnel_payments(id) ON DELETE CASCADE,
    personnel_id INTEGER REFERENCES planning_personnel(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    work_date DATE NOT NULL,
    jornales NUMERIC(6, 3) NOT NULL DEFAULT 1 CHECK (jornales > 0 AND jornales <= 1),
    is_enable BOOLEAN DEFAULT TRUE,
    CONSTRAINT chk_payment_item_one CHECK (
        (personnel_id IS NOT NULL AND user_id IS NULL) OR
        (personnel_id IS NULL AND user_id IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_personnel_payments_project ON personnel_payments(project_id);
CREATE INDEX IF NOT EXISTS idx_personnel_payments_account ON personnel_payments(cost_account_id);
CREATE INDEX IF NOT EXISTS idx_personnel_payment_items_payment ON personnel_payment_items(payment_id);
CREATE INDEX IF NOT EXISTS idx_personnel_payment_items_personnel ON personnel_payment_items(personnel_id);
CREATE INDEX IF NOT EXISTS idx_personnel_payment_items_date ON personnel_payment_items(work_date);
