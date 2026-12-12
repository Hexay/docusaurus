/**
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {matchPath, Router} from 'react-router-dom';
import type {match} from 'react-router-dom';
import type {RouteConfig, MatchedRoute} from 'react-router-config';

type Params = {[key: string]: string};

type RouteIndex = {
  // Normalized path -> index of the first static route with that path
  staticRoutes: Map<string, number>;
  // Indexes of the routes that need a real matchPath() call, in order
  dynamicRoutes: number[];
};

const routeIndexes = new WeakMap<readonly RouteConfig[], RouteIndex>();

// Non-ASCII chars, or chars that path-to-regexp v1 doesn't treat literally.
// Paths ending with 2 slashes are excluded too: path-to-regexp only makes the
// last slash optional
const NonStaticPathRegex = /[^\x20-\x7e]|[:*?+()[\]{}\\]|\/\/$/;

// eslint-disable-next-line no-control-regex
const AsciiRegex = /^[\x00-\x7f]*$/;

// A static route is matched by react-router with a case-insensitive regexp
// allowing one optional trailing slash, which is what this key encodes.
function toStaticKey(path: string): string {
  return (path.endsWith('/') ? path.slice(0, -1) : path).toLowerCase();
}

function isStaticRoute(route: RouteConfig): boolean {
  return (
    typeof route.path === 'string' &&
    route.path !== '' &&
    route.exact === true &&
    !route.strict &&
    !route.sensitive &&
    !NonStaticPathRegex.test(route.path)
  );
}

function getRouteIndex(routes: readonly RouteConfig[]): RouteIndex {
  let routeIndex = routeIndexes.get(routes);
  if (!routeIndex) {
    routeIndex = {staticRoutes: new Map(), dynamicRoutes: []};
    for (let i = 0; i < routes.length; i += 1) {
      const route = routes[i]!;
      if (isStaticRoute(route)) {
        const key = toStaticKey(route.path as string);
        if (!routeIndex.staticRoutes.has(key)) {
          routeIndex.staticRoutes.set(key, i);
        }
      } else {
        routeIndex.dynamicRoutes.push(i);
      }
    }
    routeIndexes.set(routes, routeIndex);
  }
  return routeIndex;
}

/**
 * Returns the index of the first route matching the pathname, or -1.
 * Same result as `routes.findIndex(r => !r.path || matchPath(pathname, r))`,
 * without scanning static routes one by one.
 */
export function findMatchingRouteIndex(
  routes: readonly RouteConfig[],
  pathname: string,
): number {
  const {staticRoutes, dynamicRoutes} = getRouteIndex(routes);
  // The regexp of an ASCII static route can't match a non-ASCII pathname, but
  // toLowerCase() could fold one into an ASCII key (Kelvin sign -> "k")
  const staticMatch = AsciiRegex.test(pathname)
    ? staticRoutes.get(toStaticKey(pathname))
    : undefined;
  for (const i of dynamicRoutes) {
    if (staticMatch !== undefined && i > staticMatch) {
      break;
    }
    const route = routes[i]!;
    if (!route.path || matchPath(pathname, route)) {
      return i;
    }
  }
  return staticMatch ?? -1;
}

// A pathless route inherits the match of its parent, like react-router-config
function computeMatch<TRouteConfig extends RouteConfig>(
  route: TRouteConfig,
  pathname: string,
  branch: MatchedRoute<Params, TRouteConfig>[],
): match<Params> {
  if (route.path) {
    return matchPath<Params>(pathname, route)!;
  }
  if (branch.length) {
    return branch[branch.length - 1]!.match;
  }
  // @ts-expect-error: computeRootMatch is not in the public types
  return Router.computeRootMatch(pathname) as match<Params>;
}

/**
 * Same as `matchRoutes()` from react-router-config, using the route index.
 */
export function matchRoutes<TRouteConfig extends RouteConfig = RouteConfig>(
  routes: readonly TRouteConfig[],
  pathname: string,
  branch: MatchedRoute<Params, TRouteConfig>[] = [],
): MatchedRoute<Params, TRouteConfig>[] {
  const index = findMatchingRouteIndex(routes, pathname);
  if (index >= 0) {
    const route = routes[index]!;
    branch.push({route, match: computeMatch(route, pathname, branch)});
    if (route.routes) {
      matchRoutes(route.routes as TRouteConfig[], pathname, branch);
    }
  }
  return branch;
}
