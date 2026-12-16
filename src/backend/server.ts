import 'dotenv/config';
import express from 'express';
import path from 'path';
import cors from 'cors';
import { fileURLToPath } from 'url';
import { pgQuery } from './pgQuery.js';
import { Project, Supply, User, CostAccount, Driver } from './types.js';
import { GoogleGenAI, Type } from '@google/genai';
import passport, { use } from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import cookieSession from 'cookie-session';
import { userInfo } from 'os';
import nodemailer from 'nodemailer';
import { pool } from './db.js';
import fs from 'fs';
import multer from 'multer';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const baseUploadsDir = process.env.UPLOADS_DIR ?? path.join(__dirname, '../../uploads');
const makeUploadDir = (sub: string) => {
  const dir = path.join(baseUploadsDir, sub);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
};
const makeUpload = (dir: string) => multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb: (error: Error | null, destination: string) => void) => cb(null, dir),
    filename: (_req, file, cb) => {
      const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
      cb(null, `${unique}${path.extname(file.originalname)}`);
    }
  }),
  limits: { fileSize: 100 * 1024 * 1024 }
});
const clientPaymentsDir = makeUploadDir('client-payments');
const advancesDir       = makeUploadDir('advances');
const invoicesDir       = makeUploadDir('invoices');
const constructionBookDir = makeUploadDir('construction-book');
const uploadClientPayments = makeUpload(clientPaymentsDir);
const uploadAdvances       = makeUpload(advancesDir);
const uploadInvoices       = makeUpload(invoicesDir);
const uploadConstructionBook = makeUpload(constructionBookDir);

const mapPaymentRow = (row: any) => ({
  id: row.id,
  projectId: row.project_id,
  projectName: row.project_name,
  clientUserIds: row.client_user_ids || [],
  amount: parseFloat(row.amount),
  paymentDate: row.payment_date instanceof Date
    ? row.payment_date.toISOString().split('T')[0]
    : String(row.payment_date ?? '').split('T')[0],
  currency: row.currency,
  detail: row.detail,
  documentName: row.document_name,
  documentOriginalName: row.document_original_name,
  createdBy: row.created_by,
  createdByName: row.created_by_name,
  createdAt: row.created_at
});

const app = express();
const PORT = 4001;
const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com", // El host DEBE ser el de Gmail
  port: 587,              // El mismo que usas en Go
  secure: false,          // false para puerto 587 (usa STARTTLS)
  auth: {
    user: process.env.EMAIL_SENT,
    pass: process.env.EMAIL_PASSWORD // Tu App Password
  },
  tls: {
    // Esto asegura que la conexión no sea rechazada por temas de certificados locales
    rejectUnauthorized: false 
  }
});
// Configuración de Cookies
if (!process.env.SESSION_SECRET || !process.env.GOOGLE_CLIENT_SECRET || !process.env.GOOGLE_CLIENT_ID || !process.env.FRONTEND_URL) {
  throw new Error('Variables de entorno no definidas');
}

/* ---------- MIDDLEWARES ---------- */
app.use(express.json({ limit: '10mb' }));
app.use(cors({
  origin: process.env.FRONTEND_URL,
  credentials: true // Permitir que viajen las cookies
}));


app.use(
  cookieSession({
    name: 'session',
    keys: [process.env.SESSION_SECRET], 
    maxAge: 24 * 60 * 60 * 1000, // 24 horas
  })
);

// SOLUCIÓN AL ERROR REGENERATE:
app.use((req: any, res, next) => {
  if (req.session && !req.session.regenerate) {
    req.session.regenerate = (cb: any) => cb();
  }
  if (req.session && !req.session.save) {
    req.session.save = (cb: any) => cb();
  }
  next();
});
app.use(passport.initialize());
app.use(passport.session());



// Configuración de Passport
passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL: '/auth/google/callback',
    },
  async (accessToken, refreshToken, profile, done) => {
      try {
        // Google devuelve un array de emails, tomamos el primero
        const email = profile.emails?.[0].value;

        if (!email) {
          return done(new Error("No se pudo obtener el email de Google"));
        }
        // Buscamos en tu DB usando tu función pgQuery
        const users = await pgQuery('users', 'SELECT_BY_EMAIL', {email});
        if (users && users.length > 0) {

          // El usuario existe en la DB, permitimos el acceso
          const user = users[0];

          
          return done(null, user); 
        } else {
          console.log("ENTRA AL ERROR")

          // El email NO está en la base de datos
          // Pasamos 'false' en lugar del usuario para denegar el acceso
          return done(null, false, { message: 'Tu email no está autorizado en el sistema.' });
        }
      } catch (error) {
        return done(error as Error);
      }
    }
  )
);

passport.serializeUser((user: any, done) => done(null, user));
passport.deserializeUser((user: any, done) => done(null, user));
/* ---------- ASYNC HANDLER ---------- */
const asyncHandler =
  (fn: Function) =>
  (req: any, res: any, next: any) =>
    Promise.resolve(fn(req, res, next)).catch(next);


// Iniciar sesión
app.get('/auth/google', passport.authenticate('google', { scope: ['profile', 'email'] }));

// Callback de Google
app.get(
  '/auth/google/callback',
  passport.authenticate('google', { 
    failureRedirect: process.env.FRONTEND_URL+'/login?error=unauthorized', // Redirige al frontend con error
    session: true 
  }),
  (req, res) => {
    // Si llega aquí, es porque el email sí existía en la DB
    res.redirect(process.env.FRONTEND_URL ?? '/'); 
  }
);
// Cerrar sesión
app.get('/auth/logout', (req, res) => {
  req.logout(() => {
    req.session = null; // Limpia la cookie de sesión
    res.redirect(process.env.FRONTEND_URL!);
  });
});

// Middleware de protección
const isAuthenticated = (req: any, res: any, next: any) => {
  if (req.isAuthenticated()) { // Método que agrega passport
    return next();
  }
  res.status(401).json({ error: 'Debes iniciar sesión para acceder a este recurso' });
};

// Aplicarlo a todas las rutas que empiecen con /api
app.use('/api', isAuthenticated);

/* ---------- API PUBLICA - ENVIO DE EMAIL ---------- */
// Endpoint público (sin autenticación). Acepta "to" (string o array) y "body" (HTML).
// El "from" siempre es el email configurado en EMAIL_SENT.
app.post('/public/send-email', cors(), asyncHandler(async (req: any, res: any) => {
  const { to, subject, body } = req.body;

  if (!to || !body) {
    return res.status(400).json({ message: 'Los campos "to" y "body" son obligatorios' });
  }

  // Normalizar "to": puede ser un string o un array de strings
  const toList: string[] = Array.isArray(to) ? to : [to];

  if (toList.length === 0 || toList.some((email: any) => typeof email !== 'string' || !email.trim())) {
    return res.status(400).json({ message: 'El campo "to" debe contener al menos un email válido' });
  }

  const mailOptions = {
    from: `"Sistema de Notificaciones" <${process.env.EMAIL_SENT}>`,
    to: toList.join(','),
    subject: subject || 'Mensaje desde LogiCost',
    html: body
  };

  await transporter.sendMail(mailOptions);
  res.json({ message: 'Email enviado con éxito', recipients: toList });
}));

// En tu archivo del servidor backend
app.get('/api/me', isAuthenticated, (req, res) => {
  res.json(req.user); // Si isAuthenticated pasa, enviamos los datos del usuario
});
/* ---------- API PROJECTS ---------- */
app.get('/api/projects', asyncHandler(async (_: any, res: any) => {
  const rows = await pgQuery('projects', 'SELECT');
  const projects = rows.map((row: any) => ({
    id: row.id,
    name: row.name,
    address: row.address,
    startDate: row.start_date instanceof Date
      ? row.start_date.toISOString().split('T')[0]
      : row.start_date,
    durationDays: row.duration_days,
    projectManager: row.project_manager_id,
    generalManager: row.general_manager_id,
    client: row.client,
    inspector: row.inspector,
    stockBalance: row.stock_balance,
    isEnable: row.is_enable
  }));

  res.json(projects);
}));
/* ---------- API PROJECTS (PROTEGIDA) ---------- */

app.post('/api/caja', asyncHandler(async (req: any, res: any) => {
  const { name } = req.body;
  if (!name?.trim()) return res.status(400).json({ message: 'El nombre es obligatorio' });
  const created = await pgQuery('projects', 'INSERT', { name: name.trim() });
  res.status(201).json(created);
}));

app.post('/api/projects', asyncHandler(async (req: any, res: any) => {
  const project: Project = req.body;

  const dbProject = {
    name: project.name,
    address: project.address,
    start_date: project.startDate,
    duration_days: project.durationDays,
    project_manager_id: project.projectManager,
    general_manager_id: project.generalManager,
    client: project.client,
    inspector: project.inspector,
    stock_balance: project.stockBalance
  };

  const created = await pgQuery('projects', 'INSERT', dbProject);
  res.status(201).json(created);
}));

app.put('/api/projects/:id', asyncHandler(async (req: any, res: any) => {
  const { id } = req.params;
  const project: Project = req.body;

  const dbProject = {
    id,
    name: project.name,
    address: project.address,
    start_date: project.startDate,
    duration_days: project.durationDays,
    project_manager_id: project.projectManager,
    general_manager_id: project.generalManager,
    client: project.client,
    inspector: project.inspector,
    stock_balance: project.stockBalance,
    is_enable: true
  };

  const result = await pgQuery('projects', 'UPDATE', dbProject);

  if (!result) {
    return res.status(404).json({ message: 'Proyecto no encontrado' });
  }

  res.json(result);
}));

app.delete('/api/projects/:id', asyncHandler(async (req: any, res: any) => {
  const { id } = req.params;

  const result = await pgQuery('projects', 'UPDATE', {
    id,
    is_enable: false
  });

  if (!result) {
    return res.status(404).json({ message: 'Proyecto no encontrado' });
  }

  res.json({ message: 'Proyecto deshabilitado con éxito', project: result });
}));
app.get('/api/roles', asyncHandler(async (_: any, res: any) => {
  const rows = await pgQuery('roles', 'SELECT');

  const roles = rows.map((row: any) => ({
    id: row.id,
    name: row.name
  }));

  res.json(roles);
}));
/* ---------- API USERS ---------- */
app.get('/api/users', asyncHandler(async (_: any, res: any) => {
  const rows = await pgQuery('users', 'SELECT_USERS');

  const users = rows.map((row: any) => ({
    id: row.id,
    name: row.name,
    lastName: row.last_name,
    email: row.email,
    rol: {id:row.role_id,name:row.role_name},
    isEnable: row.is_enable
  }));

  res.json(users);
}));
app.get('/api/dashboard', asyncHandler(async (_: any, res: any) => {
  const data = await pgQuery('projects', 'SELECT_DASHBOARD');
  
  res.json(data);
}));
app.post('/api/users', asyncHandler(async (req: any, res: any) => {
  const user: User = req.body;

  const dbUser = {
    name: user.name,
    last_name: user.lastName,
    email: user.email,
    role_id: user.rol.id
  };

  const created = await pgQuery('users', 'INSERT', dbUser);
  res.status(201).json(created);
}));

app.put('/api/users/:id', asyncHandler(async (req: any, res: any) => {
  const { id } = req.params;
  const user: User = req.body;

  const dbUser = {
    id,
    name: user.name,
    last_name: user.lastName,
    email: user.email,
    role_id: user.rol.id,
    is_enable: true
  };

  const result = await pgQuery('users', 'UPDATE', dbUser);

  if (!result) {
    return res.status(404).json({ message: 'Usuario no encontrado' });
  }

  res.json(result);
}));

app.delete('/api/users/:id', asyncHandler(async (req: any, res: any) => {
  const { id } = req.params;

  const result = await pgQuery('users', 'UPDATE', {
    id,
    is_enable: false
  });

  if (!result) {
    return res.status(404).json({ message: 'Usuario no encontrado' });
  }

  res.json({ message: 'Usuario deshabilitado con éxito', user: result });
}));
app.get('/api/users/:id/projects', asyncHandler(async (req: any, res: any) => {
  const userId = parseInt(req.params.id, 10);
  const rows = await pgQuery('project_users', 'SELECT_PROJECT_USERS', { user_id: userId });
  const projectIds = (rows as any[]).map((r: any) => r.project_id);
  res.json(projectIds);
}));

app.put('/api/users/:id/projects', asyncHandler(async (req: any, res: any) => {
  const userId = parseInt(req.params.id, 10);
  const { projectIds } = req.body;
  await pool.query(`DELETE FROM project_users WHERE user_id = $1`, [userId]);
  if (Array.isArray(projectIds) && projectIds.length > 0) {
    const rows = projectIds.map((pid: number) => ({ project_id: pid, user_id: userId }));
    await pgQuery('project_users', 'INSERT_MANY', rows);
  }
  res.json({ message: 'Proyectos actualizados' });
}));
/* ---------- Helpers jerarquía de cuentas de costo ---------- */
const mapCostAccount = (row: any) => ({
  id: row.id,
  projectId: row.project_id,
  accountNumber: row.account_number,
  name: row.name,
  detail: row.detail,
  budgeted: Number(row.budgeted),
  spent: Number(row.spent),
  parentId: row.parent_id ?? null,
  hierarchyCode: row.hierarchy_code ?? null,
  isEnable: row.is_enable
});

const getCostAccountById = async (id: number) => {
  const { rows } = await pool.query('SELECT * FROM cost_accounts WHERE id = $1', [id]);
  return rows[0] ?? null;
};

// Suma de presupuestos de las hijas directas de una cuenta (is_enable = TRUE)
const childrenBudgetSum = async (parentId: number, excludeId: number | null = null): Promise<number> => {
  const { rows } = await pool.query(
    `SELECT COALESCE(SUM(budgeted), 0) AS total
     FROM cost_accounts
     WHERE parent_id = $1 AND is_enable = TRUE AND ($2::integer IS NULL OR id <> $2)`,
    [parentId, excludeId]
  );
  return Number(rows[0].total);
};

// True si candidateId es descendiente de ancestorId (sube por la cadena de padres)
const isCostAccountDescendant = async (ancestorId: number, candidateId: number): Promise<boolean> => {
  let current: number | null = candidateId;
  const seen = new Set<number>();
  while (current != null && !seen.has(current)) {
    if (current === ancestorId) return true;
    seen.add(current);
    const row = await getCostAccountById(current);
    current = row?.parent_id ?? null;
  }
  return false;
};

// Próximo código jerárquico disponible: "N" para raíces, "padre.N" para hijas
const nextHierarchyCode = async (projectId: number, parentId: number | null): Promise<string> => {
  if (parentId == null) {
    const { rows } = await pool.query(
      `SELECT COALESCE(MAX(CAST(hierarchy_code AS INTEGER)), 0) + 1 AS next
       FROM cost_accounts
       WHERE project_id = $1 AND parent_id IS NULL AND hierarchy_code ~ '^[0-9]+$'`,
      [projectId]
    );
    return String(rows[0].next);
  }

  let parent = await getCostAccountById(parentId);
  if (parent && !parent.hierarchy_code) {
    // Padre sin código (dato viejo): se le asigna primero su código de raíz
    const code = await nextHierarchyCode(parent.project_id, null);
    await pool.query('UPDATE cost_accounts SET hierarchy_code = $1 WHERE id = $2', [code, parent.id]);
    parent = { ...parent, hierarchy_code: code };
  }

  const { rows } = await pool.query(
    `SELECT hierarchy_code FROM cost_accounts
     WHERE parent_id = $1 AND is_enable = TRUE AND hierarchy_code IS NOT NULL`,
    [parentId]
  );
  let max = 0;
  for (const row of rows) {
    const last = parseInt(String(row.hierarchy_code).split('.').pop() ?? '0', 10);
    if (!isNaN(last) && last > max) max = last;
  }
  return `${parent?.hierarchy_code ?? ''}.${max + 1}`;
};

