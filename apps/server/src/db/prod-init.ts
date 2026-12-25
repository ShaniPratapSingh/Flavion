import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXPECTED_DISH_COUNT, EXPECTED_RESTAURANT_COUNT } from '@twiggy/shared';
import { prisma } from './client.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function resolveServerRoot(): string {
  const candidates = [resolve(__dirname, '../..'), resolve(__dirname, '../../..')];
  return (
    candidates.find((dir) => existsSync(resolve(dir, 'prisma/schema.prisma'))) ?? candidates[1]!
  );
}

function resolvePrismaInvocation(serverRoot: string, schemaPath: string): {
  command: string;
  args: string[];
} {
  const localBins = [
    resolve(serverRoot, 'node_modules/.bin/prisma'),
    resolve(serverRoot, '../../node_modules/.bin/prisma'),
  ];
  const bin = localBins.find((candidate) => existsSync(candidate));
  if (bin) {
    return { command: bin, args: ['migrate', 'deploy', '--schema', schemaPath] };
  }
  return { command: 'npx', args: ['--no-install', 'prisma', 'migrate', 'deploy', '--schema', schemaPath] };
}

/**
 * Safely applies committed non-destructive Prisma migrations (`prisma migrate deploy`)
 * and runs the existing idempotent seed script ONLY if the catalog is empty or incomplete.
 *
 * Never runs `migrate dev`, `db push`, or `migrate reset`. Never deletes user data.
 * Never logs DATABASE_URL or credentials.
 */
export async function initializeProductionDatabase(): Promise<void> {
  if (process.env.AUTO_MIGRATE === 'false') {
    console.log('[prod-init] AUTO_MIGRATE=false — skipping automatic migration & seed.');
    return;
  }

  const serverRoot = resolveServerRoot();
  const schemaPath = resolve(serverRoot, 'prisma/schema.prisma');
  const seedScript = resolve(serverRoot, 'dist/prisma/seed.js');

  console.log('[prod-init] Applying pending Prisma migrations (prisma migrate deploy)...');
  const { command, args } = resolvePrismaInvocation(serverRoot, schemaPath);
  execFileSync(command, args, {
    cwd: serverRoot,
    env: process.env,
    stdio: 'inherit',
  });
  console.log('[prod-init] Prisma migrations are up to date.');

  const [restaurants, dishes] = await Promise.all([
    prisma.restaurant.count(),
    prisma.dish.count(),
  ]);

  if (restaurants >= EXPECTED_RESTAURANT_COUNT && dishes >= EXPECTED_DISH_COUNT) {
    console.log(
      `[prod-init] Dataset already seeded (restaurants=${restaurants}, dishes=${dishes}) — skipping seed.`,
    );
    return;
  }

  if (!existsSync(seedScript)) {
    console.warn(`[prod-init] Seed script not found at ${seedScript} — skipping automatic seed.`);
    return;
  }

  console.log(
    `[prod-init] Catalog incomplete (restaurants=${restaurants}, dishes=${dishes}) — running idempotent seed...`,
  );
  execFileSync(process.execPath, [seedScript], {
    cwd: serverRoot,
    env: process.env,
    stdio: 'inherit',
  });
  console.log('[prod-init] Production seed completed.');
}
