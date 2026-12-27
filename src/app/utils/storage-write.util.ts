export const SAVE_ERROR_MESSAGE =
  'No se pudieron guardar los cambios. Comprueba que haya espacio libre en el dispositivo e inténtalo de nuevo.';

/** Runs a storage write and replaces any technical failure with a message the user can act on. */
export async function writeToStorage(write: () => Promise<unknown>): Promise<void> {
  try {
    await write();
  } catch (error) {
    console.error('No se pudieron guardar los datos', error);
    throw new Error(SAVE_ERROR_MESSAGE, { cause: error });
  }
}
