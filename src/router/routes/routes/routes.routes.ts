export default [
        {
                path: '/transport/routes',
                name: 'routes',
                component: () => import('@/views/pages/routes/Routes.vue'),
                meta: { requiresAuth: true, permission: 'route.view' },
        },
        {
                path: '/transport/routes/map',
                name: 'routes-map',
                component: () => import('@/views/pages/routes/RoutesMap.vue'),
                meta: { requiresAuth: true, permission: 'route.view' },
        },
        {
                path: '/transport/routes/new',
                name: 'route-new',
                component: () => import('@/views/pages/routes/RouteForm.vue'),
                meta: { requiresAuth: true, permission: 'route.create' },
        },
        {
                path: '/transport/routes/:id/edit',
                name: 'route-edit',
                component: () => import('@/views/pages/routes/RouteForm.vue'),
                meta: { requiresAuth: true, permission: 'route.update' },
        },
]
