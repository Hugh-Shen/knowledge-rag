import { createRouter, createWebHistory } from 'vue-router'

import ChatView from '@/views/ChatView.vue'

/**
 * 整个应用只有一个主页面。
 *
 * 会话切换通过 /c/:conversationId 表达，
 * 这样刷新页面后仍能恢复到同一个会话。
 */
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'chat',
      component: ChatView,
    },
    {
      path: '/c/:conversationId',
      name: 'conversation',
      component: ChatView,
      props: true,
    },
  ],
})