// Renumera recursivamente las hijas de una cuenta según su nuevo código
const rebuildSubtreeCodes = async (accountId: number, parentCode: string): Promise<void> => {
  const { rows: children } = await pool.query(
    `SELECT id, hierarchy_code FROM cost_accounts WHERE parent_id = $1 AND is_enable = TRUE`,
    [accountId]
  );
  const lastSegment = (code: string | null) => {
    const n = parseInt(String(code ?? '0').split('.').pop() ?? '0', 10);
    return isNaN(n) ? 0 : n;
  };
  children.sort((a: any, b: any) => lastSegment(a.hierarchy_code) - lastSegment(b.hierarchy_code) || a.id - b.id);

  let i = 0;
  for (const child of children) {
    const newCode = `${parentCode}.${++i}`;
    if (child.hierarchy_code !== newCode) {
      await pool.query('UPDATE cost_accounts SET hierarchy_code = $1 WHERE id = $2', [newCode, child.id]);
    }
    await rebuildSubtreeCodes(child.id, newCode);
  }
};

// Valida que la suma de presupuestos de las hijas no supere el presupuesto del padre.
// Devuelve un mensaje de error o null si está OK.
const validateChildBudget = async (
  parentId: number,
  newBudget: number,
  excludeId: number | null = null
): Promise<string | null> => {
  const parent = await getCostAccountById(parentId);
  if (!parent || !parent.is_enable) return 'La cuenta padre seleccionada no existe';
  const parentBudget = Number(parent.budgeted);
  const siblingsSum = await childrenBudgetSum(parentId, excludeId);
  if (siblingsSum + newBudget > parentBudget) {
    return `El presupuesto de la cuenta padre ($${parentBudget.toLocaleString('es-AR')}) es menor que la suma de sus cuentas hijas ($${(siblingsSum + newBudget).toLocaleString('es-AR')})`;
  }
  return null;
};

app.get('/api/costaccounts', asyncHandler(async (req: any, res: any) => {
  // Capturamos el projectId de la URL (ej: ?projectId=10)
const projectId = parseInt(req.query.projectId, 10);  
  // Pasamos el ID a pgQuery dentro del objeto 'data'
  // Nota: Si projectId no existe, pgQuery ejecutará el SELECT general
  const rows = await pgQuery('cost_accounts', 'SELECT_COST_ACCOUNT', { 
    id: projectId 
  });
  // Si pgQuery devuelve un solo objeto (cuando hay ID), lo normalizamos a array 
  // para que el .map no falle, o manejamos el caso individual.
  const dataArray = Array.isArray(rows) ? rows : (rows ? [rows] : []);

  const results = dataArray.map(mapCostAccount);
  res.json(results);
}));
app.post('/api/costaccounts', asyncHandler(async (req: any, res: any) => {
  const costAccount: CostAccount[] = req.body;
  const dataArray = Array.isArray(costAccount) ? costAccount : (costAccount ? [costAccount] : []);

  const created: any[] = [];
  for (const row of dataArray) {
    const parentId = row.parentId != null && row.parentId !== ('' as any) ? Number(row.parentId) : null;

    if (parentId != null) {
      const parent = await getCostAccountById(parentId);
      if (!parent || !parent.is_enable) {
        return res.status(400).json({ message: 'La cuenta padre seleccionada no existe' });
      }
      if (Number(parent.project_id) !== Number(row.projectId)) {
        return res.status(400).json({ message: 'La cuenta padre pertenece a otra obra' });
      }
      const budgetError = await validateChildBudget(parentId, Number(row.budgeted ?? 0));
      if (budgetError) {
        return res.status(400).json({ message: budgetError });
      }
    }

    const hierarchyCode = await nextHierarchyCode(Number(row.projectId), parentId);
    const inserted = await pgQuery('cost_accounts', 'INSERT', {
      project_id: row.projectId,
      account_number: row.accountNumber ?? null,
      name: row.name,
      detail: row.detail,
      budgeted: row.budgeted,
      spent: row.spent ?? 0,
      parent_id: parentId,
      hierarchy_code: hierarchyCode
    });
    created.push(inserted);
  }

  res.status(201).json(created.map(mapCostAccount));
}));

app.put('/api/costaccounts/:id', asyncHandler(async (req: any, res: any) => {
  const id = parseInt(req.params.id, 10);
  const costAccount: CostAccount = req.body;

  const current = await getCostAccountById(id);
  if (!current) {
    return res.status(404).json({ message: 'Cuenta costo no encontrado' });
  }

  const parentId = costAccount.parentId != null && costAccount.parentId !== ('' as any)
    ? Number(costAccount.parentId)
    : null;
  const newBudgeted = Number(costAccount.budgeted ?? 0);

  if (parentId != null) {
    if (parentId === id) {
      return res.status(400).json({ message: 'La cuenta no puede ser hija de sí misma' });
    }
    const parent = await getCostAccountById(parentId);
    if (!parent || !parent.is_enable) {
      return res.status(400).json({ message: 'La cuenta padre seleccionada no existe' });
    }
    if (Number(parent.project_id) !== Number(current.project_id)) {
      return res.status(400).json({ message: 'La cuenta padre pertenece a otra obra' });
    }
    if (await isCostAccountDescendant(id, parentId)) {
      return res.status(400).json({ message: 'No se puede asignar como padre una subcuenta de esta cuenta' });
    }
    const budgetError = await validateChildBudget(parentId, newBudgeted, id);
    if (budgetError) {
      return res.status(400).json({ message: budgetError });
    }
  }

  // Si tiene hijas, su presupuesto no puede quedar por debajo de la suma de ellas
  const childrenSum = await childrenBudgetSum(id);
  if (childrenSum > newBudgeted) {
    return res.status(400).json({
      message: `El presupuesto no puede ser menor que la suma de sus cuentas hijas ($${childrenSum.toLocaleString('es-AR')})`
    });
  }

  const parentChanged = (current.parent_id ?? null) !== parentId;
  let hierarchyCode = current.hierarchy_code;
  if (parentChanged) {
    hierarchyCode = await nextHierarchyCode(Number(current.project_id), parentId);
  }

  const result = await pgQuery('cost_accounts', 'UPDATE', {
    id,
    project_id: costAccount.projectId,
    name: costAccount.name,
    detail: costAccount.detail,
    budgeted: costAccount.budgeted,
    parent_id: parentId,
    hierarchy_code: hierarchyCode,
    is_enable: true
  });

  if (!result) {
    return res.status(404).json({ message: 'Cuenta costo no encontrado' });
  }

  // Si cambió de padre (o pasó a raíz), se renumeran sus descendientes
  if (parentChanged) {
    await rebuildSubtreeCodes(id, hierarchyCode);
  }

  res.json(mapCostAccount(result));
}));
app.get('/api/infla/:projectId', asyncHandler(async (req: any, res: any) => {
  const projectId = parseInt(req.params.projectId, 10);
  const rows = await pgQuery('infla', 'SELECT_INFLA', { project_id: projectId });
  res.json(rows);
}));

