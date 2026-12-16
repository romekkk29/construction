-- Migración para bases existentes: jerarquía de cuentas de costo.
-- Idempotente: se puede correr más de una vez.
--
-- Lógica:
--   * parent_id NULL  => cuenta padre (raíz). Es el default al crear.
--   * parent_id SET   => subcuenta; debe pertenecer a un padre de la misma obra.
--   * hierarchy_code  => numeración automática (1, 1.1, 1.1.2, ...) por proyecto.
--   * Todas las cuentas ya creadas quedan como padres con numeración 1..N.

ALTER TABLE cost_accounts ADD COLUMN IF NOT EXISTS parent_id INTEGER REFERENCES cost_accounts(id);
ALTER TABLE cost_accounts ADD COLUMN IF NOT EXISTS hierarchy_code TEXT;

CREATE INDEX IF NOT EXISTS idx_cost_accounts_parent ON cost_accounts(parent_id);

-- Backfill: cuentas existentes sin código quedan como raíces numeradas por proyecto
WITH numbered AS (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY project_id ORDER BY id) AS rn
    FROM cost_accounts
    WHERE parent_id IS NULL AND hierarchy_code IS NULL AND is_enable = TRUE
)
UPDATE cost_accounts c
SET hierarchy_code = n.rn::text
FROM numbered n
WHERE c.id = n.id;
