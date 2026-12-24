import {
  ensureLocalRuntimeSecrets,
  isHostedOrBuildEnvironment,
  loadLocalDotenvFiles,
} from './localEnvSecrets';

// Runs BEFORE any secret-dependent modules (SecretVault, AuthMiddleware, StorageDb) are initialized.
loadLocalDotenvFiles();

if (!isHostedOrBuildEnvironment()) {
  try {
    const result = ensureLocalRuntimeSecrets();
    if (result.status === 'created' || result.status === 'updated') {
      console.info(
        `[LORPH Security] Initialized missing local runtime secrets (${result.createdKeys.join(', ')}) in .env with 0600 permissions.`
      );
    }
  } catch (err: any) {
    console.error(`[LORPH Security Fatal] ${err?.message || 'Failed to initialize local runtime secrets.'}`);
    process.exit(1);
  }
}