app.put('/api/costaccounts/inflation-manual/:id', asyncHandler(async (req: any, res: any) => {
  const { projectId, percentage, user_id} = req.body;
  const factor = 1 + (Number(percentage) / 100);

  // 1. Buscamos las cuentas actuales
  const currentAccounts = await pgQuery('cost_accounts', 'SELECT_COST_ACCOUNT', { id: projectId });
  const dataArray = Array.isArray(currentAccounts) ? currentAccounts : [currentAccounts];

  // 2. Preparamos el array con los nuevos valores para UPDATE_MANY
  const resultsToUpdate = dataArray.map((row: any) => ({
    id: row.id,
    budgeted: Number(row.budgeted) * factor
    // Solo mandamos ID y budgeted, tu UPDATE_MANY se encarga del resto
  }));

  // 3. Ejecutamos tu función UPDATE_MANY
  const updated = await pgQuery('cost_accounts', 'UPDATE_MANY', resultsToUpdate);

  const IN = await pgQuery('infla', 'INSERT', { project_id: projectId,percentage:percentage,user_id:user_id});

  res.json(updated);
}));
app.delete('/api/costaccounts/:id', asyncHandler(async (req: any, res: any) => {
  const id = parseInt(req.params.id, 10);

  const { rows: childRows } = await pool.query(
    `SELECT COUNT(*)::integer AS count FROM cost_accounts WHERE parent_id = $1 AND is_enable = TRUE`,
    [id]
  );
  if (childRows[0].count > 0) {
    return res.status(400).json({
      message: 'No se puede eliminar: la cuenta tiene subcuentas. Eliminá o reasigná primero las cuentas hijas.'
    });
  }

  const result = await pgQuery('cost_accounts', 'UPDATE', {
    id,
    is_enable: false
  });

  if (!result) {
    return res.status(404).json({ message: 'Cuenta costo no encontrado' });
  }

  res.json({ message: 'Cuenta costo deshabilitado con éxito', user: result });
}));
/* ---------- API NIOS ---------- */
/* ---------- API NIOS ---------- */
app.post('/api/nios', asyncHandler(async (req: any, res: any) => {
  const { nio, nioSuppliers } = req.body;

  if (!nio || !nioSuppliers || nioSuppliers.length === 0) {
    return res.status(400).json({ error: "Datos incompletos" });
  }

  // 1. Mapeamos el objeto nio para que coincida con los nombres de la DB (snake_case)
  const nioToInsert = {
    project_id: nio.projectId,
    need_date: nio.needDate,
    status: nio.status || 1,
    user_id: nio.userId
  };

  // 2. Insertamos la NIO principal
  const createdNio = await pgQuery('nios', 'INSERT', nioToInsert);
  
  // Obtenemos el ID generado por la base de datos
  const newNioId = createdNio.id;

  // 3. Preparamos los proveedores/items inyectando el nios_id recién creado
  // Importante: Asegúrate de mapear los nombres de campos a los de tu tabla nios_supplies
  const suppliersToInsert = nioSuppliers.map((item: any) => ({
    nios_id: newNioId,           // El ID que vincula todo
    user_id: item.userId,
    supplies_id: item.supplyId,  // Ajustado a supplies_id según tu SQL
    quantity: item.quantity,
    status: item.status || 1,
    account_id: item.accountId,
    detail: item.detail || "Sin detalle", // Tu tabla pide detail NOT NULL
    is_return: !!item.isReturn
  }));

  // 4. Insertamos todos los items en una sola consulta
  const createdSuppliers = await pgQuery('nios_supplies', 'INSERT_MANY', suppliersToInsert);
  const newCreatedNio={
    projectId:createdNio.project_id,
    needDate:createdNio.need_date,
    status:createdNio.status,
    userId:createdNio.user_id,
    id:createdNio.id,
    creationDate:createdNio.creation_date,
    isEnable: createdNio.is_enable
  }
  const newcreatedSuppliers = createdSuppliers.map((row: any) => ({
    id: row.id,
    niosId: row.nios_id,
    supplyId: row.supplies_id,
    status: row.status,
    userId: row.user_id,
    quantity: parseFloat(row.quantity),
    accountId: row.account_id,
    detail: row.detail,
    isReturn: !!row.is_return
  }));
  // 5. Respondemos con el objeto completo creado
  res.status(201).json({
    nio:newCreatedNio,
    items: newcreatedSuppliers
  });
}));
app.put('/api/nios/:id', asyncHandler(async (req: any, res: any) => {
  const id = parseInt(req.params.id, 10);
  const { nioSuppliers,need_date,idsDelete} = req.body;

  const nioToInsert = {
    id,
    need_date: need_date
  };
  const result = await pgQuery('nios', 'UPDATE', nioToInsert);

  const dataArray = Array.isArray(nioSuppliers) ? nioSuppliers : (nioSuppliers ? [nioSuppliers] : []);
  for (const element of dataArray) {
    if(isNaN((element.id))){
      const accountId = parseInt(element.accountId);
      const isReturn = !!element.isReturn;
      // Idempotencia: si el insumo ya existe en la NIO (misma cuenta y tipo), se actualiza en vez de duplicar
      let existingRow: any = null;
      if (Number.isFinite(accountId)) {
        const dupes = await pgQuery('nios_supplies', 'SELECT_NIO_SUPPLY_DUP', {
          nios_id: id,
          supplies_id: element.supply.id,
          account_id: accountId,
          is_return: isReturn
        });
        existingRow = Array.isArray(dupes) ? dupes[0] : dupes;
      }
      if (existingRow) {
        await pgQuery('nios_supplies', 'UPDATE', {
          id: existingRow.id,
          quantity: element.quantity,
          detail: element.detail || existingRow.detail
        });
      } else {
        let el={
            nios_id: id,           // El ID que vincula todo
            user_id: 1,
            supplies_id: element.supply.id,  // Ajustado a supplies_id según tu SQL
            quantity: element.quantity,
            status:  1,
            account_id: accountId,
            detail: element.detail || "Sin detalle",
            is_return: isReturn}
          const created = await pgQuery('nios_supplies', 'INSERT', el);
      }
    }
  };
  for (const element of idsDelete) {
         let nioDel = {
            id:element,
            is_enable: false
          };
        const del = await pgQuery('nios_supplies', 'UPDATE', nioDel);
  };
  if (!result) {
    return res.status(404).json({ message: 'Nio no encontrado' });
  }

  res.json(result);
}));
app.post('/api/nios_sell', asyncHandler(async (req: any, res: any) => {
  const { niosSupply, account_id } = req.body;

  // 1. Obtener el registro actual de la tabla supplies
  // Asumiendo que niosSupply.nios_supplies_id es la FK hacia supplies.id
  const currentSupplyId = await pgQuery('nios_supplies', 'SELECT', { id: niosSupply.nios_supplies_id });
  if (!currentSupplyId) {
    return res.status(404).json({ message: 'Insumo de NIO no encontrado' });
  }

  const currentSupply = await pgQuery('supplies', 'SELECT', { id: currentSupplyId.supplies_id });

  if (currentSupply) {
    const currentBestPrice = currentSupply.best_price !== null 
        ? parseFloat(currentSupply.best_price) 
        : Infinity;

    const newPrice = parseFloat(niosSupply.price_individual);

    // Si es la primera vez (null), newPrice < Infinity será TRUE
    if (newPrice > 0 && newPrice < currentBestPrice) {
        const updateBestPriceData = {
            id: currentSupply.id,
            best_price: newPrice,
            best_supplier: niosSupply.supplier
        };
        await pgQuery('supplies', 'UPDATE', updateBestPriceData);
    }
  }

  // --- El resto de tu lógica original ---
  const niosSupplyUpdate = {
    id: niosSupply.nios_supplies_id,
    status: 3,
    ...(niosSupply.quantity != null && { quantity: niosSupply.quantity })
  };

  const updateAccount = {
    id: account_id,
    column: 'spent',
    amount: niosSupply.price_total
  };

  const { quantity: _qty, ...niosSellPayload } = niosSupply;

  // Idempotencia: si ya existe una OC activa para este insumo, se actualiza
  // en lugar de insertar un duplicado y spent se ajusta solo por la diferencia
  const existingSells = await pgQuery('nios_sells', 'SELECT_BY_NIOS_SUPPLY', { id: niosSupply.nios_supplies_id });
  const existingSell = Array.isArray(existingSells) ? existingSells[0] : existingSells;

  if (existingSell) {
    if (existingSell.status === 5) {
      return res.status(409).json({ message: 'Este insumo ya tiene una orden de compra completada' });
    }

    const previousTotal = parseFloat(existingSell.price_total) || 0;
    const newTotal = parseFloat(niosSellPayload.price_total) || 0;
    const spentDelta = newTotal - previousTotal;

    const updatedNioSell = await pgQuery('nios_sells', 'UPDATE', {
      id: existingSell.id,
      oc_number: niosSellPayload.oc_number,
      supplier: niosSellPayload.supplier,
      price_individual: niosSellPayload.price_individual,
      price_total: niosSellPayload.price_total,
      user_id: niosSellPayload.user_id
    });
    await pgQuery('nios_supplies', 'UPDATE', niosSupplyUpdate);
    if (spentDelta !== 0) {
      await pgQuery('cost_accounts', 'UPDATE_COUNT', {
        id: account_id,
        column: 'spent',
        amount: spentDelta
      });
    }

    return res.status(200).json(updatedNioSell);
  }

  const createdNioSell = await pgQuery('nios_sells', 'INSERT', niosSellPayload);
  const updateNioSupply = await pgQuery('nios_supplies', 'UPDATE', niosSupplyUpdate);
  await pgQuery('cost_accounts', 'UPDATE_COUNT', updateAccount);

  res.status(201).json(createdNioSell);
}));
app.post('/api/nios_driver', asyncHandler(async (req: any, res: any) => {
  const {niosDriver,user} = req.body;

  const driverId = parseInt(niosDriver.driverId);
  if (!Number.isFinite(driverId)) {
    return res.status(400).json({ message: 'Chofer inválido' });
  }

  const niosDriverSave = {
    nios_sells_id:niosDriver.id,
    user_id: user,
    driver_id:driverId,
    status: 4
  };
  const niosSupplyUpdate = {
    id:niosDriver.nios_supplies_id,
    status: 4
  };

  // Idempotencia: si la venta ya tiene un chofer activo, se actualiza en vez de duplicar
  const existingDrivers = await pgQuery('nios_driver', 'SELECT_BY_NIOS_SELLS', { id: niosDriver.id });
  const existingDriver = Array.isArray(existingDrivers) ? existingDrivers[0] : existingDrivers;

  if (existingDriver) {
    if (existingDriver.status === 5) {
      return res.status(409).json({ message: 'Esta entrega ya fue completada' });
    }
    const updatedDriver = await pgQuery('nios_driver', 'UPDATE', {
      id: existingDriver.id,
      driver_id: driverId,
      user_id: user
    });
    await pgQuery('nios_supplies', 'UPDATE', niosSupplyUpdate);
    return res.status(200).json(updatedDriver);
  }

  const createdNioSell = await pgQuery('nios_driver', 'INSERT', niosDriverSave);
  const updateNioSupply = await pgQuery('nios_supplies', 'UPDATE', niosSupplyUpdate);
  res.status(201).json(createdNioSell);
}));
app.post('/api/nios_defect', asyncHandler(async (req: any, res: any) => {
  const nios_defect: any = req.body;

  // Idempotencia: un insumo no puede tener dos reportes de defecto activos
  const existingDefects = await pgQuery('nios_defect', 'SELECT_BY_NIOS_SUPPLY', { id: nios_defect.nios_supplies_id });
  const existingDefect = Array.isArray(existingDefects) ? existingDefects[0] : existingDefects;
  if (existingDefect) {
    return res.status(409).json({ message: 'Este insumo ya tiene un reporte de defecto' });
  }

  const created = await pgQuery('nios_defect', 'INSERT', nios_defect);
  await syncDefectStock(created.id);
  let data={
    id:nios_defect.nios_supplies_id,
    is_enable: false
  }
  const update = await pgQuery('nios_supplies', 'UPDATE', data);

  res.status(201).json(created);
}));
app.put('/api/nios_defect/:id', asyncHandler(async (req: any, res: any) => {
  const id = parseInt(req.params.id, 10);
  const { status } = req.body;

  const dbNIO = {
    id,
    status: status
  };

  const created = await pgQuery('nios_defect', 'UPDATE', dbNIO);


  res.status(201).json(created);
}));
app.post('/api/nios_defect_imput', asyncHandler(async (req: any, res: any) => {
  try {

    const nios_defect: any = req.body;


    const created = await pgQuery(
      'cost_accounts_defect',
      'INSERT',
      nios_defect
    );


    console.log('Valores para UPDATE:', {
      price: nios_defect.price,
      account_id: nios_defect.account_id,
      price_type: typeof nios_defect.price,
      account_id_type: typeof nios_defect.account_id
    });

    const updateResult = await pool.query(
      `
        UPDATE cost_accounts
        SET spent = spent - $1
        WHERE id = $2
        RETURNING *
      `,
      [
        Number(nios_defect.price),
        nios_defect.account_id
      ]
    );

    console.log('RESULTADO UPDATE:', updateResult.rowCount);
    console.log('FILAS ACTUALIZADAS:', updateResult.rows);

    if (updateResult.rowCount === 0) {
      console.log('NO SE ENCONTRO LA CUENTA');
    }

    res.status(201).json({
      created,
      updatedRows: updateResult.rows
    });

  } catch (error) {
    console.error('ERROR EN /api/nios_defect_imput:', error);

    res.status(500).json({
      error: 'Error interno',
      detail: error
    });
  }
}));
app.get('/api/nios_defect', asyncHandler(async (req: any, res: any) => {

  const limit = Number(req.query.limit) || 10;
  const offset = Number(req.query.offset) || 0;

  const results = await pgQuery('nios_defect', 'SELECT_NIO_DEFECT', {
    limit,
    offset
  });

  res.status(200).json(results);
}));
app.get('/api/nios_defect_cost/:id', asyncHandler(async (req: any, res: any) => {
  const id = parseInt(req.params.id, 10);
  console.log(id)
  const results = await pgQuery('cost_accounts_defect', 'SELECT_NIO_DEFECT_COST', {
    id:id});

  res.status(200).json(results);
}));
app.put('/api/nios_sent_seller/:id', asyncHandler(async (req: any, res: any) => {
  const id = parseInt(req.params.id, 10);
  const { nioSuppliers,user } = req.body;

  const dbNIO = {
    id,
    status: 8,
    to_procurement_at: new Date().toISOString() // Genera: 2024-05-20T15:30:00.000Z
  };

  const result = await pgQuery('nios', 'UPDATE', dbNIO);

  const dataArray = Array.isArray(nioSuppliers) ? nioSuppliers : (nioSuppliers ? [nioSuppliers] : []);

  const results = dataArray.map((row: any) => ({
    id:row.id,
    user_id: user.id,
    status:8,
    sent_date:new Date().toISOString()
  }));


  const created = await pgQuery('nios_supplies', 'UPDATE_MANY', results);
  
  if (!result) {
    return res.status(404).json({ message: 'Nio no encontrado' });
  }

  res.json(result);
}));
app.put('/api/nios_sent_seller_true/:id', asyncHandler(async (req: any, res: any) => {
  const id = parseInt(req.params.id, 10);
  const { nioSuppliers,user } = req.body;

  const dbNIO = {
    id,
    status: 2,
    to_procurement_at: new Date().toISOString() // Genera: 2024-05-20T15:30:00.000Z
  };

  const result = await pgQuery('nios', 'UPDATE', dbNIO);

  const dataArray = Array.isArray(nioSuppliers) ? nioSuppliers : (nioSuppliers ? [nioSuppliers] : []);

  const results = dataArray.map((row: any) => ({
    id:row.id,
    user_id: user.id,
    status:2,
    sent_date:new Date().toISOString()
  }));


  const created = await pgQuery('nios_supplies', 'UPDATE_MANY', results);
  
  if (!result) {
    return res.status(404).json({ message: 'Nio no encontrado' });
  }

  res.json(result);
}));
app.put('/api/nios_finish_presupuest/:id', asyncHandler(async (req: any, res: any) => {
  const id = parseInt(req.params.id, 10);
  const { nioSuppliers,user } = req.body;

  const dbNIO = {
    id,
    status: 9,
    to_procurement_at: new Date().toISOString() // Genera: 2024-05-20T15:30:00.000Z
  };

  const result = await pgQuery('nios', 'UPDATE', dbNIO);

  const dataArray = Array.isArray(nioSuppliers) ? nioSuppliers : (nioSuppliers ? [nioSuppliers] : []);

  const results = dataArray.map((row: any) => ({
    id:row.id,
    user_id: user.id,
    status:9,
    price_individual:row.price_individual,
    quantity:row.quantity,
    sent_date:new Date().toISOString()
  }));


  const created = await pgQuery('nios_supplies', 'UPDATE_MANY', results);
  
  if (!result) {
    return res.status(404).json({ message: 'Nio no encontrado' });
  }

  res.json(result);
}));
app.put('/api/nios_finish_seller/:id', asyncHandler(async (req: any, res: any) => {
  const id = parseInt(req.params.id, 10);
  const dbNIO = {
    id,
    status: 3,
    to_logistics_at: new Date().toISOString() // Genera: 2024-05-20T15:30:00.000Z
  };
  const result = await pgQuery('nios', 'UPDATE', dbNIO);
  if (!result) {
    return res.status(404).json({ message: 'Nio no encontrado' });
  }
  res.json(result);
}));
app.put('/api/nios_finish_logic/:id', asyncHandler(async (req: any, res: any) => {
  const id = parseInt(req.params.id, 10);
  const dbNIO = {
    id,
    status: 4,
    to_transit_at: new Date().toISOString() // Genera: 2024-05-20T15:30:00.000Z
  };
  const result = await pgQuery('nios', 'UPDATE', dbNIO);
  if (!result) {
    return res.status(404).json({ message: 'Nio no encontrado' });
  }
  res.json(result);
}));
app.put('/api/nios_reception/:id', asyncHandler(async (req: any, res: any) => {
  const id = parseInt(req.params.id, 10);
  const { niosReception,user } = req.body;
  // Informar faltante: no cambia el estado ni el stock, solo registra y avisa por email.
  let ql=parseFloat(niosReception?.quantity_less)
  if (!Number.isFinite(ql) || ql <= 0) {
    return res.status(400).json({ message: 'Indique una cantidad faltante mayor a 0' });
  }
  const dbNIO2 = {
    id,
    quantity_less: ql,
    reception_user_id:user,
  };
  let result = await pgQuery('nios_driver', 'UPDATE', dbNIO2);
  let userR = await pgQuery('users', 'SELECT', { id: user });
  let niosR = await pgQuery('nios', 'SELECT', { id: niosReception.niosId });
  let obr = await pgQuery('projects', 'SELECT', { id: niosR.project_id });
  let chof = await pgQuery('drivers', 'SELECT', { id: niosReception.driverId });
  let suu = await pgQuery('supplies', 'SELECT', { id: niosReception.supplyId });

  {
    const allUsers = await pgQuery('users', 'SELECT');
    const allEmails = (allUsers as any[]).filter((u: any) => u.role_id !== 8).map((u: any) => u.email).filter(Boolean).join(',');
    const mailOptions = {
      from: '"Sistema LogiCost" <informationapp2626@gmail.com>',
      to: allEmails,
      subject: `⚠️ Alerta de Faltante - NIO ID: ${id}`,
      html: `
        <div style="font-family: sans-serif; border: 1px solid #e2e8f0; padding: 20px; border-radius: 8px;">
          <h2 style="color: #e11d48;">Aviso de Faltante Registrado</h2>
          <p>Se ha registrado un faltante en la recepción de mercadería.</p>
          <hr style="border: 0; border-top: 1px solid #eee;" />
          <p><strong>Obra:</strong> ${obr.name}</p>          
          <p><strong>ID de NIO:</strong> ${id}</p>
          <p><strong>Cantidad Faltante:</strong> <span style="color: #e11d48; font-weight: bold;">${ql}</span></p>
          <p><strong>Usuario que reporta:</strong> ${userR.name}</p>
           <p><strong>Detalle:</strong> ${niosReception.detail}</p>
           <p><strong>Insumo:</strong> ${suu.detail}</p>
           <p><strong>Orden de compra:</strong> ${niosReception.oc_number}</p>
           <p><strong>Proveedor</strong> ${niosReception.supplier}</p>
           <p><strong>Cofer</strong> ${chof.name}</p>
          

          <p><strong>Fecha:</strong> ${new Date().toLocaleString()}</p>
        </div>
      `
    };// Enviamos el mail de forma asíncrona pero sin bloquear la respuesta al cliente
    transporter.sendMail(mailOptions).catch(err => console.error("Error enviando email:", err));
  }
  res.json(result);
}));
app.get('/api/nios', asyncHandler(async (_: any, res: any) => {
  const rows = await pgQuery('nios', 'SELECT_NIOS_FIRST');
  const nios = rows.map((row: any) => ({
    id: row.id,
    projectId: row.project_id,
    needDate: row.need_date,
    creationDate: row.creation_date,
    toProcurementAt: row.to_procurement_at,
    toLogisticsAt: row.to_logistics_at,
    toTransitAt: row.to_transit_at,
    completedAt: row.completed_at,
    status: row.status,
    userId: row.user_id,
    isEnable: row.is_enable
  }));
  res.json(nios);

}));
app.get('/api/nios_history', asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  if (!authUser || authUser.role_id === 8) {
    return res.status(403).json({ message: 'Sin permisos' });
  }

  const projectId = req.query.projectId ? parseInt(req.query.projectId, 10) : null;
  const limit = Number(req.query.limit) || 10;
  const offset = Number(req.query.offset) || 0;
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : null;
  const status = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : null;
  const accountId = req.query.accountId ? parseInt(req.query.accountId, 10) : null;

  const rows = await pgQuery('nios_supplies', 'SELECT_NIOS_HISTORY', {
    projectId,
    userId: authUser.id,
    roleId: authUser.role_id,
    search,
    status,
    accountId,
    limit,
    offset
  });

  const total = rows.length > 0 ? parseInt(rows[0].total, 10) : 0;
  const data = rows.map((row: any) => ({
    nioId: row.nio_id,
    projectId: row.project_id,
    projectName: row.project_name,
    supply: row.supply,
    unit: row.unit,
    supplyId: row.supply_id,
    quantity: parseFloat(row.quantity),
    accountName: row.account_name,
    accountDetail: row.account_detail,
    ocNumber: row.oc_number || '',
    supplier: row.supplier || '',
    priceIndividual: row.price_individual ? parseFloat(row.price_individual) : 0,
    priceTotal: row.price_total ? parseFloat(row.price_total) : 0,
    driverName: row.driver_name || '',
    quantityLess: parseFloat(row.quantity_less || 0),
    supplyStatus: row.supply_status,
    estado: row.estado,
    creationDate: row.creation_date,
    toProcurementAt: row.to_procurement_at,
    toLogisticsAt: row.to_logistics_at,
    toTransitAt: row.to_transit_at,
    completedAt: row.completed_at,
    defectDate: row.defect_date
  }));

  res.json({ data, total });
}));
app.get('/api/nios_supplier', asyncHandler(async (_: any, res: any) => {
  const rows = await pgQuery('nios_supplies', 'SELECT_NIOS_SECOND');
  const nios_supplier = rows.map((row: any) => ({
    id: row.id,
    niosId: row.nios_id,
    supplyId: row.supplies_id,
    status: row.status,
    userId: row.user_id,
    quantity: parseFloat(row.quantity),
    price_individual: parseFloat(row.price_individual),
    accountId: row.account_id,
    detail: row.detail,
    isReturn: !!row.is_return
  }));
  res.json(nios_supplier);

}));
app.get('/api/nios_sells', asyncHandler(async (_: any, res: any) => {
const rows = await pgQuery('nios_sells', 'SELECT_NIOS_THIRD');
  const nios_sells = rows.map((row: any) => ({
    id: row.id,
    nios_supplies_id: row.nios_supplies_id,
    user_id: row.user_id,
    creation_date: row.creation_date,
    oc_number: row.oc_number,
    price_individual: parseFloat(row.price_individual),
    supplier: row.supplier,
    detail: row.detail,
    price_total: parseFloat(row.price_total)
  }));
  res.json(nios_sells);
}));
app.get('/api/nios_driver', asyncHandler(async (_: any, res: any) => {
const rows = await pgQuery('nios_driver', 'SELECT_NIOS_FOURTH');
  const nios_driver = rows.map((row: any) => ({
    nios_drivers_id: row.id,
    nios_sells_id: row.nios_sells_id,
    user_id: row.user_id,
    driver_date: row.creation_date,
    status_transit: row.status,
    quantity_less: parseFloat(row.quantity_less),
    quantity_received: parseFloat(row.quantity_received || 0),
    driver_id: row.driver_id,
    reception_date: row.reception_date,
    reception_user_id: row.reception_user_id
  }));
  res.json(nios_driver);
}));
app.get('/api/nios_completed', asyncHandler(async (_: any, res: any) => {
  const rows = await pgQuery('nios_driver', 'SELECT_NIOS_COMPLETED');
  res.json(rows);
}));
app.put('/api/nios_finish_nio/:id', asyncHandler(async (req: any, res: any) => {
  const id = parseInt(req.params.id, 10);
  const dbNIO = {
    id,
    status: 5,
    completed_at: new Date().toISOString() // Genera: 2024-05-20T15:30:00.000Z
  };
  const result = await pgQuery('nios', 'UPDATE', dbNIO);
  if (!result) {
    return res.status(404).json({ message: 'Nio no encontrado' });
  }
  res.json(result);
}));
app.delete('/api/nios_supplier/:id', asyncHandler(async (req: any, res: any) => {
  const { id } = req.params;

  const nioSupply = await pgQuery('nios_supplies', 'SELECT', { id });
  if (!nioSupply) return res.status(404).json({ message: 'Insumo no encontrado' });

  const result = await pgQuery('nios_supplies', 'UPDATE', { id, is_enable: false });

  try {
    const nio      = await pgQuery('nios',     'SELECT', { id: nioSupply.nios_id });
    const project  = await pgQuery('projects', 'SELECT', { id: nio?.project_id });
    const supply   = await pgQuery('supplies', 'SELECT', { id: nioSupply.supplies_id });
    const allUsers = await pgQuery('users',    'SELECT');
    const allEmails = (allUsers as any[]).filter((u: any) => u.role_id !== 8).map((u: any) => u.email).filter(Boolean).join(',');

    const mailOptions = {
      from: '"Sistema LogiCost" <informationapp2626@gmail.com>',
      to: allEmails,
      subject: `🗑️ Insumo Descartado - NIO ID: ${nioSupply.nios_id} | ${project?.name ?? ''}`,
      html: `
        <div style="font-family: sans-serif; border: 1px solid #e2e8f0; padding: 20px; border-radius: 8px; max-width: 600px;">
          <h2 style="color: #dc2626;">Insumo Descartado de NIO</h2>
          <p>Se ha descartado un insumo de una Necesidad Interna de Obra. Este insumo <strong>no contará como deducción del presupuesto</strong>.</p>
          <hr style="border: 0; border-top: 1px solid #eee; margin: 12px 0;" />
          <p><strong>Obra:</strong> ${project?.name ?? '-'}</p>
          <p><strong>NIO ID:</strong> ${nioSupply.nios_id}</p>
          <p><strong>Insumo descartado:</strong> ${supply?.detail ?? '-'} (${supply?.code ?? '-'})</p>
          <p><strong>Cantidad descartada:</strong> <span style="color: #dc2626; font-weight: bold;">${nioSupply.quantity} ${supply?.unit ?? ''}</span></p>
          <p><strong>Detalle del pedido:</strong> ${nioSupply.detail ?? '-'}</p>
          <p><strong>Fecha:</strong> ${new Date().toLocaleString('es-AR')}</p>
          <hr style="border: 0; border-top: 1px solid #eee; margin: 12px 0;" />
          <p style="color: #b45309; background: #fef3c7; padding: 10px; border-radius: 6px;">
            ⚠️ Por favor contactar a <strong>Compras</strong> para entender la razón del descarte y definir cómo proseguir con el pedido.
          </p>
        </div>
      `
    };
    transporter.sendMail(mailOptions).catch(err => console.error('Error enviando email descarte:', err));
  } catch (emailErr) {
    console.error('Error preparando email de descarte:', emailErr);
  }

  res.json({ message: 'Insumo eliminado correctamente', result });
}));

