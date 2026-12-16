-- Migración para bases existentes: módulo de Personal y Pagos (jornales de obra).
-- Idempotente: se puede correr más de una vez.

-- Pagos registrados a personal de obra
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

-- Jornales cubiertos por cada pago (por persona y día trabajado)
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
