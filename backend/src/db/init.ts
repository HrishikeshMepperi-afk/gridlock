import { readdir, readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, closeDatabasePool } from './client.js';
import { logger } from '../config/logger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

async function runInitMigration(): Promise<void> {
  const drizzleDir = resolve(__dirname, '../../drizzle');
  const files = (await readdir(drizzleDir))
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const client = await pool.connect();
  try {
    for (const file of files) {
      const sqlPath = resolve(drizzleDir, file);
      const sqlContent = await readFile(sqlPath, 'utf-8');
      logger.info({ file }, 'Applying SQL migration');
      await client.query(sqlContent);
    }

    const tablesRes = await client.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`
    );
    const postgisRes = await client.query<{ version: string }>(
      'SELECT PostGIS_Version() AS version'
    );
    logger.info(
      {
        migrationsApplied: files,
        postgisVersion: postgisRes.rows[0]?.version,
        tables: tablesRes.rows.map((r) => r.tablename),
      },
      'Database migrations applied successfully'
    );
  } finally {
    client.release();
    await closeDatabasePool();
  }
}

runInitMigration().catch(async (err) => {
  logger.error({ err }, 'Failed to initialize database schema');
  await closeDatabasePool();
  process.exit(1);
});