app.delete('/api/nio/:id', asyncHandler(async (req: any, res: any) => {
  const { id } = req.params;

  const result = await pgQuery('nios', 'UPDATE', {
    id,
    is_enable: false
  });

  if (!result) {
    return res.status(404).json({ message: 'Nio no encontrado' });
  }

  res.json({ message: 'Nio deshabilitado con éxito', user: result });
}));
/* ---------- API SUPPLIES ---------- */
app.get('/api/supplies', asyncHandler(async (_: any, res: any) => {
  const rows = await pgQuery('supplies', 'SELECT');
  const supplies = rows.map((row: any) => ({
    id: row.id,
    code: row.code,
    detail: row.detail,
    unit: row.unit,
    bestPrice: row.best_price,
    bestSupplier: row.best_supplier,
    isStockable: row.is_stockable ?? true,
    isEnable: row.is_enable
  }));
  res.json(supplies);

}));

app.post('/api/supplies', asyncHandler(async (req: any, res: any) => {
  const supply: Supply[] = req.body;
  const dataArray = Array.isArray(supply) ? supply : (supply ? [supply] : []);

  const results = dataArray.map((row: Supply) => ({
    code: row.code,
    detail: row.detail,
    unit: row.unit,
    is_stockable: row.isStockable ?? true
  }));

  const created = await pgQuery('supplies', 'INSERT_MANY', results);
  res.status(201).json(created);
}));

app.put('/api/supplies/:id', asyncHandler(async (req: any, res: any) => {
  const id = parseInt(req.params.id, 10);
  const supply: Supply = req.body;

  const dbSupply = {
    id,
    code: supply.code,
    detail: supply.detail,
    unit: supply.unit,
    ...(supply.isStockable !== undefined && { is_stockable: supply.isStockable }),
    is_enable: true
  };

  const result = await pgQuery('supplies', 'UPDATE', dbSupply);

  if (!result) {
    return res.status(404).json({ message: 'Insumo no encontrado' });
  }

  res.json(result);
}));
app.delete('/api/supplies/:id', asyncHandler(async (req: any, res: any) => {
  const { id } = req.params;

  // Verificar si el insumo está siendo usado en algún NIO
  const inUseCheck = await pool.query(
    `SELECT 1 FROM nios_supplies WHERE supplies_id = $1 AND is_enable = TRUE LIMIT 1`,
    [id]
  );

  if (inUseCheck.rows.length > 0) {
    return res.status(409).json({
      error: 'supply_in_use',
      message: 'Este insumo está siendo utilizado en uno o más NIOs y no puede ser eliminado.'
    });
  }

  const result = await pgQuery('supplies', 'UPDATE', {
    id,
    is_enable: false
  });

  if (!result) {
    return res.status(404).json({ message: 'Insumo no encontrado' });
  }

  res.json({ message: 'Insumo deshabilitado con éxito', user: result });
}));

/* ---------- API CHOFERES ---------- */
app.get('/api/drivers', asyncHandler(async (_: any, res: any) => {
  const rows = await pgQuery('drivers', 'SELECT');
  const drivers = rows.map((row: any) => ({
    id: row.id,
    name: row.name,
    vehicle: row.vehicle,
    phone: row.phone,
    isEnable: row.is_enable
  }));
  res.json(drivers);

}));



app.post('/api/drivers', asyncHandler(async (req: any, res: any) => {
  const driver: Driver = req.body;

  const dbDriver = {
    name: driver.name,
    phone: driver.phone,
    vehicle: driver.vehicle
  };


  const created = await pgQuery('drivers', 'INSERT', dbDriver);
  res.status(201).json(created);
}));

app.put('/api/drivers/:id', asyncHandler(async (req: any, res: any) => {
  const { id } = req.params;
  const driver: Driver = req.body;

  const dbDriver = {
    id,
    name: driver.name,
    phone: driver.phone,
    vehicle: driver.vehicle,
    is_enable: true
  };

  const result = await pgQuery('drivers', 'UPDATE', dbDriver);

  if (!result) {
    return res.status(404).json({ message: 'Chofer no encontrado' });
  }

  res.json(result);
}));
app.delete('/api/drivers/:id', asyncHandler(async (req: any, res: any) => {
  const { id } = req.params;

  // Verificar si el chofer está siendo usado en algún NIO
  const inUseCheck = await pool.query(
    `SELECT 1 FROM nios_driver WHERE driver_id = $1 AND is_enable = TRUE LIMIT 1`,
    [id]
  );

  if (inUseCheck.rows.length > 0) {
    return res.status(409).json({
      error: 'driver_in_use',
      message: 'Este chofer está siendo utilizado en uno o más NIOs y no puede ser eliminado.'
    });
  }

  const result = await pgQuery('drivers', 'UPDATE', {
    id,
    is_enable: false
  });

  if (!result) {
    return res.status(404).json({ message: 'Chofer no encontrado' });
  }

  res.json({ message: 'Chofer deshabilitado con éxito', user: result });
}));

/* ---------- API GEMINI ---------- */
app.post('/api/gemini/extract-budget', asyncHandler(async (req: any, res: any) => {
  const { file } = req.body;

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const prompt = `Actúa como un experto en presupuestos de construcción y auditoría de costos. 
  Analiza la información proporcionada (ya sea un PDF o datos de una planilla Excel) y extrae TODA la estructura de costos.
  
  REGLAS DE EXTRACCIÓN:
  1. Identifica "name": Es el identificador de la cuenta. Puede ser un número (ej: 1, 1.1), un número con letras (ej: 01.A, 2B) o solo letras/texto corto (ej: A, ITEM). Es únicamente un código o etiqueta, NO una descripción.
  2. Identifica "detail": Es el texto descriptivo o nombre del rubro/item asociado a la cuenta (ej: "Movimiento de suelos", "Estructura de hormigón"). Es siempre una descripción, nunca un código.
  3. Identifica "cost": El monto total presupuestado. Limpia símbolos de moneda y separadores de miles.
  4. Identifica "incidence": Porcentaje de incidencia (%) de la cuenta. Si no está, calcúlalo como (costo_item / costo_total) * 100.
  
  RESTRICCIONES:
  - Solo devuelve un JSON array. No incluyas explicaciones.
  - Asegúrate de no duplicar items si hay subtotales y totales. Prioriza los items de menor nivel.
  
  Devuelve exclusivamente un JSON array de objetos con este esquema:
  [{"name": string, "detail": string, "cost": number, "incidence": number}]`;

  const parts: any[] = [{ text: prompt }];
  if (file) parts.push({ inlineData: file });

  const response = await ai.models.generateContent({
    model: 'gemini-3.6-flash',
    contents: { parts },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            detail: { type: Type.STRING },
            cost: { type: Type.NUMBER },
            incidence: { type: Type.NUMBER }
          },
          required: ['name', 'detail', 'cost']
        }
      }
    }
  });

  res.json(JSON.parse(response.text || '[]'));
}));

app.post('/api/gemini/extract-supplies', asyncHandler(async (req: any, res: any) => {
  const { file } = req.body;

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const prompt = `Extrae la base de datos de insumos y materiales de este documento. 
  Busca:
  1. Código del insumo
  2. Detalle/Descripción del insumo (ej. Bolsa de cemento x 50kg)
  3. Unidad de medida (ej. Bolsa, kg, m3, Global)
  
  Ejemplo de unidades de medida: 
  Detalle: cemento minetti x 50 kg -> Bolsa
  Detalle: cal x 20 kg -> Bolsa
  Detalle: arena x 6 -> m3
  Detalle: ripio x 6 -> m3
  Detalle: estabilizado x 6 -> m3
  Detalle: hierro 8 mm -> barra
  
  Devuelve exclusivamente un JSON array de objetos.`;

  const parts: any[] = [{ text: prompt }];
  if (file) parts.push({ inlineData: file });

  const response = await ai.models.generateContent({
    model: 'gemini-3.6-flash',
    contents: { parts },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            code: { type: Type.STRING },
            detail: { type: Type.STRING },
            unit: { type: Type.STRING }
          },
          required: ['code', 'detail', 'unit']
        }
      }
    }
  });

  res.json(JSON.parse(response.text || '[]'));
}));

/* ---------- API PAGOS INTANGIBLES ---------- */
app.get('/api/intangible-payments', asyncHandler(async (_: any, res: any) => {
  const rows = await pgQuery('intangible_payments', 'SELECT_INTANGIBLE_PAYMENTS');
  const dataArray = Array.isArray(rows) ? rows : [];

  const result = dataArray.map((row: any) => ({
    id: row.id,
    descripcion: row.description,
    estado: row.status,
    precio: Number(row.price),
    obraImputarId: row.project_id,
    obraImputar: row.project_name ?? '',
    cuentaImputacionId: row.cost_account_id,
    cuentaImputacion: row.cost_account_name
      ? `${row.cost_account_name} - ${row.cost_account_detail ?? ''}`
      : (row.cost_account_detail ?? ''),
    fecha: row.created_at instanceof Date
      ? row.created_at.toISOString().split('T')[0]
      : String(row.created_at ?? '').split('T')[0],
  }));

  res.json(result);
}));

app.post('/api/intangible-payments', uploadInvoices.single('document'), asyncHandler(async (req: any, res: any) => {  
  const { descripcion, precio, obraImputarId, cuentaImputacionId } = req.body;
const authUser = req.user as any;
  const created = await pgQuery('intangible_payments', 'INSERT', {
    description: descripcion,
    status: 'pendiente',
    price: precio,
    project_id: obraImputarId,
    cost_account_id: cuentaImputacionId,
  });
  if (req.file) {
    const today = new Date().toISOString().split('T')[0];
    await pgQuery('project_invoices', 'INSERT', {
      project_id: parseInt(obraImputarId),
      detail: descripcion?.trim() || null,
      invoice_date: today,
      document_name: req.file.filename,
      document_original_name: req.file.originalname,
      created_by: authUser?.id ?? null
    });
  }
  res.status(201).json({ id: created.id });
}));

app.put('/api/intangible-payments/:id/aprobar', asyncHandler(async (req: any, res: any) => {
  const id = parseInt(req.params.id, 10);

  const payment = await pgQuery('intangible_payments', 'SELECT', { id });
  if (!payment) return res.status(404).json({ message: 'Pago no encontrado' });
  if (payment.status !== 'pendiente') {
    return res.status(400).json({ message: 'Solo se pueden aprobar pagos en estado pendiente' });
  }

  await pgQuery('intangible_payments', 'UPDATE', { id, status: 'aprobado' });

  await pgQuery('cost_accounts', 'UPDATE_COUNT', {
    id: payment.cost_account_id,
    column: 'spent',
    amount: Number(payment.price),
  });

  res.json({ message: 'Pago aprobado y consumo registrado en cuenta de costo' });
}));

app.put('/api/intangible-payments/:id/no-aprobar', asyncHandler(async (req: any, res: any) => {
  const id = parseInt(req.params.id, 10);

  const payment = await pgQuery('intangible_payments', 'SELECT', { id });
  if (!payment) return res.status(404).json({ message: 'Pago no encontrado' });
  if (payment.status !== 'pendiente') {
    return res.status(400).json({ message: 'Solo se pueden rechazar pagos en estado pendiente' });
  }

  await pgQuery('intangible_payments', 'UPDATE', { id, status: 'no_aprobado' });

  res.json({ message: 'Pago marcado como no aprobado' });
}));

app.delete('/api/intangible-payments/:id', asyncHandler(async (req: any, res: any) => {
  const id = parseInt(req.params.id, 10);

  const result = await pgQuery('intangible_payments', 'UPDATE', { id, is_enable: false });
  if (!result) return res.status(404).json({ message: 'Pago no encontrado' });

  res.json({ message: 'Pago eliminado con éxito' });
}));
/* ---------- API STOCK ---------- */
const STOCK_EDIT_ROLES = [1, 2, 3];

const withTransaction = async <T>(fn: (client: any) => Promise<T>): Promise<T> => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

