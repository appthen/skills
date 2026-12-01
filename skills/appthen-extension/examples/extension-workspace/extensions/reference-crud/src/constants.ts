export const SIDEBAR_VIEW_ID = 'sidebar.acme.reference-requests';
export const LIST_VIEW_ID = 'editor.acme.reference-requests.list';
export const LIST_ROUTE_KEY = 'requests';
export const DETAIL_VIEW_ID = 'editor.acme.reference-requests.detail';
export const DETAIL_ROUTE_KEY = 'request-detail';

export const STATUS_TONE = {
  待受理: 'warning',
  处理中: 'primary',
  待验收: 'neutral',
  已完成: 'success',
} as const;
