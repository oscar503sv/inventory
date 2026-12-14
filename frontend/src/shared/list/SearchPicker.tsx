import { useId, useRef, useState } from 'react';
import type { Ref } from 'react';
import { Check, ChevronsUpDown, X } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';

import { FILTER_INPUT_CLASS } from './FilterBar';
import { QueryError } from './QueryError';

export interface PickerOption {
  id: string;
  label: string;
}

export interface PickerFieldProps {
  controlId?: string;
  controlRef?: Ref<HTMLButtonElement>;
  describedBy?: string;
  isInvalid?: boolean;
}

interface SearchPickerProps extends PickerFieldProps {
  label: string;
  placeholder: string;
  value?: PickerOption;
  options: PickerOption[];
  query: string;
  onQuery: (text: string) => void;
  onChange: (value?: PickerOption) => void;
  onOpenChange?: (isOpen: boolean) => void;
  isLoading?: boolean;
  error?: unknown;
  onRetry: () => void;
  onMore?: () => void;
  isLoadingMore?: boolean;
}

export function SearchPicker(props: SearchPickerProps) {
  const {
    label,
    controlRef,
    controlId,
    isInvalid,
    describedBy,
    placeholder,
    value,
    options,
    query,
    onQuery,
    onChange,
    onOpenChange,
    isLoading,
    error,
    onRetry,
    onMore,
    isLoadingMore,
  } = props;
  const { t } = useTranslation();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [activeId, setActiveId] = useState<string>();
  const activeIndex = options.findIndex((item) => item.id === activeId);
  const activeOption = options[activeIndex];

  function handleOpen(open: boolean) {
    setIsOpen(open);
    setActiveId(undefined);
    onQuery('');
    onOpenChange?.(open);
  }

  function handleChoose(option?: PickerOption) {
    onChange(option);
    handleOpen(false);
  }

  function move(direction: -1 | 1) {
    const start = activeIndex === -1 && direction === -1 ? options.length : activeIndex;
    const option = options[Math.min(Math.max(start + direction, 0), options.length - 1)];
    setActiveId(option?.id);
    if (option) document.getElementById(id + option.id)?.scrollIntoView?.({ block: 'nearest' });
  }

  return (
    <div className="min-w-0 space-y-1">
      <span className="block text-sm font-medium" id={id + '-label'}>
        {label}
      </span>
      <div className="flex gap-1">
        <Popover.Root open={isOpen} onOpenChange={handleOpen}>
          <Popover.Trigger asChild>
            <Button
              ref={controlRef}
              id={controlId}
              type="button"
              aria-invalid={isInvalid}
              aria-describedby={describedBy}
              variant="outline"
              className="h-auto min-h-9 min-w-0 flex-1 justify-between py-1.5 text-left whitespace-normal"
              aria-labelledby={id + '-label ' + id + '-value'}
            >
              <span id={id + '-value'} className="wrap-anywhere">
                {value?.label ?? placeholder}
              </span>
              <ChevronsUpDown aria-hidden="true" className="size-4 text-text-muted" />
            </Button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              align="start"
              sideOffset={4}
              collisionPadding={8}
              aria-labelledby={id + '-label'}
              onOpenAutoFocus={(event) => {
                event.preventDefault();
                input.current?.focus();
              }}
              className="z-40 w-(--radix-popover-trigger-width) min-w-52 max-w-[calc(100vw-1rem)] rounded-md border border-border bg-surface p-2 shadow-md motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-(--duration-fast)"
            >
              <input
                ref={input}
                role="combobox"
                type="text"
                autoComplete="off"
                aria-labelledby={id + '-label'}
                aria-expanded="true"
                aria-autocomplete="list"
                aria-controls={id + '-options'}
                aria-activedescendant={activeOption ? id + activeOption.id : undefined}
                placeholder={t('list.search')}
                value={query}
                className={FILTER_INPUT_CLASS}
                onChange={(event) => {
                  setActiveId(undefined);
                  onQuery(event.target.value);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    move(event.key === 'ArrowDown' ? 1 : -1);
                  }
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    if (activeOption) handleChoose(activeOption);
                  }
                }}
              />
              <ul
                id={id + '-options'}
                role="listbox"
                aria-labelledby={id + '-label'}
                aria-busy={isLoading}
                className="mt-1 max-h-48 overflow-auto"
              >
                {options.map((option) => (
                  <li key={option.id} role="presentation">
                    <button
                      type="button"
                      tabIndex={-1}
                      id={id + option.id}
                      role="option"
                      aria-selected={option.id === value?.id}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-left text-sm wrap-anywhere hover:bg-surface-muted data-[active=true]:bg-surface-muted"
                      data-active={option.id === activeId}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => handleChoose(option)}
                    >
                      {option.id === value?.id && (
                        <Check aria-hidden="true" className="size-4 shrink-0" />
                      )}
                      {option.label}
                    </button>
                  </li>
                ))}
              </ul>
              {error ? (
                <QueryError error={error} onRetry={onRetry} />
              ) : isLoading ? (
                <p role="status" className="p-2 text-sm text-text-muted">
                  {t('common.loading')}
                </p>
              ) : options.length === 0 ? (
                <p role="status" className="p-2 text-sm text-text-muted">
                  {t('list.noOptions')}
                </p>
              ) : null}
              {onMore && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isLoadingMore}
                  onClick={onMore}
                >
                  {t(isLoadingMore ? 'common.loading' : 'list.loadMore')}
                </Button>
              )}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => handleChoose(undefined)}
            aria-label={t('list.clearSelection', { label })}
          >
            <X aria-hidden="true" />
          </Button>
        )}
      </div>
    </div>
  );
}
