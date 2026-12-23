import { useLayoutEffect, useRef } from 'react';
import { ToastIcon, resolveValue, useToaster } from 'react-hot-toast';

// Find a free strip below navigation. If the screen is full of controls,
// leave the notices in normal flow instead of covering an action.
function placeNotices(stack) {
  const { left, right, height } = stack.getBoundingClientRect();
  const header = document.querySelector('header').getBoundingClientRect();
  let top = header.bottom + 8;
  const controls = Array.from(document.querySelectorAll('button, a, [role="button"]'))
    .map(el => el.getBoundingClientRect())
    .filter(rect => rect.left < right && rect.right > left && rect.bottom > top)
    .sort((a, b) => a.top - b.top);

  for (const rect of controls) {
    if (rect.top >= top + height + 8) break;
    top = Math.max(top, rect.bottom + 8);
  }
  stack.style.top = `${top}px`;
  stack.style.position = top + height <= window.innerHeight ? 'fixed' : 'static';
}

export default function Notifications() {
  const { toasts, handlers } = useToaster({ duration: 4000 });
  const stack = useRef(null);
  const visible = toasts.filter(toast => toast.visible);

  useLayoutEffect(() => {
    if (!stack.current) return;
    const update = () => placeNotices(stack.current);
    const observer = new ResizeObserver(update);
    observer.observe(stack.current);
    observer.observe(document.body);
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [visible.length]);

  if (!visible.length) return null;
  return (
    <div
      ref={stack}
      className="fixed inset-x-0 mx-auto z-30 w-[min(22rem,calc(100%-1.5rem))] space-y-2"
      onMouseEnter={handlers.startPause}
      onMouseLeave={handlers.endPause}
    >
      {visible.map(toast => (
        <div key={toast.id} {...toast.ariaProps}
          className="flex items-center gap-3 rounded-xl bg-surface-hover text-text text-sm border border-border px-4 py-3 shadow-lg">
          <ToastIcon toast={toast} />
          {resolveValue(toast.message, toast)}
        </div>
      ))}
    </div>
  );
}
