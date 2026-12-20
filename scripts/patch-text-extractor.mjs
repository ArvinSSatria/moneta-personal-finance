import { readFileSync, writeFileSync } from 'node:fs';

const gradlePath = new URL('../node_modules/expo-text-extractor/android/build.gradle', import.meta.url);
const unbundled = "implementation 'com.google.android.gms:play-services-mlkit-text-recognition:19.0.1'";
const bundled = "implementation 'com.google.mlkit:text-recognition:16.0.1'";
const gradle = readFileSync(gradlePath, 'utf8');

if (!gradle.includes(bundled)) {
  if (!gradle.includes(unbundled)) throw new Error('OCR Android dependency changed; review the bundled-model patch.');
  writeFileSync(gradlePath, gradle.replace(unbundled, bundled));
}
