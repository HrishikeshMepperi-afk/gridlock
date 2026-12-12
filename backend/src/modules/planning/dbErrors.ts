import { ConflictError, DatabaseError, ValidationError } from '../../utils/errors.js';

interface PgLikeError {
  code?: string;
  constraint?: string;
  detail?: string;
  message?: string;
  cause?: PgLikeError;
}

/**
 * Translates PostgreSQL constraint errors into consistent Gridlock AppError subclasses.
 */
export function handlePlanningDbError(err: unknown): never {
  const pgErr = (err as PgLikeError)?.cause ?? (err as PgLikeError);
  const code = pgErr?.code;

  if (code === '23505') {
    if (pgErr.constraint === 'uq_scenarios_one_baseline_per_project') {
      throw new ConflictError('A planning project can only have one baseline scenario');
    }
    if (pgErr.constraint?.includes('code')) {
      throw new ConflictError('A planning project with this project code already exists');
    }
    throw new ConflictError(pgErr.detail || 'Resource already exists');
  }

  if (code === '23503') {
    throw new ValidationError(
      pgErr.detail || 'Referenced city, project, scenario, road, or intersection does not exist'
    );
  }

  if (code === '23514') {
    throw new ConflictError(
      pgErr.message || 'Database business-rule constraint violation'
    );
  }

  if (code === '22P02') {
    throw new ValidationError('Invalid UUID or input syntax');
  }

  if (code === 'ECONNREFUSED' || code === 'EAI_AGAIN' || code === '57P01') {
    throw new DatabaseError('PostgreSQL database is unreachable');
  }

  throw err;
}