// Recepción parcial (carga): registra la entrega, suma al stock y completa el ítem al llegar a lo pedido.
app.post('/api/nios_reception/:id/receive', asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  if (!authUser || !STOCK_EDIT_ROLES.includes(authUser.role_id)) {
    return res.status(403).json({ message: 'Sin permisos' });
  }
  const id = parseInt(req.params.id, 10);
  const quantity = Math.round(Number(req.body?.quantity) * 100) / 100;
  const detail = typeof req.body?.detail === 'string' ? req.body.detail.trim() || null : null;
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return res.status(400).json({ message: 'Indique una cantidad recibida mayor a 0' });
  }

  const outcome = await withTransaction(async (client) => {
    const { rows } = await client.query(`
      SELECT nd.id, nd.reception_date, COALESCE(nd.quantity_received, 0) AS quantity_received,
             ns.id AS nios_supplies_id, nsell.id AS nios_sells_id, COALESCE(ns.quantity, 0) AS ordered,
             n.id AS nio_id, n.project_id, ns.supplies_id, s.unit, COALESCE(s.is_stockable, TRUE) AS is_stockable,
             (COALESCE(ns.is_return, FALSE) OR COALESCE(nsell.price_individual, 0) < 0) AS is_return
      FROM nios_driver nd
      INNER JOIN nios_sells nsell ON nd.nios_sells_id = nsell.id
      INNER JOIN nios_supplies ns ON nsell.nios_supplies_id = ns.id
      INNER JOIN nios n ON ns.nios_id = n.id
      INNER JOIN supplies s ON ns.supplies_id = s.id
      WHERE nd.id = $1 AND nd.is_enable = TRUE AND ns.is_enable = TRUE
      FOR UPDATE OF nd
    `, [id]);
    const row = rows[0];
    if (!row) return { status: 404, message: 'Recepción no encontrada' };
    if (row.reception_date) return { status: 400, message: 'La recepción ya está completa' };

    const ordered = parseFloat(row.ordered);
    const received = parseFloat(row.quantity_received);
    const total = Math.round((received + quantity) * 100) / 100;
    if (total > ordered) {
      return { status: 400, message: `La cantidad supera lo pendiente (${Math.round((ordered - received) * 100) / 100})` };
    }
    const completed = total >= ordered;

    // Devolución: la mercadería tiene que estar en el stock de esta obra para poder salir
    let returnStock: any = null;
    if (row.is_stockable && row.is_return) {
      const { rows: stocks } = await client.query(`
        SELECT id, COALESCE(quantity, 0) AS quantity FROM project_stocks
        WHERE project_id = $1 AND supply_id = $2 AND is_enable = TRUE FOR UPDATE
      `, [row.project_id, row.supplies_id]);
      const available = stocks[0] ? parseFloat(stocks[0].quantity) : 0;
      if (available < quantity) {
        return { status: 400, message: `Stock insuficiente en esta obra para devolver (disponible: ${available})` };
      }
      returnStock = stocks[0];
    }

    const { rows: inserted } = await client.query(`
      INSERT INTO nios_receptions (nios_driver_id, nios_supplies_id, user_id, quantity, detail)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `, [id, row.nios_supplies_id, authUser.id, quantity, detail]);

    if (returnStock) {
      // Devolución: la mercadería sale de obra, se resta del stock y queda en el historial
      const before = parseFloat(returnStock.quantity);
      const after = Math.round((before - quantity) * 100) / 100;
      await client.query(`UPDATE project_stocks SET quantity = $1, last_updated = CURRENT_TIMESTAMP WHERE id = $2`, [after, returnStock.id]);
      await client.query(`
        INSERT INTO stock_consumptions (project_stock_id, project_id, supply_id, user_id, quantity, quantity_before, quantity_after, detail)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `, [returnStock.id, row.project_id, row.supplies_id, authUser.id, quantity, before, after, `Devolución de mercadería - NIO #${row.nio_id}`]);
      await client.query(`UPDATE nios_driver SET stock_received = COALESCE(stock_received, 0) - $1 WHERE id = $2`, [quantity, id]);
    } else if (row.is_stockable) {
      await addProjectStock(client, row.project_id, row.supplies_id, String(quantity), row.unit);
      await client.query(`UPDATE nios_driver SET stock_received = COALESCE(stock_received, 0) + $1 WHERE id = $2`, [quantity, id]);
    }
    const { rows: updated } = await client.query(`
      UPDATE nios_driver
      SET quantity_received = $1, reception_user_id = $2
          ${completed ? ', status = 5, reception_date = CURRENT_TIMESTAMP' : ''}
      WHERE id = $3
      RETURNING quantity_received, reception_date
    `, [total, authUser.id, id]);
    if (completed) {
      await client.query(`UPDATE nios_supplies SET status = 5 WHERE id = $1`, [row.nios_supplies_id]);
      await client.query(`UPDATE nios_sells SET status = 5 WHERE id = $1`, [row.nios_sells_id]);
    }
    return {
      status: 201,
      body: {
        receptionId: inserted[0].id,
        quantityReceived: parseFloat(updated[0].quantity_received),
        ordered,
        completed,
        receptionDate: updated[0].reception_date
      }
    };
  });

  if (outcome.status !== 201) {
    return res.status(outcome.status).json({ message: outcome.message });
  }
  res.status(201).json(outcome.body);
}));

app.get('/api/nios_reception/:id/receptions', asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  if (!authUser || authUser.role_id === 8) {
    return res.status(403).json({ message: 'Sin permisos' });
  }
  const id = parseInt(req.params.id, 10);
  const { rows } = await pool.query(`
    SELECT r.id, r.quantity, r.detail, r.received_at, r.user_id,
           TRIM(CONCAT(u.name, ' ', COALESCE(u.last_name, ''))) AS user_name
    FROM nios_receptions r
    LEFT JOIN users u ON r.user_id = u.id
    WHERE r.nios_driver_id = $1 AND r.is_enable = TRUE
    ORDER BY r.received_at
  `, [id]);
  res.json(rows.map((row: any) => ({
    id: row.id,
    quantity: parseFloat(row.quantity),
    detail: row.detail,
    receivedAt: row.received_at,
    userId: row.user_id,
    userName: row.user_name
  })));
}));

// NIO defectuosa: solo lo recibido en buen estado (quantity_recived) cuenta como stock de ese pedido.
// Se ajusta por la diferencia contra lo ya sumado por recepciones/defectos previos del mismo nios_supplies.
const syncDefectStock = (niosDefectId: number) => withTransaction(async (client) => {
  const { rows } = await client.query(`
    SELECT d.id, n.project_id, ns.supplies_id, s.unit,
           COALESCE(d.quantity_recived, 0)
             - COALESCE((SELECT SUM(nd.stock_received) FROM nios_driver nd
                         INNER JOIN nios_sells nsell ON nd.nios_sells_id = nsell.id
                         WHERE nsell.nios_supplies_id = ns.id), 0)
             - COALESCE((SELECT SUM(o.stock_received) FROM nios_defect o
                         WHERE o.nios_supplies_id = ns.id), 0) AS delta
    FROM nios_defect d
    INNER JOIN nios_supplies ns ON d.nios_supplies_id = ns.id
    INNER JOIN nios n ON ns.nios_id = n.id
    INNER JOIN supplies s ON ns.supplies_id = s.id
    WHERE d.id = $1 AND COALESCE(s.is_stockable, TRUE) = TRUE
      AND COALESCE(ns.is_return, FALSE) = FALSE
      AND NOT EXISTS (SELECT 1 FROM nios_sells x WHERE x.nios_supplies_id = ns.id AND x.price_individual < 0)
    FOR UPDATE OF d, ns
  `, [niosDefectId]);
  const row = rows[0];
  if (!row || parseFloat(row.delta) === 0) return;

  await addProjectStock(client, row.project_id, row.supplies_id, row.delta, row.unit);
  await client.query(`UPDATE nios_defect SET stock_received = COALESCE(stock_received, 0) + $1 WHERE id = $2`, [row.delta, row.id]);
});

const addProjectStock = (client: any, projectId: number, supplyId: number, delta: string, unit: string) => client.query(`
  INSERT INTO project_stocks (project_id, supply_id, quantity, unit, last_updated)
  VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
  ON CONFLICT (project_id, supply_id) DO UPDATE
    SET quantity = COALESCE(project_stocks.quantity, 0) + EXCLUDED.quantity,
        last_updated = CURRENT_TIMESTAMP,
        is_enable = TRUE
`, [projectId, supplyId, delta, unit]);

app.get('/api/stock', asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  if (!authUser || authUser.role_id === 8) {
    return res.status(403).json({ message: 'Sin permisos' });
  }
  const projectId = req.query.projectId ? parseInt(req.query.projectId, 10) : null;

  const { rows } = await pool.query(`
    SELECT ps.id, ps.project_id, p.name AS project_name, ps.supply_id, s.code, s.detail,
           COALESCE(ps.unit, s.unit) AS unit, COALESCE(ps.quantity, 0) AS quantity, ps.last_updated
    FROM project_stocks ps
    INNER JOIN projects p ON ps.project_id = p.id
    INNER JOIN supplies s ON ps.supply_id = s.id
    WHERE ps.is_enable = TRUE
      AND p.is_enable = TRUE
      AND COALESCE(s.is_stockable, TRUE) = TRUE
      AND ($1::integer IS NULL OR ps.project_id = $1)
      AND (
        $2::integer = 1
        OR $2::integer NOT IN (2, 3)
        OR p.project_manager_id = $3
        OR p.general_manager_id = $3
        OR p.id IN (SELECT project_id FROM project_users WHERE user_id = $3 AND is_enable = TRUE)
      )
    ORDER BY p.name, s.detail
  `, [projectId, authUser.role_id, authUser.id]);

  res.json(rows.map((row: any) => ({
    id: row.id,
    projectId: row.project_id,
    projectName: row.project_name,
    supplyId: row.supply_id,
    code: row.code,
    detail: row.detail,
    unit: row.unit,
    quantity: parseFloat(row.quantity),
    lastUpdated: row.last_updated
  })));
}));

app.post('/api/stock/:id/consume', asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  if (!authUser || !STOCK_EDIT_ROLES.includes(authUser.role_id)) {
    return res.status(403).json({ message: 'Sin permisos' });
  }
  const id = parseInt(req.params.id, 10);
  const quantity = Number(req.body?.quantity);
  const detail = typeof req.body?.detail === 'string' ? req.body.detail.trim() || null : null;
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return res.status(400).json({ message: 'Indique una cantidad mayor a 0' });
  }

  const outcome = await withTransaction(async (client) => {
    const { rows } = await client.query(`
      UPDATE project_stocks
      SET quantity = COALESCE(quantity, 0) - $1, last_updated = CURRENT_TIMESTAMP
      WHERE id = $2 AND is_enable = TRUE AND COALESCE(quantity, 0) >= $1
      RETURNING *, quantity + $1 AS quantity_before
    `, [quantity, id]);
    const stock = rows[0];
    if (!stock) return null;

    const log = await client.query(`
      INSERT INTO stock_consumptions (project_stock_id, project_id, supply_id, user_id, quantity, quantity_before, quantity_after, detail)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `, [stock.id, stock.project_id, stock.supply_id, authUser.id, quantity, stock.quantity_before, stock.quantity, detail]);
    return { stock, log: log.rows[0] };
  });

  if (!outcome) {
    const exists = await pool.query(`SELECT quantity FROM project_stocks WHERE id = $1 AND is_enable = TRUE`, [id]);
    if (exists.rows.length === 0) {
      return res.status(404).json({ message: 'Stock no encontrado' });
    }
    return res.status(400).json({ message: `Stock insuficiente (disponible: ${parseFloat(exists.rows[0].quantity ?? 0)})` });
  }

  res.status(201).json({
    id: outcome.stock.id,
    quantity: parseFloat(outcome.stock.quantity),
    lastUpdated: outcome.stock.last_updated,
    consumptionId: outcome.log.id
  });
}));

app.get('/api/stock/:id/consumptions', asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  if (!authUser || authUser.role_id === 8) {
    return res.status(403).json({ message: 'Sin permisos' });
  }
  const id = parseInt(req.params.id, 10);

  const { rows } = await pool.query(`
    SELECT sc.*, TRIM(CONCAT(u.name, ' ', COALESCE(u.last_name, ''))) AS user_name
    FROM stock_consumptions sc
    LEFT JOIN users u ON sc.user_id = u.id
    WHERE sc.project_stock_id = $1 AND sc.is_enable = TRUE
    ORDER BY sc.created_at DESC
  `, [id]);

  res.json(rows.map((row: any) => ({
    id: row.id,
    projectStockId: row.project_stock_id,
    projectId: row.project_id,
    supplyId: row.supply_id,
    userId: row.user_id,
    userName: row.user_name,
    quantity: parseFloat(row.quantity),
    quantityBefore: row.quantity_before !== null ? parseFloat(row.quantity_before) : undefined,
    quantityAfter: row.quantity_after !== null ? parseFloat(row.quantity_after) : undefined,
    detail: row.detail,
    createdAt: row.created_at
  })));
}));

/* ---------- API PAGOS CLIENTES ---------- */
app.get('/api/client-payments', asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  let result;
  const baseQuery = `
    SELECT cp.*, p.name AS project_name, cu.name AS created_by_name,
           ARRAY_REMOVE(ARRAY_AGG(DISTINCT pu.user_id), NULL) AS client_user_ids
    FROM client_payments cp
    JOIN projects p ON cp.project_id = p.id
    LEFT JOIN users cu ON cp.created_by = cu.id
    LEFT JOIN project_users pu ON cp.project_id = pu.project_id AND pu.is_enable = TRUE`;
  if ([1, 4, 5, 6, 7].includes(authUser.role_id)) {
    result = await pool.query(`${baseQuery} WHERE cp.is_enable = TRUE GROUP BY cp.id, p.name, cu.name ORDER BY cp.created_at DESC`);
  } else {
    result = await pool.query(`${baseQuery} WHERE cp.is_enable = TRUE AND (p.general_manager_id = $1 OR p.project_manager_id = $1 OR cp.project_id IN (SELECT project_id FROM project_users WHERE user_id = $1 AND is_enable = TRUE)) GROUP BY cp.id, p.name, cu.name ORDER BY cp.created_at DESC`, [authUser.id]);
  }
  res.json(result.rows.map(mapPaymentRow));
}));

app.get('/api/client-payments/documents/:filename', isAuthenticated, (req, res) => {
  const filePath = path.join(clientPaymentsDir, req.params.filename);
  if (fs.existsSync(filePath)) {
    res.sendFile(filePath);
  } else {
    res.status(404).json({ message: 'Documento no encontrado' });
  }
});

app.post('/api/client-payments', isAuthenticated, uploadClientPayments.single('document'), asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  if (![1, 2, 3].includes(authUser.role_id)) return res.status(403).json({ message: 'Solo administrador, gerente o jefe de obra puede registrar pagos' });

  const { projectId, amount, paymentDate, currency, detail } = req.body;

  const created = await pgQuery('client_payments', 'INSERT', {
    project_id: parseInt(projectId),
    amount: parseFloat(amount),
    payment_date: paymentDate,
    currency,
    detail: detail || null,
    document_name: req.file?.filename ?? null,
    document_original_name: req.file?.originalname ?? null,
    created_by: authUser.id
  });

  const full = await pool.query(`
    SELECT cp.*, p.name AS project_name, cu.name AS created_by_name,
           ARRAY_REMOVE(ARRAY_AGG(DISTINCT pu.user_id), NULL) AS client_user_ids
    FROM client_payments cp JOIN projects p ON cp.project_id = p.id
    LEFT JOIN users cu ON cp.created_by = cu.id
    LEFT JOIN project_users pu ON cp.project_id = pu.project_id AND pu.is_enable = TRUE
    WHERE cp.id = $1 GROUP BY cp.id, p.name, cu.name
  `, [created.id]);

  res.status(201).json(mapPaymentRow(full.rows[0]));
}));

/* ---------- API AVANCES DE OBRA ---------- */
const mapAdvanceRow = (row: any) => ({
  id: row.id,
  projectId: row.project_id,
  projectName: row.project_name,
  clientUserIds: row.client_user_ids || [],
  detail: row.detail,
  advanceDate: row.advance_date instanceof Date
    ? row.advance_date.toISOString().split('T')[0]
    : String(row.advance_date ?? '').split('T')[0],
  documentName: row.document_name,
  documentOriginalName: row.document_original_name,
  createdByName: row.created_by_name,
  createdAt: row.created_at
});

app.get('/api/project-advances', asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  let result;
  const baseQuery = `
    SELECT pa.*, p.name AS project_name, cu.name AS created_by_name,
           ARRAY_REMOVE(ARRAY_AGG(DISTINCT pu.user_id), NULL) AS client_user_ids
    FROM project_advances pa
    JOIN projects p ON pa.project_id = p.id
    LEFT JOIN users cu ON pa.created_by = cu.id
    LEFT JOIN project_users pu ON pa.project_id = pu.project_id AND pu.is_enable = TRUE`;
  if ([1, 4, 5, 6, 7].includes(authUser.role_id)) {
    result = await pool.query(`${baseQuery} WHERE pa.is_enable = TRUE GROUP BY pa.id, p.name, cu.name ORDER BY pa.created_at DESC`);
  } else {
    result = await pool.query(`${baseQuery} WHERE pa.is_enable = TRUE AND (p.general_manager_id = $1 OR p.project_manager_id = $1 OR pa.project_id IN (SELECT project_id FROM project_users WHERE user_id = $1 AND is_enable = TRUE)) GROUP BY pa.id, p.name, cu.name ORDER BY pa.created_at DESC`, [authUser.id]);
  }
  res.json(result.rows.map(mapAdvanceRow));
}));

app.get('/api/project-advances/documents/:filename', isAuthenticated, (req, res) => {
  const filePath = path.join(advancesDir, req.params.filename);
  if (fs.existsSync(filePath)) res.sendFile(filePath);
  else res.status(404).json({ message: 'Documento no encontrado' });
});

