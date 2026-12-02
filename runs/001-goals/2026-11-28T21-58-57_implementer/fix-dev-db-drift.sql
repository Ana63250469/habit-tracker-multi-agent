-- Removes the leftover Goal table and its phantom migration record from the local dev
-- database (created by an earlier run of SPEC-001 whose migration file is not on this
-- branch). This brings dev.db back in sync with prisma/migrations so that
-- `prisma migrate dev --name add_goals` can create and apply the real migration
-- without resetting the database.
DROP TABLE IF EXISTS "Goal";
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261122182616_add_goals';
