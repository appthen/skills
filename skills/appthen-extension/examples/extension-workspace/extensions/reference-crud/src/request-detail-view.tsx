import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import type { PluginContext } from '@appthen/vibe-workspace/plugins/base';
import {
  Button,
  EmptyState,
  SimpleSelect,
  StatusChip,
} from '@appthen/vibe-workspace/components';
import { STATUS_TONE } from './constants';
import { STATUSES, type RequestStatus } from './data';
import { selectById, updateStatus, useRequests } from './store';

/**
 * 单条工单详情 —— 视图化抽屉（PLUGIN_DEV §9）。
 *
 * 和「用 Drawer 原语包一层」的区别：
 *   · 它是一个真正的编辑器视图：有 viewId + key，能被深链、指令、其他扩展打开；
 *   · 位置/宽度/动画/Esc/浏览器后退全归宿主，这里不写 fixed / right-0 / 宽度类；
 *   · 关闭走宿主注入的 `onClose`（浮层标题栏已有 X），不自己画右上角 X；
 *   · 有未保存变更时用 `ctx.views.setCloseGuard` 拦住宿主关闭，页内给确认条；
 *   · 视图根节点自己撑满高度并自己滚（UI-CONTRACT §3），不要靠外层滚动。
 *
 * 抽屉渲染在 body 下，不在扩展的容器查询作用域里 —— 需要宽度适配时只能用视口断点。
 * 本例直接用宿主给的 `overlay.size` 默认档，不做宽度覆盖。
 */
export function RequestDetailView({
  ctx,
  requestId,
  viewFileId,
  onClose,
}: {
  ctx: PluginContext;
  requestId?: string;
  viewFileId?: string;
  onClose?: () => void;
}) {
  useRequests(); // 订阅示例 store：别处改了状态，这里跟着刷新
  const request = selectById(requestId ?? '');
  const [draft, setDraft] = useState<RequestStatus>(request?.status ?? STATUSES[0]);
  const [askingDiscard, setAskingDiscard] = useState(false);

  // 只在这条工单换了时重置草稿，避免别处刷新把正在编辑的值冲掉。
  useEffect(() => {
    const next = selectById(requestId ?? '');
    if (next) setDraft(next.status);
  }, [requestId]);

  const changed = request ? draft !== request.status : false;

  // 脏状态守卫：宿主关闭前先问这里，返回 false 就把 Esc / 遮罩 / X / 浏览器后退挡下。
  // 用户确认后调 onClose（视图自己发起的关闭不再经过守卫）。
  useEffect(() => {
    if (!changed || !viewFileId) return;
    return ctx.views.setCloseGuard({
      viewFileId,
      guard: () => {
        setAskingDiscard(true);
        return false;
      },
    });
  }, [ctx, changed, viewFileId]);

  if (!request) {
    return (
      <div className="flex h-full min-h-0 items-center justify-center p-4">
        <EmptyState
          icon={<Search className="size-5" />}
          title="工单不存在"
          description="链接里的工单可能已被删除，回到列表重新选一条。"
        />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 flex-col gap-1 border-b border-border px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="min-w-0 truncate text-base font-medium">{request.title}</h1>
          <StatusChip tone={STATUS_TONE[request.status]} appearance="dot" className="shrink-0">
            {request.status}
          </StatusChip>
        </div>
        <p className="text-xs text-muted-foreground">
          {request.id} · {request.customer} · 负责人 {request.owner} · 更新 {request.updatedAt}
        </p>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4 [&>*]:shrink-0">
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          变更为
          <div className="w-full max-w-[260px]">
            <SimpleSelect
              value={draft}
              onValueChange={(value) => setDraft(value as RequestStatus)}
              options={STATUSES}
              size="sm"
              aria-label="变更工单状态"
            />
          </div>
        </label>

        <p className="rounded-md border border-border bg-muted/40 px-2.5 py-2 text-xs text-muted-foreground">
          状态变更只写本地示例 store。抽屉刷新后会按 props 里的 requestId 恢复内容，但未保存的草稿不会恢复；
          接后端时换成 mutation + 失败回滚，并把草稿写进自己的持久层。
        </p>
      </div>

      {askingDiscard ? (
        <div
          role="alert"
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/40 px-4 py-2"
        >
          <span className="text-xs text-muted-foreground">状态还没保存，确定放弃这次修改？</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setAskingDiscard(false)}>
              继续编辑
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => {
                setAskingDiscard(false);
                onClose?.();
              }}
            >
              放弃并关闭
            </Button>
          </div>
        </div>
      ) : null}

      <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-border px-4 py-3">
        <Button variant="outline" size="sm" onClick={() => onClose?.()}>
          关闭
        </Button>
        <Button
          size="sm"
          disabled={!changed}
          onClick={() => {
            updateStatus(request.id, draft);
            onClose?.();
          }}
        >
          保存状态
        </Button>
      </footer>
    </div>
  );
}