app.post('/api/project-advances', isAuthenticated, uploadAdvances.single('document'), asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  if (![1, 2, 3].includes(authUser.role_id)) return res.status(403).json({ message: 'Solo administrador, gerente o jefe de obra puede registrar avances' });
  const { projectId, detail, advanceDate } = req.body;
  const created = await pgQuery('project_advances', 'INSERT', {
    project_id: parseInt(projectId),
    detail: detail || null, advance_date: advanceDate,
    document_name: req.file?.filename ?? null,
    document_original_name: req.file?.originalname ?? null,
    created_by: authUser.id
  });
  const full = await pool.query(`
    SELECT pa.*, p.name AS project_name, cu.name AS created_by_name,
           ARRAY_REMOVE(ARRAY_AGG(DISTINCT pu.user_id), NULL) AS client_user_ids
    FROM project_advances pa JOIN projects p ON pa.project_id = p.id
    LEFT JOIN users cu ON pa.created_by = cu.id
    LEFT JOIN project_users pu ON pa.project_id = pu.project_id AND pu.is_enable = TRUE
    WHERE pa.id = $1 GROUP BY pa.id, p.name, cu.name
  `, [created.id]);
  res.status(201).json(mapAdvanceRow(full.rows[0]));
}));

app.delete('/api/project-advances/:id', isAuthenticated, asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  if (authUser.role_id !== 1) return res.status(403).json({ message: 'Solo el administrador puede eliminar avances' });
  const id = parseInt(req.params.id, 10);
  const result = await pgQuery('project_advances', 'UPDATE', { id, is_enable: false });
  if (!result) return res.status(404).json({ message: 'Avance no encontrado' });
  res.json({ message: 'Avance eliminado correctamente' });
}));

/* ---------- API FACTURAS ---------- */
const mapInvoiceRow = (row: any) => ({
  id: row.id,
  projectId: row.project_id,
  projectName: row.project_name,
  clientUserIds: row.client_user_ids || [],
  detail: row.detail,
  invoiceDate: row.invoice_date instanceof Date
    ? row.invoice_date.toISOString().split('T')[0]
    : String(row.invoice_date ?? '').split('T')[0],
  documentName: row.document_name,
  documentOriginalName: row.document_original_name,
  createdByName: row.created_by_name,
  createdAt: row.created_at
});

app.get('/api/project-invoices', asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  let result;
  const baseQuery = `
    SELECT pi.*, p.name AS project_name, cu.name AS created_by_name,
           ARRAY_REMOVE(ARRAY_AGG(DISTINCT pu.user_id), NULL) AS client_user_ids
    FROM project_invoices pi
    JOIN projects p ON pi.project_id = p.id
    LEFT JOIN users cu ON pi.created_by = cu.id
    LEFT JOIN project_users pu ON pi.project_id = pu.project_id AND pu.is_enable = TRUE`;
  if ([1, 4, 5, 6, 7].includes(authUser.role_id)) {
    result = await pool.query(`${baseQuery} WHERE pi.is_enable = TRUE GROUP BY pi.id, p.name, cu.name ORDER BY pi.created_at DESC`);
  } else {
    result = await pool.query(`${baseQuery} WHERE pi.is_enable = TRUE AND (p.general_manager_id = $1 OR p.project_manager_id = $1 OR pi.project_id IN (SELECT project_id FROM project_users WHERE user_id = $1 AND is_enable = TRUE)) GROUP BY pi.id, p.name, cu.name ORDER BY pi.created_at DESC`, [authUser.id]);
  }
  res.json(result.rows.map(mapInvoiceRow));
}));

app.get('/api/project-invoices/documents/:filename', isAuthenticated, (req, res) => {
  const filePath = path.join(invoicesDir, req.params.filename);
  if (fs.existsSync(filePath)) res.sendFile(filePath);
  else res.status(404).json({ message: 'Documento no encontrado' });
});

app.post('/api/project-invoices', isAuthenticated, uploadInvoices.single('document'), asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  if (![1, 2, 3].includes(authUser.role_id)) return res.status(403).json({ message: 'Solo administrador, gerente o jefe de obra puede registrar facturas' });
  const { projectId, detail, invoiceDate } = req.body;
  const created = await pgQuery('project_invoices', 'INSERT', {
    project_id: parseInt(projectId),
    detail: detail || null, invoice_date: invoiceDate,
    document_name: req.file?.filename ?? null,
    document_original_name: req.file?.originalname ?? null,
    created_by: authUser.id
  });
  const full = await pool.query(`
    SELECT pi.*, p.name AS project_name, cu.name AS created_by_name,
           ARRAY_REMOVE(ARRAY_AGG(DISTINCT pu.user_id), NULL) AS client_user_ids
    FROM project_invoices pi JOIN projects p ON pi.project_id = p.id
    LEFT JOIN users cu ON pi.created_by = cu.id
    LEFT JOIN project_users pu ON pi.project_id = pu.project_id AND pu.is_enable = TRUE
    WHERE pi.id = $1 GROUP BY pi.id, p.name, cu.name
  `, [created.id]);
  res.status(201).json(mapInvoiceRow(full.rows[0]));
}));
app.delete('/api/project-invoices/:id', isAuthenticated, asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  if (authUser.role_id !== 1) return res.status(403).json({ message: 'Solo el administrador puede eliminar facturas' });
  const id = parseInt(req.params.id, 10);
  const result = await pgQuery('project_invoices', 'UPDATE', { id, is_enable: false });
  if (!result) return res.status(404).json({ message: 'Factura no encontrada' });
  res.json({ message: 'Factura eliminada correctamente' });
}));
/* ---------- ERROR HANDLER (SIEMPRE AL FINAL) ---------- */
app.use((err: any, req: any, res: any, _next: any) => {
  console.error(err);
  // Multer file size exceeded
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      message: 'El documento supera el límite de 100 MB. Optimícelo o contacte al administrador.'
    });
  }
  // Foreign key violation
  if (err.code === '23503') {
    return res.status(400).json({
      message: 'Referencia inválida (relación inexistente)'
    });
  }

  // Unique violation
  if (err.code === '23505') {
    return res.status(409).json({
      message: 'Registro duplicado'
    });
  }

  return res.status(500).json({
    message: 'Error interno del servidor'
  });
});

/* ---------- API LIBRO DE OBRA ---------- */

const mapConstructionBookRow = (row: any) => ({
  id: row.id,
  projectId: row.project_id,
  projectName: row.project_name,
  folder: row.folder,
  originalName: row.original_name,
  fileName: row.file_name,
  mimeType: row.mime_type,
  detail: row.detail,
  createdBy: row.created_by,
  createdByName: row.created_by_name,
  createdAt: row.created_at,
  isEnable: row.is_enable,
});

app.get('/api/construction-book', asyncHandler(async (req: any, res: any) => {
  const projectId = parseInt(req.query.projectId as string, 10);
  if (!projectId) return res.status(400).json({ message: 'projectId requerido' });
  const result = await pool.query(`
    SELECT cb.*, p.name AS project_name, cu.name AS created_by_name
    FROM construction_book cb
    JOIN projects p ON cb.project_id = p.id
    LEFT JOIN users cu ON cb.created_by = cu.id
    WHERE cb.is_enable = TRUE AND cb.project_id = $1
    ORDER BY cb.created_at DESC
  `, [projectId]);
  res.json(result.rows.map(mapConstructionBookRow));
}));

app.get('/api/construction-book/documents/:filename', isAuthenticated, (req, res) => {
  const filePath = path.join(constructionBookDir, req.params.filename);
  if (fs.existsSync(filePath)) res.sendFile(filePath);
  else res.status(404).json({ message: 'Documento no encontrado' });
});

app.post('/api/construction-book', uploadConstructionBook.single('document'), asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  const { projectId, folder, detail } = req.body;
  if (!projectId || !folder) return res.status(400).json({ message: 'projectId y folder son obligatorios' });
  const created = await pgQuery('construction_book', 'INSERT', {
    project_id: parseInt(projectId, 10),
    folder,
    detail: detail?.trim() || null,
    original_name: req.file?.originalname ?? null,
    file_name: req.file?.filename ?? null,
    mime_type: req.file?.mimetype ?? null,
    created_by: authUser?.id ?? null,
  });
  const full = await pool.query(`
    SELECT cb.*, p.name AS project_name, cu.name AS created_by_name
    FROM construction_book cb
    JOIN projects p ON cb.project_id = p.id
    LEFT JOIN users cu ON cb.created_by = cu.id
    WHERE cb.id = $1
  `, [created.id]);
  res.status(201).json(mapConstructionBookRow(full.rows[0]));
}));

app.post('/api/construction-book/generate-note', asyncHandler(async (req: any, res: any) => {
  const { orderId, documentIds, prompt } = req.body;
  if (!orderId) return res.status(400).json({ message: 'orderId requerido' });
  const ids = [Number(orderId), ...(Array.isArray(documentIds) ? documentIds : [])];
  const result = await pool.query(
    `SELECT id, file_name, original_name, folder, mime_type FROM construction_book WHERE id = ANY($1::int[]) AND is_enable = TRUE`,
    [ids]
  );
  const orderFile = result.rows.find((r: any) => r.id === Number(orderId));
  if (!orderFile) return res.status(404).json({ message: 'Orden de servicio no encontrada' });

  const systemPrompt = `Eres un asistente experto en construcción y redacción de notas de pedido para obras públicas.
A partir de la Orden de Servicio proporcionada y, si el usuario lo indica, de documentos de la Ley de Obras Públicas y/o Pliegos de la Obra, redacta una Nota de Pedido clara, profesional, en texto plano y lista para copiar y pegar en un documento.
La respuesta debe ser SOLO el cuerpo de la nota de pedido, sin comentarios adicionales, sin encabezados como "Nota de Pedido" a menos que sea apropiado, y en formato limpio.
El usuario se encargará de guardar el texto en un archivo manualmente.`;

  const parts: any[] = [{ text: systemPrompt }];

  const addFile = (row: any, label: string) => {
    const filePath = path.join(constructionBookDir, row.file_name);
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath).toString('base64');
      parts.push({ text: `--- ${label}: ${row.original_name} ---` });
      parts.push({ inlineData: { data, mimeType: row.mime_type || 'application/octet-stream' } });
    }
  };

  addFile(orderFile, 'Orden de Servicio');

  result.rows
    .filter((r: any) => r.id !== Number(orderId) && (r.folder === 'ley' || r.folder === 'pliegos'))
    .forEach((r: any) => addFile(r, r.folder === 'ley' ? 'Ley de Obras Públicas' : 'Pliegos de la Obra'));

  if (prompt?.trim()) {
    parts.push({ text: `Instrucciones adicionales del usuario: ${prompt.trim()}` });
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const response = await ai.models.generateContent({
    model: 'gemini-3.6-flash',
    contents: { parts },
  });

  res.json({ text: response.text || '' });
}));

app.delete('/api/construction-book/:id', isAuthenticated, asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  if (authUser.role_id !== 1) return res.status(403).json({ message: 'Solo el administrador puede eliminar documentos' });
  const id = parseInt(req.params.id, 10);
  const result = await pgQuery('construction_book', 'UPDATE', { id, is_enable: false });
  if (!result) return res.status(404).json({ message: 'Documento no encontrado' });
  res.json({ message: 'Documento eliminado correctamente' });
}));

/* ---------- API AVANCE CERTIFICADO ---------- */

const mapCertRow = (row: any) => ({
  id: row.id,
  projectId: row.project_id,
  month: row.month,
  year: row.year,
  percentage: parseFloat(row.percentage),
  status: row.status,
  createdBy: row.created_by,
  createdByName: row.created_by_name,
  approvedBy: row.approved_by,
  approvedByName: row.approved_by_name,
  approvedAt: row.approved_at,
  annulledBy: row.annulled_by,
  annulledByName: row.annulled_by_name,
  annulledAt: row.annulled_at,
  createdAt: row.created_at,
  isEnable: row.is_enable,
});

app.get('/api/projected-config', asyncHandler(async (req: any, res: any) => {
  const projectId = parseInt(req.query.projectId as string, 10);
  if (!projectId) return res.status(400).json({ message: 'projectId requerido' });
  const cfgResult = await pool.query(
    `SELECT * FROM projected_config WHERE project_id = $1`, [projectId]
  );
  if (cfgResult.rows.length === 0) return res.json(null);
  const cfg = cfgResult.rows[0];
  const mResult = await pool.query(
    `SELECT percentage FROM projected_months
     WHERE projected_config_id = $1 AND month_index <= $2
     ORDER BY month_index`,
    [cfg.id, cfg.duration_months]
  );
  res.json({
    id: cfg.id,
    projectId: cfg.project_id,
    durationMonths: cfg.duration_months,
    startMonth: cfg.start_month,
    startYear: cfg.start_year,
    createdBy: cfg.created_by,
    updatedBy: cfg.updated_by,
    percentages: mResult.rows.map((r: any) => parseFloat(r.percentage)),
  });
}));

app.put('/api/projected-config/:projectId', asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  const projectId = parseInt(req.params.projectId, 10);
  const { durationMonths, startMonth, startYear, percentages } = req.body;
  if (!durationMonths || durationMonths < 1)
    return res.status(400).json({ message: 'durationMonths inválido' });
  if (!startMonth || startMonth < 1 || startMonth > 12)
    return res.status(400).json({ message: 'startMonth inválido' });
  if (!startYear)
    return res.status(400).json({ message: 'startYear requerido' });

  const existing = await pool.query(
    `SELECT id FROM projected_config WHERE project_id = $1`, [projectId]
  );
  let configId: number;
  if (existing.rows.length === 0) {
    const ins = await pool.query(`
      INSERT INTO projected_config (project_id, duration_months, start_month, start_year, created_by, updated_by)
      VALUES ($1, $2, $3, $4, $5, $5) RETURNING id
    `, [projectId, durationMonths, startMonth, startYear, authUser.id]);
    configId = ins.rows[0].id;
  } else {
    configId = existing.rows[0].id;
    await pool.query(`
      UPDATE projected_config
      SET duration_months = $1, start_month = $2, start_year = $3, updated_by = $4, updated_at = NOW()
      WHERE id = $5
    `, [durationMonths, startMonth, startYear, authUser.id, configId]);
  }

  const pcts: number[] = Array.isArray(percentages) ? percentages : [];
  for (let i = 0; i < durationMonths; i++) {
    await pool.query(`
      INSERT INTO projected_months (projected_config_id, month_index, percentage, created_by, updated_by)
      VALUES ($1, $2, $3, $4, $4)
      ON CONFLICT (projected_config_id, month_index)
      DO UPDATE SET percentage = EXCLUDED.percentage, updated_by = EXCLUDED.updated_by, updated_at = NOW()
    `, [configId, i + 1, pcts[i] ?? 0, authUser.id]);
  }

  const mResult = await pool.query(`
    SELECT percentage FROM projected_months
    WHERE projected_config_id = $1 AND month_index <= $2
    ORDER BY month_index
  `, [configId, durationMonths]);

  res.json({
    id: configId,
    projectId,
    durationMonths,
    startMonth,
    startYear,
    createdBy: authUser.id,
    updatedBy: authUser.id,
    percentages: mResult.rows.map((r: any) => parseFloat(r.percentage)),
  });
}));

app.get('/api/certificates', asyncHandler(async (req: any, res: any) => {
  const projectId = parseInt(req.query.projectId as string, 10);
  if (!projectId) return res.status(400).json({ message: 'projectId requerido' });
  const result = await pool.query(`
    SELECT c.*, u.name AS created_by_name, ua.name AS approved_by_name, uan.name AS annulled_by_name
    FROM certificates c
    LEFT JOIN users u ON c.created_by = u.id
    LEFT JOIN users ua ON c.approved_by = ua.id
    LEFT JOIN users uan ON c.annulled_by = uan.id
    WHERE c.project_id = $1 AND c.is_enable = TRUE
    ORDER BY c.year DESC, c.month DESC
  `, [projectId]);
  res.json(result.rows.map(mapCertRow));
}));

app.post('/api/certificates', asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  const { projectId, month, year, percentage } = req.body;
  if (!projectId || !month || !year || percentage === undefined)
    return res.status(400).json({ message: 'projectId, month, year y percentage son obligatorios' });
  const ins = await pool.query(`
    INSERT INTO certificates (project_id, month, year, percentage, status, created_by)
    VALUES ($1, $2, $3, $4, 'pending', $5) RETURNING id
  `, [projectId, month, year, percentage, authUser.id]);
  const full = await pool.query(`
    SELECT c.*, u.name AS created_by_name, ua.name AS approved_by_name, uan.name AS annulled_by_name
    FROM certificates c
    LEFT JOIN users u ON c.created_by = u.id
    LEFT JOIN users ua ON c.approved_by = ua.id
    LEFT JOIN users uan ON c.annulled_by = uan.id
    WHERE c.id = $1
  `, [ins.rows[0].id]);
  res.status(201).json(mapCertRow(full.rows[0]));
}));

