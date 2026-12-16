-- Migración para bases existentes: módulo de Planning (SVAR React Gantt) y Personal de obra.
-- Idempotente: se puede correr más de una vez.

-- Catálogo propio de Personal de obra
CREATE TABLE IF NOT EXISTS planning_personnel (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT NOT NULL,
    role_title TEXT,
    phone TEXT,
    notes TEXT,
    is_enable BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Tareas / Actividades del Gantt por obra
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

-- Dependencias (links) entre actividades del Gantt por obra
CREATE TABLE IF NOT EXISTS planning_links (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    source_task_id INTEGER NOT NULL REFERENCES planning_tasks(id) ON DELETE CASCADE,
    target_task_id INTEGER NOT NULL REFERENCES planning_tasks(id) ON DELETE CASCADE,
    link_type TEXT NOT NULL DEFAULT 'e2s',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    is_enable BOOLEAN DEFAULT TRUE
);

-- Asignación de personal (catálogo propio o usuarios de la app) a cada actividad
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

-- Participación / asistencia diaria por porcentaje (0-100%) de cada persona en una actividad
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
