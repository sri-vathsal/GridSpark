/**
 * Wraps a dynamic import() with a single automatic retry to survive transient
 * dev-server HMR rebuilds or brief network hiccups without breaking lazy loading.
 */
export async function retryDynamicImport<T>(
  importer: () => Promise<T>,
  retries = 1,
  delayMs = 400
): Promise<T> {
  try {
    return await importer();
  } catch (err) {
    if (retries <= 0) {
      throw err;
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return retryDynamicImport(importer, retries - 1, delayMs);
  }
}
