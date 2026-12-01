import React from 'react';
import type { PluginContext } from '@appthen/vibe-workspace/plugins/base';
import '@appthen/vibe-workspace/styles.css';
import {
  DETAIL_ROUTE_KEY,
  DETAIL_VIEW_ID,
  LIST_ROUTE_KEY,
  LIST_VIEW_ID,
  SIDEBAR_VIEW_ID,
} from './constants';
import { HomePanel } from './home-panel';
import { RequestDetailView } from './request-detail-view';
import { RequestsView } from './requests-view';

export function activate(ctx: PluginContext) {
  const disposers = [
    ctx.capabilities.registerSidebarView({
      id: SIDEBAR_VIEW_ID,
      title: '工单中心',
      component: () => <HomePanel ctx={ctx} />,
    }),
    ctx.capabilities.registerEditorView({
      id: LIST_VIEW_ID,
      routeKey: LIST_ROUTE_KEY,
      title: '服务工单',
      component: (props: Record<string, unknown>) => (
        <RequestsView
          ctx={ctx}
          initialStatus={typeof props?.status === 'string' ? props.status : undefined}
        />
      ),
    }),
    // 详情也是一个独立视图：从列表打开是浮层抽屉，被深链/指令打开时就落在它自己的形态上，
    // 两条路径共用同一个组件（PLUGIN_DEV §9）。
    ctx.capabilities.registerEditorView({
      id: DETAIL_VIEW_ID,
      routeKey: DETAIL_ROUTE_KEY,
      title: '工单详情',
      component: (props: Record<string, unknown>) => (
        <RequestDetailView
          ctx={ctx}
          requestId={typeof props?.requestId === 'string' ? props.requestId : undefined}
          viewFileId={typeof props?.viewFileId === 'string' ? props.viewFileId : undefined}
          onClose={typeof props?.onClose === 'function' ? (props.onClose as () => void) : undefined}
        />
      ),
    }),
  ];

  return () => disposers.reverse().forEach((dispose) => dispose());
}
