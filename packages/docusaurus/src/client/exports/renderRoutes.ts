/**
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, {type ReactNode} from 'react';
import {Route, Switch, useLocation} from 'react-router-dom';
import {findMatchingRouteIndex} from '../routeIndex';
import type {SwitchProps} from 'react-router-dom';
import type {RouteConfig} from 'react-router-config';

type Props = {
  routes: RouteConfig[];
  extraProps: {[propName: string]: unknown};
  switchProps: SwitchProps;
};

// Same output as react-router-config renderRoutes(), but only creates the
// <Route> element of the matching route instead of one per route.
function IndexedSwitch({routes, extraProps, switchProps}: Props): ReactNode {
  const contextLocation = useLocation();
  const location = switchProps.location ?? contextLocation;
  const index = findMatchingRouteIndex(routes, location.pathname);
  const route = index >= 0 ? routes[index]! : undefined;
  return React.createElement(
    Switch,
    switchProps,
    route &&
      React.createElement(Route, {
        key: route.key || index,
        path: route.path,
        exact: route.exact,
        strict: route.strict,
        render: (props) =>
          route.render
            ? route.render({...props, ...extraProps, route})
            : React.createElement(
                route.component as React.ComponentType,
                {
                  ...props,
                  ...extraProps,
                  route,
                } as React.Attributes,
              ),
      }),
  );
}

export default function renderRoutes(
  routes: RouteConfig[] | undefined,
  extraProps: {[propName: string]: unknown} = {},
  switchProps: SwitchProps = {},
): ReactNode {
  return routes
    ? React.createElement(IndexedSwitch, {routes, extraProps, switchProps})
    : null;
}
