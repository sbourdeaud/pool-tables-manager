#!/bin/bash
set -e

echo "Starting database initialization..."

# Wait for the database to accept connections.
echo "Waiting for database to be ready..."
timeout=30
counter=0
until node -e "const { Client } = require('pg'); const c = new Client({ connectionString: process.env.DATABASE_URL }); c.connect().then(() => c.end()).then(() => process.exit(0), () => process.exit(1));" 2>/dev/null || [ $counter -eq $timeout ]; do
  counter=$((counter + 1))
  echo "Database not ready yet... ($counter/$timeout)"
  sleep 2
done

if [ $counter -eq $timeout ]; then
  echo "Database failed to become ready in time"
  exit 1
fi

echo "Database is ready!"

# Legacy Prisma 7 history, Prisma 8 adoption (db sign) and Prisma 8 migrations.
node scripts/migrate-database.js || { echo "Database migration failed; application startup aborted."; exit 1; }

echo "Database initialization complete!"

# Start the application
echo "Starting application..."
exec node server.js
