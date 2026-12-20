import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import typescript from 'typescript';

const secure = new Map();
const mocks = {
  'expo-secure-store': {
    getItemAsync: async (key) => secure.get(key) ?? null,
    setItemAsync: async (key, value) => { secure.set(key, value); },
    deleteItemAsync: async (key) => { secure.delete(key); },
  },
  'expo-crypto': {
    CryptoDigestAlgorithm: { SHA256: 'sha256' },
    getRandomBytesAsync: async (size) => randomBytes(size),
    digestStringAsync: async (_, value) => createHash('sha256').update(value).digest('hex'),
  },
  'react-native': { Platform: { OS: 'ios' } },
};
const nodeRequire = createRequire(import.meta.url);
const code = typescript.transpileModule(readFileSync(resolve('src/features/security/pin.ts'), 'utf8'), {
  compilerOptions: { module: typescript.ModuleKind.CommonJS, target: typescript.ScriptTarget.ES2022 },
}).outputText;
const module = { exports: {} };
new Function('require', 'module', 'exports', code)((name) => mocks[name] ?? nodeRequire(name), module, module.exports);
const pin = module.exports;
assert.equal(pin.validPin('1234'), true);
assert.equal(pin.validPin('1234567'), false);
assert.equal(await pin.hasPin(), false);
await pin.savePin('1234');
assert.equal(await pin.hasPin(), true);
assert.equal(await pin.verifyPin('1234'), true);
assert.equal(await pin.verifyPin('0000'), false);
assert.deepEqual(Object.keys(JSON.parse(secure.values().next().value)).sort(), ['digest', 'salt']);
await assert.rejects(pin.savePin('5678', '0000'));
await pin.savePin('5678', '1234');
assert.equal(await pin.verifyPin('1234'), false);
assert.equal(await pin.verifyPin('5678'), true);
await assert.rejects(pin.removePin('0000'));
await pin.removePin('5678');
assert.equal(await pin.hasPin(), false);
console.log('PIN setup, verification, change, and removal: OK');
