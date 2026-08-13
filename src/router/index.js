import AppLayout from '@/layout/AppLayout.vue'
import { createRouter, createWebHistory } from 'vue-router'      
import { isAuthenticated } from '@/service/auth'
import { usePermissions } from '@/composables/usePermissions'
import { showToast } from '@/service/toast'

import authRoutes from './routes/auth/auth.routes'
import dashboardRoutes from './routes/dashboard/dashboard.routes'
import userRoutes from './routes/users/users.routes'
import roleRoutes from './routes/roles/roles.routes'
import vehicleRoutes from './routes/vehicles/vehicles.routes'
import routesRoutes from './routes/routes/routes.routes'
import stopsRoutes from './routes/stops/stops.routes'
import navigatorRoutes from './routes/navigator/navigator.routes'

const router = createRouter({
        history: createWebHistory(),
        routes: [
                ...authRoutes,
                {
                        path: '/',
                        component: AppLayout,
                        redirect: '/dashboard',
                        children: [
                                ...dashboardRoutes,
                                ...userRoutes,
                                ...roleRoutes,
                                ...vehicleRoutes,
                                ...routesRoutes,
                                ...stopsRoutes,
                                ...navigatorRoutes
                        ],
                },
        ],
})

router.beforeEach(async (to, from, next) => {
        const authenticated = isAuthenticated()
        const { fetchProfile, hasPermission } = usePermissions()

        if (to.meta.requiresAuth && !authenticated) {
                next('/login')
                return
        } 

        if (to.path === '/login' && authenticated) {
                next('/dashboard')
                return
        }

        if (authenticated) {
            await fetchProfile()
            if (to.meta.permission && !hasPermission(to.meta.permission)) {
                showToast({
                    severity: 'error',
                    summary: 'Unauthorized',
                    detail: `You do not have permission to access this page.`,
                    life: 3000
                })
                
                // If we have a previous page, go back, otherwise go to dashboard
                if (from.path && from.path !== to.path && from.path !== '/') {
                    next(false)
                } else {
                    next('/dashboard')
                }
                return
            }
        }

        next()
})

export default router
// const router = createRouter({
//     history: createWebHistory(),
//     routes: [
//         {
//             path: '/',
//             component: AppLayout,
//             children: [
//                 {
//                     path: '/',
//                     name: 'dashboard',
//                     component: () => import('@/views/Dashboard.vue')
//                 },

//                 {
//                     path: '/uikit/formlayout',
//                     name: 'formlayout',
//                     component: () => import('@/views/uikit/FormLayout.vue')
//                 },
//                 {
//                     path: '/uikit/input',
//                     name: 'input',
//                     component: () => import('@/views/uikit/InputDoc.vue')
//                 },
//                 {
//                     path: '/uikit/button',
//                     name: 'button',
//                     component: () => import('@/views/uikit/ButtonDoc.vue')
//                 },
//                 {
//                     path: '/uikit/table',
//                     name: 'table',
//                     component: () => import('@/views/uikit/TableDoc.vue')
//                 },
//                 {
//                     path: '/uikit/list',
//                     name: 'list',
//                     component: () => import('@/views/uikit/ListDoc.vue')
//                 },
//                 {
//                     path: '/uikit/tree',
//                     name: 'tree',
//                     component: () => import('@/views/uikit/TreeDoc.vue')
//                 },
//                 {
//                     path: '/uikit/panel',
//                     name: 'panel',
//                     component: () => import('@/views/uikit/PanelsDoc.vue')
//                 },

//                 {
//                     path: '/uikit/overlay',
//                     name: 'overlay',
//                     component: () => import('@/views/uikit/OverlayDoc.vue')
//                 },
//                 {
//                     path: '/uikit/media',
//                     name: 'media',
//                     component: () => import('@/views/uikit/MediaDoc.vue')
//                 },
//                 {
//                     path: '/uikit/message',
//                     name: 'message',
//                     component: () => import('@/views/uikit/MessagesDoc.vue')
//                 },
//                 {
//                     path: '/uikit/file',
//                     name: 'file',
//                     component: () => import('@/views/uikit/FileDoc.vue')
//                 },
//                 {
//                     path: '/uikit/menu',
//                     name: 'menu',
//                     component: () => import('@/views/uikit/MenuDoc.vue')
//                 },
//                 {
//                     path: '/uikit/charts',
//                     name: 'charts',
//                     component: () => import('@/views/uikit/ChartDoc.vue')
//                 },
//                 {
//                     path: '/uikit/misc',
//                     name: 'misc',
//                     component: () => import('@/views/uikit/MiscDoc.vue')
//                 },
//                 {
//                     path: '/uikit/timeline',
//                     name: 'timeline',
//                     component: () => import('@/views/uikit/TimelineDoc.vue')
//                 },
//                 {
//                     path: '/blocks/free',
//                     name: 'blocks',
//                     meta: {
//                         breadcrumb: ['Prime Blocks', 'Free Blocks']
//                     },
//                     component: () => import('@/views/utilities/Blocks.vue')
//                 },

//                 {
//                     path: '/pages/empty',
//                     name: 'empty',
//                     component: () => import('@/views/pages/Empty.vue')
//                 },
//                 {
//                     path: '/pages/crud',
//                     name: 'crud',
//                     component: () => import('@/views/pages/Crud.vue')
//                 },
//                 {
//                     path: '/start/documentation',
//                     name: 'documentation',
//                     component: () => import('@/views/pages/Documentation.vue')
//                 }
//             ]
//         },
//         {
//             path: '/landing',
//             name: 'landing',
//             component: () => import('@/views/pages/Landing.vue')
//         },
//         {
//             path: '/pages/notfound',
//             name: 'notfound',
//             component: () => import('@/views/pages/NotFound.vue')
//         },

//         {
//             path: '/login',
//             name: 'login',
//             component: () => import('@/views/pages/auth/Login.vue')
//         },
//         {
//             path: '/access',
//             name: 'accessDenied',
//             component: () => import('@/views/pages/auth/Access.vue')
//         },
//         {
//             path: '/error',
//             name: 'error',
//             component: () => import('@/views/pages/auth/Error.vue')
//         }
//     ]
// });
