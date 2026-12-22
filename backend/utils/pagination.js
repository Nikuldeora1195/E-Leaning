const AppError = require("./appError");

const escapeRegex = (input = "") =>
  String(input).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parsePositiveInt = (raw, label) => {
  if (typeof raw !== "string" && typeof raw !== "number") {
    throw new AppError(400, `${label} must be a positive integer`);
  }
  const str = String(raw).trim();
  if (!/^\d+$/.test(str)) {
    throw new AppError(400, `${label} must be a positive integer`);
  }
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num < 1) {
    throw new AppError(400, `${label} must be a positive integer`);
  }
  return num;
};

/**
 * Opt-in pagination parser: returns { enabled: false } when neither page nor limit
 * is supplied so legacy callers expecting raw arrays remain compatible.
 */
const parsePagination = (query = {}, { defaultLimit = 12, maxLimit = 100 } = {}) => {
  const hasPage = query.page !== undefined && query.page !== "";
  const hasLimit = query.limit !== undefined && query.limit !== "";

  if (!hasPage && !hasLimit) {
    return { enabled: false, page: 1, limit: defaultLimit, skip: 0 };
  }

  const page = hasPage ? parsePositiveInt(query.page, "page") : 1;
  const limit = hasLimit ? parsePositiveInt(query.limit, "limit") : defaultLimit;

  if (limit > maxLimit) {
    throw new AppError(400, `limit cannot exceed ${maxLimit}`);
  }

  return {
    enabled: true,
    page,
    limit,
    skip: (page - 1) * limit,
  };
};

const buildPaginationMeta = ({ page, limit, total }) => {
  const totalPages = total > 0 ? Math.ceil(total / limit) : 1;
  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
};

const parseSort = (sortParam, allowlist, defaultSort) => {
  if (!sortParam || typeof sortParam !== "string") {
    return defaultSort;
  }
  const key = sortParam.trim();
  if (Object.prototype.hasOwnProperty.call(allowlist, key)) {
    return allowlist[key];
  }
  throw new AppError(
    400,
    `Invalid sort parameter. Allowed values: ${Object.keys(allowlist).join(", ")}`
  );
};

module.exports = {
  escapeRegex,
  parsePagination,
  buildPaginationMeta,
  parseSort,
};
