import { DEFAULTS } from '../config/defaults';

export interface PaginationParams {
  page: number;
  pageSize: number;
  skip: number;
  take: number;
}

export function parsePagination(query: { page?: string; pageSize?: string; limit?: string }): PaginationParams {
  const page = Math.max(1, parseInt(query.page || '1', 10));
  const rawSize = query.pageSize || query.limit || String(DEFAULTS.PAGE_SIZE);
  const pageSize = Math.min(5000, Math.max(1, parseInt(rawSize, 10)));
  return {
    page,
    pageSize,
    skip: (page - 1) * pageSize,
    take: pageSize,
  };
}
