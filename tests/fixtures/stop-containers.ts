/** Stops what start-containers started. */
export default async function stopContainers(): Promise<void> {
  await Promise.all([globalThis.POSTGRES.stop(), globalThis.VALKEY.stop()]);
}
