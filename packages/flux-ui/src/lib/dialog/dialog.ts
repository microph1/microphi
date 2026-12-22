import { BehaviorSubject } from 'rxjs';

export interface DialogRequest {
  title: string;
  message?: string;
  /** present for a prompt: the field's starting value */
  value?: string;
  placeholder?: string;
  /** the confirm button's label */
  confirm: string;
  /** the cancel button's label */
  cancel: string;
  /** a confirm that destroys something reads as such */
  danger?: boolean;
  resolve: (answer: string | boolean | null) => void;
}

/** the dialog showing, if any; drawn by `<fx-dialog-host>` */
export const dialog$ = new BehaviorSubject<DialogRequest | null>(null);

function open(request: Omit<DialogRequest, 'resolve'>): Promise<string | boolean | null> {
  // a new dialog dismisses the one showing
  dialog$.value?.resolve(null);
  return new Promise((resolve) => dialog$.next({ ...request, resolve }));
}

export interface ConfirmOptions {
  confirm?: string;
  cancel?: string;
  danger?: boolean;
}

export interface PromptOptions {
  value?: string;
  placeholder?: string;
  message?: string;
  confirm?: string;
  cancel?: string;
}

/** Resolves true when confirmed, false when dismissed. Needs an `<fx-dialog-host>` on the page. */
export async function confirm(title: string, message: string, options: ConfirmOptions = {}): Promise<boolean> {
  const answer = await open({ title, message, confirm: options.confirm ?? 'Confirm', cancel: options.cancel ?? 'Cancel', danger: options.danger });
  return answer === true;
}

/** Resolves the trimmed text, or null when dismissed or left empty. Needs an `<fx-dialog-host>` on the page. */
export async function prompt(title: string, options: PromptOptions = {}): Promise<string | null> {
  const answer = await open({
    title,
    message: options.message,
    value: options.value ?? '',
    placeholder: options.placeholder,
    confirm: options.confirm ?? 'Save',
    cancel: options.cancel ?? 'Cancel',
  });
  return typeof answer === 'string' && answer.trim() ? answer.trim() : null;
}
