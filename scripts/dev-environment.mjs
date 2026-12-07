const SNAP_ORIGINAL_SUFFIX = "_VSCODE_SNAP_ORIG";

const SNAP_MANAGED_ENV_KEYS = [
  "GDK_BACKEND",
  "GIO_MODULE_DIR",
  "GSETTINGS_SCHEMA_DIR",
  "GTK_EXE_PREFIX",
  "GTK_IM_MODULE_FILE",
  "GTK_PATH",
  "LD_LIBRARY_PATH",
  "LD_PRELOAD",
  "XDG_CONFIG_DIRS",
  "XDG_DATA_DIRS",
];

/**
 * Restore the host environment values that VS Code's Snap launcher saved
 * before injecting its own GTK/GIO paths. The cleanup is scoped to child
 * processes launched by SIDON; the parent shell and other applications are
 * left untouched.
 */
export function createDesktopEnvironment(source = process.env) {
  const env = {...source};

  for (const key of SNAP_MANAGED_ENV_KEYS) {
    const originalKey = `${key}${SNAP_ORIGINAL_SUFFIX}`;

    if (!Object.hasOwn(source, originalKey)) continue;

    const originalValue = source[originalKey];

    if (originalValue) {
      env[key] = originalValue;
    } else {
      delete env[key];
    }
  }

  for (const key of Object.keys(env)) {
    if (key.endsWith(SNAP_ORIGINAL_SUFFIX)) {
      delete env[key];
    }
  }

  // These are per-application launch hints from the VS Code desktop entry.
  delete env.GIO_LAUNCHED_DESKTOP_FILE;
  delete env.GIO_LAUNCHED_DESKTOP_FILE_PID;

  return env;
}
