import { Response } from 'express';

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  meta?: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  errors?: Record<string, string[]>;
}

export function sendSuccess<T>(res: Response, data: T, statusCode: number = 200, message?: string) {
  const response: ApiResponse<T> = { success: true, data };
  if (message) response.message = message;
  return res.status(statusCode).json(response);
}

export function sendCreated<T>(res: Response, data: T, message: string = 'Created successfully') {
  return sendSuccess(res, data, 201, message);
}

export function sendPaginated<T>(
  res: Response,
  data: T[],
  total: number,
  page: number,
  pageSize: number
) {
  return res.status(200).json({
    success: true,
    data,
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  });
}

export function sendError(res: Response, message: string, statusCode: number = 500, errors?: Record<string, string[]>) {
  const response: ApiResponse<null> = { success: false, message };
  if (errors) response.errors = errors;
  return res.status(statusCode).json(response);
}

export function sendNoContent(res: Response) {
  return res.status(204).send();
}
