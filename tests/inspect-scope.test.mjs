// 크게보기's state (whether it is open, the card on show, its buttons, its paint queue) is local to one function of the
// frozen UI (the overlay's setup), and the surface's own code is spliced into that function. Code spliced anywhere
// else cannot see that state: a use of it there is a ReferenceError the moment it runs, and one thrown in the
// surface's click handler left every button of 크게보기 dead (닫기 too), with no way out but restarting Risu.
// The other tests of the surface evaluate its pieces in one scope and cannot see this; this one reads the built
// plugin's own structure.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// What the surface is made of: its state, and the functions that read it.
// (nxInspectAllowed is the chat gesture's own question, whether a press may open 크게보기: not the surface's.)
const OURS = /^(actionCard|inspectOpen|inspectGuardUntil|inspectZones|inspectSheetEl|pendingSheetHit|showFullscreen|showStickyInspect|updateStickyInspect|runInspectAction|nxPaintInspect\w*|nxHideInspectQueued|nxEnsureInspect\w+|nxInspect(?!Allowed$)\w+|omniInspect\w+|OMNI_INSPECT\w+)$/;
const MUST = ['actionCard', 'inspectOpen', 'inspectZones', 'nxInspectShell', 'nxInspectSurface', 'nxInspectPaint', 'showStickyInspect', 'nxHideInspectQueued',
  'omniInspectHistoryPaint', 'omniInspectHistoryHover', 'omniInspectHistoryTouch', 'omniInspectHistoryAction', 'omniInspectMessageSide', 'omniInspectMessageStep', 'omniInspectOnPicture'];

const isScope = node => ts.isFunctionLike(node) || ts.isSourceFile(node);
const scopeOf = node => { let at = node.parent; while (at && !isScope(at)) at = at.parent; return at; };
const inside = (node, scope) => { for (let at = node; at; at = at.parent) if (at === scope) return true; return false; };

test('every use of 크게보기\'s state is inside the function that holds it', () => {
  const file = ts.createSourceFile('omninexus.js', readFileSync('dist/omninexus.js', 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  let home = null;
  const find = node => {
    if (!home && ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'actionCard') home = scopeOf(node);
    if (!home) ts.forEachChild(node, find);
  };
  find(file);
  assert.ok(home && ts.isFunctionLike(home), 'the state is local to a function');

  // Everything of the surface's that is declared anywhere, and where.
  const owners = new Map();
  const declared = node => {
    const name = (ts.isVariableDeclaration(node) || ts.isFunctionDeclaration(node)) && node.name && ts.isIdentifier(node.name) ? node.name.text : '';
    if (name && OURS.test(name)) owners.set(name, [...(owners.get(name) || []), scopeOf(node)]);
    ts.forEachChild(node, declared);
  };
  declared(file);
  for (const name of MUST) assert.ok(owners.has(name), name + ' is in the plugin');
  const outside = [...owners].filter(([, scopes]) => scopes.some(scope => scope !== home)).map(([name]) => name);
  // The opener is published on t for the chat and the floating viewer; nothing else of the surface's lives elsewhere.
  assert.deepEqual(outside.sort(), [], 'declared outside the function that holds the state');

  // A name of the surface's read or written anywhere outside that function (a property of that name is not a use of it).
  const strays = new Set();
  const uses = node => {
    if (ts.isIdentifier(node) && owners.has(node.text) && !inside(node, home)) {
      const parent = node.parent;
      const property = (ts.isPropertyAccessExpression(parent) && parent.name === node) || (ts.isPropertyAssignment(parent) && parent.name === node)
        || (ts.isMethodDeclaration(parent) && parent.name === node) || (ts.isBindingElement(parent) && parent.propertyName === node);
      // `typeof name` asks whether it is there, and may be asked from anywhere.
      if (!property && !ts.isTypeOfExpression(parent)) {
        let fn = node.parent; while (fn && !ts.isFunctionDeclaration(fn)) fn = fn.parent;
        strays.add(node.text + ' in ' + (fn?.name?.text || '(top)'));
      }
    }
    ts.forEachChild(node, uses);
  };
  uses(file);
  assert.deepEqual([...strays].sort(), [], 'used where it cannot be seen');
});
