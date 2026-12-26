import { App } from 'antd';
import { ConflictList } from '../components/ConflictList';

// Ant Design gives its message functions through a hook. <ToastProvider /> saves
// them here once, so any file (also non-React files) can show a toast.
let ui = null;

export function ToastProvider() {
  ui = App.useApp();
  return null;
}

export const toast = {
  success: (text) => ui?.message.success(text),
  info: (text) => ui?.message.info(text),
  error: (text) => ui?.message.error(text, 5),

  /** Shows any API error in the clearest way. */
  apiError(error) {
    const { code, message, details, status } = error;
    if (code === 'SESSION_EXPIRED' || code === 'UNAUTHENTICATED') return; // the session handler shows this one
    if (code === 'VERSION_CONFLICT') {
      ui?.message.warning(message, 6);
      return;
    }
    if (status === 409 && (details?.conflicts?.length || details?.blockers || details?.hint)) {
      ui?.modal.warning({ title: message, content: <ConflictList details={details} />, okText: 'Got it', width: 520 });
      return;
    }
    this.error(message ?? 'Something went wrong.');
  },
};
