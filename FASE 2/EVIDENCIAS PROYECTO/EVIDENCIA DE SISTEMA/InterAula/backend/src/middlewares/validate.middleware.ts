import type { Request, Response, NextFunction } from 'express';
import { z, ZodError, type ZodTypeAny } from 'zod';
import type { Router } from 'express';
import { HttpError } from '../lib/httpError.js';

/** All API query contracts use scalar values; reject nested objects and duplicate keys. */
export function validateQueryShape(req: Request, _res: Response, next: NextFunction): void {
  if (Object.values(req.query).some(value => typeof value !== 'string')) {
    next(new HttpError(400, 'Los filtros deben tener un solo valor de texto por parámetro.'));
    return;
  }
  next();
}

export function validateUuidParams(router: Router): void {
  for (const name of ['id', 'userId', 'subjectId', 'replyId', 'positionId', 'applicationId', 'memberId', 'deliverableId']) {
    router.param(name, (_req, _res, next, value: string) => {
      if (!z.string().guid().safeParse(value).success) {
        next(new HttpError(400, 'El identificador solicitado no es válido.'));
        return;
      }
      next();
    });
  }
}

interface ValidationTargets {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

export function validateRequest(schemas: ValidationTargets) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (schemas.body) {
        req.body = await schemas.body.parseAsync(req.body);
      }
      if (schemas.query) {
        req.query = await schemas.query.parseAsync(req.query) as Request['query'];
      }
      if (schemas.params) {
        req.params = await schemas.params.parseAsync(req.params) as Request['params'];
      }
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const issues = error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        }));

        res.status(400).json({
          success: false,
          error: 'Datos de solicitud inválidos o incompletos.',
          details: issues,
        });
        return;
      }

      res.status(400).json({
        success: false,
        error: 'Error validando los parámetros de la solicitud.',
      });
    }
  };
}
