import { existsSync, lstat, readdir, realpath, rmSync } from "@toonforge/file";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { getStoredSiteConfig } from "./index";

const mediaExtensionPattern = /\.(?:mp4|webm|mov|mkv|avi|png|jpe?g|webp|gif|mp3|wav|m4a|aac|ogg|flac)$/i;
const userIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
let schedulerStarted = false;

function dataDirectory() {
  return process.env.TOONFLOW_DATA_DIR ? resolve(process.env.TOONFLOW_DATA_DIR) : resolve(process.cwd(), "data");
}

function insideRoot(root: string, target: string) {
  const offset = relative(root, target);
  return offset !== ".." && !offset.startsWith(`..${sep}`) && !isAbsolute(offset);
}

async function scanAndCleanDirectory(userRoot: string, currentDir: string, cutoffMs: number, result: { deletedFiles: number; freedBytes: number }) {
  const entries = await readdir(currentDir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const fullPath = resolve(currentDir, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      await scanAndCleanDirectory(userRoot, fullPath, cutoffMs, result);
      continue;
    }
    if (!entry.isFile() || !mediaExtensionPattern.test(entry.name)) continue;
    const info = await lstat(fullPath).catch(() => null);
    if (!info || info.isSymbolicLink() || !info.isFile()) continue;
    if (info.mtimeMs >= cutoffMs) continue;
    const actual = await realpath(fullPath).catch(() => null);
    if (!actual || !insideRoot(userRoot, actual)) continue;
    try {
      rmSync(actual, { force: true });
      result.deletedFiles += 1;
      result.freedBytes += info.size;
    } catch {
      // 跳过被占用或无权限的文件，留待下次清理。
    }
  }
}

export async function cleanExpiredUserMedia(overrideDays?: number) {
  const config = getStoredSiteConfig();
  const retentionDays = overrideDays ?? config.mediaRetentionDays;
  const workspacesRoot = resolve(dataDirectory(), "multiTenant", "workspaces");
  const result = { deletedFiles: 0, freedBytes: 0, retentionDays, ranAt: Date.now() };
  if (!existsSync(workspacesRoot)) return result;

  const cutoffMs = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  const rootInfo = await lstat(workspacesRoot).catch(() => null);
  if (!rootInfo || !rootInfo.isDirectory() || rootInfo.isSymbolicLink()) return result;
  const users = await readdir(workspacesRoot, { withFileTypes: true }).catch(() => []);
  for (const userEntry of users) {
    if (!userEntry.isDirectory() || userEntry.isSymbolicLink() || !userIdPattern.test(userEntry.name)) continue;
    const userPath = resolve(workspacesRoot, userEntry.name);
    const userReal = await realpath(userPath).catch(() => null);
    if (!userReal) continue;
    await scanAndCleanDirectory(userReal, userReal, cutoffMs, result);
  }
  if (result.deletedFiles > 0) {
    console.log(`[云端媒体清理]: 保留 ${retentionDays} 天，已清理 ${result.deletedFiles} 个过期文件，释放 ${(result.freedBytes / 1024 / 1024).toFixed(2)} MB`);
  }
  return result;
}

export function startMediaRetentionScheduler() {
  if (schedulerStarted) return;
  schedulerStarted = true;
  const runTick = () => {
    const config = getStoredSiteConfig();
    if (!config.mediaRetentionEnabled) return;
    void cleanExpiredUserMedia(config.mediaRetentionDays).catch(error => {
      console.error("[云端媒体清理失败]:", error);
    });
  };
  const startupTimer = setTimeout(runTick, 60 * 1000);
  startupTimer.unref();
  const intervalTimer = setInterval(runTick, 24 * 60 * 60 * 1000);
  intervalTimer.unref();
}
