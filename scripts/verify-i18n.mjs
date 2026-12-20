import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const source = ts.createSourceFile('src/i18n/index.ts', readFileSync('src/i18n/index.ts', 'utf8'), ts.ScriptTarget.Latest, true);
let messages;
function visitCatalog(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'indonesian' && node.initializer && ts.isObjectLiteralExpression(node.initializer)) {
    messages = new Set(node.initializer.properties.map((property) => property.name?.getText(source).slice(1, -1)));
  }
  ts.forEachChild(node, visitCatalog);
}
visitCatalog(source);
assert.ok(messages, 'Indonesian catalog not found');

const translatedProps = new Map([
  ['PageHeader', new Set(['eyebrow', 'title', 'subtitle'])],
  ['Field', new Set(['label'])], ['ChoiceChip', new Set(['label'])],
  ['AppButton', new Set(['title'])], ['InlineMessage', new Set(['message'])],
  ['EmptyState', new Set(['title', 'description'])], ['BackLink', new Set(['label'])],
  ['Input', new Set(['placeholder', 'accessibilityLabel'])],
]);
const used = new Set();
function collectStrings(node) {
  if (ts.isStringLiteral(node)) used.add(node.text);
  else if (ts.isConditionalExpression(node)) { collectStrings(node.whenTrue); collectStrings(node.whenFalse); }
  else if (ts.isParenthesizedExpression(node)) collectStrings(node.expression);
}
function walk(path) {
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    const full = join(path, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (full.endsWith('.tsx')) {
      const file = ts.createSourceFile(full, readFileSync(full, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      function inspect(node) {
        if (ts.isCallExpression(node) && node.expression.getText(file) === 't' && node.arguments[0]) collectStrings(node.arguments[0]);
        if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
          const props = translatedProps.get(node.tagName.getText(file));
          if (props) for (const property of node.attributes.properties) {
            if (ts.isJsxAttribute(property) && props.has(property.name.text) && property.initializer && ts.isStringLiteral(property.initializer)) used.add(property.initializer.text);
          }
        }
        ts.forEachChild(node, inspect);
      }
      inspect(file);
    }
  }
}
walk('app');
walk('src');
const missing = [...used].filter((key) => !messages.has(key) && !['0', 'YYYY-MM-DD'].includes(key)).sort();
assert.deepEqual(missing, [], `Missing Indonesian translations: ${missing.join(', ')}`);
console.log(`Indonesian catalog covers ${used.size} static UI strings: OK`);
