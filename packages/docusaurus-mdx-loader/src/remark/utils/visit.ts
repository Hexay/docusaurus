/**
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {visit as unistVisit, EXIT, SKIP} from 'unist-util-visit';
import type {Node, Parent} from 'unist';

type Matcher = (
  node: Node,
  index: number | undefined,
  parent: Parent | undefined,
) => boolean;

type Test = string | string[] | Matcher | undefined;

type Visitor = (
  node: Node,
  index: number | undefined,
  parent: Parent | undefined,
) => unknown;

const Exit = Symbol('exit');

function createMatcher(test: Test): Matcher {
  if (typeof test === 'undefined') {
    return () => true;
  }
  if (typeof test === 'string') {
    return (node) => node.type === test;
  }
  if (typeof test === 'function') {
    return test;
  }
  return (node) => test.includes(node.type);
}

function fastVisit(tree: Node, test: Test, visitor: Visitor): void {
  const matches = createMatcher(test);

  // Returns the index of the next sibling to visit, if the visitor gave one
  function visitNode(
    node: Node,
    index: number | undefined,
    parent: Parent | undefined,
  ): number | typeof Exit | undefined {
    let action: unknown;
    let nextIndex: number | undefined;
    if (matches(node, index, parent)) {
      const result = visitor(node, index, parent);
      if (Array.isArray(result)) {
        [action, nextIndex] = result as [unknown, number | undefined];
      } else if (typeof result === 'number') {
        nextIndex = result;
      } else {
        action = result;
      }
      if (action === EXIT) {
        return Exit;
      }
    }
    // The visitor is allowed to change the children: read them afterwards
    const {children} = node as Parent;
    if (children && action !== SKIP) {
      let offset = 0;
      while (offset > -1 && offset < children.length) {
        const result = visitNode(children[offset]!, offset, node as Parent);
        if (result === Exit) {
          return Exit;
        }
        offset = typeof result === 'number' ? result : offset + 1;
      }
    }
    return nextIndex;
  }

  visitNode(tree, undefined, undefined);
}

/**
 * Same as `visit()` from unist-util-visit, about 20x faster: it doesn't keep
 * track of ancestors nor allocate per node. Our plugins run it more than 10
 * times on each document.
 * Unsupported cases (object tests, reverse order) use unist-util-visit.
 */
export const visit: typeof unistVisit = function visit(
  tree: Node,
  testOrVisitor: unknown,
  visitorOrReverse?: unknown,
  maybeReverse?: unknown,
): void {
  const hasTest = typeof visitorOrReverse === 'function';
  const test = hasTest ? testOrVisitor : undefined;
  const visitor = hasTest ? visitorOrReverse : testOrVisitor;
  const reverse = hasTest ? maybeReverse : visitorOrReverse;
  const isSupportedTest =
    test === undefined ||
    test === null ||
    typeof test === 'string' ||
    typeof test === 'function' ||
    (Array.isArray(test) && test.every((item) => typeof item === 'string'));
  if (reverse || !isSupportedTest) {
    // @ts-expect-error: forwarding the original arguments
    unistVisit(tree, testOrVisitor, visitorOrReverse, maybeReverse);
    return;
  }
  fastVisit(tree, (test ?? undefined) as Test, visitor as Visitor);
} as typeof unistVisit;
