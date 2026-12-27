import { Client } from 'pg';

// Run only against the isolated synthetic-data cluster described in README.
async function verifyPostgres(): Promise<void> {
  const client = new Client({host:'127.0.0.1',port:55439,user:'lab',database:'postgres'});
  await client.connect();
  await client.query('BEGIN');
  await client.query('CREATE TEMP TABLE lab_compatibility (workspace text, value text)');
  await client.query('INSERT INTO lab_compatibility VALUES ($1,$2)', ['pilot', 'persisted']);
  const rows = await client.query('SELECT value FROM lab_compatibility WHERE workspace=$1', ['foreign']);
  if (rows.rows.length !== 0) throw new Error('Scoped query returned a foreign row');
  await client.query('ROLLBACK');
  const result = await client.query('SELECT $1::text AS compiler', ['Perry']);
  console.log(JSON.stringify(result.rows));
  await client.end();
}
verifyPostgres().catch((error: Error) => { console.error(error.message); process.exit(1); });
