-- Migración para bases existentes: módulo de Stock por obra.
-- Idempotente: se puede correr más de una vez.

ALTER TABLE supplies ADD COLUMN IF NOT EXISTS is_stockable BOOLEAN DEFAULT TRUE;
UPDATE supplies SET is_stockable = TRUE WHERE is_stockable IS NULL;

ALTER TABLE nios_driver ADD COLUMN IF NOT EXISTS stock_received NUMERIC(12, 2) DEFAULT 0;
UPDATE nios_driver SET stock_received = 0 WHERE stock_received IS NULL;

ALTER TABLE nios_supplies ADD COLUMN IF NOT EXISTS is_return BOOLEAN DEFAULT FALSE;
UPDATE nios_supplies SET is_return = FALSE WHERE is_return IS NULL;

ALTER TABLE nios_driver ADD COLUMN IF NOT EXISTS quantity_received NUMERIC(12, 2) DEFAULT 0;
UPDATE nios_driver SET quantity_received = 0 WHERE quantity_received IS NULL;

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

ALTER TABLE nios_defect ADD COLUMN IF NOT EXISTS stock_received NUMERIC(12, 2) DEFAULT 0;
UPDATE nios_defect SET stock_received = 0 WHERE stock_received IS NULL;

CREATE TABLE IF NOT EXISTS project_stocks (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id INTEGER REFERENCES projects(id),
    supply_id INTEGER REFERENCES supplies(id),
    quantity NUMERIC(12, 2),
    unit TEXT,
    last_updated TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    is_enable BOOLEAN DEFAULT TRUE
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_project_stocks_project_supply ON project_stocks(project_id, supply_id);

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
CREATE INDEX IF NOT EXISTS idx_stock_consumptions_stock ON stock_consumptions(project_stock_id);
CREATE INDEX IF NOT EXISTS idx_stock_consumptions_project ON stock_consumptions(project_id);
