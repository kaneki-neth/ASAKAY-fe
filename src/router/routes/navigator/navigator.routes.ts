export default [
        {
                path: '/transport/navigator',
                name: 'navigator',
                component: () => import('@/views/pages/navigator/Navigator.vue'),
                meta: { requiresAuth: true },
        },
]
