export default [
        {
                path: '/transport/stops',
                name: 'stops',
                component: () => import('@/views/pages/stops/Stops.vue'),
                meta: { requiresAuth: true, permission: 'stop.view' },
        },
]
