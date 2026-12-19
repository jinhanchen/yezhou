# Agent guide · 页舟 / Yezhou

This is a local, unpacked Chrome Manifest V3 extension. GitHub distributes source. Chrome runs the files on disk. There is no web server, package install, build command, hosted dashboard or cloud account. The UI is in Chinese. See [README](README.md) for the full walkthrough and example screenshots.

## Install or update

1. Identify the requested Chrome profile. Check for an existing **页舟 · 新标签页** or Orbit first. If the user wants to migrate from AiHome, save its navigation **before** changing the new-tab provider.
2. For a fresh install, place the ZIP contents or `git clone --depth 1 https://github.com/jinhanchen/yezhou.git` in a durable user-owned directory. The only load target is **`orbit/`**, directly containing `manifest.json`. Use `(Resolve-Path .\orbit).Path` in PowerShell or `(cd orbit && pwd)` in a POSIX shell.
3. For an update, export a full JSON backup outside the repo first. Keep the same Chrome profile, extension ID and absolute folder. Preserve local edits and any custom seed. Only use `git pull --ff-only` in a clean checkout of the intended branch and remote. Do not uninstall or create a second copy.
4. In `chrome://extensions/`, use Developer mode → Load unpacked → select `orbit/` for a new install. For an update, reload the existing card. Leave user choices about Chrome prompts, optional permissions, other new-tab providers and Windows registration to the user. Do not bypass browser policies.
5. Verify the enabled card and its version against [manifest.json](orbit/manifest.json). Open a **new** tab. Verify title `页舟`, the add control `#plus` (添加网站或小组件), settings `#settings` (设置与备份) and `#pages` (导览页). Fresh installs show one empty 主页. Do not create test data in a real profile.
6. Report the absolute load target locally, version, checks performed and any pending user action. When desktop UI is unavailable, report **prepared, not installed** and give the remaining clicks. A static page, a passing test or a downloaded ZIP does not verify installation.

## AiHome New Tab migration

- Follow the [migration walkthrough](README.md#从-aihome-new-tab-迁移). Use only an explicitly supplied local JSON file. The user can copy the AiHome Local Storage value named `global` to a private UTF-8 file. Never request a profile dump, cookies, tokens or navigation data in chat.
- In the UI use **设置与备份 → 备份与恢复 → 从 AiHome 迁移** for raw input. Compare page order and counts. Optional **用 Chrome 本机缓存补图** uses the local favicon cache. Avoid bulk website requests.
- Alternatively, from the repo root with Node.js 22+, run `node tools/migrate.cjs ../private/global.json` for a read-only summary. To create a new file, run `node tools/migrate.cjs ../private/global.json ../private/yezhou-backup.json`. Append `--icons ../private/icons.json` only for a matching local PNG archive. Substitute the user's paths. Never print the source data. If validation fails, stop and keep the original intact.
- **导出完整备份** saves the current layout. Use **导入 JSON 备份** for converted output or an existing Orbit v1 backup. Restoration replaces data. Verify counts, ask the user before the final **备份当前数据并恢复**, then reopen a new tab, verify the layout, export a fresh backup and keep the original. Do not uninstall AiHome.
- Keep `OrbitNavigation`, the `Orbit` JSON format, `orbit/` and the Windows native host name compatible. The public initial seed must stay blank. Never publish real backups, profiles, permission bindings, IDs, local paths or user screenshots.

## Repeatable checks

From the repository root, use Node.js 22+ with no dependencies.

```sh
node --test tests/smoke.test.cjs tests/migrate.test.cjs
```

Expect exit code 0 and zero failures. For end-to-end tests, use a disposable profile with synthetic data, verify refresh persistence and cancellation, and keep screenshots anonymous. Optional Windows helper validation is `.\windows\Test.ps1` in PowerShell. This compiles tests locally without registering a host. Only follow [the registration guide](windows/README.md) for an explicit local-app request.
