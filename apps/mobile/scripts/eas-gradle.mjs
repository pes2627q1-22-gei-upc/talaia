// Hook `eas-build-post-install` d'EAS Build (TG-222): només s'executa a les màquines d'EAS.
// La màquina gratuïta (medium: 4 vCPU, 16 GB) es queda sense memòria si Gradle compila alhora el
// C++ de Skia, Reanimated i expo-modules-core (cada tasca de CMake llança ninja amb -j6), i el
// daemon mor («Gradle build daemon disappeared» o `Killed`). Amb dos workers, hi cap.
import { appendFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

if (process.env.EAS_BUILD_PLATFORM === 'android') {
  const dir = join(homedir(), '.gradle');
  mkdirSync(dir, { recursive: true });
  appendFileSync(join(dir, 'gradle.properties'), '\norg.gradle.workers.max=2\n');
  console.log('eas-gradle: org.gradle.workers.max=2 a ~/.gradle/gradle.properties');
}
