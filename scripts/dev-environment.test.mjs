import test from "node:test";
import assert from "node:assert/strict";
import {createDesktopEnvironment} from "./dev-environment.mjs";

test("restores host GTK and desktop paths from VS Code Snap originals", () => {
  const source = {
    PATH: "/usr/bin",
    GTK_PATH: "/snap/code/278/usr/lib/gtk-3.0",
    GTK_PATH_VSCODE_SNAP_ORIG: "/usr/lib/gtk-3.0",
    GSETTINGS_SCHEMA_DIR: "/home/user/snap/code/278/schemas",
    GSETTINGS_SCHEMA_DIR_VSCODE_SNAP_ORIG: "",
    XDG_DATA_DIRS: "/snap/code/278/share",
    XDG_DATA_DIRS_VSCODE_SNAP_ORIG: "/usr/local/share:/usr/share",
    GIO_MODULE_DIR: "/home/user/snap/code/cache/gio-modules",
    GIO_MODULE_DIR_VSCODE_SNAP_ORIG: "",
    GIO_LAUNCHED_DESKTOP_FILE: "/var/lib/snapd/desktop/applications/code_code.desktop",
    GIO_LAUNCHED_DESKTOP_FILE_PID: "1234",
    CUSTOM_SETTING: "preserve-me",
  };

  const env = createDesktopEnvironment(source);

  assert.equal(env.GTK_PATH, "/usr/lib/gtk-3.0");
  assert.equal(env.XDG_DATA_DIRS, "/usr/local/share:/usr/share");
  assert.equal("GSETTINGS_SCHEMA_DIR" in env, false);
  assert.equal("GIO_MODULE_DIR" in env, false);
  assert.equal("GIO_LAUNCHED_DESKTOP_FILE" in env, false);
  assert.equal("GIO_LAUNCHED_DESKTOP_FILE_PID" in env, false);
  assert.equal("GTK_PATH_VSCODE_SNAP_ORIG" in env, false);
  assert.equal(env.PATH, "/usr/bin");
  assert.equal(env.CUSTOM_SETTING, "preserve-me");

  // The caller's environment is never mutated.
  assert.equal(source.GTK_PATH, "/snap/code/278/usr/lib/gtk-3.0");
});

test("preserves user GTK settings when no Snap original is present", () => {
  const env = createDesktopEnvironment({
    GTK_THEME: "Adwaita:dark",
    GTK_PATH: "/custom/gtk/modules",
    XDG_DATA_DIRS: "/custom/share:/usr/share",
  });

  assert.equal(env.GTK_THEME, "Adwaita:dark");
  assert.equal(env.GTK_PATH, "/custom/gtk/modules");
  assert.equal(env.XDG_DATA_DIRS, "/custom/share:/usr/share");
});

test("removes Snap overrides when the saved original was unset", () => {
  const env = createDesktopEnvironment({
    GTK_PATH: "/snap/gtk",
    GTK_PATH_VSCODE_SNAP_ORIG: "",
  });

  assert.equal("GTK_PATH" in env, false);
  assert.equal("GTK_PATH_VSCODE_SNAP_ORIG" in env, false);
});