app.put('/api/certificates/:id', asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  const id = parseInt(req.params.id, 10);
  const { status, percentage } = req.body;
  const existing = await pool.query(
    `SELECT id FROM certificates WHERE id = $1 AND is_enable = TRUE`, [id]
  );
  if (existing.rows.length === 0)
    return res.status(404).json({ message: 'Certificado no encontrado' });

  const sets: string[] = ['updated_at = NOW()'];
  const vals: any[] = [];
  let p = 1;
  if (status !== undefined) {
    sets.push(`status = $${p++}`); vals.push(status);
    if (status === 'approved') {
      sets.push(`approved_by = $${p++}`); vals.push(authUser.id);
      sets.push(`approved_at = NOW()`);
    }
    if (status === 'annulled') {
      sets.push(`annulled_by = $${p++}`); vals.push(authUser.id);
      sets.push(`annulled_at = NOW()`);
    }
  }
  if (percentage !== undefined) { sets.push(`percentage = $${p++}`); vals.push(percentage); }
  vals.push(id);

  const upd = await pool.query(
    `UPDATE certificates SET ${sets.join(', ')} WHERE id = $${p} RETURNING id`,
    vals
  );
  const full = await pool.query(`
    SELECT c.*, u.name AS created_by_name, ua.name AS approved_by_name, uan.name AS annulled_by_name
    FROM certificates c
    LEFT JOIN users u ON c.created_by = u.id
    LEFT JOIN users ua ON c.approved_by = ua.id
    LEFT JOIN users uan ON c.annulled_by = uan.id
    WHERE c.id = $1
  `, [upd.rows[0].id]);
  res.json(mapCertRow(full.rows[0]));
}));

/* ---------- PLANNING (SVAR GANTT) & PERSONAL DE OBRA ---------- */

const formatDateOnly = (val: any): string | null => {
  if (!val) return null;
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(val).split('T')[0];
};

const fetchAssigneesByTaskIds = async (taskIds: number[]): Promise<Map<number, any[]>> => {
  const map = new Map<number, any[]>();
  if (taskIds.length === 0) return map;
  const res = await pool.query(`
    SELECT
      pta.task_id,
      pta.personnel_id,
      pta.user_id,
      pp.name AS personnel_name,
      pp.role_title AS personnel_role,
      TRIM(CONCAT(u.name, ' ', COALESCE(u.last_name, ''))) AS user_name,
      r.name AS user_role
    FROM planning_task_assignees pta
    LEFT JOIN planning_personnel pp ON pta.personnel_id = pp.id AND pp.is_enable = TRUE
    LEFT JOIN users u ON pta.user_id = u.id AND u.is_enable = TRUE
    LEFT JOIN roles r ON u.role_id = r.id
    WHERE pta.task_id = ANY($1::int[])
    ORDER BY pta.id ASC
  `, [taskIds]);

  for (const row of res.rows) {
    const list = map.get(row.task_id) || [];
    if (row.personnel_id && row.personnel_name) {
      list.push({
        type: 'personnel',
        personnelId: row.personnel_id,
        name: row.personnel_name,
        roleTitle: row.personnel_role || undefined,
      });
    } else if (row.user_id && row.user_name) {
      list.push({
        type: 'user',
        userId: row.user_id,
        name: row.user_name,
        roleTitle: row.user_role || undefined,
      });
    }
    map.set(row.task_id, list);
  }
  return map;
};

const fetchAttendanceByTaskIds = async (taskIds: number[]): Promise<Map<number, any[]>> => {
  const map = new Map<number, any[]>();
  if (taskIds.length === 0) return map;
  const res = await pool.query(`
    SELECT id, task_id, personnel_id, user_id, work_date, percentage, notes
    FROM planning_task_attendance
    WHERE task_id = ANY($1::int[])
    ORDER BY work_date ASC, id ASC
  `, [taskIds]);

  for (const row of res.rows) {
    const list = map.get(row.task_id) || [];
    list.push({
      id: row.id,
      taskId: row.task_id,
      type: row.personnel_id ? 'personnel' : 'user',
      personnelId: row.personnel_id || undefined,
      userId: row.user_id || undefined,
      workDate: formatDateOnly(row.work_date),
      percentage: Number(row.percentage ?? 0),
      notes: row.notes || undefined,
    });
    map.set(row.task_id, list);
  }
  return map;
};

const replaceTaskAttendance = async (
  client: any,
  taskId: number,
  entries: any[],
  updatedBy: number | null
) => {
  await client.query(`DELETE FROM planning_task_attendance WHERE task_id = $1`, [taskId]);
  for (const e of entries) {
    const pct = Math.min(100, Math.max(0, Number(e?.percentage ?? 0)));
    const workDate = formatDateOnly(e?.workDate);
    if (!workDate || pct <= 0) continue;
    if (e.type === 'personnel' && e.personnelId) {
      await client.query(`
        INSERT INTO planning_task_attendance (task_id, personnel_id, work_date, percentage, notes, updated_by)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (task_id, personnel_id, work_date) WHERE personnel_id IS NOT NULL
        DO UPDATE SET percentage = EXCLUDED.percentage, notes = EXCLUDED.notes, updated_by = EXCLUDED.updated_by, updated_at = NOW()
      `, [taskId, Number(e.personnelId), workDate, pct, e.notes ? String(e.notes) : null, updatedBy]);
    } else if (e.type === 'user' && e.userId) {
      await client.query(`
        INSERT INTO planning_task_attendance (task_id, user_id, work_date, percentage, notes, updated_by)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (task_id, user_id, work_date) WHERE user_id IS NOT NULL
        DO UPDATE SET percentage = EXCLUDED.percentage, notes = EXCLUDED.notes, updated_by = EXCLUDED.updated_by, updated_at = NOW()
      `, [taskId, Number(e.userId), workDate, pct, e.notes ? String(e.notes) : null, updatedBy]);
    }
  }
};

const mapPlanningTaskRow = (row: any, assignees: any[] = [], attendance: any[] = []) => ({
  id: row.id,
  projectId: row.project_id,
  parentId: row.parent_id ?? null,
  text: row.text,
  details: row.details || '',
  startDate: formatDateOnly(row.start_date),
  endDate: formatDateOnly(row.end_date),
  duration: Number(row.duration ?? 1),
  progress: Number(row.progress ?? 0),
  taskType: (row.task_type || 'task') as 'task' | 'summary' | 'milestone',
  open: row.open !== false,
  sortOrder: Number(row.sort_order ?? 0),
  assignees,
  attendance,
});

// --- Catálogo de Personal de obra ---
app.get('/api/personnel', asyncHandler(async (_req: any, res: any) => {
  const result = await pool.query(`
    SELECT id, name, role_title, phone, notes, is_enable, created_at
    FROM planning_personnel
    WHERE is_enable = TRUE
    ORDER BY name ASC
  `);
  res.json(result.rows.map((r: any) => ({
    id: r.id,
    name: r.name,
    roleTitle: r.role_title || '',
    phone: r.phone || '',
    notes: r.notes || '',
    isEnable: r.is_enable,
    createdAt: r.created_at,
  })));
}));

app.post('/api/personnel', asyncHandler(async (req: any, res: any) => {
  const { name, roleTitle, phone, notes } = req.body;
  if (!name || !String(name).trim()) {
    return res.status(400).json({ message: 'El nombre del personal es obligatorio' });
  }
  const ins = await pool.query(`
    INSERT INTO planning_personnel (name, role_title, phone, notes)
    VALUES ($1, $2, $3, $4)
    RETURNING id, name, role_title, phone, notes, is_enable, created_at
  `, [String(name).trim(), roleTitle ? String(roleTitle).trim() : null, phone ? String(phone).trim() : null, notes ? String(notes).trim() : null]);
  const r = ins.rows[0];
  res.status(201).json({
    id: r.id,
    name: r.name,
    roleTitle: r.role_title || '',
    phone: r.phone || '',
    notes: r.notes || '',
    isEnable: r.is_enable,
    createdAt: r.created_at,
  });
}));

app.put('/api/personnel/:id', asyncHandler(async (req: any, res: any) => {
  const id = parseInt(req.params.id, 10);
  const { name, roleTitle, phone, notes } = req.body;
  if (!name || !String(name).trim()) {
    return res.status(400).json({ message: 'El nombre del personal es obligatorio' });
  }
  const upd = await pool.query(`
    UPDATE planning_personnel
    SET name = $1, role_title = $2, phone = $3, notes = $4
    WHERE id = $5 AND is_enable = TRUE
    RETURNING id, name, role_title, phone, notes, is_enable, created_at
  `, [String(name).trim(), roleTitle ? String(roleTitle).trim() : null, phone ? String(phone).trim() : null, notes ? String(notes).trim() : null, id]);
  if (upd.rows.length === 0) {
    return res.status(404).json({ message: 'Personal no encontrado' });
  }
  const r = upd.rows[0];
  res.json({
    id: r.id,
    name: r.name,
    roleTitle: r.role_title || '',
    phone: r.phone || '',
    notes: r.notes || '',
    isEnable: r.is_enable,
    createdAt: r.created_at,
  });
}));

app.delete('/api/personnel/:id', asyncHandler(async (req: any, res: any) => {
  const id = parseInt(req.params.id, 10);
  await pool.query(`UPDATE planning_personnel SET is_enable = FALSE WHERE id = $1`, [id]);
  await pool.query(`DELETE FROM planning_task_assignees WHERE personnel_id = $1`, [id]);
  await pool.query(`DELETE FROM planning_task_attendance WHERE personnel_id = $1`, [id]);
  res.json({ message: 'Personal eliminado' });
}));

// --- Planning por Obra ---
app.get('/api/planning/:projectId', asyncHandler(async (req: any, res: any) => {
  const projectId = parseInt(req.params.projectId, 10);
  if (!projectId) return res.status(400).json({ message: 'projectId inválido' });

  const tasksRes = await pool.query(`
    SELECT * FROM planning_tasks
    WHERE project_id = $1 AND is_enable = TRUE
    ORDER BY sort_order ASC, id ASC
  `, [projectId]);

  const taskIds = tasksRes.rows.map((r: any) => r.id);
  const [assigneesMap, attendanceMap] = await Promise.all([
    fetchAssigneesByTaskIds(taskIds),
    fetchAttendanceByTaskIds(taskIds),
  ]);

  const linksRes = await pool.query(`
    SELECT id, project_id, source_task_id, target_task_id, link_type
    FROM planning_links
    WHERE project_id = $1 AND is_enable = TRUE
    ORDER BY id ASC
  `, [projectId]);

  res.json({
    tasks: tasksRes.rows.map((r: any) =>
      mapPlanningTaskRow(r, assigneesMap.get(r.id) || [], attendanceMap.get(r.id) || [])
    ),
    links: linksRes.rows.map((l: any) => ({
      id: l.id,
      projectId: l.project_id,
      source: l.source_task_id,
      target: l.target_task_id,
      type: l.link_type || 'e2s',
    })),
  });
}));

app.post('/api/planning/:projectId/tasks', asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  const projectId = parseInt(req.params.projectId, 10);
  if (!projectId) return res.status(400).json({ message: 'projectId inválido' });

  const {
    text,
    details,
    parentId,
    startDate,
    endDate,
    duration,
    progress,
    taskType,
    open,
    sortOrder,
    assignees,
    attendance,
  } = req.body;

  if (!text || !String(text).trim()) {
    return res.status(400).json({ message: 'El nombre de la actividad es obligatorio' });
  }
  const safeStart = startDate || formatDateOnly(new Date());
  const safeDuration = taskType === 'milestone' ? 0 : Math.max(1, Number(duration ?? 1));
  const safeProgress = Math.min(100, Math.max(0, Number(progress ?? 0)));
  const safeParent = parentId && Number(parentId) > 0 ? Number(parentId) : null;
  const safeType = ['task', 'summary', 'milestone'].includes(taskType) ? taskType : 'task';

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const orderRes = await client.query(
      `SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM planning_tasks WHERE project_id = $1`,
      [projectId]
    );
    const nextOrder = sortOrder !== undefined ? Number(sortOrder) : Number(orderRes.rows[0].next_order);

    const ins = await client.query(`
      INSERT INTO planning_tasks (
        project_id, parent_id, text, details, start_date, end_date,
        duration, progress, task_type, open, sort_order, created_by, updated_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12)
      RETURNING *
    `, [
      projectId,
      safeParent,
      String(text).trim(),
      details ? String(details) : null,
      safeStart,
      endDate || null,
      safeDuration,
      safeProgress,
      safeType,
      open !== false,
      nextOrder,
      authUser?.id ?? null,
    ]);

    const taskRow = ins.rows[0];
    if (assignees) {
      const pIds: number[] = Array.isArray(assignees.personnelIds) ? assignees.personnelIds : [];
      const uIds: number[] = Array.isArray(assignees.userIds) ? assignees.userIds : [];
      for (const pid of pIds) {
        await client.query(
          `INSERT INTO planning_task_assignees (task_id, personnel_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [taskRow.id, pid]
        );
      }
      for (const uid of uIds) {
        await client.query(
          `INSERT INTO planning_task_assignees (task_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [taskRow.id, uid]
        );
      }
    }

    if (Array.isArray(attendance)) {
      await replaceTaskAttendance(client, taskRow.id, attendance, authUser?.id ?? null);
    }

    await client.query('COMMIT');
    const [assigneesMap, attendanceMap] = await Promise.all([
      fetchAssigneesByTaskIds([taskRow.id]),
      fetchAttendanceByTaskIds([taskRow.id]),
    ]);
    res.status(201).json(
      mapPlanningTaskRow(taskRow, assigneesMap.get(taskRow.id) || [], attendanceMap.get(taskRow.id) || [])
    );
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}));

app.put('/api/planning/tasks/:id', asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  const id = parseInt(req.params.id, 10);
  if (!id) return res.status(400).json({ message: 'ID de actividad inválido' });

  const {
    text,
    details,
    parentId,
    startDate,
    endDate,
    duration,
    progress,
    taskType,
    open,
    sortOrder,
    assignees,
    attendance,
  } = req.body;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const sets: string[] = ['updated_at = NOW()', `updated_by = $1`];
    const vals: any[] = [authUser?.id ?? null];
    let p = 2;

    if (text !== undefined) { sets.push(`text = $${p++}`); vals.push(String(text).trim()); }
    if (details !== undefined) { sets.push(`details = $${p++}`); vals.push(details ? String(details) : null); }
    if (parentId !== undefined) {
      const safeParent = parentId && Number(parentId) > 0 && Number(parentId) !== id ? Number(parentId) : null;
      sets.push(`parent_id = $${p++}`);
      vals.push(safeParent);
    }
    if (startDate !== undefined && startDate !== null) { sets.push(`start_date = $${p++}`); vals.push(startDate); }
    if (endDate !== undefined) { sets.push(`end_date = $${p++}`); vals.push(endDate || null); }
    if (duration !== undefined) { sets.push(`duration = $${p++}`); vals.push(Math.max(0, Number(duration))); }
    if (progress !== undefined) { sets.push(`progress = $${p++}`); vals.push(Math.min(100, Math.max(0, Number(progress)))); }
    if (taskType !== undefined && ['task', 'summary', 'milestone'].includes(taskType)) {
      sets.push(`task_type = $${p++}`);
      vals.push(taskType);
    }
    if (open !== undefined) { sets.push(`open = $${p++}`); vals.push(Boolean(open)); }
    if (sortOrder !== undefined) { sets.push(`sort_order = $${p++}`); vals.push(Number(sortOrder)); }

    vals.push(id);
    const upd = await client.query(
      `UPDATE planning_tasks SET ${sets.join(', ')} WHERE id = $${p} AND is_enable = TRUE RETURNING *`,
      vals
    );
    if (upd.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Actividad no encontrada' });
    }

    if (assignees !== undefined) {
      await client.query(`DELETE FROM planning_task_assignees WHERE task_id = $1`, [id]);
      const pIds: number[] = Array.isArray(assignees.personnelIds) ? assignees.personnelIds : [];
      const uIds: number[] = Array.isArray(assignees.userIds) ? assignees.userIds : [];
      for (const pid of pIds) {
        await client.query(
          `INSERT INTO planning_task_assignees (task_id, personnel_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [id, pid]
        );
      }
      for (const uid of uIds) {
        await client.query(
          `INSERT INTO planning_task_assignees (task_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [id, uid]
        );
      }
    }

    if (Array.isArray(attendance)) {
      await replaceTaskAttendance(client, id, attendance, authUser?.id ?? null);
    }

    await client.query('COMMIT');
    const [assigneesMap, attendanceMap] = await Promise.all([
      fetchAssigneesByTaskIds([id]),
      fetchAttendanceByTaskIds([id]),
    ]);
    res.json(
      mapPlanningTaskRow(upd.rows[0], assigneesMap.get(id) || [], attendanceMap.get(id) || [])
    );
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}));

