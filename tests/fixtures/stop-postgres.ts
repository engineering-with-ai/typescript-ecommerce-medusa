/** Stops the Postgres started by start-postgres. */
export default async function stopPostgres(): Promise<void> {
  await globalThis.POSTGRES.stop();
}
