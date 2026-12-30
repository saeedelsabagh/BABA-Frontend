// Early "requested quantity is greater than the available stock" check.
//
// This is ONLY that one check, run at submit time where the screen already
// knows the available quantity. It is not input validation: empty, zero,
// negative and fractional quantities are all left alone (an empty quantity
// is simply not counted here, and the backend decides). A requested total
// equal to the available quantity is allowed, as is any amount below 1.
//
// Lines for the same product in the same warehouse are summed before
// comparing. A line whose available quantity is unknown (null/undefined,
// or the "unlimited" sentinel used for purchases / not-yet-loaded edit
// rows) is skipped entirely, so the backend remains the judge for it.
//
// Each line: { productId, warehouseId, name, warehouseName, quantity,
//              available }
// Returns an Arabic alert message, or null when nothing exceeds stock.
const formatQuantity = (value) =>
  Number(value).toLocaleString("en-US", { maximumFractionDigits: 20 });

const knownAvailable = (value) => {
  if (value === "" || value == null) return null;
  const available = Number(value);
  if (!Number.isFinite(available) || available >= Number.MAX_SAFE_INTEGER) return null;
  return available;
};

export function overStockMessage(lines) {
  const groups = new Map();
  for (const line of lines || []) {
    if (!line || line.productId == null || line.productId === ""
        || line.warehouseId == null || line.warehouseId === "") continue;
    const key = `${line.warehouseId}:${line.productId}`;
    if (!groups.has(key)) {
      groups.set(key, {
        name: line.name || "الصنف",
        warehouseName: line.warehouseName || "",
        requested: 0,
        available: null,
      });
    }
    const group = groups.get(key);
    if (line.quantity !== "" && line.quantity != null) {
      const quantity = Number(line.quantity);
      if (Number.isFinite(quantity)) group.requested += quantity;
    }
    const available = knownAvailable(line.available);
    if (available != null && group.available == null) group.available = available;
  }

  const over = [...groups.values()].filter((group) => {
    if (group.available == null) return false;
    // Small tolerance so 0.1 + 0.2 does not "exceed" an available 0.3.
    const tolerance = 1e-9 * Math.max(1, Math.abs(group.available), Math.abs(group.requested));
    return group.requested > group.available + tolerance;
  });
  if (!over.length) return null;

  return over.map((group) =>
    `الكمية المطلوبة أكبر من المتاحة في المخزن: «${group.name}»`
    + `${group.warehouseName ? ` في مخزن «${group.warehouseName}»` : ""}`
    + ` — المتاح ${formatQuantity(group.available)} والمطلوب ${formatQuantity(group.requested)}.`,
  ).join("\n");
}
