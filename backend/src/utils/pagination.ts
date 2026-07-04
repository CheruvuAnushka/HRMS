import { DEFAULTS } from '../config/defaults';

export interface PaginationParams {
  page: number;
  pageSize: number;
  skip: number;
  take: number;
}

export function parsePagination(query: { page?: string; pageSize?: string }): PaginationParams {
  const page = Math.max(1, parseInt(query.page || '1', 10));
  const pageSize = Math.min(5000, Math.max(1, parseInt(query.pageSize || String(DEFAULTS.PAGE_SIZE), 10)));
  return {
    page,
    pageSize,
    skip: (page - 1) * pageSize,
    take: pageSize,
  };
}
