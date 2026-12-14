import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';

export type NotificationType = 'success' | 'error' | 'warning' | 'info';

export interface ToastNotification {
  id: number;
  type: NotificationType;
  title: string;
  message: string;
  leaving: boolean;
}

export interface ConfirmationRequest {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
}

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private nextId = 1;
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private confirmationResolver: ((confirmed: boolean) => void) | null = null;
  readonly notifications = signal<ToastNotification[]>([]);
  readonly confirmation = signal<ConfirmationRequest | null>(null);

  success(title: string, message: string): void {
    this.show('success', title, message);
  }

  error(title: string, message: string): void {
    this.show('error', title, message);
  }

  warning(title: string, message: string): void {
    this.show('warning', title, message);
  }

  info(title: string, message: string): void {
    this.show('info', title, message);
  }

  apiError(error: unknown, title: string, fallbackMessage: string): void {
    this.error(title, safeApiMessage(error) ?? fallbackMessage);
  }

  confirm(
    title: string,
    message: string,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
  ): Promise<boolean> {
    this.resolveConfirmation(false);
    this.confirmation.set({ title, message, confirmLabel, cancelLabel });
    return new Promise((resolve) => {
      this.confirmationResolver = resolve;
    });
  }

  resolveConfirmation(confirmed: boolean): void {
    const resolve = this.confirmationResolver;
    this.confirmationResolver = null;
    this.confirmation.set(null);
    resolve?.(confirmed);
  }

  dismiss(id: number): void {
    if (!this.notifications().some((notification) => notification.id === id)) {
      return;
    }

    this.clearTimer(id);
    this.notifications.update((notifications) =>
      notifications.map((notification) =>
        notification.id === id ? { ...notification, leaving: true } : notification,
      ),
    );
    this.timers.set(
      id,
      setTimeout(() => {
        this.remove(id);
      }, 220),
    );
  }

  private show(type: NotificationType, title: string, message: string): void {
    const duplicate = this.notifications().find(
      (notification) =>
        notification.type === type &&
        notification.title === title &&
        notification.message === message,
    );
    if (duplicate) {
      this.clearTimer(duplicate.id);
      this.notifications.update((notifications) =>
        notifications.map((notification) =>
          notification.id === duplicate.id ? { ...notification, leaving: false } : notification,
        ),
      );
      this.scheduleDismiss(duplicate.id);
      return;
    }

    const notification: ToastNotification = {
      id: this.nextId++,
      type,
      title,
      message,
      leaving: false,
    };

    const current = this.notifications();
    if (current.length >= 3) {
      const oldest = current[0];
      this.clearTimer(oldest.id);
      this.notifications.set([...current.slice(1), notification]);
    } else {
      this.notifications.set([...current, notification]);
    }

    this.scheduleDismiss(notification.id);
  }

  private scheduleDismiss(id: number): void {
    this.timers.set(
      id,
      setTimeout(() => this.dismiss(id), 3600),
    );
  }

  private remove(id: number): void {
    this.clearTimer(id);
    this.notifications.update((notifications) =>
      notifications.filter((notification) => notification.id !== id),
    );
  }

  private clearTimer(id: number): void {
    const timer = this.timers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
  }
}

export function safeApiMessage(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }

  let body: unknown = error.error;
  if (typeof body === 'string') {
    const trimmed = body.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        body = JSON.parse(trimmed) as unknown;
      } catch {
        return safeMessageText(trimmed);
      }
    } else {
      return safeMessageText(trimmed);
    }
  }

  if (typeof body !== 'object' || body === null) {
    return null;
  }

  const record = body as Record<string, unknown>;
  const validationMessages = extractValidationMessages(
    record['errors'] ?? record['fieldErrors'] ?? record['validationErrors'],
  );
  if (validationMessages.length > 0) {
    return validationMessages.slice(0, 3).join(' ');
  }

  return (
    safeMessageText(record['message']) ??
    safeMessageText(record['detail']) ??
    safeMessageText(record['error'])
  );
}

function extractValidationMessages(value: unknown): string[] {
  const candidates = Array.isArray(value)
    ? value
    : typeof value === 'object' && value !== null
      ? Object.values(value)
      : [];

  return candidates
    .flatMap((candidate) => {
      if (typeof candidate === 'string') {
        return [candidate];
      }
      if (typeof candidate === 'object' && candidate !== null) {
        const record = candidate as Record<string, unknown>;
        return [record['defaultMessage'], record['message']];
      }
      return [];
    })
    .map(safeMessageText)
    .filter((message): message is string => message !== null);
}

export function safeMessageText(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const message = value.trim();
  if (
    message.length === 0 ||
    message.length > 180 ||
    /[\r\n<>]/.test(message) ||
    /\b(stack trace|exception)\b/i.test(message) ||
    /[A-Za-z]+Exception\b/.test(message) ||
    /\.(java|ts|js):\d+\b/i.test(message) ||
    /\bbearer\s+[a-z0-9._-]+/i.test(message) ||
    /\beyJ[a-zA-Z0-9_-]{10,}/.test(message) ||
    /\b(password|token|secret)\s*[:=]\s*\S+/i.test(message) ||
    /\bat\s+[\w.$]+\(/i.test(message)
  ) {
    return null;
  }

  return message;
}
