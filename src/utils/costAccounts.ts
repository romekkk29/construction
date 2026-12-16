import { CostAccount } from "../backend/types";

// Compara códigos jerárquicos tipo "1.2.10" segmento a segmento (numérico)
export const compareHierarchyCode = (a?: string | null, b?: string | null): number => {
  const pa = (a ?? "").split(".").map((s) => parseInt(s, 10) || 0);
  const pb = (b ?? "").split(".").map((s) => parseInt(s, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
};

// Ordena por código jerárquico; las cuentas sin código (aún no guardadas) van al final por nombre
export const sortCostAccounts = (accounts: CostAccount[]): CostAccount[] =>
  [...accounts].sort((a, b) => {
    if (a.hierarchyCode && b.hierarchyCode) {
      const byCode = compareHierarchyCode(a.hierarchyCode, b.hierarchyCode);
      if (byCode !== 0) return byCode;
    } else if (a.hierarchyCode) {
      return -1;
    } else if (b.hierarchyCode) {
      return 1;
    }
    return (a.name ?? "").localeCompare(b.name ?? "", undefined, {
      numeric: true,
      sensitivity: "base",
    });
  });

export const accountLabel = (acc: CostAccount): string =>
  `${acc.hierarchyCode ? acc.hierarchyCode + " - " : ""}${acc.name ?? ""} ${acc.detail ?? ""}`.trim();

export interface AccountIndex {
  byId: Map<number, CostAccount>;
  byParent: Map<number, CostAccount[]>;
}

export const indexCostAccounts = (accounts: CostAccount[]): AccountIndex => {
  const byId = new Map<number, CostAccount>();
  const byParent = new Map<number, CostAccount[]>();
  for (const acc of accounts) {
    byId.set(acc.id, acc);
  }
  for (const acc of accounts) {
    const pid = acc.parentId;
    if (pid != null && byId.has(pid)) {
      const list = byParent.get(pid) ?? [];
      list.push(acc);
      byParent.set(pid, list);
    }
  }
  return { byId, byParent };
};

// Gastado de una cuenta = su propio spent + el de todas sus descendientes
export const subtreeSpent = (index: AccountIndex, accountId: number): number => {
  const acc = index.byId.get(accountId);
  if (!acc) return 0;
  let total = acc.spent ?? 0;
  for (const child of index.byParent.get(accountId) ?? []) {
    total += subtreeSpent(index, child.id);
  }
  return total;
};

export interface AccountTreeRow {
  account: CostAccount;
  depth: number;
  hasChildren: boolean;
}

// Aplana el árbol respetando nodos colapsados. Con `filter` se muestran
// las cuentas que matchean y sus ancestros (ignorando el colapso).
export const buildAccountTreeRows = (
  accounts: CostAccount[],
  collapsed: Set<number>,
  filter?: (acc: CostAccount) => boolean
): AccountTreeRow[] => {
  const { byId, byParent } = indexCostAccounts(accounts);
  const roots = accounts.filter(
    (a) => a.parentId == null || !byId.has(a.parentId)
  );

  const matchesOrHasMatch = (acc: CostAccount): boolean => {
    if (!filter) return true;
    if (filter(acc)) return true;
    return (byParent.get(acc.id) ?? []).some(matchesOrHasMatch);
  };

  const rows: AccountTreeRow[] = [];
  const visit = (acc: CostAccount, depth: number) => {
    if (!matchesOrHasMatch(acc)) return;
    const children = sortCostAccounts(byParent.get(acc.id) ?? []);
    rows.push({ account: acc, depth, hasChildren: children.length > 0 });
    if (filter || !collapsed.has(acc.id)) {
      children.forEach((c) => visit(c, depth + 1));
    }
  };
  sortCostAccounts(roots).forEach((r) => visit(r, 0));
  return rows;
};

// Cuentas que pueden ser padre de `excludeId`: excluye la propia cuenta,
// sus descendientes y las que todavía no se guardaron en la DB.
export const eligibleParents = (
  accounts: CostAccount[],
  excludeId?: number
): CostAccount[] => {
  const { byParent } = indexCostAccounts(accounts);
  const excluded = new Set<number>();
  if (excludeId != null) {
    const stack = [excludeId];
    while (stack.length) {
      const id = stack.pop()!;
      excluded.add(id);
      for (const child of byParent.get(id) ?? []) stack.push(child.id);
    }
  }
  return sortCostAccounts(
    accounts.filter(
      (a) => !excluded.has(a.id) && a.isCreatedYet !== false && a.isEnable !== false
    )
  );
};
