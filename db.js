import postgres from 'postgres'

const connectionString = process.env.DATABASE_URL

if (!connectionString) {
  throw new Error('DATABASE_URL environment variable is not set')
}

const sql =
  globalThis.__omnifuseSql ??
  postgres(connectionString, {
    ssl: 'require',
    prepare: false,
  })

if (process.env.NODE_ENV !== 'production') {
  globalThis.__omnifuseSql = sql
}

export default sql
