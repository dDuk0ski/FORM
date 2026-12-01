import { useMutation } from '@tanstack/react-query';
import { useEffect, useId } from 'react';

import {
  closeCooking,
  isAssistantAvailable,
  openCooking,
  stepHelp,
  type CookingContext,
  type StepQuestion,
} from '@/lib/assistant';

/**
 * The cooking-mode helper for one recipe. Opening it prewarms the on-device model while the
 * cook reads step 1, so the first answer comes back in well under a second. `ask` resolves to
 * null when this phone has no assistant; hide the help button when `available` is false.
 *
 * Quick questions for the step flyout: `{ kind: 'done' }`, `{ kind: 'substitute', ingredient }`,
 * `{ kind: 'explain' }`, `{ kind: 'faster' }` (only on timed steps), or `{ kind: 'free', text }`.
 */
export function useCookingHelper(context: CookingContext | null) {
  const id = useId();
  const available = isAssistantAvailable();
  const key = context ? JSON.stringify(context) : null;

  useEffect(() => {
    if (!context || !available) return;
    void openCooking(id, context);
    return () => {
      void closeCooking(id);
    };
    // The session follows the recipe's content, not the object identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, key, available]);

  const ask = useMutation({
    mutationFn: (question: StepQuestion) =>
      context ? stepHelp(id, context, question) : Promise.resolve(null),
  });

  return { available, ask };
}