app.delete('/api/planning/tasks/:id', asyncHandler(async (req: any, res: any) => {
  const id = parseInt(req.params.id, 10);
  if (!id) return res.status(400).json({ message: 'ID inválido' });
  await pool.query(`DELETE FROM planning_tasks WHERE id = $1`, [id]);
  res.json({ message: 'Actividad eliminada' });
}));

app.put('/api/planning/tasks/:id/attendance', asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  const id = parseInt(req.params.id, 10);
  if (!id) return res.status(400).json({ message: 'ID de actividad inválido' });
  const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await replaceTaskAttendance(client, id, entries, authUser?.id ?? null);
    await client.query('COMMIT');
    const map = await fetchAttendanceByTaskIds([id]);
    res.json(map.get(id) || []);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}));

app.post('/api/planning/:projectId/links', asyncHandler(async (req: any, res: any) => {
  const projectId = parseInt(req.params.projectId, 10);
  const { source, target, type } = req.body;
  if (!projectId || !source || !target) {
    return res.status(400).json({ message: 'projectId, source y target son obligatorios' });
  }
  const safeType = ['e2s', 's2s', 'e2e', 's2e'].includes(type) ? type : 'e2s';
  const existing = await pool.query(
    `SELECT id, project_id, source_task_id, target_task_id, link_type
     FROM planning_links
     WHERE project_id = $1 AND source_task_id = $2 AND target_task_id = $3 AND link_type = $4 AND is_enable = TRUE`,
    [projectId, source, target, safeType]
  );
  if (existing.rows.length > 0) {
    const l = existing.rows[0];
    return res.json({ id: l.id, projectId: l.project_id, source: l.source_task_id, target: l.target_task_id, type: l.link_type });
  }
  const ins = await pool.query(`
    INSERT INTO planning_links (project_id, source_task_id, target_task_id, link_type)
    VALUES ($1, $2, $3, $4)
    RETURNING id, project_id, source_task_id, target_task_id, link_type
  `, [projectId, source, target, safeType]);
  const l = ins.rows[0];
  res.status(201).json({
    id: l.id,
    projectId: l.project_id,
    source: l.source_task_id,
    target: l.target_task_id,
    type: l.link_type,
  });
}));

app.delete('/api/planning/links/:id', asyncHandler(async (req: any, res: any) => {
  const id = parseInt(req.params.id, 10);
  if (!id) return res.status(400).json({ message: 'ID inválido' });
  await pool.query(`DELETE FROM planning_links WHERE id = $1`, [id]);
  res.json({ message: 'Dependencia eliminada' });
}));

/* ---------- PERSONAL Y PAGOS (JORNALES) ---------- */

const PERSONNEL_PAYMENT_ROLES = [1, 2, 3, 4];
const paymentItemKey = (personnelId: any, userId: any, workDate: string) =>
  `${personnelId ? 'p' + personnelId : 'u' + userId}|${workDate}`;

// Jornales trabajados por persona y día (suma de participación con tope 1/día)
const fetchWorkedJornales = async (projectId: number) => {
  return pool.query(`
    SELECT a.personnel_id, a.user_id, a.work_date,
           LEAST(100, SUM(a.percentage)) AS pct
    FROM planning_task_attendance a
    INNER JOIN planning_tasks t ON a.task_id = t.id AND t.is_enable = TRUE
    WHERE t.project_id = $1
    GROUP BY a.personnel_id, a.user_id, a.work_date
  `, [projectId]);
};

// Jornales ya pagados por persona y día
const fetchPaidJornales = async (projectId: number) => {
  return pool.query(`
    SELECT i.personnel_id, i.user_id, i.work_date, SUM(i.jornales) AS jornales
    FROM personnel_payment_items i
    INNER JOIN personnel_payments pp ON i.payment_id = pp.id AND pp.is_enable = TRUE
    WHERE i.is_enable = TRUE AND pp.project_id = $1
    GROUP BY i.personnel_id, i.user_id, i.work_date
  `, [projectId]);
};

// Resumen de jornales por persona para una obra: trabajados, pagados y pendientes
app.get('/api/personnel-jornales', asyncHandler(async (req: any, res: any) => {
  const projectId = parseInt(String(req.query.projectId), 10);
  if (!projectId) return res.status(400).json({ message: 'projectId inválido' });

  const [workedRes, paidRes] = await Promise.all([
    fetchWorkedJornales(projectId),
    fetchPaidJornales(projectId),
  ]);

  const people = new Map<string, any>();
  const getPerson = (personnelId: any, userId: any) => {
    const key = personnelId ? `p:${personnelId}` : `u:${userId}`;
    let p = people.get(key);
    if (!p) {
      p = {
        key,
        type: personnelId ? 'personnel' : 'user',
        personnelId: personnelId ?? undefined,
        userId: userId ?? undefined,
        name: '',
        roleTitle: '',
        days: new Map<string, { worked: number; paid: number }>(),
      };
      people.set(key, p);
    }
    return p;
  };

  for (const r of workedRes.rows) {
    const p = getPerson(r.personnel_id, r.user_id);
    const d = formatDateOnly(r.work_date)!;
    const day = p.days.get(d) || { worked: 0, paid: 0 };
    day.worked += Number(r.pct) / 100;
    p.days.set(d, day);
  }
  for (const r of paidRes.rows) {
    const p = getPerson(r.personnel_id, r.user_id);
    const d = formatDateOnly(r.work_date)!;
    const day = p.days.get(d) || { worked: 0, paid: 0 };
    day.paid += Number(r.jornales);
    p.days.set(d, day);
  }

  // Todo el personal habilitado aparece en la lista, aunque aún no tenga jornales
  const personnelRes = await pool.query(`
    SELECT id, name, role_title FROM planning_personnel WHERE is_enable = TRUE ORDER BY name ASC
  `);
  for (const r of personnelRes.rows) {
    const key = `p:${r.id}`;
    const p = people.get(key) || {
      key, type: 'personnel', personnelId: r.id, userId: undefined,
      name: '', roleTitle: '', days: new Map(),
    };
    p.name = r.name;
    p.roleTitle = r.role_title || '';
    people.set(key, p);
  }

  const userIds = Array.from(people.values())
    .filter((p: any) => p.type === 'user' && p.userId)
    .map((p: any) => p.userId);
  if (userIds.length) {
    const usersRes = await pool.query(`
      SELECT u.id, TRIM(CONCAT(u.name, ' ', COALESCE(u.last_name, ''))) AS name, r.name AS role
      FROM users u LEFT JOIN roles r ON u.role_id = r.id
      WHERE u.id = ANY($1::int[])
    `, [userIds]);
    for (const r of usersRes.rows) {
      const p = people.get(`u:${r.id}`);
      if (p) { p.name = r.name; p.roleTitle = r.role || ''; }
    }
  }

  const result = Array.from(people.values())
    .filter((p: any) => p.name)
    .map((p: any) => {
      const days = Array.from(p.days.entries())
        .map(([workDate, d]: [string, any]) => ({ workDate, worked: d.worked, paid: d.paid }))
        .sort((a, b) => a.workDate.localeCompare(b.workDate));
      const totalWorked = days.reduce((s, d) => s + d.worked, 0);
      const totalPaid = days.reduce((s, d) => s + d.paid, 0);
      const totalPending = days.reduce((s, d) => s + Math.max(0, d.worked - d.paid), 0);
      return {
        key: p.key,
        type: p.type,
        personnelId: p.personnelId,
        userId: p.userId,
        name: p.name,
        roleTitle: p.roleTitle,
        days,
        totalWorked,
        totalPaid,
        totalPending,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  res.json(result);
}));

// Lista de pagos de personal con su detalle de jornales
app.get('/api/personnel-payments', asyncHandler(async (req: any, res: any) => {
  const projectId = req.query.projectId ? parseInt(String(req.query.projectId), 10) : null;

  const payRes = await pool.query(`
    SELECT pp.*, p.name AS project_name,
           ca.name AS account_name, ca.detail AS account_detail, ca.hierarchy_code,
           TRIM(CONCAT(u.name, ' ', COALESCE(u.last_name, ''))) AS created_by_name
    FROM personnel_payments pp
    LEFT JOIN projects p ON pp.project_id = p.id
    LEFT JOIN cost_accounts ca ON pp.cost_account_id = ca.id
    LEFT JOIN users u ON pp.created_by = u.id
    WHERE pp.is_enable = TRUE
      AND ($1::integer IS NULL OR pp.project_id = $1)
    ORDER BY pp.payment_date DESC, pp.id DESC
  `, [projectId]);

  const ids = payRes.rows.map((r: any) => r.id);
  const itemsByPayment = new Map<number, any[]>();
  if (ids.length) {
    const itemsRes = await pool.query(`
      SELECT i.*, per.name AS personnel_name,
             TRIM(CONCAT(u2.name, ' ', COALESCE(u2.last_name, ''))) AS user_name
      FROM personnel_payment_items i
      LEFT JOIN planning_personnel per ON i.personnel_id = per.id
      LEFT JOIN users u2 ON i.user_id = u2.id
      WHERE i.payment_id = ANY($1::int[]) AND i.is_enable = TRUE
      ORDER BY i.work_date ASC, i.id ASC
    `, [ids]);
    for (const r of itemsRes.rows) {
      const list = itemsByPayment.get(r.payment_id) || [];
      list.push({
        id: r.id,
        type: r.personnel_id ? 'personnel' : 'user',
        personnelId: r.personnel_id ?? undefined,
        userId: r.user_id ?? undefined,
        name: r.personnel_name || r.user_name || '',
        workDate: formatDateOnly(r.work_date),
        jornales: Number(r.jornales),
      });
      itemsByPayment.set(r.payment_id, list);
    }
  }

  res.json(payRes.rows.map((r: any) => {
    const items = itemsByPayment.get(r.id) || [];
    return {
      id: r.id,
      projectId: r.project_id,
      projectName: r.project_name || '',
      costAccountId: r.cost_account_id,
      costAccountName: r.account_name
        ? `${r.hierarchy_code ? r.hierarchy_code + ' - ' : ''}${r.account_name} ${r.account_detail ?? ''}`.trim()
        : (r.account_detail ?? ''),
      amount: Number(r.amount),
      paidTo: r.paid_to || '',
      detail: r.detail || '',
      paymentDate: formatDateOnly(r.payment_date),
      createdBy: r.created_by,
      createdByName: r.created_by_name || '',
      createdAt: r.created_at,
      items,
      totalJornales: items.reduce((s: number, i: any) => s + i.jornales, 0),
    };
  }));
}));

// Registrar un pago: valida la obra/cuenta, descuenta jornales disponibles e imputa el monto
app.post('/api/personnel-payments', asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  if (!authUser || !PERSONNEL_PAYMENT_ROLES.includes(authUser.role_id)) {
    return res.status(403).json({ message: 'Sin permisos' });
  }

  const projectId = parseInt(String(req.body?.projectId), 10);
  const costAccountId = req.body?.costAccountId ? parseInt(String(req.body.costAccountId), 10) : null;
  const amount = Math.round(Number(req.body?.amount) * 100) / 100;
  const paidTo = req.body?.paidTo ? String(req.body.paidTo).trim() : null;
  const detail = req.body?.detail ? String(req.body.detail).trim() : null;
  const paymentDate = formatDateOnly(req.body?.paymentDate) || formatDateOnly(new Date());
  const items = Array.isArray(req.body?.items) ? req.body.items : [];

  if (!projectId) return res.status(400).json({ message: 'Debe seleccionar una obra' });
  if (!costAccountId) return res.status(400).json({ message: 'Debe seleccionar una cuenta de costo' });
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ message: 'El monto debe ser mayor a 0' });
  }

  const accountCheck = await pool.query(
    `SELECT id FROM cost_accounts WHERE id = $1 AND project_id = $2 AND is_enable = TRUE`,
    [costAccountId, projectId]
  );
  if (accountCheck.rows.length === 0) {
    return res.status(400).json({ message: 'La cuenta de costo no pertenece a la obra seleccionada' });
  }

  const [workedRes, paidRes] = await Promise.all([
    fetchWorkedJornales(projectId),
    fetchPaidJornales(projectId),
  ]);

  const remaining = new Map<string, number>();
  for (const r of workedRes.rows) {
    remaining.set(
      paymentItemKey(r.personnel_id, r.user_id, formatDateOnly(r.work_date)),
      Number(r.pct) / 100
    );
  }
  for (const r of paidRes.rows) {
    const k = paymentItemKey(r.personnel_id, r.user_id, formatDateOnly(r.work_date));
    remaining.set(k, (remaining.get(k) ?? 0) - Number(r.jornales));
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ins = await client.query(`
      INSERT INTO personnel_payments (project_id, cost_account_id, amount, paid_to, detail, payment_date, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `, [projectId, costAccountId, amount, paidTo, detail, paymentDate, authUser?.id ?? null]);
    const payment = ins.rows[0];

    for (const it of items) {
      const pid = it?.personnelId ? Number(it.personnelId) : null;
      const uid = !pid && it?.userId ? Number(it.userId) : null;
      const wd = formatDateOnly(it?.workDate);
      let j = Number(it?.jornales);
      if ((!pid && !uid) || !wd || !Number.isFinite(j) || j <= 0) continue;
      const k = paymentItemKey(pid, uid, wd);
      const avail = remaining.get(k) ?? 0;
      // Tope: lo trabajado ese día menos lo ya pagado (máx. 1 jornal por día)
      j = Math.min(1, j, Math.max(0, avail));
      if (j <= 0) continue;
      await client.query(`
        INSERT INTO personnel_payment_items (payment_id, personnel_id, user_id, work_date, jornales)
        VALUES ($1, $2, $3, $4, $5)
      `, [payment.id, pid, uid, wd, Math.round(j * 1000) / 1000]);
      remaining.set(k, avail - j);
    }

    await client.query(
      `UPDATE cost_accounts SET spent = COALESCE(spent, 0) + $1 WHERE id = $2`,
      [amount, costAccountId]
    );

    await client.query('COMMIT');
    res.status(201).json({ id: payment.id });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}));

// Anular un pago: libera los jornales y revierte la imputación en la cuenta de costo
app.delete('/api/personnel-payments/:id', asyncHandler(async (req: any, res: any) => {
  const authUser = req.user as any;
  if (!authUser || !PERSONNEL_PAYMENT_ROLES.includes(authUser.role_id)) {
    return res.status(403).json({ message: 'Sin permisos' });
  }
  const id = parseInt(req.params.id, 10);
  if (!id) return res.status(400).json({ message: 'ID inválido' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const upd = await client.query(
      `UPDATE personnel_payments SET is_enable = FALSE WHERE id = $1 AND is_enable = TRUE RETURNING cost_account_id, amount`,
      [id]
    );
    if (upd.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Pago no encontrado' });
    }
    const { cost_account_id, amount } = upd.rows[0];
    if (cost_account_id) {
      await client.query(
        `UPDATE cost_accounts SET spent = COALESCE(spent, 0) - $1 WHERE id = $2`,
        [Number(amount), cost_account_id]
      );
    }
    await client.query('COMMIT');
    res.json({ message: 'Pago eliminado' });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}));

/* ---------- FRONTEND ---------- */
app.use(express.static(path.join(__dirname, '../../dist')));

app.get(/.*/, (_, res) => {
  res.sendFile(path.join(__dirname, '../../dist', 'index.html'));
});

/* ---------- START ---------- */
app.listen(PORT, () => {
  console.log(`🚀 App corriendo en http://localhost:${PORT}`);
});
