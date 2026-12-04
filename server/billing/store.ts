import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  BillingAuditLog,
  BillingDatabaseState,
  BillingUser,
  PaymentOrder,
  UserSubscription,
} from './types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

function resolveStorePaths(): { dataDir: string; dbFile: string } {
  const customDir = (process.env.BILLING_DATA_DIR ?? '').trim();
  const dataDir = customDir ? path.resolve(customDir) : path.resolve(PROJECT_ROOT, '.data');
  const dbFile = path.resolve(dataDir, 'billing-db.json');
  // Strict path confinement check
  if (!dbFile.startsWith(dataDir + path.sep)) {
    throw new Error('Billing store path confinement error.');
  }
  return { dataDir, dbFile };
}

function emptyDatabase(): BillingDatabaseState {
  return {
    users: [],
    subscriptions: [],
    orders: [],
    auditLogs: [],
    adminCredential: null,
  };
}

function ensureDataDir(dataDir: string): void {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
}

function readDbFromDisk(): BillingDatabaseState {
  const { dataDir, dbFile } = resolveStorePaths();
  ensureDataDir(dataDir);
  if (!fs.existsSync(dbFile)) {
    const initial = emptyDatabase();
    writeDbToDisk(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(dbFile, 'utf8');
    const parsed = JSON.parse(raw) as Partial<BillingDatabaseState>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [],
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      adminCredential: parsed.adminCredential ?? null,
    };
  } catch {
    return emptyDatabase();
  }
}

function writeDbToDisk(state: BillingDatabaseState): void {
  const { dataDir, dbFile } = resolveStorePaths();
  ensureDataDir(dataDir);
  const tmpPath = path.resolve(
    dataDir,
    `billing-db.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`,
  );
  if (!tmpPath.startsWith(dataDir + path.sep)) {
    throw new Error('Temp DB path escaped confined directory.');
  }
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpPath, dbFile);
}

let cachedState: BillingDatabaseState | null = null;
let cachedDbFile: string | null = null;

export function getBillingDb(): BillingDatabaseState {
  const { dbFile } = resolveStorePaths();
  if (!cachedState || cachedDbFile !== dbFile) {
    cachedState = readDbFromDisk();
    cachedDbFile = dbFile;
  }
  return cachedState;
}

export function mutateBillingDb<T>(
  mutator: (db: BillingDatabaseState) => T,
): T {
  const db = getBillingDb();
  const result = mutator(db);
  writeDbToDisk(db);
  return result;
}

export function findUserById(userId: string): BillingUser | null {
  return getBillingDb().users.find((u) => u.id === userId) ?? null;
}

export function findUserByEmail(email: string): BillingUser | null {
  const norm = email.trim().toLowerCase();
  return getBillingDb().users.find((u) => u.email.toLowerCase() === norm) ?? null;
}

export function getSubscriptionForUser(userId: string): UserSubscription | null {
  return getBillingDb().subscriptions.find((s) => s.userId === userId) ?? null;
}

export function getOrdersForUser(userId: string): PaymentOrder[] {
  return getBillingDb()
    .orders.filter((o) => o.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getOrderById(orderId: string): PaymentOrder | null {
  return getBillingDb().orders.find((o) => o.id === orderId) ?? null;
}

export function appendAuditLog(
  db: BillingDatabaseState,
  entry: Omit<BillingAuditLog, 'id' | 'createdAt' | 'mode'>,
): void {
  db.auditLogs.unshift({
    ...entry,
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    mode: 'sandbox',
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
}
