import { startTransition, type FormEvent } from 'react';

// Dispatch manually so a validation response doesn't reset uncontrolled inputs.
export function submitPreservingValues(
  event: FormEvent<HTMLFormElement>,
  action: (data: FormData) => void,
) {
  event.preventDefault();
  const submitter = (event.nativeEvent as SubmitEvent).submitter;
  const data = new FormData(event.currentTarget, submitter);
  startTransition(() => action(data));
}
