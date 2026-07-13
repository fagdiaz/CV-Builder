import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

const readDirectories = (directory) => {
  try {
    return readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(directory, entry.name));
  } catch {
    return [];
  }
};

export const resolvePopplerTool = (toolName, environmentVariable) => {
  const configuredPath = process.env[environmentVariable]?.trim();
  if (configuredPath) return configuredPath;

  const executableName = process.platform === 'win32' ? `${toolName}.exe` : toolName;
  if (process.platform !== 'win32') return executableName;

  const candidates = [];
  const localAppData = process.env.LOCALAPPDATA;
  if (localAppData) {
    const wingetPackages = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');
    for (const packageDirectory of readDirectories(wingetPackages)) {
      if (!path.basename(packageDirectory).startsWith('oschwartz10612.Poppler_')) continue;
      for (const versionDirectory of readDirectories(packageDirectory)) {
        candidates.push(path.join(versionDirectory, 'Library', 'bin', executableName));
        candidates.push(path.join(versionDirectory, 'bin', executableName));
      }
    }
  }

  for (const programFiles of [process.env.ProgramFiles, process.env['ProgramFiles(x86)']]) {
    if (!programFiles) continue;
    for (const popplerDirectory of readDirectories(programFiles)) {
      if (!path.basename(popplerDirectory).toLowerCase().startsWith('poppler')) continue;
      candidates.push(path.join(popplerDirectory, 'Library', 'bin', executableName));
      candidates.push(path.join(popplerDirectory, 'bin', executableName));
    }
  }

  return candidates.find((candidate) => existsSync(candidate)) ?? executableName;
};
